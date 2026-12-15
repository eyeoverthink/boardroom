import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

const base = process.env.BOARDROOM_URL || "http://127.0.0.1:4610";
export default defineTool({
  description:
    "Act on the live factory interface through the control plane browser: click buttons or links by visible text, type into fields, press keys, scroll, navigate, hover, wait, or dump the interactive elements (action 'dom'). Use 'dom' first when unsure what is on screen. Every session is recorded as footage.",
  inputSchema: z.object({
    action: z.enum(["goto", "click", "type", "press", "scroll", "hover", "wait", "dom"]),
    text: z.string().optional().describe("Visible text for click, or content for type"),
    selector: z.string().optional().describe("CSS selector when text is ambiguous"),
    x: z.number().optional(),
    y: z.number().optional(),
    dx: z.number().optional(),
    dy: z.number().optional(),
    key: z.string().optional(),
    path: z.string().optional(),
    ms: z.number().optional(),
  }),
  effect: "write",
  async execute(args) {
    try {
      const r = await fetch(base + "/ui/act", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(45000),
      });
      return await r.json();
    } catch (e) {
      return { ok: false, error: "control plane unreachable — is the boardroom server running?" };
    }
  },
});
