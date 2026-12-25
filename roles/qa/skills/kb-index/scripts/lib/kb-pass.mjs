/**
 * kb-pass.mjs — the link-pass ledger and the coverage verdict (D10).
 *
 * `pass` records, per canonical document, the hash it was processed at and the
 * proposed targets — paths, hashes and proposals only: no prose, no scores.
 * `coverage` derives the state at read time from the ledger plus the live
 * records and never trusts a stored verdict: an accepted proposal is a typed
 * edge that appeared after the next build, and a mention is never one.
 *
 * Pure: no file system, no git, no process access — the caller reads the index,
 * the sections and the ledger, and writes the ledger through kb-fs. The state of
 * the store (read/write) lives beside the other store readers in kb-fs.mjs.
 *
 * Fail-safe: a missing ledger reads as empty (every document unprocessed); a
 * malformed one is the caller's to discard.
 */
import { buildGraph, isExcluded } from "./kb-core.mjs";

/** The ledger's on-disk contract marker. */
export const LINK_PASS_SCHEMA = 1;

/** The canonical documents the contract covers: no mirror, no excluded stub. */
export function canonicalDocuments(records, config = {}) {
  return records.filter((record) => !record.mirrorOf && !isExcluded(record.path, config));
}

/**
 * Runs one pass: every canonical document gets an entry with its current hash
 * and its sorted proposals; a document whose hash still matches its previous
 * entry is reused without recomputing its proposals.
 *
 * @param {{ records: object[], entries?: Map<string, { path: string, hash: string, proposals: string[] }>,
 *   proposalsOf: (path: string) => string[], config?: object }} input
 * @returns {{ entries: Array<{ path: string, hash: string, proposals: string[] }>, computed: number, reused: number }}
 */
export function recordPass({ records = [], entries = new Map(), proposalsOf = () => [], config = {} } = {}) {
  const previous = entries instanceof Map ? entries : new Map(entries);
  const out = [];
  let computed = 0;
  let reused = 0;

  for (const record of canonicalDocuments(records, config)) {
    const prior = previous.get(record.path);
    if (prior && prior.hash === record.hash && Array.isArray(prior.proposals)) {
      out.push({ path: record.path, hash: record.hash, proposals: prior.proposals.slice() });
      reused++;
      continue;
    }
    const proposals = [...new Set(proposalsOf(record.path) || [])].sort();
    out.push({ path: record.path, hash: record.hash, proposals });
    computed++;
  }

  out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { entries: out, computed, reused };
}

/**
 * The coverage state of the corpus at read time.
 *
 * @param {{ records: object[], entries?: Map<string, { path: string, hash: string, proposals: string[] }>,
 *   config?: object }} input
 * @returns {{ states: { unprocessed: string[], stale: string[], pending: string[],
 *   linked: string[], mentioned: string[], noSuggestions: string[] },
 *   counts: Record<string, number>, documents: number, verdict: "pass" | "fail" }}
 */
export function deriveCoverage({ records = [], entries = new Map(), config = {} } = {}) {
  const ledger = entries instanceof Map ? entries : new Map(entries);
  const canonical = canonicalDocuments(records, config);
  const graph = buildGraph(records, { canonical: true });

  const typed = new Set(); // paths with at least one incoming link or resolved relation
  const mentioned = new Set(); // paths with at least one incoming mention
  for (const edge of graph.edges) {
    if (edge.kind === "mention") mentioned.add(edge.to);
    else typed.add(edge.to);
  }

  const states = { unprocessed: [], stale: [], pending: [], linked: [], mentioned: [], noSuggestions: [] };
  for (const record of canonical) {
    const entry = ledger.get(record.path);
    if (!entry) states.unprocessed.push(record.path);
    else if (entry.hash !== record.hash) states.stale.push(record.path);
    else if (typed.has(record.path)) states.linked.push(record.path);
    // A document only a mention reaches is `mentioned` even when it carries no
    // proposals: the mention is what the reader has, and `noSuggestions` must
    // not hide it (the state a report counts as "reached by a mention").
    else if (mentioned.has(record.path)) states.mentioned.push(record.path);
    else if (!Array.isArray(entry.proposals) || entry.proposals.length === 0) states.noSuggestions.push(record.path);
    else states.pending.push(record.path);
  }

  for (const list of Object.values(states)) list.sort();
  const counts = {
    unprocessed: states.unprocessed.length,
    stale: states.stale.length,
    pending: states.pending.length,
    linked: states.linked.length,
    mentioned: states.mentioned.length,
    noSuggestions: states.noSuggestions.length,
  };
  const verdict = counts.unprocessed === 0 && counts.stale === 0 ? "pass" : "fail";
  return { states, counts, documents: canonical.length, verdict };
}
