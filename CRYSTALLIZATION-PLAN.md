# THE CRYSTALLIZATION PLAN — recovery-proof document

*Written December 15, 2026, after the second system crash. If you are reading
this after a crash — human or agent — this document is the thread. Pick it up
and continue.*

---

## 1. Instant recovery procedure

```cmd
cd V:\fray-test\boardroom
start /min cmd /c Start-Boardroom.cmd
```

Wait 30–60 seconds, then verify:

```
curl http://127.0.0.1:4610/api/ready     → {"ready":true}
curl http://127.0.0.1:4610/api/skills    → the crystalline ledger
```

If ports are occupied by strays: `netstat -ano | grep LISTENING | grep "4387\|4390\|4391\|4610\|4611"`,
kill the holders by PID, relaunch. The supervisor respawns anything that dies
**but only while the supervisor itself lives** — it must be launched detached
(the `start` command above), never as a child of a shell session. This was
learned the hard way, twice.

## 2. What survives a crash, and where

| Thing | Where | In git? |
|---|---|---|
| All code | `V:\fray-test\boardroom` (GitHub `eyeoverthink/boardroom`) | YES — pushed |
| Crystallized training (property) | `team/hdc-training.json` | YES — this is owned capability |
| Validation anchor (the law) | `team/hdc-validation.json` | YES — human-authored, machine may not move it |
| Route evidence log | `board/route-log.jsonl` | no — runtime evidence, survives on disk |
| Skill registry/ledger | `board/skills/*.json` | no — runtime state, survives on disk, genesis auto-recreates |
| Turn records | `board/turns/` | no — runtime, survives on disk |
| Footage | `board/media/*.webm` | the two good sessions are in git |
| npm packages | `V:\npm-packages\hdc-gate`, `V:\npm-packages\writ-gate` | own local repos, NOT yet on GitHub — see §6 |

**The rule: capability is committed, evidence accumulates locally. If the disk
dies, the capability survives on GitHub; the evidence is regenerable.**

## 3. The vision (Vaughn's words, compressed)

> The system must create tools based on the results of the systems, save them,
> teach the agents the new skills — saves compute, recursive, evolving on
> knowledge. Compute not abstracted is compute wasted. A team of low-level
> abstraction: ISA, HDC, ASM, 0xff, bytecode — forming tools from low-level
> patterns in large computational responses. If you pay for an LLM you pay for
> temp brains; if they turn it off you have a dumb app. The business becomes a
> subscription model by design. The answer is crystallization: what the models
> figure out becomes property instead of rent.

## 4. The architecture as built

```
message arrives
    │
    ▼
HDC gate (skill #1, ~1ms, cost 0)           ← OWNED — crystallized property
    │ margin ≥ 0.02 → route free, ledger counts savedCalls
    │ margin < 0.02 → decline honestly, log the decline
    ▼
model router (wildcard seat, local 3B)       ← RENTED — even when free, slow and fragile
    │ arbiter may NOT nominate itself (self-dealing hole, patched)
    │ success → the PAID label lands in board/route-log.jsonl
    ▼
keyword fallback                             ← the floor, always there

then, offline or on demand:
    crystallize.mjs reads the route log
        candidates = model-labeled events (evidence the system PAID for)
        dedupe, cap per class (slow crystallization beats fast drift)
        MEASUREMENT GATE: retrain with candidates, measure against
            team/hdc-validation.json — the human anchor
        promote → training grows, gate owns more, model is paid less
        reject  → recorded in the skill registry, not silent
```

**The recursion: pay once → crystallize → own → never pay again → the savings
fund the next crystallization.** Each loop the rented path handles less.

## 5. State at time of writing — verified and unverified

DONE AND VERIFIED:
- HDC routing gate live, 93% measured accuracy, control at chance, ~1ms
- Route logging wired: every event lands in `board/route-log.jsonl`
- Skill registry live: `board/skills/hdc-router.json` counts invocations
  and savedCalls — the balance sheet exists. `/api/skills` serves it
- `/api/route` responses now carry `skill.savedCalls` — the ledger is visible
- Self-dealing hole found and patched: router may not nominate itself
  (the 3B was labeling everything 'wildcard' — itself)
- crystallize.mjs written, syntax-clean, NOT yet run against live evidence
- hdc-test.mjs reads the shared validation anchor — single source of truth

INTERRUPTED MID-FLIGHT (resume here):
- The recursive proof: novel messages were fed, 3 escalated to the model,
  the log was repaired (4 corrupt self-nominations removed, 6 honest events
  kept). NEXT STEP: fire 4–6 more novel-shape probes through /api/route,
  then `node crystallize.mjs`, then re-probe the same shapes and watch them
  route FREE via hdc-gate. That is the full recursion demonstrated: paid
  once, owned forever.
- Cold-start fragility: first escalation timed out at 20s while ollama
  loaded the model. Consider: longer router timeout, or warming ollama
  at supervisor boot. Unfixed.

NOT YET BUILT (the roadmap, in leverage order):
1. **Finish the recursive proof** (above) — minutes of work, huge demonstration
2. **Auto-crystallization**: run crystallize.mjs on a schedule (supervisor
   task or cron-like loop) instead of by hand
3. **Skill teaching for agents**: seats query /api/skills; when a skill
   covers a request shape, the officer uses it instead of re-deriving.
   The narration already tells humans; agents need the same feed
4. **Template crystallization**: officers repeatedly produce structurally
   identical documents (kill docs, audit reports). Detect repetition in
   turn outputs, crystallize the template, fill it deterministic-first
5. **The IR grows**: new ops enter the skill registry only when crystallized
   evidence demands them — TEMPLATE, LOOKUP, THRESHOLD are the likely next.
   The ISA is DISCOVERED from data, never designed in advance. This is the
   ISA/ASM/0xff vision implemented honestly: the opcodes that survive are
   the ones the data demanded. When the vocabulary stabilizes, compile the
   IR to actual bytecode — connects to @eyeoverthink/frayvm-isa
6. **npm publish**: hdc-gate and writ-gate are ready (V:\npm-packages\) —
   see §6

## 6. The npm packages — ready, unpublished

```
V:\npm-packages\hdc-gate     @eyeoverthink/hdc-gate    — local git repo, 1 commit
V:\npm-packages\writ-gate    @eyeoverthink/writ-gate   — local git repo, 1 commit
```

Both verified (hdc 11/11, writ 18/18 + CLI round-trip). To publish:
create empty repos on GitHub, `git remote add origin …`, push,
`npm publish --access public`. npm login did not work in the agent
environment — publish from any shell where eyeoverthink is authed.

## 7. Operational lessons carved in stone

1. **Commit first, always.** A crash mid-session costs minutes when
   everything is pushed, hours when it isn't.
2. **The supervisor must be detached** — `start /min cmd /c Start-Boardroom.cmd`,
   never a child of the session shell.
3. **Python heredocs corrupt backslashes on this system** — write small
   Node patcher files instead (V:\tmp\patch-*.mjs pattern).
4. **The factory serves a prebuilt Vite bundle** — UI edits need `npm run build`.
5. **Silent catches hide dead machinery** — every catch must be loud.
6. **The anchor is the law** — machine-labeled data never outweighs
   human-authored validation. Self-distillation without an anchor eats itself.
7. **A router that may nominate itself will** — arbiters are never candidates.

## 8. The one-paragraph version for a cold-start agent

Six AI officers run in a local boardroom (port 4610) operating a media
factory (4387). Everything consequential is gated, signed, logged, and
measured. The current arc: crystallizing inference into owned capability —
the HDC routing gate is the first crystal, the crystallize.mjs loop is the
recursion engine, the skill registry is the balance sheet. Your job, if
resuming after a crash: restart the organism (§1), verify (§1), read the
route log and skill registry for accumulated evidence, and resume at §5's
interrupted item. The doctrine is in PROTOCOL.md. The architecture is in
SYSTEM-OVERVIEW.md. This document is the thread.
