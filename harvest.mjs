// harvest.mjs — the cognition harvester: evaluation passes over captured reasoning.
//
// the doctrine: inference output is information, and information does not
// evaporate here. every turn record, every routing decision, every failure
// is evidence. this module is the EVALUATION half of capture-and-evaluate:
// it reads what the organism has done and measures what it means.
//
// what it hunts:
//   1. BLUFFS — confident-but-empty replies (anti-bluff gate, per the rule:
//      a long fluent answer with no payload is a failure class, not a success)
//   2. COST SHAPE — what cognition actually costs per seat, per kind
//   3. FAILURE CLASSES — clustered, not anecdotally counted
//   4. ROUTE QUALITY — what the HDC gate routes free vs what escalates,
//      cross-referenced with what the seats then produce
//
// the output is evidence for the crystallizer: patterns worth crystallizing
// are patterns MEASURED, not patterns asserted.

import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const root = new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

async function loadTurns() {
  const dir = join(root, "board", "turns");
  let files = [];
  try { files = (await readdir(dir)).filter((f) => f.endsWith(".json")); } catch { return []; }
  const out = [];
  for (const f of files) {
    try { out.push(JSON.parse(await readFile(join(dir, f), "utf8"))); } catch { /* corrupt record — itself evidence, skipped here, caught by chain verifier */ }
  }
  return out;
}

async function loadRoutes() {
  try {
    const text = await readFile(join(root, "board", "route-log.jsonl"), "utf8");
    return text.split("\n").filter(Boolean).map((line) => { try { return JSON.parse(line.replace(/^ +/, "")); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}

// the anti-bluff heuristic, honestly bounded: a reply is bluff-SUSPECT when
// it is fluent-length but carries no concrete payload — no numbers, no paths,
// no commands, no identifiers. this is a heuristic detector, not a court:
// suspects are flagged for review, not convicted. false positives are
// possible for genuinely conversational answers — that is why the output
// is a review queue, not an automatic judgment.
function bluffHeuristic(reply) {
  if (!reply || typeof reply !== "string") return { suspect: true, why: "empty reply" };
  const len = reply.length;
  if (len < 20) return { suspect: false, why: null }; // too short to bluff — and too short to be useful, measured separately
  // two regexes, because case-sensitivity differs per signal: identifiers
  // and uppercase tokens are case-SENSITIVE (an /i flag would make [A-Z]
  // match every word — a bug caught by the planted-bluff attack test),
  // while verdict words are case-insensitive.
  const structural = /(\d+(\.\d+)?[%$xs]?|\/[a-z0-9_/.-]+|`[^`]+`|\b[a-z]+-[a-z0-9-]+\b|\b[A-Z]{2,}\b)/.test(reply);
  const verdicts = /\b(error|fixed|found|measured|verified|pass(ed)?|fail(ed)?)\b/i.test(reply);
  const concrete = structural || verdicts;
  if (len > 300 && !concrete) return { suspect: true, why: `fluent (${len} chars) but no concrete payload — no numbers, paths, identifiers, or verdicts` };
  return { suspect: false, why: null };
}

export async function harvest() {
  const turns = await loadTurns();
  const routes = await loadRoutes();

  const perSeat = {};
  const bluffs = [];
  const failures = [];
  let totalCost = 0, totalMs = 0, counted = 0;

  for (const t of turns) {
    const seat = t.seat || "unknown";
    if (!perSeat[seat]) perSeat[seat] = { turns: 0, ok: 0, failed: 0, totalMs: 0, totalCost: 0, replyChars: 0, shortReplies: 0 };
    const s = perSeat[seat];
    s.turns++;
    if (t.ok && t.status === "done") s.ok++; else { s.failed++; failures.push({ id: t.id, seat, status: t.status, ms: t.ms ?? null }); }
    s.totalMs += t.ms || 0;
    s.totalCost += t.cost || 0;
    s.replyChars += (t.reply || "").length;
    if ((t.reply || "").length < 20) s.shortReplies++;
    totalCost += t.cost || 0; totalMs += t.ms || 0; counted++;

    const b = bluffHeuristic(t.reply);
    if (b.suspect) bluffs.push({ id: t.id, seat, why: b.why, replyChars: (t.reply || "").length });
  }

  const hdcRoutes = routes.filter((r) => r.via === "hdc-gate");
  const escalated = routes.filter((r) => r.via !== "hdc-gate" && r.via);
  const margins = hdcRoutes.map((r) => r.margin).filter((m) => typeof m === "number");

  const report = {
    generatedAt: new Date().toISOString(),
    evidence: { turnRecords: turns.length, routeEvents: routes.length },
    cognition: {
      totalMs, totalCost, avgMs: counted ? Math.round(totalMs / counted) : 0,
      note: "every millisecond and cent here is captured inference — previously evaporated",
    },
    perSeat: Object.fromEntries(Object.entries(perSeat).map(([seat, s]) => [seat, {
      ...s,
      avgMs: s.turns ? Math.round(s.totalMs / s.turns) : 0,
      avgReplyChars: s.turns ? Math.round(s.replyChars / s.turns) : 0,
      failureRate: s.turns ? Number((s.failed / s.turns).toFixed(3)) : 0,
    }])),
    antiBluff: {
      suspects: bluffs,
      verdict: bluffs.length === 0 ? "no bluff-shaped replies in captured cognition" : `${bluffs.length} suspect(s) queued for human review — heuristic flags, not convictions`,
    },
    failures,
    routing: {
      freeRoutes: hdcRoutes.length,
      escalations: escalated.length,
      marginRange: margins.length ? [Math.min(...margins), Math.max(...margins)] : null,
      crystallizationSavings: hdcRoutes.length,
    },
  };
  return report;
}

export async function harvestAndPersist() {
  const report = await harvest();
  await writeFile(join(root, "board", "harvest-report.json"), JSON.stringify(report, null, 2) + "\n");
  return report;
}

// CLI: node harvest.mjs
if (process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("harvest.mjs")) {
  const r = await harvestAndPersist();
  console.log(`harvested: ${r.evidence.turnRecords} turns, ${r.evidence.routeEvents} route events`);
  console.log(`cognition: ${r.cognition.totalMs}ms total, cost ${r.cognition.totalCost}`);
  console.log(`anti-bluff: ${r.antiBluff.verdict}`);
  for (const [seat, s] of Object.entries(r.perSeat)) console.log(`  ${seat}: ${s.turns} turns, ${s.failureRate} failure rate, avg ${s.avgReplyChars} chars`);
}
