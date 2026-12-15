# Kill — public profiles and social sharing

Date: 2026-12-15
Decision: do not build this quarter.

## Why

The methods engine is the demand record. It does not contain a profile ask or a share ask.

Petal and Lacquer (`aed0ccbe-757d-41d5-b1b1-04f7a020c45f`) is the busiest project checked:

- `mira:company-asset:png` — 27 artifacts, reuse 0, demand 56.7
- `mira:company-video:mp4` — 14 artifacts, reuse 0, demand 30.7
- `mira:agent-ad:png` — 5 artifacts, reuse 0, demand 13
- Ranked feed items report `uses: 0`, including repeated `studio-ad.png` under one hash `b3bc96d53c41cd46e18f6801a7eb9cae75cc95f918db7ae26831b7b870c3e6ca`

`writ-proof-of-gate` and Tide & Timber return empty methods. Vale, Rhett, and Sage all say the same thing there: no artifacts, no engagement signals, no method to abstract.

`social.png` and `avatar.png` already exist as generated assets on Petal and Lacquer. They have zero uses. A public profile would publish a gallery of unused files.

Signed delivery is already the handoff. A social graph is a second product.

## The three questions

- Who pays: unanswered.
- What they stop doing: unanswered. The waste on the ledger is re-generating the same file.
- How we know it works: unanswered. Follows and shares would sit beside `uses: 0`.

Hobby until all three are answered.

## This quarter instead

One verified reuse.

Method: `mira:agent-ad:png` on Petal and Lacquer.
Done when a signed replay moves `uses` from 0 to at least 1.

## Decisions needed

- CIO: confirm `uses: 0` is a true count, not a blind counter. Data integrity is their lane.
- CTO: smallest path that replays that method and increments `uses`. No profile UI. No share graph.
- CMO: no profile campaign. Asset kinds for social posts already generate.

## Revisit

Reopen only after one method shows a real second use by someone other than its author, and a named payer says the next thing they will stop doing is re-prompting.
