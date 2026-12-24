/**
 * managed-block.mjs — the managed region a repository's own context file may carry.
 *
 * A repository's `AGENTS.md` (and the `CLAUDE.md` pointer beside it) belongs to its
 * owners: it may hold project rules the plugin knows nothing about. The bootstrap
 * skill may therefore only **add** its own block, and only with the user's explicit
 * consent — never delete, never rewrite, never reorder an existing byte outside the
 * region it owns.
 *
 * Pure: the text goes in, the new text and what happened come out. The skill asks
 * first; this module never decides on its own.
 */

export const BLOCK_START = "<!-- specialist:start -->";
export const BLOCK_END = "<!-- specialist:end -->";

/** The block the bootstrap skill offers, 8 to 12 lines, naming commands and skills —
 *  never a hard-coded plugin path. */
export const DEFAULT_BLOCK_LINES = [
  "## specialist — the documentation graph",
  "",
  "- The documentation index: `kb.mjs` (search, map, related, path) — build it before relying on it.",
  "- Document relations are typed edges with one-line reasons in each document's `## Related` block:",
  "  read `kb.mjs related <path>` and that block before answering how documents relate.",
  "- Code symbols and calls: the codemap skill; conventions: `CODESTYLE.md`.",
  "- Never guess a relation from lexical similarity — a rejected candidate is not a connection.",
];

/** The block as text, markers included. */
export function renderManagedBlock(lines = DEFAULT_BLOCK_LINES) {
  return [BLOCK_START, ...lines, BLOCK_END].join("\n");
}

/** The offsets of the managed region, or null when the file owns none. */
function regionOf(text) {
  const start = text.indexOf(BLOCK_START);
  if (start === -1) return null;
  const end = text.indexOf(BLOCK_END, start);
  if (end === -1) return null;
  return { start, end: end + BLOCK_END.length };
}

/**
 * The state of a file against the block the plugin offers: `absent` (no region),
 * `fresh` (the region holds exactly this block) or `stale` (it holds another).
 *
 * @param {string} text
 * @param {string} [block]
 * @returns {"absent" | "fresh" | "stale"}
 */
export function blockState(text, block = renderManagedBlock()) {
  const source = String(text ?? "");
  const region = regionOf(source);
  if (!region) return "absent";
  return source.slice(region.start, region.end) === block ? "fresh" : "stale";
}

/**
 * Applies the block to a file's text.
 *
 * - a file without a region and without a hand-written fragment covering the same
 *   rule gets the block **appended** — every existing byte stays;
 * - a file with a region gets **only that region replaced**;
 * - a file whose own prose already covers the rule is reported as an **overlap** and
 *   left alone — the block is never duplicated over a rule the owner wrote;
 * - a file whose markers are unbalanced is **refused** — nothing is guessed.
 *
 * @param {string} text
 * @param {string} [block]
 * @returns {{ text: string, action: "appended" | "replaced" | "unchanged" | "overlap" | "refused", detail: string }}
 */
export function applyManagedBlock(text, block = renderManagedBlock()) {
  const source = String(text ?? "");
  const region = regionOf(source);
  if (!region) {
    if (source.includes(BLOCK_START) || source.includes(BLOCK_END)) {
      return { text: source, action: "refused", detail: "the markers are named but do not own a closed region — nothing is written" };
    }
    // A hand-written fragment already covering the rule: report, never duplicate.
    if (/##\s*Related/.test(source) && /kb\.mjs\s+related/.test(source)) {
      return { text: source, action: "overlap", detail: "the file already states the relations rule in its own words — nothing is added" };
    }
    const separator = source === "" || source.endsWith("\n") ? "" : "\n";
    const gap = source === "" ? "" : "\n";
    return { text: source + separator + gap + block + "\n", action: "appended", detail: "the block is appended; every existing byte is untouched" };
  }
  if (source.slice(region.start, region.end) === block) {
    return { text: source, action: "unchanged", detail: "the region already holds this block" };
  }
  return {
    text: source.slice(0, region.start) + block + source.slice(region.end),
    action: "replaced",
    detail: "only the managed region was replaced",
  };
}
