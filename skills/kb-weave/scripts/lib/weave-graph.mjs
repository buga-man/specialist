/**
 * weave-graph.mjs — the human view of the woven web.
 *
 * A pure renderer over the model the queries answer with: the nodes, the typed
 * edges with their reasons and provenance, and the mode that says which slice of
 * the web to show. No link inference of its own — the picture cannot disagree
 * with the commands — and no timestamp, no random seed: a second render of the
 * same model is byte-identical.
 *
 * The file is one self-contained page: an embedded
 * `<script type="application/json">` payload of the same model (the agent reads
 * the JSON, never the markup), a readable edge list that needs no script, and a
 * small deterministic layout.
 */
import { posix } from "node:path";

/** The directory of a path; "" for the project root. */
function dirOf(path) {
  const cut = String(path ?? "").lastIndexOf("/");
  return cut === -1 ? "" : String(path).slice(0, cut);
}

/** The href of a document from the page's own directory. */
function hrefOf(baseDir, path) {
  const dir = baseDir || ".";
  return dir === "." ? path : posix.relative(dir, path) || path;
}

/**
 * The model of one view.
 *
 * @param {{ edges?: object[], faces?: Map<string, object>, mode?: "corpus" | "ego" | "wave",
 *   seed?: string, depth?: number, wave?: number | null, rejections?: object[], baseDir?: string,
 *   hrefPrefix?: string, stamp?: { wave?: number | null, commit?: string } }} input
 *   `baseDir` is the page's directory relative to the project root; `hrefPrefix`
 *   is the relative path from a page outside the project to the project root,
 *   prefixed to every href so the page's own links still resolve.
 * @returns {{ mode: string, seed: string, depth: number, wave: number | null,
 *   nodes: Array<{ path: string, href: string, title: string, cluster: string }>,
 *   edges: object[], rejections: object[], clusters: Array<{ cluster: string, documents: number }>,
 *   stamp: object }}
 */
export function graphModel({
  edges = [],
  faces = new Map(),
  mode = "corpus",
  seed = "",
  depth = 2,
  wave = null,
  rejections = [],
  baseDir = "",
  hrefPrefix = "",
  stamp = {},
} = {}) {
  const all = Array.isArray(edges) ? edges : [];
  let chosen = all;
  if (mode === "ego" && seed) {
    // The neighbourhood of the seed, both directions, to `depth` hops.
    const seen = new Set([seed]);
    let frontier = [seed];
    for (let level = 0; level < Math.max(1, depth); level++) {
      const next = [];
      for (const node of frontier) {
        for (const edge of all) {
          const other = edge.from === node ? edge.to : edge.to === node ? edge.from : null;
          if (!other || seen.has(other)) continue;
          seen.add(other);
          next.push(other);
        }
      }
      frontier = next;
    }
    chosen = all.filter((edge) => seen.has(edge.from) && seen.has(edge.to));
  } else if (mode === "wave" && wave !== null && wave !== undefined) {
    chosen = all.filter((edge) => edge.wave === wave);
  }

  const paths = new Set();
  for (const edge of chosen) {
    paths.add(edge.from);
    paths.add(edge.to);
  }
  if (mode === "ego" && seed) paths.add(seed);
  const nodes = [...paths].sort().map((path) => {
    const face = faces.get(path) || {};
    return {
      path,
      href: hrefPrefix ? posix.join(hrefPrefix, path) : hrefOf(baseDir, path),
      title: String(face.title || face.id || ""),
      cluster: dirOf(path) || ".",
    };
  });
  const clusters = new Map();
  for (const node of nodes) clusters.set(node.cluster, (clusters.get(node.cluster) || 0) + 1);

  return {
    mode,
    seed,
    depth,
    wave: wave ?? null,
    nodes,
    edges: chosen.map((edge) => ({ ...edge })),
    rejections: (Array.isArray(rejections) ? rejections : []).map((item) => ({ ...item })),
    clusters: [...clusters.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([cluster, documents]) => ({ cluster, documents })),
    stamp: { ...stamp },
  };
}

const escape = (text) =>
  String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * The page: one self-contained HTML file over the model.
 *
 * @param {object} model — a `graphModel` output.
 * @param {{ title?: string }} [options]
 * @returns {string} the HTML text.
 */
export function renderGraphHtml(model, { title = "kb-weave — the web" } = {}) {
  const payload = JSON.stringify(model);
  // Node hrefs are already relative to the page's own directory (graphModel took
  // baseDir); the edge list reuses them so source and target link correctly.
  const nodeHrefs = new Map((model.nodes || []).map((node) => [node.path, node.href]));
  const hrefFor = (path) => nodeHrefs.get(path) || hrefOf("", path);
  const edgeRows = model.edges
    .map(
      (edge) =>
        `  <li><span class="t">${escape(edge.type)}</span> <a href="${escape(hrefFor(edge.from))}">${escape(edge.from)}</a> → <a href="${escape(hrefFor(edge.to))}">${escape(edge.to)}</a>` +
        `${edge.provenance ? ` <span class="p">${escape(edge.provenance)}</span>` : ""}${edge.reason ? ` — ${escape(edge.reason)}` : ""}</li>`,
    )
    .join("\n");
  const rejectionRows = model.rejections
    .map((item) => `  <li class="r"><span class="t">rejected</span> ${escape(item.path)} → ${escape(item.target)}${item.reason ? ` — ${escape(item.reason)}` : ""}</li>`)
    .join("\n");
  const clusterRows = model.clusters.map((cluster) => `  <li>${escape(cluster.cluster)} — ${cluster.documents} document(s)</li>`).join("\n");
  const stampLine = [model.stamp.wave !== undefined && model.stamp.wave !== null ? `wave ${model.stamp.wave}` : "", model.stamp.commit ? `commit ${model.stamp.commit}` : ""]
    .filter(Boolean)
    .join(" · ");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; padding: 1.5rem; font: 14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  h1 { font-size: 1.1rem; margin: 0 0 .25rem; }
  p.meta { margin: 0 0 1rem; color: #6b7280; }
  svg { width: 100%; height: 60vh; border: 1px solid #d1d5db; border-radius: 6px; background: #fafafa; }
  .n { fill: #2563eb; }
  .n.seed { fill: #b45309; }
  .e { stroke: #9ca3af; stroke-width: 1; }
  .e.new { stroke: #059669; stroke-width: 2; }
  text { font-size: 10px; fill: #111827; }
  ul { padding-left: 1.2rem; }
  .t { font-family: ui-monospace, monospace; color: #1d4ed8; }
  .p { color: #6b7280; }
  li.r { color: #6b7280; }
</style>
</head>
<body>
<h1>${escape(title)}</h1>
<p class="meta">mode ${escape(model.mode)}${model.seed ? ` · seed ${escape(model.seed)}` : ""}${model.depth ? ` · depth ${model.depth}` : ""} · ${model.nodes.length} document(s), ${model.edges.length} typed edge(s), ${model.rejections.length} rejection(s)${stampLine ? ` · ${escape(stampLine)}` : ""}</p>
<svg id="graph" role="img" aria-label="the woven web"></svg>
<h2>Edges</h2>
<ul id="edges">
${edgeRows || "  <li>(no typed edges)</li>"}
${rejectionRows}
</ul>
<h2>Clusters</h2>
<ul id="clusters">
${clusterRows || "  <li>(no documents)</li>"}
</ul>
<script type="application/json" id="kb-weave-graph">${payload.replace(/</g, "\\u003c")}</script>
<script>
(function () {
  var model = JSON.parse(document.getElementById("kb-weave-graph").textContent);
  var svg = document.getElementById("graph");
  var NS = "http://www.w3.org/2000/svg";
  var W = 900, H = 500, cx = W / 2, cy = H / 2;
  var nodes = model.nodes, index = {};
  // Deterministic layout: the seed (or the first node) in the centre, the rest on a
  // circle by their sorted position — no random seed, so a re-render is identical.
  var order = nodes.slice().sort(function (a, b) { return a.path < b.path ? -1 : a.path > b.path ? 1 : 0; });
  var centre = order.length && model.seed ? order.filter(function (n) { return n.path === model.seed; })[0] : null;
  var ring = order.filter(function (n) { return n !== centre; });
  var radius = Math.min(W, H) / 2 - 60;
  if (centre) index[centre.path] = { x: cx, y: cy };
  ring.forEach(function (node, i) {
    var angle = (2 * Math.PI * i) / Math.max(1, ring.length);
    index[node.path] = { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
  });
  model.edges.forEach(function (edge) {
    var a = index[edge.from], b = index[edge.to];
    if (!a || !b) return;
    var line = document.createElementNS(NS, "line");
    line.setAttribute("x1", a.x); line.setAttribute("y1", a.y);
    line.setAttribute("x2", b.x); line.setAttribute("y2", b.y);
    line.setAttribute("class", model.mode === "wave" ? "e new" : "e");
    var title = document.createElementNS(NS, "title");
    title.textContent = edge.type + (edge.provenance ? " (" + edge.provenance + ")" : "") + (edge.reason ? " — " + edge.reason : "");
    line.appendChild(title);
    svg.appendChild(line);
  });
  order.forEach(function (node) {
    var at = index[node.path];
    var link = document.createElementNS(NS, "a");
    link.setAttribute("href", node.href);
    var circle = document.createElementNS(NS, "circle");
    circle.setAttribute("cx", at.x); circle.setAttribute("cy", at.y);
    circle.setAttribute("r", node === centre ? 9 : 6);
    circle.setAttribute("class", node === centre ? "n seed" : "n");
    var label = document.createElementNS(NS, "text");
    label.setAttribute("x", at.x + 10); label.setAttribute("y", at.y + 4);
    label.textContent = node.title || node.path.split("/").pop();
    link.appendChild(circle);
    link.appendChild(label);
    svg.appendChild(link);
  });
  svg.setAttribute("viewBox", "0 0 " + W + " " + H);
})();
</script>
</body>
</html>
`;
}
