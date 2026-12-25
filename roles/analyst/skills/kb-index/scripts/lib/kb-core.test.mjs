/**
 * Tests for kb-core.mjs — the core of the kb-index skill.
 * Run: node --test skills/kb-index/scripts/lib/kb-core.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildGraph,
  canonicalPath,
  buildMaps,
  buildRecord,
  buildSections,
  chainFindings,
  comparableState,
  compareIndex,
  computeHash,
  classifyCycle,
  dependencyCycles,
  duplicateIds,
  driftStamps,
  digestIssues,
  digestState,
  DIGEST_LIMITS,
  didYouMean,
  decodePath,
  DRAFT_STALE_DAYS,
  extractAnchor,
  extractGist,
  brokenLinks,
  hubDocuments,
  INDEX_SHAPE_VERSION,
  extractLinks,
  extractSections,
  freshnessFindings,
  isExcluded,
  parseDigest,
  parseFrontmatter,
  parseWeaveRegion,
  fallbackAnchor,
  leadingTitle,
  parseLeadingBlock,
  planClosureFindings,
  planCitedPaths,
  relatedOf,
  RELATION_FIELDS,
  renderMap,
  resolveRefs,
  relationFieldFindings,
  resolveTarget,
  searchIndex,
  searchWithBody,
  selectPaths,
  sectionTerms,
  shortestPath,
  statusChainFindings,
  snippetOf,
  switchLayout,
  unresolvedRelationTokens,
} from "./kb-core.mjs";

test("weave: the marked Related region parses into typed edges; a hand-written one does not", () => {
  const body = [
    "## S", "text", "",
    "<!-- kb-weave:related -->", "## Related", "",
    "- related: [B-1](b.md) — shared pallet terms",
    "  - evidence: docs/b.md:12",
    "- depends_on: [b](sub/b.md#0-4) — waits for the spec",
    "- related: [spaced](<space dir/x.md>) — a path with a space",
    "<!-- /kb-weave:related -->", "",
    "## Related", "", "- [c](c.md) — hand written", "",
  ].join("\n");
  const known = new Set(["docs/a.md", "docs/b.md", "docs/sub/b.md", "docs/space dir/x.md", "docs/c.md"]);
  const edges = parseWeaveRegion(body, "docs/a.md", known);
  assert.deepEqual(edges, [
    { target: "docs/b.md", type: "related", reason: "shared pallet terms", anchor: "" },
    { target: "docs/sub/b.md", type: "depends_on", reason: "waits for the spec", anchor: "0-4" },
    { target: "docs/space dir/x.md", type: "related", reason: "a path with a space", anchor: "" },
  ]);
  // The nested evidence bullet is skipped: an edge carries the four contract fields only.
  for (const edge of edges) {
    assert.deepEqual(Object.keys(edge).sort(), ["anchor", "reason", "target", "type"]);
    assert.equal("evidence" in edge, false);
  }
  assert.deepEqual(parseWeaveRegion(body, "docs/a.md", new Set(["docs/a.md"])), []); // an unknown target is dropped
  const fenced = ["## S", "", "```md", "<!-- kb-weave:related -->", "- related: [b](b.md) — example", "<!-- /kb-weave:related -->", "```", ""].join("\n");
  assert.deepEqual(parseWeaveRegion(fenced, "docs/a.md", known), []); // a marker inside a fence is an example

  const record = buildRecord({ path: "docs/a.md", content: `---\nid: A-1\n---\n\n${body}`, knownPaths: known, mtime: 1 });
  assert.equal(record.weaveEdges.length, 3);
  assert.equal(record.weaveEdges.some((edge) => "evidence" in edge), false);
  const graph = buildGraph([record, { path: "docs/b.md", id: "B-1", links: [], refs: [], mentions: [] }]);
  assert.deepEqual(graph.edges.filter((edge) => edge.kind === "weave").map((edge) => edge.key), ["related", "depends_on", "related"]);
});

test("anchor: a body without a ## section falls back to its first heading, then to a leading key: value block", () => {
  assert.deepEqual(fallbackAnchor("# Сигнал Ф1\n\nтекст\n"), { heading: "Сигнал Ф1", line: 1, chars: 0 });
  const block = "тип: сигнал\nкарточка: Ф1-RB-01\nкто: команда\nфакт: что случилось\n";
  assert.deepEqual(parseLeadingBlock(block), {
    fields: { тип: "сигнал", карточка: "Ф1-RB-01", кто: "команда", факт: "что случилось" },
    line: 1,
  });
  assert.deepEqual(fallbackAnchor(block), { heading: "сигнал", line: 1, chars: 0 });
  assert.equal(fallbackAnchor("просто текст\n"), null); // a single line is prose, not a block
  assert.equal(parseLeadingBlock("одна строка: без блока\n"), null);
  assert.equal(leadingTitle("# Заголовок\n"), "Заголовок");
  assert.equal(leadingTitle(block), "сигнал");

  const record = buildRecord({ path: "docs/a.md", content: block, knownPaths: new Set(["docs/a.md"]), mtime: 1 });
  assert.equal(record.title, "сигнал");
  assert.deepEqual(record.anchor, { heading: "сигнал", line: 1, chars: 0 });
});

test("frontmatter: flat scalars, quotes are stripped", () => {
  const r = parseFrontmatter(
    ["---", "id: SPEC-001", 'title: "Data loading"', "status: draft", "---", "", "body"].join("\n"),
  );
  assert.equal(r.data.id, "SPEC-001");
  assert.equal(r.data.title, "Data loading");
  assert.equal(r.data.status, "draft");
  assert.equal(r.body, "\nbody");
  assert.equal(r.bodyStartLine, 6);
});

test("frontmatter: inline list and block list", () => {
  const r = parseFrontmatter(
    ["---", "children: [SPEC-002, SPEC-003]", "br:", "  - REQ-001", "  - REQ-002", "---", "body"].join("\n"),
  );
  assert.deepEqual(r.data.children, ["SPEC-002", "SPEC-003"]);
  assert.deepEqual(r.data.br, ["REQ-001", "REQ-002"]);
});

test("frontmatter: nested map and block scalar", () => {
  const r = parseFrontmatter(
    ["---", "coverage:", "  code: full", "  tests: none", "note: |", "  line one", "  line two", "---", "body"].join("\n"),
  );
  assert.deepEqual(r.data.coverage, { code: "full", tests: "none" });
  assert.equal(r.data.note, "line one\nline two");
});

test("frontmatter: without frontmatter the body stays intact", () => {
  const r = parseFrontmatter("# just text\n");
  assert.deepEqual(r.data, {});
  assert.equal(r.body, "# just text\n");
  assert.equal(r.bodyStartLine, 1);
});

test("frontmatter: an unclosed block — the body stays intact", () => {
  const r = parseFrontmatter("---\nid: X\nnever closed\n");
  assert.deepEqual(r.data, {});
  assert.equal(r.body, "---\nid: X\nnever closed\n");
});

test("gist: description takes priority over the body", () => {
  assert.equal(extractGist("body", { description: "From description" }), "From description");
  assert.equal(extractGist("body", { summary: "From summary" }), "From summary");
});

test("gist: a quote, a table and a table of contents are skipped", () => {
  const body = [
    "> a quote with a link",
    "",
    "| a | b |",
    "",
    "- item one",
    "- item two",
    "- item three",
    "",
    "A meaningful first paragraph.",
  ].join("\n");
  assert.equal(extractGist(body, {}), "A meaningful first paragraph.");
});

test("gist: no prose — empty", () => {
  assert.equal(extractGist("> only a quote\n\n| a |\n", {}), "");
  assert.equal(extractGist("", {}), "");
});

test("gist: a two-item list is taken as text", () => {
  assert.equal(extractGist("- step one\n- step two\n", {}), "- step one - step two");
});

test("gist: text inside a code block does not become the gist", () => {
  const body = ["```python", "x = 1", "", "y = 2", "```", "", "A real paragraph."].join("\n");
  assert.equal(extractGist(body, {}), "A real paragraph.");
});

test("anchor: the longest own section", () => {
  const body = ["## Short", "few", "", "## Long", "a".repeat(500)].join("\n");
  const a = extractAnchor(body);
  assert.equal(a.heading, "Long");
  assert.equal(a.chars, 500);
  assert.equal(a.line, 4);
});

test("anchor: a nested ### does not hand its text to the parent", () => {
  const body = ["## Parent", "", "### Child", "b".repeat(300)].join("\n");
  const a = extractAnchor(body);
  assert.equal(a.heading, "Child");
  assert.equal(a.chars, 300);
});

test("anchor: no ## or ### sections — null", () => {
  assert.equal(extractAnchor("# Only a heading\n\ntext\n"), null);
});

test("anchor: a heading inside a code block does not count as a section", () => {
  const body = ["```md", "## Not a section", "```", "", "## Section", "text"].join("\n");
  const a = extractAnchor(body);
  assert.equal(a.heading, "Section");
});

test("links: only existing ones, broken ones are dropped", () => {
  const known = new Set(["docs/a.md", "docs/sub/b.md"]);
  const body = "[a](a.md) [b](sub/b.md) [missing](no-such-doc.md) [ext](https://x.example/y.md)";
  assert.deepEqual(extractLinks(body, "docs/x.md", known), ["docs/a.md", "docs/sub/b.md"]);
});

test("links: an upward path is normalized", () => {
  const known = new Set(["docs/a.md"]);
  assert.deepEqual(extractLinks("[a](../a.md)", "docs/sub/x.md", known), ["docs/a.md"]);
});

test("record: mentions are the backticked paths of the body, beside the links", () => {
  const content = ["---", "id: REQ-016", "---", "", "## S", "see `docs/a.md` and [b](sub/b.md)"].join("\n");
  const known = new Set(["docs/a.md", "docs/sub/b.md", "docs/REQ-016.md"]);
  const r = buildRecord({ path: "docs/REQ-016.md", content, knownPaths: known, mtime: 1 });
  assert.deepEqual(r.mentions, ["docs/a.md"]);
  assert.deepEqual(r.links, ["docs/sub/b.md"]);
});

test("record: an excluded document records no mention, like it records no link", () => {
  const content = ["---", "id: REQ-017", "---", "", "## S", "see `docs/a.md`"].join("\n");
  const known = new Set(["docs/a.md", "docs/REQ-017.md"]);
  const r = buildRecord({ path: "docs/REQ-017.md", content, knownPaths: known, mtime: 1, excluded: true });
  assert.deepEqual(r.mentions, []);
  assert.deepEqual(r.links, []);
});

test("record: fields from frontmatter, the gist and an anchor with an absolute line", () => {
  const content = [
    "---", "id: REQ-015", "title: Point", "status: draft", "doc-type: br", "service: qc",
    "parent: REQ-012", "---", "", "# REQ-015", "", "## Section", "section text",
  ].join("\n");
  const r = buildRecord({ path: "docs/REQ-015.md", content, knownPaths: new Set(["docs/REQ-015.md"]), mtime: 42 });
  assert.equal(r.id, "REQ-015");
  assert.equal(r.docType, "br");
  assert.equal(r.service, "qc");
  assert.equal(r.gist, "section text");
  assert.equal(r.anchor.heading, "Section");
  assert.equal(r.anchor.line, 12);
  assert.equal(r.bytes, Buffer.byteLength(content, "utf8"));
  assert.equal(r.mtime, 42);
  assert.match(r.hash, /^[0-9a-f]{40}$/);
});

test("record: a document without frontmatter is not lost", () => {
  const content = "# Without metadata\n\nDocument text.\n";
  const r = buildRecord({ path: "docs/x.md", content, knownPaths: new Set(), mtime: 1 });
  assert.equal(r.id, "");
  assert.equal(r.title, "Without metadata"); // the first heading is the title a body carries
  assert.equal(r.gist, "Document text.");
});

test("resolver: an unambiguous reference is resolved", () => {
  const records = [
    { path: "docs/a.md", id: "REQ-001" },
    { path: "docs/b.md", id: "REQ-002", parent: "REQ-001" },
  ];
  const out = resolveRefs(records, ["parent"]);
  assert.equal(out.resolved, 1);
  assert.equal(out.refs["docs/b.md"][0].resolved, "docs/a.md");
});

test("resolver: an ambiguous reference is not guessed", () => {
  const records = [
    { path: "x/a.md", id: "SPEC-003" },
    { path: "y/b.md", id: "SPEC-003" },
    { path: "docs/c.md", id: "SPEC-009", parent: "SPEC-003" },
  ];
  const out = resolveRefs(records, ["parent"]);
  assert.equal(out.ambiguous, 1);
  assert.equal(out.refs["docs/c.md"][0].resolved, null);
  assert.deepEqual(out.refs["docs/c.md"][0].candidates.sort(), ["x/a.md", "y/b.md"]);
});

test("resolver: same-domain candidate wins over cross-domain duplicates", () => {
  // Two product domains number their ids independently; a bare id in one
  // domain must resolve inside that domain, not stay ambiguous.
  const records = [
    { path: "okk-documentation/context/BR-014-plu-card.md", id: "BR-014" },
    { path: "r&d-documentation/context/BR-014-tasting.md", id: "BR-014" },
    { path: "okk-documentation/req/spec-plu.md", id: "SPEC-1", parent: "BR-014" },
    { path: "r&d-documentation/req/spec-tasting.md", id: "SPEC-2", parent: "BR-014" },
  ];
  const out = resolveRefs(records, ["parent"]);
  assert.equal(out.resolved, 2);
  assert.equal(out.ambiguous, 0);
  assert.equal(out.refs["okk-documentation/req/spec-plu.md"][0].resolved, "okk-documentation/context/BR-014-plu-card.md");
  assert.equal(out.refs["r&d-documentation/req/spec-tasting.md"][0].resolved, "r&d-documentation/context/BR-014-tasting.md");
});

test("resolver: same-directory preference still beats domain scoping", () => {
  const records = [
    { path: "okk-documentation/br/BR-001.md", id: "BR-001" },
    { path: "okk-documentation/req/SPEC-001.md", id: "SPEC-001", parent: "BR-001" },
    { path: "other/BR-001-alt.md", id: "BR-001" },
  ];
  const out = resolveRefs(records, ["parent"]);
  assert.equal(out.resolved, 1);
  assert.equal(out.refs["okk-documentation/req/SPEC-001.md"][0].resolved, "okk-documentation/br/BR-001.md");
});

test("resolver: free text does not count as a reference", () => {
  const records = [
    { path: "docs/a.md", id: "REQ-001" },
    { path: "docs/b.md", id: "REQ-002", parent: "1-AB-06 (core!66, v2)" },
  ];
  const out = resolveRefs(records, ["parent"]);
  assert.equal(out.resolved, 0);
  assert.equal(out.ambiguous, 0);
  // Tokens: "1-AB-06", "core" — free text; "66" is filtered as noise (a bare number)
  // and "v2" is skipped as too short — neither counts as a reference or free text.
  assert.equal(out.freeText, 2);
  assert.deepEqual(out.refs["docs/b.md"], []);
});

test("resolver: a slug resolves when there is no id", () => {
  const records = [
    { path: "docs/REQ-002-report-engine.md", id: "" },
    { path: "docs/b.md", id: "SPEC-1", parent: "REQ-002-report-engine" },
  ];
  const out = resolveRefs(records, ["parent"]);
  assert.equal(out.resolved, 1);
  assert.equal(out.refs["docs/b.md"][0].resolved, "docs/REQ-002-report-engine.md");
});

test("map: a table with id, title, gist and anchor", () => {
  const md = renderMap("docs/req", [
    { path: "docs/req/REQ-001.md", id: "REQ-001", title: "SKU intake", gist: "Complaints from five channels", anchor: { heading: "1. Problem" } },
  ], []);
  assert.match(md, /^# docs\/req\n/);
  assert.match(md, /\| REQ-001 \| SKU intake \| Complaints from five channels \| §1\. Problem \|/);
  assert.match(md, /1 documents/);
});

test("map: subdirectories are listed as links", () => {
  const md = renderMap("docs", [], [{ dir: "docs/req", count: 3 }]);
  assert.match(md, /- \[docs\/req\]\(req\/INDEX\.md\) — 3 documents/);
});

test("map: a directory with a single document gets no map", () => {
  const records = [
    { path: "docs/req/REQ-001.md", id: "REQ-001", title: "A", gist: "g", anchor: null },
    { path: "docs/only/REQ-002.md", id: "REQ-002", title: "B", gist: "g", anchor: null },
  ];
  const maps = buildMaps(records, 120);
  assert.equal(maps.has("docs/only"), false);
  assert.equal(maps.has("docs/req"), false);
  assert.match(maps.get("docs"), /REQ-002/);
});

test("search: all words must be found", () => {
  const records = [
    { path: "a.md", id: "", title: "Inspection SKU", gist: "list of SKU for inspection", anchor: null },
    { path: "b.md", id: "", title: "Inspection", gist: "main venue", anchor: null },
  ];
  const hits = searchIndex(records, "inspection SKU");
  assert.equal(hits.length, 1);
  assert.equal(hits[0].path, "a.md");
});

test("search: morphology finds a word without its last character", () => {
  const records = [
    { path: "a.md", id: "", title: "Boxed goods", gist: "calculation", anchor: null },
  ];
  // "boxes" is not on the face; its stem "boxe" prefixes the title word "boxed".
  assert.equal(searchIndex(records, "boxes").length, 1);
});

test("search: an id weighs more than a title", () => {
  const records = [
    { path: "a.md", id: "REQ-018", title: "Coincidence", gist: "", anchor: null },
    { path: "b.md", id: "", title: "REQ-018 in the title", gist: "", anchor: null },
  ];
  const hits = searchIndex(records, "REQ-018");
  assert.equal(hits[0].path, "a.md");
});

test("comparison: changed, added and missing", () => {
  const index = [
    { path: "a.md", hash: "h1" },
    { path: "b.md", hash: "h2" },
    { path: "d.md", hash: "h4" },
  ];
  const disk = [
    { path: "a.md", hash: "h1" },
    { path: "b.md", hash: "h-CHANGED" },
    { path: "c.md", hash: "h3" },
  ];
  const out = compareIndex(index, disk);
  assert.deepEqual(out.changed, ["b.md"]);
  assert.deepEqual(out.added, ["c.md"]);
  assert.deepEqual(out.missing, ["d.md"]);
});

test("frontmatter: a block scalar with a chomping indicator", () => {
  const folded = parseFrontmatter(["---", "note: >-", "  line one", "  line two", "---", "body"].join("\n"));
  assert.equal(folded.data.note, "line one line two");
  const literal = parseFrontmatter(["---", "note: |-", "  line one", "  line two", "---", "body"].join("\n"));
  assert.equal(literal.data.note, "line one\nline two");
});

test("frontmatter: the document starts with --- but there is no frontmatter", () => {
  const text = "---\nMore text.\n";
  const r = parseFrontmatter(text);
  assert.deepEqual(r.data, {});
  assert.equal(r.body, text);
});

test("record: an excluded document stays without a body", () => {
  const content = ["---", "id: REQ-1", "---", "", "## Section", "secret brief text"].join("\n");
  const r = buildRecord({ path: "docs/reqief.md", content, knownPaths: new Set(), mtime: 1, excluded: true });
  assert.equal(r.id, "REQ-1");
  assert.equal(r.gist, "");
  assert.equal(r.anchor, null);
  assert.deepEqual(r.links, []);
});

test("config: roots and include decide what gets into the index", () => {
  const paths = ["docs/a.md", "wiki/b.md", "other/c.md", "docs/deep/d.md"];
  assert.deepEqual(selectPaths(paths, { roots: ["docs"], include: [] }), ["docs/a.md", "docs/deep/d.md"]);
  assert.deepEqual(selectPaths(paths, { roots: [], include: ["*.md"] }), paths);
  assert.deepEqual(selectPaths(paths, { roots: [], include: ["**/deep/**"] }), ["docs/deep/d.md"]);
});

test("config: exclude marks a path as not body-indexable", () => {
  assert.equal(isExcluded("docs/context/source-briefs/a.md", { exclude: ["**/source-briefs/**"] }), true);
  assert.equal(isExcluded("docs/context/br/a.md", { exclude: ["**/source-briefs/**"] }), false);
  assert.equal(isExcluded("docs/a.md", { exclude: [] }), false);
});

test("comparison view: excluded paths leave both sides — a stub never reads as missing", () => {
  const index = [
    { path: "docs/a.md", hash: "h1" },
    { path: "docs/context/source-briefs/stub.md", hash: "h2" },
  ];
  const config = { exclude: ["**/source-briefs/**"] };
  const view = comparableState(
    index,
    ["docs/a.md", "docs/context/source-briefs/stub.md", "docs/context/source-briefs/new.md"],
    config,
  );
  assert.deepEqual(view, {
    index: [{ path: "docs/a.md", hash: "h1" }],
    corpus: ["docs/a.md"],
  });
  // no exclude configured — the view is the identity
  assert.deepEqual(comparableState(index, ["docs/a.md"], {}), { index, corpus: ["docs/a.md"] });
});

test("map: the row carries the file path", () => {
  const md = renderMap("docs/req", [
    { path: "docs/req/REQ-001.md", id: "REQ-001", title: "SKU intake", gist: "Complaints", anchor: null },
  ], []);
  assert.match(md, /\| docs\/req\/REQ-001\.md \|/);
  assert.match(md, /\| ID \| Title \| Gist \| Anchor \| File \|/);
});

test("map: a single subdirectory is visible in the subdirectory list", () => {
  const records = [
    { path: "docs/req/REQ-001.md", id: "REQ-001", title: "A", gist: "g", anchor: null },
    { path: "docs/only/REQ-002.md", id: "REQ-002", title: "B", gist: "g", anchor: null },
  ];
  const maps = buildMaps(records, 120);
  assert.match(maps.get("docs"), /docs\/only/);
});

test("map: a subdirectory link is relative to its own map", () => {
  const md = renderMap("architecture", [], [{ dir: "architecture/adr", count: 3 }]);
  assert.match(md, /- \[architecture\/adr\]\(adr\/INDEX\.md\) — 3 documents/);
});

test("sections: a heading opens a section, the line is absolute", () => {
  const body = ["## One", "text one", "", "## Two", "text two"].join("\n");
  const sections = extractSections(body, 10);
  assert.deepEqual(
    sections.map((s) => s.heading),
    ["One", "Two"],
  );
  assert.equal(sections[0].line, 10);
  assert.equal(sections[1].line, 13);
  assert.equal(sections[0].text, "text one");
});

test("sections: the prelude before the first heading is a section without a heading", () => {
  const sections = extractSections("intro paragraph\n\n## Section\ntext", 1);
  assert.equal(sections[0].heading, "");
  assert.equal(sections[0].text, "intro paragraph");
  assert.equal(sections[1].heading, "Section");
});

test("sections: a heading inside code does not open a section", () => {
  const body = ["```md", "## Not a section", "```", "", "## Section", "text"].join("\n");
  const sections = extractSections(body, 1);
  assert.deepEqual(
    sections.map((s) => s.heading),
    ["", "Section"],
  );
  assert.match(sections[0].text, /Not a section/);
});

test("sections: a nested heading starts its own section", () => {
  const body = ["## Parent", "intro", "", "### Child", "detail"].join("\n");
  const sections = extractSections(body, 1);
  assert.deepEqual(
    sections.map((s) => s.heading),
    ["Parent", "Child"],
  );
  assert.equal(sections[0].text, "intro");
  assert.equal(sections[1].text, "detail");
});

test("terms: word frequencies, single characters are dropped", () => {
  const terms = sectionTerms("Point inspection on points inspection and a I");
  assert.equal(terms["point"], 1);
  assert.equal(terms["inspection"], 2);
  assert.equal(terms["points"], 1);
  assert.equal(terms["a"], undefined);
});

test("terms: a hyphenated identifier is one word", () => {
  const terms = sectionTerms("see REQ-018 and REQ-018 again");
  assert.equal(terms["req-018"], 2);
});

test("document sections: terms include the heading's words", () => {
  const content = ["# Document", "", "## Inspection", "list of SKU"].join("\n");
  const entry = buildSections("docs/REQ-015.md", content);
  const terms = entry.sections[0].terms;
  assert.equal(terms["inspection"], 1);
  assert.equal(terms["sku"], 1);
  assert.equal(entry.sections[0].line, 3);
});

test("document sections: no indexable sections — null", () => {
  assert.equal(buildSections("docs/x.md", "# Only a heading\n"), null);
  assert.equal(buildSections("docs/x.md", ""), null);
});

test("document sections: a long section is cut at a word boundary", () => {
  const words = Array.from({ length: 4000 }, (_, i) => `word${i}`).join(" ");
  const entry = buildSections("docs/long.md", ["## Long", words].join("\n"));
  const terms = entry.sections[0].terms;
  assert.ok(Object.keys(terms).length < 800);
  assert.ok(terms["word0"]);
  assert.equal(terms["word3999"], undefined);
  // Truncation does not leave a word stump
  assert.ok(Object.keys(terms).every((term) => term === "long" || /^word\d+$/.test(term)));
});

const FACE_RECORDS = [
  { path: "a.md", id: "REQ-001", title: "Inspection", gist: "point of the inspection", anchor: null },
  { path: "b.md", id: "REQ-002", title: "Warehouse", gist: "goods intake", anchor: null },
];

const BODY_STATS = {
  schema: 1,
  docs: [
    {
      path: "a.md",
      sections: [{ h: "Warehouse", line: 5, terms: { warehouse: 2, pallet: 3, goods: 1 } }],
    },
    {
      path: "b.md",
      sections: [{ h: "Intake", line: 3, terms: { warehouse: 1, pallet: 1, goods: 2 } }],
    },
  ],
};

test("body search: the face does not lose its position", () => {
  const { face, body } = searchWithBody(FACE_RECORDS, BODY_STATS, "inspection");
  assert.equal(face.length, 1);
  assert.equal(face[0].path, "a.md");
  assert.equal(body.length, 0);
});

test("body search: a document without a face is found by its section, with that section's anchor", () => {
  const records = [{ path: "b.md", id: "REQ-002", title: "Warehouse", gist: "intake", anchor: null }];
  const stats = {
    schema: 1,
    docs: [
      { path: "b.md", sections: [{ h: "Pallets", line: 7, terms: { pallet: 4, warehouse: 1 } }] },
    ],
  };
  const { face, body } = searchWithBody(records, stats, "pallet");
  assert.equal(face.length, 0);
  assert.equal(body.length, 1);
  assert.equal(body[0].path, "b.md");
  assert.equal(body[0].anchor.heading, "Pallets");
  assert.equal(body[0].anchor.line, 7);
});

test("body search: all words must be found", () => {
  const records = [{ path: "b.md", id: "", title: "", gist: "", anchor: null }];
  const stats = {
    schema: 1,
    docs: [{ path: "b.md", sections: [{ h: "S", line: 1, terms: { pallet: 3 } }] }],
  };
  assert.equal(searchWithBody(records, stats, "pallet warehouse").body.length, 0);
  assert.equal(searchWithBody(records, stats, "pallet").body.length, 1);
});

test("body search: section morphology finds a word without its last character", () => {
  const records = [{ path: "b.md", id: "", title: "", gist: "", anchor: null }];
  const stats = {
    schema: 1,
    docs: [{ path: "b.md", sections: [{ h: "S", line: 1, terms: { boxed: 3 } }] }],
  };
  // "boxes" is absent from the terms; its stem "boxe" prefixes the section word "boxed".
  assert.equal(searchWithBody(records, stats, "boxes").body.length, 1);
});

test("body search: a word on the face replaces a missing section", () => {
  // The warehouse term appears in a section, the intake term only on the face:
  // the document passes through the face, the anchor comes from the best section.
  const records = [{ path: "b.md", id: "", title: "Intake", gist: "", anchor: null }];
  const stats = {
    schema: 1,
    docs: [{ path: "b.md", sections: [{ h: "S", line: 1, terms: { warehouse: 3 } }] }],
  };
  const { body } = searchWithBody(records, stats, "warehouse intake");
  assert.equal(body.length, 1);
});

test("body search: no stats — face only", () => {
  const { face, body } = searchWithBody(FACE_RECORDS, null, "inspection");
  assert.equal(face.length, 1);
  assert.equal(body.length, 0);
});

test("body search: an excluded document does not take part in the body", () => {
  const records = [
    { path: "brief.md", id: "", title: "Brief", gist: "", anchor: null },
    { path: "b.md", id: "", title: "", gist: "", anchor: null },
  ];
  const stats = {
    schema: 1,
    docs: [{ path: "b.md", sections: [{ h: "S", line: 1, terms: { pallet: 2 } }] }],
  };
  const { body } = searchWithBody(records, stats, "pallet");
  assert.equal(body.length, 1);
  assert.equal(body[0].path, "b.md");
});

test("body search: the document with the more frequent term ranks higher", () => {
  const records = [
    { path: "a.md", id: "", title: "", gist: "", anchor: null },
    { path: "b.md", id: "", title: "", gist: "", anchor: null },
  ];
  const stats = {
    schema: 1,
    docs: [
      { path: "a.md", sections: [{ h: "S", line: 1, terms: { inspection: 1, field: 10 } }] },
      { path: "b.md", sections: [{ h: "S", line: 1, terms: { inspection: 5 } }] },
    ],
  };
  const { body } = searchWithBody(records, stats, "inspection");
  assert.equal(body.length, 2);
  assert.equal(body[0].path, "b.md");
});

const GRAPH_RECORDS = [
  { path: "docs/a.md", id: "A", title: "", gist: "", anchor: null, links: ["docs/b.md", "docs/c.md"], refs: [] },
  { path: "docs/b.md", id: "B", title: "", gist: "", anchor: null, links: ["docs/a.md"], refs: [{ key: "parent", value: "A", resolved: "docs/a.md", candidates: [] }] },
  { path: "docs/c.md", id: "C", title: "", gist: "", anchor: null, links: [], refs: [] },
  { path: "docs/d.md", id: "D", title: "", gist: "", anchor: null, links: [], refs: [] },
  { path: "docs/e.md", id: "E", title: "", gist: "", anchor: null, links: ["docs/e.md"], refs: [] },
];

test("graph: relations from links and resolved fields", () => {
  const graph = buildGraph(GRAPH_RECORDS);
  const related = relatedOf("docs/a.md", graph);
  const paths = related.map((n) => n.path);
  assert.deepEqual(paths, ["docs/b.md", "docs/c.md"]);
  const b = related[0];
  assert.equal(b.mutual, true);
  assert.equal(b.relations.length, 3);
  assert.deepEqual(
    b.relations.map((r) => `${r.dir} ${r.key}`),
    ["out link", "in link", "in parent"],
  );
});

test("graph: a self-link is invisible", () => {
  const graph = buildGraph(GRAPH_RECORDS);
  assert.equal(relatedOf("docs/e.md", graph).length, 0);
});

test("graph: an isolated document — empty", () => {
  const graph = buildGraph(GRAPH_RECORDS);
  assert.deepEqual(relatedOf("docs/d.md", graph), []);
});

test("target: an exact path and a path without the extension", () => {
  assert.equal(resolveTarget(GRAPH_RECORDS, "docs/a.md").path, "docs/a.md");
  assert.equal(resolveTarget(GRAPH_RECORDS, "docs/a").path, "docs/a.md");
  assert.equal(resolveTarget(GRAPH_RECORDS, "docs\\a.md").path, "docs/a.md");
});

test("target: a unique id and a unique slug", () => {
  assert.equal(resolveTarget(GRAPH_RECORDS, "B").path, "docs/b.md");
  assert.equal(resolveTarget(GRAPH_RECORDS, "c").path, "docs/c.md");
});

test("target: an ambiguous id is not guessed", () => {
  const records = [
    { path: "x/a.md", id: "SPEC-1", title: "", gist: "", anchor: null },
    { path: "y/b.md", id: "SPEC-1", title: "", gist: "", anchor: null },
  ];
  const out = resolveTarget(records, "SPEC-1");
  assert.equal(out.error, "ambiguous");
  assert.deepEqual(out.candidates, ["x/a.md", "y/b.md"]);
});

test("target: a mirror resolves to the document it mirrors; ids and slugs ignore mirrors", () => {
  const records = [
    { path: "skills/a.md", id: "A-1", title: "", gist: "", anchor: null },
    { path: "roles/dev/skills/a.md", id: "A-1", mirrorOf: "skills/a.md", title: "", gist: "", anchor: null },
    { path: "docs/b.md", id: "", title: "", gist: "", anchor: null },
    { path: "roles/dev/skills/b.md", id: "", mirrorOf: "docs/b.md", title: "", gist: "", anchor: null },
  ];
  assert.equal(resolveTarget(records, "A-1").path, "skills/a.md"); // never ambiguous — the mirror is not a candidate
  assert.equal(resolveTarget(records, "roles/dev/skills/a.md").path, "skills/a.md"); // a mirror path maps to its source
  assert.equal(resolveTarget(records, "b").path, "docs/b.md"); // the slug ignores the mirror
  assert.equal(resolveTarget(records, "no-such-doc").error, "unknown");
});

test("target: an unknown argument — an error without candidates", () => {
  const out = resolveTarget(GRAPH_RECORDS, "no-such-doc");
  assert.equal(out.error, "unknown");
  assert.deepEqual(out.candidates, []);
});

test("path: a direct relation — one step with a direction", () => {
  const graph = buildGraph(GRAPH_RECORDS);
  const steps = shortestPath("docs/a.md", "docs/c.md", graph);
  assert.equal(steps.length, 1);
  assert.equal(steps[0].from, "docs/a.md");
  assert.equal(steps[0].to, "docs/c.md");
  assert.equal(steps[0].edge.key, "link");
});

test("path: two steps through a neighbor", () => {
  const graph = buildGraph(GRAPH_RECORDS);
  const steps = shortestPath("docs/c.md", "docs/b.md", graph);
  assert.equal(steps.length, 2);
  assert.equal(steps[0].from, "docs/c.md");
  assert.equal(steps[0].to, "docs/a.md");
  assert.equal(steps[1].to, "docs/b.md");
});

test("path: the same vertex and a missing chain", () => {
  const graph = buildGraph(GRAPH_RECORDS);
  assert.deepEqual(shortestPath("docs/a.md", "docs/a.md", graph), []);
  assert.equal(shortestPath("docs/a.md", "docs/d.md", graph), null);
  assert.equal(shortestPath("docs/a.md", "missing", graph), null);
});

test("brokenLinks: corpus-external link targets are reported, internal ones are not", () => {
  const known = new Set(["docs/req/REQ-001.md", "docs/br/BR-001.md"]);
  const body = [
    "internal: [req](REQ-001.md)",
    "external: [br](../br/BR-001.md)",
    "broken: [spec](../specs/2026-01-01-topic.md)",
    "anchor and url do not count: [x](REQ-001.md#anchor) [y](https://example.com)",
  ].join("\n");
  assert.deepEqual(brokenLinks(body, "docs/req/REQ-002.md", known), ["docs/specs/2026-01-01-topic.md"]);
  assert.deepEqual(extractLinks(body, "docs/req/REQ-002.md", known), [
    "docs/br/BR-001.md",
    "docs/req/REQ-001.md",
  ]);
  assert.deepEqual(brokenLinks("", "docs/a.md", known), []);
});

test("decodePath: consecutive escapes decode as one UTF-8 sequence, malformed ones stay as written", () => {
  assert.equal(decodePath("docs/%D1%80%D1%83/%D1%84%D0%B0%D0%B9%D0%BB.md"), "docs/ру/файл.md");
  assert.equal(decodePath("docs/with%20space/a.md"), "docs/with space/a.md");
  assert.equal(decodePath("docs/plain.md"), "docs/plain.md");
  assert.equal(decodePath("docs/a%zz.md"), "docs/a%zz.md"); // not a hex escape
  assert.equal(decodePath("docs/lit/a%.md"), "docs/lit/a%.md"); // a lone %
  assert.equal(decodePath("docs/broken/%D0x.md"), "docs/broken/%D0x.md"); // not valid UTF-8
});

test("linkTargets: a percent-escaped target decodes and resolves to the spaced path", () => {
  const known = new Set(["docs/with space/a.md"]);
  const body = "[a](with%20space/a.md)";
  assert.deepEqual(extractLinks(body, "docs/x.md", known), ["docs/with space/a.md"]);
  assert.deepEqual(brokenLinks(body, "docs/x.md", known), []);
});

test("linkTargets: multi-byte escapes decode as one UTF-8 sequence — the Cyrillic path", () => {
  const known = new Set(["docs/ру/файл.md"]);
  const body = "[ф](%D1%80%D1%83/%D1%84%D0%B0%D0%B9%D0%BB.md)";
  assert.deepEqual(extractLinks(body, "docs/x.md", known), ["docs/ру/файл.md"]);
  assert.deepEqual(brokenLinks(body, "docs/x.md", known), []);
});

test("linkTargets: the raw text is tried before the decoded one — a literal %20 name wins", () => {
  const known = new Set(["docs/lit/a%20b.md", "docs/lit/a b.md"]);
  assert.deepEqual(extractLinks("[x](lit/a%20b.md)", "docs/x.md", known), ["docs/lit/a%20b.md"]);
  const literalOnly = new Set(["docs/lit/a%20b.md"]);
  assert.deepEqual(extractLinks("[x](lit/a%20b.md)", "docs/x.md", literalOnly), ["docs/lit/a%20b.md"]);
});

test("linkTargets: an escaped target matching nothing is broken and printed as written", () => {
  const known = new Set(["docs/with space/a.md"]);
  assert.deepEqual(brokenLinks("[a](with%20space/b.md)", "docs/x.md", known), ["docs/with%20space/b.md"]);
});

test("linkTargets: a malformed escape stays as written and throws nothing", () => {
  const known = new Set(["docs/with space/a.md"]);
  assert.deepEqual(brokenLinks("[x](a%zz.md)", "docs/x.md", known), ["docs/a%zz.md"]);
  assert.deepEqual(brokenLinks("[y](lit/a%.md)", "docs/x.md", known), ["docs/lit/a%.md"]);
});

test("freshnessFindings: a draft 31 days old is stale, at 30 it is not", () => {
  assert.equal(DRAFT_STALE_DAYS, 30);
  const draft = (path) => ({ path, status: "draft" });
  const at31 = freshnessFindings([draft("docs/old.md")], new Map([["docs/old.md", "2026-05-01"]]), "2026-06-01");
  assert.deepEqual(at31.staleDrafts, ["docs/old.md"]);
  assert.deepEqual(at31.drifted, []);
  const at30 = freshnessFindings([draft("docs/new.md")], new Map([["docs/new.md", "2026-05-02"]]), "2026-06-01");
  assert.deepEqual(at30.staleDrafts, []);
});

test("freshnessFindings: last-updated one day before the change date is drift, the same day is not", () => {
  const doc = (path, lastUpdated) => ({ path, status: "done", lastUpdated });
  const drifted = freshnessFindings(
    [doc("docs/a.md", "2026-04-30")],
    new Map([["docs/a.md", "2026-05-01"]]),
    "2026-06-01",
  );
  assert.deepEqual(drifted.drifted, ["docs/a.md"]);
  const same = freshnessFindings(
    [doc("docs/b.md", "2026-05-01")],
    new Map([["docs/b.md", "2026-05-01"]]),
    "2026-06-01",
  );
  assert.deepEqual(same.drifted, []);
});

test("freshnessFindings: a record without a change date is in neither list", () => {
  const findings = freshnessFindings([{ path: "docs/x.md", status: "draft" }], new Map(), "2026-06-01");
  assert.deepEqual(findings.staleDrafts, []);
  assert.deepEqual(findings.drifted, []);
});

test("freshnessFindings: a malformed last-updated is never drift", () => {
  const findings = freshnessFindings(
    [{ path: "docs/a.md", status: "done", lastUpdated: "banana" }],
    new Map([["docs/a.md", "2026-05-01"]]),
    "2026-06-01",
  );
  assert.deepEqual(findings.drifted, []);
  const notADate = freshnessFindings(
    [{ path: "docs/b.md", status: "done", lastUpdated: "2026-99-99" }],
    new Map([["docs/b.md", "2026-05-01"]]),
    "2026-06-01",
  );
  assert.deepEqual(notADate.drifted, []);
});

test("freshnessFindings: only a draft ages out; a later status is never stale", () => {
  const findings = freshnessFindings(
    [{ path: "docs/a.md", status: "approved" }],
    new Map([["docs/a.md", "2026-01-01"]]),
    "2026-06-01",
  );
  assert.deepEqual(findings.staleDrafts, []);
});

// Cycle records: `refs` carry the resolved relations, the shape buildRecord and
// resolveRefs leave on a record.
const cycleRec = (path, refs) => ({ path, refs });
const cycRef = (key, resolved) => ({ key, value: resolved, token: resolved, resolved });

test("classifyCycle: two records, children one way and parent back — declared", () => {
  const records = [
    cycleRec("docs/a.md", [cycRef("children", "docs/b.md")]),
    cycleRec("docs/b.md", [cycRef("parent", "docs/a.md")]),
  ];
  assert.equal(classifyCycle(records, ["docs/a.md", "docs/b.md"]), "declared");
});

test("classifyCycle: parent one way and children back — declared either way", () => {
  const records = [
    cycleRec("docs/a.md", [cycRef("parent", "docs/b.md")]),
    cycleRec("docs/b.md", [cycRef("children", "docs/a.md")]),
  ];
  assert.equal(classifyCycle(records, ["docs/a.md", "docs/b.md"]), "declared");
});

test("classifyCycle: two records, each the other's depends_on — mutual", () => {
  const records = [
    cycleRec("docs/a.md", [cycRef("depends_on", "docs/b.md")]),
    cycleRec("docs/b.md", [cycRef("depends_on", "docs/a.md")]),
  ];
  assert.equal(classifyCycle(records, ["docs/a.md", "docs/b.md"]), "mutual");
});

test("classifyCycle: two records both naming the other as parent — unclassified", () => {
  const records = [
    cycleRec("docs/a.md", [cycRef("parent", "docs/b.md")]),
    cycleRec("docs/b.md", [cycRef("parent", "docs/a.md")]),
  ];
  assert.equal(classifyCycle(records, ["docs/a.md", "docs/b.md"]), "unclassified");
});

test("classifyCycle: three records in a parent cycle — unclassified", () => {
  const records = [
    cycleRec("docs/a.md", [cycRef("parent", "docs/b.md")]),
    cycleRec("docs/b.md", [cycRef("parent", "docs/c.md")]),
    cycleRec("docs/c.md", [cycRef("parent", "docs/a.md")]),
  ];
  assert.equal(classifyCycle(records, ["docs/a.md", "docs/b.md", "docs/c.md"]), "unclassified");
});

test("classifyCycle: a pair mixing keys — unclassified", () => {
  const records = [
    cycleRec("docs/a.md", [cycRef("children", "docs/b.md")]),
    cycleRec("docs/b.md", [cycRef("depends_on", "docs/a.md")]),
  ];
  assert.equal(classifyCycle(records, ["docs/a.md", "docs/b.md"]), "unclassified");
});

test("duplicateIds: two records sharing an id inside one domain are a duplicate", () => {
  const records = [
    { path: "docs/req/a.md", id: "REQ-001" },
    { path: "docs/req/sub/b.md", id: "REQ-001" },
    { path: "docs/req/c.md", id: "REQ-002" },
  ];
  const { duplicates, templates } = duplicateIds(records);
  assert.deepEqual(duplicates, [{ id: "REQ-001", paths: ["docs/req/a.md", "docs/req/sub/b.md"] }]);
  assert.deepEqual(templates, []);
});

test("duplicateIds: the same id under two top-level directories is neither", () => {
  const records = [
    { path: "a/REQ-002.md", id: "SPEC-003" },
    { path: "b/REQ-002.md", id: "SPEC-003" },
  ];
  const { duplicates, templates } = duplicateIds(records);
  assert.deepEqual(duplicates, []);
  assert.deepEqual(templates, []);
});

test("duplicateIds: a placeholder-shaped id repeats as a template, never a duplicate", () => {
  const records = [
    { path: "docs/x1.md", id: "SPEC-NNN" },
    { path: "docs/x2.md", id: "SPEC-NNN" },
    { path: "docs/y1.md", id: "UC-NNN" },
    { path: "docs/y2.md", id: "UC-NNN" },
  ];
  const { duplicates, templates } = duplicateIds(records);
  assert.deepEqual(duplicates, []);
  assert.deepEqual(templates, [
    { id: "SPEC-NNN", paths: ["docs/x1.md", "docs/x2.md"] },
    { id: "UC-NNN", paths: ["docs/y1.md", "docs/y2.md"] },
  ]);
});

test("duplicateIds: records without an id are skipped", () => {
  const records = [
    { path: "docs/a.md", id: "A-1" },
    { path: "docs/b.md" },
    { path: "docs/c.md", id: "" },
  ];
  const { duplicates, templates } = duplicateIds(records);
  assert.deepEqual(duplicates, []);
  assert.deepEqual(templates, []);
});

const TYPO_RECORDS = [
  { path: "docs/req/REQ-018-inspection.md", id: "REQ-018" },
  { path: "docs/req/REQ-008.md", id: "REQ-008" },
  { path: "docs/br/BR-001-sku.md", id: "" },
];

test("did-you-mean: every identifier within reach is offered", () => {
  // "REQ-018" and "REQ-008" are both two edits away from "REQ-081" — the exact
  // pair from the design document; both are shown, closest-first, alphabetical
  // at equal distance.
  const out = didYouMean(TYPO_RECORDS, "REQ-081");
  assert.deepEqual(
    out.map((s) => [s.term, s.suggestion, s.path]),
    [
      ["req-081", "REQ-008", "docs/req/REQ-008.md"],
      ["req-081", "REQ-018", "docs/req/REQ-018-inspection.md"],
    ],
  );
});

test("did-you-mean: the exact id itself is not a suggestion — its neighbor is", () => {
  // "REQ-018" exists, so it is not offered; but "REQ-008" is one edit away and
  // a real document — that transposition is exactly what the tier is for.
  const out = didYouMean(TYPO_RECORDS, "REQ-018");
  assert.deepEqual(
    out.map((s) => s.suggestion),
    ["REQ-008"],
  );
});

test("did-you-mean: a slug answers for a document without an id", () => {
  const out = didYouMean(TYPO_RECORDS, "BR-001-skz");
  assert.equal(out[0].suggestion, "BR-001-sku");
  assert.equal(out[0].path, "docs/br/BR-001-sku.md");
});

test("did-you-mean: an ambiguous suggestion carries no path", () => {
  const records = [
    { path: "x/a.md", id: "REQ-018" },
    { path: "y/b.md", id: "REQ-018" },
  ];
  const out = didYouMean(records, "REQ-081");
  assert.equal(out[0].suggestion, "REQ-018");
  assert.equal(out[0].path, null);
});

test("did-you-mean: short terms and distant words stay silent", () => {
  assert.deepEqual(didYouMean(TYPO_RECORDS, "br"), []); // too short to mean anything
  assert.deepEqual(didYouMean(TYPO_RECORDS, "warehouse"), []); // nothing within reach
});

test("did-you-mean: at most three suggestions, alphabetical at equal distance", () => {
  const records = [
    { path: "a.md", id: "AAA-103" },
    { path: "b.md", id: "AAA-101" },
    { path: "c.md", id: "AAA-102" },
    { path: "d.md", id: "AAA-105" },
  ];
  const out = didYouMean(records, "AAA-104"); // every id is one edit away
  assert.deepEqual(
    out.map((s) => s.suggestion),
    ["AAA-101", "AAA-102", "AAA-103"], // AAA-105 loses to the cap of three
  );
});

const SNIPPET_DOC = [
  "---", "id: REQ-010", "---", "",
  "# REQ-010", "",
  "Logistics of the chain.", "",
  "## Warehouse", "",
  "The pallets arrive before noon.", "They are counted at the gate.",
].join("\n");

test("snippet: the first line of the section that answers the query", () => {
  const out = snippetOf(SNIPPET_DOC, 9, "pallets"); // §Warehouse is on line 9
  assert.deepEqual(out, { line: 11, text: "The pallets arrive before noon." });
});

test("snippet: the search stops at the next heading", () => {
  const doc = "## One\nnothing here\n\n## Two\nthe pallets line\n";
  assert.equal(snippetOf(doc, 1, "pallets"), null);
});

test("snippet: a # line inside a code fence is section text, not a boundary", () => {
  // The section indexer is fence-aware; the snippet pass must agree — a "# comment"
  // inside ```bash ends nothing, and a fenced line can itself be the answer.
  const doc = ["## Warehouse", "```bash", "# install the thing", "```", "", "The pallets arrive before noon."].join("\n");
  assert.deepEqual(snippetOf(doc, 1, "pallets"), { line: 6, text: "The pallets arrive before noon." });
  const fencedAnswer = ["## Warehouse", "```bash", "kb build --project pallets", "```"].join("\n");
  assert.deepEqual(snippetOf(fencedAnswer, 1, "pallets"), { line: 3, text: "kb build --project pallets" });
});

test("snippet: morphology — a word minus its last character matches", () => {
  const doc = "## Warehouse\nThe pallet arrives at noon.\n";
  assert.equal(snippetOf(doc, 1, "pallets").text, "The pallet arrives at noon.");
});

test("snippet: a long line is cut to a window around the term", () => {
  const filler = "x".repeat(300);
  const doc = `## S\n${filler} pallets ${filler}\n`;
  const out = snippetOf(doc, 1, "pallets", 60);
  assert.ok(out.text.length <= 62); // 60 of text plus the two ellipses
  assert.match(out.text, /pallets/);
  assert.match(out.text, /^…/);
  assert.match(out.text, /…$/);
});

test("snippet: an empty query has nothing to find", () => {
  assert.equal(snippetOf("## S\ntext\n", 1, ""), null);
});

const ref = (key, to) => ({ key, value: to, resolved: to, candidates: [] });

test("cycles: a closed parent chain is reported once, rotated to the smallest node", () => {
  const records = [
    { path: "docs/c.md", id: "C", refs: [ref("parent", "docs/a.md")], links: [] },
    { path: "docs/a.md", id: "A", refs: [ref("parent", "docs/b.md")], links: [] },
    { path: "docs/b.md", id: "B", refs: [ref("parent", "docs/c.md")], links: [] },
  ];
  const cycles = dependencyCycles(records);
  assert.equal(cycles.length, 1);
  assert.deepEqual(cycles[0], ["docs/a.md", "docs/b.md", "docs/c.md"]);
});

test("cycles: links never close a cycle — only resolved relations do", () => {
  const records = [
    { path: "docs/a.md", id: "A", refs: [], links: ["docs/b.md"] },
    { path: "docs/b.md", id: "B", refs: [], links: ["docs/a.md"] },
  ];
  assert.deepEqual(dependencyCycles(records), []);
});

test("cycles: an acyclic chain reports nothing", () => {
  const records = [
    { path: "docs/a.md", id: "A", refs: [ref("depends_on", "docs/b.md")], links: [] },
    { path: "docs/b.md", id: "B", refs: [], links: [] },
  ];
  assert.deepEqual(dependencyCycles(records), []);
});

test("hubs: in-degree over links and refs, split by kind, ties alphabetical", () => {
  const records = [
    { path: "docs/hub.md", id: "H", refs: [], links: [], mentions: [] },
    { path: "docs/other.md", id: "O", refs: [], links: [], mentions: [] },
    { path: "docs/x.md", id: "X", refs: [ref("parent", "docs/hub.md")], links: ["docs/hub.md"], mentions: ["docs/hub.md"] },
    { path: "docs/y.md", id: "Y", refs: [ref("parent", "docs/hub.md")], links: ["docs/other.md"], mentions: [] },
  ];
  const hubs = hubDocuments(records);
  assert.deepEqual(
    hubs.map((hub) => [hub.path, hub.links, hub.refs, hub.mentions]),
    [
      ["docs/hub.md", 1, 2, 1], // two refs, a link and a mention — ranked by the typed two
      ["docs/other.md", 1, 0, 0],
    ],
  );
});

test("hubs: a mention alone makes no hub", () => {
  const records = [
    { path: "docs/only-mentioned.md", id: "M", refs: [], links: [], mentions: [] },
    { path: "docs/x.md", id: "X", refs: [], links: [], mentions: ["docs/only-mentioned.md"] },
  ];
  assert.deepEqual(hubDocuments(records), []);
});

test("graph: a mention is its own edge kind, never a link", () => {
  const records = [
    { path: "docs/a.md", id: "A", links: [], refs: [], mentions: ["docs/b.md"] },
    { path: "docs/b.md", id: "B", links: [], refs: [], mentions: [] },
  ];
  const graph = buildGraph(records);
  assert.deepEqual(
    graph.edges.map((edge) => [edge.from, edge.to, edge.kind, edge.key]),
    [["docs/a.md", "docs/b.md", "mention", "mention"]],
  );
  const related = relatedOf("docs/b.md", graph);
  assert.deepEqual(related.map((n) => [n.path, n.relations.map((r) => `${r.dir} ${r.key}`)]), [
    ["docs/a.md", ["in mention"]],
  ]);
});

test("negation: a word with a leading - strikes the document off the face", () => {
  const records = [
    { path: "a.md", id: "", title: "Warehouse intake", gist: "", anchor: null },
    { path: "b.md", id: "", title: "Warehouse audit", gist: "", anchor: null },
  ];
  const hits = searchIndex(records, "warehouse -audit");
  assert.deepEqual(
    hits.map((hit) => hit.path),
    ["a.md"],
  );
});

test("negation: an excluded word strikes the body tier too", () => {
  const records = [
    { path: "a.md", id: "", title: "", gist: "", anchor: null },
    { path: "b.md", id: "", title: "", gist: "", anchor: null },
  ];
  const stats = {
    schema: 1,
    docs: [
      { path: "a.md", sections: [{ h: "S", line: 1, terms: { pallet: 2 } }] },
      { path: "b.md", sections: [{ h: "S", line: 1, terms: { pallet: 2, night: 4 } }] },
    ],
  };
  const { face, body } = searchWithBody(records, stats, "pallet -night");
  assert.equal(face.length, 0);
  assert.deepEqual(
    body.map((hit) => hit.path),
    ["a.md"],
  );
});

test("negation: a lone dash is not a word, negatives never join did-you-mean", () => {
  const records = [{ path: "a.md", id: "REQ-018", title: "", gist: "", anchor: null }];
  assert.equal(searchIndex(records, "- REQ-018").length, 1); // "-" alone is noise
  assert.deepEqual(didYouMean(records, "REQ-081 -typo"), didYouMean(records, "REQ-081"));
});

test("aliases: frontmatter aliases are searched with the weight of a gist", () => {
  const content = [
    "---", "id: REQ-015", "title: Inspection point", "aliases: [пропускной пункт, checkpoint]",
    "---", "", "## Section", "text",
  ].join("\n");
  const record = buildRecord({ path: "docs/REQ-015.md", content, knownPaths: new Set(), mtime: 1 });
  assert.deepEqual(record.aliases, ["пропускной пункт", "checkpoint"]);
  assert.equal(searchIndex([record], "пропускной").length, 1);
  assert.equal(searchIndex([record], "checkpoint").length, 1);
});

test("aliases: a single string works, an excluded document gives them up", () => {
  const content = ["---", "id: X-1", "aliases: zanzibar", "---", "", "## S", "text"].join("\n");
  const plain = buildRecord({ path: "a.md", content, knownPaths: new Set(), mtime: 1 });
  assert.deepEqual(plain.aliases, ["zanzibar"]);
  const excluded = buildRecord({ path: "a.md", content, knownPaths: new Set(), mtime: 1, excluded: true });
  assert.deepEqual(excluded.aliases, []);
});

test("layout: a word typed in the other layout is remapped", () => {
  assert.equal(switchLayout("ghbdtn"), "привет");
  assert.equal(switchLayout("привет"), "ghbdtn");
  assert.equal(switchLayout("req-018"), "куй-018"); // digits and the hyphen pass through
  assert.equal(switchLayout("REQ-зфкт"), "req-зфкт"); // mixed alphabets — unchanged
});

test("did-you-mean: a layout flip finds a Cyrillic id from a Latin typo", () => {
  const records = [{ path: "docs/privet.md", id: "привет-001", title: "", gist: "", anchor: null }];
  // "ghbdtn-001" is far from everything by edit distance; flipped it is exactly
  // the id — the classic mixed-layout typo of a Russian-English corpus.
  const out = didYouMean(records, "ghbdtn-001");
  assert.deepEqual(out, [
    { term: "ghbdtn-001", suggestion: "привет-001", distance: 0, path: "docs/privet.md" },
  ]);
});

test("path: a chain through relations beats a shorter chain through links", () => {
  // a =L= d (one link, cost 2); a =R= b =R= c =R= d (three relations, cost 3):
  // the link wins on hops, loses on weight — the weighted run still picks the
  // link here (2 < 3), so the test uses costs where the relations win.
  const records = [
    { path: "a.md", id: "A", refs: [], links: ["b.md", "d.md"] },
    { path: "b.md", id: "B", refs: [ref("parent", "c.md")], links: ["a.md"] },
    { path: "c.md", id: "C", refs: [ref("parent", "d.md")], links: [] },
    { path: "d.md", id: "D", refs: [], links: [] },
  ];
  const graph = buildGraph(records);
  const steps = shortestPath("b.md", "d.md", graph);
  // b → c → d over relations (1+1) beats b → a → d over links (2+2).
  assert.deepEqual(
    steps.map((step) => step.to),
    ["c.md", "d.md"],
  );
  assert.ok(steps.every((step) => step.edge.kind === "ref"));
});

test("terms: stop words of both languages are not stored", () => {
  const terms = sectionTerms("The pallets и the boxes в the warehouse");
  assert.equal(terms["the"], undefined);
  assert.equal(terms["и"], undefined);
  assert.equal(terms["в"], undefined);
  assert.equal(terms["pallets"], 1);
});

test("computeHash: line endings are normalized — a git recheckout does not move the fingerprint", () => {
  const lf = "# Title\n\nBody line.\n";
  const crlf = "# Title\r\n\r\nBody line.\r\n";
  const cr = "# Title\r\rBody line.\r";
  assert.equal(computeHash(crlf), computeHash(lf));
  assert.equal(computeHash(cr), computeHash(lf));
  assert.notEqual(computeHash(lf), computeHash("# Title\n\nAnother body.\n"));
});

// ---- the digest: the middle layer (design D2, D5, D6) ----

const DIGEST_BODY = [
  "# REQ-015",
  "",
  "## Scope",
  "Vehicles under 3.5 t only.",
  "",
  "## Service level",
  "Answer within 20 minutes.",
].join("\n");

test("digest: parseDigest reads a list and a single string, drops the rest", () => {
  assert.deepEqual(parseDigest({ digest: ["one [§Scope]", "two [§Service level]"] }), [
    "one [§Scope]",
    "two [§Service level]",
  ]);
  assert.deepEqual(parseDigest({ digest: "a single fact [§Scope]" }), ["a single fact [§Scope]"]);
  assert.deepEqual(parseDigest({}), []);
  assert.deepEqual(parseDigest({ digest: [] }), []);
  assert.deepEqual(parseDigest({ digest: ["good [§Scope]", 42, "", null] }), ["good [§Scope]"]);
});

test("digest: a fact with live anchors raises no issue", () => {
  assert.deepEqual(digestIssues(["Serves light vehicles. [§Scope]"], DIGEST_BODY), []);
  assert.deepEqual(
    digestIssues(["Two claims. [§Scope] [§Service level]"], DIGEST_BODY),
    [],
  );
});

test("digest: no anchor and a dead heading are issues", () => {
  const issues = digestIssues(
    ["No anchor at all.", "Points nowhere. [§Nowhere]", "Points at a live heading. [§Scope]"],
    DIGEST_BODY,
  );
  assert.equal(issues.length, 2);
  assert.match(issues[0], /fact 1/);
  assert.match(issues[0], /anchor/);
  assert.match(issues[1], /fact 2/);
  assert.match(issues[1], /Nowhere/);
});

test("digest: a heading inside a code fence is not an anchor target", () => {
  const body = ["## Real", "text", "", "```md", "## Fake", "```"].join("\n");
  const issues = digestIssues(["Claims it. [§Fake]"], body);
  assert.equal(issues.length, 1);
  assert.match(issues[0], /Fake/);
});

test("digest: a fact over the length limit is an issue", () => {
  const long = `${"x".repeat(DIGEST_LIMITS.factMaxChars + 1)} [§Scope]`;
  const issues = digestIssues([long], DIGEST_BODY);
  assert.equal(issues.length, 1);
  assert.match(issues[0], /limit/);
});

test("digest: more facts than the cap is one issue", () => {
  const many = Array.from({ length: DIGEST_LIMITS.maxFacts + 1 }, (_, i) => `fact ${i} [§Scope]`);
  const issues = digestIssues(many, DIGEST_BODY);
  assert.equal(issues.length, 1);
  assert.match(issues[0], /cap/);
});

test("digest: digestState — the four states", () => {
  const bodyHash = computeHash(DIGEST_BODY);
  assert.equal(digestState({ digest: [], digestOf: "", bodyHash }), "none");
  assert.equal(digestState({ digest: ["a [§S]"], digestOf: "", bodyHash }), "unverified");
  assert.equal(digestState({ digest: ["a [§S]"], digestOf: "deadbeef", bodyHash }), "stale");
  assert.equal(digestState({ digest: ["a [§S]"], digestOf: bodyHash, bodyHash }), "fresh");
});

test("record: a document with a digest carries the four fields", () => {
  const content = [
    "---",
    "id: REQ-015",
    "title: Pass-through point",
    "digest:",
    '  - "Serves vehicles under 3.5 t. [§Scope]"',
    "digest-of: 147d1d94fceb",
    "---",
    "",
    DIGEST_BODY,
  ].join("\n");
  const r = buildRecord({ path: "docs/req-015.md", content, knownPaths: new Set(), mtime: 1 });
  assert.deepEqual(r.digest, ["Serves vehicles under 3.5 t. [§Scope]"]);
  assert.equal(r.digestOf, "147d1d94fceb");
  assert.equal(r.bodyHash, computeHash(parseFrontmatter(content).body));
  assert.deepEqual(r.digestIssues, []);
  assert.equal(digestState(r), "stale");
});

test("record: a metadata edit keeps the body hash, a body edit moves it", () => {
  const front = ["---", "id: REQ-015", "status: draft", "---", ""].join("\n");
  const flipped = ["---", "id: REQ-015", "status: approved", "---", ""].join("\n");
  const r1 = buildRecord({ path: "d.md", content: `${front}${DIGEST_BODY}`, knownPaths: new Set(), mtime: 1 });
  const r2 = buildRecord({ path: "d.md", content: `${flipped}${DIGEST_BODY}`, knownPaths: new Set(), mtime: 2 });
  assert.equal(r1.bodyHash, r2.bodyHash);
  const r3 = buildRecord({
    path: "d.md",
    content: `${front}${DIGEST_BODY}\nappended line`,
    knownPaths: new Set(),
    mtime: 3,
  });
  assert.notEqual(r1.bodyHash, r3.bodyHash);
});

test("record: an excluded document gives up the digest but keeps its body hash", () => {
  const content = [
    "---",
    "id: SEC-1",
    "digest:",
    '  - "Fact. [§Scope]"',
    "digest-of: abcdef",
    "---",
    "",
    DIGEST_BODY,
  ].join("\n");
  const r = buildRecord({ path: "docs/secret.md", content, knownPaths: new Set(), mtime: 1, excluded: true });
  assert.deepEqual(r.digest, []);
  assert.equal(r.digestOf, "");
  assert.deepEqual(r.digestIssues, []);
  assert.equal(r.bodyHash, computeHash(parseFrontmatter(content).body));
  assert.equal(digestState(r), "none");
});

// ---- the supersedes edge: a typed link, audited both ways ----

test("supersedes: the resolver reads the edge by id and by slug", () => {
  const records = [
    { path: "docs/old.md", id: "OLD-1", status: "superseded" },
    { path: "docs/twin.md", id: "" },
    { path: "docs/new.md", id: "NEW-1", supersedes: ["OLD-1", "twin"] },
  ];
  const out = resolveRefs(records, RELATION_FIELDS);
  assert.equal(out.resolved, 2);
  assert.deepEqual(out.refs["docs/new.md"].map((entry) => entry.token), ["OLD-1", "twin"]);
  assert.deepEqual(out.refs["docs/new.md"].map((entry) => entry.resolved), ["docs/old.md", "docs/twin.md"]);
});

test("supersedes: chainFindings — the two findings, and the passing pair", () => {
  const records = [
    { path: "docs/old.md", id: "OLD-1", status: "superseded by ADR-0002" },
    { path: "docs/x/dup.md", id: "DUP-9", status: "superseded" },
    { path: "docs/y/dup.md", id: "DUP-9", status: "superseded" },
    { path: "docs/draft.md", id: "DRAFT-1", status: "draft" },
    { path: "docs/new.md", id: "NEW-1", supersedes: "OLD-1" }, // passes — the old one says superseded
    { path: "docs/eager.md", id: "EAGER-1", supersedes: "DRAFT-1" }, // resolved, but not superseded
    { path: "docs/lost.md", id: "LOST-1", supersedes: "GHOST-7" }, // the resolver drops the token
    { path: "docs/vague.md", id: "VAGUE-1", supersedes: "DUP-9" }, // several documents
  ];
  const refs = resolveRefs(records, RELATION_FIELDS);
  const findings = chainFindings(records, refs);
  assert.equal(findings.length, 3);
  assert.ok(findings.some((f) => f.startsWith("docs/eager.md") && f.includes("DRAFT-1") && f.includes("docs/draft.md")));
  assert.ok(findings.some((f) => f.startsWith("docs/lost.md") && f.includes("GHOST-7")));
  assert.ok(
    findings.some(
      (f) => f.startsWith("docs/vague.md") && f.includes("DUP-9") && f.includes("docs/x/dup.md") && f.includes("docs/y/dup.md"),
    ),
  );
  assert.ok(!findings.some((f) => f.startsWith("docs/new.md")));
});

test("supersedes: a free-text token in another relation field is no finding", () => {
  const records = [
    { path: "docs/a.md", id: "A", parent: "GHOST-7" },
    { path: "docs/b.md", id: "B" },
  ];
  const refs = resolveRefs(records, RELATION_FIELDS);
  assert.deepEqual(chainFindings(records, refs), []);
});

test("supersedes: the graph carries the edge both ways", () => {
  const records = [
    { path: "docs/old.md", id: "OLD-1", status: "superseded", links: [], refs: [] },
    {
      path: "docs/new.md",
      id: "NEW-1",
      links: [],
      refs: [{ key: "supersedes", value: "OLD-1", token: "OLD-1", resolved: "docs/old.md", candidates: [] }],
    },
  ];
  const related = relatedOf("docs/new.md", buildGraph(records));
  assert.equal(related.length, 1);
  assert.deepEqual(related[0].relations, [{ dir: "out", kind: "ref", key: "supersedes" }]);
  const back = relatedOf("docs/old.md", buildGraph(records));
  assert.deepEqual(back[0].relations, [{ dir: "in", kind: "ref", key: "supersedes" }]);
});

// Status-chain records: `status` and the resolved refs the resolver leaves on
// the record; `resolved: null` is an unresolved token.
const chainRec = (path, status, refs = []) => ({ path, status, refs });
const chainRef = (key, resolved) => ({ key, value: resolved ?? "?", token: resolved ?? "?", resolved });

test("statusChainFindings: an approved record on a draft parent is a finding", () => {
  const records = [
    chainRec("docs/req.md", "approved", [chainRef("parent", "docs/plan.md")]),
    chainRec("docs/plan.md", "draft"),
  ];
  assert.deepEqual(statusChainFindings(records), [
    { path: "docs/req.md", key: "parent", target: "docs/plan.md", status: "approved", targetStatus: "draft" },
  ]);
});

test("statusChainFindings: an approved parent, an unresolved parent — none", () => {
  const approved = chainRec("docs/req.md", "approved", [chainRef("parent", "docs/plan.md")]);
  const onApproved = [approved, chainRec("docs/plan.md", "approved")];
  assert.deepEqual(statusChainFindings(onApproved), []);
  const broken = [chainRec("docs/req.md", "approved", [chainRef("parent", null)]), chainRec("docs/plan.md", "draft")];
  assert.deepEqual(statusChainFindings(broken), []);
});

test("statusChainFindings: a sole depends_on onto a proposed record is a finding; two tokens are not", () => {
  const single = [
    chainRec("docs/req.md", "approved", [chainRef("depends_on", "docs/design.md")]),
    chainRec("docs/design.md", "proposed"),
  ];
  assert.deepEqual(statusChainFindings(single), [
    { path: "docs/req.md", key: "depends_on", target: "docs/design.md", status: "approved", targetStatus: "proposed" },
  ]);
  const two = [
    chainRec("docs/req.md", "approved", [chainRef("depends_on", "docs/a.md"), chainRef("depends_on", "docs/b.md")]),
    chainRec("docs/a.md", "proposed"),
    chainRec("docs/b.md", "proposed"),
  ];
  assert.deepEqual(statusChainFindings(two), []);
});

test("statusChainFindings: a proposed child is a finding — the shape the pilot measured", () => {
  const records = [
    chainRec("docs/req.md", "approved", [chainRef("children", "docs/design.md")]),
    chainRec("docs/design.md", "proposed"),
  ];
  assert.deepEqual(statusChainFindings(records), [
    { path: "docs/req.md", key: "children", target: "docs/design.md", status: "approved", targetStatus: "proposed" },
  ]);
  const draftChild = [
    chainRec("docs/req.md", "approved", [chainRef("children", "docs/wip.md")]),
    chainRec("docs/wip.md", "draft"),
  ];
  assert.deepEqual(statusChainFindings(draftChild), []);
});

test("statusChainFindings: accepted is in force; superseded and unknown statuses are silent", () => {
  const accepted = [
    chainRec("docs/adr.md", "accepted", [chainRef("parent", "docs/plan.md")]),
    chainRec("docs/plan.md", "draft"),
  ];
  assert.deepEqual(statusChainFindings(accepted), [
    { path: "docs/adr.md", key: "parent", target: "docs/plan.md", status: "accepted", targetStatus: "draft" },
  ]);
  const supersededSource = [
    chainRec("docs/old.md", "superseded", [chainRef("parent", "docs/plan.md")]),
    chainRec("docs/plan.md", "draft"),
  ];
  assert.deepEqual(statusChainFindings(supersededSource), []);
  const unknownTarget = [
    chainRec("docs/req.md", "approved", [chainRef("parent", "docs/odd.md")]),
    chainRec("docs/odd.md", "converged"),
  ];
  assert.deepEqual(statusChainFindings(unknownTarget), []);
});

test("buildRecord: loadBearing reads true only from the frontmatter word true", () => {
  const doc = (value) => ["---", "id: LB-1", ...(value ? [`load-bearing: ${value}`] : []), "---", "", "## S", "text"].join("\n");
  assert.equal(buildRecord({ path: "docs/a.md", content: doc("true"), knownPaths: new Set(), mtime: 1 }).loadBearing, true);
  assert.equal(buildRecord({ path: "docs/a.md", content: doc("TRUE"), knownPaths: new Set(), mtime: 1 }).loadBearing, true);
  assert.equal(buildRecord({ path: "docs/a.md", content: doc("false"), knownPaths: new Set(), mtime: 1 }).loadBearing, false);
  assert.equal(buildRecord({ path: "docs/a.md", content: doc("yes"), knownPaths: new Set(), mtime: 1 }).loadBearing, false);
  assert.equal(buildRecord({ path: "docs/a.md", content: doc(""), knownPaths: new Set(), mtime: 1 }).loadBearing, false);
  assert.equal(buildRecord({ path: "docs/a.md", content: doc(undefined), knownPaths: new Set(), mtime: 1 }).loadBearing, false);
});

test("buildRecord: an excluded document keeps the load-bearing verdict", () => {
  const content = ["---", "id: LB-2", "load-bearing: true", "---", "", "## S", "text"].join("\n");
  const record = buildRecord({ path: "docs/a.md", content, knownPaths: new Set(), mtime: 1, excluded: true });
  assert.equal(record.loadBearing, true);
  assert.deepEqual(record.links, []);
});

test("renderMap: the Changed column appears only when the dates are known", () => {
  const records = [{ path: "docs/a.md", id: "A-1", title: "A", gist: "gist", anchor: null }];
  const plain = renderMap("docs", records, []);
  assert.ok(!plain.includes("Changed"));
  const dated = renderMap("docs", records, [], 120, new Map([["docs/a.md", "2026-11-15"]]));
  assert.match(dated, /\| Changed \|/);
  assert.match(dated, /\| 2026-11-15 \|/);
});

// ---- every relation field the corpus uses; depends-on aliases to depends_on ----

test("relations: related and decisions resolve into refs with their own keys", () => {
  const records = [
    { path: "docs/a.md", id: "REQ-001" },
    { path: "docs/b.md", id: "REQ-002" },
    { path: "docs/c.md", id: "REQ-003", related: ["REQ-001"], decisions: "REQ-002" },
  ];
  const out = resolveRefs(records, RELATION_FIELDS);
  assert.equal(out.resolved, 2);
  assert.deepEqual(
    out.refs["docs/c.md"].map((entry) => [entry.key, entry.token, entry.resolved]),
    [
      ["related", "REQ-001", "docs/a.md"],
      ["decisions", "REQ-002", "docs/b.md"],
    ],
  );
});

test("relations: depends-on resolves as depends_on and emits the canonical key", () => {
  const records = [
    { path: "docs/a.md", id: "REQ-001" },
    { path: "docs/b.md", id: "REQ-002", "depends-on": ["REQ-001"] },
    { path: "docs/c.md", id: "REQ-003", depends_on: ["REQ-001"] },
  ];
  const out = resolveRefs(records, RELATION_FIELDS);
  assert.equal(out.resolved, 2);
  assert.deepEqual(out.refs["docs/b.md"].map((entry) => [entry.key, entry.resolved]), [["depends_on", "docs/a.md"]]);
  assert.deepEqual(out.refs["docs/c.md"].map((entry) => [entry.key, entry.resolved]), [["depends_on", "docs/a.md"]]);
  // The raw spelling stays on the record — nothing is lost.
  assert.deepEqual(records[1]["depends-on"], ["REQ-001"]);
});

test("relations: a record carrying both spellings of one token is resolved once", () => {
  const records = [
    { path: "docs/a.md", id: "REQ-001" },
    { path: "docs/b.md", id: "REQ-002", depends_on: ["REQ-001"], "depends-on": ["REQ-001"] },
  ];
  const out = resolveRefs(records, RELATION_FIELDS);
  assert.equal(out.resolved, 1);
  assert.equal(out.refs["docs/b.md"].length, 1);
});

test("relations: an ambiguous related token is never guessed", () => {
  const records = [
    { path: "x/a.md", id: "SPEC-003" },
    { path: "y/b.md", id: "SPEC-003" },
    { path: "docs/c.md", id: "REQ-009", related: ["SPEC-003"] },
  ];
  const out = resolveRefs(records, RELATION_FIELDS);
  assert.equal(out.ambiguous, 1);
  assert.equal(out.refs["docs/c.md"][0].resolved, null);
  assert.deepEqual(out.refs["docs/c.md"][0].candidates.sort(), ["x/a.md", "y/b.md"]);
});

test("relations: buildRecord keeps the raw fields and copies no other frontmatter key", () => {
  const content = [
    "---", "id: REQ-020", "related: [REQ-001]", "decisions: [ADR-1]", "depends-on: [REQ-002]",
    "reviewer: REQ-001", "---", "", "## S", "text",
  ].join("\n");
  const record = buildRecord({ path: "docs/REQ-020.md", content, knownPaths: new Set(), mtime: 1 });
  assert.deepEqual(record.related, ["REQ-001"]);
  assert.deepEqual(record.decisions, ["ADR-1"]);
  assert.deepEqual(record["depends-on"], ["REQ-002"]);
  assert.equal(record.reviewer, undefined);
});

test("relations: a mutual related pair is not a cycle and raises no status chain", () => {
  const records = [
    { path: "docs/a.md", id: "A-1", status: "approved", related: ["B-1"] },
    { path: "docs/b.md", id: "B-1", status: "draft", related: ["A-1"] },
  ];
  const refs = resolveRefs(records, RELATION_FIELDS);
  for (const record of records) record.refs = refs.refs[record.path] || [];
  assert.deepEqual(dependencyCycles(records), []);
  assert.deepEqual(statusChainFindings(records), []);
});

test("relations: a decisions edge onto a draft raises no status chain", () => {
  const records = [
    { path: "docs/spec.md", id: "SPEC-1", status: "approved", decisions: ["ADR-1"] },
    { path: "docs/adr.md", id: "ADR-1", status: "draft" },
  ];
  const refs = resolveRefs(records, RELATION_FIELDS);
  for (const record of records) record.refs = refs.refs[record.path] || [];
  assert.deepEqual(statusChainFindings(records), []);
});

test("relations: a depends-on edge still enters the cycle and status-chain checks", () => {
  const records = [
    { path: "docs/a.md", id: "A-1", status: "approved", "depends-on": ["B-1"] },
    { path: "docs/b.md", id: "B-1", status: "proposed", "depends-on": ["A-1"] },
  ];
  const refs = resolveRefs(records, RELATION_FIELDS);
  for (const record of records) record.refs = refs.refs[record.path] || [];
  assert.deepEqual(dependencyCycles(records), [["docs/a.md", "docs/b.md"]]);
  assert.deepEqual(statusChainFindings(records), [
    { path: "docs/a.md", key: "depends_on", target: "docs/b.md", status: "approved", targetStatus: "proposed" },
  ]);
});

test("relationFieldFindings: a hyphenated spelling and an unread candidate, nothing else", () => {
  const records = [
    { path: "docs/a.md", id: "REQ-001" },
    { path: "docs/b.md", id: "REQ-002" },
  ];
  const frontmatter = {
    "docs/a.md": { id: "REQ-001", title: "REQ-002 — the intake rule", "depends-on": ["REQ-002"], parent: "REQ-002" },
    "docs/b.md": { id: "REQ-002", reviewers: ["REQ-001"], note: "see REQ-001 for the rule", tags: ["REQ-001"] },
  };
  const findings = relationFieldFindings(records, frontmatter);
  assert.deepEqual(findings.spellings, [{ path: "docs/a.md", field: "depends-on", canonical: "depends_on" }]);
  assert.deepEqual(findings.candidates, [{ path: "docs/b.md", field: "reviewers", token: "REQ-001" }]);
});

test("relationFieldFindings: no frontmatter and no records answer with nothing", () => {
  assert.deepEqual(relationFieldFindings([], {}), { spellings: [], candidates: [] });
  assert.deepEqual(relationFieldFindings([{ path: "docs/a.md", id: "A" }], {}), { spellings: [], candidates: [] });
});

test("shape: the relation fields joined the record shape — the version guards incremental reuse", () => {
  // buildRecord copies related, decisions and the hyphenated alias onto the
  // record; an index written before that resolves no edge of those fields, and
  // the shape version is what makes the fingerprint refuse it.
  assert.ok(INDEX_SHAPE_VERSION >= 7);
});

// ---- mirrors: the canonical view ----

test("graph: the canonical view remaps an edge onto a mirror to its canonical document", () => {
  const records = [
    { path: "skills/a.md", id: "A", links: [], refs: [], mentions: [] },
    { path: "roles/dev/a.md", id: "A", links: [], refs: [], mentions: [], mirrorOf: "skills/a.md" },
    { path: "docs/b.md", id: "B", links: [], refs: [], mentions: ["roles/dev/a.md"] },
  ];
  const graph = buildGraph(records, { canonical: true });
  assert.deepEqual(
    graph.edges.map((edge) => [edge.from, edge.to, edge.kind]),
    [["docs/b.md", "skills/a.md", "mention"]],
  );
  assert.equal(canonicalPath("roles/dev/a.md", graph.byPath), "skills/a.md");
  assert.equal(canonicalPath("docs/b.md", graph.byPath), "docs/b.md");
});

test("graph: a mirror's own edges collapse into the canonical document's", () => {
  const records = [
    { path: "skills/a.md", id: "A", links: ["docs/b.md"], refs: [], mentions: [] },
    { path: "roles/dev/a.md", id: "A", links: ["docs/b.md"], refs: [], mentions: [], mirrorOf: "skills/a.md" },
    { path: "docs/b.md", id: "B", links: [], refs: [], mentions: [] },
  ];
  const graph = buildGraph(records, { canonical: true });
  assert.deepEqual(
    graph.edges.map((edge) => [edge.from, edge.to, edge.kind]),
    [["skills/a.md", "docs/b.md", "link"]],
  );
});

test("graph: a mirror pointing at its own canonical document is no self-edge", () => {
  const records = [
    { path: "skills/a.md", id: "A", links: [], refs: [], mentions: [] },
    { path: "roles/dev/a.md", id: "A", links: ["skills/a.md"], refs: [], mentions: [], mirrorOf: "skills/a.md" },
  ];
  assert.deepEqual(buildGraph(records, { canonical: true }).edges, []);
});

test("graph: without the canonical option the edges stay as written", () => {
  const records = [
    { path: "skills/a.md", id: "A", links: [], refs: [], mentions: [] },
    { path: "roles/dev/a.md", id: "A", links: [], refs: [], mentions: [], mirrorOf: "skills/a.md" },
    { path: "docs/b.md", id: "B", links: [], refs: [], mentions: ["roles/dev/a.md"] },
  ];
  assert.deepEqual(
    buildGraph(records).edges.map((edge) => [edge.from, edge.to, edge.kind]),
    [["docs/b.md", "roles/dev/a.md", "mention"]],
  );
});

test("hubs: the canonical view counts canonical documents only", () => {
  const records = [
    { path: "skills/a.md", id: "A", links: [], refs: [], mentions: [] },
    { path: "roles/dev/a.md", id: "A", links: [], refs: [], mentions: [], mirrorOf: "skills/a.md" },
    { path: "docs/b.md", id: "B", links: [], refs: [], mentions: ["roles/dev/a.md"] },
    { path: "docs/c.md", id: "C", links: ["roles/dev/a.md"], refs: [], mentions: [] },
  ];
  const hubs = hubDocuments(records, 10, { canonical: true });
  assert.deepEqual(
    hubs.map((hub) => [hub.path, hub.links, hub.refs, hub.mentions]),
    [["skills/a.md", 1, 0, 1]],
  );
});

test("shape: the mirror mark joined the record shape — the version guards incremental reuse", () => {
  assert.ok(INDEX_SHAPE_VERSION >= 9);
});

test("resolver: a mirror's id and slug do not make a token ambiguous", () => {
  const records = [
    { path: "skills/alpha.md", id: "A-1" },
    { path: "roles/dev/skills/alpha.md", id: "A-1", mirrorOf: "skills/alpha.md" },
    { path: "docs/p.md", id: "P-1", parent: "A-1" },
    { path: "docs/q.md", id: "Q-1", parent: "alpha" },
  ];
  const out = resolveRefs(records, RELATION_FIELDS);
  assert.equal(out.ambiguous, 0);
  assert.equal(out.refs["docs/p.md"][0].resolved, "skills/alpha.md");
  assert.equal(out.refs["docs/q.md"][0].resolved, "skills/alpha.md");
});

// ---- plan closure candidates and drift stamps ----

test("planClosureFindings: a plan with Files lines, no Done line and moved cited paths is a candidate", () => {
  const body = ["# Plan", "", "- Files: `src/a.mjs`, `src/b.mjs`", "- Done: absent", ""].join("\n").replace("- Done: absent\n", "");
  const records = [{ path: "docs/plans/p.md", lastUpdated: "2026-05-01" }];
  const dates = new Map([
    ["docs/plans/p.md", "2026-05-02"],
    ["src/a.mjs", "2026-05-10"],
    ["src/b.mjs", "2026-04-20"],
  ]);
  const out = planClosureFindings(records, { "docs/plans/p.md": body }, dates);
  assert.deepEqual(out, [{ path: "docs/plans/p.md", cited: 2, moved: 1 }]);
});

test("planClosureFindings: a Done line closes the plan, an unmoved corpus closes nothing", () => {
  const body = ["# Plan", "", "- Files: `src/a.mjs`"].join("\n");
  const records = [{ path: "docs/plans/p.md", lastUpdated: "2026-05-01" }];
  const dates = new Map([["src/a.mjs", "2026-05-10"]]);
  assert.deepEqual(planClosureFindings(records, { "docs/plans/p.md": `${body}\n- Done: abc123\n` }, dates), []);
  assert.deepEqual(planClosureFindings(records, { "docs/plans/p.md": body }, new Map([["src/a.mjs", "2026-04-20"]])), []);
});

test("planClosureFindings: the Russian markers close and cite as well; no git dates — silence", () => {
  const body = ["# План", "", "- Файлы: `src/a.mjs`"].join("\n");
  const records = [{ path: "docs/plans/p.md", lastUpdated: "2026-05-01" }];
  const dates = new Map([["src/a.mjs", "2026-05-10"]]);
  assert.deepEqual(planClosureFindings(records, { "docs/plans/p.md": body }, dates), [
    { path: "docs/plans/p.md", cited: 1, moved: 1 },
  ]);
  assert.deepEqual(planClosureFindings(records, { "docs/plans/p.md": `${body}\n- Сделано: abc123` }, dates), []);
  assert.deepEqual(planClosureFindings(records, { "docs/plans/p.md": body }, new Map()), []);
});

test("planClosureFindings: a document without a Files line, or without a last-updated, is never a candidate", () => {
  const records = [{ path: "docs/plans/p.md", lastUpdated: "2026-05-01" }, { path: "docs/plans/q.md", lastUpdated: "" }];
  const bodies = {
    "docs/plans/p.md": "# Plan\n\n## Task 1\n- Do: something\n",
    "docs/plans/q.md": "- Files: `src/a.mjs`",
  };
  const dates = new Map([["src/a.mjs", "2026-05-10"]]);
  assert.deepEqual(planClosureFindings(records, bodies, dates), []);
});

test("driftStamps: every drifted document carries the change date that is the correct last-updated", () => {
  const records = [
    { path: "docs/a.md", lastUpdated: "2026-04-30" },
    { path: "docs/b.md", lastUpdated: "2026-05-01" },
  ];
  const dates = new Map([
    ["docs/a.md", "2026-05-01"],
    ["docs/b.md", "2026-05-01"],
  ]);
  assert.deepEqual(driftStamps(records, dates), [{ path: "docs/a.md", stamp: "2026-05-01" }]);
});

test("planCitedPaths: the inline bullet, its wrapped continuation and the older header form", () => {
  const inline = ["- Files: `a.md`, `b.md`", "  `c.md`", "- Do: `not-a-scope.md`"].join("\n");
  assert.deepEqual(planCitedPaths(inline), ["a.md", "b.md", "c.md"]);
  const header = ["**Files:**", "- Create: `x.mjs`", "- Modify: `y.mjs`", "", "prose `z.md`"].join("\n");
  assert.deepEqual(planCitedPaths(header), ["x.mjs", "y.mjs"]);
  assert.deepEqual(planCitedPaths("# no plan"), []);
});

test("planClosureFindings: the header form is a candidate too", () => {
  const body = ["# Plan", "", "### Task 1: x", "", "**Files:**", "- Modify: `src/a.mjs`"].join("\n");
  const records = [{ path: "docs/plans/p.md", lastUpdated: "2026-05-01" }];
  const dates = new Map([["src/a.mjs", "2026-05-10"]]);
  assert.deepEqual(planClosureFindings(records, { "docs/plans/p.md": body }, dates), [
    { path: "docs/plans/p.md", cited: 1, moved: 1 },
  ]);
});

test("links: a link inside a fenced code block is neither a link nor a broken one", () => {
  const known = new Set(["docs/a.md"]);
  const body = [
    "real: [a](a.md)",
    "```markdown",
    "[template](docs/product/roadmap.md)",
    "```",
    "~~~",
    "[tpl](gone.md)",
    "~~~",
    "inline `[code](gone.md)` is not a link",
  ].join("\n");
  assert.deepEqual(extractLinks(body, "docs/x.md", known), ["docs/a.md"]);
  assert.deepEqual(brokenLinks(body, "docs/x.md", known), []);
});

test("hubs: a weave edge is typed in its own counter and makes a hub", () => {
  const records = [
    { path: "docs/hub.md", id: "H", refs: [], links: [], mentions: [] },
    {
      path: "docs/x.md",
      id: "X",
      refs: [],
      links: [],
      mentions: [],
      weaveEdges: [{ target: "docs/hub.md", type: "related", reason: "shared", anchor: "" }],
    },
    { path: "docs/y.md", id: "Y", refs: [], links: [], mentions: ["docs/hub.md"] },
  ];
  const hubs = hubDocuments(records);
  assert.deepEqual(
    hubs.map((hub) => [hub.path, hub.links, hub.refs, hub.weave, hub.mentions]),
    [["docs/hub.md", 0, 0, 1, 1]],
  );
});

test("resolver: unresolvedRelationTokens reports id-shaped zero-candidate tokens from raw fields", () => {
  const records = [
    { path: "docs/b.md", id: "B-1" },
    {
      path: "docs/a.md",
      id: "A-1",
      related: ["GHOST-9", "B-1", "see the warehouse guide"],
      parent: "MISSING-2",
      "depends-on": ["GHOST-9"],
    },
    { path: "docs/m.md", id: "M-1", mirrorOf: "docs/b.md", parent: "GHOST-9" },
  ];
  assert.deepEqual(unresolvedRelationTokens(records, RELATION_FIELDS), {
    "docs/a.md": ["GHOST-9", "MISSING-2"],
  });
});
