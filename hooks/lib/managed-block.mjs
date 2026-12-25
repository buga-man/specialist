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
 *
 * The functions below are pure and side-effect free. The CLI entry at the bottom of
 * the file is the only I/O: it lets the bootstrap skill (or the owner, with consent)
 * apply or report the block with one command.
 */
import { existsSync, lstatSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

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
  "- Code symbols and calls: the `change-impact` skill's codemap; conventions: `CODESTYLE.md`.",
  "- Never guess a relation from lexical similarity — a rejected candidate is not a connection.",
];

/** The one-line pointer a `CLAUDE.md` carries instead of a second copy of the block:
 *  the framework's rules live in `AGENTS.md`, this file only points at them. */
export const CLAUDE_POINTER_LINES = [
  "- See `AGENTS.md` — the specialist documentation-graph block lives there; this is a one-line pointer, never a copy.",
];

/** The block as text, markers included. */
export function renderManagedBlock(lines = DEFAULT_BLOCK_LINES) {
  return [BLOCK_START, ...lines, BLOCK_END].join("\n");
}

/** The block a file named by `file` gets: `CLAUDE.md` holds the one-line pointer,
 *  every other context file (the repository's `AGENTS.md`) holds the full block. The
 *  CLI uses this for both `report` and `apply`, so a pointer reads `fresh`, not `stale`. */
export function blockFor(file) {
  const name = String(file ?? "").replace(/\\/g, "/").split("/").pop().toLowerCase();
  return renderManagedBlock(name === "claude.md" ? CLAUDE_POINTER_LINES : DEFAULT_BLOCK_LINES);
}

/** The offsets of the managed region, or null when no marker appears; repeated
 *  or out-of-order markers are reported as malformed. */
function regionOf(text) {
  const count = (needle) => {
    let found = 0;
    let at = 0;
    for (;;) {
      const index = text.indexOf(needle, at);
      if (index === -1) return found;
      found++;
      at = index + needle.length;
    }
  };
  const starts = count(BLOCK_START);
  const ends = count(BLOCK_END);
  if (starts === 0 && ends === 0) return null;
  if (starts !== 1 || ends !== 1) return { malformed: true };
  const start = text.indexOf(BLOCK_START);
  const end = text.indexOf(BLOCK_END);
  if (end < start) return { malformed: true };
  return { start, end: end + BLOCK_END.length };
}

/** Normalizes CRLF (and a lone CR) to LF for comparisons. */
function normalizeEol(text) {
  return String(text ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

/** Whether the file already states the relations rule in its own words — either signal
 *  the bootstrap promise names (`## Related`, `kb.mjs related`) or the rule's own
 *  vocabulary (document relations, typed edges, a related block, a one-line reason).
 *  Wider than the exact block on purpose: a rule the owner wrote is never duplicated over. */
export function hasRelationsGuidance(text) {
  const source = String(text ?? "");
  if (/##\s*Related\b/i.test(source)) return true;
  if (/kb\.mjs\s+related\b/i.test(source)) return true;
  return /\b(?:document(?:ation)?\s+relations?|relations?\s+rule|typed\s+(?:edges?|links?|relations?)|related\s+(?:block|section)|one-line\s+reasons?)\b/i.test(
    source,
  );
}

/** Whether the file's managed markers are repeated, out of order or unpaired. */
export function hasMalformedMarkers(text) {
  const region = regionOf(String(text ?? ""));
  return Boolean(region && region.malformed);
}

/** The line ending the file already uses; LF for a file without one. */
function eolOf(text) {
  return String(text ?? "").includes("\r\n") ? "\r\n" : "\n";
}

/** The block rendered in the file's own line endings. */
function withEol(block, eol) {
  const normalized = normalizeEol(block);
  return eol === "\n" ? normalized : normalized.replace(/\n/g, eol);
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
  if (region.malformed) return "stale";
  return normalizeEol(source.slice(region.start, region.end)) === normalizeEol(block) ? "fresh" : "stale";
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
  const eol = eolOf(source);
  const region = regionOf(source);
  if (!region) {
    // A hand-written fragment already covering the rule: report, never duplicate.
    if (hasRelationsGuidance(source)) {
      return { text: source, action: "overlap", detail: "the file already states the relations rule in its own words — nothing is added" };
    }
    const separator = source === "" || source.endsWith("\n") ? "" : eol;
    const gap = source === "" ? "" : eol;
    return {
      text: source + separator + gap + withEol(block, eol) + eol,
      action: "appended",
      detail: "the block is appended; every existing byte is untouched",
    };
  }
  if (region.malformed) {
    return {
      text: source,
      action: "refused",
      detail: "the markers are repeated or out of order — nothing is written",
    };
  }
  if (normalizeEol(source.slice(region.start, region.end)) === normalizeEol(block)) {
    return { text: source, action: "unchanged", detail: "the region already holds this block" };
  }
  return {
    text: source.slice(0, region.start) + withEol(block, eol) + source.slice(region.end),
    action: "replaced",
    detail: "only the managed region was replaced",
  };
}

// ---------------------------------------------------------------------------
// CLI entry — one command to apply or report the block after the owner's consent.
// The pure functions above never touch the disk; only main() does.
//
//   node managed-block.mjs report <path>   → prints absent | fresh | stale (or "no file")
//   node managed-block.mjs apply <path>    → appends the block to a file without a region,
//                                            replaces only an existing managed region;
//                                            overlap and refused write nothing
//
// A path named `CLAUDE.md` gets the one-line pointer block, never a second copy of the
// full block; a symlink is refused outright — nothing is read or written through it.
// ---------------------------------------------------------------------------

const USAGE = "Usage: node managed-block.mjs <report|apply> <path-to-AGENTS.md-or-CLAUDE.md>";

/** A path that is itself a symlink — never followed by this CLI. */
function isSymlink(path) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

function main(argv) {
  const [command, file] = argv;
  if ((command !== "report" && command !== "apply") || !file || argv.length !== 2) {
    console.error(USAGE);
    return 2;
  }
  const path = resolve(file);
  if (isSymlink(path)) {
    console.error(`${file}: refused — the path is a symlink; a symlink is never overwritten`);
    return 1;
  }
  const block = blockFor(path);
  if (command === "report") {
    if (!existsSync(path)) {
      console.log(`${file}: no file`);
      return 0;
    }
    console.log(`${file}: ${blockState(readFileSync(path, "utf8"), block)}`);
    return 0;
  }
  const existed = existsSync(path);
  const result = applyManagedBlock(existed ? readFileSync(path, "utf8") : "", block);
  if (result.action === "refused") {
    console.error(`${file}: refused — ${result.detail}`);
    return 1;
  }
  if (result.action === "overlap" || result.action === "unchanged") {
    console.log(`${file}: ${result.action} — ${result.detail}`);
    return 0;
  }
  writeFileSync(path, result.text);
  console.log(`${file}: ${existed ? result.action : "created"} — ${result.detail}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
