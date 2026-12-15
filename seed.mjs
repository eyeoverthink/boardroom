// seed.mjs — portable capability. The QR vision in its honest form.
//
// February's design said: scan a code, restore the system, no weights, no
// training data. That was impossible for a brain — you cannot compress 86GB
// of weights into seed constants. But the organism's CAPABILITY — what it
// crystallized out of inference — is genuinely kilobytes. This is the export:
// everything the organism owns that inference paid for, in one hash-sealed
// artifact small enough to print.
//
// a seed contains:
//   training    — the HDC routing knowledge (human examples + crystallized
//                 machine examples, provenance intact)
//   validation  — the human anchor, the law (without it training is unverifiable)
//   skills      — the crystalline lattice: evidence, usage ledgers, IR programs
//   manifest    — what, when, how much, and the hash that seals it
//
// a seed does NOT contain: evidence logs, turn history, decisions — those are
// the organism's memory, not its capability. memory is big; capability is small.
// that distinction is the entire point.
//
//   node seed.mjs export           writes board/seed/organism-seed.json
//   node seed.mjs verify <file>    re-seals and reports
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL(".", import.meta.url));

function canonicalize(value) {
  if (Array.isArray(value)) return "[" + value.map(canonicalize).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map((k) => JSON.stringify(k) + ":" + canonicalize(value[k])).join(",") + "}";
  }
  return JSON.stringify(value);
}

export function buildSeed() {
  const training = JSON.parse(readFileSync(join(root, "team", "hdc-training.json"), "utf8"));
  const validation = JSON.parse(readFileSync(join(root, "team", "hdc-validation.json"), "utf8"));
  const skills = {};
  const sdir = join(root, "board", "skills");
  if (existsSync(sdir)) {
    for (const f of readdirSync(sdir)) {
      if (f.endsWith(".json")) skills[f.replace(/\.json$/, "")] = JSON.parse(readFileSync(join(sdir, f), "utf8"));
    }
  }
  const payload = {
    format: "organism-seed/1",
    created: new Date().toISOString(),
    training,
    validation,
    skills,
    manifest: {
      seats: Object.keys(training).length,
      validationPairs: validation.length,
      skillCount: Object.keys(skills).length,
      crystallizedExamples: Object.values(training).flat().filter((x) => typeof x === "object" && x.machine).length,
      humanExamples: Object.values(training).flat().filter((x) => typeof x === "string").length,
    },
  };
  // the hash seals the capability, not the timestamp — a seed re-exported
  // unchanged must verify identical even though 'created' moves on
  const { created, ...timeless } = payload;
  payload.manifest.hash = createHash("sha256").update(canonicalize(timeless)).digest("hex");
  return payload;
}

export function verifySeed(seed) {
  if (!seed || seed.format !== "organism-seed/1") return { ok: false, why: "not an organism-seed/1 artifact" };
  const { created, manifest, ...rest } = seed;
  const { hash, ...manifestRest } = manifest ?? {};
  const recomputed = createHash("sha256").update(canonicalize({ ...rest, manifest: manifestRest })).digest("hex");
  if (recomputed !== hash) {
    return { ok: false, why: "hash mismatch — the capability inside this seed was altered after sealing" };
  }
  return {
    ok: true,
    hash,
    seats: manifest.seats,
    skills: manifest.skillCount,
    crystallized: manifest.crystallizedExamples,
    human: manifest.humanExamples,
    summary: `seed intact: ${manifest.seats} seats, ${manifest.humanExamples} human + ${manifest.crystallizedExamples} crystallized examples, ${manifest.skillCount} skills`,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1].replace(/^file:\/\/\//, "")) {
  const [, , cmd, file] = process.argv;
  if (cmd === "export") {
    const seed = buildSeed();
    const dir = join(root, "board", "seed");
    mkdirSync(dir, { recursive: true });
    const fp = join(dir, "organism-seed.json");
    const body = JSON.stringify(seed, null, 1) + "\n";
    writeFileSync(fp, body);
    console.log(`seed exported: ${fp}`);
    console.log(`hash: ${seed.manifest.hash}`);
    console.log(`size: ${Buffer.byteLength(body)} bytes (${(Buffer.byteLength(body) / 1024).toFixed(1)} KB)`);
    console.log(`contents: ${seed.manifest.humanExamples} human + ${seed.manifest.crystallizedExamples} crystallized examples, ${seed.manifest.skillCount} skills, ${seed.validation?.length ?? seed.manifest.validationPairs} anchor pairs`);
    if (Buffer.byteLength(body) < 2900) console.log("fits a single QR code — printable sovereignty, literally");
    else console.log(`larger than one QR (~2.9KB max) — but a handful of printed shards or a hash + short-url carries it`);
  } else if (cmd === "verify" && file) {
    const seed = JSON.parse(readFileSync(file, "utf8"));
    console.log(JSON.stringify(verifySeed(seed), null, 1));
  } else {
    console.error("usage: node seed.mjs export | node seed.mjs verify <file>");
    process.exit(2);
  }
}
