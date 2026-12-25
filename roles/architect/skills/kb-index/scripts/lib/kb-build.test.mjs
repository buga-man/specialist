/**
 * Tests for kb-build.mjs — the in-memory build shared by build, export and parity.
 * Run: node --test skills/kb-index/scripts/lib/kb-build.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { buildIndex, collectBrokenLinks } from "./kb-build.mjs";

const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

function project(files = {}, config = null) {
  const dir = mkdtempSync(join(tmpdir(), "kb-build-"));
  dirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  if (config) writeFileSync(join(dir, ".kbindex.json"), JSON.stringify(config));
  return dir;
}

const doc = (id, body) => ["---", `id: ${id}`, "---", "", "## S", body].join("\n");

test("build: records, sections and config come back; the second call reuses unchanged documents, entity-free ones included", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "docs/b.md": doc("B-1", "invoice") });
  const fixed = new Date("2026-01-01T00:00:00Z");
  utimesSync(join(dir, "docs", "a.md"), fixed, fixed);
  const first = buildIndex(dir);
  assert.equal(first.records.length, 2);
  assert.equal(first.sections.length, 2);
  assert.equal(first.reused, 0);
  assert.equal(first.config.derived.length, 0);
  assert.deepEqual(first.scanned, ["docs/a.md", "docs/b.md"]);
  // Same byte length as the first body; neither carries an entity.
  const swapped = doc("A-1", "cargo shelf");
  assert.equal(Buffer.byteLength(swapped), Buffer.byteLength(doc("A-1", "pallet dock")));
  // A real second build needs the artifacts written; write them the way kb.mjs does.
  return import("./kb-fs.mjs").then(({ writeIndex, writeSections, writeEntities }) => {
    writeIndex(dir, first.records, { config: first.configFingerprint });
    writeSections(dir, first.sections);
    writeEntities(dir, first.entities, first.scanned);
    // Same size and mtime: a document that is truly not re-read keeps its old gist.
    writeFileSync(join(dir, "docs", "a.md"), swapped);
    utimesSync(join(dir, "docs", "a.md"), fixed, fixed);
    const second = buildIndex(dir);
    assert.equal(second.reused, 2); // no file read — an entity-free document included
    assert.equal(second.records.length, 2);
    assert.equal(second.records.find((record) => record.path === "docs/a.md").gist, "pallet dock");
    assert.deepEqual(second.entities, []);
  });
});

test("build: a broken link is found; a link to an existing document is not", () => {
  const dir = project({
    "docs/a.md": doc("A-1", "see [x](gone.md) and [z](b.md)"),
    "docs/b.md": doc("B-1", "text"),
  });
  const { records } = buildIndex(dir);
  // b.md exists as a corpus file and resolves; only the dead target is listed.
  assert.deepEqual(collectBrokenLinks(dir, records), [{ path: "docs/a.md", target: "docs/gone.md" }]);
});

test("build: collectBrokenLinks reads the config once and an excluded document's dead link stays out", () => {
  const dir = project({
    "docs/a.md": doc("A-1", "see [x](gone.md)"),
    "source-briefs/brief.md": doc("B-1", "see [y](gone.md)"),
  }, { exclude: ["**/source-briefs/**"] });
  const { records } = buildIndex(dir);
  assert.deepEqual(collectBrokenLinks(dir, records), [{ path: "docs/a.md", target: "docs/gone.md" }]);
  // An already-read config is accepted, so the caller pays no second read either.
  assert.deepEqual(collectBrokenLinks(dir, records, { exclude: ["docs/**", "**/source-briefs/**"] }), []);
});

test("build: an excluded document keeps a stub and its body stays out of the sections", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "source-briefs/b.md": doc("B-1", "secret") }, { exclude: ["**/source-briefs/**"] });
  const built = buildIndex(dir);
  const stub = built.records.find((record) => record.path === "source-briefs/b.md");
  assert.equal(stub.gist, "");
  assert.equal(built.sections.some((entry) => entry.path === "source-briefs/b.md"), false);
});

test("build: a reused record whose entities are missing from the artifact is re-read and repopulates the map", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock ADR-001") });
  const first = buildIndex(dir);
  assert.deepEqual(
    first.entities.find((entry) => entry.entity === "ADR-001").documents.map((doc) => doc.path),
    ["docs/a.md"],
  );
  // The store an auto-build used to leave behind: index and sections, no entities.
  return import("./kb-fs.mjs").then(({ writeIndex, writeSections }) => {
    writeIndex(dir, first.records, { config: first.configFingerprint });
    writeSections(dir, first.sections);
    const second = buildIndex(dir);
    assert.equal(second.reused, 0); // the document was re-read for its missing entities
    const entry = second.entities.find((item) => item.entity === "ADR-001");
    assert.ok(entry);
    assert.deepEqual(entry.documents.map((doc) => doc.path), ["docs/a.md"]);
  });
});
