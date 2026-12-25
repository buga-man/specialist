/**
 * Tests for kb-lint.mjs — the frontmatter contract of new documents.
 * Run: node --test skills/kb-index/scripts/lib/kb-lint.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { lintCorpus } from "./kb-lint.mjs";

const record = (path, extra = {}) => ({
  path,
  id: "",
  gist: "a usable gist",
  links: [],
  refs: [],
  mentions: [],
  ...extra,
});

const doc = (fm, body = "## Section\ntext") => `---\n${fm.join("\n")}\n---\n\n${body}`;

test("lint: a clean document yields no finding", () => {
  const records = [record("docs/a.md", { id: "A-1" })];
  const frontmatter = { "docs/a.md": { id: "A-1" } };
  const bodies = { "docs/a.md": doc(["id: A-1"]) };
  assert.deepEqual(lintCorpus({ records, frontmatter, bodies }), []);
});

test("lint: a document without an id yields one no-id finding", () => {
  const records = [record("docs/a.md")];
  const out = lintCorpus({ records, frontmatter: { "docs/a.md": {} }, bodies: { "docs/a.md": doc([]) } });
  assert.deepEqual(out.map((f) => [f.path, f.rule]), [["docs/a.md", "no-id"]]);
});

test("lint: a duplicate id yields one finding per colliding document", () => {
  const records = [record("docs/a.md", { id: "DUP-1" }), record("docs/b.md", { id: "DUP-1" })];
  const frontmatter = { "docs/a.md": { id: "DUP-1" }, "docs/b.md": { id: "DUP-1" } };
  const bodies = { "docs/a.md": doc(["id: DUP-1"]), "docs/b.md": doc(["id: DUP-1"]) };
  const out = lintCorpus({ records, frontmatter, bodies });
  assert.deepEqual(out.map((f) => [f.path, f.rule]), [
    ["docs/a.md", "duplicate-id"],
    ["docs/b.md", "duplicate-id"],
  ]);
});

test("lint: an empty gist yields one finding", () => {
  const records = [record("docs/a.md", { id: "A-1", gist: "" })];
  const out = lintCorpus({
    records,
    frontmatter: { "docs/a.md": { id: "A-1" } },
    bodies: { "docs/a.md": doc(["id: A-1"]) },
  });
  assert.deepEqual(out.map((f) => [f.path, f.rule]), [["docs/a.md", "empty-gist"]]);
});

test("lint: a hyphenated relation field yields one finding", () => {
  const records = [record("docs/a.md", { id: "A-1", "depends-on": ["B-1"] }), record("docs/b.md", { id: "B-1" })];
  const frontmatter = { "docs/a.md": { id: "A-1", "depends-on": ["B-1"] }, "docs/b.md": { id: "B-1" } };
  const bodies = { "docs/a.md": doc(["id: A-1", "depends-on: [B-1]"]), "docs/b.md": doc(["id: B-1"]) };
  const out = lintCorpus({ records, frontmatter, bodies });
  assert.deepEqual(out.map((f) => [f.path, f.rule]), [["docs/a.md", "hyphenated-relation"]]);
});

test("lint: an unresolvable relation token yields one finding; a free-text token does not", () => {
  const records = [
    record("docs/a.md", {
      id: "A-1",
      related: ["GHOST-9"],
      refs: [{ key: "related", value: "GHOST-9", token: "GHOST-9", resolved: null, candidates: [] }],
    }),
    record("docs/b.md", {
      id: "B-1",
      parent: "see the warehouse guide",
      refs: [],
    }),
  ];
  const frontmatter = { "docs/a.md": { id: "A-1", related: ["GHOST-9"] }, "docs/b.md": { id: "B-1", parent: "see the warehouse guide" } };
  const bodies = { "docs/a.md": doc(["id: A-1", "related: [GHOST-9]"]), "docs/b.md": doc(["id: B-1", "parent: see the warehouse guide"]) };
  const out = lintCorpus({ records, frontmatter, bodies });
  assert.deepEqual(out.map((f) => [f.path, f.rule]), [["docs/a.md", "unresolvable-relation"]]);
});

test("lint: an id only in prose yields one finding, and no no-id finding", () => {
  const body = "# Review\n\n- id: `PROSE-1`\n- date: 2026-12-11\n";
  const records = [record("docs/a.md")];
  const out = lintCorpus({
    records,
    frontmatter: { "docs/a.md": {} },
    bodies: { "docs/a.md": doc([], body) },
  });
  assert.deepEqual(out.map((f) => [f.path, f.rule]), [["docs/a.md", "id-in-prose"]]);
});

test("lint: a dead markdown link yields one finding", () => {
  const records = [record("docs/a.md", { id: "A-1" })];
  const same = doc(["id: A-1"], "## S\nsee [gone](missing.md)");
  const out = lintCorpus({
    records,
    frontmatter: { "docs/a.md": { id: "A-1" } },
    bodies: { "docs/a.md": same },
  });
  assert.deepEqual(out.map((f) => [f.path, f.rule]), [["docs/a.md", "dead-link"]]);
  assert.match(out[0].detail, /markdown link target "docs\/missing\.md" is outside the corpus/);
});

test("lint: a scoped lint runs duplicate-id over the corpus pool and reports only the in-scope path", () => {
  const scoped = [record("docs/a.md", { id: "DUP-1" })];
  const corpus = [record("docs/a.md", { id: "DUP-1" }), record("docs/b.md", { id: "DUP-1" })];
  const out = lintCorpus({
    records: scoped,
    corpusRecords: corpus,
    frontmatter: { "docs/a.md": { id: "DUP-1" } },
    bodies: { "docs/a.md": doc(["id: DUP-1"]) },
  });
  assert.deepEqual(out.map((f) => [f.path, f.rule]), [["docs/a.md", "duplicate-id"]]);
});

test("lint: a corpus without frontmatter at all yields findings, not a crash", () => {
  const records = [record("docs/a.md")];
  const out = lintCorpus({ records, frontmatter: {}, bodies: { "docs/a.md": "# A plain document\n\ntext" } });
  assert.ok(Array.isArray(out));
  assert.ok(out.length >= 1);
  assert.ok(out.every((f) => f.rule));
});

test("lint: the findings are deterministic and sorted by path then rule", () => {
  const records = [record("docs/b.md"), record("docs/a.md")];
  const bodies = { "docs/a.md": "# A\n\ntext", "docs/b.md": "# B\n\ntext" };
  const first = lintCorpus({ records, frontmatter: {}, bodies });
  const second = lintCorpus({ records, frontmatter: {}, bodies });
  assert.deepEqual(first, second);
  const paths = first.map((f) => f.path);
  assert.deepEqual(paths, [...paths].sort());
});

// ---- the approved vocabulary: docType and status ----

test("vocabulary: a docType outside the approved list is one finding; an empty list is no constraint", () => {
  const records = [record("docs/a.md", { id: "A-1", docType: "arch-review" })];
  const frontmatter = { "docs/a.md": { id: "A-1", "doc-type": "arch-review" } };
  const bodies = { "docs/a.md": doc(["id: A-1"]) };
  assert.deepEqual(lintCorpus({ records, frontmatter, bodies, docTypes: [] }), []);
  assert.deepEqual(lintCorpus({ records, frontmatter, bodies, docTypes: ["spec", "arch-review"] }), []);
  const out = lintCorpus({ records, frontmatter, bodies, docTypes: ["spec"] });
  assert.deepEqual(out.map((f) => [f.path, f.rule]), [["docs/a.md", "unknown-doc-type"]]);
});

test("vocabulary: a status outside the approved list is one finding; empty list silent", () => {
  const records = [record("docs/a.md", { id: "A-1", status: "findings — walk 3" })];
  const frontmatter = { "docs/a.md": { id: "A-1", status: "findings — walk 3" } };
  const bodies = { "docs/a.md": doc(["id: A-1"]) };
  assert.deepEqual(lintCorpus({ records, frontmatter, bodies, statuses: [] }), []);
  assert.deepEqual(lintCorpus({ records, frontmatter, bodies, statuses: ["draft", "approved"] }).map((f) => f.rule), [
    "unknown-status",
  ]);
  assert.deepEqual(lintCorpus({ records, frontmatter, bodies, statuses: ["draft", "findings — walk 3"] }), []);
});

test("vocabulary: a document without a docType or a status is not a finding", () => {
  const records = [record("docs/a.md", { id: "A-1", docType: "", status: "" })];
  const out = lintCorpus({
    records,
    frontmatter: { "docs/a.md": { id: "A-1" } },
    bodies: { "docs/a.md": doc(["id: A-1"]) },
    docTypes: ["spec"],
    statuses: ["draft"],
  });
  assert.deepEqual(out, []);
});

test("lint: an id-shaped relation token that resolves to nothing is reported from the raw field", () => {
  const records = [
    record("docs/a.md", { id: "A-1", related: ["GHOST-9"], refs: [] }),
    record("docs/b.md", { id: "B-1", parent: "see the warehouse guide", refs: [] }),
  ];
  const frontmatter = {
    "docs/a.md": { id: "A-1", related: ["GHOST-9"] },
    "docs/b.md": { id: "B-1", parent: "see the warehouse guide" },
  };
  const bodies = {
    "docs/a.md": doc(["id: A-1", "related: [GHOST-9]"]),
    "docs/b.md": doc(["id: B-1", "parent: see the warehouse guide"]),
  };
  const out = lintCorpus({ records, frontmatter, bodies });
  assert.deepEqual(out.map((finding) => [finding.path, finding.rule]), [["docs/a.md", "unresolvable-relation"]]);
  assert.match(out[0].detail, /resolves to no document/);
});

test("lint: an ambiguous relation token says it matches several documents", () => {
  const records = [
    record("x/a.md", { id: "DUP-1" }),
    record("y/b.md", { id: "DUP-1" }),
    record("docs/c.md", {
      id: "C-1",
      related: ["DUP-1"],
      refs: [{ key: "related", value: "DUP-1", token: "DUP-1", resolved: null, candidates: ["x/a.md", "y/b.md"] }],
    }),
  ];
  const out = lintCorpus({ records, frontmatter: {}, bodies: {} });
  assert.deepEqual(out.map((finding) => [finding.path, finding.rule]), [["docs/c.md", "unresolvable-relation"]]);
  assert.match(out[0].detail, /matches several documents: x\/a\.md, y\/b\.md/);
});
