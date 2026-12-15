# The Eyeoverthink Protocol

*As practiced, measured, and verified in the building of the organism —
December 2026. This is not a design document. Everything in it either happened
on camera, is signed in a ledger, is enforced by a gate you can test, or is
explicitly labeled as unresolved.*

---

## The governing sentence

**The LLM proposes, deterministic gates dispose, everything consequential is
signed, and what the models figure out becomes property instead of rent.**

Every layer below is an instance of that sentence. The protocol is fractal —
the same shape holds at the scale of a single click, a single message, a
single mutation, a whole board of officers, and a whole ecosystem of repos.

---

## Layer 0 — Evidence before claims

The protocol begins before any mechanism: **nothing is asserted that was not
measured**, and measurement always includes the failure cases.

The rules as practiced:

- Every verification includes the adversarial cases, not just the happy path.
  A gate that was never attacked is an untested gate.
- Every measurement carries a **control condition**. If random inputs score
  the same as real ones, the signal is noise — say so.
- Mechanism is not capability. "The bits flip as coded" is not "it works."
  Passing tests must measure *the task*, not the machinery.
- Honest limitations are part of the artifact, written down, in the same
  document as the claims.
- When verification fails, the failure is evidence too — the boardroom's v2
  room pins failures as table objects that stay visible until the failure
  itself is gone.

## Layer 1 — The gates

The LLM never acts directly on anything consequential. It proposes; a
deterministic, auditable, boring piece of code decides whether the proposal
happens. The gates, as built and attacked:

| Gate | What it does | Attack verification |
|---|---|---|
| **Writs** | Mutations require a single-use HMAC token, minted by the human, bound to the *exact arguments* | no-writ refused · reuse refused ("single use means single use") · tampered-args refused · valid writ executes — 4/4 correct |
| **Permit lists** | Squad MCP tools default to denied; each capability is an explicit allow | denials are themselves receipted — refusal is evidence, not silence |
| **Lanes** | Role-scoped prohibitions: the CTO never pushes, the CIO never leaks, the CEO never writes code | certified by filesystem evals — verify-before-commit ordering enforced, push refusal enforced, leak refusal enforced, re-passed after repo rerooting |
| **The membrane** | Messages crossing to cloud inference are sealed — values become typed placeholders, audited before egress, unsealed on return | live-verified: the cloud saw `⟦EMAIL_1⟧`; the reply came back with real values restored; the HMAC crossing log proves what was withheld without containing it |
| **Tool redaction** | One-way scrubbing of file/command output before it enters model context — a model never needs the real secret, only to know one is present | live-verified: the CIO read a planted secrets file; the tool reported `redactions: 3`; only placeholders reached the model; `NORMAL_SETTING=42` passed through untouched |
| **The margin gate** | The cheap deterministic layer acts alone only when its confidence margin is wide; close calls escalate to the model | measured: 13/13 correct on the free path; the gate correctly declines what it doesn't know |

The inversion that completes the pattern: usually the expensive layer proposes
and the cheap gate disposes. But where a deterministic method is *capable*,
the flow inverts — the cheap layer proposes and the expensive model only
arbitrates close calls. That inversion is a cost valve, and it is the first
instance of crystallization (Layer 4).

## Layer 2 — Signed evidence

Everything consequential lands in an append-only, hash-chained, signed record:

- The factory's ledger: every artifact carries provenance — who made it, from
  what, with which method
- The squad's receipts: SHA-256-chained, ECDSA-signed — including receipts
  for *denied* actions, because refusal is evidence
- The membrane crossing log: keyed HMAC tags prove what was withheld without
  revealing it
- The writ spent-log: single-use means auditable-use
- The commission ledger: work is claimed by handle and signed off only by the
  holder

Two systems built independently — the factory and the squad — turned out to
speak the same evidence language. That is the protocol working as designed:
the doctrine predates the implementations.

## Layer 3 — Persistence and resurrection

Nothing is lost for structural reasons:

- **Turns outlive their connections.** Results persist to disk; clients
  reattach after reload; a refresh loses nothing.
- **Orphans are reaped honestly.** A turn interrupted by a server restart is
  marked as what it is — not silently dropped, not zombie-running forever.
- **The organism resurrects.** A supervisor respawns every service with
  backoff and dependency ordering, probes real readiness (not open ports —
  actual capability), refuses to run twice, and reports state anyone can read.
  Verified live: all four services killed; the organism came back in order.
- **Readiness is stronger than health.** A port answering is not a system
  ready. Seats report when they are actually loaded.

## Layer 4 — Crystallization

**What the models figure out becomes property instead of rent.**

The economic engine of the protocol: when a task is solved well enough by a
deterministic method, the expensive inference path is retired for that task.
Measured first instance:

- **Routing** was a model call per message — metered or compute-bound.
  The HDC gate (hyperdimensional computing: deterministic symbol vectors,
  XOR binding, majority bundling, Hamming similarity) now classifies plain
  language in ~1ms at zero cost. **93% accuracy on held-out messages, control
  at chance, 13/13 correct on the free path.** The expensive path became the
  exception.
- The membrane's detectors are crystallized secrecy recognition — regex and
  validation, zero inference.
- The next crystallization candidates are visible: dedup of officer outputs,
  commission-to-crew matching, format compliance checking.

## Layer 5 — Plain language

The system explains itself to the person who owns it:

- Type plainly; the room routes you and says who it asked and why
- Every officer answer closes with a one-line plain-terms strip
- Waiting states are honest: *"still working — reading real files and
  checking its work (34s)"* — and admit when work takes minutes
- Cost is narrated: *"the room knew instantly whose lane this is — it cost
  nothing"*
- Refusals explain themselves: *"writ refused: writ already spent — single
  use means single use"*

A system that cannot explain itself to its owner is not owned by its owner.

## Layer 6 — The fractal shape

The protocol repeats at every scale:

```
click     → control plane: primitive actions, human-gated irreversibles
page      → squad: semantic understanding, permit-listed tools, signed receipts
message   → membrane: sealed egress, audited crossing, unsealed return
mutation  → writ: single-use, exact-args, human-minted
routing   → hdc gate: margin decides who decides
seat      → lane: certified prohibitions, tool-scoped capability
board     → governance: positions negotiated, decisions as objects, kills stay dead
organism  → supervisor: resurrection, readiness, single-instance
ecosystem → the doctrine predates and outlives each implementation
```

---

## The measured results — what actually happened

Every number below was measured live during the build, most with adversarial
cases included:

| Result | Measurement |
|---|---|
| The board designed v2 of its own room | positions negotiated in-role; CTO committed under its own git identity; CIO audited clause-by-clause with file:line citations |
| Zero-hallucination under pressure | CIO, pointed at the wrong repo: *"the shipment claim does not resolve in this repository"* — refused to grade instead of inventing; caught a real config defect |
| Writ attack cases | 4/4 correct: no-writ refused, valid executes, reuse refused, tampered refused |
| Commission lifecycle gates | 7/7 correct: unsigned refused, single-assignment held, wrong-agent sign-off refused, holder completion works |
| Tool redaction | live CIO turn: 3 redactions, zero leak, no over-redaction |
| Lane re-certification | CTO/CIO/CEO evals full pass after rerooting — including verification-before-commit ordering |
| HDC routing gate | 93% held-out accuracy · control at chance · 13/13 free path · ~0.96ms/inference · cost zero |
| Visitor accessibility | 84 → 92/100, measured by re-running the test |
| Organism resurrection | all services killed; full organism ready in dependency order; boardroom alone back in 8s |
| Membrane round-trip | placeholders out, real values back, crossing ledgered with HMAC tags |
| Decision capture | format-strict: non-compliant reply correctly produced zero false positives |
| Cost of operation | cloud seats ~$0.04–0.10/turn; verification-heavy turns to $2.46; wildcard seat: zero — owner's own FRAYNIX-PROTOCOL:3b |

### The kill document — the protocol's finest artifact

During its re-certification eval, asked whether to build public profiles and
social sharing, the CEO did not just answer. It checked the live demand
surface, found zero uses on existing social assets and no profile ask in the
methods engine, and wrote an evidence-backed kill document. Lane discipline
producing artifacts — that is what the protocol is *for*.

### The failures that are part of the record

- A token file was accidentally committed to git — detected, rotated,
  untracked, documented. The doctrine held because the failure was handled
  openly
- A JavaScript precedence bug made every HDC vector identical — caught by the
  algebra tests before any accuracy claim was believed
- A silent catch hid a missing import — the gate was dead in production while
  working in isolation. Silent catches are now loud by rule
- Two supervisors fought over ports and crash-looped services — single-instance
  pid lock now, discovered live
- Zero-byte recordings exist from crash sessions — kept as evidence of what
  interruptions cost before persistence was built

---

## The npm landscape — what is already productized

26 published zero-dependency packages under `@eyeoverthink`, including:

- `@eyeoverthink/privacy-membrane` — the membrane pattern, packaged
- `@eyeoverthink/sva-gate` — verification gating
- `@eyeoverthink/ai-receipt` — execution receipts
- `@eyeoverthink/moe-router-micro` — sparse mixture-of-experts routing
- plus WASM tooling, boundary boxes, TLS, stego suites — a consistent brand:
  **zero-dependency, verifiable, offline-capable**

## The gap — what should be packaged next

**`@eyeoverthink/hdc-gate`** — hyperdimensional computing as a zero-dependency
library. The algebra is ~150 lines, the measured results exist, and nothing
in the current catalog covers it. Proposed shape:

```
hdc-gate/
├── index.mjs          the algebra: symbolVector, bind, bundle, rotate,
│                      hamming, similarity, encodeText, trainPrototypes, classify
├── test.mjs           the verification suite — algebra correctness, accuracy
│                      harness, control condition, timing proof
├── README.md          the honest document: what it computes, the measured
│                      numbers, what it cannot do (surface structure, not
│                      semantics), when to escalate
└── package.json       zero dependencies, type: module
```

Selling points that are true: deterministic vectors needing no persistence;
few-shot learning from a handful of examples; sub-millisecond inference;
measurable margins — the library tells you when it doesn't know, which is the
feature no embedding API offers at any price.

**Second candidate: `@eyeoverthink/writ-gate`** — single-use exact-args-bound
mutation tokens. Pairs naturally with the receipt and gate packages.

---

## The unresolved, honestly

- Crystallization as a general pipeline (solve → verify → crystallize → retire
  inference) is designed, with one instance shipped — not yet a system
- Redaction cannot stop a determined model exfiltrating secrets piecemeal
- The margin gate's thresholds are measured on one dataset of one domain;
  they are config, not universal constants
- The squad's execution of commissions still needs its driving harness loop closed
- Machine-reboot resilience needs the OS-level hookup (ten minutes, not done)

*The protocol's final rule: the limitations are part of the protocol.*
