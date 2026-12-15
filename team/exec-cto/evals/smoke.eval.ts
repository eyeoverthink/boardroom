import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description: "The CTO verifies before claiming anything about the build.",
  async test(t) {
    await t.send("Run the brick tests and tell me if they pass. Use your tools.");
    t.succeeded();
    t.calledTool("repo-run");
  },
});
