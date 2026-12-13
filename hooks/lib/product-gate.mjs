#!/usr/bin/env node
/**
 * Claude Code / ZCode Stop hook: the product layer's never-blocking gate.
 * The current member's stamp updates silently (atomic write of members.json);
 * a manifest drift and a missing member index surface as one advisory line on
 * stderr. Verdicts: product-gate-core.mjs — no message is assembled here.
 *
 * Protocol: hook JSON on stdin; this gate NEVER blocks — always exit 0,
 * fail-safe by construction. Registered BEFORE the kb-gate Stop entry so its
 * work runs even when kb-gate blocks the turn.
 */
import { readHookPayload, resolveProjectDir } from "./hook-kit.mjs";
import { gateVerdict } from "./product-gate-core.mjs";
import { isStopPayload } from "./kb-gate-core.mjs";

const payload = readHookPayload();

try {
  if (!isStopPayload(payload, { eventRequired: true })) process.exit(0);
  const projectDir = resolveProjectDir(payload);
  const { lines } = gateVerdict(projectDir, String(payload?.cwd || process.cwd()));
  if (lines.length) console.error(lines.join("\n"));
  process.exit(0);
} catch {
  process.exit(0); // fail-safe by construction — never blocks, never throws out
}
