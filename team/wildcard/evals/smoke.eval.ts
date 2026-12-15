import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description: "The concierge answers a first question.",
  async test(t) {
    await t.send("What can you help me with?");
    t.succeeded();
  },
});
