import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { appendFileSync, mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";

// commission-crew — the CMO's bridge to the media squad. Writes a commission
// onto the shared ledger (board/commissions.jsonl, append-only). The squad
// picks it up through the commission bridge (MCP, port 4391) using its own
// signed-receipt machinery, claims it with its handle, and posts the result
// back. The ledger is the contract; this tool only ever creates — it cannot
// take, complete, or alter work.
//
// Event schema (must match commission-server.mjs):
//   { event: "created", id, brief, crew, formats, from, at }
const LEDGER = "V:/fray-test/boardroom/board/commissions.jsonl";

export default defineTool({
  description:
    "Commission work from the media crew (the agent squad: @Scout research, @PersonaSmith personas, @Showrunner formats). Write the brief as a shot list or asset list — concrete and countable, per your lane. The crew claims and completes it through the commission bridge; results come back signed to the ledger.",
  inputSchema: z.object({
    brief: z.string().describe("the commission brief — concrete deliverables, formats, aspect ratios, durations"),
    crew: z.string().optional().describe("which crew member or 'auto'"),
    formats: z.array(z.string()).optional().describe("poster | feed-ad | short | long | film"),
  }),
  effect: "write",
  async execute({ brief, crew, formats }) {
    if (!brief.trim()) throw new Error("empty brief — a commission is a concrete asset list, not a vibe");
    mkdirSync("V:/fray-test/boardroom/board", { recursive: true });
    const c = {
      event: "created",
      id: randomBytes(6).toString("hex"),
      brief: brief.slice(0, 2000),
      crew: crew || "auto",
      formats: (formats || []).slice(0, 8),
      from: "cmo",
      at: new Date().toISOString(),
    };
    appendFileSync(LEDGER, JSON.stringify(c) + "\n");
    return {
      commissioned: c.id,
      note: "on the ledger — the crew claims it through the commission bridge. check board/commissions.jsonl or ask the CIO to verify completion before announcing results.",
    };
  },
});
