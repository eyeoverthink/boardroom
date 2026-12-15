// Supervisor — keeps the organism alive. Spawns every service, restarts any
// that die, waits for real readiness (not just open ports) before calling the
// system up, and writes board/supervisor-status.json so anything can inspect
// what is running. Zero dependencies; plain node.
//
//   node supervisor.mjs            run in the foreground (logs to stdout)
//   Start-Boardroom.cmd            Windows double-click launcher
//
// Services are data. Each: name, cwd, command, args, readiness probe. A service
// that exits is respawned with backoff (1s, doubling to 30s max, reset after a
// minute of stable runtime). This is the fix for "reboot the machine and
// nothing comes back" — one launcher brings back the whole organism.
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL(".", import.meta.url));
const factoryRoot = join(root, "..", "AUTONOMOUS-AGENT-FACTORY");

const SERVICES = [
  {
    name: "factory",
    cwd: factoryRoot,
    args: ["server.mjs"],
    probe: "http://127.0.0.1:4387/api/capabilities",
  },
  {
    name: "mcp-bridge",
    cwd: factoryRoot,
    args: ["mcp-bridge.mjs"],
    probe: "http://127.0.0.1:4390/mcp",
    probeMethod: "POST",
    probeHeaders: () => ({
      "content-type": "application/json",
      authorization: "Bearer " + readToken(factoryRoot),
    }),
    probeBody: JSON.stringify({ jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "supervisor", version: "1" } } }),
    dependsOn: "factory",
  },
  {
    name: "commission-bridge",
    cwd: root,
    args: ["commission-server.mjs"],
    probe: "http://127.0.0.1:4391/mcp",
    probeMethod: "POST",
    probeHeaders: () => ({
      "content-type": "application/json",
      authorization: "Bearer " + readToken(join(root, "board")),
    }),
    probeBody: JSON.stringify({ jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "supervisor", version: "1" } } }),
  },
  {
    name: "boardroom",
    cwd: root,
    args: ["server.mjs"],
    probe: "http://127.0.0.1:4610/api/ready",
    dependsOn: "factory",
  },
];

function readToken(dir) {
  try {
    return readFileSync(join(dir, ".mcp-token"), "utf8").trim();
  } catch { return ""; }
}

const state = {};
for (const s of SERVICES) {
  state[s.name] = { status: "down", pid: null, restarts: 0, lastExit: null, readySince: null };
}

function writeStatus() {
  try {
    mkdirSync(join(root, "board"), { recursive: true });
    writeFileSync(
      join(root, "board", "supervisor-status.json"),
      JSON.stringify({ at: new Date().toISOString(), services: state }, null, 1)
    );
  } catch {}
}

async function probe(svc) {
  try {
    const headers = svc.probeHeaders ? svc.probeHeaders() : {};
    const r = await fetch(svc.probe, {
      method: svc.probeMethod || "GET",
      headers,
      body: svc.probeBody,
      signal: AbortSignal.timeout(4000),
    });
    return r.status < 500; // 401/404 still prove the process answers; 5xx means broken
  } catch { return false; }
}

function start(svc) {
  const st = state[svc.name];
  if (st.proc && !st.proc.killed) return; // already running
  const proc = spawn(process.execPath, svc.args, {
    cwd: svc.cwd,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  st.proc = proc;
  st.pid = proc.pid;
  st.status = "starting";
  st.startedAt = Date.now();
  writeStatus();
  log(svc.name, `started pid ${proc.pid}`);
  proc.stdout.on("data", (d) => process.stdout.write(`[${svc.name}] ` + d));
  proc.stderr.on("data", (d) => process.stdout.write(`[${svc.name}!] ` + d));
  proc.on("exit", (code, sig) => {
    st.status = "down";
    st.pid = null;
    st.proc = null;
    st.lastExit = { code, sig, at: new Date().toISOString() };
    st.restarts += 1;
    writeStatus();
    log(svc.name, `exited code=${code} sig=${sig} — respawning`);
    const uptime = Date.now() - (st.startedAt || 0);
    st.backoff = uptime > 60000 ? 1000 : Math.min((st.backoff || 1000) * 2, 30000);
    setTimeout(() => start(svc), st.backoff);
  });
}

function log(name, msg) {
  console.log(`[supervisor ${new Date().toISOString()}] ${name}: ${msg}`);
}

// readiness loop: probe each service; a service that answers is "ready".
// dependencies are respected in start order only — probes run for everything.
async function readinessLoop() {
  for (;;) {
    for (const svc of SERVICES) {
      const st = state[svc.name];
      if (!st.proc) {
        // respect dependency ordering: only start when the dependency is ready
        if (svc.dependsOn && state[svc.dependsOn].status !== "ready") continue;
        start(svc);
        continue;
      }
      if (st.status === "ready") continue;
      if (await probe(svc)) {
        st.status = "ready";
        st.readySince = new Date().toISOString();
        writeStatus();
        log(svc.name, "ready — probe passes");
      }
    }
    writeStatus();
    await new Promise((r) => setTimeout(r, 2500));
  }
}

// clean shutdown: kill children when the supervisor dies
function shutdown() {
  for (const svc of SERVICES) {
    const st = state[svc.name];
    if (st.proc) {
      try { st.proc.kill(); } catch {}
    }
  }
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

// single-instance lock: two supervisors fight over ports and crash-loop the
// services they are meant to keep alive (observed live). A live pid in the
// lock file means refuse to start.
const PID_FILE = join(root, "board", "supervisor.pid");
try {
  const existing = Number(readFileSync(PID_FILE, "utf8"));
  if (existing && existing !== process.pid) {
    try {
      process.kill(existing, 0);
      console.error("supervisor already running as pid " + existing + " — refusing to start a duplicate");
      process.exit(1);
    } catch {}
  }
} catch {}
writeFileSync(PID_FILE, String(process.pid));

log("supervisor", "starting — services: " + SERVICES.map((s) => s.name).join(", "));
readinessLoop();
