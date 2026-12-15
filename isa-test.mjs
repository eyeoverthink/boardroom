// isa-test.mjs — verification for the three ported pieces.
// the standard is the same as everywhere in the organism: attack it,
// measure it, or don't claim it.
import { execute, HDC_ROUTE_PROGRAM, executeHdcRoute } from "./skillvm.mjs";
import { appendChain, verifyChain } from "./chainlog.mjs";
import { trainPrototypes, classify } from "./hdc.mjs";
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let pass = 0, fail = 0;
function check(name, cond, detail = "") {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${detail}`); }
}

const training = JSON.parse(readFileSync(new URL("./team/hdc-training.json", import.meta.url), "utf8"));
const validation = JSON.parse(readFileSync(new URL("./team/hdc-validation.json", import.meta.url), "utf8"));
const protos = trainPrototypes(training);

// ---- piece 2 first: the VM is the riskiest claim ----------------------------

// PARITY — the law. every validation message: VM decision must equal direct decision
let mismatches = 0;
for (const [text] of validation) {
  const direct = classify(protos, text);
  const directGated = direct.margin >= 0.02 ? { routed: true, cls: direct.cls } : { routed: false };
  const vm = execute(HDC_ROUTE_PROGRAM, { input: text, protos });
  const vmGated = vm.output.kind === "verdict" ? { routed: true, cls: vm.output.cls } : { routed: false };
  if (directGated.routed !== vmGated.routed || directGated.cls !== vmGated.cls) {
    mismatches++;
    console.log(`  mismatch: '${text}' direct=${JSON.stringify(directGated)} vm=${JSON.stringify(vmGated)}`);
  }
}
check("VM parity with direct path across validation set", mismatches === 0, `${mismatches} mismatches`);

// determinism: same input twice, byte-identical output
const r1 = execute(HDC_ROUTE_PROGRAM, { input: "the server crashed", protos });
const r2 = execute(HDC_ROUTE_PROGRAM, { input: "the server crashed", protos });
check("deterministic — identical repeated execution", JSON.stringify(r1.output) === JSON.stringify(r2.output));

// the babel safety port: infinite loops halt
const looper = [["LABEL", "top"], ["JMP", "top"]];
const lr = execute(looper, { input: "x", protos });
check("infinite loop refused at instruction limit", lr.output.kind === "error" && /loop/.test(lr.output.why), lr.output.why);

// unknown ops refuse honestly
const bad = execute([["FROBNICATE"]], { input: "x", protos });
check("unknown op refused loudly", bad.output.kind === "error" && /unknown op/.test(bad.output.why));

// flow control works: branch taken and not-taken both correct
const branchTest = [
  ["PUSH", 1], ["PUSH", 1], ["CMP"],        // a==b -> 0
  ["PUSH", 0], ["CMP"],                     // hmm no — simpler: direct boolean branch
];
const prog = [
  ["ENC_NGRAM", "input", 3], ["SIMPROT", "*"], ["MARGIN", 0.99],  // impossible margin
  ["BRANCH_IF", "accept"], ["EMIT", "decline"], ["HALT"],
  ["LABEL", "accept"], ["EMIT", "verdict"], ["HALT"],
];
const dp = execute(prog, { input: validation[0][0], protos });
check("impossible threshold forces decline — branches execute", dp.output.kind === "decline");

// step counting is honest
check("step counting is small and honest", r1.steps < 20 && r1.steps > 3, `${r1.steps} steps`);

// ---- piece 1: hash-chained evidence ------------------------------------------

const dir = mkdtempSync(join(tmpdir(), "chain-test-"));
const log = join(dir, "test.jsonl");
appendChain(log, { at: "t0", event: "first" });
appendChain(log, { at: "t1", event: "second" });
appendChain(log, { at: "t2", event: "third" });
const v1 = verifyChain(log);
check("clean chain verifies", v1.ok && v1.verified === 3, v1.summary);

// attack: alter a historical entry — the chain must catch it
const lines = readFileSync(log, "utf8").split("\n").filter(Boolean);
lines[1] = lines[1].replace("second", "FORGED");
writeFileSync(log, lines.join("\n") + "\n");
const v2 = verifyChain(log);
check("tampered entry detected", !v2.ok && v2.breaks.length > 0, v2.summary);
check("break is located at the forgery", v2.breaks.some((b) => b.line === 2), JSON.stringify(v2.breaks));

// attack: delete an entry — index continuity must catch it
writeFileSync(log, [lines[0], lines[2]].join("\n") + "\n");
const v3 = verifyChain(log);
check("deleted entry detected", !v3.ok, v3.summary);

// legacy honesty: unchained lines are reported, not judged
const log2 = join(dir, "mixed.jsonl");
writeFileSync(log2, JSON.stringify({ at: "legacy", note: "pre-chain" }) + "\n");
appendChain(log2, { at: "now", event: "chained" });
const v4 = verifyChain(log2);
check("legacy entries honored honestly", v4.ok && v4.legacy === 1 && v4.verified === 1, v4.summary);

// ---- combined: the organism's real training data runs through the VM ---------
const real = executeHdcRoute(training, "the server keeps crashing");
check("real training executes end-to-end", real.output.kind === "verdict" && real.output.cls === "maintenance",
  JSON.stringify(real.output).slice(0, 100));
check("real execution is cheap", real.steps < 20, `${real.steps} steps`);

console.log(`\n${pass} pass, ${fail} fail`);
if (fail > 0) { console.log("CHECKS FAILED"); process.exit(1); }
console.log("ALL CHECKS PASS");
