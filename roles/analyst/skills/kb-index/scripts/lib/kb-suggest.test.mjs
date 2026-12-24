/**
 * Tests for kb-suggest.mjs — lexical neighbours from the section term statistics.
 * Run: node --test skills/kb-index/scripts/lib/kb-suggest.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { documentTermMaps, renderSuggestPatch, suggestFor, suggestAll } from "./kb-suggest.mjs";

const stats = (docs) => ({
  schema: 1,
  docs: docs.map(([path, terms]) => ({
    path,
    sections: [{ h: "S", line: 1, terms }],
  })),
});

const TERMS = stats([
  ["docs/a.md", { pallet: 3, dock: 2, warehouse: 1, common: 5 }],
  ["docs/b.md", { pallet: 2, dock: 1, common: 4 }],
  ["docs/c.md", { invoice: 4, tax: 3, common: 5 }],
  ["docs/d.md", { invoice: 2, tax: 1, common: 5 }],
]);

test("suggest: a shared word of four characters or more also matches by its stem", () => {
  const maps = documentTermMaps(
    stats([
      ["docs/a.md", { pallets: 2 }],
      ["docs/b.md", { pallet: 3 }],
      ["docs/c.md", { pallets: 1 }],
      ["docs/d.md", { pallet: 1 }],
    ]),
  );
  const out = suggestFor(maps, "docs/a.md");
  // b and d share no exact term with a — the stem connects them; the order is score, then path.
  assert.deepEqual(out.map((suggestion) => suggestion.path), ["docs/b.md", "docs/c.md", "docs/d.md"]);
  assert.ok(out.every((suggestion) => suggestion.score > 0.08));
});

test("suggest: documents sharing rare terms rank first and carry the shared terms as the reason", () => {
  const maps = documentTermMaps(TERMS);
  const out = suggestFor(maps, "docs/a.md");
  assert.equal(out[0].path, "docs/b.md");
  assert.deepEqual(out[0].shared, ["pallet", "dock"]);
  assert.ok(out[0].score > 0);
  assert.ok(out[0].score <= 1);
});

test("suggest: a document is never suggested to itself", () => {
  const maps = documentTermMaps(TERMS);
  for (const entry of suggestFor(maps, "docs/a.md")) assert.notEqual(entry.path, "docs/a.md");
});

test("suggest: the limit bounds the list and an unknown document answers with nothing", () => {
  const maps = documentTermMaps(TERMS);
  assert.equal(suggestFor(maps, "docs/a.md", { limit: 1 }).length, 1);
  assert.deepEqual(suggestFor(maps, "docs/no-such-doc.md"), []);
});

test("suggest: a term shared by most documents does not make a neighbour", () => {
  // "common" is in every document — the df cut-off strips it, so a document
  // sharing only ubiquitous terms scores nothing.
  const maps = documentTermMaps(
    stats([
      ["docs/a.md", { alpha: 2, common: 9 }],
      ["docs/b.md", { beta: 2, common: 9 }],
      ["docs/c.md", { gamma: 2, common: 9 }],
      ["docs/d.md", { delta: 2, common: 9 }],
    ]),
  );
  assert.deepEqual(suggestFor(maps, "docs/a.md"), []);
});

test("suggest: a term found in one document only cannot be shared and is ignored", () => {
  const maps = documentTermMaps(
    stats([
      ["docs/a.md", { unique: 4, pallet: 2, dock: 1 }],
      ["docs/b.md", { pallet: 2, dock: 1 }],
    ]),
  );
  const out = suggestFor(maps, "docs/a.md");
  assert.equal(out.length, 1);
  assert.ok(!out[0].shared.includes("unique"));
});

test("suggest: the score is a bounded cosine and the reasons are capped", () => {
  const maps = documentTermMaps(TERMS);
  const out = suggestFor(maps, "docs/a.md", { reasonTerms: 1 });
  assert.equal(out[0].shared.length, 1);
  for (const entry of out) {
    assert.ok(entry.score >= 0 && entry.score <= 1);
    assert.ok(entry.shared.length >= 1);
  }
});

test("suggest: --all returns one entry per canonical document sorted by path and writes nothing", () => {
  const maps = documentTermMaps(TERMS);
  const all = suggestAll(maps);
  assert.deepEqual(all.map((entry) => entry.path), ["docs/a.md", "docs/b.md", "docs/c.md", "docs/d.md"]);
  for (const entry of all) {
    assert.ok(Array.isArray(entry.suggestions));
    for (const suggestion of entry.suggestions) assert.notEqual(suggestion.path, entry.path);
  }
});

test("suggest: an empty or missing statistics artifact answers with nothing", () => {
  assert.deepEqual([...documentTermMaps(null).keys()], []);
  assert.deepEqual([...documentTermMaps({ schema: 1, docs: [] }).keys()], []);
  assert.deepEqual(suggestFor(new Map(), "docs/a.md"), []);
  assert.deepEqual(suggestAll(new Map()), []);
});

test("suggest: documents without indexable terms are mapped to an empty term map", () => {
  const maps = documentTermMaps({
    schema: 1,
    docs: [{ path: "docs/empty.md", sections: [{ h: "S", line: 1, terms: {} }] }],
  });
  assert.deepEqual([...maps.get("docs/empty.md").keys()], []);
});

test("suggest: the result carries paths, scores and terms — never document text", () => {
  const maps = documentTermMaps(TERMS);
  const out = suggestFor(maps, "docs/a.md");
  for (const entry of out) {
    assert.deepEqual(Object.keys(entry).sort(), ["path", "score", "shared"]);
    assert.ok(entry.shared.every((term) => typeof term === "string"));
  }
});

test("suggest: the order is deterministic — score desc, then path asc", () => {
  const maps = documentTermMaps(TERMS);
  const first = suggestFor(maps, "docs/d.md");
  const second = suggestFor(maps, "docs/d.md");
  assert.deepEqual(first, second);
  for (let i = 1; i < first.length; i++) {
    const previous = first[i - 1];
    const current = first[i];
    assert.ok(
      previous.score > current.score || (previous.score === current.score && previous.path < current.path),
    );
  }
});

// ---- the emitted patch: a ready block, never a write ----

test("emit: the patch renders a frontmatter block and a ## Related variant, with reasons", () => {
  const patch = renderSuggestPatch({
    path: "docs/a.md",
    suggestions: [
      { path: "docs/b.md", score: 0.43, shared: ["pallet", "dock"] },
      { path: "docs/c.md", score: 0.31, shared: ["invoice"] },
    ],
    idOf: (path) => (path === "docs/b.md" ? "B-1" : ""),
  });
  assert.match(patch, /related: \[B-1, c\]/);
  assert.match(patch, /## Related/);
  assert.match(patch, /\[B-1\]\(b\.md\) — shared: pallet, dock \(score 0\.43\)/);
  assert.match(patch, /\[docs\/c\.md\]\(c\.md\) — shared: invoice/);
  assert.match(patch, /proposal/i); // the block says it is a proposal to paste
  assert.match(patch, /never edits/i);
});

test("emit: an already declared target is not proposed again", () => {
  const patch = renderSuggestPatch({
    path: "docs/a.md",
    suggestions: [
      { path: "docs/b.md", score: 0.43, shared: ["pallet"] },
      { path: "docs/c.md", score: 0.31, shared: ["invoice"] },
    ],
    existing: new Set(["docs/b.md"]),
    idOf: () => "",
  });
  assert.doesNotMatch(patch, /docs\/b\.md/);
  assert.match(patch, /related: \[c\]/);
});

test("emit: nothing to suggest renders null — the CLI prints its own line", () => {
  assert.equal(renderSuggestPatch({ path: "docs/a.md", suggestions: [] }), null);
  assert.equal(renderSuggestPatch({ path: "docs/a.md", suggestions: [{ path: "docs/b.md", score: 0.4, shared: [] }], existing: new Set(["docs/b.md"]) }), null);
});

test("emit: the href is relative to the document's directory and the token is the id or the slug", () => {
  // A pasted block must resolve where it lands: a root-relative href breaks in
  // every subdirectory, and a path token resolves to nothing in the resolver.
  const patch = renderSuggestPatch({
    path: "docs/plans/p.md",
    suggestions: [
      { path: "docs/specs/x.md", score: 0.5, shared: ["pallet"] },
      { path: "README.md", score: 0.4, shared: ["dock"] },
    ],
    idOf: () => "",
  });
  assert.match(patch, /related: \[x, README\]/);
  assert.match(patch, /\[docs\/specs\/x\.md\]\(\.\.\/specs\/x\.md\)/);
  assert.match(patch, /\[README\.md\]\(\.\.\/\.\.\/README\.md\)/);
});
