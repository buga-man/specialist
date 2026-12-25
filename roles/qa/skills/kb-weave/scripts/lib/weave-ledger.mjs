/**
 * weave-ledger.mjs — the decision ledger of the weave (D2, D7).
 *
 * One entry per judged document: the hash it was judged at, the wave it was
 * judged in, the accepted edges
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
export const WEAVE_LEDGER_SCHEMA = 2;

/** The marker a ledger written before waves existed carries. It still reads, and
 *  its entries come back with `wave: null` — wave 0 when a command selects one. */
export const LEGACY_LEDGER_SCHEMA = 1;

/** The closed edge vocabulary (D3): an edge is typed or it is not written. */
export const EDGE_TYPES = [
  "related",
  "depends_on",
  "supersedes",
  "parent",
  "children",
  "decisions",
  "implements",
  "part_of",
  "governs",
  "amends",
  "addresses",
  "resolves",
  "copy_of",
  "imported_from",
];

/** Where an edge came from: the document said it, an identifier says it, the structure
 *  says it, the judge inferred it, or a protocol requires it. */
export const PROVENANCES = ["explicit", "identifier", "structural", "semantic", "protocol"];

/** The closed list of rejection classes: why a candidate was not an edge. An
 *  unknown class is a finding, never a silent `other`. */
export const REJECTION_CLASSES = [
  "not-the-object",
  "index-page",
  "same-vocabulary",
  "already-linked",
  "transitive",
  "duplicate-direction",
  "out-of-scope",
  "other",
];

/** A reason is one line: at most this many characters. */
export const REASON_MAX = 240;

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

/** Whether an evidence reference is safe to render and read: one line, relative,
 *  inside the project — no CR/LF, no backslash, no leading slash, no drive letter,
 *  no `..` segment. The corpus speaks posix paths. */
export function isSafeEvidencePath(path) {
  const text = typeof path === "string" ? path : String(path ?? "");
  if (!text || /[\r\n]/.test(text)) return false;
  if (text.startsWith("/") || /^[A-Za-z]:/.test(text)) return false;
  if (text.includes("\\")) return false;
  return !text.split("/").some((segment) => segment === "..");
}

/** The accepted edges whose evidence reference normalization had to drop, keyed
 *  by the normalized entry — never serialized; it exists only so `entryFindings`
 *  can still report the refusal on a normalized entry. */
const droppedEvidenceOf = new WeakMap();

/** A sorted, deduplicated list of accepted edges. `dropped` collects unsafe
 *  evidence references: the reference is dropped, the edge is kept. */
function normalizeAccepted(list, dropped = []) {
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
    const edge = { target, type, reason: oneLine(item.reason) };
    const anchor = String(item.anchor ?? "").trim();
    if (anchor) edge.anchor = anchor;
    const provenance = String(item.provenance ?? "").trim();
    if (provenance) edge.provenance = provenance;
    // Evidence is a reference, never a quote: the ledger keeps no body text.
    const evidence = item.evidence && typeof item.evidence === "object" ? item.evidence : null;
    const rawPath = String(evidence?.path ?? "");
    const evidencePath = rawPath.trim();
    const evidenceLine = Number(evidence?.line) || 0;
    if (evidence && rawPath) {
      if (!isSafeEvidencePath(rawPath)) {
        dropped.push({ target, type });
      } else if (evidencePath && evidenceLine > 0) {
        edge.evidence = { path: evidencePath, line: evidenceLine };
      }
    }
    out.push(edge);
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
    const entry = { target, reason: oneLine(item.reason) };
    const rejectionClass = String(item.class ?? "").trim();
    if (rejectionClass) entry.class = rejectionClass;
    out.push(entry);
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

/** The edges this decision wrote into other documents' `## Related` regions —
 *  the reciprocal side of a symmetric edge. The target is never marked judged. */
function normalizeReciprocal(list) {
  const out = [];
  const seen = new Set();
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== "object") continue;
    const to = String(item.to ?? "");
    const type = String(item.type ?? "");
    if (!to || !type) continue;
    const mark = `${to}\u0000${type}`;
    if (seen.has(mark)) continue;
    seen.add(mark);
    out.push({ to, type, reason: oneLine(item.reason) });
  }
  return out.sort((a, b) => (a.to < b.to ? -1 : a.to > b.to ? 1 : a.type < b.type ? -1 : a.type > b.type ? 1 : 0));
}

/** The digest flag — whether a digest was authored, never its facts. */
function normalizeDigests(digests) {
  return { authored: Boolean(digests && digests.authored === true) };
}

/** The wave an entry was judged in: a non-negative integer, or null — a ledger
 *  written before waves existed carries none. Nothing else survives. */
function normalizeWave(value) {
  return Number.isInteger(value) && value >= 0 ? value : null;
}

/**
 * One ledger entry in canonical shape: `path`, `hash`, `wave`, `candidateDigest`,
 * `planBytes`, `accepted`, `rejected`, `metadata`, `bodyEdits`, `proposals`,
 * `reciprocal`, `digests` — nothing else survives. `candidateDigest` is the
 * digest of the document's candidate set and `planBytes` the plan payload's size
 * (both derived by `record` when the entry carries none); `reciprocal` lists the
 * edges this decision wrote into another document's `## Related` region.
 *
 * @param {object} input
 * @returns {{ path: string, hash: string, wave: number | null, candidateDigest: string,
 *   planBytes: number | null, accepted: object[], rejected: object[],
 *   metadata: Record<string, unknown>, bodyEdits: object[], proposals: object[],
 *   reciprocal: object[], digests: { authored: boolean } }}
 */
export function normalizeEntry(input = {}) {
  // Re-normalizing an entry keeps the unsafe-evidence refusals gathered before
  // its references were dropped from the stored shape.
  const dropped = [...(droppedEvidenceOf.get(input) ?? [])];
  const entry = {
    path: String(input.path ?? ""),
    hash: String(input.hash ?? ""),
    wave: normalizeWave(input.wave),
    candidateDigest: String(input.candidateDigest ?? ""),
    planBytes: Number.isInteger(input.planBytes) && input.planBytes >= 0 ? input.planBytes : null,
    accepted: normalizeAccepted(input.accepted, dropped),
    rejected: normalizeRejected(input.rejected),
    metadata: normalizeMetadata(input.metadata),
    bodyEdits: normalizeBodyEdits(input.bodyEdits),
    proposals: normalizeProposals(input.proposals),
    reciprocal: normalizeReciprocal(input.reciprocal),
    digests: normalizeDigests(input.digests),
  };
  if (dropped.length) droppedEvidenceOf.set(entry, dropped);
  return entry;
}

/** The highest wave the entries hold. An entry without a wave (a ledger written
 *  before waves existed) reads as wave 0, and an empty ledger answers 0. */
export function highestWave(entries = []) {
  let highest = 0;
  for (const entry of Array.isArray(entries) ? entries : []) {
    const wave = normalizeWave(entry?.wave);
    if (wave !== null && wave > highest) highest = wave;
  }
  return highest;
}

/** The entries of one wave; an entry without a wave belongs to wave 0. */
export function entriesOfWave(entries = [], wave = 0) {
  const wanted = Number.isInteger(wave) && wave >= 0 ? wave : 0;
  return (Array.isArray(entries) ? entries : []).filter((entry) => (normalizeWave(entry?.wave) ?? 0) === wanted);
}

/**
 * Merges incoming decisions into the previous ledger. The hash always comes from
 * the index at record time (`hashes`), never from the caller — the protocol
 * records after `apply`, so the stored hash is the post-apply one. An incoming
 * path the index does not know is skipped and reported.
 *
 * The wave: `wave` stamps every incoming entry; without it a new wave opens at
 * the highest existing one plus one, and an entry re-recorded at the hash it
 * already carries keeps its wave — so a second record of the same state stays
 * byte-identical.
 *
 * @param {{ previous?: object[], incoming?: object[], hashes: Map<string, string>, wave?: number }} input
 * @returns {{ entries: object[], skipped: string[], wave: number }}
 */
export function mergeDecisions({ previous = [], incoming = [], hashes = new Map(), wave } = {}) {
  const byPath = new Map();
  for (const entry of Array.isArray(previous) ? previous : []) {
    const normalized = normalizeEntry(entry);
    if (normalized.path) byPath.set(normalized.path, normalized);
  }
  const explicit = Number.isInteger(wave) && wave >= 0 ? wave : null;
  const opened = highestWave([...byPath.values()]) + 1;
  const skipped = [];
  for (const entry of Array.isArray(incoming) ? incoming : []) {
    if (!entry || typeof entry !== "object") continue;
    const path = String(entry.path ?? "");
    const hash = hashes.get(path);
    if (!path || hash === undefined) {
      if (path) skipped.push(path);
      continue;
    }
    const prior = byPath.get(path);
    const kept = prior && prior.hash === hash ? normalizeWave(prior.wave) : null;
    byPath.set(path, normalizeEntry({ ...entry, path, hash, wave: explicit ?? kept ?? opened }));
  }
  const entries = [...byPath.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { entries, skipped: [...new Set(skipped)].sort(), wave: explicit ?? opened };
}

/**
 * The findings of one accepted edge: the closed edge vocabulary, a mandatory
 * one-line reason, a listed provenance and a mandatory evidence reference. The one
 * rule the write gate and `entryFindings` share — an edge carrying a finding is
 * never written. `evidenceDropped` marks an edge whose evidence reference
 * normalization already dropped and reported as unsafe-evidence; the
 * missing-evidence rule stays silent for it, so one edge yields one finding.
 *
 * @param {object} edge
 * @param {{ path?: string, evidenceDropped?: boolean }} [meta]
 * @returns {Array<{ path: string, rule: string, field: string, detail: string }>}
 */
export function edgeFindings(edge = {}, { path = "", evidenceDropped = false } = {}) {
  const findings = [];
  const item = edge && typeof edge === "object" ? edge : {};
  const field = String(item.target ?? "");
  if (!EDGE_TYPES.includes(item.type)) {
    findings.push({
      path,
      rule: "edge-type",
      field: item.type,
      detail: `"${item.type}" is not one of the closed edge types (${EDGE_TYPES.join(", ")}) — the edge is not written`,
    });
  }
  const reason = String(item.reason ?? "").trim();
  if (!reason) {
    findings.push({
      path,
      rule: "empty-reason",
      field,
      detail: "an accepted edge carries a one-line reason — this one has none, so it is not written",
    });
  } else if (reason.length > REASON_MAX) {
    findings.push({
      path,
      rule: "long-reason",
      field,
      detail: `a reason is one line of at most ${REASON_MAX} characters — this one is ${reason.length}, so it is not written`,
    });
  }
  const provenance = String(item.provenance ?? "").trim();
  if (provenance && !PROVENANCES.includes(provenance)) {
    findings.push({
      path,
      rule: "unknown-provenance",
      field: provenance,
      detail: `"${provenance}" is not one of the provenances (${PROVENANCES.join(", ")}) — the edge is not written`,
    });
  }
  const evidence = item.evidence && typeof item.evidence === "object" ? item.evidence : null;
  // Evidence is mandatory: a reference (path and line) is what lets a reader
  // re-check the judgement. An edge without one is not written and not recorded.
  if (!evidenceDropped && (!evidence || !String(evidence.path ?? "").trim() || !(Number(evidence.line) > 0))) {
    findings.push({
      path,
      rule: "missing-evidence",
      field,
      detail: "an accepted edge carries an evidence reference (path and line) — this one has none, so it is not written",
    });
  }
  if (evidence && String(evidence.path ?? "")) {
    const rawPath = String(evidence.path ?? "");
    if (!isSafeEvidencePath(rawPath)) {
      findings.push({
        path,
        rule: "unsafe-evidence",
        field,
        detail: "an evidence path is one relative line inside the project (no CR/LF, no .., no drive letter) — the edge is not written",
      });
    }
  }
  return findings;
}

/**
 * The findings of one decision entry, before anything is written: an edge type
 * outside the closed vocabulary, a missing or over-long reason, a metadata field
 * name that is not a plain identifier, and a `doc-type` / `status` value outside
 * the approved lists.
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
  // A reason is mandatory and one line: an accepted edge without one is a
  // judgement nobody can re-check, and a paragraph is not a reason.
  const checkReason = (item, kind) => {
    const reason = String(item?.reason ?? "").trim();
    const field = String(item?.target ?? "");
    if (!reason) {
      findings.push({
        path,
        rule: "empty-reason",
        field,
        detail: `an ${kind} carries a one-line reason — this one has none, so it is not written`,
      });
    } else if (reason.length > REASON_MAX) {
      findings.push({
        path,
        rule: "long-reason",
        field,
        detail: `a reason is one line of at most ${REASON_MAX} characters — this one is ${reason.length}, so it is not written`,
      });
    }
  };
  const droppedMarks = new Set(
    (droppedEvidenceOf.get(entry) ?? []).map((item) => `${item.target}\u0000${item.type}`),
  );
  for (const edge of entry.accepted ?? []) {
    findings.push(...edgeFindings(edge, { path, evidenceDropped: droppedMarks.has(`${edge.target}\u0000${edge.type}`) }));
  }
  for (const item of droppedEvidenceOf.get(entry) ?? []) {
    findings.push({
      path,
      rule: "unsafe-evidence",
      field: item.target,
      detail: "an evidence path is one relative line inside the project (no CR/LF, no .., no drive letter) — the edge is not written",
    });
  }
  for (const item of entry.rejected ?? []) {
    checkReason(item, "rejected candidate");
    const rejectionClass = String(item.class ?? "").trim();
    if (rejectionClass && !REJECTION_CLASSES.includes(rejectionClass)) {
      findings.push({
        path,
        rule: "unknown-rejection-class",
        field: rejectionClass,
        detail: `"${rejectionClass}" is not one of the rejection classes (${REJECTION_CLASSES.join(", ")}) — the decision is not recorded`,
      });
    }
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
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.entries)) {
      return { entries: [], corrupt: true };
    }
    if (parsed.schema !== WEAVE_LEDGER_SCHEMA && parsed.schema !== LEGACY_LEDGER_SCHEMA) {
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
