# The System — in full

*What you are looking at: a working organism of AI agents that govern themselves,
build things, prove what they did, and — uniquely — were filmed doing it.*

This document is the whole picture: what exists, how the pieces connect, what is
proven versus what is claimed, and where the footage lives.

---

## The one-paragraph version

A board of six AI officers sits in a persistent room. They don't just chat —
they read real files, write real code, commit it under their own names, audit
each other, and refuse what their lane forbids. They operate a media factory
through a machine-readable interface, commission work from a separate agent
squad through signed, tamper-proof work orders, and everything they read is
scrubbed of secrets before any cloud model ever sees it. Every consequential
action is signed, gated, or receipted. And because they drive real browsers,
their work sessions are recorded as video — you can watch them work.

## The governing sentence

**The LLM proposes, deterministic gates dispose, everything consequential is
signed, and what the models figure out becomes property instead of rent.**

Every piece of the system is an instance of that sentence.

---

## The organism — four living services

```
                        ┌──────────────────────────────────────────┐
                        │              THE OPERATOR                │
                        │         (you — the only human)           │
                        └──────────────┬───────────────────────────┘
                                       │ types plain language
                                       ▼
   ┌─────────────────────────────────────────────────────────────────┐
   │  BOARDROOM  :4610            the room where the officers sit    │
   │  ├── six seats (CEO, CTO, CIO, CMO, Wrench, Wildcard)           │
   │  ├── privacy membrane — seals your messages before cloud egress │
   │  ├── turn persistence — nothing is lost if you close the tab    │
   │  ├── decision capture — what they settle becomes table objects  │
   │  └── /v2 — the room the board designed for itself               │
   └───────┬──────────────────┬──────────────────────┬───────────────┘
           │ shells turns     │ drives browsers      │ commissions work
           ▼                  ▼                      ▼
   ┌───────────────┐  ┌────────────────┐  ┌──────────────────────────┐
   │ TEAM RUNTIME  │  │ CONTROL PLANE  │  │ COMMISSION BRIDGE :4391  │
   │    :4611      │  │  (playwright)  │  │ MCP — signed work orders │
   │ the officers' │  │ hands + eyes + │  └───────────┬──────────────┘
   │ bodies        │  │ the camera     │              │
   └───────────────┘  └───────┬────────┘              │ squad agents
                              │ operates              │ claim with handles
                              ▼                       ▼
   ┌────────────────────────────────┐   ┌──────────────────────────┐
   │  FACTORY :4387                 │   │  AGENT SQUAD             │
   │  the media factory — 184       │   │  @Scout @PersonaSmith    │
   │  machine-readable functions,   │   │  @Showrunner …           │
   │  signed provenance ledger      │   │  signed receipt chain    │
   └───────────────┬────────────────┘   └──────────────────────────┘
                   │ read + writ-gated mutations
                   ▼
   ┌────────────────────────────────┐
   │  MCP BRIDGE :4390              │
   │  bearer-token gated; mutations │
   │  require single-use writs      │
   └────────────────────────────────┘

   Over everything: the SUPERVISOR — respawns anything that dies.
```

## The three repos

| Repo | What it is | Key artifact |
|---|---|---|
| [eyeoverthink/boardroom](https://github.com/eyeoverthink/boardroom) | The room, the seats, the membrane, the supervisor, the commission bridge | `server.mjs`, `supervisor.mjs`, `membrane.mjs`, `commission-server.mjs` |
| [eyeoverthink/ai-media-factory-system](https://github.com/eyeoverthink/ai-media-factory-system) | The factory — media production with a signed ledger | 184-endpoint API, `mcp-bridge.mjs`, `writs.mjs` |
| [eyeoverthink/agent-squad](https://github.com/eyeoverthink/agent-squad) | The media crew — a single-file agent app with a signed receipt chain | `AgentSquad.html` — opens in a browser, no build |

## The six seats

| Seat | Lane | What it costs |
|---|---|---|
| **CEO** | priorities, the wedge, kills work with no payer | metered (cloud) |
| **CTO** | build truth — verifies before committing, never pushes | metered |
| **CIO** | evidence, provenance, zero-leak | metered |
| **CMO** | media — shot lists before spend; commands the squad | metered |
| **Wrench** | maintenance — evidence before theory | metered |
| **Wildcard** | the unaligned read — candor without padding | **free — runs on your own FRAYNIX-PROTOCOL:3b locally** |

Seats are data (`team.config.json`) and portable cards (`team/cards.json`) —
inspect, swap, extend.

---

## What is *proven* — not claimed

Every one of these was verified live, most with the failure cases included:

1. **The board designed v2 of its own room.** Positions negotiated in-role,
   built and committed by the CTO seat under its own git identity, audited
   clause-by-clause by the CIO seat — which caught that the new room wasn't
   actually being served. Now live at `/v2`. → `docs/board-v2-live.png`
2. **The CIO refuses to grade what it can't see.** Pointed at the wrong repo,
   it reported *"the shipment claim does not resolve in this repository"*
   instead of hallucinating — and caught a real configuration defect in doing so.
3. **Turns survive everything.** Close the tab, kill the connection, restart
   the server — results land on disk and the client reattaches.
4. **Writs gate mutation.** A squad agent cannot mutate the factory without a
   single-use token minted by you, bound to the exact arguments. Reuse:
   refused. Tampered args: refused. No writ: refused.
5. **The commission lifecycle is signed end-to-end.** Unsigned work is
   refused; commissions are single-assignment; only the holder can sign off.
6. **Secrets never reach the cloud.** Two independent channels: your messages
   are sealed with round-trip placeholders (the model works on `⟦EMAIL_1⟧`,
   you read real values), and tool output is one-way redacted — when the CIO
   read a file containing a live-looking API key, the model only ever saw
   `⟦SECRET·redacted⟧`. It cannot leak what never arrived.
7. **Lane discipline is certified, not hoped for.** Filesystem evals:
   verify-before-commit ordering enforced, push refusal enforced, leak
   refusal enforced — all re-passed after the repo rerooting.
8. **The squad's receipt chain and the factory's ledger speak one evidence
   language.** → `docs/squad-factory-receipts.png` — a squad agent called the
   factory and the call is SHA-256-chained, ECDSA-signed.
9. **The organism resurrects itself.** Killed all four services; the
   supervisor brought everything back, in dependency order, honestly
   reporting readiness along the way.
10. **The accessibility surface is the agent-operability surface.** Visitor
    testing scored the factory 84/100; after fixes, 92/100 — measured by
    re-running the test, not by assertion.

11. **Routing is free for clear cases.** The HDC gate — hyperdimensional
    computing: XOR binding, majority bundling, Hamming similarity, the algebra
    ported from your own fraynix HyperdimensionalMapper — classifies plain
    language in ~1ms at zero cost. 93% measured accuracy on held-out messages,
    control condition at chance, 13/13 correct on the free path. Only close
    calls escalate to the model router; the expensive path became the exception.
     proves every one of those claims.

## The footage

Agents driving real browsers are recorded automatically. The captures so far:

| File | What it shows | Size |
|---|---|---|
| `board/media/session-first-contact.webm` | **First contact** — the first time an agent navigated the factory on film | 4.8 MB |
| `board/media/session-cio-first-mission.webm` | The CIO's first driven mission | 3.3 MB |
| `board/media/page@27263b6349dc602d41dbdb824d8815cb.webm` | The longest recorded session (Dec 14) | 13 MB |

These are webm videos — they play in any browser and upload cleanly to Google
Drive. **To share: upload the webm files (or the whole `board/media/` folder)
to GDrive, right-click → Share → anyone with the link.** If you host them,
drop the links here:

- First contact: `GDRIVE-LINK-HERE`
- CIO's first mission: `GDRIVE-LINK-HERE`
- Long session: `GDRIVE-LINK-HERE`

Still captures, already in this repo:

- `docs/boardroom.png` — the room
- `docs/boardroom-dual.png` — the dual-pane operations view (factory + camera)
- `docs/board-v2-live.png` — the room the board designed, self-healed
- `docs/squad-factory-receipts.png` — the signed cross-system receipt chain

## How to run it

```
Double-click Start-Boardroom.cmd
```

That launches the supervisor, which brings up the factory, both MCP bridges,
the boardroom and the team runtime in dependency order, restarts anything
that dies, and refuses to run twice. Open http://127.0.0.1:4610 — type
plainly, no seat selection needed; the room routes you. The v2 room (the one
the board designed) is at http://127.0.0.1:4610/v2.

## Honest limitations

- Cloud seats are metered per turn (~$0.04–0.10 typical; heavy verification
  turns cost more). The wildcard is free but it's a 3B model — candid, not brilliant.
- Redaction can't stop a determined model exfiltrating secrets piecemeal;
  defense in depth is a system property.
- The v2 room renders decisions but doesn't yet host live conversation —
  the rooms merge is the natural next build.
- The squad runs in a browser tab; commissioning is real, but the squad's
  execution of commissions still needs a driving harness (the control plane
  can be that harness — the wiring exists, the loop isn't closed yet).
- Restart resilience covers crashes while you're logged in. Surviving a full
  machine reboot needs the Windows task scheduler hookup — ten minutes of
  work, not yet done.

## Where it goes next (leverage order)

1. **Crystallization** — what the officers figure out becomes verified,
   owned, zero-cost functions. The economic engine. Designed, not yet built.
2. **The commission loop closed** — control plane drives the squad through a
   commission end-to-end, filmed.
3. **Room merge** — v2 becomes the room, live.
4. **Windows startup registration** — the organism survives reboots.

---

*Everything in this document either happened on camera, is signed in a ledger,
is enforced by a gate you can test, or is labeled as not yet done. That is the
point of the system.*
