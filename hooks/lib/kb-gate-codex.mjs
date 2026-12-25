#!/usr/bin/env node
/**
 * Codex Stop hook: the kb-gate twin for Codex. Keeps the documentation index in sync
 * with the disk and the digests of the required namespaces below their contract: when
 * the index diverges or a required digest drifted, the end of the turn is blocked with
 * one block carrying both halves and the way forward. Codex Stop reads the block
 * decision from stdout JSON ({"decision": "block", "reason": "…"}) — Claude Code uses
 * exit 2 with stderr, hence this dedicated adapter. The verdicts and the block text
 * are kb-gate-core.mjs, shared with the Claude Code gate — no message is assembled here.
 *
 * Protocol: hook JSON on stdin; block = the JSON above on stdout; allow = exit 0
 * silently. Fail-safe: any internal error → exit 0. A project without an index is left
 * alone — nothing is created there.
 */
import { selectPaths } from "../../skills/kb-index/scripts/lib/kb-core.mjs";
import { listMarkdownFiles, readConfig, readIndex } from "../../skills/kb-index/scripts/lib/kb-fs.mjs";
import { codexContext, KB_CLI, readHookPayload, resolveProjectDir } from "./hook-kit.mjs";
import {
  digestStaleness,
  gateMessage,
  gateScope,
  indexStaleness,
  isStopPayload,
  linkPassStaleness,
} from "./kb-gate-core.mjs";

const payload = readHookPayload();

try {
  if (!isStopPayload(payload)) process.exit(0); // Codex omits hook_event_name on Stop — an absent name is ours
  if (payload?.stop_hook_active === true) {
    console.log(
      codexContext("Stop", "kb-index: already continuing after a block — the index check is skipped."),
    );
    process.exit(0);
  }

  const projectDir = resolveProjectDir(payload);
  if (!gateScope(projectDir).enforce) process.exit(0); // not a base branch — the index is the base's map
  if (!readIndex(projectDir)) process.exit(0); // nothing to trust — nothing is created

  const paths = selectPaths(listMarkdownFiles(projectDir), readConfig(projectDir));
  const staleness = indexStaleness(projectDir, paths);
  const digests = digestStaleness(projectDir, paths);
  const linkPass = linkPassStaleness(projectDir, paths, staleness);
  if (!staleness && !digests && !linkPass) process.exit(0);

  console.log(
    JSON.stringify({
      decision: "block",
      reason: gateMessage({ staleness, digests, linkPass }, KB_CLI, projectDir),
    }),
  );
} catch {
  /* fail-safe: never block on hook errors */
}
process.exit(0);
