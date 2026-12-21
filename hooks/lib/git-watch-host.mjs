/**
 * git-watch-host.mjs — the host-side helpers shared by the git-watch adapters (Claude
 * Code, Codex, OpenCode). Everything that touches the file system and git to answer one
 * question: "did the derived support artifacts go stale?" The pure decision logic lives
 * in git-watch-core.mjs, the index reconcile in kb-gate-core.mjs; the per-host wrappers
 * only translate the verdict into their host's output protocol.
 */
import { resolve } from "node:path";
import { signalMessage } from "./git-watch-core.mjs";
import { gateScope, indexStaleness } from "./kb-gate-core.mjs";
import { KB_CLI, PLUGIN_ROOT } from "./hook-kit.mjs";
import { gitRoot } from "../../skills/kb-index/scripts/lib/kb-fs.mjs";
import {
  countCodeCommits,
  freshness,
  parseFrontmatter,
  parseGitLog,
  todayISO,
} from "../../skills/codestyle/scripts/lib/codestyle-core.mjs";
import { gitCommitsSince, readCodestyleDoc } from "../../skills/codestyle/scripts/lib/codestyle-fs.mjs";

export { KB_CLI, PLUGIN_ROOT };

/** The project directories the git operations touched: the `git -C <dir>` targets when
 *  given, else the project directory of the hook call. The project directory of a hook
 *  call: the session's own git root wins (a worktree or a nested repo must read its own
 *  markers), the host-pinned CLAUDE_PROJECT_DIR is the fallback for non-git sessions,
 *  then the cwd. */
export function touchedProjectDirs(commands, cwd) {
  return [
    ...new Set(
      commands.map((c) => (c.dir ? resolve(cwd, c.dir) : gitRoot(cwd) || process.env.CLAUDE_PROJECT_DIR || cwd)),
    ),
  ];
}

/** The index staleness (diverging paths by kind), or null when there is no index or
 *  it matches the disk. */
function indexState(projectDir) {
  return indexStaleness(projectDir);
}

/** The freshness verdict when CODESTYLE.md is stale, else null (no honest data — no signal). */
export function codestyleState(projectDir) {
  const text = readCodestyleDoc(projectDir);
  if (text === null) return null;
  const doc = parseFrontmatter(text);
  if (!doc) return null;
  const log = gitCommitsSince(projectDir, doc.base);
  if (log === null) return null;
  const verdict = freshness({
    base: doc.base,
    generated: doc.generated,
    codeCommits: countCodeCommits(parseGitLog(log)),
    today: todayISO(new Date()),
  });
  return verdict.stale ? verdict : null;
}

/** The one-line git-watch signal for the given project directory, or null. The
 *  index half speaks only where the Stop gate enforces (gateScope): on a feature
 *  branch a stale index is the expected state, and the agent learns about it from
 *  the search stamp and `kb.mjs delta`. The CODESTYLE half is unchanged. */
export function watchSignal(projectDir) {
  const scope = gateScope(projectDir);
  return signalMessage({
    index: scope.enforce ? indexState(projectDir) : null,
    codestyle: codestyleState(projectDir),
    kbCli: KB_CLI,
    projectDir,
  });
}
