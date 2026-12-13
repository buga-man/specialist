#!/usr/bin/env node
/**
 * PreToolUse hook (Claude Code and Codex): blocks file-editing calls that fall outside
 * the scope of the open plan (docs/plans/) — the scope-enforcement gate.
 *
 * Payload shapes handled:
 *   - Claude Code Edit/Write/MultiEdit/NotebookEdit: tool_input.file_path / notebook_path.
 *   - Codex apply_patch: tool_input carries the whole patch text; every file the patch
 *     touches is checked, and the call is blocked if any target is outside the scope.
 *
 * Protocol: hook JSON on stdin; block = exit code 2 with the reason on stderr (the host
 * feeds it back to the agent), allow = exit 0 silently.
 * Any internal error → exit 0 (fail-safe: the hook never blocks legitimate work).
 */
import { isAbsolute, resolve } from "node:path";
import { applyPatchPaths, decide, readMode } from "./spec-core.mjs";
import { readHookPayload, resolveProjectDir } from "./hook-kit.mjs";

const payload = readHookPayload();

try {
  const tool = String(payload?.tool_name || "");
  if (/^(Edit|Write|MultiEdit|NotebookEdit|apply_patch)$/i.test(tool)) {
    const input = payload?.tool_input || {};
    const projectDir = resolveProjectDir(payload);
    const mode = readMode(projectDir);
    const filePath = String(input.file_path || input.notebook_path || "");
    if (filePath) {
      const result = decide({ projectDir, filePath, mode });
      if (result.action === "block") {
        console.error(result.reason);
        process.exit(2);
      }
    } else {
      // No single target file — an apply_patch-style payload. Unknown shapes read as
      // null and stay silent; a recognizable patch is checked file by file.
      // A Codex patch path is relative to the session cwd, not to the git root the
      // gate resolves as the project dir — the same rule config-guard-codex and
      // edit-guard-codex follow. Without this the gate judged `<root>/<path>` while
      // the patch touched `<cwd>/<path>`: a false block and a false allow in one.
      const cwd = String(payload?.cwd || process.cwd());
      const patchPaths = applyPatchPaths(input);
      for (const path of patchPaths ?? []) {
        const target = isAbsolute(path) ? path : resolve(cwd, path);
        const result = decide({ projectDir, filePath: target, mode });
        if (result.action === "block") {
          console.error(result.reason);
          process.exit(2);
        }
      }
    }
  }
} catch {
  /* fail-safe: never block on hook errors */
}
process.exit(0);
