import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { typeString, signature, extractAbi, diffAbi } from "../src/core.js";

const here = dirname(fileURLToPath(import.meta.url));
const fix = (n) => join(here, "fixtures", n);
const load = (n) => extractAbi(JSON.parse(readFileSync(fix(n), "utf8")));

test("typeString expands tuples and preserves array suffix", () => {
  assert.equal(
    typeString({ type: "tuple[]", components: [{ type: "address" }, { type: "uint256" }] }),
    "(address,uint256)[]"
  );
  assert.equal(typeString({ type: "uint256" }), "uint256");
});

test("signature builds name(types)", () => {
  assert.equal(
    signature({ name: "transfer", inputs: [{ type: "address" }, { type: "uint256" }] }),
    "transfer(address,uint256)"
  );
});

test("extractAbi accepts raw array and artifact object", () => {
  assert.ok(Array.isArray(extractAbi([{ type: "function", name: "x" }])));
  assert.ok(Array.isArray(extractAbi({ abi: [{ type: "function", name: "x" }] })));
  assert.throws(() => extractAbi({ nope: true }));
});

test("diff detects removed / added / changed across the fixtures", () => {
  const r = diffAbi(load("old.json"), load("new.json"));
  const msgs = r.breaking.map((b) => `${b.signature} :: ${b.message}`);

  // removed function + removed error
  assert.ok(r.breaking.some((b) => b.signature === "balanceOf(address)" && b.message === "function removed"));
  assert.ok(r.breaking.some((b) => b.signature === "Unauthorized()" && b.message === "error removed"));
  // return-type change
  assert.ok(msgs.some((m) => m.startsWith("transfer(address,uint256)") && m.includes("return type changed")));
  // payable -> nonpayable is breaking
  assert.ok(msgs.some((m) => m.startsWith("deposit()") && m.includes("stateMutability")));
  // event indexed layout change
  assert.ok(r.breaking.some((b) => b.kind === "event" && b.message.includes("indexed")));
  // added function
  assert.ok(r.additions.some((a) => a.signature === "approve(address,uint256)"));

  assert.equal(r.bump, "major");
});

test("identical ABIs => no changes, bump none", () => {
  const r = diffAbi(load("old.json"), load("old.json"));
  assert.equal(r.breaking.length, 0);
  assert.equal(r.additions.length, 0);
  assert.equal(r.bump, "none");
});

test("only additions => minor bump", () => {
  const base = [{ type: "function", name: "a", inputs: [], outputs: [] }];
  const plus = [...base, { type: "function", name: "b", inputs: [], outputs: [] }];
  const r = diffAbi(base, plus);
  assert.equal(r.breaking.length, 0);
  assert.equal(r.bump, "minor");
});

test("artifact-wrapped ABI parses the same as raw", () => {
  const r = diffAbi(load("artifact_old.json"), load("old.json"));
  assert.equal(r.bump, "none");
});

// --- CLI (subprocess so process.exit doesn't kill the test runner) ---
test("CLI exits 1 and reports breaking changes", () => {
  const cli = join(here, "..", "src", "cli.js");
  let status = 0, stdout = "";
  try {
    stdout = execFileSync("node", [cli, fix("old.json"), fix("new.json"), "--no-color"], { encoding: "utf8" });
  } catch (e) {
    status = e.status;
    stdout = e.stdout || "";
  }
  assert.equal(status, 1);
  assert.match(stdout, /breaking change/);
  assert.match(stdout, /MAJOR/);
});

test("CLI exits 0 on identical ABIs", () => {
  const cli = join(here, "..", "src", "cli.js");
  const out = execFileSync("node", [cli, fix("old.json"), fix("old.json"), "--no-color"], { encoding: "utf8" });
  assert.match(out, /No interface changes/);
});
