import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const root = () => process.env.MF_REPO || "V:/fray-test/AUTONOMOUS-AGENT-FACTORY";
export default defineTool({
  description:
    "Stage and commit repository changes with a clear message. Never pushes. Commit only work you have verified with repo-run.",
  inputSchema: z.object({
    message: z.string().max(400).describe("Commit message — why, not what"),
    files: z.array(z.string()).max(40).describe("Repo-relative files to stage"),
  }),
  effect: "write",
  async execute({ message, files }) {
    await run("git", ["add", ...files], { cwd: root() });
    const { stdout } = await run(
      "git",
      ["-c", "user.name=exec-agent", "-c", "user.email=exec-agent@local", "commit", "-m", message],
      { cwd: root() },
    );
    return { committed: true, out: stdout.slice(-800) };
  },
});
