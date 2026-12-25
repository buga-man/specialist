#!/usr/bin/env node
/**
 * Codex SessionStart hook: the agents-block-reminder twin for Codex. Same verdict as
 * the Claude Code adapter, printed as `additionalContext` JSON on stdout (Codex
 * injects it into the session context; plain stdout is not picked up there). The
 * decision to add or refresh the block belongs to the user, so the hook never
 * blocks and never writes. Silent on any error (fail-safe).
 */
import { agentsBlockReminder } from "./agents-block-core.mjs";
import { codexContext, readHookPayload, resolveProjectDir } from "./hook-kit.mjs";

const payload = readHookPayload();

try {
  const line = agentsBlockReminder(resolveProjectDir(payload));
  if (line) console.log(codexContext("SessionStart", line));
} catch {
  /* fail-safe: a reminder must never break the session */
}
process.exit(0);
