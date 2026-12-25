/**
 * kb-lint.mjs — the frontmatter contract of the corpus, as a report.
 *
 * One rule per defect, each finding naming the document and the rule. The
 * module never edits and never blocks: it is a report, and a project may run it
 * in CI by reading the output (D8). It reuses the core's resolver, relation
 * field list and broken-link extractor rather than re-parsing anything.
 *
 * Rules:
 *   - `no-id`                 — the document carries no `id` in frontmatter or prose
 *   - `id-in-prose`           — no frontmatter `id`, but a leading bullet names one
 *   - `duplicate-id`          — two records in one domain share an `id`
 *   - `empty-gist`            — the document has no gist
 *   - `hyphenated-relation`   — a relation field spelled with a hyphen (`depends-on`)
 *   - `unresolvable-relation` — an id-shaped relation token that resolves to nothing (or to several)
 *   - `dead-link`             — a `.md` link target that names no document of the corpus
 *   - `unknown-doc-type`      — a `docType` outside the approved vocabulary (only when the list is set)
 *   - `unknown-status`        — a `status` outside the approved vocabulary (only when the list is set)
 *
 * Pure: no file system, no git, no process access — records, raw frontmatter and
 * bodies are handed in. Fail-safe: a corpus without frontmatter yields findings,
 * not a crash; a missing body skips the rules that need it.
 */
import {
  brokenLinks,
  duplicateIds,
  RELATION_ALIASES,
  RELATION_FIELDS,
  unresolvedRelationTokens,
} from "./kb-core.mjs";

/** An id-shaped relation token: an identifier, not a sentence word. */
const ID_SHAPED = /^[A-Za-z][A-Za-z0-9]*-[A-Za-z0-9-]+$/;

/** The leading lines of a body: before the first `##` section, never inside a fence. */
function leadingLines(body) {
  const lines = String(body ?? "").split("\n");
  const out = [];
  let fence = null;
  for (const line of lines.slice(0, 25)) {
    const trimmed = line.trim();
    const marker = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fence === null) {
      if (marker) {
        fence = marker[1][0];
        continue;
      }
    } else {
      if (marker && marker[1][0] === fence) fence = null;
      continue;
    }
    if (/^#{2,6}\s+/.test(trimmed)) break;
    out.push(line);
  }
  return out;
}

/**
 * The id a document's leading bullet declares in prose (`- id: \`x\`` or
 * `- id: x`), or "" when there is none. The scan covers the leading block —
 * before the first `##` heading, after the title is already allowed.
 */
export function proseIdOf(body) {
  for (const line of leadingLines(body)) {
    const match = /^\s*[-*+]\s+id\s*:\s*`?([A-Za-z0-9][A-Za-z0-9._-]*)`?\s*$/.exec(line);
    if (match) return match[1];
  }
  return "";
}

/**
 * Lints the corpus.
 *
 * @param {{ records: object[], frontmatter?: Record<string, Record<string, unknown>>,
 *   bodies?: Record<string, string>, knownPaths?: Iterable<string>,
 *   docTypes?: string[], statuses?: string[] }} input
 *   `knownPaths` — the whole corpus's paths, so a scoped lint still resolves a
 *   link to a document outside the scope; defaults to the records' own paths.
 *   `corpusRecords` — the whole corpus's records, so a scoped lint still
 *   resolves a relation token to a document outside the scope; defaults to
 *   `records`.
 *   `docTypes` / `statuses` — the approved vocabulary; empty means no constraint
 *   (an unapproved taxonomy must read as "not set", never as "everything fails").
 * @returns {Array<{ path: string, rule: string, detail: string }>} findings,
 *   sorted by path then rule.
 */
export function lintCorpus({
  records = [],
  frontmatter = {},
  bodies = {},
  knownPaths,
  corpusRecords,
  docTypes = [],
  statuses = [],
} = {}) {
  const findings = [];
  const approvedDocTypes = new Set(Array.isArray(docTypes) ? docTypes.map(String) : []);
  const approvedStatuses = new Set(Array.isArray(statuses) ? statuses.map(String) : []);
  const add = (path, rule, detail) => findings.push({ path, rule, detail });

  // The collision is a corpus fact: a scoped lint still checks the whole pool and
  // reports only the in-scope records of a colliding group (the loop walks `records`).
  const { duplicates } = duplicateIds(corpusRecords ?? records);
  const duplicatePaths = new Set(duplicates.flatMap((entry) => entry.paths));
  const known = new Set(knownPaths ?? records.map((record) => record.path));
  const zeroCandidateTokens = unresolvedRelationTokens(corpusRecords ?? records, RELATION_FIELDS, records);

  for (const record of records) {
    const path = record.path;
    const data = frontmatter[path] || {};
    const body = bodies[path];

    if (!record.id) {
      const prose = body === undefined ? "" : proseIdOf(body);
      if (prose) add(path, "id-in-prose", `the document declares id "${prose}" in prose, not in frontmatter`);
      else add(path, "no-id", "the document carries no frontmatter id");
    }
    if (record.id && duplicatePaths.has(path)) {
      add(path, "duplicate-id", `id "${record.id}" is shared within the domain`);
    }
    if (!record.gist) add(path, "empty-gist", "the document has no gist");
    for (const field of Object.keys(data)) {
      const canonical = field.replace(/-/g, "_");
      if (canonical !== field && RELATION_FIELDS.includes(canonical) && RELATION_ALIASES[field]) {
        add(path, "hyphenated-relation", `"${field}" is read as "${canonical}" — spell it with an underscore`);
      }
    }
    if (record.docType && approvedDocTypes.size > 0 && !approvedDocTypes.has(record.docType)) {
      add(path, "unknown-doc-type", `docType "${record.docType}" is outside the approved vocabulary`);
    }
    if (record.status && approvedStatuses.size > 0 && !approvedStatuses.has(record.status)) {
      add(path, "unknown-status", `status "${record.status}" is outside the approved vocabulary`);
    }
    const reportedTokens = new Set();
    for (const ref of record.refs || []) {
      if (ref.resolved) continue;
      const token = String(ref.token ?? "");
      if (!ID_SHAPED.test(token)) continue; // free text is not a broken reference
      if (reportedTokens.has(token)) continue;
      reportedTokens.add(token);
      const candidates = Array.isArray(ref.candidates) ? ref.candidates : [];
      add(
        path,
        "unresolvable-relation",
        candidates.length
          ? `relation token "${token}" matches several documents: ${candidates.join(", ")}`
          : `relation token "${token}" resolves to no document`,
      );
    }
    for (const token of zeroCandidateTokens[path] || []) {
      if (reportedTokens.has(token)) continue;
      reportedTokens.add(token);
      add(path, "unresolvable-relation", `relation token "${token}" resolves to no document`);
    }
    if (body !== undefined) {
      for (const target of brokenLinks(body, path, known)) {
        if (/[<>]/.test(target)) continue;
        if (!target.endsWith(".md")) continue;
        add(path, "dead-link", `markdown link target "${target}" is outside the corpus`);
      }
    }
  }

  return findings.sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1 : a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : 0,
  );
}
