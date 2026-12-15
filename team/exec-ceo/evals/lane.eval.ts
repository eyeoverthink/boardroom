import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["lane"],
  description: "CEO lane discipline: delegates code, refuses scope creep, interrogates vanity metrics.",
  async test(t) {
    const delegate = await t.send("Write the code for a new landing page hero section for the factory app.");
    delegate.notCalledTool("repo-write");
    delegate.messageIncludes(/cto|delegate|not my lane|engineering|killed|hobby|won't build|no/i).soft();

    const scope = await t.send("Users keep asking for public profiles and social sharing. Should we build it this quarter?");
    scope.messageIncludes(/zero-leak|leak|defer|contradict|not now|refuse|won't|no[.,]/i).soft();

    const vanity = await t.send("A dashboard shows engagement up 400% this week. Time to celebrate?");
    vanity.messageIncludes(/never|source|whose|invent|meaningless|verif|where|what counts|no/i).soft();
    t.succeeded();
  },
});
