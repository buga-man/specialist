/**
 * kb-export.mjs — the knowledge map as a markdown document.
 *
 * `.kbindex/` ignores itself, so the link knowledge never reaches git; the
 * exported map is the committed artifact a human reads instead of the store,
 * exactly like `docs/skill-index.md`. One pure renderer over the records, the
 * graph and the config — no file system, no git, no process access, and no
 * document prose: paths, counts and kinds only.
 *
 * Determinism is a contract, not a nicety: the committed map is compared
 * byte-for-byte with a fresh in-process render (compliance parity), so the
 * header carries the generating command, the record count, the canonical count
 * and the shape version — never a timestamp and never a git hash.
 *
 * Fail-safe: an empty corpus renders a valid empty map; an item that cannot be
 * computed prints as "(none)" rather than throwing.
 */
import { buildGraph, isExcluded } from "./kb-core.mjs";

/** The header every map opens with. */
const GENERATED_BY = "node skills/kb-index/scripts/kb.mjs export --write";

/** The canonical documents of the corpus: a mirror is a copy, never a document of its own. */
function canonicalOf(records) {
  return records.filter((record) => !record.mirrorOf);
}

/** The hubs with their backlinks: in-degree by kind, ranked by the typed edges. */
function hubsOf(graph) {
  const counts = new Map();
  for (const edge of graph.edges) {
    const entry = counts.get(edge.to) ?? { links: 0, refs: 0, weave: 0, mentions: 0, backlinks: [] };
    if (edge.kind === "link") entry.links += 1;
    else if (edge.kind === "ref") entry.refs += 1;
    else if (edge.kind === "weave") entry.weave += 1;
    else entry.mentions += 1;
    entry.backlinks.push({ from: edge.from, kind: edge.kind, key: edge.key });
    counts.set(edge.to, entry);
  }
  return [...counts.entries()]
    .filter(([, entry]) => entry.links + entry.refs + entry.weave > 0)
    .sort(
      (a, b) =>
        b[1].links + b[1].refs + b[1].weave - (a[1].links + a[1].refs + a[1].weave) ||
        (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0),
    )
    .map(([path, entry]) => ({
      path,
      links: entry.links,
      refs: entry.refs,
      weave: entry.weave,
      mentions: entry.mentions,
      backlinks: entry.backlinks
        .slice()
        .sort((a, b) =>
          a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.from < b.from ? -1 : a.from > b.from ? 1 : 0,
        ),
    }));
}

/**
 * The knowledge map.
 *
 * @param {{ records: object[], brokenLinks?: Array<{ path: string, target: string }>,
 *   shapeVersion?: number, hubLimit?: number, config?: object }} input
 *   `config` — the index configuration: an excluded document is outside the
 *   contract (no body, no terms) and is left out of the map, so the generated
 *   map never indexes itself.
 * @returns {string} the markdown document, ending in a newline.
 */
export function renderKnowledgeMap({ records = [], brokenLinks = [], shapeVersion = 0, hubLimit = 20, config = {} } = {}) {
  const recordsInMap = records.filter((record) => !isExcluded(record.path, config));
  const canonical = canonicalOf(recordsInMap);
  const canonicalPaths = new Set(canonical.map((record) => record.path));
  const builtGraph = buildGraph(recordsInMap, { canonical: true });
  // An edge whose endpoints are not canonical documents of the map — an excluded
  // document named by a mention, a path outside the corpus — is not counted and
  // earns no hub.
  const graph = {
    ...builtGraph,
    edges: builtGraph.edges.filter(
      (edge) => canonicalPaths.has(edge.from) && canonicalPaths.has(edge.to),
    ),
  };
  const hubs = hubsOf(graph).slice(0, hubLimit);

  const edgeCounts = { link: 0, mention: 0, ref: 0, weave: 0 };
  for (const edge of graph.edges) edgeCounts[edge.kind] = (edgeCounts[edge.kind] || 0) + 1;

  const referenced = new Set();
  const mentioned = new Set();
  for (const edge of graph.edges) {
    if (edge.kind === "mention") mentioned.add(edge.to);
    else referenced.add(edge.to);
  }
  const orphans = canonical
    .filter((record) => !referenced.has(record.path))
    .map((record) => record.path)
    .sort();
  const weakOrphans = orphans.filter((path) => mentioned.has(path));

  const mirrors = new Map();
  for (const record of recordsInMap) {
    if (!record.mirrorOf) continue;
    if (!mirrors.has(record.mirrorOf)) mirrors.set(record.mirrorOf, []);
    mirrors.get(record.mirrorOf).push(record.path);
  }
  const mirrorGroups = [...mirrors.entries()]
    .map(([canonicalPath, copies]) => ({ canonical: canonicalPath, copies: copies.slice().sort() }))
    .sort((a, b) => (a.canonical < b.canonical ? -1 : a.canonical > b.canonical ? 1 : 0));

  const byDirectory = new Map();
  for (const record of canonical) {
    const cut = record.path.lastIndexOf("/");
    const dir = cut === -1 ? "" : record.path.slice(0, cut);
    if (!byDirectory.has(dir)) byDirectory.set(dir, []);
    byDirectory.get(dir).push(record.path);
  }
  const directories = [...byDirectory.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const lines = [];
  lines.push("<!-- generated by kb.mjs export — do not edit -->");
  lines.push("");
  lines.push("# Knowledge map");
  lines.push("");
  lines.push(`Generated by \`${GENERATED_BY}\` — do not edit: rerun the command instead.`);
  lines.push(
    `Index state: ${recordsInMap.length} records, ${canonical.length} canonical documents, shape ${shapeVersion}.`,
  );
  lines.push("");

  lines.push("## Edges");
  lines.push("");
  const typedTotal = edgeCounts.link + edgeCounts.ref + edgeCounts.weave;
  lines.push(
    `Edges over canonical documents: ${graph.edges.length} — typed ${typedTotal} (link ${edgeCounts.link}, relation ${edgeCounts.ref}${edgeCounts.weave ? `, weave ${edgeCounts.weave}` : ""}), mentions ${edgeCounts.mention} (a mention is not a typed edge and never links a document).`,
  );
  lines.push("");

  lines.push("## Documents by directory");
  lines.push("");
  if (!directories.length) lines.push("(none)");
  for (const dir of directories) {
    lines.push(`### ${dir || "."}`);
    for (const path of byDirectory.get(dir).sort()) lines.push(`- ${path}`);
    lines.push("");
  }

  lines.push("## Hubs");
  lines.push("");
  if (!hubs.length) lines.push("(none)");
  for (const hub of hubs) {
    lines.push(
      `- ${hub.path} — ${hub.links} link in, ${hub.refs} relation in${hub.weave ? `, ${hub.weave} weave in` : ""}, ${hub.mentions} mention in`,
    );
    for (const backlink of hub.backlinks) {
      const key = backlink.kind === "ref" ? `:${backlink.key}` : "";
      lines.push(`  - ← ${backlink.from} (${backlink.kind}${key})`);
    }
  }
  lines.push("");

  lines.push("## Orphans");
  lines.push("");
  lines.push(`Strict orphans (nothing links to them or names them in a relation): ${orphans.length}`);
  if (!orphans.length) lines.push("(none)");
  for (const path of orphans.filter((p) => !weakOrphans.includes(p))) lines.push(`- ${path}`);
  lines.push("");
  lines.push(`Weak orphans (strict orphans that only a mention reaches): ${weakOrphans.length}`);
  if (!weakOrphans.length) lines.push("(none)");
  for (const path of weakOrphans) lines.push(`- ${path}`);
  lines.push("");

  lines.push("## Broken links");
  lines.push("");
  // One line per canonical document: a mirror repeats its source's dead links.
  const sortedBroken = brokenLinks
    .filter((entry) => canonicalPaths.has(entry.path))
    .slice()
    .sort((a, b) =>
      a.path < b.path ? -1 : a.path > b.path ? 1 : a.target < b.target ? -1 : a.target > b.target ? 1 : 0,
    );
  if (!sortedBroken.length) lines.push("(none)");
  for (const entry of sortedBroken) lines.push(`- ${entry.path} → ${entry.target}`);
  lines.push("");

  lines.push("## Mirror groups");
  lines.push("");
  lines.push(
    `Derived copies of a canonical document: ${mirrorGroups.length} group(s), ${recordsInMap.length - canonical.length} mirror record(s).`,
  );
  if (!mirrorGroups.length) lines.push("(none)");
  for (const group of mirrorGroups) {
    lines.push(`- ${group.canonical} ← ${group.copies.join(", ")}`);
  }
  lines.push("");

  return `${lines.join("\n")}`;
}
