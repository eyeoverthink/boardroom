import { defineTool } from "@grok/agent-sdk/tools";
import { redact } from "../lib/redact";
import * as z from "zod/v4";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const root = () => process.env.MF_REPO || "V:/fray-test/boardroom";
export default defineTool({
  description:
    "Run a verification or inspection command in the repository: npm run build, node --test tests/<file>, node --check <file>, or git status/diff/log. Long-running servers are refused.",
  inputSchema: z.object({
    command: z
      .enum(["npm", "node", "git"])
      .describe("Executable — npm for build/test scripts, node for tests, git for inspection"),
    args: z.array(z.string()).max(12).describe("Arguments, e.g. ['run','build'] or ['--test','tests/brick.test.mjs']"),
  }),
  effect: "write",
  async execute({ command, args }) {
    const forbidden = args.join(" ").match(/server\.mjs|dev|watch/);
    if (command === "npm" && forbidden) throw new Error("Long-running dev servers are not allowed here");
    if (command === "git" && args[0] === "push") throw new Error("Pushing is the owner's decision");
    try {
      const exe = process.platform === "win32" && command === "npm" ? "npm.cmd" : command;
      const { stdout, stderr } = await run(exe, args, {
        cwd: root(),
        timeout: 240000,
        maxBuffer: 1024 * 512,
        shell: false,
      });
      const so = redact(stdout.slice(-6000)), se = redact(stderr.slice(-2000));
      return { ok: true, stdout: so.text, stderr: se.text, redactions: so.redactions + se.redactions || undefined };
    } catch (e: any) {
      const so = redact(String(e.stdout || "").slice(-6000)), se = redact(String(e.stderr || e.message).slice(-2000));
      return {
        ok: false,
        stdout: so.text,
        stderr: se.text,
        redactions: so.redactions + se.redactions || undefined,
      };
    }
  },
});
