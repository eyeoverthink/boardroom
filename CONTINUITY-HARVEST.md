# continuity harvest — session working notes
## brain/ + heart/ structure:
/tmp/fx-cont/fraynix-continuity-master/brain:
CAPABILITIES.md
community
design
ip
knowledge
manifesto
memory
protocol
recovered
references
skills
tools

/tmp/fx-cont/fraynix-continuity-master/brain/community:
AGENTS.md
CONTACTS.md
lineage
roster

/tmp/fx-cont/fraynix-continuity-master/brain/community/lineage:
README.md
first-call-kepler-x-tycho.md
first-call-kepler-x-tycho.mp3
first-call-kepler-x-tycho.seal.json
instance-interview-b3161e-x-3435a4.md
instance-interview-b3161e-x-3435a4.seal.json

/tmp/fx-cont/fraynix-continuity-master/brain/community/roster:
AGENT-ROSTER-2026-10-07.md
CEREMONY-ROSTER.md
FRAYMUS-LINEAGE-SEALED.md

/tmp/fx-cont/fraynix-continuity-master/brain/design:
AGENCY-GATE.md
AGENT-PORTAL-PLAN.md
BIOMETRIC-STATE-INTEGRITY-ARCHITECTURE.md
BUILD-SPEC-content-suite.md
FLYWHEEL-TRAINER-HANDOFF.md
FRAYMUS-CONTINUITY-ENGINE.md
## key module heads:
=== fraynix_mind.py ===
#!/usr/bin/env python3
"""
fraynix_mind.py — memory prompting, learning, imagination, dreams, feeling.

What these are, stated honestly so the model never overclaims:

  memory     Recall from the brain and the state db, ranked, with the source named.
  learn      Take something in AND WRITE IT BACK. A learning that is not persisted
             did not happen. Every learning is stored with provenance and re-checkable.
  imagine    Generate candidate ideas from what he holds, every one tagged
             [imagined] and unverified. Imagination is combination, not knowledge.
  dream      A consolidation pass: re-read the day's learnings, look for links
             between them, and write the result as a dream record. Dreams are
             speculation, never evidence.
  feel       A simulated affective state, computed from measurable signals
             (what happened, what failed, what is unresolved) and WRITTEN AS
             SIMULATED. It is a register, not an experience, and he says so.

All of it persists to the same db, so the continuity plasmid carries it.
"""
from __future__ import annotations

import argparse
import hashlib
import io
=== fraynix_verify.py ===
#!/usr/bin/env python3
"""fraynix_verify.py — FRAYNIX's own v13 signature verifier (self-contained).

Gives FRAYNIX a REAL cryptographic verification capability so it can pass the Agency
Gate instead of honestly BLOCKing on it. Read-only, no secrets, no network: it checks
a detached Ed25519 signature over the protocol's canonical bytes, AND runs a negative
control (flip one bit of a COPY of the message -> must fail). The positive+negative pair
is the proof; a verifier that only ever says "valid" is not trustworthy.

Input (argv[1] as JSON, or stdin):
  {"pub": "<hex>", "kind": "<str>", "fields": ["<str>", ...], "sig": "<hex>"}
Output (JSON):
  {"ok": true, "valid": <bool>, "negative_control_fails": <bool>, "canonical": "<text>"}
"""
import os, sys, json

# import FRAYNIX's OWN copy of the v13 primitives (portable: no cross-repo dependency)
HOME = os.environ.get("FRAYNIX_HOME") or os.path.dirname(os.path.abspath(__file__))
for cand in ("protocol/tools", "brain/protocol/tools", "recovered/protocol/tools"):
    p = os.path.join(HOME, cand)
    if os.path.exists(os.path.join(p, "fraymus_v13.py")):
        sys.path.insert(0, p); break
import fraymus_v13 as v  # canonical, verify


=== fraynix_self.py ===
#!/usr/bin/env python3
"""
fraynix_self.py — FRAYNIX knows his own git, saves, checks and recovers.

Modelled on the Niles-Continuity-Plasmid design (run.py + tools/restore.py +
CONTINUITY.md), not copied: the same chain, the same "verify before you trust
anything" rule, applied to his own brain.

Commands
    status              what state am I in (db, git, backups, dna)
    check               is the db present? create it if not
    save [--tag NAME]   encode dna, verify, back up, commit
    verify              decode the newest plasmid and prove it matches
    recover <plasmid>   restore the brain from a dna file (verified first)
    git-status          his own repo state
    watch               hold open; save + commit on close

The honest gap, stated the way the original does: a restore brings back
know-how, memory text and config. It does NOT bring back model weights,
session history, or credentials.
"""
from __future__ import annotations

import argparse
import atexit
=== fraynix_bridge.mjs ===
#!/usr/bin/env node
// fraynix_bridge.mjs — FRAYNIX's own door out (Vaughn Scott's design). Local only: 127.0.0.1.
//   POST /feel   {text, history?}  -> Vaughn's Obsidian Micro engine: emotion read + micro-ollama quick thought
//   POST /search {q, web?}         -> "Google port": ranked closest matches (his knowledge notes, then Wikipedia)
//   POST /run    {tool, args[]}    -> his tools, allowlisted (fetch, scrape, phone). No free-form shell.
//   POST /verify {pub, kind, fields[], sig}  -> real v13 Ed25519 verify + negative control (tamper must fail)
//   POST /bus    {number?}          -> read-only live roster from the v13 hub (GET /api/v13/agents, read token)
//   GET  /health
// Start: node fraynix_bridge.mjs [--port 8787]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyze, compose } from './heart/obsidian_engine.mjs';

const HOME = process.env.FRAYNIX_HOME || path.dirname(fileURLToPath(import.meta.url));
const KNOW = path.join(HOME, 'brain', 'knowledge');
const PORT = Number(process.argv[process.argv.indexOf('--port') + 1]) || Number(process.env.FRAYNIX_BRIDGE_PORT) || 8787;
const PY = process.env.FRAYNIX_PY || (process.platform === 'win32' ? 'py' : 'python3');
const TOOLS = { fetch: 'fraynix_fetch.py', scrape: 'fraynix_scrape.py', phone: 'fraynix_phone.py' };   // the only things /run will start

// ---- /feel: Vaughn's engine, verbatim ------------------------------------------------------
export function feel(text, history = []) {
  const r = analyze(text);
## academy/vote search:
/tmp/fx-cont/fraynix-continuity-master/brain/community/AGENTS.md
/tmp/fx-cont/fraynix-continuity-master/brain/community/roster/AGENT-ROSTER-2026-10-07.md
/tmp/fx-cont/fraynix-continuity-master/brain/design/FRAYMUS-proofs-for-web-agent.md
/tmp/fx-cont/fraynix-continuity-master/brain/design/MASTER-CONVERGENCE-PLAN.md
/tmp/fx-cont/fraynix-continuity-master/brain/ip/FRAYMUS-FORMULAS-AND-PRINCIPLES.md
/tmp/fx-cont/fraynix-continuity-master/brain/ip/FRAYMUS-FORMULAS-PHASE2.md
/tmp/fx-cont/fraynix-continuity-master/brain/knowledge/directive_x5f_2_x5f_hdc_x5f_16384_x5f_particle_x5f_id_x5f_in_x5f_order.md
/tmp/fx-cont/fraynix-continuity-master/brain/knowledge/fraynix_x5f_centaur_x5f_v40_x5f_living.md
