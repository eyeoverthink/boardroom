import { defineTool } from "@grok/agent-sdk/tools";
import { redact } from "../lib/redact";
import * as z from "zod/v4";

const baseUrl = process.env.MF_API || "http://localhost:4387";
export default defineTool({
  description:
    "Call the running ai-media-factory-system app API (read-only GET endpoints). Examples: /api/projects, or /api/projects/<id>/demand for the methods engine. Use it to verify the app behaves as the code claims.",
  inputSchema: z.object({
    path: z.string().describe("API path starting with /api"),
  }),
  effect: "read",
  async execute({ path }) {
    if (!path.startsWith("/api")) throw new Error("Only /api paths");
    const r = await fetch(baseUrl + path, { headers: { "x-ouro": "1" } });
    const text = await r.text();
    const sealed = redact(text.slice(0, 12000));
    return { status: r.status, body: sealed.text, redactions: sealed.redactions || undefined };
  },
});
