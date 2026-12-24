/**
 * kb-suggest.mjs — lexical neighbours of a document, from the section term
 * statistics (`sections.json`). No embeddings, no network, no model, no write:
 * TF-IDF over the document-level term maps, cosine similarity, top-k with the
 * shared terms that produced each match — a suggestion without a reason is not
 * reviewable.
 *
 * Scale: an inverted index over the terms plus a df cut-off keeps the pass
 * linear in postings; a term found in one document only can never be shared,
 * and a term found in most documents says nothing (`dfMaxRatio`).
 *
 * Pure: no file system, no git, no process access — the caller reads the index
 * and the sections and hands the term maps in. Only canonical documents are
 * ever in the maps; a mirror is the caller's to drop (it has no terms of its
 * own — its source does).
 *
 * Fail-safe: an empty or missing statistics artifact answers with nothing.
 */
import { posix } from "node:path";

/** The defaults. The similarity floor is a constant on purpose — tuning it is a
 *  follow-up once a second corpus has been measured (Decision 6). */
export const SUGGEST_DEFAULTS = {
  limit: 5,
  minScore: 0.08,
  dfMin: 2,
  dfMaxRatio: 0.5,
  reasonTerms: 3,
};

/**
 * The document-level term maps of the section statistics.
 *
 * @param {{ docs?: Array<{ path: string, sections?: Array<{ terms?: Record<string, number> }> }> } | null} stats
 * @returns {Map<string, Map<string, number>>} path → (term → count), in the
 *   order the statistics carry; a document without indexable terms maps to an
 *   empty map.
 */
export function documentTermMaps(stats) {
  const maps = new Map();
  if (!stats || !Array.isArray(stats.docs)) return maps;
  for (const doc of stats.docs) {
    if (!doc || typeof doc.path !== "string") continue;
    const terms = new Map();
    for (const section of doc.sections || []) {
      for (const [term, count] of Object.entries(section?.terms || {})) {
        if (Number.isFinite(count) && count > 0) terms.set(term, (terms.get(term) || 0) + count);
      }
    }
    maps.set(doc.path, terms);
  }
  return maps;
}

/** The document frequency of every term across the maps. */
function documentFrequency(maps) {
  const df = new Map();
  for (const terms of maps.values()) {
    for (const term of terms.keys()) df.set(term, (df.get(term) || 0) + 1);
  }
  return df;
}

/** Whether a term carries signal at all: shared by at least `dfMin` documents,
 *  and not so common that it says nothing (`dfMaxRatio` of the corpus, floored at
 *  `dfMin` so a small corpus keeps its pairs). */
function informative(df, total, options) {
  return df >= options.dfMin && df <= Math.max(options.dfMin, total * options.dfMaxRatio);
}

/** The TF-IDF weights of one document, over the terms that carry signal. */
function weightsOf(terms, df, total, options) {
  const weights = new Map();
  for (const [term, count] of terms) {
    const frequency = df.get(term) || 0;
    if (!informative(frequency, total, options)) continue;
    weights.set(term, (1 + Math.log(count)) * Math.log(1 + total / frequency));
  }
  return weights;
}

/** The cosine similarity of two sparse weight maps and the terms that produced it. */
function cosine(a, b) {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let dot = 0;
  const shared = [];
  for (const [term, weight] of small) {
    const other = large.get(term);
    if (other === undefined) continue;
    dot += weight * other;
    shared.push({ term, contribution: weight * other });
  }
  if (dot === 0) return { score: 0, shared: [] };
  const norm = Math.sqrt(sumSquares(a)) * Math.sqrt(sumSquares(b));
  const score = norm > 0 ? dot / norm : 0;
  shared.sort((x, y) => y.contribution - x.contribution || (x.term < y.term ? -1 : x.term > y.term ? 1 : 0));
  return { score, shared: shared.map((entry) => entry.term) };
}

const sumSquares = (weights) => {
  let total = 0;
  for (const weight of weights.values()) total += weight * weight;
  return total;
};

/**
 * The suggester over one corpus: document frequency and TF-IDF weights are
 * computed once, so suggesting for every document is linear in the postings
 * rather than recomputing the corpus statistics per target.
 *
 * @param {Map<string, Map<string, number>>} termMaps — the canonical term maps.
 * @param {{ limit?: number, minScore?: number, dfMin?: number, dfMaxRatio?: number, reasonTerms?: number }} [overrides]
 */
export function createSuggester(termMaps, overrides = {}) {
  const options = { ...SUGGEST_DEFAULTS, ...overrides };
  const total = termMaps.size;
  const df = documentFrequency(termMaps);
  const weights = new Map();
  for (const [path, terms] of termMaps) {
    if (terms.size === 0) continue;
    const map = weightsOf(terms, df, total, options);
    if (map.size === 0) continue;
    // The stem index: a word of four characters or more also matches by its stem, the
    // fallback the face search already has. On an inflected corpus that is the recall
    // the exact-term comparison loses. Bucketed by the first three characters, sorted,
    // so the answer stays deterministic.
    const buckets = new Map();
    for (const [term, weight] of [...map].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) {
      if (term.length < 4) continue;
      const key = term.slice(0, 3);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push({ term, weight });
    }
    weights.set(path, { map, buckets, norm: Math.sqrt(sumSquares(map)) });
  }

  const suggestForPath = (targetPath) => {
    const target = weights.get(targetPath);
    if (!target || total < 2) return [];
    const results = [];
    for (const [path, other] of weights) {
      if (path === targetPath) continue;
      let dot = 0;
      const shared = [];
      const targetIsSmall = target.map.size <= other.map.size;
      const [small, large] = targetIsSmall ? [target.map, other.map] : [other.map, target.map];
      const largeBuckets = targetIsSmall ? other.buckets : target.buckets;
      for (const [term, weight] of small) {
        let value = large.get(term);
        if (value === undefined && term.length >= 4) {
          const stem = term.slice(0, -1);
          for (const candidate of largeBuckets.get(stem.slice(0, 3)) || []) {
            if (candidate.term.startsWith(stem)) {
              value = candidate.weight;
              break;
            }
          }
        }
        if (value === undefined) continue;
        dot += weight * value;
        shared.push({ term, contribution: weight * value });
      }
      if (dot === 0) continue;
      const norm = target.norm * other.norm;
      const score = norm > 0 ? dot / norm : 0;
      if (score < options.minScore) continue;
      shared.sort(
        (x, y) => y.contribution - x.contribution || (x.term < y.term ? -1 : x.term > y.term ? 1 : 0),
      );
      results.push({
        path,
        score: Math.round(score * 10000) / 10000,
        shared: shared.slice(0, options.reasonTerms).map((entry) => entry.term),
      });
    }
    return results
      .sort((a, b) => b.score - a.score || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
      .slice(0, options.limit);
  };

  return {
    suggestFor: suggestForPath,
    suggestAll: () =>
      [...termMaps.keys()].sort().map((path) => ({ path, suggestions: suggestForPath(path) })),
  };
}

/**
 * The neighbours of one document.
 *
 * @param {Map<string, Map<string, number>>} termMaps — the canonical term maps.
 * @param {string} targetPath — the document to suggest for.
 * @param {{ limit?: number, minScore?: number, dfMin?: number, dfMaxRatio?: number, reasonTerms?: number }} [overrides]
 * @returns {Array<{ path: string, score: number, shared: string[] }>} the
 *   matches above the floor, score desc, ties by path; a document is never
 *   suggested to itself.
 */
export function suggestFor(termMaps, targetPath, overrides = {}) {
  if (!termMaps.has(targetPath)) return [];
  return createSuggester(termMaps, overrides).suggestFor(targetPath);
}

/**
 * The neighbours of every document, sorted by path.
 *
 * @param {Map<string, Map<string, number>>} termMaps — the canonical term maps.
 * @param {{ limit?: number, minScore?: number, dfMin?: number, dfMaxRatio?: number, reasonTerms?: number }} [overrides]
 * @returns {Array<{ path: string, suggestions: Array<{ path: string, score: number, shared: string[] }> }>}
 */
export function suggestAll(termMaps, overrides = {}) {
  return createSuggester(termMaps, overrides).suggestAll();
}

/**
 * The ready-to-paste patch of one document's suggestions (Task 9): a
 * `related:` frontmatter line and a `## Related` markdown variant, one line per
 * target with the shared terms as the reason. Text only — the caller prints it,
 * nothing here touches a file; a target the document already declares is
 * dropped, and an empty set answers `null`.
 *
 * The block must survive the paste: the relation token is what `resolveRefs`
 * reads (an id, else the slug — a path token resolves to nothing, the tokenizer
 * splits it on "/"), and every href is relative to the document's directory, the
 * way the corpus's own links resolve.
 *
 * @param {{ path: string, suggestions?: Array<{ path: string, score: number, shared: string[] }>,
 *   existing?: Set<string>, idOf?: (path: string) => string }} input
 * @returns {string | null} the block, or null when nothing remains to propose.
 */
export function renderSuggestPatch({ path, suggestions = [], existing = new Set(), idOf = () => "" } = {}) {
  const fresh = suggestions.filter((suggestion) => !existing.has(suggestion.path));
  if (!fresh.length) return null;
  const dir = path ? posix.dirname(path) : ".";
  const targets = fresh.map((suggestion) => {
    const id = typeof idOf(suggestion.path) === "string" ? idOf(suggestion.path) : "";
    return {
      ...suggestion,
      token: id || posix.basename(suggestion.path, posix.extname(suggestion.path)),
      label: id || suggestion.path,
      href: dir === "." ? suggestion.path : posix.relative(dir, suggestion.path) || suggestion.path,
    };
  });
  const lines = [
    `# Proposal for ${path} — suggestions to review, never an edit: kb.mjs never edits a document; paste the block yourself.`,
    "",
    `related: [${targets.map((target) => target.token).join(", ")}]`,
    "",
    "## Related",
    "",
  ];
  for (const target of targets) {
    lines.push(
      `- [${target.label}](${target.href}) — shared: ${target.shared.join(", ")} (score ${target.score.toFixed(2)})`,
    );
  }
  lines.push("");
  return lines.join("\n");
}
