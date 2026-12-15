// patch-memory-junction.mjs — re-applied by postinstall after every npm install.
//
// Why this exists: the framework links <stateRoot>/memory into each session
// workspace with symlink(target, linkPath, "dir"). On unprivileged Windows
// (no Developer Mode) type "dir" fails with EPERM, so the concierge cannot
// read its own journal. Type "junction" needs no privilege for local
// directories and is ignored on non-Windows platforms, so this patch is
// safe everywhere — and the memory read-path becomes identical cross-platform.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const target = join(here, "node_modules", "@grok", "agent-sdk", "dist", "internal", "workspace.js");

if (!existsSync(target)) {
  console.log("patch-memory-junction: workspace.js not found, skipping (deps not installed yet?)");
  process.exit(0);
}

const src = readFileSync(target, "utf8");
const NEEDLE = 'symlink(target, linkPath, "dir")';
const REPLACEMENT = 'symlink(target, linkPath, "junction")';

if (src.includes(REPLACEMENT)) {
  console.log("patch-memory-junction: already applied");
  process.exit(0);
}
if (!src.includes(NEEDLE)) {
  console.warn("patch-memory-junction: WARNING — needle not found; framework internals changed?");
  process.exit(0);
}
writeFileSync(target, src.replace(NEEDLE, REPLACEMENT), "utf8");
console.log("patch-memory-junction: applied (dir -> junction)");
