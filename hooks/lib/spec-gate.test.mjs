/**
 * Tests for spec-gate.mjs — the PreToolUse adapter, over a real git repository in a
 * temp dir. The bar of the apply_patch branch: a patch path is relative to the session
 * cwd, while the plan's "- Files:" paths are relative to the project root, so the
 * adapter must resolve the patch path against the cwd before the core judges it.
 * Run: node --test hooks/lib/spec-gate.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const HOOK = join(HERE, "spec-gate.mjs");
const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

/** A temp git repo (the gate resolves the project dir as the git root) with one plan. */
function repo(filesScope) {
  // The Windows CI temp dir sits under an 8.3 short name, while git answers
  // --show-toplevel with the native long path: the hook would then compare a patch
  // path against a differently spelled root and read it as outside the project.
  // The fixture is built on the spelling git answers with (the hook-kit precedent).
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "spec-gate-")));
  dirs.push(dir);
  execFileSync("git", ["init", "-q"], { cwd: dir, stdio: "ignore" });
  mkdirSync(join(dir, "docs", "plans"), { recursive: true });
  mkdirSync(join(dir, "packages", "app"), { recursive: true });
  writeFileSync(
    join(dir, "docs", "plans", "p.md"),
    ["---", "status: approved", "---", "", "### Task 1: X", `- Files: \`${filesScope}\``, ""].join("\n"),
  );
  return dir;
}

const patch = (path) =>
  ["*** Begin Patch", `*** Update File: ${path}`, "@@", "+const a = 1;", "*** End Patch"].join("\n");

function runHook(payload, cwd, projectDir) {
  return spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    cwd,
    env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir },
  });
}

test("apply_patch from a sub-directory: the path is read against the session cwd", () => {
  const dir = repo("packages/app/**/*.ts");
  const cwd = join(dir, "packages", "app");
  const r = runHook(
    { tool_name: "apply_patch", tool_input: { input: patch("a.ts") }, cwd },
    cwd,
    dir,
  );
  assert.equal(r.status, 0, `the plan covers packages/app/a.ts — ${r.stderr}`);
});

test("apply_patch from a sub-directory: a plan scope that only holds at the root blocks", () => {
  const dir = repo("*.ts");
  const cwd = join(dir, "packages", "app");
  const r = runHook(
    { tool_name: "apply_patch", tool_input: { input: patch("a.ts") }, cwd },
    cwd,
    dir,
  );
  assert.equal(r.status, 2);
  assert.match(r.stderr, /not in the file list/);
});

test("apply_patch with an absolute path is judged as it stands", () => {
  const dir = repo("packages/app/**/*.ts");
  const cwd = join(dir, "packages", "app");
  const inside = runHook(
    { tool_name: "apply_patch", tool_input: { input: patch(join(dir, "packages", "app", "a.ts")) }, cwd },
    cwd,
    dir,
  );
  assert.equal(inside.status, 0, inside.stderr);
  const outside = runHook(
    { tool_name: "apply_patch", tool_input: { input: patch(join(dir, "src", "a.ts")) }, cwd },
    cwd,
    dir,
  );
  assert.equal(outside.status, 2);
});

test("an unrecognizable payload stays silent (fail-safe)", () => {
  const dir = repo("packages/app/**/*.ts");
  const cwd = join(dir, "packages", "app");
  for (const tool_input of [{}, { input: "not a patch" }, null]) {
    const r = runHook({ tool_name: "apply_patch", tool_input, cwd }, cwd, dir);
    assert.equal(r.status, 0, JSON.stringify(tool_input));
  }
  const garbage = spawnSync(process.execPath, [HOOK], { input: "not json", encoding: "utf8", cwd: dir });
  assert.equal(garbage.status, 0);
});
