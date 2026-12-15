import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { readFile, readdir } from "node:fs/promises";
import { redact } from "../lib/redact";
import { join, normalize } from "node:path";

const root = () => process.env.MF_REPO || "V:/fray-test/boardroom";
function inside(p: string) {
  const full = normalize(join(root(), p));
  if (!full.startsWith(normalize(root()))) throw new Error("Path escapes the repository");
  return full;
}
export default defineTool({
  description:
    "Read a file or list a directory in the ai-media-factory-system repository. Paths are relative to the repo root.",
  inputSchema: z.object({
    path: z.string().describe("Repo-relative path, e.g. src/Feed.jsx or lib"),
    list: z.boolean().optional().describe("List directory entries instead of reading a file"),
  }),
  effect: "read",
  async execute({ path, list }) {
    const full = inside(path || ".");
    if (list) {
      const entries = await readdir(full, { withFileTypes: true });
      return {
        entries: entries.slice(0, 200).map((e) => (e.isDirectory() ? e.name + "/" : e.name)),
      };
    }
    const text = await readFile(full, "utf8");
    const cut = text.slice(0, 40000);
    const sealed = redact(cut);
    return { path, bytes: text.length, text: sealed.text, redactions: sealed.redactions || undefined };
  },
});
