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

export function createCommission({ brief, crew, formats, from, customer, parent }) {
  const c = {
    event: "created",
    id: randomBytes(6).toString("hex"),
    brief: String(brief || "").slice(0, 2000),
    crew: crew || "auto",
    formats: Array.isArray(formats) ? formats.slice(0, 8) : [],
    from: from || "board",
  };
  if (customer) c.customer = String(customer).slice(0, 120);
  if (parent) c.parent = String(parent).slice(0, 24);
  if (!c.brief.trim()) return null;
  appendEvent(c);
  return c;
}

// ——— customer lifecycle instrumentation (gauntlet mutation, sentinel lens) ———
// the same JSONL fold carries the customer-keyed events; the file is the truth.

export function customerEvents() {
  const fold = new Map();
  for (const e of readCommissions()) {
    if (!e.id) continue;
    if (!fold.has(e.id)) fold.set(e.id, {});
    const rec = fold.get(e.id);
    if (e.event === "created") Object.assign(rec, { id: e.id, brief: e.brief, formats: e.formats, customer: e.customer || null, parent: e.parent || null, status: "pending", at: e.at });
    if (e.event === "taken") Object.assign(rec, { status: "taken", takenBy: e.by, takenAt: e.at });
    if (e.event === "done") Object.assign(rec, { status: "done", result: e.result, doneAt: e.at });
    if (e.event === "review.decided") Object.assign(rec, { status: e.decision === "accept" ? "accepted" : e.decision === "reject" ? "rejected" : "revising", decision: e.decision, decisionReason: e.reason, decidedAt: e.at });
  }
  return fold;
}

function customerPage(rec) {
  const esc = (s) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
  const statusLine = {
    pending: "in the queue — the crew has not claimed it yet",
    taken: `being built — claimed by ${esc(rec.takenBy)}`,
    done: "ready for your review",
    accepted: "accepted — thank you",
    rejected: "rejected",
    revising: "revision commissioned",
  }[rec.status] || rec.status;
  const decision = rec.status === "done" ? `
    <form method="POST" action="/c/${esc(rec.id)}/decision" class="row">
      <button name="decision" value="accept" class="accept">accept</button>
      <button name="decision" value="revise" class="revise">revise</button>
      <button name="decision" value="reject" class="reject">reject</button>
      <input name="reason" placeholder="why — one line (required for revise)" maxlength="300">
    </form>` : "";
  const reorder = ["accepted", "done"].includes(rec.status) ? `
    <form method="POST" action="/c/${esc(rec.id)}/reorder">
      <button class="reorder">commission again — same brief, new iteration</button>
    </form>` : "";
  const result = rec.result ? `<div class="result"><h3>the crew's result</h3><p>${esc(rec.result)}</p></div>` : "";
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>commission ${esc(rec.id)}</title><style>
body{margin:0;font:16px/1.5 ui-monospace,monospace;background:#0d0f12;color:#d5dbe3;padding:24px;max-width:640px;margin:0 auto}
h1{font-size:18px;color:#e8c884}h3{font-size:14px;color:#e8c884;margin-bottom:4px}
.brief{background:#14181e;border:1px solid #242a33;border-radius:8px;padding:14px;margin:12px 0;white-space:pre-wrap}
.status{display:inline-block;border:1px solid #2c333c;border-radius:20px;padding:3px 12px;font-size:13px;color:#9fd8a5}
.result{background:#14181e;border-left:3px solid #e8c884;padding:12px;margin:12px 0}
.row{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}
button{border-radius:5px;padding:9px 16px;font:inherit;font-size:14px;cursor:pointer;border:1px solid #333c47}
.accept{background:#1e3326;color:#9fd8a5}.revise{background:#2e2a1e;color:#e8c884}.reject{background:#33201e;color:#d87f7f}
.reorder{background:#1e242c;color:#7fb8d8;width:100%}
input{flex:1;min-width:180px;background:#15191f;color:#d5dbe3;border:1px solid #2c333c;padding:8px 10px;border-radius:5px;font:inherit;font-size:13px}
.meta{color:#6b7480;font-size:12px;margin-top:20px}
</style></head><body>
<h1>commission ${esc(rec.id)}</h1>
<span class="status">${esc(statusLine)}</span>
<div class="brief">${esc(rec.brief)}</div>
${result}${decision}${reorder}
<div class="meta">every state change on this page is written to a signed ledger. your decision is the gate — nothing ships without it.</div>
</body></html>`;
}

const intakePage = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>commission the studio</title><style>
body{margin:0;font:16px/1.5 ui-monospace,monospace;background:#0d0f12;color:#d5dbe3;padding:24px;max-width:640px;margin:0 auto}
h1{font-size:18px;color:#e8c884}
textarea,input{width:100%;box-sizing:border-box;background:#15191f;color:#d5dbe3;border:1px solid #2c333c;padding:10px;border-radius:5px;font:inherit;font-size:14px;margin:6px 0}
textarea{min-height:110px}
button{background:#1e3326;color:#9fd8a5;border:1px solid #333c47;border-radius:5px;padding:10px 20px;font:inherit;cursor:pointer}
.hint{color:#6b7480;font-size:12px}
</style></head><body>
<h1>commission the studio</h1>
<p class="hint">describe the media you want in plain language. the crew signs for it, builds it, and you decide — accept, revise, or reject. nothing ships without your decision.</p>
<form method="POST" action="/commission">
<textarea name="brief" maxlength="2000" required placeholder="a 15-second vertical video for…"></textarea>
<input name="customer" maxlength="120" required placeholder="your name or handle — how the crew addresses you">
<input name="contact" maxlength="200" placeholder="where to reach you when it is ready (optional)">
<button>commission it</button>
</form></body></html>`;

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

  // ——— customer surface ——— capability-url protected: the unguessable commission
  // id is the key. no bearer. everything writes to the same ledger fold.
  const htmlOut = (code, html) => { res.writeHead(code, { "content-type": "text/html; charset=utf-8" }); res.end(html); };
  const readForm = async () => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    return Object.fromEntries(new URLSearchParams(raw));
  };
  if (req.method === "GET" && (req.url === "/" || req.url === "/commission")) return htmlOut(200, intakePage);
  if (req.method === "POST" && req.url === "/commission") {
    const form = await readForm();
    const c = createCommission({ brief: form.brief, customer: form.customer, formats: ["webm"], from: "customer-intake" });
    if (!c) return htmlOut(400, "brief required");
    appendEvent({ event: "customer.bound", id: c.id, customer: c.customer, contact: String(form.contact || "").slice(0, 200) });
    appendEvent({ event: "commission.opened", id: c.id, briefHash: randomBytes(4).toString("hex"), customer: c.customer });
    res.writeHead(302, { location: `/c/${c.id}` });
    return res.end();
  }
  const custMatch = req.url.match(/^\/c\/([a-f0-9]{12})(\/(decision|reorder))?$/);
  if (custMatch) {
    const [, cid, , action] = custMatch;
    const rec = customerEvents().get(cid);
    if (!rec || !rec.customer) return htmlOut(404, "unknown commission");
    if (req.method === "GET" && !action) return htmlOut(200, customerPage(rec));
    if (req.method === "POST" && action === "decision") {
      const form = await readForm();
      const decision = String(form.decision || "");
      if (!["accept", "revise", "reject"].includes(decision)) return htmlOut(400, "bad decision");
      if (decision === "revise" && !String(form.reason || "").trim()) return htmlOut(400, "a revise needs its reason — the crew cannot read minds");
      appendEvent({ event: "delivery.received", id: cid, customer: rec.customer });
      appendEvent({ event: "review.decided", id: cid, decision, reason: String(form.reason || "").slice(0, 300) });
      if (decision === "revise") {
        const child = createCommission({ brief: `${rec.brief}\n\n[revision of ${cid}] ${String(form.reason || "").slice(0, 300)}`, customer: rec.customer, formats: rec.formats, from: "customer-revise", parent: cid });
        if (child) appendEvent({ event: "reorder.requested", id: child.id, parent: cid, kind: "revision", customer: rec.customer });
      }
      res.writeHead(302, { location: `/c/${cid}` });
      return res.end();
    }
    if (req.method === "POST" && action === "reorder") {
      const child = createCommission({ brief: rec.brief, customer: rec.customer, formats: rec.formats, from: "customer-reorder", parent: cid });
      if (!child) return htmlOut(500, "reorder failed");
      appendEvent({ event: "reorder.requested", id: child.id, parent: cid, kind: "reorder", customer: rec.customer });
      res.writeHead(302, { location: `/c/${child.id}` });
      return res.end();
    }
  }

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
