/**
 * Tests for hook-kit.mjs — the shared adapter kit. readHookPayload reads stdin, so it
 * is exercised in child processes; the rest runs in-process.
 * Run: node --test hooks/lib/hook-kit.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { codexContext, resolveProjectDir, run } from "./hook-kit.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

/** Reads stdin through the kit in a child process — readFileSync(0) needs a real pipe. */
function payloadOf(stdinText) {
  const script = `import("./hook-kit.mjs").then((m) => process.stdout.write(JSON.stringify(m.readHookPayload())))`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    cwd: HERE,
    input: stdinText,
    encoding: "utf8",
  });
  return { out: r.stdout, code: r.status };
}

test("readHookPayload: valid JSON parses; garbage and empty stdin read as {}", () => {
  assert.deepEqual(JSON.parse(payloadOf('{"tool_name":"Bash"}').out), { tool_name: "Bash" });
  assert.deepEqual(JSON.parse(payloadOf("not json").out), {});
  assert.deepEqual(JSON.parse(payloadOf("").out), {});
  assert.equal(payloadOf("x").code, 0); // fail-safe: garbage stdin is not a crash
});

test("run: the { code, stdout, stderr } contract every core expects", () => {
  const ok = run("node", ["-e", "process.stdout.write('out'); process.stderr.write('err')"]);
  assert.deepEqual(ok, { code: 0, stdout: "out", stderr: "err" });
  const failed = run("node", ["-e", "process.exit(3)"]);
  assert.equal(failed.code, 3);
});

test("run/runShell: the 64 MiB output cap is the default and overridable through opts", () => {
  // Well above Node's legacy 1 MiB default — a verbose tool must not crash the spawn
  // (a spawn error reads as silence, which would convert "blocked" into "allowed").
  const big = run("node", ["-e", "process.stdout.write('x'.repeat(2 * 1024 * 1024))"]);
  assert.equal(big.code, 0);
  assert.equal(big.stdout.length, 2 * 1024 * 1024);

  // An explicit opts.maxBuffer wins over the default.
  const capped = run("node", ["-e", "process.stdout.write('x'.repeat(300 * 1024))"], { maxBuffer: 64 * 1024 });
  assert.equal(capped.code, null); // spawn error — the child was killed by the tiny cap
  const uncapped = run("node", ["-e", "process.stdout.write('x'.repeat(300 * 1024))"], { maxBuffer: 1024 * 1024 });
  assert.equal(uncapped.code, 0);
  assert.equal(uncapped.stdout.length, 300 * 1024);
});

test("resolveProjectDir: the session's own git root wins, then CLAUDE_PROJECT_DIR, then cwd", () => {
  const repo = mkdtempSync(join(tmpdir(), "hook-kit-"));
  dirs.push(repo);
  const plain = mkdtempSync(join(tmpdir(), "hook-kit-plain-"));
  dirs.push(plain);
  const nested = join(repo, "sub");
  mkdirSync(nested, { recursive: true });
  execFileSync("git", ["init", "-q"], { cwd: repo });

  const saved = process.env.CLAUDE_PROJECT_DIR;
  try {
    // The session's own git root beats the host-pinned env: a worktree or a nested
    // repo must read its own markers, not the outer session's.
    process.env.CLAUDE_PROJECT_DIR = "/host/said/so";
    // The git root, not the subdirectory (realpath: git resolves macOS /var → /private/var;
    // realpath on both sides: the git flavor decides the slashes — MSYS emits "C:/…",
    // realpathSync.native(repo) is native "C:\…").
    // realpathSync.native on both sides: the Windows CI temp dir sits under the 8.3
    // short name (C:\Users\RUNNER~1\…), while git reports the long name — only the
    // native variant expands a short name back into its long form.
    assert.equal(realpathSync.native(resolveProjectDir({ cwd: nested })), realpathSync.native(repo));
    delete process.env.CLAUDE_PROJECT_DIR;
    assert.equal(realpathSync.native(resolveProjectDir({ cwd: nested })), realpathSync.native(repo));
    // Non-git session: the host-pinned env is the fallback for the project lookups…
    process.env.CLAUDE_PROJECT_DIR = "/host/said/so";
    assert.equal(resolveProjectDir({ cwd: plain }), "/host/said/so");
    delete process.env.CLAUDE_PROJECT_DIR;
    // …and the cwd is the last resort.
    assert.equal(realpathSync.native(resolveProjectDir({ cwd: plain })), realpathSync.native(plain));
  } finally {
    if (saved === undefined) delete process.env.CLAUDE_PROJECT_DIR;
    else process.env.CLAUDE_PROJECT_DIR = saved;
  }
});

test("codexContext: the additionalContext envelope Codex reads", () => {
  const envelope = JSON.parse(codexContext("PostToolUse", "hello"));
  assert.deepEqual(envelope, {
    hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: "hello" },
  });
});
