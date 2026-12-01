// Runs gh and npx from fixed locations instead of looking them up on PATH (SonarQube S4036), so a writable directory
// earlier on PATH can't swap in another program. Same idea as git-binary.mjs.

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

export const GH_LOCATIONS = ["/usr/bin/gh", "/usr/local/bin/gh", "/opt/homebrew/bin/gh"];

/** The absolute path of the GitHub CLI. Throws when it isn't in any of the fixed locations. */
export function ghBinary(exists = existsSync) {
  const found = GH_LOCATIONS.find((location) => exists(location));
  if (!found) throw new Error(`gh wasn't found in ${GH_LOCATIONS.join(", ")}.`);
  return found;
}

/** npx from the same Node.js install that's running this script, never one found on PATH. */
export function npxBinary(execPath = process.execPath, platform = process.platform, exists = existsSync) {
  const found = join(dirname(execPath), platform === "win32" ? "npx.cmd" : "npx");
  if (!exists(found)) throw new Error(`npx wasn't found next to Node.js at ${found}.`);
  return found;
}
