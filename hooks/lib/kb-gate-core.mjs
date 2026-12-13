/**
 * kb-gate-core.mjs — the kb-index staleness verdict shared by the Stop gates
 * (Claude Code, Codex) and the git-watch signal: does the index on disk diverge from
 * the markdown corpus, and where. The only hook family that had no core — the
 * reconcile block used to live as three near-identical copies in the adapters.
 *
 * Two-stage reconcile: a listed file whose mtime and size still match its index
 * record is trusted unchanged — only the suspects are re-read and hashed. On a
 * mostly-unchanged corpus this turns the per-Stop full re-read into a directory
 * stat pass (the design doc's §12 fallback, now the default path).
 *
 * Fail-safe: a missing or broken index reads as "no verdict" (null); the callers
 * decide what silence means for their host protocol.
 */
import { isExcluded, matchesPattern, selectPaths } from "../../skills/kb-index/scripts/lib/kb-core.mjs";
import {
  currentBranch,
  digestVerdict,
  listMarkdownFiles,
  readConfig,
  readIndex,
} from "../../skills/kb-index/scripts/lib/kb-fs.mjs";

// The divergence probe lives with the skill (hooks import from skills, never the
// reverse); it keeps its old name here so no adapter changes its import.
export { indexDivergence as indexStaleness } from "../../skills/kb-index/scripts/lib/kb-staleness.mjs";

/**
 * The Stop-payload check, shared by the two kb-gate twins — the one place that knows
 * how the hosts name the event. Claude Code sends `hook_event_name: "Stop"` on every
 * hook payload, so a payload without (or with another) name is a misroute → silence;
 * Codex omits the field entirely on its Stop hook, so an absent name must read as
 * Stop there. `eventRequired` picks the strict (Claude Code) reading; the lenient
 * default is Codex's.
 *
 * @param {object} payload
 * @param {{ eventRequired?: boolean }} [opts]
 * @returns {boolean} true when the payload is this gate's Stop event.
 */
export function isStopPayload(payload, { eventRequired = false } = {}) {
  const name = payload?.hook_event_name;
  if (eventRequired) return name === "Stop";
  return !name || name === "Stop";
}

/**
 * Whether the Stop gate enforces its verdict in this project right now.
 *
 * Enforce unless the project names its base branches and the checked-out branch
 * is not one of them. No configuration, no git, a detached HEAD: enforce — the
 * gate's standing fail-safe is that silence must never be the answer to a
 * question we could not ask.
 *
 * @param {string} projectDir
 * @returns {{ enforce: boolean, branch: string | null, baseBranches: string[] }}
 */
export function gateScope(projectDir) {
  const baseBranches = readConfig(projectDir).baseBranches || [];
  const branch = currentBranch(projectDir);
  const enforce =
    !baseBranches.length || branch === null || branch === "HEAD" || baseBranches.includes(branch);
  return { enforce, branch, baseBranches };
}

/**
 * The digest half of the Stop verdict: the required documents below the
 * contract — not fresh, carrying issues, or excluded by the configuration
 * that also requires them. Null when every required document passes, when
 * there is no `digestRequired`, or when there is no index to trust.
 *
 * @param {string} projectDir
 * @param {string[]} [paths] — the corpus paths, when the caller has already
 *   listed them (the Stop hook runs `git ls-files` once for both verdicts).
 * @returns {Array<{ path: string, state: string, issues: string[] }> | null}
 */
export function digestStaleness(projectDir, paths) {
  const config = readConfig(projectDir);
  const patterns = config.digestRequired || [];
  if (!patterns.length) return null;
  const index = readIndex(projectDir);
  if (!index) return null;

  const corpus = paths || selectPaths(listMarkdownFiles(projectDir), config);
  const byPath = new Map(index.map((record) => [record.path, record]));
  const below = [];
  for (const path of corpus) {
    if (!patterns.some((pattern) => matchesPattern(pattern, path))) continue;
    if (isExcluded(path, config)) {
      below.push({ path, state: "excluded", issues: [] });
      continue;
    }
    const verdict = digestVerdict(projectDir, path, byPath.get(path) || null);
    if (verdict.state !== "fresh" || verdict.issues.length > 0) {
      below.push({ path, state: verdict.state, issues: verdict.issues });
    }
  }
  return below.length ? below : null;
}

/**
 * The one Stop block: the stale-index sentence (unchanged), then the digest
 * verdict and the whole way forward — refresh each digest (the digest command
 * prints what is wrong and the stamp), then rebuild once, because the
 * refreshed frontmatter changes the documents. The plugin blocks once per
 * turn, so both halves ride in the same message.
 *
 * @param {{ staleness: object | null, digests: Array<{ path: string, state: string, issues: string[] }> | null }} verdicts
 * @param {string} cliPath — the path of kb.mjs, for the commands.
 * @param {string} projectDir
 * @returns {string} the block text; empty when both verdicts are null.
 */
export function gateMessage({ staleness, digests }, cliPath, projectDir) {
  const lines = [];
  if (staleness) {
    const parts = [
      staleness.changed.length ? `changed: ${stalenessDetail(staleness.changed)}` : null,
      staleness.added.length ? `added: ${stalenessDetail(staleness.added)}` : null,
      staleness.missing.length ? `removed: ${stalenessDetail(staleness.missing)}` : null,
    ].filter(Boolean);
    lines.push(
      `kb-index: documentation index is stale (${parts.join("; ")}). ` +
        `Rebuild it: node "${cliPath}" build --project "${projectDir}"`,
    );
  }
  if (digests) {
    lines.push(`kb-index: digests below the contract: ${digests.length}`);
    for (const entry of digests.slice(0, 20)) lines.push(`  ${entry.path} — ${entry.state}`);
    lines.push(
      `Refresh each digest — node "${cliPath}" digest "<document>" --project "${projectDir}" prints what is wrong and the stamp — ` +
        `then rebuild once: node "${cliPath}" build --project "${projectDir}"`,
    );
  }
  return lines.join("\n");
}

/** The human list of the worst offenders: "3 changed (docs/a.md, docs/b.md, +1 more)". */
export function stalenessDetail(paths, topN = 3) {
  if (!paths.length) return "0";
  const head = paths.slice(0, topN).join(", ");
  const rest = paths.length - Math.min(paths.length, topN);
  return `${paths.length} (${head}${rest > 0 ? `, +${rest} more` : ""})`;
}
