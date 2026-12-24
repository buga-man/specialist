/**
 * weave-ledger.mjs — the decision ledger of the weave (D2, D7).
 *
 * One entry per judged document: the hash it was judged at, the accepted edges
 * (target, type, one-line reason), the rejected candidates (target, one-line
 * reason), the accepted metadata, the body-edit summaries, the split/merge/
 * rename/move proposals and the digest flag — never document prose and never
 * digest facts. A rejection is remembered, so a
 * re-run over an unchanged corpus proposes nothing and pays nothing twice.
 *
 * Its own file, `.kbindex/weave-ledger.json` — never a section of the link-pass
 * ledger, whose contract is "one entry per canonical document and nothing else"
 * with a byte-identical rewrite. Derived, erasable: `clean` removes it with the
 * store; no verdict is stored — the state is derived from the hash at read time.
 *
 * Pure: no file system, no git, no process access — normalize, merge, serialize
 * and parse over data. The CLI reads and writes the file.
 *
 * Fail-safe: a corrupt ledger reads as empty and is reported, never trusted.
 */

/** The ledger's on-disk contract marker. */
export const WEAVE_LEDGER_SCHEMA = 1;

/** The closed edge vocabulary (D3): an edge is typed or it is not written. */
export const EDGE_TYPES = ["related", "depends_on", "supersedes", "parent", "children", "decisions"];

/** A frontmatter field name: a plain identifier — nothing that could open a line. */
export const FIELD_NAME = /^[A-Za-z][A-Za-z0-9_-]*$/;

/** The metadata key the applier writes for the taxonomy (D4): `docType` reads as `doc-type`. */
export function canonicalField(field) {
  return field === "docType" ? "doc-type" : field;
}

/** One line, collapsed: a reason is a sentence, never a paragraph. */
function oneLine(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

/** A sorted, deduplicated list of accepted edges. */
function normalizeAccepted(list) {
  const out = [];
  const seen = new Set();
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== "object") continue;
    const target = String(item.target ?? "");
    const type = String(item.type ?? "");
    if (!target || !type) continue;
    const mark = `${target}\u0000${type}`;
    if (seen.has(mark)) continue;
    seen.add(mark);
    out.push({ target, type, reason: oneLine(item.reason) });
  }
  return out.sort((a, b) =>
    a.type < b.type ? -1 : a.type > b.type ? 1 : a.target < b.target ? -1 : a.target > b.target ? 1 : 0,
  );
}

/** A sorted, deduplicated list of rejected candidates. */
function normalizeRejected(list) {
  const out = [];
  const seen = new Set();
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== "object") continue;
    const target = String(item.target ?? "");
    if (!target || seen.has(target)) continue;
    seen.add(target);
    out.push({ target, reason: oneLine(item.reason) });
  }
  return out.sort((a, b) => (a.target < b.target ? -1 : a.target > b.target ? 1 : 0));
}

/** A sorted metadata map of scalar values, under the canonical field names. */
function normalizeMetadata(metadata) {
  const out = {};
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return out;
  for (const key of Object.keys(metadata).sort()) {
    const value = metadata[key];
    if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") continue;
    const field = canonicalField(key);
    if (field in out) continue; // the canonical key already carries a value
    out[field] = typeof value === "string" ? oneLine(value) : value;
  }
  return out;
}

/** Sorted body-edit summaries (kind + one-line summary, never the edited text). */
function normalizeBodyEdits(list) {
  const out = [];
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== "object") continue;
    const kind = String(item.kind ?? "");
    if (!kind) continue;
    out.push({ kind, summary: oneLine(item.summary) });
  }
  return out.sort((a, b) =>
    a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.summary < b.summary ? -1 : a.summary > b.summary ? 1 : 0,
  );
}

/** Sorted split/merge/rename/move proposals — one line each, never performed. */
function normalizeProposals(list) {
  const out = [];
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== "object") continue;
    const kind = String(item.kind ?? "");
    const target = String(item.target ?? "");
    if (!kind || !target) continue;
    out.push({ kind, target, reason: oneLine(item.reason) });
  }
  return out.sort((a, b) =>
    a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.target < b.target ? -1 : a.target > b.target ? 1 : 0,
  );
}

/** The digest flag — whether a digest was authored, never its facts. */
function normalizeDigests(digests) {
  return { authored: Boolean(digests && digests.authored === true) };
}

/**
 * One ledger entry in canonical shape: `path`, `hash`, `accepted`, `rejected`,
 * `metadata`, `bodyEdits`, `digests` — nothing else survives.
 *
 * @param {object} input
 * @returns {{ path: string, hash: string, accepted: object[], rejected: object[],
 *   metadata: Record<string, unknown>, bodyEdits: object[], digests: { authored: boolean } }}
 */
export function normalizeEntry(input = {}) {
  return {
    path: String(input.path ?? ""),
    hash: String(input.hash ?? ""),
    accepted: normalizeAccepted(input.accepted),
    rejected: normalizeRejected(input.rejected),
    metadata: normalizeMetadata(input.metadata),
    bodyEdits: normalizeBodyEdits(input.bodyEdits),
    proposals: normalizeProposals(input.proposals),
    digests: normalizeDigests(input.digests),
  };
}

/**
 * Merges incoming decisions into the previous ledger. The hash always comes from
 * the index at record time (`hashes`), never from the caller — the protocol
 * records after `apply`, so the stored hash is the post-apply one. An incoming
 * path the index does not know is skipped and reported.
 *
 * @param {{ previous?: object[], incoming?: object[], hashes: Map<string, string> }} input
 * @returns {{ entries: object[], skipped: string[] }}
 */
export function mergeDecisions({ previous = [], incoming = [], hashes = new Map() } = {}) {
  const byPath = new Map();
  for (const entry of Array.isArray(previous) ? previous : []) {
    const normalized = normalizeEntry(entry);
    if (normalized.path) byPath.set(normalized.path, normalized);
  }
  const skipped = [];
  for (const entry of Array.isArray(incoming) ? incoming : []) {
    if (!entry || typeof entry !== "object") continue;
    const path = String(entry.path ?? "");
    const hash = hashes.get(path);
    if (!path || hash === undefined) {
      if (path) skipped.push(path);
      continue;
    }
    byPath.set(path, normalizeEntry({ ...entry, path, hash }));
  }
  const entries = [...byPath.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { entries, skipped: [...new Set(skipped)].sort() };
}

/**
 * The findings of one decision entry, before anything is written: an edge type
 * outside the closed vocabulary, a metadata field name that is not a plain
 * identifier, and a `doc-type` / `status` value outside the approved lists.
 *
 * The taxonomy is the owner's (D4): an empty `docTypes` / `statuses` means
 * nothing is approved yet, so neither field may be written — "an unapproved
 * taxonomy is not a taxonomy; it is noise with a schema".
 *
 * @param {object} entry — a normalized ledger entry.
 * @param {{ docTypes?: string[], statuses?: string[] }} [vocabulary]
 * @returns {Array<{ path: string, rule: string, field: string, detail: string }>}
 */
export function entryFindings(entry = {}, { docTypes = [], statuses = [] } = {}) {
  const findings = [];
  const path = String(entry.path ?? "");
  for (const edge of entry.accepted ?? []) {
    if (EDGE_TYPES.includes(edge.type)) continue;
    findings.push({
      path,
      rule: "edge-type",
      field: edge.type,
      detail: `"${edge.type}" is not one of the closed edge types (${EDGE_TYPES.join(", ")}) — the edge is not written`,
    });
  }
  for (const [field, value] of Object.entries(entry.metadata ?? {})) {
    if (!FIELD_NAME.test(field)) {
      findings.push({
        path,
        rule: "field-name",
        field,
        detail: "a frontmatter field name is a plain identifier — this one is not written",
      });
      continue;
    }
    if (field !== "doc-type" && field !== "status") continue;
    const approved = (field === "doc-type" ? docTypes : statuses);
    const list = Array.isArray(approved) ? approved.map(String) : [];
    if (!list.length) {
      findings.push({
        path,
        rule: "unapproved-taxonomy",
        field,
        detail: `no approved ${field === "doc-type" ? "docTypes" : "statuses"} in .kbindex.json — nothing may be written`,
      });
    } else if (!list.includes(String(value))) {
      findings.push({
        path,
        rule: field === "doc-type" ? "unknown-doc-type" : "unknown-status",
        field,
        detail: `"${value}" is outside the approved vocabulary (${list.join(", ")}) — not written`,
      });
    }
  }
  return findings;
}

/**
 * The ledger as text: entries sorted by path, every list and map inside them
 * sorted — two records of the same decisions produce identical bytes.
 */
export function serializeLedger(entries = []) {
  const normalized = entries.map((entry) => normalizeEntry(entry)).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return `${JSON.stringify({ schema: WEAVE_LEDGER_SCHEMA, entries: normalized })}\n`;
}

/**
 * Reads ledger text. Empty text is an empty ledger; unparsable text or a
 * foreign schema is `{ entries: [], corrupt: true }` — the caller reports it
 * and never trusts it.
 *
 * @param {string} text
 * @returns {{ entries: object[], corrupt: boolean }}
 */
export function parseLedger(text) {
  if (typeof text !== "string" || text.trim() === "") return { entries: [], corrupt: false };
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || parsed.schema !== WEAVE_LEDGER_SCHEMA || !Array.isArray(parsed.entries)) {
      return { entries: [], corrupt: true };
    }
    const entries = parsed.entries
      .filter((entry) => entry && typeof entry === "object" && typeof entry.path === "string")
      .map((entry) => normalizeEntry(entry));
    return { entries, corrupt: false };
  } catch {
    return { entries: [], corrupt: true };
  }
}
