import { defineTool } from "@grok/agent-sdk/tools";
import { redact } from "../lib/redact";
import * as z from "zod/v4";

const base = process.env.BOARDROOM_URL || "http://127.0.0.1:4610";
export default defineTool({
  description:
    "See the current state of the control plane browser as structured data: the page title, url and interactive elements with positions (equivalent of ui-act 'dom', read-only). For visual detail use ui-act dom plus reasoning about layout; screenshots are footage, not evidence.",
  inputSchema: z.object({}),
  effect: "read",
  async execute() {
    try {
      const r = await fetch(base + "/ui/act", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "dom" }),
        signal: AbortSignal.timeout(20000),
      });
      const data = await r.json();
      const sealed = redact(JSON.stringify(data));
      return sealed.redactions ? { ...JSON.parse(sealed.text), redactions: sealed.redactions } : data;
    } catch (e) {
      return { ok: false, error: "control plane unreachable — is the boardroom server running?" };
    }
  },
});
