/**
 * minimax-kit.mjs — the MiniMax Code host bridge for the *-minimax.mjs wrappers.
 *
 * MiniMax Code runs plugin hooks declared in the native MiniMax manifest
 * (.minimax-plugin/plugin.json -> hooks/hooks-minimax.json). The wire contract is the
 * same stdin JSON / exit 2 / JSON stdout family as Claude Code, but the payload speaks
 * the host's native tool names (bash, read, write, edit, task, skill) and native input
 * shapes: write and read carry `path` (not `file_path`), edit carries `file_path`
 * relative to the session cwd, the skill tool carries `name` (not `skill`).
 *
 * One logic, no second copy of a guard: a *-minimax.mjs wrapper normalizes the native
 * payload into the Claude Code shape and delegates to the existing Claude adapter in
 * a child process, forwarding its stdout, stderr and exit code unchanged — the
 * Claude protocol (exit 2 = block with stderr, PreToolUse permissionDecision JSON,
 * SessionStart plain stdout, Stop exit 2 = continue) is accepted by MiniMax Code's
 * hook runtime for the same events.
 *
 * Fail-safe by contract: garbage stdin, a bridge error, a missing adapter -> exit 0,
 * silent — the bridge never invents a decision.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

/** The native MiniMax Code tool name -> the Claude Code tool name the adapters read. */
const TOOL_NAMES = {
  bash: "Bash",
  read: "Read",
  write: "Write",
  edit: "Edit",
  task: "Agent",
  skill: "Skill",
};

/** Rewrites one MiniMax Code native hook payload into the Claude Code adapter shape.
 *  Pure and idempotent: an already-normalized payload passes through unchanged. */
export function normalizeMinimaxPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return {};
  const out = { ...payload };
  const cwd = String(payload.cwd || "");
  const nativeName = String(payload.tool_name || "");
  const name = TOOL_NAMES[nativeName.toLowerCase()] ?? nativeName;
  if (name) out.tool_name = name;

  const rawInput = payload.tool_input;
  if (rawInput && typeof rawInput === "object" && !Array.isArray(rawInput)) {
    const input = { ...rawInput };
    const absolute = (value) => (isAbsolute(value) || !cwd ? value : resolve(cwd, value));
    if (name === "Write" || name === "Read") {
      if (typeof input.path === "string" && typeof input.file_path !== "string") {
        input.file_path = absolute(input.path);
        delete input.path;
      }
    } else if (name === "Edit") {
      if (typeof input.file_path === "string") input.file_path = absolute(input.file_path);
    } else if (name === "Skill") {
      if (typeof input.skill !== "string") {
        input.skill = String(input.name ?? input.command ?? "");
      }
    }
    out.tool_input = input;
  }
  return out;
}

/** Runs the named Claude adapter over the normalized payload read from stdin, then
 *  mirrors its stdout/stderr/exit code. Never throws; an internal error exits 0. */
export function runMinimaxAdapter(adapter) {
  let status = 0;
  try {
    let raw = "";
    try {
      raw = readFileSync(0, "utf8");
    } catch {
      raw = "";
    }
    let payload = {};
    try {
      payload = JSON.parse(raw);
    } catch {
      payload = {};
    }
    const normalized = normalizeMinimaxPayload(payload);
    const r = spawnSync(process.execPath, [join(HERE, adapter)], {
      input: JSON.stringify(normalized),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
    });
    if (r.stdout) process.stdout.write(r.stdout);
    if (r.stderr) process.stderr.write(r.stderr);
    status = typeof r.status === "number" ? r.status : 0;
  } catch {
    status = 0;
  }
  process.exit(status);
}
