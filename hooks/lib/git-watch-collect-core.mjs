/**
 * git-watch-collect-core.mjs — the collection of the git-watch signals of every
 * touched project.
 *
 * A tree-changing git operation can touch more than one project (a "git -C <dir>"
 * beside the session's own root), and every touched project can be stale on its
 * own. Each signal belongs to the agent: the pi adapter used to return the first
 * signal it found and dropped the rest, so the second project's stale index went
 * unreported — the OpenCode adapter already collected them all.
 *
 * The collection is a pure function over the touched project directories and the
 * signal of each (injected the way the other cores take their runner): no file
 * system inside, no host API inside.
 *
 * Consumers: extensions/git-watch.ts, plugins/opencode/index.ts.
 * Fail-safe: a project without a signal contributes nothing, and a project whose
 * signal throws is skipped — one broken project must not hide the others.
 */

/**
 * The signals of every touched project, in the order of the projects.
 *
 * @param {string[]} projectDirs — the touched project directories.
 * @param {(projectDir: string) => (string | null)} signalFor — the signal of one
 *   project (null when nothing is stale there).
 * @returns {Array<{ projectDir: string, signal: string }>}
 */
export function collectWatchSignals(projectDirs, signalFor) {
  const found = [];
  for (const projectDir of projectDirs ?? []) {
    let signal = null;
    try {
      signal = signalFor(projectDir);
    } catch {
      signal = null; // a broken project is skipped, the others still report
    }
    if (signal) found.push({ projectDir, signal });
  }
  return found;
}
