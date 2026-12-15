# Boardroom

A plug-and-play executive team interface: one room, six seated officers, an
infinite table for decisions — and hands. Agents don't just advise; they see
and operate the tools you use, while every session records as footage.

![the boardroom](board/boardroom.png)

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

```bash
node server.mjs     # boardroom at http://127.0.0.1:4610
```

Requires Node 24+. The server spawns the team runtime (`agent-sdk serve` over
`team/`) on port 4611 automatically. Playwright browsers install on first use
(`npx playwright install chromium` if the camera stays black).

## Physical autonomy — the control plane

Every seat carries `ui-act` and `ui-see` tools wired to a playwright control
plane. Agents can **click, type, press keys, scroll, hover, navigate, and read
the interactive elements** of any web surface — by default the paired factory
at `FACTORY_URL` (127.0.0.1:4387). The primitives are deliberately small;
agents compose them into behavior.

Verified: the control-plane browser reads 54 interactive elements off the
hydrated factory UI and navigates it by clicking visible text.

## Dual-pane operations room

![dual pane](board/boardroom-dual.png)

The right-side stage carries three tabs:

- **agent camera** — live view of the control-plane browser; watch their hands work
- **factory live** — the factory itself embedded beside the conversation
- **footage** — the recording library: every driven session is captured as webm
  automatically; "stop & keep footage" banks it to the media rail

First captured session: `board/media/session-first-contact.webm` — an agent
navigating the factory, on film.

## The factory connection

Pair with the [ai-media-factory-system](https://github.com/eyeoverthink/ai-media-factory-system):
its `/api/capabilities` endpoint exposes all 184 functions as a machine-readable
registry, so agents discover what the factory can do instead of hardcoding it.
The boardroom is deliberately independent — it operates anything with a URL.

**The factory is also an MCP server** (`mcp-bridge.mjs` in the factory repo):
a loopback-only, read-only bridge speaking Model Context Protocol 2025-06-18.
Agent squads connect to it with their own allowlist gates; every call lands on
the squad's signed receipt chain. Verified end-to-end — see
`squad-factory-receipts.png`.

## The privacy membrane

Every officer message is sealed before it crosses to cloud inference — emails,
phones, cards, secrets and owner-defined terms become typed placeholders
(`⟦EMAIL_1⟧`), audited before egress, and unsealed in the reply. Crossings are
logged with keyed HMAC tags: the record proves what was withheld without
revealing it. Adapted from eyeoverthink-agency's membrane (Apache-2.0);
verified live — the cloud saw placeholders, the reply restored real values.
Owner terms live in `board/membrane-terms.json` (a JSON array of strings).

Scope, honestly: the membrane covers the message channel. File contents the
officers read through their own tools travel inside the agent runtime and are
not covered. Local seats (Ollama) never cross and are never sealed.

## Plain language

Type without picking a seat and the room routes by plain-language cues, saying
who it asked and why. Every officer answer closes with a one-line "in plain
terms" strip a non-technical owner understands. Waiting states narrate what the
officer is doing and how long big work honestly takes.

## Seats as cards

`team/cards.json` — the board as a deck of agent cards (id, role, model, tools,
lane), so a client's board is inspectable, swappable and reusable. The format
follows fraymusbrainy-agent-kit's card schema; see ABSTRACTIONS.md for the full
mapping of what was adopted from the five sibling agent applications.

## The room the board designed

`team/board-v2/` — v2 of this interface, designed by the seated officers
themselves (positions negotiated in-role, built and committed by the CTO seat,
audited clause-by-clause by the CIO seat). Served at `/v2/`. Decisions are
objects on the table with executable checks; kills stay dead; failures leave
repro artifacts in place until the failure is gone.

## Architecture

```
server.mjs         zero-dep node: static UI, seat roster, turn proxy, board state, membrane
membrane.mjs       privacy sealing for cloud egress (adapted, Apache-2.0 attribution)
control-plane.mjs  playwright hands+eyes: act / see / record over any web surface
team.config.json   the roster — seats are data
team/cards.json    the roster as portable agent cards
team/<slug>/       one agent-sdk project per seat (persona in bot/instructions.md)
team/board-v2/     the room the board designed for itself — served at /v2/
src/               no-build vanilla JS interface — drop-in component by design
board/             persisted table state + footage
ABSTRACTIONS.md    the best parts of five sibling agent repos, mapped here
```

## Honest limitations

- Turns shell the SDK CLI (~2s overhead) — direct HTTP transport is the known optimization
- The agent camera shows *their* browser; the factory iframe shows *yours* — same machine,
  different pixels. True shared-screen live view (CDP screencast) is the planned fix
- CMO orchestrates and specifies media; rendering engines are pluggable config, not yet wired
- Wildcard proxies to your local Ollama — set its model id in `team.config.json`;
  if the model isn't serving, the seat says so instead of performing
