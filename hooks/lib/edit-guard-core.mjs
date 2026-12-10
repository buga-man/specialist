/**
 * edit-guard-core.mjs — the pieces of the merged post-edit pipeline (edit-guard) that
 * its three host adapters share (hooks/lib/edit-guard.mjs for Claude Code,
 * hooks/lib/edit-guard-codex.mjs for Codex, extensions/edit-guard.ts for pi):
 *
 *   - the failure-message builders — one shared text, built here, so the wording the
 *     agent sees cannot drift between hosts (they used to be three hand-copies);
 *   - the deadline tracker for the per-file format/lint loop against the fixed host
 *     budget. The per-tool timeouts stay where they are (format-core, lint-core and
 *     vuln-core own their spawns); the tracker only decides whether the NEXT step may
 *     still start inside the host's kill time, so a long batch degrades to a loud
 *     partial pass ("skipped N file(s): hook time budget exhausted") instead of the
 *     host killing the hook mid-file with no word to the agent.
 *
 * Fail-safe direction: the tracker answers "may start" conservatively — the first file
 * always may (a fresh run fits its worst case, and zero coverage helps nobody), and a
 * "no" costs a loud skip line, never a block.
 */

/** The host kill time: the edit-guard PostToolUse registration timeout in both
 *  manifests (240 s). Past it the host kills the hook mid-file — the silent death
 *  the tracker exists to prevent. */
export const HOST_BUDGET_MS = 240000;

/** Worst case of one file's format+lint pass, from the per-tool ceilings the cores
 *  set: a format run of 20 s (two interpreter attempts for .py → 40 s) plus a lint
 *  probe of 15 s and a lint run of 60 s. */
export const PER_FILE_WORST_MS = 115000;

/** Worst case of the final semgrep batch: the engine probe (15 s) + one scan (60 s)
 *  plus spawn overhead. */
export const SEMGREP_WORST_MS = 105000;

/**
 * The deadline tracker for the per-file pipeline. `vulnAlways` reserves the semgrep
 * batch's window while the files are processed, so the files cannot eat the scan's
 * budget; `now` is injectable for the tests.
 *
 * @param {{ vulnAlways?: boolean, now?: () => number }} [opts]
 */
export function createBudgetTracker({ vulnAlways = false, now = () => Date.now() } = {}) {
  const start = now();
  let processed = 0;
  const fileReserve = PER_FILE_WORST_MS + (vulnAlways ? SEMGREP_WORST_MS : 0);
  return {
    /** Whether the NEXT per-file pass (format + lint) may still start. The first file
     *  always may: a fresh run fits its worst case, and skipping everything would
     *  leave the edit with no guard at all. */
    canProcessNext() {
      if (processed === 0) return true;
      return now() - start + fileReserve <= HOST_BUDGET_MS;
    },
    /** Whether the final semgrep batch may still start inside the budget. */
    canScan() {
      return now() - start + SEMGREP_WORST_MS <= HOST_BUDGET_MS;
    },
    markProcessed() {
      processed++;
    },
    /** How many of `total` files did not get the pass — the loud summary's number. */
    skippedFiles(total) {
      return Math.max(0, total - processed);
    },
  };
}

/** The ONE loud summary line for what the budget cut short. Either argument may be
 *  zero — call it only when at least one is not. */
export function budgetSkipMessage(skippedFiles, scanSkipped) {
  const parts = [];
  if (skippedFiles > 0) parts.push(`${skippedFiles} file(s)`);
  if (scanSkipped) parts.push("the semgrep scan");
  return (
    `edit-guard: skipped ${parts.join(" and ")}: hook time budget exhausted — ` +
    `the ${Math.round(HOST_BUDGET_MS / 1000)} s host budget could not cover the rest, ` +
    "and a silent mid-file kill helps nobody. Re-run the edit (or the tools) on the remaining files."
  );
}

/** The format-guard failure message — the shared text of all three host adapters. */
export function formatFailureMessage(tool, displayPath, output) {
  return `format-guard (${tool}) could not format ${displayPath} — fix the errors:\n${output}`;
}

/** The lint-guard failure message — the shared text of all three host adapters. */
export function lintFailureMessage(tool, displayPath, output) {
  return `lint-guard (${tool}) reports violations in ${displayPath} — fix the errors:\n${output}`;
}
