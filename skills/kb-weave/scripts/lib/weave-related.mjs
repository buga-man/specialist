/**
 * weave-related.mjs — the `## Related` block: one marked region, idempotent
 * (D3, D6).
 *
 * The block is rendered from the accepted edges grouped by type: each line a
 * markdown link to the target — the target's title when it has one, else its id,
 * else its path's basename, as the link text, its path as the href — followed by the one-line
 * reason. A destination holding a space, a bracket or a parenthesis is wrapped in
 * `<>`, the CommonMark form for destinations bare text cannot hold. The lines sit
 * inside `<!-- kb-weave:related -->` / `<!-- /kb-weave:related -->`, so a re-run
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
 * The link text of one edge: the target's title when it has one, else its id,
 * else its path's basename — so a list of `[tasks]`-style tokens never carries
 * the whole corpus's ambiguity. Both bracket characters and line breaks are
 * neutralised so the rendered label is balanced CommonMark link text; the
 * parser reads the type and the href, never the label.
 */
function linkLabel(where) {
  const clean = (text) => String(text ?? "").replace(/[\[\]\r\n]/g, " ").replace(/\s+/g, " ").trim();
  return clean(where.title) || clean(where.id) || posix.basename(where.path, posix.extname(where.path));
}

/**
 * Renders the block from the accepted edges.
 *
 * @param {Array<{ target: string, type: string, reason: string, evidence?: { path: string, line: number }, anchor?: string }>} accepted
 * @param {(target: string) => { path: string, id?: string, title?: string }} resolve
 *   maps a ledger target (path, id or slug) to its corpus path, id and title; a
 *   target that resolves to nothing falls back to itself. The link text is the
 *   target's title, else its id, else the basename of its path, with `[` and
 *   `]` neutralised so the label stays balanced.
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
  const entries = [];
  const seen = new Set();
  for (const edge of Array.isArray(accepted) ? accepted : []) {
    const target = String(edge?.target ?? "");
    const type = String(edge?.type ?? "");
    if (!target || !type) continue;
    const where = resolve(target) || { path: target, id: "", title: "" };
    // One line per type and target: the same pair judged twice renders once.
    const mark = `${type}\u0000${where.path}`;
    if (seen.has(mark)) continue;
    seen.add(mark);
    const dir = fromPath ? posix.dirname(fromPath) : ".";
    const rawHref = dir === "." ? where.path : posix.relative(dir, where.path) || where.path;
    const anchor = String(edge.anchor ?? "").trim();
    const href = anchor ? `${rawHref}#${anchor}` : rawHref;
    // A destination holding a space, a bracket or a parenthesis is wrapped in
    // `<>`: the CommonMark destination form, and the corpus's own convention.
    const destination = /[\s()[\]<>]/.test(href) ? `<${href}>` : href;
    const evidence =
      edge.evidence && String(edge.evidence.path ?? "").trim() && Number(edge.evidence.line) > 0
        ? `${String(edge.evidence.path).trim()}:${Number(edge.evidence.line)}`
        : "";
    entries.push({
      type,
      path: where.path,
      href: destination,
      label: linkLabel(where),
      reason: String(edge.reason ?? "").trim(),
      evidence,
    });
  }
  entries.sort((a, b) =>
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
 *  evidence line is not an edge, so it is not counted. A destination wrapped in
 *  `<>` (a path holding a space or a bracket) is one destination, not a broken one. */
function edgeLines(text) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^- [a-z_]+: \[[^\]]*\]\((?:<[^>]*>|[^)]*)\)/.test(line));
}

/** The identity of one rendered edge line inside a document: type plus the
 *  corpus target its href resolves to from `fromPath`. The fragment is not part
 *  of the identity — an anchored edge and its plain form are the same edge. */
function edgeMark(line, fromPath) {
  const match = /^- ([a-z_]+): \[[^\]]*\]\((?:<([^>]*)>|([^)]*))\)/.exec(String(line ?? "").trim());
  if (!match) return "";
  const raw = (match[2] !== undefined ? match[2] : match[3]).split("#")[0].trim();
  if (!raw) return "";
  const dir = fromPath ? posix.dirname(fromPath) : ".";
  const target = raw.startsWith("/") || dir === "." ? raw : posix.join(dir, raw);
  return `${match[1]}\u0000${target}`;
}

/** The markers outside fences: exactly one start and one end form a region;
 *  none at all is an absent block; anything else is unbalanced. */
function findRegion(text, path = "") {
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
  if (!starts.length && !ends.length) {
    if (text.includes(RELATED_START) || text.includes(RELATED_END)) {
      return {
        status: "named",
        spans,
        inside,
        findings: [{
          path,
          rule: "manual-related",
          detail: "the related markers are named in the text but own no region of their own — the body is left alone",
        }],
      };
    }
    return { status: "absent", spans, inside, findings: [] };
  }
  if (starts.length !== 1 || ends.length !== 1 || ends[0] < starts[0]) {
    return {
      status: "unbalanced",
      spans,
      inside,
      findings: [{
        path,
        rule: "unbalanced-markers",
        detail: "the related markers are not exactly one closed pair — the body is left alone",
      }],
    };
  }
  return { status: "region", spans, inside, start: starts[0], end: ends[0], findings: [] };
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

/** The line the report contract fixes as final. */
const TERMINAL_LINE = /^Recurring:/;

/** The document's last non-empty line when it is the terminal `Recurring:` line
 *  a report ends with; null otherwise. */
function terminalReportLine(region) {
  const { spans, inside } = region;
  for (let i = spans.length - 1; i >= 0; i--) {
    if (!spans[i].line.trim()) continue;
    return !inside[i] && TERMINAL_LINE.test(spans[i].line) ? spans[i] : null;
  }
  return null;
}

/** Appends a rendered region to a body: above a report's terminal `Recurring:`
 *  line when there is one, else at the end. Every other byte is unchanged. */
function appendRegion(text, block, eol, region) {
  const terminal = terminalReportLine(region);
  if (terminal) {
    const before = text.slice(0, terminal.start);
    const lead = before === ""
      ? ""
      : before.endsWith(`${eol}${eol}`)
        ? ""
        : before.endsWith("\n")
          ? eol
          : `${eol}${eol}`;
    return `${before}${lead}${block}${eol}${eol}${text.slice(terminal.start)}`;
  }
  const separator = text.endsWith("\n") || text === "" ? "" : eol;
  const gap = text === "" ? "" : eol;
  return `${text}${separator}${gap}${block}${eol}`;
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

  const region = findRegion(text, path);
  const { spans, inside } = region;
  findings.push(...region.findings);
  // The markers must be exactly one closed pair; named-not-owned or unbalanced
  // markers leave the body alone.
  if (region.status === "named" || region.status === "unbalanced") {
    return { content: text, changed: false, action: "unchanged", findings, removed: [] };
  }

  if (region.status === "region") {
    const { start, end } = region;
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

  return {
    content: appendRegion(text, normalizedBlock, eol, region),
    changed: true,
    action: "inserted",
    findings,
    removed: [],
  };
}

/**
 * The current marked region of a document: its text (markers included) and the
 * offsets of its lines, or `found: false` with the marker finding when the
 * markers do not form exactly one closed pair.
 *
 * @param {string} content
 * @param {{ path?: string }} [meta]
 * @returns {{ found: boolean, status: string, text: string, start: number, end: number,
 *   findings: Array<{ path: string, rule: string, detail: string }> }}
 */
export function currentRelatedRegion(content, { path = "" } = {}) {
  const text = typeof content === "string" ? content : "";
  const region = findRegion(text, path);
  if (region.status !== "region") {
    return { found: false, status: region.status, text: "", start: -1, end: -1, findings: region.findings };
  }
  const start = region.spans[region.start].start;
  const end = region.spans[region.end].end;
  return {
    found: true,
    status: "region",
    text: text.slice(start, end),
    start,
    end,
    findings: [],
  };
}

/**
 * Adds one rendered edge line to a document without re-rendering its region: an
 * existing region keeps every line it holds (evidence under an edge, anchored
 * edges, prose) and the new line lands just before the end marker. The same
 * type and target already present is an unchanged no-op; a document without a
 * region gets a minimal block appended. A marker problem or an open fence is a
 * finding and nothing is written.
 *
 * `line` is one edge line, or an array of lines — the edge line and the evidence
 * lines rendered under it — inserted together, so a reciprocal write carries the
 * evidence with it.
 *
 * @param {string} content — the whole document text.
 * @param {string | string[]} line — one rendered edge line (see renderRelatedBlock), or its lines.
 * @param {{ path?: string }} [meta]
 * @returns {{ content: string, changed: boolean, action: "inserted" | "unchanged",
 *   findings: Array<{ path: string, rule: string, detail: string }>, removed: string[] }}
 */
export function appendRelatedLine(content, line, { path = "" } = {}) {
  const text = typeof content === "string" ? content : "";
  const findings = [];
  // The edge line is trimmed; the lines rendered under it (the evidence
  // reference) keep their indentation — the renderer's own format.
  const lines = (Array.isArray(line) ? line : [line])
    .map((item) => String(item ?? "").replace(/\r?\n/g, " "))
    .filter((item) => item.trim().length > 0)
    .map((item, index) => (index === 0 ? item.trim() : item.replace(/[ \t]+$/, "")));
  const single = lines[0] ?? "";
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const region = findRegion(text, path);

  if (region.status === "named" || region.status === "unbalanced") {
    findings.push(...region.findings);
    return { content: text, changed: false, action: "unchanged", findings, removed: [] };
  }

  if (region.status === "region") {
    const { spans, start, end } = region;
    const current = text.slice(spans[start].start, spans[end].end).split(/\r?\n/).join("\n");
    const wanted = edgeMark(single, path);
    if (wanted && edgeLines(current).map((existing) => edgeMark(existing, path)).includes(wanted)) {
      return { content: text, changed: false, action: "unchanged", findings, removed: [] };
    }
    const at = spans[end].start;
    return {
      content: `${text.slice(0, at)}${lines.join(eol)}${eol}${text.slice(at)}`,
      changed: true,
      action: "inserted",
      findings,
      removed: [],
    };
  }

  if (region.spans.some((span, index) => !region.inside[index] && RELATED_HEADING.test(span.line))) {
    findings.push({
      path,
      rule: "manual-related",
      detail: "a hand-written `## Related` section exists without the markers — left alone",
    });
    return { content: text, changed: false, action: "unchanged", findings, removed: [] };
  }
  if (region.spans.length && region.inside[region.spans.length - 1]) {
    findings.push({
      path,
      rule: "open-fence",
      detail: "the document ends inside a fenced code block — the Related block would land inside the fence; the body is left alone",
    });
    return { content: text, changed: false, action: "unchanged", findings, removed: [] };
  }
  const block = [RELATED_START, "## Related", "", ...lines, RELATED_END].join(eol);
  return {
    content: appendRegion(text, block, eol, region),
    changed: true,
    action: "inserted",
    findings,
    removed: [],
  };
}

