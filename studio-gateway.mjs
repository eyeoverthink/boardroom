// studio-gateway.mjs — the forma studio, served with real generation behind it.
// statics from the studio build plus /api/generate, which invokes the kernel's
// media_generate syscall through the stdio gateway. loopback only: this is the
// operator's own tool. one origin — no CORS, no keys in the browser, ever.
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { spawn } from "node:child_process";

const DIST = "V:/fray-test/studio/dist";
const PORT = Number(process.env.STUDIO_PORT || 4480);
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json" };

// ——— kernel access: a persistent stdio gateway child ———
const child = spawn("node", ["src/mcp/gateway.mjs"], { cwd: "V:/agentic-os-v1", stdio: ["pipe", "pipe", "inherit"] });
let buf = "";
const replies = new Map();
child.stdout.on("data", (chunk) => {
  buf += chunk;
  const lines = buf.split("\n");
  buf = lines.pop();
  for (const line of lines) {
    if (!line.trim()) continue;
    try { const msg = JSON.parse(line); if (msg.id !== undefined) replies.set(msg.id, msg); } catch { /* partial */ }
  }
});
let nextId = 1;
const pending = new Map();
function rpc(method, params, timeoutMs = 480000) {
  const id = nextId++;
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs;
    pending.set(id, { resolve, reject, deadline });
  });
}
setInterval(() => {
  for (const [id, p] of pending) {
    if (replies.has(id)) {
      pending.delete(id);
      p.resolve(replies.get(id));
      replies.delete(id);
    } else if (Date.now() > p.deadline) {
      pending.delete(id);
      p.reject(new Error("kernel timeout"));
    }
  }
}, 200).unref();

const ready = rpc("initialize", { protocolVersion: "2025-03-26" }).then(() => console.log("studio gateway: kernel online"));

const server = createServer(async (req, res) => {
  const send = (code, body, type = "text/plain") => {
    res.writeHead(code, { "content-type": type });
    res.end(body);
  };
  const url = new URL(req.url, "http://x");

  // the generation endpoint — the gradient killer's api shape
  if (req.method === "POST" && url.pathname === "/api/generate") {
    let raw = "";
    for await (const c of req) raw += c;
    let input;
    try { input = JSON.parse(raw); } catch { return send(400, JSON.stringify({ error: "json required" }), "application/json"); }
    try {
      const reply = await rpc("tools/call", {
        name: "media_generate",
        arguments: {
          prompt: String(input.prompt || "").slice(0, 500),
          width: Math.min(Number(input.width) || 512, 1024),
          height: Math.min(Number(input.height) || 512, 1024),
          seed: input.seed,
          steps: input.steps != null ? Math.min(Math.max(Number(input.steps) || 2, 1), 12) : undefined,
          cfg: input.cfg != null ? Math.min(Math.max(Number(input.cfg) || 1.5, 1), 8) : undefined,
          negative: input.negative != null ? String(input.negative).slice(0, 300) : undefined,
        },
        _meta: { actor: "wildcard" },
      });
      const text = reply.result?.content?.[0]?.text || "";
      const parsed = JSON.parse(text);
      const result = parsed.result || parsed;
      if (!result.id) return send(502, JSON.stringify({ error: "generation failed", detail: text.slice(0, 200) }), "application/json");
      const fmt = (result.path || "").endsWith(".png") ? "png" : "jpg";
      return send(200, JSON.stringify({ id: result.id, format: fmt, backend: result.backend, bytes: result.bytes, sha256: result.sha256 }), "application/json");
    } catch (e) {
      return send(502, JSON.stringify({ error: String(e.message || e).slice(0, 200) }), "application/json");
    }
  }

  // generated media bytes by id — the browser never touches the filesystem
  const mediaMatch = url.pathname.match(/^\/api\/media\/([0-9a-f]{12})\.(jpg|png)$/);
  if (req.method === "GET" && mediaMatch) {
    const file = `V:/concierge/fleet/media/${mediaMatch[1]}.${mediaMatch[2]}`;
    if (!existsSync(file)) return send(404, "no such artifact");
    return send(200, readFileSync(file), mediaMatch[2] === "png" ? "image/png" : "image/jpeg");
  }

  // statics
  const path = url.pathname === "/" ? "/index.html" : url.pathname;
  const file = join(DIST, path);
  if (existsSync(file) && !file.includes("..")) {
    return send(200, readFileSync(file), MIME[extname(file)] || "application/octet-stream");
  }
  send(404, "not found");
});

server.listen(PORT, "127.0.0.1", () => console.log(`forma studio with real generation on http://127.0.0.1:${PORT}`));
