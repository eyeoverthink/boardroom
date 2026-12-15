// crystallize.mjs — the recursion machine.
//
// Doctrine: inference that evaporates is rent. Inference compressed into an
// artifact is property. This is the compressor: it reads the route log —
// messages the system PAID a model to route — and crystallizes them into the
// HDC gate's training, so the gate owns them and the model is never paid
// again for the same shape of question.
//
// The honesty problem with self-distillation: a system training on its own
// outputs can amplify its own errors — the feedback loop eats itself. The
// first live run proved it is not theoretical: the 3B router mislabeled half
// the evidence it was paid for, and the all-or-nothing gate condemned the
// honest half along with the corrupt. The refined law is greedy per-example:
//
//   THE LAW: each candidate must prove itself against the human anchor in
//   sequence. Accept what holds validation accuracy, refuse what degrades
//   it — individually. Corruption burns alone; honesty crystallizes anyway.
//
//   THE ANCHOR: team/hdc-validation.json — human-authored held-out pairs.
//   The machine's labels are evidence; the human's labels are the law.
//
// Run: node crystallize.mjs [--dry]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { trainPrototypes, classify } from "./hdc.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const dry = process.argv.includes("--dry");

const MARGIN_GATE = 0.02;      // same gate the router uses
const MAX_PER_CLASS = 5;       // per run — slow crystallization beats fast drift
const MACHINE_RATIO_CAP = 3;   // machine-labeled may at most triple a class

function loadJsonl(path) {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8").split("\n").filter((l) => l.trim()).map((l) => {
    try { return JSON.parse(l); } catch { return null; }
  }).filter(Boolean);
}

function measure(protos, validation) {
  let correct = 0, gated = 0, gatedCorrect = 0;
  for (const [text, want] of validation) {
    const r = classify(protos, text);
    if (r.cls === want) correct++;
    if (r.margin >= MARGIN_GATE) {
      gated++;
      if (r.cls === want) gatedCorrect++;
    }
  }
  return {
    accuracy: correct / validation.length,
    correct, total: validation.length,
    gated, gatedCorrect,
    gatedAccuracy: gated ? gatedCorrect / gated : 0,
  };
}

export function crystallize({ logPath, trainPath, validPath, skillPath } = {}) {
  const lPath = logPath ?? join(root, "board", "route-log.jsonl");
  const tPath = trainPath ?? join(root, "team", "hdc-training.json");
  const vPath = validPath ?? join(root, "team", "hdc-validation.json");
  const sPath = skillPath ?? join(root, "board", "skills", "hdc-router.json");

  const log = loadJsonl(lPath);
  const training = JSON.parse(readFileSync(tPath, "utf8"));
  const validation = JSON.parse(readFileSync(vPath, "utf8"));

  // evidence the system PAID for: messages the model router labeled.
  // hdc-gate events are already owned — nothing to crystallize.
  const paid = log.filter((e) => e.via === "model+gate" && e.slug && e.text);
  if (paid.length === 0) {
    return { outcome: "no-evidence", detail: "no model-routed events in the log yet — nothing paid for, nothing to crystallize" };
  }

  const baseline = measure(trainPrototypes(training), validation);

  // dedupe: repeated evidence is one lesson; already-crystallized text is no lesson
  const candidates = [];
  const seen = new Set();
  for (const e of paid) {
    const key = e.slug + "|" + e.text.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (!training[e.slug]) continue; // labels for seats we don't train — skipped (this held even before the self-dealing patch)
    const existing = training[e.slug].map((x) => (typeof x === "string" ? x : x.text).trim().toLowerCase());
    if (existing.includes(e.text.trim().toLowerCase())) continue;
    candidates.push(e);
  }

  // caps: slow crystallization beats fast drift
  const perClass = {};
  const machineCount = {};
  for (const [cls, examples] of Object.entries(training)) {
    machineCount[cls] = examples.filter((x) => typeof x === "object" && x.machine).length;
  }
  const capped = [];
  for (const e of candidates) {
    perClass[e.slug] = perClass[e.slug] ?? 0;
    if (perClass[e.slug] >= MAX_PER_CLASS) continue;
    const humanCount = (training[e.slug] ?? []).filter((x) => typeof x === "string").length;
    if ((machineCount[e.slug] ?? 0) >= humanCount * MACHINE_RATIO_CAP) continue;
    perClass[e.slug]++;
    machineCount[e.slug] = (machineCount[e.slug] ?? 0) + 1;
    capped.push(e);
  }

  if (capped.length === 0) {
    return { outcome: "nothing-new", detail: `${paid.length} paid events, all already crystallized or capped`, baseline };
  }

  // the greedy measurement gate: each candidate must prove itself against the
  // anchor in sequence. order-dependence is honest and documented — the log
  // order is the evidence's own order.
  const evolving = {};
  for (const [cls, examples] of Object.entries(training)) {
    evolving[cls] = examples.map((x) => (typeof x === "string" ? x : x.text));
  }
  let currentMeasure = baseline;
  const crystallized = [];
  const refusals = [];
  for (const e of capped) {
    const trial = {};
    for (const [cls, ex] of Object.entries(evolving)) trial[cls] = ex.slice();
    trial[e.slug].push(e.text.trim().toLowerCase());
    const trialMeasure = measure(trainPrototypes(trial), validation);
    if (trialMeasure.accuracy >= currentMeasure.accuracy && trialMeasure.gatedAccuracy >= currentMeasure.gatedAccuracy - 0.001) {
      evolving[e.slug] = trial[e.slug];
      currentMeasure = trialMeasure;
      crystallized.push({ slug: e.slug, text: e.text.slice(0, 80), verdict: "crystallized — held the anchor" });
    } else {
      refusals.push({
        slug: e.slug,
        text: e.text.slice(0, 80),
        verdict: `refused — would degrade the human anchor (${trialMeasure.correct}/${trialMeasure.total} vs ${currentMeasure.correct}/${currentMeasure.total})`,
      });
    }
  }

  const outcome = crystallized.length === 0 ? "rejected" : refusals.length ? "partial" : "promoted";
  const record = {
    at: new Date().toISOString(),
    outcome,
    candidatesConsidered: candidates.length,
    crystallizedCount: crystallized.length,
    refusedCount: refusals.length,
    crystallized,
    refusals,
    baseline,
    after: currentMeasure,
    why: crystallized.length
      ? `${crystallized.length} examples crystallized against the human anchor (${currentMeasure.correct}/${currentMeasure.total} validation vs baseline ${baseline.correct}/${baseline.total}); ${refusals.length} refused as corruption — each example proved itself or burned alone`
      : `every candidate would degrade the human anchor — the machine's labels are not yet knowledge`,
  };

  if (crystallized.length && !dry) {
    const out = {};
    for (const [cls, examples] of Object.entries(training)) out[cls] = examples.slice();
    for (const c of crystallized) {
      const e = capped.find((x) => x.slug === c.slug && x.text.slice(0, 80) === c.text);
      if (e) out[e.slug].push({ text: e.text.trim().toLowerCase(), machine: true, crystallizedAt: record.at, source: e.via });
    }
    writeFileSync(tPath, JSON.stringify(out, null, 1) + "\n");
  }

  // verdicts land in the skill registry either way — refusal is knowledge too
  if (!dry && existsSync(sPath)) {
    const skill = JSON.parse(readFileSync(sPath, "utf8"));
    skill.evidence.crystallizations = skill.evidence.crystallizations ?? [];
    skill.evidence.crystallizations.push(record);
    writeFileSync(sPath, JSON.stringify(skill, null, 1) + "\n");
  }

  return { ...record, dryRun: dry };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1].replace(/^file:\/\/\//, "")) {
  const result = crystallize();
  console.log(JSON.stringify(result, null, 1));
  if (result.outcome === "rejected") process.exit(3); // rejection is information, not failure
}
