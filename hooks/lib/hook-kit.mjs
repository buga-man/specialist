/**
 * hook-kit.mjs — the shared kit for the thin host adapters (Claude Code and Codex).
 * One place for the boilerplate every adapter repeats: stdin payload parsing, the
 * child-process runner contract the cores expect, the project-directory resolution,
 * the Codex `additionalContext` JSON envelope and the plugin-root paths. The per-host
 * decision protocols (exit 2 + stderr vs JSON stdout) stay in the adapters.
 *
 * Fail-safe by contract: readHookPayload never throws — empty or garbage stdin reads
 * as {}, so an adapter's own logic decides what an empty payload means.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gitRoot } from "../../skills/kb-index/scripts/lib/kb-fs.mjs";

/** The root of the plugin: the repository root (hooks/lib sits two levels below it). */
export const PLUGIN_ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** The path of the kb.mjs CLI, for the rebuild command in the signals. */
export const KB_CLI = join(PLUGIN_ROOT, "skills", "kb-index", "scripts", "kb.mjs");

/** The hook payload from stdin: parsed JSON, or {} on empty/garbage stdin. */
export function readHookPayload() {
  try {
    return JSON.parse(readFileSync(0, "utf8")) || {};
  } catch {
    return {};
  }
}

/** The default output cap for run()/runShell(): 64 MiB. Node's old 1 MiB default turned
 *  a verbose tool (a formatter dumping a huge diff) into a spawn error — and a spawn
 *  error reads as silence, which converts a "blocked" verdict into an "allowed" one. */
const DEFAULT_MAX_BUFFER = 64 * 1024 * 1024;

/** The child-process runner contract every core expects: { code, stdout, stderr }.
 *  The output cap defaults to 64 MiB and is overridable through opts. There is NO
 *  forced global timeout here by contract: the callers own their budgets (suite-gate
 *  runs long test suites through runShell; the adapters pass the manifest timeouts). */
export function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { maxBuffer: DEFAULT_MAX_BUFFER, ...opts, encoding: "utf8", windowsHide: true });
  return { code: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

/** The shell-line runner for commands that come from project config files (`.suite-gate`)
 *  as command lines, not argv — the shell sorts out quoting and `&&` for them. The same
 *  64 MiB default cap (overridable through opts); no forced timeout — a long test suite
 *  is a legitimate use, its budget belongs to the caller. */
export function runShell(commandLine, opts = {}) {
  const r = spawnSync(String(commandLine), {
    maxBuffer: DEFAULT_MAX_BUFFER,
    ...opts,
    shell: true,
    encoding: "utf8",
    windowsHide: true,
  });
  return { code: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

/** The project directory of a hook call: the session's own git root wins (a worktree
 *  or a nested repo must read its own markers), the host-pinned CLAUDE_PROJECT_DIR is
 *  the fallback for non-git sessions, then the cwd. One resolution so the per-project
 *  lookups (.spec-gate, .secrets-allow, .vuln-guard, CODESTYLE.md, .kbindex) agree
 *  across hooks regardless of the session's working directory. */
export function resolveProjectDir(payload) {
  const cwd = String(payload?.cwd || process.cwd());
  return gitRoot(cwd) || process.env.CLAUDE_PROJECT_DIR || cwd;
}

/** The Codex PostToolUse/SessionStart envelope: the text becomes agent context
 *  (Codex PostToolUse is record-only, and plain stdout is not picked up there). */
export function codexContext(eventName, text) {
  return JSON.stringify({
    hookSpecificOutput: { hookEventName: eventName, additionalContext: text },
  });
}
