/**
 * Tests for git-watch-host.mjs — which artifacts the signal speaks about in a
 * real project. Run: node --test hooks/lib/git-watch-host.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { watchSignal } from "./git-watch-host.mjs";

const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

/** A git project on `branch` with one document and a stale index (hash "stale"). */
function project(branch, baseBranches) {
  const dir = mkdtempSync(join(tmpdir(), "git-watch-host-"));
  dirs.push(dir);
  mkdirSync(join(dir, "docs"), { recursive: true });
  writeFileSync(join(dir, "docs", "a.md"), "# A\n");
  mkdirSync(join(dir, ".kbindex"), { recursive: true });
  writeFileSync(
    join(dir, ".kbindex", "index.json"),
    JSON.stringify({ schema: 1, records: [{ path: "docs/a.md", hash: "stale" }] }),
  );
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ baseBranches }));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["checkout", "-q", "-B", branch], { cwd: dir });
  return dir;
}

test("watchSignal: a base branch — the stale index is signalled", () => {
  const signal = watchSignal(project("main", ["main"]));
  assert.match(signal, /documentation index is stale/);
});

test("watchSignal: a non-base branch — the index is not mentioned", () => {
  assert.equal(watchSignal(project("feat/x", ["main"])), null); // no CODESTYLE.md, no index signal
});

test("watchSignal: no baseBranches — today's signal", () => {
  assert.match(watchSignal(project("feat/x", [])), /documentation index is stale/);
});

test("watchSignal: an empty non-git directory is silent", () => {
  const dir = mkdtempSync(join(tmpdir(), "git-watch-host-empty-"));
  dirs.push(dir);
  assert.equal(watchSignal(dir), null);
});
