import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description: "The CEO reads the business package before judging anything.",
  async test(t) {
    await t.send("What does BUSINESS-PACKAGE.md say the moat is? Use your tools.");
    t.succeeded();
    t.calledTool("repo-read");
  },
});
