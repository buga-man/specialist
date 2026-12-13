/**
 * Tests for kb-staleness.mjs — the one index-vs-disk divergence probe every
 * consumer shares: the Stop gates, git-watch, `kb.mjs status`, `kb.mjs delta`
 * and the search stamp.
 * Run: node --test skills/kb-index/scripts/lib/kb-staleness.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, statSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { computeHash, writeIndex } from "./kb-fs.mjs";
import { indexDivergence } from "./kb-staleness.mjs";

const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

/** Temp project with documents and an index built from the real file stats. */
function project(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "kb-gate-core-"));
  dirs.push(dir);
  const records = [];
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
    const stat = statSync(abs);
    records.push({
      path: rel,
      hash: computeHash(content),
      bytes: stat.size,
      mtime: stat.mtimeMs,
    });
  }
  return { dir, records };
}

function indexTo({ dir, records }) {
  writeIndex(dir, records, { config: "test" });
}

function requireIn(dir, patterns, exclude = []) {
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ digestRequired: patterns, exclude }));
}

test("indexDivergence: in sync → null; no index → null", () => {
  const p = project({ "docs/a.md": "# A\n" });
  indexTo(p);
  assert.equal(indexDivergence(p.dir), null);
  assert.equal(indexDivergence(p.dir), null); // second call — the stat gate agrees
  assert.equal(indexDivergence(p.dir), null); // and a third — cheap, no full re-read
});

test("indexDivergence: an edited, an added and a deleted document are named", () => {
  const p = project({ "docs/a.md": "# A\n", "docs/b.md": "# B\n", "docs/gone.md": "# G\n" });
  indexTo(p);

  writeFileSync(join(p.dir, "docs", "a.md"), "# A changed\n");
  const added = join(p.dir, "docs", "new.md");
  writeFileSync(added, "# New\n");
  unlinkSync(join(p.dir, "docs", "gone.md"));

  const verdict = indexDivergence(p.dir);
  assert.ok(verdict, "stale after edits");
  assert.deepEqual(verdict.changed, ["docs/a.md"]);
  assert.deepEqual(verdict.added, ["docs/new.md"]);
  assert.deepEqual(verdict.missing, ["docs/gone.md"]);
});

test("indexDivergence: an mtime-only touch re-hashes and stays honest (content same → null)", () => {
  const p = project({ "docs/a.md": "# A\n" });
  indexTo(p);
  // Same content, same size, bumped mtime — the stat gate misses, the hash catches it.
  const next = Date.now() / 1000 + 60;
  utimesSync(join(p.dir, "docs", "a.md"), next, next);
  assert.equal(indexDivergence(p.dir), null);
});

test("indexDivergence: the excluded files never count — a stub may drift, appear, vanish", () => {
  const p = project({
    "docs/a.md": "# A\n",
    "docs/context/source-briefs/b.md": "# B\n",
  });
  indexTo(p);
  requireIn(p.dir, [], ["**/source-briefs/**"]);
  const listed = () => [
    "docs/a.md",
    "docs/context/source-briefs/b.md",
    "docs/context/source-briefs/new.md",
  ];

  writeFileSync(join(p.dir, "docs", "context", "source-briefs", "b.md"), "# B changed\n");
  writeFileSync(join(p.dir, "docs", "context", "source-briefs", "new.md"), "# New\n");
  assert.equal(indexDivergence(p.dir), null, "a drifted stub is invisible (the fallback corpus)");
  assert.equal(indexDivergence(p.dir, listed()), null, "a drifted stub is invisible (the adapters' ready list)");

  unlinkSync(join(p.dir, "docs", "context", "source-briefs", "b.md"));
  assert.equal(indexDivergence(p.dir, listed()), null, "a vanished stub is not 'removed'");

  writeFileSync(join(p.dir, "docs", "a.md"), "# A changed\n");
  const verdict = indexDivergence(p.dir, listed());
  assert.ok(verdict, "an included change is still named");
  assert.deepEqual(verdict.changed, ["docs/a.md"]);
  assert.deepEqual(verdict.added, []);
  assert.deepEqual(verdict.missing, []);
});
