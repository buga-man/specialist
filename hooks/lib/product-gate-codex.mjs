#!/usr/bin/env node
/**
 * Codex Stop hook: the product-gate twin for Codex. The gate NEVER blocks, so
 * there is no stdout decision JSON here — the advisory lines go to stderr and
 * the process always exits 0. Verdicts: product-gate-core.mjs, shared with
 * the Claude Code gate — no message is assembled here.
 *
 * Protocol: hook JSON on stdin; advisory = stderr; always exit 0.
 */
import { readHookPayload, resolveProjectDir } from "./hook-kit.mjs";
import { gateVerdict } from "./product-gate-core.mjs";
import { isStopPayload } from "./kb-gate-core.mjs";

const payload = readHookPayload();

try {
  if (!isStopPayload(payload)) process.exit(0); // Codex omits hook_event_name on Stop
  const projectDir = resolveProjectDir(payload);
  const { lines } = gateVerdict(projectDir, String(payload?.cwd || process.cwd()));
  if (lines.length) console.error(lines.join("\n"));
  process.exit(0);
} catch {
  process.exit(0);
}
