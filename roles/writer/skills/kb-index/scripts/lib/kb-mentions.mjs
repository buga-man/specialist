/**
 * kb-mentions.mjs — the implicit edges of a document: the `.md` paths it names
 * in backticks, outside fenced code.
 *
 * A mention is a weaker statement than a markdown link — an example path, a file
 * a task touches, a document quoted in passing — so it is its own edge kind in
 * the graph and in every report; nothing here merges it with `links`, and a
 * mention never turns a document into a linked one.
 *
 * Pure: no file system, no git, no process access — one exported function over
 * the body, the document path and the known-path set. The percent-decoder and
 * the fence detector are kb-core's, so a mention resolves exactly as a markdown
 * link does; kb-core imports this module back, a deliberate cycle that is safe
 * because both sides use the other only at call time (no top-level call), and
 * the alternative is either a second copy of the decoder or a `buildRecord` that
 * stops being self-contained for its other caller (product-index).
 *
 * Fail-safe: an unknown path yields nothing. A broken mention is not a finding —
 * only markdown links are.
 */
import { posix } from "node:path";
import { decodePath, fencedLines } from "./kb-core.mjs";

/** An inline code span: a run of backticks, no backtick and no newline inside. */
const INLINE_CODE = /(`+)([^`\n]+?)\1/g;

/** The path a code span names, or "" when the span is not a path to a markdown file. */
function mentionTarget(span) {
  let target = String(span ?? "").trim();
  if (target.startsWith("<") && target.endsWith(">")) target = target.slice(1, -1).trim();
  target = target.split("#")[0].trim();
  if (!target || /\s/.test(target)) return "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(target)) return "";
  if (!/\.md$/.test(target)) return "";
  return target;
}

/**
 * The corpus path a written path names, or null. Directory-relative first, then
 * root-relative; raw before percent-decoded — the order `linkTargets` resolves
 * in, so a file whose name literally holds `%20` still resolves as written and
 * an escaped path names the document a renderer would open.
 */
function resolveMention(target, dir, known) {
  const candidates = [];
  if (dir && !target.startsWith("/")) candidates.push(posix.join(dir, target));
  candidates.push(posix.join(".", target.replace(/^\/+/, "")));
  for (const candidate of candidates) {
    if (known.has(candidate)) return candidate;
    const decoded = decodePath(candidate);
    if (known.has(decoded)) return decoded;
  }
  return null;
}

/**
 * The `.md` paths a body names in backticks, resolved against the corpus.
 *
 * @param {string} body — the body of the document (frontmatter already removed).
 * @param {string} fromPath — the document's path, relative to the project root.
 * @param {Set<string>} knownPaths — every path of the corpus.
 * @returns {string[]} the mentioned corpus paths, sorted and unique; a
 *   self-reference is dropped, an unknown path yields nothing.
 */
export function extractMentions(body, fromPath, knownPaths) {
  const known = knownPaths instanceof Set ? knownPaths : new Set(knownPaths ?? []);
  const from = String(fromPath ?? "");
  const cut = from.lastIndexOf("/");
  const dir = cut === -1 ? "" : from.slice(0, cut);
  const lines = String(body ?? "").split("\n");
  const inside = fencedLines(lines);
  const found = new Set();

  for (let i = 0; i < lines.length; i++) {
    if (inside[i]) continue;
    INLINE_CODE.lastIndex = 0;
    let match = INLINE_CODE.exec(lines[i]);
    while (match !== null) {
      const target = mentionTarget(match[2]);
      if (target) {
        const resolved = resolveMention(target, dir, known);
        if (resolved && resolved !== from) found.add(resolved);
      }
      match = INLINE_CODE.exec(lines[i]);
    }
  }

  return [...found].sort();
}
