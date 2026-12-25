/**
 * Tests for skills/kb-index/scripts/kb.mjs — the CLI of the kb-index skill.
 * Run: node --test skills/kb-index/scripts/kb.mjs.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { computeHash } from "./lib/kb-core.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const KB = join(HERE, "kb.mjs");
const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

/** Temp project dir; files are created by path ("/"-separated keys). With
 *  `git: true` the directory becomes a git repository. */
function project(files = {}, { git = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "kb-cli-"));
  dirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  if (git) execFileSync("git", ["init", "-q"], { cwd: dir });
  return dir;
}

function kb(dir, ...args) {
  return execFileSync(process.execPath, [KB, ...args, "--project", dir], { encoding: "utf8" });
}

const DOC = [
  "---", "id: REQ-001", "title: Collection", "status: draft", "---", "",
  "# REQ-001", "", "## Problem", "Complaints from five channels of the store.",
].join("\n");

test("build: the index and the map are created, the report carries the counters", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  const out = kb(dir, "build");
  assert.match(out, /kb-index: 1 documents, 1 directories/);
  assert.match(out, /gist: 1 usable, 0 empty, 0 boilerplate, 0 short/);
  const map = execFileSync(process.execPath, [KB, "map", "docs/req", "--project", dir], { encoding: "utf8" });
  assert.match(map, /REQ-001/);
});

test("search: finds by the gist and prints the path", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  const out = kb(dir, "search", "complaints");
  assert.match(out, /REQ-001/);
  assert.match(out, /docs\/req\/REQ-001\.md/);
});

test("search: builds the index first when it is absent", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  const out = kb(dir, "search", "complaints");
  assert.match(out, /REQ-001/);
});

test("search: over an already built index — the same result", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  const out = kb(dir, "search", "complaints");
  assert.match(out, /REQ-001/);
  assert.match(out, /docs\/req\/REQ-001\.md/);
});

test("audit: finds a duplicate id inside one domain, not across two", () => {
  const doc = (id) => ["---", `id: ${id}`, "title: T", "---", "", "# T", "", "## S", "text"].join("\n");
  const dir = project({
    "docs/one/SPEC-003.md": doc("SPEC-003"),
    "docs/one/sub/SPEC-003.md": doc("SPEC-003"),
    "other/SPEC-003.md": doc("SPEC-003"),
  });
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(parsed.duplicateIds, [{ id: "SPEC-003", paths: ["docs/one/SPEC-003.md", "docs/one/sub/SPEC-003.md"] }]);
  const out = kb(dir, "audit");
  assert.match(out, /duplicate ids within one domain \(two records under one top-level directory share an id\): 1/);
  assert.match(out, /template ids \(placeholder-shaped \*-NNN — not collisions\): 0/);
});

test("audit: placeholder-shaped ids are named templates, not collisions", () => {
  const doc = (id) => ["---", `id: ${id}`, "title: T", "---", "", "# T", "", "## S", "text"].join("\n");
  const dir = project({ "docs/x1.md": doc("SPEC-NNN"), "docs/x2.md": doc("SPEC-NNN") });
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(parsed.templateIds, [{ id: "SPEC-NNN", paths: ["docs/x1.md", "docs/x2.md"] }]);
  assert.deepEqual(parsed.duplicateIds, []);
});

test("audit: conventions exempt the noise class — orphans stay whole", () => {
  const doc = (id) => ["---", `id: ${id}`, "title: T", "---", "", "# T", "", "## S", "text"].join("\n");
  const dir = project({
    "docs/a.md": doc("A-1"),
    "meta/notes-1.md": doc("M-1"),
    "meta/notes-2.md": doc("M-2"),
    "templates/t-1.md": doc("T-1"),
  });
  const before = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(before.conventionOrphans, []);
  assert.ok(before.orphans.includes("docs/a.md"));
  assert.ok(before.orphans.includes("meta/notes-1.md"));

  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ conventions: ["meta/**", "templates/**"] }));
  const after = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(after.orphans, before.orphans); // the structural list is untouched
  assert.deepEqual([...after.conventionOrphans].sort(), ["meta/notes-1.md", "meta/notes-2.md", "templates/t-1.md"]);

  const out = kb(dir, "audit");
  assert.match(out, /under a conventions glob, exempt from the noise class: 3/);
  assert.ok(!out.includes("  meta/notes-1.md")); // the rows list the orphans outside the globs
  assert.ok(out.includes("  docs/a.md"));
});

test("audit: a status chain is reported with both records and both statuses", () => {
  const approved = ["---", "id: REQ-001", "status: approved", "parent: PLAN-001", "---", "", "## S", "text"].join("\n");
  const plan = ["---", "id: PLAN-001", "status: draft", "---", "", "## S", "text"].join("\n");
  const dir = project({ "docs/req.md": approved, "docs/plan.md": plan });
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(parsed.statusChains, [
    { path: "docs/req.md", key: "parent", target: "docs/plan.md", status: "approved", targetStatus: "draft" },
  ]);
  const out = kb(dir, "audit");
  assert.match(out, /status chains \(an approved\/accepted\/active\/final record resting on a draft\/proposed one — its parent, its sole depends_on, or a proposed child\): 1/);
  assert.match(out, /docs\/req\.md — parent: docs\/plan\.md \(approved on draft\)/);
});

test("clean: removes .kbindex", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  assert.equal(existsSync(join(dir, ".kbindex")), true);
  kb(dir, "clean");
  assert.equal(existsSync(join(dir, ".kbindex")), false);
});

test("search: prints the anchor line", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  const out = kb(dir, "search", "complaints");
  assert.match(out, /:9\b/);
});

test("build: a directory excluded by config is indexed without its body", () => {
  const brief = ["---", "id: REQ-900", "title: Brief", "---", "", "## Section", "Customer brief text"].join("\n");
  const dir = project({ "docs/req/REQ-001.md": DOC, "docs/source-briefs/brief.md": brief });
  writeFileSync(
    join(dir, ".kbindex.json"),
    JSON.stringify({ exclude: ["**/source-briefs/**"] }),
  );
  kb(dir, "build");
  const index = JSON.parse(readFileSync(join(dir, ".kbindex", "index.json"), "utf8"));
  const record = index.records.find((r) => r.path === "docs/source-briefs/brief.md");
  assert.equal(record.id, "REQ-900");
  assert.equal(record.gist, "");
  assert.equal(record.anchor, null);
});

test("build: the index ignores itself", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  assert.equal(readFileSync(join(dir, ".kbindex", ".gitignore"), "utf8").trim(), "*");
});

test("build: a boilerplate line in a list is boilerplate too", () => {
  const doc = ["---", "id: REQ-002", "---", "", "- Date: 2026-11-09 - Status: draft"].join("\n");
  const dir = project({ "docs/req/REQ-002.md": doc });
  const out = kb(dir, "build");
  assert.match(out, /gist: 0 usable, 0 empty, 1 boilerplate, 0 short/);
});

test("invocation: --project without a value — a usage error, not a stack trace", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  const r = spawnSync(process.execPath, [KB, "build", "--project"], { encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.doesNotMatch(r.stderr, /TypeError/);
});

// The word "pallets" lives only in the body: the gist — the first paragraph without it,
// the face anchor — the section heading.
const BODY_DOC = [
  "---", "id: REQ-010", "title: Logistics", "status: draft", "---", "",
  "# REQ-010", "",
  "Logistics of the retail chain.",
  "",
  "## Warehouse",
  "The pallets arrive before noon.",
].join("\n");

test("build: sections.json is created, the report carries the section counter", () => {
  const dir = project({ "docs/req/REQ-010.md": BODY_DOC });
  const out = kb(dir, "build");
  assert.match(out, /sections: 2 \(body search\)/);
  const sections = JSON.parse(readFileSync(join(dir, ".kbindex", "sections.json"), "utf8"));
  assert.equal(sections.schema, 1);
  assert.equal(sections.docs.length, 1);
  assert.equal(sections.docs[0].path, "docs/req/REQ-010.md");
  assert.deepEqual(
    sections.docs[0].sections.map((s) => s.h),
    ["REQ-010", "Warehouse"],
  );
});

test("search: a word from the body is found with the section anchor", () => {
  const dir = project({ "docs/req/REQ-010.md": BODY_DOC });
  const out = kb(dir, "search", "pallets");
  assert.match(out, /REQ-010/);
  assert.match(out, /§Warehouse:11/);
});

test("search: the body is searched over the already built index", () => {
  const dir = project({ "docs/req/REQ-010.md": BODY_DOC });
  kb(dir, "build");
  const out = kb(dir, "search", "pallets");
  assert.match(out, /REQ-010/);
});

test("search: without sections.json the search stays face-only", () => {
  const dir = project({ "docs/req/REQ-010.md": BODY_DOC });
  kb(dir, "build");
  rmSync(join(dir, ".kbindex", "sections.json"));
  const out = kb(dir, "search", "pallets");
  assert.equal(out.trim(), "kb-index: no matches");
});

test("build: bodySearch false turns off the body index", () => {
  const dir = project({ "docs/req/REQ-010.md": BODY_DOC });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ bodySearch: false }));
  const out = kb(dir, "build");
  assert.match(out, /sections: 0 \(body search\)/);
  const sections = JSON.parse(readFileSync(join(dir, ".kbindex", "sections.json"), "utf8"));
  assert.deepEqual(sections.docs, []);
  const out2 = kb(dir, "search", "pallets");
  assert.equal(out2.trim(), "kb-index: no matches");
});

test("build: an excluded document yields no sections", () => {
  const brief = ["---", "id: REQ-900", "title: Brief", "---", "", "## Section", "Secret brief text"].join("\n");
  const dir = project({ "docs/req/REQ-010.md": BODY_DOC, "docs/source-briefs/brief.md": brief });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ exclude: ["**/source-briefs/**"] }));
  kb(dir, "build");
  const sections = JSON.parse(readFileSync(join(dir, ".kbindex", "sections.json"), "utf8"));
  assert.deepEqual(
    sections.docs.map((d) => d.path),
    ["docs/req/REQ-010.md"],
  );
  const out = kb(dir, "search", "secret");
  assert.equal(out.trim(), "kb-index: no matches");
});

const LINK_A = ["---", "id: REL-A", "title: Source", "---", "", "## One", "See [target](rel-b.md)."].join("\n");
const LINK_B = ["---", "id: REL-B", "title: Target", "parent: REL-A", "---", "", "## Two", "Text."].join("\n");

test("related: links in both directions, mutual ones first", () => {
  const dir = project({ "docs/rel-a.md": LINK_A, "docs/rel-b.md": LINK_B });
  const out = kb(dir, "related", "docs/rel-a.md");
  assert.match(out, /Source  \(docs\/rel-a\.md\)/);
  assert.match(out, /→ link: docs\/rel-b\.md — Target/);
  assert.match(out, /← parent: docs\/rel-b\.md/);
});

test("related: an id and a path without an extension are understood", () => {
  const dir = project({ "docs/rel-a.md": LINK_A, "docs/rel-b.md": LINK_B });
  assert.match(kb(dir, "related", "REL-B"), /Target/);
  assert.match(kb(dir, "related", "docs/rel-b"), /Target/);
});

test("related: an ambiguous id — an error with the candidate list", () => {
  const doc = (id) => ["---", `id: ${id}`, "---", "", "## S", "text"].join("\n");
  const dir = project({ "a/x.md": doc("DUP-1"), "b/y.md": doc("DUP-1") });
  const r = spawnSync(process.execPath, [KB, "related", "DUP-1", "--project", dir], { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /matches several documents/);
  assert.match(r.stderr, /a\/x\.md/);
  assert.match(r.stderr, /b\/y\.md/);
});

test("related: no neighbors — empty, but no error", () => {
  const dir = project({ "docs/rel-b.md": LINK_B });
  const out = kb(dir, "related", "docs/rel-b.md");
  assert.match(out, /no related documents/);
});

test("path: a chain between documents with the relation direction", () => {
  const dir = project({ "docs/rel-a.md": LINK_A, "docs/rel-b.md": LINK_B });
  const out = kb(dir, "path", "REL-A", "REL-B");
  assert.match(out, /docs\/rel-a\.md/);
  // rel-b also points back at rel-a by a resolved parent — a real relation,
  // cheaper than the link, and the weighted chain walks it.
  assert.match(out, /← parent ← docs\/rel-b\.md/);
  assert.match(out, /1 hop/);
  const back = kb(dir, "path", "REL-B", "REL-A");
  assert.match(back, /→ parent → docs\/rel-a\.md/);
});

test("path: no chain — an error", () => {
  const solo = ["---", "id: SOLO", "---", "", "## S", "text"].join("\n");
  const dir = project({ "docs/rel-a.md": LINK_A, "docs/rel-b.md": LINK_B, "docs/solo.md": solo });
  const r = spawnSync(process.execPath, [KB, "path", "REL-A", "SOLO", "--project", dir], { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no chain of documents/);
});

test("path: both arguments point at one document", () => {
  const dir = project({ "docs/rel-a.md": LINK_A });
  const r = spawnSync(process.execPath, [KB, "path", "REL-A", "docs/rel-a.md", "--project", dir], { encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /same document/);
});

test("build: the second build reuses unchanged documents (incremental)", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC, "docs/req/REQ-002.md": DOC });
  const first = kb(dir, "build");
  assert.doesNotMatch(first, /incremental:/); // no previous index — nothing to reuse
  const second = kb(dir, "build");
  assert.match(second, /incremental: 2 of 2 documents reused/);
  writeFileSync(join(dir, "docs", "req", "REQ-002.md"), `${DOC}\nchanged`);
  const third = kb(dir, "build");
  assert.match(third, /incremental: 1 of 2 documents reused/);
  const fourth = kb(dir, "build");
  assert.match(fourth, /incremental: 2 of 2 documents reused/); // the rebuild refreshed the record
});

test("search: the face carries the pipeline status tag", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC }); // DOC has "status: draft"
  kb(dir, "build");
  const out = kb(dir, "search", "complaints");
  assert.match(out, /\[draft\]/);
});

test("search: a body hit shows the answering line of its best section", () => {
  const dir = project({ "docs/req/REQ-010.md": BODY_DOC });
  const out = kb(dir, "search", "pallets");
  assert.match(out, /The pallets arrive before noon\./); // the line, not just the anchor
});

test("search: a typo in an id gets a did-you-mean line", () => {
  const doc = ["---", "id: REQ-018", "title: Point", "---", "", "## Section", "text"].join("\n");
  const dir = project({ "docs/req/REQ-018.md": doc });
  kb(dir, "build");
  const out = kb(dir, "search", "REQ-081");
  assert.match(out, /no matches/);
  assert.match(out, /did you mean: REQ-018 \(docs\/req\/REQ-018\.md\)\?/);
});

test("search: no matches and nothing within reach — no suggestion", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  const out = kb(dir, "search", "zanzibar");
  assert.equal(out.trim(), "kb-index: no matches");
});

test("search: --status narrows the corpus before the search", () => {
  const draft = ["---", "id: A-1", "status: draft", "---", "", "## S", "warehouse text"].join("\n");
  const done = ["---", "id: A-2", "status: approved", "---", "", "## S", "warehouse text"].join("\n");
  const dir = project({ "docs/a.md": draft, "docs/b.md": done });
  kb(dir, "build");
  assert.match(kb(dir, "search", "warehouse", "--status", "approved"), /A-2/);
  assert.equal(kb(dir, "search", "warehouse", "--status", "review").trim(), "kb-index: no matches");
});

test("search: --type and --service narrow by the frontmatter fields (the record's docType/service)", () => {
  // --type reads the record's docType field (frontmatter doc-type / type) — the
  // flag and the field have different names; the filter must meet the field.
  const br = ["---", "id: B-1", "doc-type: br", "service: warehouse", "---", "", "## S", "logistics text"].join("\n");
  const us = ["---", "id: B-2", "type: us", "---", "", "## S", "logistics text"].join("\n");
  const dir = project({ "docs/br.md": br, "docs/us.md": us });
  kb(dir, "build");
  assert.match(kb(dir, "search", "logistics", "--type", "br"), /B-1/);
  assert.match(kb(dir, "search", "logistics", "--type", "us"), /B-2/); // the bare `type` frontmatter key counts too
  assert.equal(kb(dir, "search", "logistics", "--type", "br", "--service", "nope").trim(), "kb-index: no matches");
  const serviced = kb(dir, "search", "logistics", "--service", "warehouse");
  assert.match(serviced, /B-1/);
  assert.doesNotMatch(serviced, /B-2/); // no service field — filtered out
});

test("search: --json honors --limit, caps the snippets and reports the truncation", () => {
  const doc = (i) =>
    ["---", `id: M-${i}`, "title: Procedure", "---", "", "Procedure document.", "", "## Steps", `Meridian calibration step ${i} runs.`].join("\n");
  const files = {};
  for (let i = 1; i <= 7; i++) files[`docs/m${i}.md`] = doc(i);
  const dir = project(files);
  kb(dir, "build");

  const limited = JSON.parse(kb(dir, "search", "meridian", "--json", "--limit", "3"));
  assert.equal(limited.body.length, 3);
  assert.equal(limited.truncated, 4); // 7 hits — 3 shown

  const full = JSON.parse(kb(dir, "search", "meridian", "--json"));
  assert.equal(full.body.length, 7);
  assert.equal(full.truncated, undefined); // within the default limit
  assert.equal(full.body.filter((hit) => hit.snippet !== null).length, 5); // the head answers, the tail is ids
  assert.equal(full.body.filter((hit) => hit.snippet === null).length, 2);
});

test("build: a UTF-8 BOM before the frontmatter does not eat the metadata", () => {
  const bom = ["\uFEFF---", "id: BOM-1", "title: Bombed", "---", "", "## S", "calibration text"].join("\n");
  const dir = project({ "docs/bom.md": bom });
  kb(dir, "build");
  const out = kb(dir, "search", "BOM-1"); // the id is a face hit only if the frontmatter parsed
  assert.match(out, /BOM-1/);
});

test("map: --json of the root (\".\") lists the root documents", () => {
  const dir = project({ "README.md": DOC.replace("REQ-001", "ROOT-1"), "docs/req/REQ-001.md": DOC });
  const parsed = JSON.parse(kb(dir, "map", ".", "--json"));
  assert.equal(parsed.dir, "");
  assert.equal(parsed.documents.length, 1);
  assert.equal(parsed.documents[0].path, "README.md");
});

test("map: a \"..\" segment is rejected, not walked out of the index", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  const r = spawnSync(process.execPath, [KB, "map", "../../somewhere", "--project", dir], { encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /not "\.\."/);
});

test("search: --json is machine output", () => {
  const dir = project({ "docs/req/REQ-010.md": BODY_DOC });
  const raw = kb(dir, "search", "pallets", "--json");
  const parsed = JSON.parse(raw);
  assert.equal(parsed.query, "pallets");
  assert.equal(parsed.face.length, 0);
  assert.equal(parsed.body.length, 1);
  assert.equal(parsed.body[0].path, "docs/req/REQ-010.md");
  assert.equal(parsed.body[0].snippet.text, "The pallets arrive before noon.");
});

test("search: the tail beyond five hits is paths only", () => {
  const doc = (id) => ["---", `id: ${id}`, "title: T", "---", "", "## S", "warehouse gist text"].join("\n");
  const files = {};
  for (let i = 1; i <= 7; i++) files[`docs/d${i}.md`] = doc(`W-${i}`);
  const dir = project(files);
  kb(dir, "build");
  const out = kb(dir, "search", "warehouse");
  assert.equal(out.match(/^ {7}\S/gm).length, 5); // five full faces — the rest is paths
  assert.match(out, /W-6/);
  assert.match(out, /W-7/);
});

test("search: the cut is announced with the --limit hint", () => {
  const doc = (id) => ["---", `id: ${id}`, "title: T", "---", "", "## S", "warehouse gist text"].join("\n");
  const files = {};
  for (let i = 1; i <= 7; i++) files[`docs/d${i}.md`] = doc(`W-${i}`);
  const dir = project(files);
  kb(dir, "build");
  const out = kb(dir, "search", "warehouse", "--limit", "3");
  assert.match(out, /… and 4 more \(--limit 3\)/);
});

test("related: the neighbor carries its gist", () => {
  const dir = project({ "docs/rel-a.md": LINK_A, "docs/rel-b.md": LINK_B });
  const out = kb(dir, "related", "docs/rel-a.md");
  assert.match(out, /→ link: docs\/rel-b\.md — Target/);
  assert.match(out, /^ {7}Text\./m); // the gist of the neighbor, indented under it
});

test("related: --json is machine output", () => {
  const dir = project({ "docs/rel-a.md": LINK_A, "docs/rel-b.md": LINK_B });
  const parsed = JSON.parse(kb(dir, "related", "REL-A", "--json"));
  assert.equal(parsed.path, "docs/rel-a.md");
  assert.equal(parsed.neighbors.length, 1);
  assert.equal(parsed.neighbors[0].path, "docs/rel-b.md");
  assert.equal(parsed.neighbors[0].gist, "Text.");
});

test("map: --json is the exact directory", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  const parsed = JSON.parse(kb(dir, "map", "docs/req", "--json"));
  assert.equal(parsed.dir, "docs/req");
  assert.equal(parsed.documents[0].id, "REQ-001");
  assert.equal(parsed.documents[0].gist, "Complaints from five channels of the store.");
});

test("search: a body hit is marked with ~, a face hit is not", () => {
  const dir = project({ "docs/req/REQ-010.md": BODY_DOC });
  const out = kb(dir, "search", "pallets");
  assert.match(out, /^~ REQ-010  docs\/req\/REQ-010\.md/m); // body tier
  const face = kb(dir, "search", "logistics");
  assert.match(face, /^REQ-010  docs\/req\/REQ-010\.md/m); // face tier, no mark
});

test("search: the default limit is ten", () => {
  const doc = (id) => ["---", `id: ${id}`, "title: T", "---", "", "## S", "warehouse gist text"].join("\n");
  const files = {};
  for (let i = 1; i <= 12; i++) files[`docs/d${i}.md`] = doc(`W-${i}`);
  const dir = project(files);
  kb(dir, "build");
  const out = kb(dir, "search", "warehouse");
  assert.match(out, /… and 2 more \(--limit 10\)/);
});

test("status: a fresh index says fresh, an edit is caught", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  assert.match(kb(dir, "status"), /index is fresh/);
  writeFileSync(join(dir, "docs", "req", "REQ-001.md"), `${DOC}\nchanged`);
  const out = kb(dir, "status");
  assert.match(out, /changed: 1/);
  assert.match(out, /index is stale — run build/);
});

test("status: no index — an invitation to build", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  assert.match(kb(dir, "status"), /no index — run build/);
});

test("audit: an excluded document and a mirror are never read — their broken links stay out", () => {
  const broken = ["---", "id: X-1", "---", "", "## S", "see [gone](missing.md)", ""].join("\n");
  const dir = project({
    "docs/a.md": DOC,
    "skills/m.md": broken,
    "roles/dev/skills/m.md": broken,
    "source-briefs/brief.md": ["---", "id: S-1", "---", "", "## S", "see [gone](missing.md)", ""].join("\n"),
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ derived: ["roles/**"], exclude: ["**/source-briefs/**"] }));
  const audit = JSON.parse(kb(dir, "audit", "--json"));
  assert.equal(audit.documents, 4);
  assert.equal(audit.mirrorDocuments, 1);
  assert.equal(audit.excludedDocuments, 1);
  // The canonical source is read once; its mirror and the excluded stub are never opened.
  assert.deepEqual(audit.brokenLinks, [{ path: "skills/m.md", target: "skills/missing.md" }]);
  assert.match(kb(dir, "audit"), /1 mirror record\(s\), 1 excluded record\(s\) — neither is read/);
});

test("graph: a marked Related block is parsed into typed weave edges and the marker is written", () => {
  const body = [
    "---", "id: A-1", "---", "", "## S", "text", "",
    "<!-- kb-weave:related -->", "## Related", "",
    "- related: [B-1](b.md) — shared pallet terms",
    "- depends_on: [b](b.md) — waits for the spec",
    "<!-- /kb-weave:related -->", "",
  ].join("\n");
  const dir = project({
    "docs/a.md": body,
    "docs/b.md": ["---", "id: B-1", "---", "", "## S", "pallet", ""].join("\n"),
  });
  kb(dir, "build");
  const graph = JSON.parse(kb(dir, "graph", "--json"));
  assert.deepEqual(graph.edges.filter((edge) => edge.kind === "weave"), [
    { from: "docs/a.md", to: "docs/b.md", kind: "weave", key: "depends_on" },
    { from: "docs/a.md", to: "docs/b.md", kind: "weave", key: "related" },
  ]);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, ".kbindex", "weave-edges.json"), "utf8")), { schema: 1, documents: 1, edges: 2 });
  assert.match(kb(dir, "related", "A-1"), /shared pallet terms/); // the reason rides on the edge
  assert.match(kb(dir, "search", "text"), /relations: depends_on 1, related 1/);

  // A hand-written Related section is prose, never an edge, and no marker is written.
  const plain = project({
    "docs/c.md": ["---", "id: C-1", "---", "", "## S", "text", "", "## Related", "", "- [d](d.md) — hand written", ""].join("\n"),
    "docs/d.md": ["---", "id: D-1", "---", "", "## S", "x", ""].join("\n"),
  });
  kb(plain, "build");
  assert.deepEqual(JSON.parse(kb(plain, "graph", "--json")).edges.filter((edge) => edge.kind === "weave"), []);
  assert.equal(existsSync(join(plain, ".kbindex", "weave-edges.json")), false);
});

test("audit: a dependency cycle is reported", () => {
  const doc = (id, parent) =>
    ["---", `id: ${id}`, `parent: ${parent}`, "---", "", "## S", "text"].join("\n");
  const dir = project({
    "docs/a.md": doc("CYC-A", "CYC-B"),
    "docs/b.md": doc("CYC-B", "CYC-C"),
    "docs/c.md": doc("CYC-C", "CYC-A"),
  });
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(parsed.cycles, [["docs/a.md", "docs/b.md", "docs/c.md"]]);
  assert.deepEqual(parsed.cycleKinds, ["unclassified"]);
  assert.deepEqual(parsed.cycleClasses, { declared: 0, mutual: 0, unclassified: 1 });
  const out = kb(dir, "audit");
  assert.match(out, /unclassified: docs\/a\.md → docs\/b\.md → docs\/c\.md → docs\/a\.md/);
});

test("audit: hub documents are listed with their in-degree by kind", () => {
  const hub = ["---", "id: HUB-1", "---", "", "## S", "hub gist"].join("\n");
  const pointed = (id) => ["---", `id: ${id}`, "parent: HUB-1", "---", "", "## S", "text"].join("\n");
  const mentioning = (id) => ["---", `id: ${id}`, "---", "", "## S", "see `docs/hub.md`"].join("\n");
  const dir = project({
    "docs/hub.md": hub,
    "docs/p1.md": pointed("P-1"),
    "docs/p2.md": pointed("P-2"),
    "docs/m1.md": mentioning("M-1"),
  });
  const out = kb(dir, "audit");
  assert.match(out, /hub documents \(most pointed at/);
  assert.match(out, /docs\/hub\.md — 0 links in, 2 relations in, 1 mentions in/);
});

test("audit: a mention does not end an orphan — the weak list names it", () => {
  const doc = (id, body) => ["---", `id: ${id}`, "---", "", "## S", body].join("\n");
  const dir = project({
    "docs/a.md": doc("A-1", "see `docs/b.md`"),
    "docs/b.md": doc("B-1", "text"),
    "docs/c.md": doc("C-1", "text"),
  });
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(parsed.orphans, ["docs/a.md", "docs/b.md", "docs/c.md"]); // the structural list is untouched
  assert.deepEqual(parsed.weakOrphans, ["docs/b.md"]);
  const out = kb(dir, "audit");
  assert.match(out, /orphan documents \(nothing points at them — no link and no relation resolves to them\): 3/);
  assert.match(out, /weak orphans \(strict orphans that only a mention reaches — a mention is not a relation\): 1/);
  assert.match(out, /orphans when mentions are counted \(strict orphans minus the weak ones\): 2/);
});

test("audit: a declared hierarchy cycle stays on the counter, not in the rows", () => {
  const parent = (id, children) => ["---", `id: ${id}`, `children: ${children}`, "---", "", "## S", "text"].join("\n");
  const child = (id, parent) => ["---", `id: ${id}`, `parent: ${parent}`, "---", "", "## S", "text"].join("\n");
  const dir = project({
    "docs/a.md": parent("CYC-A", "CYC-B"),
    "docs/b.md": child("CYC-B", "CYC-A"),
  });
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(parsed.cycleClasses, { declared: 1, mutual: 0, unclassified: 0 });
  const out = kb(dir, "audit");
  assert.match(out, /dependency cycles \(resolved relations that return to their start\): 1 — 1 declared hierarchy/);
  assert.doesNotMatch(out, /declared: docs\//);
});

test("audit: --json carries every section of the report", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.equal(parsed.documents, 1);
  assert.equal(parsed.gist.usable, 1);
  assert.deepEqual(parsed.cycles, []);
  assert.ok(Array.isArray(parsed.hubs));
  assert.ok(Array.isArray(parsed.duplicateIds));
  assert.ok(Array.isArray(parsed.orphans));
});

/** One dated commit of everything in the working tree — the git repository a
 *  freshness test needs, built on demand over a `project()` directory. */
function commitAll(dir, message, date) {
  execFileSync("git", ["add", "-A"], { cwd: dir });
  execFileSync(
    "git",
    ["-c", "user.name=test", "-c", "user.email=test@example.test", "-c", "commit.gpgsign=false", "commit", "-q", "-m", message],
    { cwd: dir, env: { ...process.env, GIT_AUTHOR_DATE: `${date}T10:00:00`, GIT_COMMITTER_DATE: `${date}T10:00:00` } },
  );
}

const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

test("audit: a draft committed 150 days ago is stale", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC }, { git: true });
  commitAll(dir, "init", daysAgo(150));
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.equal(parsed.freshness.source, "git");
  assert.deepEqual(parsed.staleDrafts, ["docs/req/REQ-001.md"]);
});

test("audit: last-updated later than the commit is not drift although the mtime is today", () => {
  const stamped = ["---", "id: N-2", "title: Stamped", "status: done", `last-updated: ${daysAgo(5)}`, "---", "", "## S", "text"].join("\n");
  const dir = project({ "docs/stamped.md": stamped }, { git: true });
  commitAll(dir, "init", daysAgo(150));
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.equal(parsed.freshness.source, "git");
  assert.deepEqual(parsed.drifted, []);
});

test("audit: in a plain directory freshness is silent and both lists are empty", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.equal(parsed.freshness.source, "none");
  assert.match(parsed.freshness.reason, /not a git repository/);
  assert.deepEqual(parsed.staleDrafts, []);
  assert.deepEqual(parsed.drifted, []);
});

test("path: --json carries the steps with their relations", () => {
  const dir = project({ "docs/rel-a.md": LINK_A, "docs/rel-b.md": LINK_B });
  const parsed = JSON.parse(kb(dir, "path", "REL-A", "REL-B", "--json"));
  assert.equal(parsed.from, "docs/rel-a.md");
  assert.equal(parsed.hops, 1);
  // The weighted chain prefers the resolved parent of rel-b over the plain link.
  assert.equal(parsed.steps[0].relation, "parent");
  assert.equal(parsed.steps[0].direction, "in");
});

test("search: a negative word strikes the hits that carry it", () => {
  const intake = ["---", "id: N-1", "title: Warehouse intake", "---", "", "## S", "text"].join("\n");
  const audit = ["---", "id: N-2", "title: Warehouse audit", "---", "", "## S", "text"].join("\n");
  const dir = project({ "docs/a.md": intake, "docs/b.md": audit });
  kb(dir, "build");
  const out = kb(dir, "search", "warehouse -audit");
  assert.match(out, /N-1/);
  assert.doesNotMatch(out, /N-2/);
});

test("search: aliases of the frontmatter are found", () => {
  const doc = [
    "---", "id: AL-1", "title: Inspection", "aliases: [пропускной пункт]",
    "---", "", "## S", "text",
  ].join("\n");
  const dir = project({ "docs/al.md": doc });
  const out = kb(dir, "search", "пропускной");
  assert.match(out, /AL-1/);
});

test("search: --updated-since keeps the touched documents", () => {
  const fresh = ["---", "id: U-1", "title: Recent", "last-updated: 2026-11-20", "---", "", "## S", "warehouse text"].join("\n");
  const old = ["---", "id: U-2", "title: Ancient", "last-updated: 2026-01-01", "---", "", "## S", "warehouse text"].join("\n");
  const dir = project({ "docs/fresh.md": fresh, "docs/old.md": old });
  kb(dir, "build");
  const out = kb(dir, "search", "warehouse", "--updated-since", "2026-11-01");
  assert.match(out, /U-1/);
  assert.doesNotMatch(out, /U-2/);
});

test("search: --updated-since with a malformed date is a usage error", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  const r = spawnSync(process.execPath, [KB, "search", "x", "--updated-since", "november", "--project", dir], { encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--updated-since needs a date YYYY-MM-DD/);
});

test("build: after the shape bump the previous index is not reused", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  // A stale 0.34-style index (no aliases, no shape in the fingerprint) must not
  // leak records forward: the first 0.35 build refuses to reuse it.
  const indexFile = join(dir, ".kbindex", "index.json");
  const stale = JSON.parse(readFileSync(indexFile, "utf8"));
  delete stale.config; // the old fingerprint — gone
  for (const record of stale.records) delete record.aliases;
  writeFileSync(indexFile, JSON.stringify(stale));
  const out = kb(dir, "build");
  assert.doesNotMatch(out, /incremental:/); // rebuilt in full, nothing reused
  const rebuilt = JSON.parse(readFileSync(indexFile, "utf8"));
  assert.deepEqual(rebuilt.records[0].aliases, []);
});

// A digest document: the body carries the §Scope heading the fact cites; the
// stamp is passed in ("" — no digest-of line at all).
const DIGEST_BODY = "# Point\n\n## Scope\nVehicles under 3.5 t only.";
const digestDoc = (stamp) =>
  [
    "---",
    "id: DG-1",
    "title: Point",
    "digest:",
    '  - "Serves light vehicles. [§Scope]"',
    ...(stamp ? [`digest-of: ${stamp}`] : []),
    "---",
    DIGEST_BODY,
  ].join("\n");

test("build: the report counts the digest states", () => {
  const dir = project({
    "docs/fresh.md": digestDoc(computeHash(DIGEST_BODY)),
    "docs/stale.md": digestDoc("0".repeat(40)),
    "docs/unverified.md": digestDoc(""),
    "docs/none.md": DOC,
  });
  const out = kb(dir, "build");
  assert.match(out, /digest: 1 fresh, 1 stale, 1 unverified, 1 none/);
});

test("build: a shape-2 index without the digest fields is not reused", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  // A shape-2 record has no digest, no stamp, no body hash — a record predating
  // the digest fields must not leak forward: the first shape-3 build refuses it.
  const indexFile = join(dir, ".kbindex", "index.json");
  const stale = JSON.parse(readFileSync(indexFile, "utf8"));
  delete stale.config;
  for (const record of stale.records) {
    delete record.digest;
    delete record.digestOf;
    delete record.bodyHash;
    delete record.digestIssues;
  }
  writeFileSync(indexFile, JSON.stringify(stale));
  const out = kb(dir, "build");
  assert.doesNotMatch(out, /incremental:/); // rebuilt in full, nothing reused
  const rebuilt = JSON.parse(readFileSync(indexFile, "utf8"));
  assert.deepEqual(rebuilt.records[0].digest, []);
  assert.equal(rebuilt.records[0].digestOf, "");
  assert.deepEqual(rebuilt.records[0].digestIssues, []);
  assert.match(rebuilt.records[0].bodyHash, /^[0-9a-f]{40}$/);
});

// A document linking with `%20` to a spaced-path neighbor; the link resolves
// only after the decode of shape 4.
const linkedThroughEscape = [
  "---", "id: B-1", "title: Bridge", "---", "",
  "# B-1", "", "## S", "see [a](with%20space/a.md)",
].join("\n");

test("audit: a %20 link to a known document keeps it out of the orphans", () => {
  const dir = project({ "docs/with space/a.md": DOC, "docs/b.md": linkedThroughEscape });
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(parsed.orphans.sort(), ["docs/b.md"]);
});

test("audit: a link to a file whose name holds %20 is not broken", () => {
  const dir = project({
    "docs/imgs/my img.png": "png",
    "docs/p.md": [
      "---", "id: P-1", "title: Picture", "---", "",
      "# P-1", "", "## S", "see [img](imgs/my%20img.png)",
    ].join("\n"),
  });
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(parsed.brokenLinks, []);
});

test("build: a shape-3 index whose links predate the decode is not reused", () => {
  const dir = project({ "docs/with space/a.md": DOC, "docs/b.md": linkedThroughEscape });
  kb(dir, "build");
  // A shape-3 record resolves no escaped link — its `links` miss the decoded
  // path and must not leak forward: the first shape-4 build refuses the index.
  const indexFile = join(dir, ".kbindex", "index.json");
  const stale = JSON.parse(readFileSync(indexFile, "utf8"));
  delete stale.config;
  for (const record of stale.records) if (record.path === "docs/b.md") record.links = [];
  writeFileSync(indexFile, JSON.stringify(stale));
  const out = kb(dir, "build");
  assert.doesNotMatch(out, /incremental:/); // rebuilt in full, nothing reused
  const rebuilt = JSON.parse(readFileSync(indexFile, "utf8"));
  const bridge = rebuilt.records.find((record) => record.path === "docs/b.md");
  assert.deepEqual(bridge.links, ["docs/with space/a.md"]);
});

test("build: a shape-4 index without the verdict is not reused", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  // A shape-4 record has no loadBearing — a record predating the verdict must
  // not leak forward: the first shape-5 build refuses the index.
  const indexFile = join(dir, ".kbindex", "index.json");
  const stale = JSON.parse(readFileSync(indexFile, "utf8"));
  delete stale.config;
  for (const record of stale.records) delete record.loadBearing;
  writeFileSync(indexFile, JSON.stringify(stale));
  const out = kb(dir, "build");
  assert.doesNotMatch(out, /incremental:/); // rebuilt in full, nothing reused
  const rebuilt = JSON.parse(readFileSync(indexFile, "utf8"));
  assert.equal(rebuilt.records[0].loadBearing, false);
});

test("audit: load-bearing documents are listed; a hub carries the mark", () => {
  const bearing = ["---", "id: HUB-LB", "load-bearing: true", "---", "", "## S", "hub gist"].join("\n");
  const rejected = ["---", "id: NO-LB", "load-bearing: false", "---", "", "## S", "gist"].join("\n");
  const pointed = (id) => ["---", `id: ${id}`, "parent: HUB-LB", "---", "", "## S", "text"].join("\n");
  const dir = project({
    "docs/hub.md": bearing,
    "docs/no.md": rejected,
    "docs/p1.md": pointed("P-1"),
    "docs/p2.md": pointed("P-2"),
  });
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(parsed.loadBearing, ["docs/hub.md"]); // the false verdict is not listed
  const out = kb(dir, "audit");
  assert.match(out, /load-bearing documents \(marked load-bearing in the frontmatter\): 1/);
  assert.match(out, /docs\/hub\.md — 0 links in, 2 relations in, 0 mentions in \[load-bearing\]/); // the mark, the in-degree order kept
});

test("digest: the four verdict wordings", () => {
  const dir = project({
    "docs/fresh.md": digestDoc(computeHash(DIGEST_BODY)),
    "docs/stale.md": digestDoc("0".repeat(40)),
    "docs/unverified.md": digestDoc(""),
    "docs/none.md": DOC,
  });
  const fresh = kb(dir, "digest", "docs/fresh.md");
  assert.match(fresh, /^docs\/fresh\.md$/m);
  assert.match(fresh, /digest: fresh — digest-of [0-9a-f]{8} matches the body/);
  assert.match(fresh, /^  1\. Serves light vehicles\. \[§Scope\]$/m);
  assert.match(fresh, /body hash: [0-9a-f]{40}/);
  assert.doesNotMatch(fresh, /issues:/);

  const stale = kb(dir, "digest", "docs/stale.md");
  assert.match(
    stale,
    /digest: STALE — the body changed after the digest was written \(digest-of 00000000, body [0-9a-f]{8}\)/,
  );

  const unverified = kb(dir, "digest", "docs/unverified.md");
  assert.match(unverified, /digest: unverified — the digest carries no digest-of stamp/);

  const none = kb(dir, "digest", "docs/none.md");
  assert.match(none, /digest: none — the document carries no digest/);
  assert.equal(none.trim().split("\n").length, 3); // the path, the verdict, the stamp
});

test("digest: a dead heading lands under the issues head", () => {
  const doc = [
    "---",
    "id: DG-2",
    "digest:",
    '  - "Claim one. [§Scope]"',
    '  - "Gone. [§Nowhere]"',
    `digest-of: ${computeHash(DIGEST_BODY)}`,
    "---",
    DIGEST_BODY,
  ].join("\n");
  const dir = project({ "docs/gone.md": doc });
  const out = kb(dir, "digest", "docs/gone.md");
  assert.match(out, /issues: 1/);
  assert.match(out, /^ {2}fact 2: anchor §Nowhere is not a heading of the body$/m);
});

test("digest: --json is one object", () => {
  const dir = project({ "docs/fresh.md": digestDoc(computeHash(DIGEST_BODY)) });
  const parsed = JSON.parse(kb(dir, "digest", "docs/fresh.md", "--json"));
  assert.equal(parsed.path, "docs/fresh.md");
  assert.equal(parsed.state, "fresh");
  assert.deepEqual(parsed.digest, ["Serves light vehicles. [§Scope]"]);
  assert.equal(parsed.digestOf, computeHash(DIGEST_BODY));
  assert.equal(parsed.bodyHash, computeHash(DIGEST_BODY));
  assert.deepEqual(parsed.issues, []);
});

test("digest: an unknown target — the related error, exit 1", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  const r = spawnSync(process.execPath, [KB, "digest", "no-such-doc", "--project", dir], { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no document for "no-such-doc"/);
});

test("digest: the path is used as is even when the index does not carry it", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  writeFileSync(join(dir, "docs", "new.md"), digestDoc(computeHash(DIGEST_BODY)));
  const out = kb(dir, "digest", "docs/new.md");
  assert.match(out, /^docs\/new\.md$/m);
  assert.match(out, /digest: fresh/);
});

test("search: a fresh digest carries the digest tag, a document without one does not", () => {
  const dir = project({
    "docs/fresh.md": digestDoc(computeHash(DIGEST_BODY)),
    "docs/none.md": DOC,
  });
  kb(dir, "build");
  const out = kb(dir, "search", "vehicles");
  assert.match(out, /DG-1  docs\/fresh\.md( \(changed \d{4}-\d{2}-\d{2}\))?  \[digest\]/);

  const parsed = JSON.parse(kb(dir, "search", "vehicles", "--json"));
  const hit = parsed.face.find((entry) => entry.path === "docs/fresh.md") || parsed.body.find((entry) => entry.path === "docs/fresh.md");
  assert.equal(hit.digest, true);

  const plain = kb(dir, "search", "complaints");
  assert.match(plain, /REQ-001/);
  assert.doesNotMatch(plain, /digest/);
});

// ---- the supersedes edge ----

const SUP_OLD = ["---", "id: SUP-OLD", "status: superseded by SUP-NEW", "---", "", "## S", "text"].join("\n");
const SUP_NEW = ["---", "id: SUP-NEW", "supersedes: SUP-OLD", "---", "", "## S", "text"].join("\n");

test("related: the supersedes edge prints with its arrow", () => {
  const dir = project({ "docs/sup-old.md": SUP_OLD, "docs/sup-new.md": SUP_NEW });
  const out = kb(dir, "related", "docs/sup-new.md");
  assert.match(out, /→ supersedes: docs\/sup-old\.md/);
});

test("audit: --json carries the supersession findings", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.ok(Array.isArray(parsed.supersession));
  assert.deepEqual(parsed.supersession, []);
});

test("audit: a supersedes finding is reported next to the broken links", () => {
  const draft = ["---", "id: DRAFT-1", "status: draft", "---", "", "## S", "text"].join("\n");
  const eager = ["---", "id: EAGER-1", "supersedes: DRAFT-1", "---", "", "## S", "text"].join("\n");
  const dir = project({ "docs/draft.md": draft, "docs/eager.md": eager });
  const out = kb(dir, "audit");
  assert.match(out, /^supersession \([^)]+\): 1$/m);
  assert.match(out, /^ {2}docs\/eager\.md — supersedes "DRAFT-1" → docs\/draft\.md/m);
});

test("audit: every counter line carries its criterion", () => {
  const doc = (id, extra = []) => ["---", `id: ${id}`, ...extra, "---", "", "## S", "prose"].join("\n");
  // A bare heading and no prose — no gist; a body without ##/### — no anchor.
  const bare = ["---", "id: BARE-1", "---", "", "# Bare", "some prose, no sections"].join("\n");
  const dir = project({
    "docs/hub.md": doc("HUB-1"),
    "docs/p1.md": doc("P-1", ["parent: HUB-1"]),
    "docs/p2.md": doc("P-2", ["parent: HUB-1"]),
    "docs/dup1.md": doc("DUP-1"),
    "docs/dup2.md": doc("DUP-1"),
    "docs/t1.md": doc("SPEC-NNN"),
    "docs/t2.md": doc("SPEC-NNN"),
    "a/REL-1.md": doc("REL-1"),
    "b/REL-1.md": doc("REL-1"),
    "docs/linking.md": doc("LINK-1", ["parent: REL-1", "supersedes: GONE-9"]),
    "docs/broken.md": doc("BRK-1", []),
    "docs/bare.md": bare,
  }, { git: true });
  // A broken link row from docs/broken.md to a missing document.
  const withBroken = ["---", "id: BRK-2", "---", "", "## S", "see [gone](missing.md)"].join("\n");
  writeFileSync(join(dir, "docs", "broken.md"), withBroken);
  commitAll(dir, "init", daysAgo(150)); // a 150-day-old draft ages out; the stale stamp drifts
  const out = kb(dir, "audit");
  const counterLines = out
    .split("\n")
    .filter((line) => line && !line.startsWith(" ") && line !== "kb-index audit");
  assert.ok(counterLines.length >= 11, `expected the counter lines, got ${counterLines.length}`);
  for (const line of counterLines) {
    assert.match(line, /^[a-z][^:(]*\([^)]+\): (?:\d|n\/a)/, `counter line without its criterion: ${line}`);
  }

  // The silent freshness shape: a plain directory dates nothing.
  const plain = kb(project({ "docs/req/REQ-001.md": DOC }), "audit");
  const plainCounters = plain
    .split("\n")
    .filter((line) => line && !line.startsWith(" ") && line !== "kb-index audit");
  for (const line of plainCounters) {
    assert.match(line, /^[a-z][^:(]*\([^)]+\): (?:\d|n\/a)/, `counter line without its criterion: ${line}`);
  }
  assert.match(plain, /freshness \(how the documents are dated\): n\/a/);
});

// ---- health: the knowledge contract ----

const healthConfig = (dir, patterns) =>
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ digestRequired: patterns }));

test("health: no configuration — nothing required, verdict n/a", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  const out = kb(dir, "health"); // exit 0 — execFileSync would throw otherwise
  assert.match(out, /digestRequired is not configured — nothing to hold to the contract/);
  assert.match(out, /verdict: n\/a/);
});

test("health: each state counts under its contract", () => {
  const dir = project({
    "docs/fresh.md": digestDoc(computeHash(DIGEST_BODY)),
    "docs/stale.md": digestDoc("0".repeat(40)),
    "docs/unverified.md": digestDoc(""),
    "docs/none.md": DOC,
  });
  healthConfig(dir, ["docs/*.md"]);
  const out = kb(dir, "health");
  assert.match(out, /digestRequired: docs\/\*\.md — 4 documents/);
  assert.match(out, /coverage: fresh 1 of 4, none 1, unverified 1/);
  assert.match(out, /freshness: 1 stale/);
  assert.match(out, /^ {2}docs\/none\.md — none$/m);
  assert.match(out, /^ {2}docs\/stale\.md — stale$/m);
  assert.match(out, /verdict: fail/);
});

test("health: a dead heading counts under grounding", () => {
  const doc = [
    "---",
    "id: DG-3",
    "digest:",
    '  - "Gone. [§Nowhere]"',
    `digest-of: ${computeHash(DIGEST_BODY)}`,
    "---",
    DIGEST_BODY,
  ].join("\n");
  const dir = project({ "docs/gone.md": doc });
  healthConfig(dir, ["docs/*.md"]);
  const out = kb(dir, "health");
  assert.match(out, /grounding: 1 with issues/);
  assert.match(out, /^ {2}docs\/gone\.md — fresh, 1 issue:$/m);
  assert.match(out, /^ {4}fact 1: anchor §Nowhere is not a heading of the body$/m);
  assert.match(out, /verdict: fail/);
});

test("health: a record made stale on disk after the build is re-read, not trusted", () => {
  const dir = project({ "docs/fresh.md": digestDoc(computeHash(DIGEST_BODY)) });
  healthConfig(dir, ["docs/*.md"]);
  kb(dir, "build");
  // The record says fresh; the body moved after the build — the stat gate must
  // send it to a re-read, and the re-read must say stale.
  writeFileSync(join(dir, "docs", "fresh.md"), `${digestDoc(computeHash(DIGEST_BODY))}\nappended`);
  const out = kb(dir, "health");
  assert.match(out, /freshness: 1 stale/);
  assert.match(out, /verdict: fail/);
});

test("health: a required path that is also excluded fails the verdict", () => {
  const dir = project({
    "docs/fresh.md": digestDoc(computeHash(DIGEST_BODY)),
    "docs/source-briefs/brief.md": DOC,
  });
  writeFileSync(
    join(dir, ".kbindex.json"),
    JSON.stringify({ exclude: ["**/source-briefs/**"], digestRequired: ["docs/*.md", "**/source-briefs/**"] }),
  );
  const out = kb(dir, "health");
  assert.match(out, /excluded \(required, but excluded by the configuration\): 1/);
  assert.match(out, /^ {2}docs\/source-briefs\/brief\.md$/m);
  assert.match(out, /verdict: fail/);
});

test("health: --json is one object", () => {
  const dir = project({
    "docs/fresh.md": digestDoc(computeHash(DIGEST_BODY)),
    "docs/none.md": DOC,
  });
  healthConfig(dir, ["docs/*.md"]);
  const parsed = JSON.parse(kb(dir, "health", "--json"));
  assert.equal(parsed.configured, true);
  assert.deepEqual(parsed.patterns, ["docs/*.md"]);
  assert.equal(parsed.documents, 2);
  assert.deepEqual(parsed.coverage.map((entry) => entry.path), ["docs/none.md"]);
  assert.deepEqual(parsed.freshness, []);
  assert.deepEqual(parsed.excluded, []);
  assert.equal(parsed.below.length, 1);
  assert.equal(parsed.verdict, "fail");
});

test("search and map: the change date rides the hits when git answers", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC }, { git: true });
  commitAll(dir, "init", daysAgo(150));
  const out = kb(dir, "search", "complaints");
  assert.match(out, /changed \d{4}-\d{2}-\d{2}/);
  const searched = JSON.parse(kb(dir, "search", "complaints", "--json"));
  assert.match(searched.face[0].changed, /^\d{4}-\d{2}-\d{2}$/);
  const mapped = JSON.parse(kb(dir, "map", "docs/req", "--json"));
  assert.match(mapped.documents[0].changed, /^\d{4}-\d{2}-\d{2}$/);
  const mapText = kb(dir, "map", "docs");
  assert.match(mapText, /\| Changed \|/);
  assert.match(mapText, /\d{4}-\d{2}-\d{2}/);
});

test("search and map: a plain corpus stays silent about dates", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  const out = kb(dir, "search", "complaints");
  assert.doesNotMatch(out, /changed/);
  const searched = JSON.parse(kb(dir, "search", "complaints", "--json"));
  assert.ok(!("changed" in searched.face[0]));
  const mapped = JSON.parse(kb(dir, "map", "docs/req", "--json"));
  assert.ok(!("changed" in mapped.documents[0]));
  const mapText = kb(dir, "map", "docs");
  assert.ok(!mapText.includes("Changed"));
});

// ---- delta: what the index does not describe ----

const DOC2 = [
  "---", "id: REQ-002", "title: Returns", "status: draft", "doc-type: br", "---", "",
  "# REQ-002", "", "## Scope", "Returns within thirty days.", "",
].join("\n");

test("delta: names what changed, appeared and vanished, with the live face", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC, "docs/req/REQ-000.md": DOC });
  kb(dir, "build");
  writeFileSync(join(dir, "docs", "req", "REQ-001.md"), DOC.replace("Complaints from five channels", "Complaints from six channels"));
  writeFileSync(join(dir, "docs", "req", "REQ-002.md"), DOC2);
  rmSync(join(dir, "docs", "req", "REQ-000.md"));
  const out = kb(dir, "delta");
  assert.match(out, /3 documents differ from the index \(1 changed, 1 added, 1 removed\)/);
  assert.match(out, /changed: docs\/req\/REQ-001\.md/);
  assert.match(out, /REQ-001  Collection/);
  assert.match(out, /Complaints from six channels/); // the live gist, not the indexed one
  assert.match(out, /added: docs\/req\/REQ-002\.md/);
  assert.match(out, /removed: docs\/req\/REQ-000\.md/);
});

test("delta: an index in sync says so; no index asks for a build", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  assert.match(kb(dir, "delta"), /index is in sync/);
  const bare = project({ "docs/req/REQ-001.md": DOC });
  assert.match(kb(bare, "delta"), /no index — run build/);
});

test("delta: --json carries the faces and writes nothing", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  writeFileSync(join(dir, "docs", "req", "REQ-002.md"), DOC2);
  const before = readFileSync(join(dir, ".kbindex", "index.json"), "utf8");
  const report = JSON.parse(kb(dir, "delta", "--json"));
  assert.deepEqual(report.added.map((f) => f.path), ["docs/req/REQ-002.md"]);
  assert.equal(report.added[0].id, "REQ-002");
  assert.equal(report.added[0].anchor.heading, "Scope");
  assert.deepEqual(report.changed, []);
  assert.deepEqual(report.missing, []);
  assert.equal(readFileSync(join(dir, ".kbindex", "index.json"), "utf8"), before);
});

// ---- search: the index never lies by omission ----

test("search: a lagging index stamps the output; a fresh one does not", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  assert.doesNotMatch(kb(dir, "search", "complaints"), /^index:/m);
  writeFileSync(join(dir, "docs", "req", "REQ-002.md"), DOC2);
  assert.match(kb(dir, "search", "complaints"), /^index: 0 changed, 1 added, 0 removed since the last build/m);
});

test("search: no matches still carries the stamp", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  writeFileSync(join(dir, "docs", "req", "REQ-002.md"), DOC2);
  const out = kb(dir, "search", "nothingmatchesthis");
  assert.match(out, /no matches/);
  assert.match(out, /^index: 0 changed, 1 added, 0 removed/m);
});

test("search --json: stale carries the counts, absent when in sync", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  assert.equal(JSON.parse(kb(dir, "search", "complaints", "--json")).stale, undefined);
  writeFileSync(join(dir, "docs", "req", "REQ-002.md"), DOC2);
  assert.deepEqual(JSON.parse(kb(dir, "search", "complaints", "--json")).stale, { changed: 0, added: 1, missing: 0 });
});

test("build: an index without the relation fields is not reused", () => {
  const doc = (id, extra = []) => ["---", `id: ${id}`, ...extra, "---", "", "## S", "text"].join("\n");
  const dir = project({
    "docs/a.md": doc("A-1"),
    "docs/b.md": doc("B-1", ["related: [A-1]", "depends-on: [A-1]"]),
  });
  kb(dir, "build");
  const indexFile = join(dir, ".kbindex", "index.json");
  const stale = JSON.parse(readFileSync(indexFile, "utf8"));
  delete stale.config; // the older fingerprint — gone
  for (const record of stale.records) {
    delete record.related;
    delete record["depends-on"];
  }
  writeFileSync(indexFile, JSON.stringify(stale));
  const out = kb(dir, "build");
  assert.doesNotMatch(out, /incremental:/); // rebuilt in full, nothing reused
  const rebuilt = JSON.parse(readFileSync(indexFile, "utf8"));
  const b = rebuilt.records.find((record) => record.path === "docs/b.md");
  assert.deepEqual(b.related, ["A-1"]);
  assert.deepEqual(b["depends-on"], ["A-1"]);
  assert.deepEqual(
    b.refs.map((entry) => [entry.key, entry.resolved]),
    [
      ["depends_on", "docs/a.md"],
      ["related", "docs/a.md"],
    ],
  );
});

test("build: the report names the mirror groups and the canonical documents", () => {
  const body = ["---", "id: A-1", "---", "", "## S", "text"].join("\n");
  const dir = project({
    "skills/a.md": body,
    "roles/dev/skills/a.md": body,
    "roles/qa/skills/a.md": body,
    "docs/b.md": ["---", "id: B-1", "---", "", "## S", "text"].join("\n"),
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ derived: ["roles/**"] }));
  const out = kb(dir, "build");
  assert.match(out, /mirrors: 1 group\(s\), 2 mirror record\(s\)/);
  assert.match(out, /canonical: 2 documents/);
});

test("audit: orphans and hubs count canonical documents only", () => {
  const body = ["---", "id: A-1", "---", "", "## S", "text"].join("\n");
  const pointer = ["---", "id: P-1", "parent: A-1", "---", "", "## S", "see `skills/a.md`"].join("\n");
  const dir = project({
    "skills/a.md": body,
    "roles/dev/skills/a.md": body,
    "docs/p.md": pointer,
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ derived: ["roles/**"] }));
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(parsed.orphans, ["docs/p.md"]); // the mirror is not a document of its own
  assert.deepEqual(parsed.hubs.map((hub) => hub.path), ["skills/a.md"]);
});

// ---- suggest: lexical neighbours, read-only ----

const SUGGEST_DOCS = {
  "docs/a.md": ["---", "id: A-1", "title: Pallet intake", "---", "", "## S", "pallet dock warehouse receiving\n"].join("\n"),
  "docs/b.md": ["---", "id: B-1", "title: Pallet storage", "---", "", "## S", "pallet dock storage capacity\n"].join("\n"),
  "docs/c.md": ["---", "id: C-1", "title: Invoice ledger", "---", "", "## S", "invoice tax ledger posting\n"].join("\n"),
};

test("suggest: without an index it answers not indexed and builds nothing", () => {
  const dir = project(SUGGEST_DOCS);
  const out = kb(dir, "suggest", "docs/a.md");
  assert.match(out, /not indexed/i);
  assert.equal(existsSync(join(dir, ".kbindex")), false);
});

test("suggest: the closest document by shared terms is ranked first; --json carries paths, scores, reasons and no body text", () => {
  const dir = project(SUGGEST_DOCS);
  kb(dir, "build");
  const out = kb(dir, "suggest", "docs/a.md");
  assert.match(out, /docs\/b\.md/);
  assert.match(out, /pallet/);
  const parsed = JSON.parse(kb(dir, "suggest", "docs/a.md", "--json"));
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].path, "docs/a.md");
  assert.equal(parsed.entries[0].suggestions[0].path, "docs/b.md");
  assert.ok(parsed.entries[0].suggestions[0].shared.includes("pallet"));
  assert.ok(!JSON.stringify(parsed).includes("receiving")); // no body text copied
});

test("suggest: --limit bounds the list", () => {
  const dir = project(SUGGEST_DOCS);
  kb(dir, "build");
  const parsed = JSON.parse(kb(dir, "suggest", "docs/a.md", "--limit", "1", "--json"));
  assert.equal(parsed.entries[0].suggestions.length, 1);
});

test("suggest: --all returns one entry per canonical document sorted by path and writes nothing", () => {
  const dir = project(SUGGEST_DOCS);
  kb(dir, "build");
  const before = readFileSync(join(dir, ".kbindex", "index.json"), "utf8");
  const parsed = JSON.parse(kb(dir, "suggest", "--all", "--json"));
  assert.deepEqual(parsed.entries.map((entry) => entry.path), ["docs/a.md", "docs/b.md", "docs/c.md"]);
  assert.equal(readFileSync(join(dir, ".kbindex", "index.json"), "utf8"), before);
});

test("suggest: --orphans suggests for every canonical orphan", () => {
  const dir = project({
    ...SUGGEST_DOCS,
    "docs/hub.md": ["---", "id: HUB-1", "---", "", "## S", "hub gist text\n"].join("\n"),
    "docs/pointer.md": ["---", "id: P-1", "parent: HUB-1", "---", "", "## S", "points at the hub\n"].join("\n"),
  });
  kb(dir, "build");
  const parsed = JSON.parse(kb(dir, "suggest", "--orphans", "--json"));
  const paths = parsed.entries.map((entry) => entry.path);
  assert.ok(!paths.includes("docs/hub.md")); // the hub is referenced
  assert.ok(paths.includes("docs/a.md"));
});

test("suggest: a mirror is never suggested — its canonical document is", () => {
  const body = ["---", "id: A-1", "---", "", "## S", "pallet dock warehouse\n"].join("\n");
  const other = ["---", "id: B-1", "---", "", "## S", "pallet dock storage\n"].join("\n");
  const dir = project({
    "skills/a.md": body,
    "roles/dev/skills/a.md": body,
    "docs/b.md": other,
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ derived: ["roles/**"] }));
  kb(dir, "build");
  const parsed = JSON.parse(kb(dir, "suggest", "docs/b.md", "--json"));
  const paths = parsed.entries[0].suggestions.map((entry) => entry.path);
  assert.ok(paths.includes("skills/a.md"));
  assert.ok(!paths.some((p) => p.startsWith("roles/")));
});

test("suggest: a stale index prints the same stamp search prints", () => {
  const dir = project(SUGGEST_DOCS);
  kb(dir, "build");
  writeFileSync(join(dir, "docs", "a.md"), SUGGEST_DOCS["docs/a.md"] + "\nextra line\n");
  const out = kb(dir, "suggest", "docs/a.md");
  assert.match(out, /^index: 1 changed, 0 added, 0 removed since the last build/m);
});

test("suggest --emit-patch: a stale index carries the same stamp as plain suggest", () => {
  const dir = project(SUGGEST_DOCS);
  kb(dir, "build");
  writeFileSync(join(dir, "docs", "a.md"), SUGGEST_DOCS["docs/a.md"] + "\nextra line\n");
  const out = kb(dir, "suggest", "docs/a.md", "--emit-patch");
  assert.match(out, /^index: 1 changed, 0 added, 0 removed since the last build — these suggestions may lag the files/m);
  const fresh = project(SUGGEST_DOCS);
  kb(fresh, "build");
  assert.doesNotMatch(kb(fresh, "suggest", "docs/a.md", "--emit-patch"), /^index: /m);
});

// ---- graph and backlinks: the edge list as data ----

const GRAPH_DOCS = {
  "docs/a.md": ["---", "id: A-1", "parent: B-1", "---", "", "## S", "see [b](b.md) and `docs/c.md`\n"].join("\n"),
  "docs/b.md": ["---", "id: B-1", "---", "", "## S", "receiving dock text\n"].join("\n"),
  "docs/c.md": ["---", "id: C-1", "---", "", "## S", "ledger text\n"].join("\n"),
};

test("graph --json: canonical nodes and typed edges with their keys", () => {
  const dir = project(GRAPH_DOCS);
  kb(dir, "build");
  const parsed = JSON.parse(kb(dir, "graph", "--json"));
  assert.deepEqual(parsed.nodes, ["docs/a.md", "docs/b.md", "docs/c.md"]);
  const kinds = parsed.edges.map((edge) => [edge.from, edge.to, edge.kind, edge.key]);
  assert.deepEqual(kinds, [
    ["docs/a.md", "docs/b.md", "link", "link"],
    ["docs/a.md", "docs/b.md", "ref", "parent"],
    ["docs/a.md", "docs/c.md", "mention", "mention"],
  ]);
});

test("graph --json: --kind filters the edges and an unknown kind is a usage error", () => {
  const dir = project(GRAPH_DOCS);
  kb(dir, "build");
  const parsed = JSON.parse(kb(dir, "graph", "--json", "--kind", "mention"));
  assert.deepEqual(parsed.edges.map((edge) => edge.kind), ["mention"]);
  const bad = spawnSync(process.execPath, [KB, "graph", "--json", "--kind", "nope", "--project", dir], { encoding: "utf8" });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /--kind needs/);
});

test("graph: mirrors appear as nodes only when asked", () => {
  const body = ["---", "id: M-1", "---", "", "## S", "text\n"].join("\n");
  const dir = project({ ...GRAPH_DOCS, "skills/m.md": body, "roles/dev/skills/m.md": body });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ derived: ["roles/**"] }));
  kb(dir, "build");
  const plain = JSON.parse(kb(dir, "graph", "--json"));
  assert.ok(!plain.nodes.some((node) => node.startsWith("roles/")));
  const withMirrors = JSON.parse(kb(dir, "graph", "--json", "--mirrors"));
  assert.ok(withMirrors.nodes.includes("roles/dev/skills/m.md"));
  assert.ok(withMirrors.nodes.includes("skills/m.md"));
});

test("graph: the text mode names the counts by kind", () => {
  const dir = project(GRAPH_DOCS);
  kb(dir, "build");
  const out = kb(dir, "graph");
  assert.match(out, /edges: 3 \(link 1, mention 1, ref 1, weave 0\)/);
});

test("backlinks: every document pointing at the target, grouped by kind", () => {
  const dir = project(GRAPH_DOCS);
  kb(dir, "build");
  const out = kb(dir, "backlinks", "docs/b.md");
  assert.match(out, /docs\/b\.md/);
  assert.match(out, /backlinks: 2 \(link 1, mention 0, ref 1, weave 0\)/);
  assert.match(out, /  link:\n    docs\/a\.md/);
  assert.match(out, /  ref:\n    docs\/a\.md \(parent\)/);
  const parsed = JSON.parse(kb(dir, "backlinks", "docs/b.md", "--json"));
  assert.deepEqual(parsed.backlinks.map((entry) => [entry.from, entry.kind, entry.key]), [
    ["docs/a.md", "link", "link"],
    ["docs/a.md", "ref", "parent"],
  ]);
  assert.deepEqual(parsed.byKind, { link: 1, mention: 0, ref: 1, weave: 0 });
});

test("backlinks: an ambiguous argument returns candidates instead of a guess", () => {
  const doc = (id) => ["---", `id: ${id}`, "---", "", "## S", "text\n"].join("\n");
  const dir = project({ "x/a.md": doc("DUP-1"), "y/b.md": doc("DUP-1"), "docs/t.md": doc("T-1") });
  kb(dir, "build");
  const r = spawnSync(process.execPath, [KB, "backlinks", "DUP-1", "--project", dir], { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /matches several documents/);
  assert.match(r.stderr, /x\/a\.md/);
  assert.match(r.stderr, /y\/b\.md/);
});

test("graph and backlinks: a stale index prints the stamp search prints", () => {
  const dir = project(GRAPH_DOCS);
  kb(dir, "build");
  writeFileSync(join(dir, "docs", "a.md"), GRAPH_DOCS["docs/a.md"] + "\nmore\n");
  assert.match(kb(dir, "graph"), /^index: 1 changed, 0 added, 0 removed since the last build/m);
  assert.match(kb(dir, "backlinks", "docs/b.md"), /^index: 1 changed, 0 added, 0 removed since the last build/m);
});

// ---- export: the knowledge map as a committed file ----

test("export: prints the map and writes nothing; a missing index answers not indexed", () => {
  const dir = project(GRAPH_DOCS);
  const empty = spawnSync(process.execPath, [KB, "export", "--project", dir], { encoding: "utf8" });
  assert.equal(empty.status, 0);
  assert.match(empty.stdout, /not indexed/i);
  assert.equal(existsSync(join(dir, ".kbindex")), false);
  kb(dir, "build");
  const before = readFileSync(join(dir, ".kbindex", "index.json"), "utf8");
  const out = kb(dir, "export");
  assert.match(out, /# Knowledge map/);
  assert.match(out, /Index state: 3 records, 3 canonical documents, shape \d+/);
  assert.equal(readFileSync(join(dir, ".kbindex", "index.json"), "utf8"), before);
  assert.equal(existsSync(join(dir, "docs", "KNOWLEDGE-MAP.md")), false);
});

test("export --write: writes exactly the configured path and nothing else", () => {
  const dir = project(GRAPH_DOCS);
  writeFileSync(
    join(dir, ".kbindex.json"),
    JSON.stringify({ exclude: ["docs/KNOWLEDGE-MAP.md"], conventions: ["docs/KNOWLEDGE-MAP.md"] }),
  );
  kb(dir, "build");
  kb(dir, "export", "--write");
  const written = readFileSync(join(dir, "docs", "KNOWLEDGE-MAP.md"), "utf8");
  assert.match(written, /generated by `node skills\/kb-index\/scripts\/kb\.mjs export --write`/i);
  const before = readFileSync(join(dir, "docs", "KNOWLEDGE-MAP.md"), "utf8");
  kb(dir, "export", "--write");
  assert.equal(readFileSync(join(dir, "docs", "KNOWLEDGE-MAP.md"), "utf8"), before); // deterministic

  writeFileSync(
    join(dir, ".kbindex.json"),
    JSON.stringify({
      knowledgeMap: "docs/MAP-OUT.md",
      exclude: ["docs/KNOWLEDGE-MAP.md", "docs/MAP-OUT.md"],
      conventions: ["docs/KNOWLEDGE-MAP.md", "docs/MAP-OUT.md"],
    }),
  );
  kb(dir, "export", "--write");
  assert.equal(existsSync(join(dir, "docs", "MAP-OUT.md")), true);
  assert.equal(readFileSync(join(dir, "docs", "KNOWLEDGE-MAP.md"), "utf8"), before); // the old path untouched
});

test("export --write: writes the map on a clean clone, with no stored index", () => {
  // The store is never committed, so the command compliance names as the way
  // out of a stale map must work where no build has ever run.
  const dir = project(GRAPH_DOCS);
  writeFileSync(
    join(dir, ".kbindex.json"),
    JSON.stringify({ exclude: ["docs/KNOWLEDGE-MAP.md"], conventions: ["docs/KNOWLEDGE-MAP.md"] }),
  );
  const out = kb(dir, "export", "--write");
  assert.match(out, /knowledge map written to docs\/KNOWLEDGE-MAP\.md/);
  assert.equal(existsSync(join(dir, "docs", "KNOWLEDGE-MAP.md")), true);
});

test("export --write: a knowledgeMap that leaves the project is refused", () => {
  const dir = project(GRAPH_DOCS);
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ knowledgeMap: "../escaped.md" }));
  const r = spawnSync(process.execPath, [KB, "export", "--write", "--project", dir], { encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /outside the project/);
});

test("export: the generated map is excluded from body indexing and exempt from the orphan noise", () => {
  const dir = project(GRAPH_DOCS);
  writeFileSync(
    join(dir, ".kbindex.json"),
    JSON.stringify({ exclude: ["docs/KNOWLEDGE-MAP.md"], conventions: ["docs/KNOWLEDGE-MAP.md"] }),
  );
  kb(dir, "build");
  kb(dir, "export", "--write");
  kb(dir, "build");
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  const record = JSON.parse(readFileSync(join(dir, ".kbindex", "index.json"), "utf8")).records.find(
    (entry) => entry.path === "docs/KNOWLEDGE-MAP.md",
  );
  assert.equal(record.gist, "");
  assert.deepEqual(record.links, []);
  assert.ok(parsed.conventionOrphans.includes("docs/KNOWLEDGE-MAP.md"));
  assert.ok(parsed.orphans.includes("docs/KNOWLEDGE-MAP.md")); // an excluded stub keeps today's audit behaviour (Decision 15)
  assert.match(kb(dir, "audit"), /under a conventions glob, exempt from the noise class: 1/);
  // The map excludes itself from its own body: no prose, no links, not a document row.
  const written = readFileSync(join(dir, "docs", "KNOWLEDGE-MAP.md"), "utf8");
  assert.doesNotMatch(written, /knowledge-map/i);
});

// ---- lint: the frontmatter contract as a report ----

test("lint: findings name the document and the rule; nothing is written; exit 0", () => {
  const dir = project({
    "docs/clean.md": ["---", "id: CLEAN-1", "---", "", "## S", "a usable gist line here for the clean document"].join("\n"),
    "docs/noid.md": ["# No id", "", "## S", "a usable gist line here for this document"].join("\n"),
    "docs/prose.md": ["# Review", "", "- id: `PROSE-1`", "- date: 2026-12-11", "", "## S", "a usable gist line here for this document"].join("\n"),
    "docs/dead.md": ["---", "id: DEAD-1", "---", "", "## S", "a usable gist line here and [gone](missing.md)"].join("\n"),
  });
  kb(dir, "build");
  const before = readFileSync(join(dir, ".kbindex", "index.json"), "utf8");
  const out = kb(dir, "lint");
  assert.match(out, /docs\/noid\.md — no-id/);
  assert.match(out, /docs\/prose\.md — id-in-prose/);
  assert.match(out, /docs\/dead\.md — dead-link/);
  assert.doesNotMatch(out, /docs\/clean\.md/);
  const parsed = JSON.parse(kb(dir, "lint", "--json"));
  assert.deepEqual(
    parsed.findings.map((finding) => [finding.path, finding.rule]),
    [
      ["docs/dead.md", "dead-link"],
      ["docs/noid.md", "no-id"],
      ["docs/prose.md", "id-in-prose"],
    ],
  );
  assert.equal(readFileSync(join(dir, ".kbindex", "index.json"), "utf8"), before); // writes nothing
});

test("lint: a path prefix scopes the report; without an index it answers not indexed", () => {
  const dir = project({
    "docs/a.md": ["# A", "", "## S", "a usable gist line here for this document"].join("\n"),
    "other/b.md": ["# B", "", "## S", "a usable gist line here for this document"].join("\n"),
  });
  const empty = spawnSync(process.execPath, [KB, "lint", "--project", dir], { encoding: "utf8" });
  assert.equal(empty.status, 0);
  assert.match(empty.stdout, /not indexed/i);
  assert.equal(existsSync(join(dir, ".kbindex")), false);
  kb(dir, "build");
  const scoped = JSON.parse(kb(dir, "lint", "docs", "--json"));
  assert.deepEqual(scoped.findings.map((finding) => finding.path), ["docs/a.md"]);
});

test("lint: a stale index carries the stamp in text and the stale counts in --json", () => {
  const dir = project({
    "docs/a.md": ["---", "id: A-1", "---", "", "## S", "a usable gist line here for this document"].join("\n"),
    "docs/b.md": ["---", "id: B-1", "---", "", "## S", "a usable gist line here for this document"].join("\n"),
  });
  kb(dir, "build");
  assert.equal(JSON.parse(kb(dir, "lint", "--json")).stale, undefined);
  writeFileSync(join(dir, "docs", "a.md"), ["---", "id: A-1", "---", "", "## S", "an edited gist line here for this document"].join("\n"));
  const out = kb(dir, "lint");
  assert.match(out, /^index: 1 changed, 0 added, 0 removed since the last build — these findings may lag the files/m);
  assert.deepEqual(JSON.parse(kb(dir, "lint", "--json")).stale, { changed: 1, added: 0, missing: 0 });
});

test("lint: an excluded document is outside the contract; a link to a document outside the scope resolves", () => {
  const clean = (id) => ["---", `id: ${id}`, "---", "", "## S", "a usable gist line here for this document"].join("\n");
  const dir = project({
    "docs/a.md": clean("A-1"),
    "docs/links.md": ["---", "id: L-1", "---", "", "## S", "a usable gist line here and [s](../skills/s.md)"].join("\n"),
    "skills/s.md": clean("S-1"),
    "source-briefs/brief.md": "# A brief\n\ntext",
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ exclude: ["**/source-briefs/**"] }));
  kb(dir, "build");
  const scoped = JSON.parse(kb(dir, "lint", "docs", "--json"));
  assert.deepEqual(scoped.findings, []); // link resolves to skills/s.md, excluded brief is not linted
  const everything = JSON.parse(kb(dir, "lint", "--json"));
  assert.ok(!everything.findings.some((finding) => finding.path.startsWith("source-briefs/")));
});

// ---- audit: plan-closure candidates, drift stamps, relation-field findings ----

test("audit: a plan with Files lines, no Done line and moved cited paths is a closure candidate; the JSON carries the keys", () => {
  const plan = [
    "---", "id: PLAN-1", "last-updated: 2026-04-01", "---", "", "# Plan", "",
    "- Files: `src/a.mjs`, `src/b.mjs`", "- Do: ship it", "",
  ].join("\n");
  const dir = project(
    { "docs/plans/p.md": plan, "src/a.mjs": "export const a = 1;\n", "src/b.mjs": "export const b = 1;\n" },
    { git: true },
  );
  commitAll(dir, "plan and code", "2026-05-10");
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(parsed.closureCandidates, [{ path: "docs/plans/p.md", cited: 2, moved: 2 }]);
  const out = kb(dir, "audit");
  assert.match(out, /plan-closure candidates \(a document with Files lines and no Done line whose cited paths changed after last-updated\): 1/);
  assert.match(out, /docs\/plans\/p\.md — 2 of 2 cited paths moved/);
});

test("audit: a closed plan is no candidate; drift stamps carry the correct date", () => {
  const plan = [
    "---", "id: PLAN-2", "last-updated: 2026-04-01", "---", "", "# Plan", "",
    "- Files: `src/a.mjs`", "- Done: abc123", "",
  ].join("\n");
  const note = ["---", "id: N-1", "last-updated: 2026-04-01", "status: done", "---", "", "## S", "changed later"].join("\n");
  const dir = project({ "docs/plans/p.md": plan, "docs/note.md": note, "src/a.mjs": "export const a = 1;\n" }, { git: true });
  commitAll(dir, "all", "2026-05-10");
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(parsed.closureCandidates, []);
  assert.deepEqual(parsed.drifted, ["docs/note.md", "docs/plans/p.md"]);
  assert.deepEqual(parsed.driftStamps, [
    { path: "docs/note.md", stamp: "2026-05-10" },
    { path: "docs/plans/p.md", stamp: "2026-05-10" },
  ]);
  assert.match(kb(dir, "audit"), /docs\/note\.md — change date 2026-05-10 is the correct last-updated/);
});

test("audit: without git the closure candidates stay silent", () => {
  const plan = ["---", "id: PLAN-3", "last-updated: 2026-04-01", "---", "", "# Plan", "", "- Files: `src/a.mjs`"].join("\n");
  const dir = project({ "docs/plans/p.md": plan });
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(parsed.closureCandidates, []);
  assert.deepEqual(parsed.driftStamps, []);
});

test("audit: relation-field spellings and unread candidates are printed", () => {
  const a = ["---", "id: REQ-001", "---", "", "## S", "a usable gist line here for the first document"].join("\n");
  const b = [
    "---", "id: REQ-002", "depends-on: [REQ-001]", "reviewers: [REQ-001]", "---", "",
    "## S", "a usable gist line here for the second document",
  ].join("\n");
  const dir = project({ "docs/a.md": a, "docs/b.md": b });
  const parsed = JSON.parse(kb(dir, "audit", "--json"));
  assert.deepEqual(parsed.relationSpellings, [{ path: "docs/b.md", field: "depends-on", canonical: "depends_on" }]);
  assert.deepEqual(parsed.relationCandidates, [{ path: "docs/b.md", field: "reviewers", token: "REQ-001" }]);
  const out = kb(dir, "audit");
  assert.match(out, /relation field spellings \(a hyphenated relation key read under its canonical name\): 1/);
  assert.match(out, /relation field candidates \(a frontmatter key the resolver does not read whose value names a document\): 1/);
});

// ---- suggest --emit-patch: a ready block, never a write ----

test("suggest --emit-patch: prints a frontmatter block and a Related block, never writes", () => {
  const dir = project(SUGGEST_DOCS);
  kb(dir, "build");
  const before = readFileSync(join(dir, "docs", "a.md"), "utf8");
  const out = kb(dir, "suggest", "docs/a.md", "--emit-patch");
  assert.match(out, /related: \[/);
  assert.match(out, /## Related/);
  assert.match(out, /proposal/i);
  assert.equal(readFileSync(join(dir, "docs", "a.md"), "utf8"), before); // bytes unchanged
});

test("suggest --emit-patch: a target already declared is not proposed again", () => {
  const dir = project({
    "docs/a.md": ["---", "id: A-1", "related: [B-1]", "---", "", "## S", "pallet dock warehouse receiving\n"].join("\n"),
    "docs/b.md": ["---", "id: B-1", "---", "", "## S", "pallet dock storage capacity\n"].join("\n"),
    "docs/c.md": ["---", "id: C-1", "---", "", "## S", "invoice tax ledger posting\n"].join("\n"),
  });
  kb(dir, "build");
  const out = kb(dir, "suggest", "docs/a.md", "--emit-patch");
  assert.doesNotMatch(out, /related: \[.*B-1/);
});

test("suggest --emit-patch: an empty suggestion set prints an explicit nothing-to-suggest line", () => {
  const dir = project({
    "docs/only.md": ["---", "id: O-1", "---", "", "## S", "pallet dock warehouse\n"].join("\n"),
  });
  kb(dir, "build");
  const out = kb(dir, "suggest", "docs/only.md", "--emit-patch");
  assert.match(out, /nothing to suggest/i);
});

// ---- pass and coverage: the link-pass ledger and its verdict ----

test("pass: writes the ledger with path, hash and proposals only; a second pass is byte-identical", () => {
  const dir = project(SUGGEST_DOCS);
  kb(dir, "build");
  const out = kb(dir, "pass");
  assert.match(out, /link pass/);
  const file = join(dir, ".kbindex", "link-pass.json");
  const first = readFileSync(file, "utf8");
  const ledger = JSON.parse(first);
  assert.equal(ledger.schema, 1);
  assert.deepEqual(ledger.entries.map((entry) => entry.path), ["docs/a.md", "docs/b.md", "docs/c.md"]);
  for (const entry of ledger.entries) {
    assert.deepEqual(Object.keys(entry).sort(), ["hash", "path", "proposals"]);
    assert.ok(Array.isArray(entry.proposals));
  }
  assert.ok(ledger.entries[0].proposals.includes("docs/b.md"));
  const second = kb(dir, "pass");
  assert.match(second, /0 computed/);
  assert.equal(readFileSync(file, "utf8"), first);
});

test("pass: a document whose hash changed is recomputed, an unchanged one is reused; no index — not indexed", () => {
  const dir = project(SUGGEST_DOCS);
  const empty = kb(dir, "pass");
  assert.match(empty, /not indexed/i);
  assert.equal(existsSync(join(dir, ".kbindex")), false);
  kb(dir, "build");
  kb(dir, "pass");
  writeFileSync(join(dir, "docs", "a.md"), SUGGEST_DOCS["docs/a.md"] + "\nmore text\n");
  kb(dir, "build");
  const out = kb(dir, "pass");
  assert.match(out, /1 computed, 2 reused/);
});

test("coverage: derives the states, exits 0, pending never fails the verdict", () => {
  const dir = project(SUGGEST_DOCS);
  kb(dir, "build");
  const before = JSON.parse(kb(dir, "coverage", "--json"));
  assert.equal(before.unprocessed, 3);
  assert.equal(before.verdict, "fail");
  kb(dir, "pass");
  const after = JSON.parse(kb(dir, "coverage", "--json"));
  assert.equal(after.unprocessed, 0);
  assert.equal(after.stale, 0);
  assert.equal(after.verdict, "pass");
  assert.equal(after.pending + after.linked + after.mentioned + after.noSuggestions, 3);
  const text = kb(dir, "coverage");
  assert.match(text, /unprocessed 0 · stale 0/);
  assert.match(text, /verdict: pass/);
});

test("coverage: a stale index answers verdict unknown with the stamp; it never passes", () => {
  const dir = project(SUGGEST_DOCS);
  kb(dir, "build");
  kb(dir, "pass");
  writeFileSync(join(dir, "docs", "a.md"), SUGGEST_DOCS["docs/a.md"] + "\nmore text\n");
  const parsed = JSON.parse(kb(dir, "coverage", "--json"));
  assert.equal(parsed.verdict, "unknown");
  const out = kb(dir, "coverage");
  assert.match(out, /verdict: unknown/);
  assert.match(out, /^index: 1 changed, 0 added, 0 removed since the last build/m);
});

test("coverage --json: stale stays a number when the index diverges; the divergence lives under index", () => {
  const dir = project(SUGGEST_DOCS);
  kb(dir, "build");
  kb(dir, "pass");
  const inSync = JSON.parse(kb(dir, "coverage", "--json"));
  assert.equal(typeof inSync.stale, "number");
  assert.equal(inSync.index, undefined);

  writeFileSync(join(dir, "docs", "a.md"), SUGGEST_DOCS["docs/a.md"] + "\nmore text\n");
  const diverged = JSON.parse(kb(dir, "coverage", "--json"));
  assert.equal(diverged.verdict, "unknown");
  assert.equal(typeof diverged.stale, "number"); // the count, not the divergence object
  assert.deepEqual(diverged.index, { changed: 1, added: 0, missing: 0 });
});

test("coverage --json: without an index the six contract keys are zero and the verdict is unknown", () => {
  const dir = project(SUGGEST_DOCS);
  const parsed = JSON.parse(kb(dir, "coverage", "--json"));
  assert.equal(parsed.verdict, "unknown");
  assert.equal(parsed.notIndexed, true);
  for (const key of ["unprocessed", "stale", "pending", "linked", "mentioned", "noSuggestions"]) {
    assert.equal(parsed[key], 0, key);
  }
});

test("suggest: without a target it is a usage error, not a runtime one", () => {
  const dir = project(SUGGEST_DOCS);
  const r = spawnSync(process.execPath, [KB, "suggest", "--project", dir], { encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /suggest needs a document/);
});

test("coverage: a mirror and an excluded document never appear as unprocessed; clean removes the ledger", () => {
  const body = ["---", "id: A-1", "---", "", "## S", "pallet dock warehouse"].join("\n");
  const dir = project({
    "skills/a.md": body,
    "roles/dev/skills/a.md": body,
    "source-briefs/brief.md": ["---", "id: S-1", "---", "", "## S", "secret text"].join("\n"),
  });
  writeFileSync(
    join(dir, ".kbindex.json"),
    JSON.stringify({ derived: ["roles/**"], exclude: ["**/source-briefs/**"] }),
  );
  kb(dir, "build");
  const parsed = JSON.parse(kb(dir, "coverage", "--json"));
  assert.equal(parsed.unprocessed, 1); // skills/a.md only
  kb(dir, "pass");
  assert.equal(JSON.parse(kb(dir, "coverage", "--json")).verdict, "pass");
  kb(dir, "clean");
  assert.equal(existsSync(join(dir, ".kbindex", "link-pass.json")), false);
});

test("lint: the approved docTypes and statuses vocabulary reports values outside it", () => {
  const doc = (front) => ["---", ...front, "---", "", "## S", "a usable gist line here for this document"].join("\n");
  const dir = project({
    "docs/spec.md": doc(["id: S-1", "status: approved", "doc-type: spec"]),
    "docs/odd.md": doc(["id: O-1", "status: findings — walk 3", "doc-type: arch-review — pre-build pass"]),
  });
  kb(dir, "build");
  const before = JSON.parse(kb(dir, "lint", "--json"));
  assert.deepEqual(before.findings.map((f) => f.rule), []); // no vocabulary — no constraint
  writeFileSync(
    join(dir, ".kbindex.json"),
    JSON.stringify({ docTypes: ["spec", "arch-review"], statuses: ["draft", "approved"] }),
  );
  const after = JSON.parse(kb(dir, "lint", "--json"));
  assert.deepEqual(after.findings.map((f) => [f.path, f.rule]), [
    ["docs/odd.md", "unknown-doc-type"],
    ["docs/odd.md", "unknown-status"],
  ]);
});

// ---- review fixes: entities, relative export, weave kind, canonical path, suggest ----

test("build: an auto-built index writes entities and an unchanged build repopulates a deleted entity map", () => {
  const dir = project({
    "docs/a.md": ["---", "id: A-1", "---", "", "## S", "card ADR-001 and pallet dock"].join("\n"),
  });
  kb(dir, "search", "pallet"); // auto-build without an explicit build
  const entitiesFile = join(dir, ".kbindex", "entities.json");
  assert.equal(existsSync(entitiesFile), true);
  const first = JSON.parse(readFileSync(entitiesFile, "utf8"));
  assert.ok(first.entities.some((entry) => entry.entity === "ADR-001"));
  rmSync(entitiesFile);
  const out = kb(dir, "build");
  // The document has an entity and its artifact is gone, so it is re-read to
  // repopulate the map — reused counts documents whose file was not read at all.
  assert.doesNotMatch(out, /incremental:/);
  assert.deepEqual(JSON.parse(readFileSync(entitiesFile, "utf8")), first);
});

test("export --write: a relative --project resolves the map inside the project", () => {
  const dir = project(GRAPH_DOCS);
  writeFileSync(
    join(dir, ".kbindex.json"),
    JSON.stringify({ exclude: ["docs/KNOWLEDGE-MAP.md"], conventions: ["docs/KNOWLEDGE-MAP.md"] }),
  );
  const r = spawnSync(process.execPath, [KB, "export", "--write", "--project", "."], {
    cwd: dir,
    encoding: "utf8",
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /knowledge map written to docs\/KNOWLEDGE-MAP\.md/);
  assert.equal(existsSync(join(dir, "docs", "KNOWLEDGE-MAP.md")), true);
});

test("graph --kind weave: weave is an accepted edge kind", () => {
  const body = [
    "---", "id: A-1", "---", "", "## S", "text", "",
    "<!-- kb-weave:related -->", "## Related", "",
    "- related: [B-1](b.md) — shared terms",
    "<!-- /kb-weave:related -->", "",
  ].join("\n");
  const dir = project({
    "docs/a.md": body,
    "docs/b.md": ["---", "id: B-1", "---", "", "## S", "pallet", ""].join("\n"),
  });
  kb(dir, "build");
  const parsed = JSON.parse(kb(dir, "graph", "--json", "--kind", "weave"));
  assert.deepEqual(
    parsed.edges.map((edge) => [edge.from, edge.to, edge.kind]),
    [["docs/a.md", "docs/b.md", "weave"]],
  );
  const bad = spawnSync(process.execPath, [KB, "graph", "--kind", "nope", "--project", dir], { encoding: "utf8" });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /weave/);
});

test("related and path: an edge onto a mirror is remapped to its canonical document", () => {
  const body = ["---", "id: M-1", "---", "", "## S", "mirror source text", ""].join("\n");
  const dir = project({
    "skills/m.md": body,
    "roles/dev/skills/m.md": body,
    "docs/b.md": ["---", "id: B-1", "---", "", "## S", "see [m](../roles/dev/skills/m.md)", ""].join("\n"),
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ derived: ["roles/**"] }));
  kb(dir, "build");
  const related = JSON.parse(kb(dir, "related", "docs/b.md", "--json"));
  assert.deepEqual(related.neighbors.map((neighbor) => neighbor.path), ["skills/m.md"]);
  const path = JSON.parse(kb(dir, "path", "docs/b.md", "skills/m.md", "--json"));
  assert.equal(path.hops, 1);
  assert.equal(path.steps[0].to, "skills/m.md");
});

test("suggest --orphans: an excluded document is not a canonical orphan", () => {
  const dir = project({
    ...SUGGEST_DOCS,
    "docs/KNOWLEDGE-MAP.md": ["---", "id: MAP-1", "---", "", "## S", "generated map pallet dock", ""].join("\n"),
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ exclude: ["docs/KNOWLEDGE-MAP.md"] }));
  kb(dir, "build");
  const parsed = JSON.parse(kb(dir, "suggest", "--orphans", "--json"));
  const paths = parsed.entries.map((entry) => entry.path);
  assert.ok(!paths.includes("docs/KNOWLEDGE-MAP.md"));
  assert.ok(paths.includes("docs/a.md"));
});

test("suggest --all: a canonical document without indexed sections still gets an entry", () => {
  const dir = project({
    ...SUGGEST_DOCS,
    "docs/empty.md": ["---", "id: EMPTY-1", "---", ""].join("\n"),
  });
  kb(dir, "build");
  const parsed = JSON.parse(kb(dir, "suggest", "--all", "--json"));
  assert.deepEqual(
    parsed.entries.map((entry) => entry.path),
    ["docs/a.md", "docs/b.md", "docs/c.md", "docs/empty.md"],
  );
  assert.deepEqual(parsed.entries.find((entry) => entry.path === "docs/empty.md").suggestions, []);
});

test("suggest --emit-patch: a target declared in the marked Related block is not proposed again", () => {
  const dir = project({
    "docs/a.md": [
      "---", "id: A-1", "---", "", "## S", "pallet dock warehouse receiving", "",
      "<!-- kb-weave:related -->", "## Related", "",
      "- related: [B`](b.md) — shared pallet dock`",
      "<!-- /kb-weave:related -->", "",
    ].join("\n"),
    "docs/b.md": ["---", "id: B-1", "---", "", "## S", "pallet dock storage capacity", ""].join("\n"),
  });
  kb(dir, "build");
  const out = kb(dir, "suggest", "docs/a.md", "--emit-patch");
  assert.doesNotMatch(out, /docs\/b\.md/);
  assert.match(out, /nothing to suggest/i);
});
