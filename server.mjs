// Boardroom — plug-and-play executive team interface.
// Zero-dependency Node server: static UI, seat roster, turn proxy, board persistence.
// The team runtime is `agent-sdk serve` over team/; the boardroom shells the SDK
// CLI for turns so session continuity is handled by the runtime, not reimplemented.
import { controlPlane } from "./control-plane.mjs";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const PORT = process.env.BOARDROOM_PORT || 4610;
const TEAM_PORT = process.env.TEAM_PORT || 4611;
const TEAM_BASE = `http://127.0.0.1:${TEAM_PORT}`;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json", ".mp4": "video/mp4", ".webm": "video/webm" };

const CLI = join(root, "team", "exec-ceo", "node_modules", "@grok", "agent-sdk", "dist", "bin", "agent-serve.js");
const config = JSON.parse(await readFile(join(root, "team.config.json"), "utf8"));
const stateFile = join(root, "board", "state.json");
await mkdir(join(root, "board"), { recursive: true });
let boardState = { cards: [], sessions: {}, media: [] };
if (existsSync(stateFile)) {
  try { boardState = { ...boardState, ...JSON.parse(await readFile(stateFile, "utf8")) }; } catch {}
}
const saveState = () => writeFile(stateFile, JSON.stringify(boardState, null, 1)).catch(() => {});
const uid = () => "c" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

// ---- team runtime lifecycle ------------------------------------------------
let teamProc = null;
function ensureTeam() {
  if (teamProc) return;
  teamProc = spawn(process.execPath, [CLI, "serve", "--dir", join(root, "team"), "--port", String(TEAM_PORT), "--allow-anonymous"], {
    stdio: ["ignore", "pipe", "pipe"],
    shell: false,
  });
  teamProc.stdout.on("data", () => {}); // drain — a full stdout pipe blocks the child
  teamProc.stderr.on("data", (d) => process.stderr.write(`[team] ${d}`));
  teamProc.on("exit", () => { teamProc = null; });
  console.log(`team runtime spawning on :${TEAM_PORT}`);
}
async function teamHealth() {
  try {
    const r = await fetch(`${TEAM_BASE}/v1/health`, { signal: AbortSignal.timeout(2500) });
    return r.ok;
  } catch { return false; }
}

// ---- turn execution --------------------------------------------------------
function sdkTurn(slug, text, sessionId) {
  return new Promise((resolve) => {
    const args = [CLI, "run", "--url", `${TEAM_BASE}/${slug}`, "--slug", slug, "--message", text, "--json", "--no-trace"];
    if (sessionId) args.push("--continuation-token", sessionId);
    const t0 = Date.now();
    const p = spawn(process.execPath, args, { shell: false });
    let out = "", err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    const kill = setTimeout(() => { p.kill(); resolve({ ok: false, error: "turn timed out", ms: Date.now() - t0 }); }, 480000);
    p.on("close", () => {
      clearTimeout(kill);
      try {
        // stdout mixes log lines with the JSON document — extract fields
        // regex-first rather than parsing the whole stream.
        const both = out + "\n" + err;
        const grab = (re) => {
          const matches = [...both.matchAll(re)];
          if (!matches.length) return null;
          const raw = matches[matches.length - 1][1];
          try { return JSON.parse('"' + raw + '"'); } catch { return raw; }
        };
        const reply = grab(/"result"\s*:\s*"((?:[^"\\]|\\.)*)"/g);
        const sessionId = grab(/"continuationToken"\s*:\s*"((?:[^"\\]|\\.)*)"/g) || grab(/"sessionId"\s*:\s*"((?:[^"\\]|\\.)*)"/g);
        const costM = both.match(/"totalCostUsd"\s*:\s*([0-9.]+)/);
        if (!reply) return resolve({ ok: false, error: (out + err).slice(-400), ms: Date.now() - t0 });
        resolve({
          ok: true,
          reply,
          sessionId,
          cost: costM ? Number(costM[1]) : undefined,
          ms: Date.now() - t0,
        });
      } catch (e) { resolve({ ok: false, error: String(e).slice(-300), ms: Date.now() - t0 }); }
    });
  });
}

async function wildcardTurn(seat, text, history) {
  const endpoint = seat.endpoint || "http://127.0.0.1:11434/v1/chat/completions";
  try {
    const persona = await readFile(join(root, "team", seat.slug, "bot", "instructions.md"), "utf8").catch(() => "");
    const r = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: seat.model || "qwen",
        messages: [{ role: "system", content: persona.slice(0, 4000) }, ...history.slice(-10), { role: "user", content: text }],
        stream: false,
      }),
      signal: AbortSignal.timeout(120000),
    });
    if (!r.ok) return { ok: false, error: `model endpoint ${r.status}` };
    const data = await r.json();
    return { ok: true, reply: data.choices?.[0]?.message?.content || "(empty)", ms: 0 };
  } catch (e) {
    return { ok: false, error: `wildcard offline — is the local model serving? (${String(e).slice(0, 120)})` };
  }
}


// room norm: every answer closes with one line a non-technical owner understands
const PLAIN_NORM = "\n\n(room norm: end your reply with one line starting exactly with \"plain:\" — one sentence saying what you concluded or did, in words a non-technical business owner understands. no jargon in that line.)";

function extractPlain(reply) {
  if (!reply) return { reply, plain: null };
  const lines = reply.split("\n");
  let plain = null;
  const kept = [];
  for (const ln of lines) {
    const m = ln.match(/^\s*plain:\s*(.+)$/i);
    if (m) plain = m[1].trim();
    else kept.push(ln);
  }
  return { reply: kept.join("\n").trim(), plain };
}

// ---- http ------------------------------------------------------------------
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const send = (code, body, type = "application/json") => {
    res.writeHead(code, { "content-type": type, "cache-control": "no-store" });
    res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };
  const readBody = () => new Promise((done) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => { try { done(JSON.parse(b || "{}")); } catch { done({}); } }); });

  try {
    if (url.pathname === "/api/seats") {
      const healthy = await teamHealth();
      return send(200, { seats: config.seats.map((s) => ({ ...s, instructions: undefined })), runtime: healthy ? "up" : "down", teamPort: TEAM_PORT });
    }
    if (url.pathname === "/api/turn" && req.method === "POST") {
      const { seat: slug, text, history } = await readBody();
      const seat = config.seats.find((s) => s.slug === slug);
      if (!seat || !text) return send(400, { error: "unknown seat or empty text" });
      if (!text.trim()) return send(400, { error: "empty text" });
      ensureTeam();
      let result;
      if (seat.kind === "ollama") {
        result = await wildcardTurn(seat, text, Array.isArray(history) ? history : []);
      } else {
        if (!(await teamHealth())) return send(503, { error: "team runtime still starting — retry in a few seconds" });
        const sessionId = boardState.sessions[slug];
        result = await sdkTurn(slug, text + PLAIN_NORM, sessionId);
        if (result.sessionId) { boardState.sessions[slug] = result.sessionId; saveState(); }
        if (result.reply) Object.assign(result, extractPlain(result.reply));
      }
      return send(result.ok === false && result.error ? 200 : 200, result);
    }
    if (url.pathname === "/api/debug-health") {
      const h = await teamHealth();
      return send(200, { health: h, teamBase: TEAM_BASE, teamProcAlive: !!teamProc });
    }
    if (url.pathname === "/v2") {
      res.writeHead(302, { location: "/v2/" });
      return res.end();
    }
    if (url.pathname.startsWith("/v2/")) {
      const sub = url.pathname === "/v2/" ? "index.html" : url.pathname.slice(4);
      const fp = join(root, "team", "board-v2", sub.replace(/\.\./g, ""));
      try {
        const data = await readFile(fp);
        const type = fp.endsWith(".css") ? "text/css" : fp.endsWith(".js") ? "text/javascript" : fp.endsWith(".html") ? "text/html" : "application/octet-stream";
        return send(200, data, type);
      } catch { return send(404, { error: "not in the v2 room" }); }
    }
    if (url.pathname === "/api/board") {
      if (req.method === "GET") return send(200, boardState);
      if (req.method === "POST") {
        const body = await readBody();
        if (Array.isArray(body.cards)) boardState.cards = body.cards.slice(0, 500);
        saveState();
        return send(200, { ok: true, cards: boardState.cards.length });
      }
    }
    if (url.pathname === "/api/media") {
      return send(200, { media: boardState.media || [] });
    }
    // ---- UI control plane: the team's hands and eyes -----------------------
    if (url.pathname === "/ui/act" && req.method === "POST") {
      const body = await readBody();
      return send(200, await controlPlane.act(body));
    }
    if (url.pathname === "/ui/see.png") {
      const jpeg = await controlPlane.screenshot();
      return send(200, jpeg, "image/jpeg");
    }
    if (url.pathname === "/ui/record/stop" && req.method === "POST") {
      const result = await controlPlane.stopRecording();
      if (result.ok && result.file) {
        boardState.media = boardState.media || [];
        boardState.media.push({ id: uid(), file: result.file, kind: "session-footage", recorded: new Date().toISOString() });
        saveState();
      }
      return send(200, result);
    }
    if (url.pathname === "/ui/status") {
      return send(200, controlPlane.status());
    }
    if (url.pathname.startsWith("/api/media-file/")) {
      const name = normalize(decodeURIComponent(url.pathname.slice(16)));
      if (name.includes("..")) return send(403, { error: "no" });
      const p = join(root, "board", "media", name);
      if (!existsSync(p)) return send(404, { error: "not found" });
      return send(200, await readFile(p), MIME[extname(p)] || "application/octet-stream");
    }

    // static
    let fp = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
    const full = normalize(join(root, "src", fp));
    if (!full.startsWith(normalize(join(root, "src"))) || !existsSync(full)) return send(404, { error: "not found" });
    return send(200, await readFile(full), MIME[extname(full)] || "text/plain");
  } catch (e) {
    return send(500, { error: String(e).slice(0, 300) });
  }
});

server.listen(PORT, "127.0.0.1", async () => {
  console.log(`boardroom at http://127.0.0.1:${PORT}`);
  ensureTeam();
  if (await teamHealth()) console.log("team runtime already up");
});
