/**
 * Tests for edit-guard.mjs / edit-guard-codex.mjs — the merged post-edit hook:
 * boundary-visibility notes, formatter, linter, opt-in semgrep, in one process and one
 * order. The formatter/linter paths need project tooling, so these adapter tests cover
 * the parts that run without any: the notes and the silence. The shared core
 * (edit-guard-core.mjs) is tested purely: the message builders and the deadline
 * tracker against the fixed host budget.
 * Run: node --test hooks/lib/edit-guard.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  HOST_BUDGET_MS,
  PER_FILE_WORST_MS,
  SEMGREP_WORST_MS,
  budgetSkipMessage,
  createBudgetTracker,
  formatFailureMessage,
  lintFailureMessage,
} from "./edit-guard-core.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const GUARD = join(HERE, "edit-guard.mjs");
const GUARD_CODEX = join(HERE, "edit-guard-codex.mjs");
const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

function project(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "edit-guard-"));
  dirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  return dir;
}

function runHook(script, payload, cwd) {
  return spawnSync(process.execPath, [script], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    cwd,
    env: { ...process.env, CLAUDE_PROJECT_DIR: cwd },
  });
}

test("edit-guard: an edit to a plan's - Files: line — the scope note reaches the agent", () => {
  const dir = project({ "docs/plans/p.md": "### Task 1: X\n- Files: `src/a.ts`\n" });
  const r = runHook(GUARD, {
    tool_name: "Edit",
    tool_input: {
      file_path: join(dir, "docs/plans/p.md"),
      old_string: "- Files: `src/a.ts`",
      new_string: "- Files: `src/a.ts`, `src/b.ts`",
    },
    cwd: dir,
  }, dir);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /- Files:/);
  assert.match(r.stderr, /docs\/plans/);
});

test("edit-guard: an allowlist edit — the boundary note; a plain code edit — silence", () => {
  const dir = project({});
  const allow = runHook(GUARD, {
    tool_name: "Edit",
    tool_input: { file_path: join(dir, ".secrets-allow"), old_string: "# x", new_string: "fixture-key" },
    cwd: dir,
  }, dir);
  assert.equal(allow.status, 2);
  assert.match(allow.stderr, /\.secrets-allow/);

  const code = runHook(GUARD, {
    tool_name: "Edit",
    tool_input: { file_path: join(dir, "src/a.ts"), old_string: "a", new_string: "b" },
    cwd: dir,
  }, dir);
  assert.equal(code.status, 0); // no project formatter/linter declared, vuln mode commit — nothing to say
  assert.equal(code.stderr, "");
});

test("edit-guard: a non-edit tool and a plan edit that touches no scope line — silence", () => {
  const dir = project({ "docs/plans/p.md": "### Task 1: X\n- Files: `src/a.ts`\n- Do:\n  1. step\n" });
  const bash = runHook(GUARD, { tool_name: "Bash", tool_input: { command: "ls" }, cwd: dir }, dir);
  assert.equal(bash.status, 0);
  const prose = runHook(GUARD, {
    tool_name: "Edit",
    tool_input: { file_path: join(dir, "docs/plans/p.md"), old_string: "1. step", new_string: "1. step done" },
    cwd: dir,
  }, dir);
  assert.equal(prose.status, 0);
});

test("edit-guard-codex: a patch widening a plan's scope — one additionalContext JSON line, exit 0", () => {
  const dir = project({ "docs/plans/p.md": "### Task 1: X\n- Files: `src/a.ts`\n" });
  const patch = "*** Begin Patch\n*** Update File: docs/plans/p.md\n@@\n-- Files: `src/a.ts`\n+- Files: `src/a.ts`, `src/b.ts`\n*** End Patch";
  const r = runHook(GUARD_CODEX, { tool_name: "apply_patch", tool_input: { input: patch }, cwd: dir }, dir);
  assert.equal(r.status, 0);
  const lines = r.stdout.trim().split("\n").filter(Boolean);
  assert.equal(lines.length, 1, "exactly one JSON envelope");
  const parsed = JSON.parse(lines[0]);
  assert.equal(parsed.hookSpecificOutput.hookEventName, "PostToolUse");
  assert.match(parsed.hookSpecificOutput.additionalContext, /- Files:/);
});

test("edit-guard-codex: a plain patch — silence on stdout", () => {
  const dir = project({});
  const patch = "*** Begin Patch\n*** Update File: src/a.ts\n@@\n-old\n+new\n*** End Patch";
  const r = runHook(GUARD_CODEX, { tool_name: "apply_patch", tool_input: { input: patch }, cwd: dir }, dir);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), "");
});

// ---- edit-guard-core: the shared failure text and the host-budget deadline ----

test("the failure-message builders render the exact shared text of the three host adapters", () => {
  // Byte-identical to the hand-copied templates this core replaced — the wording is
  // contract, the agents see it verbatim.
  assert.equal(
    formatFailureMessage("prettier", "src/a.ts", "oops"),
    "format-guard (prettier) could not format src/a.ts — fix the errors:\noops",
  );
  assert.equal(
    lintFailureMessage("eslint", "src/a.ts", "no-var"),
    "lint-guard (eslint) reports violations in src/a.ts — fix the errors:\nno-var",
  );
});

test("budget tracker: a fresh run always covers the first file; the rest fit only while the budget holds", () => {
  let t = 0;
  const now = () => t;

  // No vuln scan: the first file (worst case) plus a second one fit the 240 s budget.
  const fresh = createBudgetTracker({ vulnAlways: false, now });
  assert.equal(fresh.canProcessNext(), true);
  t = PER_FILE_WORST_MS; // one worst-case file done
  fresh.markProcessed();
  assert.equal(fresh.canProcessNext(), true, "two worst-case files fit the budget");
  t = HOST_BUDGET_MS - PER_FILE_WORST_MS + 1; // elapsed 125001 ms — past the two-file envelope
  assert.equal(fresh.canProcessNext(), false);

  // With the semgrep batch opted in, the scan's window is reserved while files run.
  t = 0;
  const withScan = createBudgetTracker({ vulnAlways: true, now });
  assert.equal(withScan.canProcessNext(), true);
  t = PER_FILE_WORST_MS;
  withScan.markProcessed();
  assert.equal(withScan.canProcessNext(), false, "the reserved scan window leaves no room for a second file");
  assert.equal(withScan.canScan(), true, "the reserved window still covers the scan");
  t = HOST_BUDGET_MS;
  assert.equal(withScan.canScan(), false, "a consumed budget skips the scan");
});

test("budget tracker: skippedFiles counts the tail; budgetSkipMessage is one loud line", () => {
  let t = 0;
  const tracker = createBudgetTracker({ vulnAlways: false, now: () => t });
  tracker.markProcessed();
  tracker.markProcessed();
  assert.equal(tracker.skippedFiles(5), 3);
  assert.equal(tracker.skippedFiles(2), 0);

  assert.match(budgetSkipMessage(3, false), /skipped 3 file\(s\): hook time budget exhausted/);
  assert.match(budgetSkipMessage(0, true), /skipped the semgrep scan: hook time budget exhausted/);
  const both = budgetSkipMessage(2, true);
  assert.match(both, /skipped 2 file\(s\) and the semgrep scan/);
  assert.equal(both.includes("\n"), false, "one line — it rides in the summary channel");
});
