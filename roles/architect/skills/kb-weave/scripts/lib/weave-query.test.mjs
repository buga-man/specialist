/**
 * Tests for weave-query.mjs — the read surface of the woven web.
 * Run: node --test skills/kb-weave/scripts/lib/weave-query.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { contextOf, explain, neighborsOf, webEdges } from "./weave-query.mjs";

const records = [
  { path: "docs/signal.md", weaveEdges: [{ target: "docs/checklist.md", type: "related", reason: "the signal names card Ф1", anchor: "" }] },
  { path: "docs/checklist.md", weaveEdges: [] },
  { path: "docs/cutover.md", weaveEdges: [] },
];

const entries = [
  {
    path: "docs/checklist.md",
    wave: 2,
    accepted: [
      {
        target: "docs/cutover.md",
        type: "addresses",
        reason: "phase 0.4 answers the card",
        provenance: "explicit",
        evidence: { path: "docs/checklist.md", line: 12 },
      },
    ],
  },
];

test("query: the web is the committed blocks with the ledger's decisions over them", () => {
  const edges = webEdges({ records, entries });
  assert.deepEqual(edges.map((edge) => [edge.from, edge.to, edge.type, edge.source]), [
    ["docs/checklist.md", "docs/cutover.md", "addresses", "ledger"],
    ["docs/signal.md", "docs/checklist.md", "related", "block"],
  ]);
  assert.equal(edges[0].provenance, "explicit");
  assert.deepEqual(edges[0].evidence, { path: "docs/checklist.md", line: 12 });
  assert.equal(edges[0].wave, 2);
  assert.deepEqual(webEdges({}).length, 0); // an empty corpus answers with an empty web
});

test("query: neighbours go both ways and a type narrows them", () => {
  const edges = webEdges({ records, entries });
  const both = neighborsOf("docs/checklist.md", edges);
  assert.deepEqual(
    both.map((edge) => [edge.dir, edge.type, edge.dir === "out" ? edge.to : edge.from]),
    [
      ["out", "addresses", "docs/cutover.md"],
      ["in", "related", "docs/signal.md"],
    ],
  );
  assert.deepEqual(neighborsOf("docs/checklist.md", edges, { type: "related" }).map((edge) => edge.dir), ["in"]);
});

test("query: explain returns the cheapest chain with its labels, and null without one", () => {
  const edges = webEdges({ records, entries });
  assert.deepEqual(
    explain("docs/signal.md", "docs/cutover.md", edges).map((step) => [step.from, step.to, step.type, step.direction]),
    [
      ["docs/signal.md", "docs/checklist.md", "related", "out"],
      ["docs/checklist.md", "docs/cutover.md", "addresses", "out"],
    ],
  );
  assert.deepEqual(explain("docs/signal.md", "docs/signal.md", edges), []);
  assert.equal(explain("docs/signal.md", "docs/nowhere.md", edges), null);
});

test("query: context is a tree that never revisits a document", () => {
  const edges = webEdges({ records, entries });
  const tree = contextOf("docs/signal.md", edges, { depth: 2 });
  assert.equal(tree.path, "docs/signal.md");
  assert.deepEqual(tree.edges.map((edge) => edge.path), ["docs/checklist.md"]);
  assert.deepEqual(tree.children.map((child) => child.path), ["docs/checklist.md"]);
  assert.deepEqual(tree.children[0].edges.map((edge) => edge.path), ["docs/cutover.md"]);
  assert.equal(tree.children[0].children, undefined); // the depth bound
});
