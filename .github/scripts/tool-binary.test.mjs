import { test } from "node:test";
import assert from "node:assert/strict";
import { GH_LOCATIONS, ghBinary, npxBinary } from "./tool-binary.mjs";

test("gh comes from the first fixed location that exists", () => {
  assert.equal(ghBinary((p) => p === "/usr/local/bin/gh"), "/usr/local/bin/gh");
  for (const p of GH_LOCATIONS) assert.ok(p.startsWith("/"), p);
  assert.throws(() => ghBinary(() => false), /gh wasn't found/);
});

test("npx is the one installed beside the running Node.js", () => {
  assert.equal(npxBinary("/opt/hostedtoolcache/node/24.1.0/x64/bin/node", "linux", () => true), "/opt/hostedtoolcache/node/24.1.0/x64/bin/npx");
  assert.throws(() => npxBinary("/usr/bin/node", "linux", () => false), /npx wasn't found/);
});
