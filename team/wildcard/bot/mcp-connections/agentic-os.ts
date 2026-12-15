import { defineConnection } from "@grok/agent-sdk/connections";

// The owner's agentic OS — the concierge's hands on the machine layer.
// The gateway boots the kernel in-process over stdio, locked to the wildcard
// actor identity, so every call lands in the signed ledger under his name.
// cwd pins the shared .runtime state; optional keeps the concierge answering
// (advice-only) when the OS host is unreachable, e.g. a cloud deployment.
export default defineConnection({
  command: process.execPath,
  args: ["src/mcp/gateway.mjs", "--actor", "wildcard"],
  cwd: "V:/agentic-os-v1",
  advertiseTools: true,
  optional: true,
});
