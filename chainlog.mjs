// chainlog.mjs — hash-chained append-only evidence logs.
//
// Ported from the fraynix tier-3 vision with the phi modulation stripped:
// tamper-evidence comes from SHA-256 chaining, nothing else. Each entry
// carries the hash of its predecessor; editing any historical line breaks
// every link after it. The chain cannot prove the log was written honestly —
// it proves it was not rewritten afterward.
//
// Legacy lines (written before chaining) are honored honestly: the verifier
// reports them as unchained legacy rather than pretending they were sealed.
import { createHash } from "node:crypto";
import { readFileSync, appendFileSync, existsSync } from "node:fs";

const GENESIS = "0".repeat(64);

function sha(s) {
  return createHash("sha256").update(s).digest("hex");
}

// canonical payload for hashing: every field except the chain's own
function payloadOf(entry) {
  const { chain, ...rest } = entry;
  const keys = Object.keys(rest).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + JSON.stringify(rest[k])).join(",") + "}";
}

export function appendChain(logPath, entry) {
  let prev = GENESIS;
  let index = 0;
  if (existsSync(logPath)) {
    const lines = readFileSync(logPath, "utf8").split("\n").filter((l) => l.trim());
    for (let i = lines.length - 1; i >= 0; i--) {
      try {
        const last = JSON.parse(lines[i]);
        if (last.chain) {
          prev = last.chain.hash;
          index = last.chain.index + 1;
          break;
        }
        // a legacy unchained tail does not extend the chain — the chain
        // starts fresh above it, and the verifier says so honestly
      } catch { /* corrupt lines cannot extend the chain */ }
    }
  }
  const chained = { ...entry, chain: { index, prev, hash: "" } };
  chained.chain.hash = sha(prev + "|" + payloadOf(chained));
  appendFileSync(logPath, JSON.stringify(chained) + "\n");
  return chained;
}

export function verifyChain(logPath) {
  if (!existsSync(logPath)) return { ok: false, why: "log does not exist" };
  const lines = readFileSync(logPath, "utf8").split("\n").filter((l) => l.trim());
  let legacy = 0, verified = 0, expectPrev = GENESIS, expectIndex = 0;
  const breaks = [];
  for (let i = 0; i < lines.length; i++) {
    let entry;
    try {
      entry = JSON.parse(lines[i]);
    } catch {
      breaks.push({ line: i + 1, why: "unparseable line" });
      continue;
    }
    if (!entry.chain) {
      legacy++;
      continue; // pre-chain history — reported, not judged
    }
    if (entry.chain.index !== expectIndex) {
      breaks.push({ line: i + 1, why: `index ${entry.chain.index}, expected ${expectIndex} — entries missing or reordered` });
    }
    if (entry.chain.prev !== expectPrev) {
      breaks.push({ line: i + 1, why: "prev-hash mismatch — the link back is broken" });
    }
    const recomputed = sha(entry.chain.prev + "|" + payloadOf(entry));
    if (recomputed !== entry.chain.hash) {
      breaks.push({ line: i + 1, why: "payload hash mismatch — this entry was altered after sealing" });
    }
    expectPrev = entry.chain.hash;
    expectIndex = entry.chain.index + 1;
    verified++;
  }
  return {
    ok: breaks.length === 0,
    legacy, verified,
    breaks,
    summary: breaks.length === 0
      ? `${verified} chained entries verified intact${legacy ? `, ${legacy} legacy entries predate the chain` : ""}`
      : `${breaks.length} breaks — the log has been tampered with or corrupted`,
  };
}
