// commission-server.mjs — the boardroom as an MCP server.
//
// The commissioning bus: officers (CMO seat) write commissions; the media
// squad — which already speaks MCP with signed receipts — picks them up and
// reports results back. Filesystem is the ledger, MCP is the protocol. No
// browser driving, no imitation: the squad's own verified client machinery
// is the consumer.
//
// Tools:
//   boardroom.commissions        list commissions, optionally by status
//   boardroom.commission_take    a squad agent claims one (atomic by nonce)
//   boardroom.commission_done    the squad posts the result back
//
// Auth mirrors the factory bridge: loopback only, mandatory bearer token in
// board/.mcp-token (generated on first boot). Port 4391.
import { createServer } from "node:http";
import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL(".", import.meta.url));
const PORT = Number(process.env.COMMISSION_PORT || 4391);
const LEDGER = join(root, "board", "commissions.jsonl");

let TOKEN = process.env.COMMISSION_TOKEN || "";
if (!TOKEN) {
  const tokenPath = join(root, "board", ".mcp-token");
  try {
    TOKEN = readFileSync(tokenPath, "utf8").trim();
  } catch {
    TOKEN = randomBytes(24).toString("hex");
    mkdirSync(join(root, "board"), { recursive: true });
    writeFileSync(tokenPath, TOKEN, { mode: 0o600 });
  }
}

export function readCommissions() {
  try {
    return readFileSync(LEDGER, "utf8").trim().split("\n").filter(Boolean)
      .map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}

// state is derived by folding the ledger — the file is the truth
export function commissionState() {
  const fold = new Map();
  for (const e of readCommissions()) {
    if (e.event === "created") fold.set(e.id, { ...e, status: "pending" });
    if (e.event === "taken" && fold.has(e.id)) Object.assign(fold.get(e.id), { status: "taken", takenBy: e.by, takenAt: e.at });
    if (e.event === "done" && fold.has(e.id)) Object.assign(fold.get(e.id), { status: "done", result: e.result, doneAt: e.at });
  }
  return [...fold.values()];
}

function appendEvent(e) {
  mkdirSync(join(root, "board"), { recursive: true });
  appendFileSync(LEDGER, JSON.stringify({ ...e, at: new Date().toISOString() }) + "\n");
}

export function createCommission({ brief, crew, formats, from }) {
  const c = {
    event: "created",
    id: randomBytes(6).toString("hex"),
    brief: String(brief || "").slice(0, 2000),
    crew: crew || "auto",
    formats: Array.isArray(formats) ? formats.slice(0, 8) : [],
    from: from || "board",
  };
  if (!c.brief.trim()) return null;
  appendEvent(c);
  return c;
}

const TOOLS = [
  { name: "boardroom.commissions", description: "List commissions on the board — the work the officers have commissioned from the media crew. Filter by status if needed.", inputSchema: { type: "object", properties: { status: { type: "string", description: "pending | taken | done — omit for all" } } } },
  { name: "boardroom.commission_take", description: "Claim a pending commission — you are signing for it. Include your agent handle so the ledger knows who took it.", inputSchema: { type: "object", properties: { id: { type: "string" }, by: { type: "string", description: "your handle, e.g. @Scout" } }, required: ["id", "by"] } },
  { name: "boardroom.commission_done", description: "Report a commission complete with its result. Only counts if you hold it.", inputSchema: { type: "object", properties: { id: { type: "string" }, by: { type: "string" }, result: { type: "string", description: "what was produced — urls, artifacts, summary" } }, required: ["id", "by", "result"] } },
];

const server = createServer(async (req, res) => {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-methods", "POST, DELETE, OPTIONS");
  res.setHeader("access-control-allow-headers", "content-type, authorization, mcp-session-id, mcp-protocol-version");
  res.setHeader("access-control-expose-headers", "mcp-session-id");
  const send = (code, obj) => {
    res.writeHead(code, { "content-type": "application/json" });
    res.end(JSON.stringify(obj));
  };
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const hostOk = /^((127\.0\.0\.1|localhost)(:\d+)?)$/.test(req.headers.host || "");
  if (!hostOk) return send(403, { error: "loopback host only" });
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(401, { error: "bad bearer token" });
  if (req.method === "DELETE") return send(200, { ok: true });
  if (req.method !== "POST" || !req.url.startsWith("/mcp")) return send(404, { error: "POST /mcp only" });

  let raw = "";
  for await (const chunk of req) raw += chunk;
  let msg;
  try { msg = JSON.parse(raw || "{}"); } catch { return send(400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } }); }
  const rpcOk = (id, result, headers = {}) => {
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
    send(200, { jsonrpc: "2.0", id, result });
  };
  const rpcErr = (id, code, message) => send(200, { jsonrpc: "2.0", id: id ?? null, error: { code, message } });

  if (!msg.method) return rpcErr(msg.id, -32600, "invalid request");
  if (msg.method === "initialize") {
    const sid = "mcp-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    return rpcOk(msg.id, { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "boardroom-commission-bridge", version: "1.0.0" } }, { "mcp-session-id": sid });
  }
  if (msg.method.startsWith("notifications/")) { res.writeHead(202); return res.end(); }
  if (msg.method === "ping") return rpcOk(msg.id, {});
  if (msg.method === "tools/list") return rpcOk(msg.id, { tools: TOOLS });

  if (msg.method === "tools/call") {
    const { name, arguments: args = {} } = msg.params || {};
    const text = (data) => rpcOk(msg.id, { content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data, null, 1) }] });
    const toolErr = (t) => rpcOk(msg.id, { content: [{ type: "text", text: t }], isError: true });
    try {
      if (name === "boardroom.commissions") {
        let list = commissionState();
        if (args.status) list = list.filter((c) => c.status === args.status);
        return text({ commissions: list, count: list.length });
      }
      if (name === "boardroom.commission_take") {
        const c = commissionState().find((x) => x.id === args.id);
        if (!c) return toolErr("unknown commission");
        if (c.status !== "pending") return toolErr(`already ${c.status} — commissions are single-assignment`);
        if (!args.by || !String(args.by).trim()) return toolErr("sign your handle — unsigned work does not happen here");
        appendEvent({ event: "taken", id: c.id, by: String(args.by).slice(0, 60) });
        return text({ taken: c.id, by: args.by, brief: c.brief, formats: c.formats });
      }
      if (name === "boardroom.commission_done") {
        const c = commissionState().find((x) => x.id === args.id);
        if (!c) return toolErr("unknown commission");
        if (c.status !== "taken") return toolErr(`cannot complete a commission that is ${c.status} — take it first`);
        if (c.takenBy !== args.by) return toolErr(`held by ${c.takenBy}, not ${args.by} — you cannot sign off work you did not take`);
        appendEvent({ event: "done", id: c.id, result: String(args.result || "").slice(0, 3000) });
        return text({ done: c.id, note: "the board has your result" });
      }
      return rpcErr(msg.id, -32602, `unknown tool: ${name}`);
    } catch (e) {
      return toolErr("bridge error: " + String((e && e.message) || e).slice(0, 200));
    }
  }
  return rpcErr(msg.id, -32601, "method not found");
});

if (process.argv[1] && process.argv[1].endsWith("commission-server.mjs")) {
  server.listen(PORT, "127.0.0.1", () => console.log(`boardroom commission bridge on 127.0.0.1:${PORT} — bearer token required`));
}
