#!/usr/bin/env node
/**
 * Claude Code / ZCode SessionStart hook: one line of context about the AGENTS.md
 * managed block. When the repository's AGENTS.md exists but carries no fresh
 * `<!-- specialist:start -->` region, one line goes to stdout (SessionStart stdout
 * becomes session context); the decision to add or refresh the block belongs to
 * the user, so the hook never blocks and never writes. The state computation lives
 * in agents-block-core.mjs over managed-block.mjs — one logic, no second copy.
 *
 * Silent: without an AGENTS.md, on a fresh block and on any internal error
 * (fail-safe — a reminder must never break the session).
 */
import { agentsBlockReminder } from "./agents-block-core.mjs";
import { readHookPayload, resolveProjectDir } from "./hook-kit.mjs";

const payload = readHookPayload();

try {
  const line = agentsBlockReminder(resolveProjectDir(payload));
  if (line) console.log(line);
} catch {
  /* fail-safe: a reminder must never break the session */
}
process.exit(0);
