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
 * Nothing else in the body is written: no heading is renamed, no line is
 * reordered, and a hand-written `## Related` section (no markers) is left alone
 * and reported — the tool never guesses whose text it is.
 *
 * Pure: no file system, no git, no process access. The CLI calls it from
 * `apply`, behind the same dry-run default.
 */

import { posix } from "node:path";

/** The markers that own the region. */
export const RELATED_START = "<!-- kb-weave:related -->";
export const RELATED_END = "<!-- /kb-weave:related -->";

/** The heading a hand-written related section is recognised by. */
const RELATED_HEADING = /^#{1,6}\s+Related\s*$/m;

/**
 * Renders the block from the accepted edges.
 *
 * @param {Array<{ target: string, type: string, reason: string }>} accepted
 * @param {(target: string) => { path: string, label: string }} resolve
 *   maps a ledger target (path, id or slug) to its corpus path and link label;
 *   a target that resolves to nothing falls back to itself.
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
      const where = resolve(target) || { path: target, label: target };
      const dir = fromPath ? posix.dirname(fromPath) : ".";
      const href = dir === "." ? where.path : posix.relative(dir, where.path) || where.path;
      return { type, path: where.path, href, label: where.label || where.path, reason: String(edge.reason ?? "").trim() };
    })
    .filter(Boolean)
    .sort((a, b) =>
      a.type < b.type ? -1 : a.type > b.type ? 1
      : a.path < b.path ? -1 : a.path > b.path ? 1
      : a.label < b.label ? -1 : a.label > b.label ? 1 : 0,
    );

  const lines = [RELATED_START, "## Related", ""];
  for (const entry of entries) {
    lines.push(`- ${entry.type}: [${entry.label}](${entry.href}) — ${entry.reason}`);
  }
  lines.push(RELATED_END);
  return lines.join("\n");
}

/**
 * Inserts, replaces or leaves the related block in a document.
 *
 * @param {string} content — the whole document text.
 * @param {string} block — the rendered block (see renderRelatedBlock).
 * @param {{ path?: string }} [meta]
 * @returns {{ content: string, changed: boolean, action: "inserted" | "replaced" | "unchanged",
 *   findings: Array<{ path: string, rule: string, detail: string }> }}
 */
export function applyRelatedBlock(content, block, { path = "" } = {}) {
  const text = typeof content === "string" ? content : "";
  const findings = [];
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const normalizedBlock = String(block ?? "")
    .split(/\r?\n/)
    .join(eol);

  const startAt = text.indexOf(RELATED_START);
  const endAt = text.indexOf(RELATED_END);

  if ((startAt === -1) !== (endAt === -1) || (startAt !== -1 && endAt < startAt)) {
    findings.push({
      path,
      rule: "unbalanced-markers",
      detail: "the related markers are not a closed pair — the body is left alone",
    });
    return { content: text, changed: false, action: "unchanged", findings };
  }

  if (startAt !== -1) {
    const endOfEnd = endAt + RELATED_END.length;
    const current = text.slice(startAt, endOfEnd).split(/\r?\n/).join("\n");
    if (current === normalizedBlock.split(eol).join("\n")) {
      return { content: text, changed: false, action: "unchanged", findings };
    }
    return {
      content: `${text.slice(0, startAt)}${normalizedBlock}${text.slice(endOfEnd)}`,
      changed: true,
      action: "replaced",
      findings,
    };
  }

  if (RELATED_HEADING.test(text)) {
    findings.push({
      path,
      rule: "manual-related",
      detail: "a hand-written `## Related` section exists without the markers — left alone",
    });
    return { content: text, changed: false, action: "unchanged", findings };
  }

  const separator = text.endsWith("\n") || text === "" ? "" : eol;
  const gap = text === "" ? "" : eol;
  return {
    content: `${text}${separator}${gap}${normalizedBlock}${eol}`,
    changed: true,
    action: "inserted",
    findings,
  };
}
