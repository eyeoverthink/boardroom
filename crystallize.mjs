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
// defense is the same as everywhere else in the organism: a deterministic
// gate, anchored on data the machine did not label.
//
//   THE ANCHOR: team/hdc-validation.json — human-authored held-out pairs.
//   Machine-labeled examples may only be promoted if adding them does not
//   degrade measured accuracy on the human set. The machine's labels are
//   evidence; the human's labels are the law.
//
//   promote:  candidate accuracy >= baseline accuracy, margins intact
//   reject:   otherwise — recorded, not silent
//
// Run: node crystallize.mjs [--dry]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { trainPrototypes, classify, similarity, encodeText } from "./hdc.mjs";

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
  const log = loadJsonl(logPath ?? join(root, "board", "route-log.jsonl"));
  const training = JSON.parse(readFileSync(trainPath ?? join(root, "team", "hdc-training.json"), "utf8"));
  const validation = JSON.parse(readFileSync(validPath ?? join(root, "team", "hdc-validation.json"), "utf8"));

  // evidence the system PAID for: messages the model router labeled.
  // hdc-gate events are already owned — nothing to crystallize.
  const paid = log.filter((e) => e.via === "model+gate" && e.slug && e.text);
  if (paid.length === 0) {
    return { outcome: "no-evidence", detail: "no model-routed events in the log yet — nothing paid for, nothing to crystallize" };
  }

  const baseline = measure(trainPrototypes(training), validation);

  // dedupe against what the gate already knows: if the gate already classifies
  // a candidate confidently, it carries no new information.
  const protos = trainPrototypes(training);
  const candidates = [];
  const seen = new Set();
  for (const e of paid) {
    const key = e.slug + "|" + e.text.trim().toLowerCase();
    if (seen.has(key)) continue;                       // repeated evidence, one lesson
    seen.add(key);
    if (!training[e.slug]) continue;                   // label for a seat we don't train — skip
    if (training[e.slug].some((t) => t.trim().toLowerCase() === e.text.trim().toLowerCase())) continue; // already crystallized
    candidates.push(e);
  }

  // caps: slow crystallization beats fast drift
  const perClass = {};
  const machineCount = {};
  for (const [cls, examples] of Object.entries(training)) {
    machineCount[cls] = examples.filter((x) => typeof x === "object" && x.machine).length;
  }
  const accepted = [];
  for (const e of candidates) {
    perClass[e.slug] = perClass[e.slug] ?? 0;
    if (perClass[e.slug] >= MAX_PER_CLASS) continue;
    const humanCount = (training[e.slug] ?? []).filter((x) => typeof x === "string").length;
    if ((machineCount[e.slug] ?? 0) >= humanCount * MACHINE_RATIO_CAP) continue;
    perClass[e.slug]++;
    machineCount[e.slug] = (machineCount[e.slug] ?? 0) + 1;
    accepted.push(e);
  }

  if (accepted.length === 0) {
    return { outcome: "nothing-new", detail: `${paid.length} paid events, all already crystallized or capped`, baseline };
  }

  // the measurement gate: build candidate training, measure against the anchor
  const candidateTraining = {};
  for (const [cls, examples] of Object.entries(training)) {
    candidateTraining[cls] = examples.map((x) => (typeof x === "string" ? x : x.text));
  }
  for (const e of accepted) {
    candidateTraining[e.slug].push(e.text.trim().toLowerCase());
  }
  const candidate = measure(trainPrototypes(candidateTraining), validation);

  const promote = candidate.accuracy >= baseline.accuracy && candidate.gatedAccuracy >= baseline.gatedAccuracy - 0.001;

  const record = {
    at: new Date().toISOString(),
    outcome: promote ? "promoted" : "rejected",
    candidatesConsidered: candidates.length,
    accepted: accepted.length,
    examples: accepted.map((e) => ({ slug: e.slug, text: e.text.slice(0, 80) })),
    baseline, candidate,
    why: promote
      ? `accuracy held on the human anchor (${candidate.correct}/${candidate.total} vs baseline ${baseline.correct}/${baseline.total}) — the machine's labels cost nothing to keep`
      : `accuracy on the human anchor would degrade (${candidate.correct}/${candidate.total} vs baseline ${baseline.correct}/${baseline.total}) — the machine's labels are not yet knowledge`,
  };

  if (promote && !dry) {
    // write training with provenance: machine examples carry their origin
    const out = {};
    for (const [cls, examples] of Object.entries(training)) out[cls] = examples.slice();
    for (const e of accepted) {
      out[e.slug].push({ text: e.text.trim().toLowerCase(), machine: true, crystallizedAt: record.at, source: e.via });
    }
    writeFileSync(trainPath ?? join(root, "team", "hdc-training.json"), JSON.stringify(out, null, 1) + "\n");
  }

  // the promotion/rejection record goes in the skill registry regardless —
  // a rejection is knowledge too: it says this shape of evidence is not yet compressible
  if (!dry && existsSync(skillPath ?? join(root, "board", "skills", "hdc-router.json"))) {
    const sp = skillPath ?? join(root, "board", "skills", "hdc-router.json");
    const skill = JSON.parse(readFileSync(sp, "utf8"));
    const list = promote ? "promotions" : "rejections";
    skill.evidence[list] = skill.evidence[list] ?? [];
    skill.evidence[list].push(record);
    writeFileSync(sp, JSON.stringify(skill, null, 1) + "\n");
  }

  return { ...record, dryRun: dry };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1].replace(/^file:\/\/\//, "")) {
  const result = crystallize();
  console.log(JSON.stringify(result, null, 1));
  if (result.outcome === "rejected") process.exit(3); // distinct code: rejection is information, not failure
}
