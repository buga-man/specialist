#!/usr/bin/env node
/**
 * Claude Code Stop hook: keeps the documentation index in sync with the disk,
 * and the digests of the required namespaces below their contract.
 *
 * The index lives in .kbindex/ of the project and is built by
 * skills/kb-index/scripts/kb.mjs. When a document changed, was added or removed
 * after the last build, a required digest drifted below the contract, or (with
 * `linkPass: "enforce"`) the link pass is incomplete on a base branch, the hook
 * blocks the end of the turn with one block carrying every half and the way
 * forward (kb-gate-core.mjs — the same verdict the Codex gate uses).
 *
 * Protocol: hook JSON on stdin; block = exit code 2 with the reason on stderr
 * (Claude Code feeds it back to the agent), allow = exit 0 silently.
 * Fail-safe: any internal error → exit 0 (the hook never blocks legitimate work).
 * A project without an index is left alone — nothing is created there.
 */
import { selectPaths } from "../../skills/kb-index/scripts/lib/kb-core.mjs";
import { listMarkdownFiles, readConfig, readIndex } from "../../skills/kb-index/scripts/lib/kb-fs.mjs";
import { readHookPayload, KB_CLI, resolveProjectDir } from "./hook-kit.mjs";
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
  if (!isStopPayload(payload, { eventRequired: true })) process.exit(0); // Claude Code names every event
  if (payload?.stop_hook_active === true) {
    console.error("kb-index: already continuing after a block — the index check is skipped.");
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

  console.error(gateMessage({ staleness, digests, linkPass }, KB_CLI, projectDir));
  process.exit(2);
} catch {
  /* fail-safe: never block on hook errors */
}
process.exit(0);
