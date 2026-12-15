// skillvm.mjs — the deterministic executor. The first real slice of the ISA.
//
// Babel's April vision, built honestly: skills are PROGRAMS — lists of ops,
// not descriptions — executed by a stack machine that cannot hallucinate,
// cannot improvise, and cannot loop forever. The LLM compiles (or the
// crystallizer does); the machine executes; inference is nowhere in this file.
//
// Honesty notes Babel never had:
//   - deterministic is not correct. this machine guarantees reproducibility,
//     not truth. correctness is earned upstream — by the anchor, the writ,
//     the human veto — never by the executor.
//   - the op vocabulary is DISCOVERED, not designed: ops enter when a
//     crystallized skill demands them. what is here is what hdc-route needed
//     plus the minimal flow control any branching skill needs.
//
// ops:
//   PUSH v            push literal
//   LOAD name         push variable
//   STORE name        pop into variable
//   ENC_NGRAM var n   encode text variable as positional n-gram hypervector, push
//   SIMPROT *         pop vector, push verdict {cls, score, margin, runnerUp} over prototypes
//   MARGIN threshold  pop verdict, push boolean (margin >= threshold) — verdict preserved in var 'last'
//   BRANCH_IF label   pop boolean, jump if true
//   JMP label         unconditional jump
//   LABEL name        marker (no-op)
//   CMP               pop b, pop a, push comparison sign(-1/0/1)
//   EMIT spec         set machine output: 'verdict', 'decline', or literal
//   HALT              stop
import { encodeText, trainPrototypes, classify } from "./hdc.mjs";

const MAX_INSTRUCTIONS = 10000; // babel's one correct safety idea, ported intact

export function execute(program, { input, protos }, { maxInstructions = MAX_INSTRUCTIONS } = {}) {
  const labels = {};
  program.forEach((op, i) => {
    if (op[0] === "LABEL") labels[op[1]] = i;
  });
  const stack = [];
  const vars = { input };
  let output = null;
  let pc = 0, steps = 0;

  while (pc < program.length) {
    if (++steps > maxInstructions) {
      return { output: { kind: "error", why: "instruction limit — refusing to loop forever" }, steps, halted: false };
    }
    const [op, ...args] = program[pc];
    switch (op) {
      case "PUSH": stack.push(args[0]); break;
      case "LOAD": stack.push(vars[args[0]]); break;
      case "STORE": vars[args[0]] = stack.pop(); break;
      case "ENC_NGRAM": {
        const text = vars[args[0]];
        if (typeof text !== "string") return { output: { kind: "error", why: "ENC_NGRAM needs a text variable" }, steps, halted: true };
        stack.push(encodeText(text));
        break;
      }
      case "SIMPROT": {
        const hv = stack.pop();
        // classify against all prototypes — host primitive, deterministic
        const verdict = classify(protos, null, hv);
        vars.last = verdict;
        stack.push(verdict);
        break;
      }
      case "MARGIN": {
        const verdict = stack.pop();
        vars.last = verdict;
        stack.push(verdict.margin >= args[0]);
        break;
      }
      case "CMP": {
        const b = stack.pop(), a = stack.pop();
        stack.push(a < b ? -1 : a > b ? 1 : 0);
        break;
      }
      case "BRANCH_IF": {
        if (stack.pop()) { pc = labels[args[0]]; continue; }
        break;
      }
      case "JMP": pc = labels[args[0]]; continue;
      case "LABEL": break;
      case "EMIT": {
        if (args[0] === "verdict") output = { kind: "verdict", ...vars.last };
        else if (args[0] === "decline") output = { kind: "decline", ...(vars.last ? { near: vars.last.cls, margin: vars.last.margin } : {}) };
        else output = { kind: "literal", value: args[0] };
        break;
      }
      case "HALT": return { output, steps, halted: true };
      default:
        return { output: { kind: "error", why: `unknown op '${op}' — the vocabulary only grows by crystallized demand` }, steps, halted: true };
    }
    pc++;
  }
  return { output, steps, halted: true };
}

// the canonical hdc-route program — what the crystallized registry entry executes.
// this IS the routing gate rendered as bytecode: same math, same margins,
// but now the skill is a program the machine owns rather than a path in server.mjs.
export const HDC_ROUTE_PROGRAM = [
  ["ENC_NGRAM", "input", 3],
  ["SIMPROT", "*"],
  ["MARGIN", 0.02],
  ["BRANCH_IF", "accept"],
  ["EMIT", "decline"],
  ["HALT"],
  ["LABEL", "accept"],
  ["EMIT", "verdict"],
  ["HALT"],
];

export function executeHdcRoute(trainingExamples, text) {
  const protos = trainPrototypes(trainingExamples);
  return execute(HDC_ROUTE_PROGRAM, { input: text, protos });
}
