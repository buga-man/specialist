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
import { deriveCoverage } from "../../skills/kb-index/scripts/lib/kb-pass.mjs";
import { indexDivergence } from "../../skills/kb-index/scripts/lib/kb-staleness.mjs";
import {
  currentBranch,
  digestVerdict,
  listMarkdownFiles,
  readConfig,
  readIndex,
  readLinkPass,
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
 * The third half of the Stop verdict: the link pass is incomplete — a canonical
 * document is unprocessed or its ledger entry holds an older hash. Opt-in: the
 * half exists only when `.kbindex.json` sets `linkPass: "enforce"` (the default
 * is `"report"`), and it is silence in every case it cannot trust — no index,
 * no ledger, a broken ledger, a diverging index (the first half already asks for
 * a build), a project without the key. A `pending` proposal never fails: the
 * pass is complete at the current hash (D10).
 *
 * @param {string} projectDir
 * @param {string[]} [paths] — the corpus paths, when the caller already listed them.
 * @param {{ changed: string[], added: string[], missing: string[] } | null} [staleness] —
 *   the stale-index verdict the adapter already computed; when given it is trusted
 *   instead of recomputing `indexDivergence` (the corpus pass runs once per Stop).
 *   A non-null verdict (a diverging index) returns null at once — the stale-index half
 *   names the rebuild; null (a fresh index) skips the recomputation. Omitted: compute.
 * @returns {{ incomplete: number, unprocessed: string[], stale: string[] } | null}
 */
export function linkPassStaleness(projectDir, paths, staleness) {
  if (staleness) return null; // already computed by the adapter — the stale-index half names the rebuild
  const config = readConfig(projectDir);
  if (config.linkPass !== "enforce") return null;
  const index = readIndex(projectDir);
  if (!index) return null;
  const ledger = readLinkPass(projectDir);
  if (!ledger || ledger.corrupt) return null;
  const corpus = paths || selectPaths(listMarkdownFiles(projectDir), config);
  // A diverging index yields no verdict — the stale-index half names the rebuild.
  if (staleness === undefined && indexDivergence(projectDir, corpus)) return null;
  const coverage = deriveCoverage({ records: index, entries: ledger.entries, config });
  if (coverage.verdict === "pass") return null;
  return {
    incomplete: coverage.counts.unprocessed + coverage.counts.stale,
    unprocessed: coverage.states.unprocessed,
    stale: coverage.states.stale,
  };
}

/**
 * The one Stop block: the stale-index sentence (unchanged), then the digest
 * verdict and the whole way forward — refresh each digest (the digest command
 * prints what is wrong and the stamp), then rebuild once, because the
 * refreshed frontmatter changes the documents. The plugin blocks once per
 * turn, so both halves ride in the same message.
 *
 * @param {{ staleness: object | null, digests: Array<{ path: string, state: string, issues: string[] }> | null,
 *   linkPass?: { incomplete: number, unprocessed: string[], stale: string[] } | null }} verdicts
 * @param {string} cliPath — the path of kb.mjs, for the commands.
 * @param {string} projectDir
 * @returns {string} the block text; empty when every verdict is null.
 */
export function gateMessage({ staleness, digests, linkPass = null }, cliPath, projectDir) {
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
  if (linkPass) {
    lines.push(
      `kb-index: link pass incomplete: ${linkPass.incomplete} canonical document(s) unprocessed or stale ` +
        `(${linkPass.unprocessed.length} unprocessed, ${linkPass.stale.length} stale). ` +
        `Run the pass: node "${cliPath}" pass --project "${projectDir}"`,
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
