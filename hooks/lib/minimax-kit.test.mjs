/**
 * Tests for the MiniMax Code host bridge (minimax-kit.mjs and the *-minimax.mjs
 * wrappers): native MiniMax payloads normalize into the Claude adapter shape and the
 * wrappers reuse the shared guards over real fixtures.
 * Run: node --test hooks/lib/minimax-kit.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeMinimaxPayload } from "./minimax-kit.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

function tempDir(prefix = "minimax-kit-") {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), prefix)));
  dirs.push(dir);
  return dir;
}

function runWrapper(wrapper, payload, cwd) {
  return spawnSync(process.execPath, [join(HERE, wrapper)], {
    input: typeof payload === "string" ? payload : JSON.stringify(payload),
    encoding: "utf8",
    cwd,
    env: { ...process.env, CLAUDE_PROJECT_DIR: cwd },
  });
}

test("normalize: native write path becomes an absolute file_path", () => {
  const cwd = tempDir();
  const out = normalizeMinimaxPayload({
    hook_event_name: "PreToolUse",
    tool_name: "write",
    tool_input: { path: "src/app.ts", content: "x" },
    cwd,
  });
  assert.equal(out.tool_name, "Write");
  assert.equal(out.tool_input.file_path, resolve(cwd, "src/app.ts"));
  assert.equal(out.tool_input.path, undefined);
  assert.equal(out.tool_input.content, "x");
});

test("normalize: native edit resolves a relative file_path, an absolute stays", () => {
  const cwd = tempDir();
  const rel = normalizeMinimaxPayload({
    tool_name: "edit",
    tool_input: { file_path: "src/app.ts", old_string: "a", new_string: "b" },
    cwd,
  });
  assert.equal(rel.tool_name, "Edit");
  assert.equal(rel.tool_input.file_path, resolve(cwd, "src/app.ts"));
  const abs = join(cwd, "src", "other.ts");
  const keep = normalizeMinimaxPayload({
    tool_name: "edit",
    tool_input: { file_path: abs, old_string: "a", new_string: "b" },
    cwd,
  });
  assert.equal(keep.tool_input.file_path, abs);
  assert.ok(isAbsolute(keep.tool_input.file_path));
});

test("normalize: skill name becomes the skill field; bash stays bash", () => {
  const skill = normalizeMinimaxPayload({
    tool_name: "skill",
    tool_input: { name: "specialist:brainstorm" },
  });
  assert.equal(skill.tool_name, "Skill");
  assert.equal(skill.tool_input.skill, "specialist:brainstorm");

  const bash = normalizeMinimaxPayload({ tool_name: "bash", tool_input: { command: "git status" } });
  assert.equal(bash.tool_name, "Bash");
  assert.deepEqual(bash.tool_input, { command: "git status" });
});

test("normalize: garbage and already-normalized payloads are safe", () => {
  assert.deepEqual(normalizeMinimaxPayload(null), {});
  assert.deepEqual(normalizeMinimaxPayload([1, 2]), {});
  const once = normalizeMinimaxPayload({
    tool_name: "write",
    tool_input: { path: "a.txt", content: "c" },
    cwd: "/work",
  });
  assert.deepEqual(normalizeMinimaxPayload(once), once);
});

test("wrapper skill-gate: a native skill call is blocked under the fast profile", () => {
  const dir = tempDir("minimax-skill-");
  writeFileSync(join(dir, ".spec-gate"), "fast\n");
  const r = runWrapper(
    "skill-gate-minimax.mjs",
    { hook_event_name: "PreToolUse", tool_name: "skill", tool_input: { name: "specialist:brainstorm" }, cwd: dir },
    dir,
  );
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /skill-gate/);
  assert.match(r.stderr, /brainstorm/);
});

test("wrapper bash-policy: a native read-only bash call auto-approves in MiniMax JSON", () => {
  const dir = tempDir("minimax-policy-");
  const r = runWrapper(
    "bash-policy-minimax.mjs",
    { hook_event_name: "PreToolUse", tool_name: "bash", tool_input: { command: "git status" }, cwd: dir },
    dir,
  );
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.hookSpecificOutput.hookEventName, "PreToolUse");
  assert.equal(out.hookSpecificOutput.permissionDecision, "allow");
});

test("wrapper spec-gate: a native write outside the approved plan scope blocks; inside allows", () => {
  const dir = tempDir("minimax-specgate-");
  execFileSync("git", ["init", "-q"], { cwd: dir, stdio: "ignore" });
  mkdirSync(join(dir, "docs", "plans"), { recursive: true });
  mkdirSync(join(dir, "src"), { recursive: true });
  writeFileSync(
    join(dir, "docs", "plans", "p.md"),
    ["---", "status: approved", "---", "", "### Task 1: X", "- Files: `src/**`", ""].join("\n"),
  );
  const outside = runWrapper(
    "spec-gate-minimax.mjs",
    { hook_event_name: "PreToolUse", tool_name: "write", tool_input: { path: "other/x.ts", content: "x" }, cwd: dir },
    dir,
  );
  assert.equal(outside.status, 2);
  assert.match(outside.stderr, /not in the file list/);
  const inside = runWrapper(
    "spec-gate-minimax.mjs",
    { hook_event_name: "PreToolUse", tool_name: "write", tool_input: { path: "src/a.ts", content: "x" }, cwd: dir },
    dir,
  );
  assert.equal(inside.status, 0, inside.stderr);
});

test("wrapper: garbage stdin reads as silence, never as a decision", () => {
  const dir = tempDir("minimax-garbage-");
  const r = runWrapper("spec-gate-minimax.mjs", "{not json", dir);
  assert.equal(r.status, 0);
  assert.equal(r.stderr, "");
});
