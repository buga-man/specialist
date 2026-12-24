/**
 * weave-query.mjs — the read surface of the woven web (D9).
 *
 * One model, three answers: the typed edges of the web (the committed
 * `## Related` blocks, the ledger's decisions over them), then the neighbours
 * of a document, the cheapest chain between two, and the neighbourhood of one
 * as a tree.
 *
 * Pure: over the index records, the ledger entries and an injected resolver —
 * no file system, no git, no process access. The CLI reads the stores and
 * hands them in; this module writes nothing.
 *
 * Fail-safe: an empty ledger answers with an empty web, never a throw.
 */

/** The typed edges of the web, sorted: the committed blocks first, the ledger's
 *  decisions over them — the ledger is the one that carries provenance, evidence
 *  and the wave. */
export function webEdges({ records = [], entries = [], resolve = (token) => token } = {}) {
  const byKey = new Map();
  const key = (from, to, type) => `${from}\u0000${to}\u0000${type}`;
  for (const record of records) {
    for (const edge of record.weaveEdges || []) {
      byKey.set(key(record.path, edge.target, edge.type), {
        from: record.path,
        to: edge.target,
        type: edge.type,
        reason: edge.reason || "",
        anchor: edge.anchor || "",
        provenance: "",
        evidence: null,
        wave: null,
        source: "block",
      });
    }
  }
  for (const entry of entries) {
    for (const edge of entry.accepted || []) {
      const to = resolve(edge.target) || String(edge.target ?? "");
      byKey.set(key(entry.path, to, edge.type), {
        from: entry.path,
        to,
        type: edge.type,
        reason: edge.reason || "",
        anchor: edge.anchor || "",
        provenance: edge.provenance || "",
        evidence: edge.evidence || null,
        wave: entry.wave ?? null,
        source: "ledger",
      });
    }
  }
  return [...byKey.values()].sort((a, b) =>
    a.from < b.from ? -1 : a.from > b.from ? 1 : a.to < b.to ? -1 : a.to > b.to ? 1 : a.type < b.type ? -1 : a.type > b.type ? 1 : 0,
  );
}

/** The neighbours of a document: what it points at, then what points at it. */
export function neighborsOf(path, edges = [], { type = "" } = {}) {
  const wanted = String(type ?? "");
  const pick = (dir) =>
    edges
      .filter((edge) => (dir === "out" ? edge.from === path : edge.to === path) && (!wanted || edge.type === wanted))
      .map((edge) => ({ dir, ...edge }));
  return [...pick("out"), ...pick("in")];
}

/**
 * The cheapest chain between two documents, edge labels kept: breadth-first
 * over the undirected web, ties broken by path so the answer is deterministic.
 *
 * @returns {Array<{ from: string, to: string, type: string, reason: string, direction: string }> | null}
 *   null when the web holds no chain between them; `[]` when they are the same document.
 */
export function explain(from, to, edges = []) {
  if (from === to) return [];
  const adjacency = new Map();
  const add = (node, other, edge) => {
    if (!adjacency.has(node)) adjacency.set(node, []);
    adjacency.get(node).push({ other, edge });
  };
  for (const edge of edges) {
    add(edge.from, edge.to, edge);
    add(edge.to, edge.from, edge);
  }
  for (const list of adjacency.values()) {
    list.sort((a, b) => (a.other < b.other ? -1 : a.other > b.other ? 1 : 0));
  }
  const previous = new Map([[from, null]]);
  const queue = [from];
  while (queue.length) {
    const node = queue.shift();
    if (node === to) break;
    for (const { other, edge } of adjacency.get(node) || []) {
      if (previous.has(other)) continue;
      previous.set(other, { from: node, edge });
      queue.push(other);
    }
  }
  if (!previous.has(to)) return null;
  const steps = [];
  let node = to;
  while (node !== from) {
    const step = previous.get(node);
    steps.unshift({
      from: step.from,
      to: node,
      type: step.edge.type,
      reason: step.edge.reason,
      direction: step.edge.from === step.from ? "out" : "in",
    });
    node = step.from;
  }
  return steps;
}

/**
 * The neighbourhood of a document as a tree: what it points at, then what those
 * point at, never revisiting a document.
 *
 * @param {{ depth?: number }} [options] — how many levels below the seed.
 */
export function contextOf(seed, edges = [], { depth = 2 } = {}) {
  const seen = new Set([seed]);
  const build = (node, level) => {
    const children = edges
      .filter((edge) => edge.from === node)
      .map((edge) => ({ path: edge.to, type: edge.type, reason: edge.reason }))
      .filter((child) => !seen.has(child.path));
    for (const child of children) seen.add(child.path);
    return {
      path: node,
      edges: children,
      ...(level < depth && children.length ? { children: children.map((child) => build(child.path, level + 1)) } : {}),
    };
  };
  return build(seed, 1);
}
