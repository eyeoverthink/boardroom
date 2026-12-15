import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { writeFile, mkdir } from "node:fs/promises";
import { join, normalize, dirname } from "node:path";

const root = () => process.env.MF_REPO || "V:/fray-test/AUTONOMOUS-AGENT-FACTORY";
export default defineTool({
  description:
    "Write a file in the ai-media-factory-system repository. Creates parent directories. You own your changes — review them with repo-read before committing.",
  inputSchema: z.object({
    path: z.string().describe("Repo-relative path"),
    content: z.string().describe("Complete file content"),
  }),
  effect: "write",
  async execute({ path, content }) {
    const full = normalize(join(root(), path));
    if (!full.startsWith(normalize(root()))) throw new Error("Path escapes the repository");
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, content, "utf8");
    return { path, bytes: content.length };
  },
});
