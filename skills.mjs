// skills.mjs — the crystalline lattice. The registry of everything the
// system has compressed out of inference into property.
//
// A skill is NOT code — code is uninspectable. A skill is DATA: an evidence
// record, an interpreter-ready representation (ir), and an honest accounting
// of what it has saved. The ir vocabulary is the seed of the instruction set:
// ops are not designed in advance, they are DISCOVERED — a new op enters the
// vocabulary only when crystallized evidence demands it. The ISA forms the
// way the patterns form: from the bottom up, out of the data.
//
// ops so far:
//   hdc-route — encode input as hypervector, classify against trained
//               prototypes, emit verdict iff margin clears the threshold
//
// every skill carries its ledger: invocations, calls avoided, milliseconds
// not spent. The registry is the answer to the subscription trap rendered
// as a balance sheet: this is what you own, and this is what owning it
// saved you.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL(".", import.meta.url));
const SKILLS_DIR = join(root, "board", "skills");

export function skillsDir() {
  if (!existsSync(SKILLS_DIR)) mkdirSync(SKILLS_DIR, { recursive: true });
  return SKILLS_DIR;
}

export function loadSkills() {
  const dir = skillsDir();
  const out = {};
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".json")) continue;
    try {
      const skill = JSON.parse(readFileSync(join(dir, f), "utf8"));
      out[skill.id] = skill;
    } catch { /* a corrupt skill record is skipped loudly by its absence in the listing */ }
  }
  return out;
}

export function saveSkill(skill) {
  const dir = skillsDir();
  writeFileSync(join(dir, skill.id + ".json"), JSON.stringify(skill, null, 1) + "\n");
}

export function recordUse(id, savedMs = 0) {
  const dir = skillsDir();
  const fp = join(dir, id + ".json");
  if (!existsSync(fp)) return;
  const skill = JSON.parse(readFileSync(fp, "utf8"));
  skill.usage.invocations++;
  skill.usage.savedCalls++;
  skill.usage.savedMs += savedMs;
  writeFileSync(fp, JSON.stringify(skill, null, 1) + "\n");
}

// genesis: the first crystallized capability, registered with the evidence
// it was born with — the measured results from hdc-test, not a claim about them.
export function ensureGenesis() {
  const fp = join(skillsDir(), "hdc-router.json");
  if (existsSync(fp)) return;
  saveSkill({
    id: "hdc-router",
    kind: "hdc-classifier",
    status: "active",
    created: new Date().toISOString(),
    genesis: true,
    title: "routing gate — hyperdimensional few-shot classifier",
    evidence: {
      accuracy: 0.93,
      control: "random labels collapse to chance — signal is real",
      inferenceMs: 0.957,
      source: "hdc-test.mjs — every number re-runnable",
      promotions: [],
      rejections: [],
    },
    usage: { invocations: 0, savedCalls: 0, savedMs: 0 },
    ir: {
      ops: [
        ["ENC_NGRAM", "input", 3],
        ["SIMPROT", "*"],
        ["MARGIN", 0.02],
        ["EMIT", "verdict-or-decline"],
      ],
      note: "op vocabulary is discovered, not designed — new ops enter only when crystallized evidence demands them",
    },
  });
}
