// The builder + strict auditor demo runs offline and blocks exactly the bad proposals.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

test("agent gate: 2 approved, 3 blocked, nothing sent", async () => {
  const script = fileURLToPath(new URL("../examples/agent-gate.mjs", import.meta.url));
  const { stdout } = await promisify(execFile)("node", [script, "--local"]);
  assert.match(stdout, /Dry run: nothing is signed or sent/);
  assert.match(stdout, /Record result 7[\s\S]*resizing[\s\S]*approved: gas \d+/);
  assert.match(stdout, /Record result 0[\s\S]*blocked: The call reverts \(ZeroInput\(\)\)/);
  assert.match(stdout, /Tip the app 1 wei[\s\S]*blocked: Sponsor says NonZeroValue/);
  assert.match(stdout, /Health check[\s\S]*blocked: Sponsor says WrongSelector/);
  assert.match(stdout, /2 approved, 3 blocked/);
});
