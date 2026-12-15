# Abstractions — the best parts of the five agent applications, mapped to this system

Analysis of five repos (December 2026). Each was built independently, yet they
converge on one doctrine: evidence over claims, gates over intentions, ownership
over rent. This document is the abstraction layer — what each is best at, and
where that part lives in this system now.

## eyeoverthink-agency — the deepest architecture

**Crystallization** (src/evolve/crystallizer.js, 1642 lines): a solved task
becomes a SKILL — a pure function the system owns, verifies, signs, and replays
at zero model cost. The verification is the important part: a *different* model
sees only the description (never the code), writes edge cases and its own
reference implementation, and both must agree in a locked sandbox; disagreement
goes to a third blind implementation, 2-of-3. "A model-written program is not
trustworthy because it runs; independent agreement is what catches errors."
Skills compose — later skills call earlier ones, so capability compounds.

- *Status here:* doctrine adopted, implementation queued. The boardroom's
  officers re-solve the same problems at full price every time; crystallization
  is the anti-rent mechanism. The agent-squad's Ouroboros loop is the in-browser
  cousin already running; the agency's differential verification is the upgrade
  standard. **First implementation target: the MCP bridge mutation tier — every
  mutation ships as a crystallized, verified skill, not an open endpoint.**

**Membrane** (src/guard/membrane.js): private work uses cloud capacity without
the cloud seeing the private parts. Typed placeholders, egress audit, unseal on
return, HMAC-tagged crossing ledger.

- *Status here:* **ADOPTED — live in the boardroom turn pipeline** (membrane.mjs).
  Verified: cloud saw ⟦EMAIL_1⟧/⟦PHONE_1⟧, reply restored real values, crossing
  logged with tags. Honest scope: message channel only.

**Approvals** (src/guard/approvals.js): signed single-use writs bound to
(tool, sha256(args)), 10-minute TTL. An approval for one action cannot be spent
on another.

- *Status here:* doctrine adopted for the mutation tier. The squad's allowlist
  and the officers' lanes govern intent; writs govern execution. **Implementation
  target: any future mutation tool in the MCP bridge requires a writ minted by
  human click in the boardroom UI.**

**Plasmids** (src/core/dna.js): skills travel between agencies signed, without
the task text ever leaving. *Status: future — this is how client boards inherit
capability without inheriting each other's data.*

## fraymus-agentic-suite — the governance loop

**perceive → reason → act → check** with bounded step budgets; a deterministic
check after every action; failed check stops the loop. **FLOOR_ASK**: high-stakes
tools pause; only the operator-token holder approves; even the CEO agent's own
delegation pauses — governance composes recursively.

- *Status here:* the loop exists inside the officers' runtime; the recursive
  pause doctrine is adopted. Combined with writs (above) it forms the execution
  contract: **nothing irreversible happens without a human-minted writ, at any
  depth of delegation.**

## fraymus-user-agent — the instrument panel

Visitor-simulation testing: real Chromium, console errors, plain-step scenarios,
severity-scored findings, score/100, change tracking between runs, robots.txt
respected. This is Wrench's missing instrument — ground-up diagnosis through
actual use rather than log reading.

- *Status here:* adoption in progress (runs against the factory as a visitor).
  Natural home: a scheduled factory capability — "the visitor" — whose reports
  land on the boardroom table as repro objects, in the format Wrench demanded.

## fraymusbrainy-agent-kit — the identity standard

**Agent cards** (REA/NEON formats): portable agent identity — id, name, role,
description, model, tools, backends, system instructions. The HTTP Lab shows the
MCP-server-as-appliance pattern (stdio + streamable, 5 tools, receipts).

- *Status here:* the card format is the standard for the plug-and-play thesis.
  **Adoption: boardroom seats become cards — team.config.json graduates to the
  card schema, so a client's board is a deck of cards they can inspect, swap,
  and reuse.** Cards are how "five print-shop employees" ships as a product.

## 40-agent-workspace — the organizational topology

Business-scale roster design: house-manager chief-of-staff pattern, agent rules
as plain-language lane discipline ("never delete without asking", "never send as
me without draft approval"), morning/evening briefing rhythms.

- *Status here:* the rules-as-lanes doctrine is already how officer instructions
  work. The briefing rhythm is adopted doctrine for client boards: **a board
  that reports on a cadence, not only when asked** — the CEO's morning briefing
  is the first autonomous product feature worth building.

## The unified contract

One sentence for the whole system: **the LLM proposes, deterministic gates
dispose, everything consequential is signed, and what the models figure out
becomes property instead of rent.**

Implementation order, by leverage:
1. Membrane — DONE (live, verified)
2. Agent cards for seats — standardization, cheap
3. The visitor (user-agent) feeding Wrench — adoption, running
4. Writs + mutation tier in the MCP bridge — the safety contract made executable
5. Crystallization — the economic engine: zero-cost replay of verified skills
6. Plasmids — capability transfer between client boards
7. Briefing rhythm — the board that speaks first
