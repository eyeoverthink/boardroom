# Boardroom

A plug-and-play executive team interface: one room, six seated officers, an
infinite table for decisions — and hands. Agents don't just advise; they see
and operate the tools you use, every session records as footage, and **what the
models figure out becomes property instead of rent.**

![the boardroom](board/boardroom.png)

The doctrine, in one sentence: **the LLM proposes, deterministic gates dispose,
everything consequential is signed, and inference that can be compressed into
an artifact is never paid for twice.** The full writeup is in
[PROTOCOL.md](PROTOCOL.md); the architecture in
[SYSTEM-OVERVIEW.md](SYSTEM-OVERVIEW.md); the crash-proof recovery thread in
[CRYSTALLIZATION-PLAN.md](CRYSTALLIZATION-PLAN.md).

## The seats

| Seat | Lane | Runtime |
| --- | --- | --- |
| **CEO** | Priorities, wedge, what not to build — kills work with no payer | agent-sdk |
| **CTO** | Build truth — verifies before committing, smallest correct diff | agent-sdk |
| **CIO** | Information truth — evidence, provenance, zero-leak | agent-sdk |
| **CMO** | Media creation — posters, ads, shorts, longs, film; shot lists before spend | agent-sdk |
| **Wrench** | Maintenance — ground-up diagnosis, evidence before theory, repro before fix | agent-sdk |
| **Wildcard** | The unaligned read — candor the aligned seats won't give | your local model via Ollama |

Seats are data, not code — edit `team.config.json` to reseat, rename, recolor or
extend the board.

## Run it

```cmd
start /min cmd /c Start-Boardroom.cmd
```

The supervisor boots the whole organism — factory (4387), MCP bridges
(4390/4391), team runtime (4611), boardroom (4610) — respawns anything that
dies, and refuses to run twice. It must be launched detached, as above;
a supervisor that is a child of your shell dies with your shell. Then:

```
curl http://127.0.0.1:4610/api/ready     → {"ready":true} when seats are honestly loaded
curl http://127.0.0.1:4610/api/skills    → the crystalline ledger
```

Requires Node 24+. Playwright browsers install on first use
(`npx playwright install chromium` if the camera stays black).

## Crystallization — the economic engine

Inference that evaporates is rent. The organism compresses it into property:

```
message arrives
    │
    ▼
HDC routing gate (~1ms, cost 0) — hyperdimensional few-shot classifier,
    │                              93% measured accuracy, control at chance
    ├─ confident → routed free; the ledger counts the model call you didn't buy
    └─ declines honestly → model router arbitrates (the expensive path)
                               │
                               ▼
                    the paid label lands in the evidence log
                               │
                               ▼
              crystallize.mjs — greedy per-candidate measurement gate
              each example must hold the human-authored anchor or burn
              alone. corruption is refused individually; the human veto
              is law above the anchor.
                               │
                               ▼
              the gate owns more. the model is paid less. repeat forever.
```

Proven live, end to end: a routed shape that cost a model call crystallized,
then routed **free at margin 0.1127** — and generalized to phrasings never
seen. Mislabeled evidence was caught by the anchor; what slipped it was
surgically removed by human veto through the provenance the system carries.

## The ISA — skills as executable programs

`skillvm.mjs` — skills are not descriptions, they are **programs**: op arrays
executed by a deterministic stack machine (`ENC_NGRAM`, `SIMPROT`, `MARGIN`,
`BRANCH_IF`, `EMIT` — the vocabulary grows only when crystallized evidence
demands a new op). Loop-guarded, loud on unknown ops, and held to the law of
**parity**: byte-identical decisions to the substrate across the validation
set. Routing in the live organism executes through the VM now.

Honest note: deterministic is not correct. A compiler bug is deterministic
too. Correctness is earned upstream — anchors, writs, vetoes — the executor
only guarantees reproducibility.

## Evidence you cannot rewrite

`chainlog.mjs` — every routing event seals against its predecessor with
SHA-256 chaining; `/api/verify-chain` audits live. The verifier's first real
catch was forensic: null-padded crash corruption in a legacy line — quarantined
as evidence *of* the crash, never repaired, because repairing evidence is what
chains exist to prevent.

## Portable capability — seeds

`seed.mjs` — the organism's crystallized capability (training + validation
anchor + skill lattice, provenance intact) exported as one hash-sealed
artifact: **6.1KB**. Tamper-injection fails verification. You cannot compress
a brain into seed constants — but what the brain figured out fits in
kilobytes, and that distinction is the entire point.

## Physical autonomy — the control plane

Every seat carries `ui-act` and `ui-see` tools wired to a playwright control
plane. Agents can **click, type, press keys, scroll, hover, navigate, and read
the interactive elements** of any web surface — by default the paired factory
at `FACTORY_URL` (127.0.0.1:4387). The primitives are deliberately small;
agents compose them into behavior. The dual-pane room carries the agent camera,
the embedded factory, and the footage rail — every driven session captured as
webm. First captured session: `board/media/session-first-contact.webm`.

## The factory connection

Pair with the [ai-media-factory-system](https://github.com/eyeoverthink/ai-media-factory-system):
184 machine-readable functions agents discover rather than hardcode. Mutations
cross only with a **writ** — HMAC-signed, single-use, bound to the exact tool
and exact arguments, minted by the human operator. All four attack classes
verified refused: no writ, reused writ, tampered arguments, wrong tool.
The boardroom is itself an MCP server (port 4391): squads claim signed work
orders, and only the holder can sign off — seven gates verified.

## The privacy membrane

Every officer message is sealed before cloud inference — emails, phones, cards,
secrets and owner terms become typed placeholders, audited before egress,
unsealed in the reply, logged with keyed HMAC tags. **And the membrane covers
the tools**: file contents the officers read pass through one-way redaction at
the tool boundary across 14 tools — the live proof: the CIO read a planted
secrets file and its reply contained only `⟦SECRET·redacted⟧`. The values never
entered the model's context; they cannot leak because they never arrived.

## Plain language — the routing cascade, honestly narrated

Type without picking a seat and the room routes: free and instant through the
HDC gate when it knows, arbitrated by the model router when the margin is
honest-low, keyword cues as the floor that always catches. The room says which
layer answered and what it cost — *"the room knew instantly whose lane this
is — it cost nothing"* — and the skill ledger counts what ownership has saved.

## Verified, not asserted

Everything above carries its proof in the repo: `hdc-test.mjs` (accuracy,
control, timing), `isa-test.mjs` (VM parity, chain forgery/deletion detection,
loop guards), `crystallize.mjs` (the measurement gate itself), the writ attack
cases in the factory, the commission gates, and footage of agents working.
The failure record is part of the proof — read the commit history for the bugs
verification caught before they became claims.

## Architecture

```
server.mjs         zero-dep node: UI, seats, turns, routing cascade, evidence, skills API
supervisor.mjs     the organism's heartbeat — respawns services, single-instance pid lock
hdc.mjs            hyperdimensional algebra: bind/bundle/hamming, deterministic symbols
skillvm.mjs        the deterministic executor — skills as programs (the ISA slice)
crystallize.mjs    the recursion machine — paid labels become owned capability or burn
chainlog.mjs       hash-chained append-only evidence
seed.mjs           portable capability export/import verification
skills.mjs         the crystalline lattice — registry, ledgers, genesis
membrane.mjs       privacy sealing for cloud egress (adapted, Apache-2.0 attribution)
control-plane.mjs  playwright hands+eyes: act / see / record over any web surface
team.config.json   the roster — seats are data
team/hdc-training.json    routing knowledge — human examples + crystallized, provenance-carried
team/hdc-validation.json  the anchor — human-authored held-out pairs. the machine's labels
                          are evidence; these are the law
team/<slug>/       one agent-sdk project per seat
team/board-v2/     the room the board designed for itself — served at /v2/
src/               no-build vanilla JS interface — drop-in component by design
board/             persisted state, footage, evidence logs, the lattice, seeds
PROTOCOL.md        the doctrine as practiced, with the measured evidence
SYSTEM-OVERVIEW.md the whole system for a non-technical reader
CRYSTALLIZATION-PLAN.md   the crash-proof thread — recovery + resume instructions
```

## Honest limitations

- The measurement anchor filters but cannot judge: individual mislabeled
  examples can validate neutral, and correct labels can degrade surface
  statistics. The human veto completes the loop — audit the ledger.
- Turns shell the SDK CLI (~2s overhead) — direct HTTP transport is the known optimization
- The agent camera shows *their* browser; the factory iframe shows *yours* — same machine,
  different pixels. True shared-screen live view (CDP screencast) is the planned fix
- Cold-start: the first model escalation after boot can outrun its timeout
  while Ollama loads. Warmup at supervisor start is the queued fix
- Wildcard proxies to your local Ollama — if the model isn't serving,
  the seat says so instead of performing
- A determined adversary exfiltrating secrets piecemeal is out of scope for
  redaction. Defense in depth is a system property
