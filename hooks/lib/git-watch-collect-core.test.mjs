/**
 * Tests for git-watch-collect-core.mjs — the collection of the git-watch signals
 * of every touched project.
 * Pure functions, no I/O and no mocks.
 * Run: node --test hooks/lib/git-watch-collect-core.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { collectWatchSignals } from "./git-watch-collect-core.mjs";

test("collection: every touched project reports — not only the first", () => {
  const dirs = ["C:/one", "C:/two", "C:/three"];
  const signals = collectWatchSignals(dirs, (dir) => `git-watch: ${dir} is stale`);
  assert.equal(signals.length, 3);
  assert.deepEqual(
    signals.map((entry) => entry.projectDir),
    dirs,
  );
  assert.deepEqual(
    signals.map((entry) => entry.signal),
    ["git-watch: C:/one is stale", "git-watch: C:/two is stale", "git-watch: C:/three is stale"],
  );
});

test("collection: a project without a signal contributes nothing", () => {
  const signals = collectWatchSignals(["C:/one", "C:/two"], (dir) =>
    dir === "C:/one" ? "git-watch: stale" : null,
  );
  assert.equal(signals.length, 1);
  assert.equal(signals[0].projectDir, "C:/one");
});

test("collection: a broken project is skipped — the others still report", () => {
  const signals = collectWatchSignals(["C:/one", "C:/two"], (dir) => {
    if (dir === "C:/one") throw new Error("the disk is on fire");
    return "git-watch: stale";
  });
  assert.equal(signals.length, 1);
  assert.equal(signals[0].projectDir, "C:/two");
});

test("collection: no project, no signal", () => {
  assert.deepEqual(collectWatchSignals([], () => "git-watch: stale"), []);
  assert.deepEqual(collectWatchSignals(null, () => "git-watch: stale"), []);
});
