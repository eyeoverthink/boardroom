// Boardroom — plug-and-play executive team interface.
// Zero-dependency Node server: static UI, seat roster, turn proxy, board persistence.
// The team runtime is `agent-sdk serve` over team/; the boardroom shells the SDK
// CLI for turns so session continuity is handled by the runtime, not reimplemented.
import { controlPlane } from "./control-plane.mjs";
import { detect, SealSession, MEMBRANE_NOTE } from "./membrane.mjs";
import { trainPrototypes, classify } from "./hdc.mjs";
import { createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync, readFileSync, appendFileSync, mkdirSync } from "node:fs";
import { ensureGenesis, loadSkills, recordUse } from "./skills.mjs";
import { appendChain } from "./chainlog.mjs";
import { execute, HDC_ROUTE_PROGRAM } from "./skillvm.mjs";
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
// readiness is stronger than health: the runtime answers AND every cloud seat
// is enumerated. Health alone races the boot — the HTTP listener comes up
// before seats finish loading, which is exactly the failure that made turns
// vanish into 503s during early sessions.
async function teamReady() {
  try {
    const r = await fetch(`${TEAM_BASE}/v1/health`, { signal: AbortSignal.timeout(2500) });
    if (!r.ok) return { ready: false, why: "runtime not answering" };
    const body = await r.json().catch(() => ({}));
    const txt = JSON.stringify(body);
    const missing = config.seats.filter((s) => s.kind !== "ollama" && !txt.includes(s.slug)).map((s) => s.slug);
    if (missing.length) return { ready: false, why: "seats still loading: " + missing.join(", ") };
    return { ready: true };
  } catch { return { ready: false, why: "runtime not answering" }; }
}


// ---- HDC routing gate: the cheap deterministic layer proposes ------------------
// Prototypes trained from team/hdc-training.json. High-margin classifications
// route free; close calls escalate to the model router. The margin gate is the
// honest measure — it reports exactly when it does not know.
let hdcPrototypes = null;
try {
  const training = JSON.parse(readFileSync(join(root, "team", "hdc-training.json"), "utf8"));
  hdcPrototypes = trainPrototypes(training);
} catch (e) {
  console.error('hdc training failed to load — the gate is off and every routing costs a model call:', String((e && e.message) || e).slice(0, 120));
}

// the crystalline lattice: genesis skill registered at boot, route log opened.
// every routing event is evidence — the crystallizer feeds on this log.
ensureGenesis();
const ROUTE_LOG = join(root, "board", "route-log.jsonl");
mkdirSync(join(root, "board"), { recursive: true });
function logRoute(entry) {
  try {
    appendChain(ROUTE_LOG, { at: new Date().toISOString(), ...entry });
  } catch { /* evidence loss must never break routing itself */ }
}


// ---- privacy membrane: seal what crosses to cloud inference -------------------
// Per-seat persistent sessions keep placeholders stable across a conversation
// (one placeholder must mean the same value in turn 9 as in turn 1). Local seats
// (ollama) never cross, so they are never sealed. The membrane covers the
// message channel only — file contents officers read through their own tools
// travel inside the runtime and are NOT covered. Crossings are logged with
// keyed HMAC tags so the record proves what was withheld without revealing it.
const membraneKeyFile = join(root, "board", ".membrane-key");
let membraneKey;
try {
  membraneKey = existsSync(membraneKeyFile) ? (await readFile(membraneKeyFile, "utf8")).trim() : null;
  if (!membraneKey) {
    membraneKey = randomBytes(32).toString("hex");
    await writeFile(membraneKeyFile, membraneKey, { mode: 0o600 });
  }
} catch { membraneKey = randomBytes(32).toString("hex"); }
const membraneTag = (v) => createHmac("sha256", membraneKey).update(String(v).toLowerCase()).digest("hex").slice(0, 16);
const seatSessions = new Map(); // slug -> SealSession
let membraneTerms = [];
try { membraneTerms = JSON.parse(await readFile(join(root, "board", "membrane-terms.json"), "utf8")); } catch {}

function membraneLog(entry) {
  const line = JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n";
  import("node:fs/promises").then(({ appendFile }) => appendFile(join(root, "board", "membrane-crossings.jsonl"), line)).catch(() => {});
}

function sealForCloud(slug, text) {
  let session = seatSessions.get(slug);
  if (!session) { session = new SealSession(); seatSessions.set(slug, session); }
  const spans = detect(text, { terms: membraneTerms });
  const sealed = session.apply(text, spans);
  const audit = session.audit(JSON.stringify(sealed));
  return { sealed, session, spans, audit };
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
          // the capture doctrine: the CLI stream carries the operational
          // trace of the turn — tool calls, step events, everything the
          // model emitted. it used to be regexed for three fields and
          // discarded. bounded capture instead: raw stream, tail 48KB.
          // inference output is information; information does not evaporate.
          trace: both.slice(-49152),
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
const PLAIN_NORM = "\n\n(room norm: end your reply with one line starting exactly with \"plain:\" — one sentence saying what you concluded or did, in words a non-technical business owner understands.  if your reply settles something the owner should hold you to, also emit one line starting exactly with \"decision:\" — the decision in one clause, then \"check:\" and how anyone verifies it. only when something is actually decided.)";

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

// ---- decision capture: what the board settles becomes a table object ---------
async function captureDecisions(slug, reply) {
  try {
    const lines = String(reply).split("\n");
    const out = [];
    for (const line of lines) {
      const m = line.match(/^decision:\s*(.+?)(?:\s+check:\s*(.+))?$/i);
      if (m) out.push({ id: randomBytes(6).toString("hex"), seat: slug, text: m[1].trim().slice(0, 300), check: (m[2] || "").trim().slice(0, 300), at: new Date().toISOString() });
    }
    if (out.length) {
      const { appendFile } = await import("node:fs/promises");
      await mkdir(join(root, "board"), { recursive: true });
      await appendFile(join(root, "board", "decisions.jsonl"), out.map((d) => JSON.stringify(d)).join("\n") + "\n");
    }
  } catch {}
}
async function readDecisions() {
  try {
    const rawD = await readFile(join(root, "board", "decisions.jsonl"), "utf8");
    return rawD.trim().split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean).slice(-100);
  } catch { return []; }
}

// ---- persistent turns: results survive client disconnects and server crashes
const TURNS_DIR = join(root, "board", "turns");
async function writeTurn(rec) {
  await mkdir(TURNS_DIR, { recursive: true });
  await writeFile(join(TURNS_DIR, rec.id + ".json"), JSON.stringify(rec, null, 1));
}
async function reapOrphanedTurns() {
  try {
    const { readdir } = await import("node:fs/promises");
    for (const f of await readdir(TURNS_DIR)) {
      if (!f.endsWith(".json")) continue;
      try {
        const rec = JSON.parse(await readFile(join(TURNS_DIR, f), "utf8"));
        if (rec.status === "running") {
          rec.status = "error";
          rec.error = "the server restarted mid-turn — nothing was lost on disk, but this turn died with the old process. ask again.";
          rec.orphaned = true;
          await writeFile(join(TURNS_DIR, f), JSON.stringify(rec, null, 1));
        }
      } catch {}
    }
  } catch {}
}
async function runTurn(seat, slug, text, history, turnId) {
  const rec = { id: turnId, seat: slug, status: "running" };
  try {
    let result;
    if (seat.kind === "ollama") {
      result = await wildcardTurn(seat, text, Array.isArray(history) ? history : []);
    } else {
      const sessionId = boardState.sessions[slug];
      const crossing = sealForCloud(slug, text);
      if (!crossing.audit.clean) {
        membraneLog({ event: "blocked", seat: slug, leaks: crossing.audit.leaks });
        result = { ok: false, error: `membrane blocked this message: ${[...new Set(crossing.audit.leaks)].join(", ")} value(s) would have left the machine. Reword or use the local seat.` };
      } else {
        const membranePrefix = crossing.session.size ? MEMBRANE_NOTE + "\n\n" : "";
        result = await sdkTurn(slug, membranePrefix + crossing.sealed + PLAIN_NORM, sessionId);
        if (result.sessionId) { boardState.sessions[slug] = result.sessionId; saveState(); }
        if (result.reply) {
          result.reply = crossing.session.unseal(result.reply);
          Object.assign(result, extractPlain(result.reply));

        }
        if (crossing.session.size) {
          result.sealed = { withheld: { ...crossing.session.counts }, total: crossing.session.size };
          membraneLog({ event: "crossing", seat: slug, withheld: crossing.session.counts, total: crossing.session.size, tags: crossing.session.values().map((v) => ({ type: v.type, tag: membraneTag(v.value) })), outboundSha256: createHmac("sha256", membraneKey).update(JSON.stringify(crossing.sealed)).digest("hex").slice(0, 24) });
        }
      }
    }
    if (result.reply) captureDecisions(slug, result.reply);
    Object.assign(rec, result, { status: result.error && !result.reply ? "error" : "done", finishedAt: new Date().toISOString() });
  } catch (e) {
    Object.assign(rec, { status: "error", error: String((e && e.message) || e), finishedAt: new Date().toISOString() });
  }
  await writeTurn(rec);
  if (boardState.inflight && boardState.inflight[slug] === turnId) {
    delete boardState.inflight[slug];
    saveState();
  }
}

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
      if (seat.kind !== "ollama") {
        const rd = await teamReady();
        if (!rd.ready) return send(503, { error: "team runtime not ready — " + rd.why + ". retry in a few seconds" });
      }
      const turnId = randomBytes(8).toString("hex");
      const rec = { id: turnId, seat: slug, status: "running", createdAt: new Date().toISOString(), text: text.slice(0, 500) };
      await writeTurn(rec);
      boardState.inflight = boardState.inflight || {};
      boardState.inflight[slug] = turnId;
      saveState();
      // async: the turn outlives this HTTP response — results persist to disk
      runTurn(seat, slug, text, history, turnId).catch(() => {});
      return send(202, { turnId, status: "running" });
    }
    if (url.pathname.startsWith("/api/turns/") && req.method === "GET") {
      const id = url.pathname.slice("/api/turns/".length).replace(/[^a-f0-9]/g, "");
      try {
        const rec = JSON.parse(await readFile(join(root, "board", "turns", id + ".json"), "utf8"));
        return send(200, rec);
      } catch { return send(404, { error: "unknown turn" }); }
    }
    if (url.pathname === "/api/harvest" && req.method === "GET") {
      const { harvestAndPersist } = await import("./harvest.mjs");
      const report = await harvestAndPersist();
      return send(200, report);
    }
    if (url.pathname === "/api/ready" && req.method === "GET") {
      const rd = await teamReady();
      return send(rd.ready ? 200 : 503, rd);
    }
    if (url.pathname === "/api/route" && req.method === "POST") {
      const { text } = await readBody();
      if (!text || !text.trim()) return send(400, { error: "empty text" });
      // the HDC gate: milliseconds, zero cost. margin >= 0.02 routes free.
      if (hdcPrototypes) {
        const vmResult = execute(HDC_ROUTE_PROGRAM, { input: text, protos: hdcPrototypes });
        const out = vmResult.output || { kind: "error", why: "no emit" };
        const verdict = out.kind === "error"
          ? classify(hdcPrototypes, text) // executor faulted — substrate fallback
          : out.kind === "verdict"
            ? { cls: out.cls, score: out.score, margin: out.margin, runnerUp: out.runnerUp, viaVM: true }
            : { cls: (out.near || ""), margin: out.margin ?? 0, declined: true, viaVM: true };
        const seatOk = config.seats.some((s) => s.slug === verdict.cls);
        if (seatOk && verdict.margin >= 0.02) {
          logRoute({ text: text.slice(0, 600), via: "hdc-gate", slug: verdict.cls, margin: Number(verdict.margin.toFixed(4)) });
          recordUse("hdc-router");
          const skills = loadSkills();
          const saved = skills["hdc-router"] ? skills["hdc-router"].usage.savedCalls : 0;
          return send(200, { routed: true, slug: verdict.cls, via: "hdc-gate", margin: Number(verdict.margin.toFixed(4)), cost: 0, skill: { id: "hdc-router", savedCalls: saved } });
        }
        // close call — the HDC decline is evidence too: log it so the crystallizer sees what the gate refuses
        logRoute({ text: text.slice(0, 600), via: "hdc-decline", slug: verdict.cls, margin: Number(verdict.margin.toFixed(4)) });
        // close call — falls through to the model router as arbitrator
      }
      const wild = config.seats.find((s) => s.kind === "ollama");
      if (!wild) return send(200, { routed: false, why: "no local seat to route with" });
      // the arbiter is not a candidate: a router that may nominate itself will.
      const laneSeats = config.seats.filter((s) => s.slug !== wild.slug);
      const seatList = laneSeats.map((s) => s.slug + " (" + (s.lane || s.title || "") + ")").join("; ");
      const prompt = "You are a router. Pick exactly one seat for this message. Seats: " + seatList + ". Reply with ONLY the seat slug, nothing else. Message: " + text.slice(0, 600);
      try {
        const r = await fetch(wild.endpoint || "http://127.0.0.1:11434/v1/chat/completions", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ model: wild.model, messages: [{ role: "user", content: prompt }], stream: false }),
          signal: AbortSignal.timeout(20000),
        });
        if (!r.ok) return send(200, { routed: false, why: "router endpoint " + r.status });
        const d = await r.json();
        const raw2 = String(d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content || "").trim().toLowerCase();
        // the gate: the proposal only counts if it is exactly a real seat slug.
        // anything else — prose, hallucinated seats, empty — fails closed to keywords.
        const proposed = laneSeats.find((s) => raw2 === s.slug || raw2.split(/[^a-z0-9-]/).includes(s.slug));
        if (!proposed) return send(200, { routed: false, why: "router proposed nothing the gate accepts", raw: raw2.slice(0, 60) });
        logRoute({ text: text.slice(0, 600), via: "model+gate", slug: proposed.slug });
        return send(200, { routed: true, slug: proposed.slug, via: "model+gate", cost: "1 model call — crystallizable evidence" });
      } catch {
        return send(200, { routed: false, why: "router offline" });
      }
    }
    if (url.pathname === "/api/decisions" && req.method === "GET") {
      return send(200, { decisions: await readDecisions() });
    }
    if (url.pathname === "/api/skills" && req.method === "GET") {
      return send(200, { skills: loadSkills() });
    }
    if (url.pathname === "/api/verify-chain" && req.method === "GET") {
      const { verifyChain } = await import("./chainlog.mjs");
      return send(200, verifyChain(ROUTE_LOG));
    }
    if (url.pathname === "/api/inflight" && req.method === "GET") {
      return send(200, { inflight: boardState.inflight || {} });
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
reapOrphanedTurns();
  console.log(`boardroom at http://127.0.0.1:${PORT}`);
  ensureTeam();
  if (await teamHealth()) console.log("team runtime already up");
});
