// redact.ts — one-way privacy redaction for tool output. Canonical copy;
// duplicated into each seat's bot/lib/ so seats stay portable cards.
//
// Doctrine: the membrane seals the message channel two-way (placeholders must
// round-trip because the user needs real values back). Tool output is different
// — a model reading a file NEVER needs the actual secret value, only to know
// that a secret is present and where. So redaction is one-way by design:
// values are replaced inline with ⟦TYPE·redacted⟧ and cannot be recovered.
// That is not a limitation; it is the correct semantic for this channel.
//
// What this covers: content leaving through repo-read, repo-run, factory-api,
// ui-see — the bulk-content tools. What it does not cover: a determined model
// exfiltrating base64-encoded secrets in small pieces, or values that match no
// detector. Defense in depth is a property of the system, not of one layer.
const PATTERNS: Array<[string, RegExp]> = [
  ["SECRET", /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g],
  ["SECRET", /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{20,}\b|\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bAIza[0-9A-Za-z_-]{30,}\b|\bxox[abpr]-[A-Za-z0-9-]{10,}\b|\bAKIA[0-9A-Z]{16}\b/g],
  ["SECRET", /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g],
  ["SECRET", /(?<=\b(?:password|passwd|passcode|pin|secret|api[_-]?key|token)\s*(?:is|[:=])\s*["']?)[^\s"',;]{4,}/gi],
  ["EMAIL", /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g],
  ["CARD", /\b(?:\d[ -]?){12,18}\d\b/g],
  ["SSN", /\b\d{3}-\d{2}-\d{4}\b/g],
];

export function redact(text: string): { text: string; redactions: number } {
  let out = text;
  let redactions = 0;
  for (const [type, re] of PATTERNS) {
    out = out.replace(re, () => {
      redactions += 1;
      return `⟦${type}·redacted⟧`;
    });
  }
  return { text: out, redactions };
}
