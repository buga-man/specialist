/**
 * weave-plan.mjs — the wave planner (D1, D2, D9).
 *
 * Turns the deterministic layer's output into batches a fresh agent can judge:
 * the working set is the canonical documents without a stored decision at their
 * current hash, confined to `--prefix` when one is given,
 * ordered by value — strict orphans first, then hubs, then documents without a
 * fresh digest, then the rest — and split by directory affinity into batches of
 * 10 to 20 documents.
 *
 * Pure: over the JSON of `coverage`, `suggest --all`, the index records and the
 * decision ledger — no file system, no git, no process access. The CLI reads the
 * stores and hands them in; this module writes nothing.
 *
 * Fail-safe: an empty working set plans nothing; a mirror or an excluded
 * document never enters a batch.
 */
import { createHash } from "node:crypto";
import { buildGraph, digestState, isExcluded, resolveTarget } from "../../../kb-index/scripts/lib/kb-core.mjs";

/** The digest of a document's candidate set: the sorted paths, hashed. A judged
 *  document comes back when this changes although its own hash did not. */
function digestOfCandidates(candidates) {
  const paths = candidates.map((candidate) => candidate.path).sort();
  return createHash("sha1").update(paths.join("\n")).digest("hex").slice(0, 16);
}

/** How many entity candidates one document offers: one per shared identifier. */
const ENTITY_CANDIDATE_LIMIT = 5;

/** The lexical candidates a document keeps: boilerplate shared terms do not count, and a
 *  candidate needs two rare shared terms or a score above the floor. */
export const CANDIDATE_MIN_SHARED = 2;
export const CANDIDATE_FLOOR_SCORE = 0.3;

/** Signal headers and generic verbs: shared by every document of a format, never a relation. */
export const BOILERPLATE_TERMS = new Set([
  "задевает", "сделал", "оформить", "проверить", "сигнал", "карточка", "кто", "факт", "тип",
  "signal", "card", "type", "who", "fact", "the", "and", "doc", "docs",
]);

/** The lexical candidates of a document, boilerplate dropped, the weakest refused,
 *  and a target the document already links or declares (`already`) skipped.
 *  `minScore` overrides the floor (`plan --min-score`). */
function lexicalCandidates(suggestions, limit, minScore = CANDIDATE_FLOOR_SCORE, already = new Set()) {
  const kept = [];
  for (const suggestion of Array.isArray(suggestions) ? suggestions : []) {
    if (already.has(suggestion.path)) continue;
    const shared = (suggestion.shared || []).filter((term) => !BOILERPLATE_TERMS.has(term));
    if (shared.length < CANDIDATE_MIN_SHARED && suggestion.score < minScore) continue;
    kept.push({ path: suggestion.path, score: suggestion.score, shared, kind: "lexical" });
  }
  return kept.slice(0, limit);
}

/** The directory of a path; "" for the project root. */
function dirOfPath(path) {
  const cut = path.lastIndexOf("/");
  return cut === -1 ? "" : path.slice(0, cut);
}

/** The targets a document already links or declares: its links, its resolved
 *  relation refs and its typed weave edges. */
function linkedTargets(record) {
  return new Set([
    ...(record.links || []),
    ...(record.refs || []).map((ref) => ref.resolved).filter(Boolean),
    ...(record.weaveEdges || []).map((edge) => edge?.target).filter(Boolean),
  ]);
}

/**
 * The entity candidates of a document: one per shared identifier, with the two lines
 * that prove it — the line the identifier sits on here and in the other document.
 * A target the document already links or declares (`already`) is never offered.
 */
function entityCandidates(path, entities = [], already = new Set()) {
  const out = [];
  for (const entry of Array.isArray(entities) ? entities : []) {
    const mine = (entry.documents || []).find((doc) => doc.path === path);
    if (!mine) continue;
    for (const other of entry.documents || []) {
      if (other.path === path || already.has(other.path)) continue;
      out.push({
        path: other.path,
        score: 1,
        shared: [entry.entity],
        kind: "entity",
        entity: entry.entity,
        entityKind: entry.kind,
        lines: [{ path, line: mine.line }, { path: other.path, line: other.line }],
      });
    }
  }
  return out
    .sort((a, b) => (a.entity < b.entity ? -1 : a.entity > b.entity ? 1 : a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .slice(0, ENTITY_CANDIDATE_LIMIT);
}

/**
 * The structural candidates of a document: the documents that point at it, and —
 * only when `siblings` is on (`plan --siblings`) — its package siblings. A target
 * the document already links or declares is not a candidate. Same-directory
 * siblings stay off by default: offered to every document of a package, they
 * flood the judge with package cliques instead of relations.
 */
function structuralCandidates(record, canonical = [], inbound = {}, { siblings = false, already = linkedTargets(record) } = {}) {
  const dir = dirOfPath(record.path);
  const seen = new Set();
  const out = [];
  const add = (path, why) => {
    if (!path || path === record.path || seen.has(path) || already.has(path)) return;
    seen.add(path);
    out.push({ path, score: 0, shared: [], kind: "structural", why });
  };
  if (siblings) for (const other of canonical) if (dirOfPath(other.path) === dir) add(other.path, "sibling");
  for (const path of inbound.links || []) add(path, "inbound-link");
  for (const ref of inbound.refs || []) add(ref.from, `inbound-${ref.key}`);
  return out;
}

/** The batch bounds: at most this many documents per batch, and the smallest
 *  batch the splitter aims for (a corpus smaller than the minimum is one batch). */
export const BATCH_MAX = 20;
export const BATCH_MIN = 10;

/** The priority bands, lowest first. */
const PRIORITY_ORDER = { orphan: 0, hub: 1, "no-digest": 2, rest: 3 };

/** The canonical documents the planner may see. */
function canonicalOf(records, config) {
  return records.filter((record) => !record.mirrorOf && !isExcluded(record.path, config));
}

/** The decision entries by path, from a map, an array, or a plain object. */
function decisionMap(decisions) {
  if (!decisions) return new Map();
  if (decisions instanceof Map) return decisions;
  if (Array.isArray(decisions)) return new Map(decisions.map((entry) => [entry.path, entry]));
  return new Map(Object.entries(decisions));
}

/** Split the ordered documents into balanced batches: at most BATCH_MAX each,
 *  at least BATCH_MIN unless the whole set is smaller than one batch. */
function splitBatches(ordered) {
  if (!ordered.length) return [];
  if (ordered.length <= BATCH_MAX) return [ordered];
  let count = Math.ceil(ordered.length / BATCH_MAX);
  // Balance: with `count` batches the smallest may fall below BATCH_MIN when the
  // total sits just over a multiple of BATCH_MAX — fewer batches would exceed
  // the maximum, so the remainder rides in the last batch.
  const batches = Array.from({ length: count }, () => []);
  const base = Math.floor(ordered.length / count);
  let extra = ordered.length % count;
  let cursor = 0;
  for (const batch of batches) {
    const size = base + (extra > 0 ? 1 : 0);
    if (extra > 0) extra--;
    batch.push(...ordered.slice(cursor, cursor + size));
    cursor += size;
  }
  return batches;
}

/**
 * Plans the waves.
 *
 * @param {{ records?: object[],
 *   suggestions?: Array<{ path: string, suggestions: Array<{ path: string, score: number, shared: string[] }> }>,
 *   decisions?: Map<string, object> | object[] | Record<string, object>,
 *   entities?: Array<{ entity: string, kind: string, documents: Array<{ path: string, line: number }> }>,
 *   config?: object, limit?: number, prefix?: string, minScore?: number, siblings?: boolean }} input
 *   `entities` is the identifier map `.kbindex/entities.json` holds: it adds the
 *   "shares entity X" candidates beside the lexical ones. `minScore` overrides the
 *   lexical floor; `siblings` offers same-directory documents as candidates.
 * @returns {{ documents: number, total: number, batches: Array<{ index: number,
 *   documents: Array<{ path: string, priority: string, face: object, digest: string[] | null,
 *     candidates: Array<{ path: string, score: number, shared: string[] }>,
 *     previous?: { wave: number | null, accepted: object[], rejected: object[] },
 *     edges: { links: string[], refs: Array<{ key: string, resolved: string }>, mentions: string[] } }> }> }}
 */
export function planWaves({
  records = [],
  suggestions = [],
  decisions = undefined,
  entities = [],
  config = {},
  limit,
  prefix = "",
  minScore = CANDIDATE_FLOOR_SCORE,
  siblings = false,
  candidates: candidateLimit = 5,
} = {}) {
  const canonical = canonicalOf(records, config);
  const graph = buildGraph(records, { canonical: true });

  const inDegree = new Map();
  for (const edge of graph.edges) {
    if (edge.kind === "mention") continue; // a mention says nothing about value
    inDegree.set(edge.to, (inDegree.get(edge.to) || 0) + 1);
  }

  const decisionEntries = decisionMap(decisions);
  const byPath = new Map(records.map((record) => [record.path, record]));
  /** The face a candidate carries, so a rejection costs no file read. */
  const faceOf = (path) => {
    const target = byPath.get(path);
    return {
      title: (target && target.title) || "",
      gist: (target && target.gist) || "",
      anchor: target && target.anchor ? { heading: target.anchor.heading, line: target.anchor.line } : null,
      docType: (target && target.docType) || "",
      status: (target && target.status) || "",
    };
  };
  // What points at a document: the corpus's own edges and the ledger's decisions,
  // so a hub judged later is not blind to the documents already aiming at it.
  const inboundOf = new Map();
  const bucketOf = (path) => {
    if (!inboundOf.has(path)) inboundOf.set(path, { links: [], refs: [], mentions: [], ledger: [] });
    return inboundOf.get(path);
  };
  for (const edge of graph.edges) {
    const bucket = bucketOf(edge.to);
    if (edge.kind === "link") bucket.links.push(edge.from);
    else if (edge.kind === "ref") bucket.refs.push({ key: edge.key, from: edge.from });
    else if (edge.kind === "mention") bucket.mentions.push(edge.from);
  }
  for (const entry of decisionEntries.values()) {
    for (const edge of entry.accepted || []) {
      // A section-anchored target: resolve the token, not the fragment.
      const [token, fragment = ""] = String(edge.target ?? "").split("#");
      const resolved = resolveTarget(records, token);
      if (!resolved.path || resolved.path === entry.path) continue;
      const anchor = String(edge.anchor ?? "").trim() || fragment.trim();
      bucketOf(resolved.path).ledger.push({ from: entry.path, type: edge.type, reason: edge.reason, ...(anchor ? { anchor } : {}) });
    }
  }
  const suggestionEntries = new Map(
    (Array.isArray(suggestions) ? suggestions : []).map((entry) => [entry.path, entry.suggestions || []]),
  );

  // The working set is what the weave has not judged yet: every canonical
  // document without a decision at its current hash, confined to `--prefix` when
  // one is given. The link pass's coverage no longer gates it — a fresh `pass`
  // marks every document processed, which left the planner with nothing to plan.
  const scope = String(prefix ?? "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  const working = [];
  for (const record of canonical) {
    const path = record.path;
    if (scope && path !== scope && !path.startsWith(`${scope}/`)) continue;
    const decided = decisionEntries.get(path);
    const already = linkedTargets(record);
    // A target already linked or declared is never a candidate; the remaining
    // kinds are deduped by path, keeping the first in lexical → entity → structural order.
    const seenPaths = new Set();
    const candidates = [];
    for (const candidate of [
      ...lexicalCandidates(suggestionEntries.get(path) || [], candidateLimit, minScore, already),
      ...entityCandidates(path, entities, already),
      ...structuralCandidates(record, canonical, inboundOf.get(path), { siblings, already }),
    ]) {
      if (!candidate.path || candidate.path === path || already.has(candidate.path) || seenPaths.has(candidate.path)) continue;
      seenPaths.add(candidate.path);
      candidates.push({ ...candidate, face: faceOf(candidate.path) });
    }
    const digest = digestOfCandidates(candidates);
    // A document is planned when it was never judged, when its hash moved, or when
    // the candidates around it changed although the document itself did not.
    let reopen = "never-judged";
    if (decided && decided.hash !== record.hash) reopen = "hash-changed";
    else if (decided && decided.candidateDigest && decided.candidateDigest !== digest) reopen = "candidates-changed";
    else if (decided) continue; // judged at this hash, with the same candidates
    const degree = inDegree.get(path) || 0;
    const priority =
      degree === 0
        ? "orphan"
        : degree >= 2
          ? "hub"
          : digestState(record) === "fresh"
            ? "rest"
            : "no-digest";
    working.push({ record, priority, reopen, digest, candidates });
  }

  const dirOf = (path) => {
    const cut = path.lastIndexOf("/");
    return cut === -1 ? "" : path.slice(0, cut);
  };
  working.sort(
    (a, b) =>
      PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
      (dirOf(a.record.path) < dirOf(b.record.path) ? -1 : dirOf(a.record.path) > dirOf(b.record.path) ? 1 : 0) ||
      (a.record.path < b.record.path ? -1 : a.record.path > b.record.path ? 1 : 0),
  );

  const bounded = Number.isFinite(limit) && limit > 0 ? working.slice(0, Math.floor(limit)) : working;
  const documents = bounded.map(({ record, priority, reopen, digest, candidates }) => {
    const state = digestState(record);
    const facts = Array.isArray(record.digest) && record.digest.length ? record.digest.slice() : null;
    // A document is in the working set because its stored decision is missing or
    // older than its hash — the earlier decision rides along, so a re-judge
    // starts from what was already accepted and rejected.
    const decided = decisionEntries.get(record.path);
    const previous = decided
      ? {
          wave: Number.isInteger(decided.wave) ? decided.wave : null,
          accepted: (decided.accepted || []).map((edge) => ({
            target: edge.target,
            type: edge.type,
            reason: edge.reason,
            ...(edge.anchor ? { anchor: edge.anchor } : {}),
          })),
          rejected: (decided.rejected || []).map((item) => ({ target: item.target, reason: item.reason })),
        }
      : null;
    return {
      path: record.path,
      priority,
      reopen,
      hash: record.hash || "",
      candidateDigest: digest,
      face: {
        id: record.id || "",
        title: record.title || "",
        status: record.status || "",
        docType: record.docType || "",
        gist: record.gist || "",
        anchor: record.anchor || null,
        lastUpdated: record.lastUpdated || "",
      },
      digestState: state,
      // A stale digest still carries its facts on the face — the judge reads them.
      digest: state === "fresh" || state === "stale" ? facts : null,
      candidates,
      ...(previous ? { previous } : {}),
      inbound: (() => {
        const bucket = inboundOf.get(record.path) || { links: [], refs: [], mentions: [], ledger: [] };
        return {
          links: bucket.links.slice().sort(),
          refs: bucket.refs.slice().sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0)),
          mentions: bucket.mentions.slice().sort(),
          ledger: bucket.ledger.slice().sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0)),
        };
      })(),
      edges: {
        links: (record.links || []).slice().sort(),
        refs: (record.refs || [])
          .filter((ref) => ref.resolved)
          .map((ref) => ({ key: ref.key, resolved: ref.resolved })),
        mentions: (record.mentions || []).slice().sort(),
      },
    };
  });

  const batches = splitBatches(documents).map((batch, index) => ({ index: index + 1, documents: batch }));
  return { documents: documents.length, total: working.length, batches };
}
