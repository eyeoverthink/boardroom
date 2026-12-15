# Boardroom

A plug-and-play executive team interface: one room, six seated officers, an
infinite table for decisions, and a conversation that answers in character.
Local-first, zero-build frontend, zero-dependency server.

![the boardroom](board/boardroom.png)

## The seats

| Seat | Lane | Runtime |
| --- | --- | --- |
| **CEO** | Priorities, wedge, what not to build — kills work with no payer | agent-sdk |
| **CTO** | Build truth — verifies before committing, smallest correct diff | agent-sdk |
| **CIO** | Information truth — evidence, provenance, zero-leak | agent-sdk |
| **CMO** | Media creation — posters, ads, shorts, longs, film; shot lists before spend, format locked per piece | agent-sdk |
| **Wrench** | Maintenance — ground-up diagnosis, evidence before theory, repro before fix | agent-sdk |
| **Wildcard** | The unaligned read — candor the aligned seats won't give | your local model via Ollama |

## Run it

```bash
node server.mjs     # boardroom at http://127.0.0.1:4610
```

The server spawns the team runtime (`agent-sdk serve` over `team/`) on port
4611 automatically. First turn to a seat takes longer while the runtime loads.

## Use it

- **Click seats** in the left rail to address them — multi-select for a roundtable
- Type in the composer, Enter to put it on the table. Each seat answers in
  parallel, in character, with session continuity (they remember the conversation)
- **Pin any reply** to the table; drag cards, double-click to edit, double-click
  empty space for a fresh note. The table persists across restarts in `board/state.json`

## The wildcard seat

Point `team.config.json` → wildcard `model`/`endpoint` at your local serving
(Ollama's OpenAI-compatible API by default). If the model isn't serving, the
seat says so honestly instead of pretending.

## Architecture

```
server.mjs         zero-dep node: static UI, seat roster, turn proxy, board state
team.config.json   the roster — seats are data, add or reseat officers freely
team/<slug>/       one agent-sdk project per seat (persona in bot/instructions.md)
src/               no-build vanilla JS interface — drop-in component by design
board/             persisted table state + media
```

## Honest limitations

- Turns shell the SDK CLI (~2s overhead per turn) — direct HTTP transport is the
  known optimization once the API shape is pinned
- The CMO orchestrates and specifies; rendering backends (image/video engines)
  are pluggable config, not yet wired
- Wildcard uses its own conversation history shim, not agent-sdk memory
