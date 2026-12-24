/**
 * weave-related.mjs — the `## Related` block: one marked region, idempotent
 * (D3, D6).
 *
 * The block is rendered from the accepted edges grouped by type: each line a
 * markdown link to the target — the target's id or path as the link text, its
 * path as the href — followed by the one-line reason. The lines sit inside
 * `<!-- kb-weave:related -->` / `<!-- /kb-weave:related -->`, so a re-run
 * replaces exactly that region and never duplicates it.
 *
 * The markers own a region only when each stands alone on its own line, outside
 * a fenced code block. A document that merely names them — a plan, a reference,
 * a code example — is left alone and reported: the tool never guesses whose text
 * it is, and never rewrites prose it did not write (D6, "never silent").
 *
 * Pure: no file system, no git, no process access. The CLI calls it from
 * `apply`, behind the same dry-run default.
 */
import { posix } from "node:path";
import { WEAVE_REGION_END, WEAVE_REGION_START, fencedLines } from "../../../kb-index/scripts/lib/kb-core.mjs";

/** The markers that own the region — kb-core's, so the writer and the reader agree. */
export const RELATED_START = WEAVE_REGION_START;
export const RELATED_END = WEAVE_REGION_END;

/** The heading a hand-written related section is recognised by. */
const RELATED_HEADING = /^#{1,6}\s+Related\s*$/;

/**
 * Renders the block from the accepted edges.
 *
 * @param {Array<{ target: string, type: string, reason: string }>} accepted
 * @param {(target: string) => { path: string, id?: string }} resolve
 *   maps a ledger target (path, id or slug) to its corpus path and id; a target
 *   that resolves to nothing falls back to itself. The link text is the target's
 *   id, else its slug — never a title, so the line stays a token the parser reads.
 * @param {string} [fromPath] — the document the block is written into: the href
 *   is relative to its directory, so the markdown link resolves the way the
 *   corpus's own links do.
 * @returns {string} the block, markers included, ending without a trailing newline.
 */
export function renderRelatedBlock(
  accepted = [],
  resolve = (target) => ({ path: target, label: target }),
  fromPath = "",
) {
  const entries = (Array.isArray(accepted) ? accepted : [])
    .map((edge) => {
      const target = String(edge.target ?? "");
      const type = String(edge.type ?? "");
      if (!target || !type) return null;
      const where = resolve(target) || { path: target, id: "" };
      const dir = fromPath ? posix.dirname(fromPath) : ".";
      const href = dir === "." ? where.path : posix.relative(dir, where.path) || where.path;
      const token = where.id || posix.basename(where.path, posix.extname(where.path));
      const anchor = String(edge.anchor ?? "").trim();
      const evidence = edge.evidence && edge.evidence.path && edge.evidence.line ? `${edge.evidence.path}:${edge.evidence.line}` : "";
      return { type, path: where.path, href: anchor ? `${href}#${anchor}` : href, label: token, reason: String(edge.reason ?? "").trim(), evidence };
    })
    .filter(Boolean)
    .sort((a, b) =>
      a.type < b.type ? -1 : a.type > b.type ? 1
      : a.path < b.path ? -1 : a.path > b.path ? 1
      : a.label < b.label ? -1 : a.label > b.label ? 1
      : a.href < b.href ? -1 : a.href > b.href ? 1 : 0,
    );

  const lines = [RELATED_START, "## Related", ""];
  for (const entry of entries) {
    lines.push(`- ${entry.type}: [${entry.label}](${entry.href}) — ${entry.reason}`);
    // The evidence reference rides under its edge; the parser reads only the edge lines.
    if (entry.evidence) lines.push(`  - evidence: ${entry.evidence}`);
  }
  lines.push(RELATED_END);
  return lines.join("\n");
}

/** The rendered edge lines of a block: `- <type>: [<label>](<href>) — <reason>`. An
 *  evidence line is not an edge, so it is not counted. */
function edgeLines(text) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^- [a-z_]+: \[[^\]]*\]\([^)]+\)/.test(line));
}

/** The fragment a heading renders as: lower case, spaces to dashes, punctuation dropped. */
export function anchorSlug(heading) {
  return String(heading ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-");
}

/** Every line of a text with its offsets, terminator excluded. */
function lineSpans(text) {
  const spans = [];
  let cursor = 0;
  for (;;) {
    const nextBreak = text.indexOf("\n", cursor);
    const end = nextBreak === -1 ? text.length : nextBreak;
    spans.push({ start: cursor, end, line: text.slice(cursor, end).replace(/\r$/, "") });
    if (nextBreak === -1) break;
    cursor = nextBreak + 1;
  }
  return spans;
}

/**
 * Inserts, replaces or leaves the related block in a document.
 *
 * @param {string} content — the whole document text.
 * @param {string} block — the rendered block (see renderRelatedBlock).
 * @param {{ path?: string }} [meta]
 * @returns {{ content: string, changed: boolean, action: "inserted" | "replaced" | "unchanged",
 *   findings: Array<{ path: string, rule: string, detail: string }>, removed: string[] }}
 *   `removed` names the edge lines an existing region holds and the new block drops —
 *   the caller reports them and writes nothing, so no committed edge disappears in silence.
 */
export function applyRelatedBlock(content, block, { path = "" } = {}) {
  const text = typeof content === "string" ? content : "";
  const findings = [];
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const normalizedBlock = String(block ?? "")
    .split(/\r?\n/)
    .join(eol);

  const spans = lineSpans(text);
  const inside = fencedLines(spans.map((span) => span.line));
  const starts = [];
  const ends = [];
  for (let i = 0; i < spans.length; i++) {
    if (inside[i]) continue; // a marker inside a code fence is an example, not a region
    const trimmed = spans[i].line.trim();
    if (trimmed === RELATED_START) starts.push(i);
    else if (trimmed === RELATED_END) ends.push(i);
  }
  const start = starts.length ? starts[0] : -1;
  const end = ends.find((index) => index > start) ?? -1;

  // The markers are named in the text but own no closed, line-anchored region.
  if ((start === -1 || end === -1) && (text.includes(RELATED_START) || text.includes(RELATED_END))) {
    const named = start === -1 && end === -1;
    findings.push({
      path,
      rule: named ? "manual-related" : "unbalanced-markers",
      detail: named
        ? "the related markers are named in the text but own no region of their own — the body is left alone"
        : "the related markers are not a closed pair — the body is left alone",
    });
    return { content: text, changed: false, action: "unchanged", findings, removed: [] };
  }

  if (start !== -1) {
    const regionStart = spans[start].start;
    const regionEnd = spans[end].end;
    const current = text.slice(regionStart, regionEnd).split(/\r?\n/).join("\n");
    const next = normalizedBlock.split(eol).join("\n");
    const kept = new Set(edgeLines(next));
    const removed = edgeLines(current).filter((line) => !kept.has(line));
    if (current === next) {
      return { content: text, changed: false, action: "unchanged", findings, removed };
    }
    return {
      content: `${text.slice(0, regionStart)}${normalizedBlock}${text.slice(regionEnd)}`,
      changed: true,
      action: "replaced",
      findings,
      removed,
    };
  }

  if (spans.some((span, index) => !inside[index] && RELATED_HEADING.test(span.line))) {
    findings.push({
      path,
      rule: "manual-related",
      detail: "a hand-written `## Related` section exists without the markers — left alone",
    });
    return { content: text, changed: false, action: "unchanged", findings, removed: [] };
  }

  // An append into a document that ends inside a fence would land inside it:
  // invisible in the render, and it would change the fence balance every gate reads.
  if (spans.length && inside[spans.length - 1]) {
    findings.push({
      path,
      rule: "open-fence",
      detail: "the document ends inside a fenced code block — the Related block would land inside the fence; the body is left alone",
    });
    return { content: text, changed: false, action: "unchanged", findings, removed: [] };
  }

  const separator = text.endsWith("\n") || text === "" ? "" : eol;
  const gap = text === "" ? "" : eol;
  return {
    content: `${text}${separator}${gap}${normalizedBlock}${eol}`,
    changed: true,
    action: "inserted",
    findings,
    removed: [],
  };
}
