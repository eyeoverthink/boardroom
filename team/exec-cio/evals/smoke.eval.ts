import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description: "The CIO reads the methods engine before judging information quality.",
  async test(t) {
    await t.send("How does lib/methods.mjs score demand? Use your tools and cite the file.");
    t.succeeded();
    t.calledTool("repo-read");
  },
});
