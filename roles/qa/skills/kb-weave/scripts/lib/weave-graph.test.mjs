/**
 * Tests for weave-graph.mjs — the human view of the woven web.
 * Run: node --test skills/kb-weave/scripts/lib/weave-graph.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { graphModel, renderGraphHtml } from "./weave-graph.mjs";

const edges = [
  { from: "docs/signal.md", to: "docs/checklist.md", type: "related", reason: "the signal names the card", provenance: "identifier", wave: 1 },
  { from: "docs/checklist.md", to: "docs/cutover.md", type: "addresses", reason: "phase 0.4 answers it", provenance: "explicit", wave: 2 },
];
const faces = new Map([
  ["docs/signal.md", { title: "Signal", id: "SIG-1" }],
  ["docs/checklist.md", { title: "Checklist", id: "CHK-1" }],
  ["docs/cutover.md", { title: "Cutover", id: "CUT-1" }],
]);

test("graph: the corpus model carries every document, its cluster and the href from the page", () => {
  const model = graphModel({ edges, faces, baseDir: "docs" });
  assert.equal(model.mode, "corpus");
  assert.deepEqual(model.nodes.map((node) => [node.path, node.href, node.cluster]), [
    ["docs/checklist.md", "checklist.md", "docs"],
    ["docs/cutover.md", "cutover.md", "docs"],
    ["docs/signal.md", "signal.md", "docs"],
  ]);
  assert.deepEqual(model.clusters, [{ cluster: "docs", documents: 3 }]);
});

test("graph: the ego model is the neighbourhood to the depth, the wave model only that wave", () => {
  const ego = graphModel({ edges, faces, mode: "ego", seed: "docs/signal.md", depth: 1 });
  assert.deepEqual(ego.nodes.map((node) => node.path), ["docs/checklist.md", "docs/signal.md"]);
  const deep = graphModel({ edges, faces, mode: "ego", seed: "docs/signal.md", depth: 2 });
  assert.equal(deep.nodes.length, 3);
  const wave = graphModel({
    edges,
    faces,
    mode: "wave",
    wave: 2,
    rejections: [{ path: "docs/checklist.md", target: "docs/x.md", reason: "noise" }],
  });
  assert.deepEqual(wave.edges.map((edge) => edge.type), ["addresses"]);
  assert.equal(wave.rejections.length, 1);
});

test("graph: the page is self-contained, embeds the payload and renders byte-identically", () => {
  const build = () =>
    renderGraphHtml(graphModel({ edges, faces, mode: "wave", wave: 2, stamp: { wave: 2, commit: "abc1234" } }), {
      title: "kb-weave — wave",
    });
  const html = build();
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /<script type="application\/json" id="kb-weave-graph">/);
  assert.match(html, /phase 0\.4 answers it/);
  assert.match(html, /commit abc1234/);
  assert.equal(build(), html); // no timestamp, no random seed
});

test("graph: the edge list links the source to the source and the target to the target, relative to the page directory", () => {
  const html = renderGraphHtml(graphModel({ edges, faces, baseDir: "docs" }));
  assert.match(html, /<a href="signal\.md">docs\/signal\.md<\/a> → <a href="checklist\.md">docs\/checklist\.md<\/a>/);
  assert.match(html, /<a href="checklist\.md">docs\/checklist\.md<\/a> → <a href="cutover\.md">docs\/cutover\.md<\/a>/);
  assert.ok(!html.includes("docs/docs/"));
});

test("graph: a page outside the project prefixes each href with its path to the project root", () => {
  const model = graphModel({ edges, faces, hrefPrefix: "../../proj" });
  assert.deepEqual(model.nodes.map((node) => [node.path, node.href]), [
    ["docs/checklist.md", "../../proj/docs/checklist.md"],
    ["docs/cutover.md", "../../proj/docs/cutover.md"],
    ["docs/signal.md", "../../proj/docs/signal.md"],
  ]);
  const html = renderGraphHtml(model);
  assert.match(html, /<a href="\.\.\/\.\.\/proj\/docs\/signal\.md">docs\/signal\.md<\/a>/);
  assert.ok(!html.includes('href="docs/'));
});
