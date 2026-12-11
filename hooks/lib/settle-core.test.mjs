/**
 * Tests for settle-core.mjs — the settle-boundary decisions of the extension gates:
 * the omp block budget, the pi continuation latch, and the product advisory.
 * Pure functions, no I/O and no mocks.
 * Run: node --test hooks/lib/settle-core.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SETTLE_BUDGET,
  advisoryVerdict,
  ompSettleGate,
  ompSettleVerdict,
  piSettleGate,
  piSettleVerdict,
} from "./settle-core.mjs";

test("omp fuse: the first block of a chain is allowed and spends one block", () => {
  const gate = ompSettleGate({ aborted: false, stopHookActive: false, chainBlocks: 0 });
  assert.equal(gate.mayBlock, true);
  assert.equal(gate.chainBlocks, 0);
  const verdict = ompSettleVerdict({ chainBlocks: gate.chainBlocks, message: "the index is stale" });
  assert.equal(verdict.action, "block");
  assert.equal(verdict.reason, "the index is stale");
  assert.equal(verdict.chainBlocks, 1);
});

test("omp fuse: the retry of the chain is allowed and spends the second block", () => {
  const gate = ompSettleGate({ aborted: false, stopHookActive: true, chainBlocks: 1 });
  assert.equal(gate.mayBlock, true);
  const verdict = ompSettleVerdict({ chainBlocks: gate.chainBlocks, message: "still stale" });
  assert.equal(verdict.action, "block");
  assert.equal(verdict.chainBlocks, 2);
});

test("omp fuse: a spent budget goes silent — the chain stops at two blocks", () => {
  const gate = ompSettleGate({ aborted: false, stopHookActive: true, chainBlocks: SETTLE_BUDGET });
  assert.equal(gate.mayBlock, false);
  assert.equal(gate.chainBlocks, SETTLE_BUDGET);
});

test("omp fuse: a clean settle starts a new chain — the counter resets", () => {
  const gate = ompSettleGate({ aborted: false, stopHookActive: false, chainBlocks: 2 });
  assert.equal(gate.mayBlock, true);
  assert.equal(gate.chainBlocks, 0);
});

test("omp fuse: an abort resets the chain and never continues", () => {
  const gate = ompSettleGate({ aborted: true, stopHookActive: true, chainBlocks: 2 });
  assert.equal(gate.mayBlock, false);
  assert.equal(gate.chainBlocks, 0);
});

test("omp fuse: a settle with nothing to say spends no block", () => {
  const verdict = ompSettleVerdict({ chainBlocks: 1, message: null });
  assert.equal(verdict.action, "silent");
  assert.equal(verdict.reason, null);
  assert.equal(verdict.chainBlocks, 1);
});

test("pi latch: the settle right after a forced continuation is skipped — exactly one", () => {
  const armed = piSettleVerdict({ message: "the index is stale" });
  assert.equal(armed.action, "continue");
  assert.equal(armed.continuing, true);
  const skipped = piSettleGate({ continuing: armed.continuing, aborted: false });
  assert.equal(skipped.mayContinue, false);
  assert.equal(skipped.continuing, false);
  const next = piSettleGate({ continuing: skipped.continuing, aborted: false });
  assert.equal(next.mayContinue, true);
});

test("pi latch: an aborted run is never continued", () => {
  const gate = piSettleGate({ continuing: false, aborted: true });
  assert.equal(gate.mayContinue, false);
  assert.equal(gate.continuing, false);
});

test("pi latch: a settle with nothing to say stays silent and leaves the latch clear", () => {
  const verdict = piSettleVerdict({ message: null });
  assert.equal(verdict.action, "silent");
  assert.equal(verdict.reason, null);
  assert.equal(verdict.continuing, false);
});

test("advisory: lines are spoken once, no lines are silence", () => {
  assert.deepEqual(advisoryVerdict(["product-gate: the manifest moved"]), {
    action: "advise",
    text: "product-gate: the manifest moved",
  });
  assert.deepEqual(advisoryVerdict(["first", "second"]), { action: "advise", text: "first\nsecond" });
  assert.deepEqual(advisoryVerdict([]), { action: "silent", text: null });
  assert.deepEqual(advisoryVerdict(null), { action: "silent", text: null });
});
