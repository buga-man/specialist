/**
 * Tests for managed-block.mjs — the managed region of a repository's context file.
 * Run: node --test hooks/lib/managed-block.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { BLOCK_END, BLOCK_START, applyManagedBlock, blockState, renderManagedBlock } from "./managed-block.mjs";

const OWNER = "# Project\n\nThe owner wrote this.\n\n- a rule the plugin knows nothing about\n";

test("block: an existing file is appended to and every existing byte survives", () => {
  const result = applyManagedBlock(OWNER);
  assert.equal(result.action, "appended");
  assert.ok(result.text.startsWith(OWNER));
  assert.ok(result.text.includes(BLOCK_START));
  assert.ok(result.text.includes("kb.mjs related <path>"));
  assert.equal(blockState(result.text), "fresh");
});

test("block: a second apply changes nothing; a different block replaces only the region", () => {
  const first = applyManagedBlock(OWNER);
  assert.equal(applyManagedBlock(first.text).action, "unchanged");
  const other = renderManagedBlock(["## specialist", "", "- another line"]);
  const replaced = applyManagedBlock(first.text, other);
  assert.equal(replaced.action, "replaced");
  assert.ok(replaced.text.startsWith(OWNER));
  assert.equal(blockState(replaced.text, other), "fresh");
  assert.equal(blockState(replaced.text), "stale");
});

test("block: a hand-written rule is an overlap, unbalanced markers are refused", () => {
  const own = "# Project\n\nRead the ## Related block and run kb.mjs related <path>.\n";
  const overlap = applyManagedBlock(own);
  assert.equal(overlap.action, "overlap");
  assert.equal(overlap.text, own);
  const broken = "# Project\n\n" + BLOCK_START + "\n- stray\n";
  const refused = applyManagedBlock(broken);
  assert.equal(refused.action, "refused");
  assert.equal(refused.text, broken);
  assert.equal(blockState("no region here"), "absent");
});

test("block: a CRLF checkout reads fresh, stays unchanged and keeps its line endings", () => {
  const crlfOwner = OWNER.replace(/\n/g, "\r\n");
  const appended = applyManagedBlock(crlfOwner);
  assert.equal(appended.action, "appended");
  assert.ok(appended.text.startsWith(crlfOwner));
  assert.ok(!/[^\r]\n/.test(appended.text)); // no bare LF inside the CRLF file
  assert.equal(blockState(appended.text), "fresh");
  assert.equal(applyManagedBlock(appended.text).action, "unchanged");
  const other = renderManagedBlock(["## specialist", "", "- another line"]);
  const replaced = applyManagedBlock(appended.text, other);
  assert.equal(replaced.action, "replaced");
  assert.ok(!/[^\r]\n/.test(replaced.text));
  assert.equal(blockState(replaced.text, other), "fresh");
  assert.equal(blockState(replaced.text), "stale");
});

test("block: repeated or out-of-order markers are refused and never read as absent", () => {
  const block = renderManagedBlock();
  const twiceStart = "# Project\n\n" + BLOCK_START + "\n" + block + "\n";
  const twiceEnd = "# Project\n\n" + block + "\n" + BLOCK_END + "\n";
  const reversed = "# Project\n\n" + BLOCK_END + "\n" + BLOCK_START + "\n";
  for (const text of [twiceStart, twiceEnd, reversed]) {
    assert.equal(applyManagedBlock(text).action, "refused");
    assert.notEqual(blockState(text), "absent");
    assert.equal(blockState(text), "stale");
  }
});
