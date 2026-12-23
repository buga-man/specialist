/**
 * Tests for skills/kb-weave/scripts/weave.mjs — the weave CLI.
 * Run: node --test skills/kb-weave/scripts/weave.mjs.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEAVE = join(HERE, "weave.mjs");
const KB = join(HERE, "..", "..", "kb-index", "scripts", "kb.mjs");
const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

function project(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "kb-weave-"));
  dirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  return dir;
}

const doc = (id, body) => ["---", `id: ${id}`, "---", "", "## S", body].join("\n");

function kb(dir, ...args) {
  return execFileSync(process.execPath, [KB, ...args, "--project", dir], { encoding: "utf8" });
}

function weave(dir, ...args) {
  return execFileSync(process.execPath, [WEAVE, ...args, "--project", dir], { encoding: "utf8" });
}

test("plan: without an index it answers not indexed, plans nothing and writes nothing", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock") });
  const out = weave(dir, "plan");
  assert.match(out, /not indexed/i);
  assert.equal(existsSync(join(dir, ".kbindex")), false);
});

test("plan: batches cover every working-set document exactly once; mirrors and excluded stay out", () => {
  const files = {};
  for (let i = 0; i < 12; i++) files[`docs/topic/doc-${String(i).padStart(2, "0")}.md`] = doc(`D-${i}`, `pallet dock ${i}`);
  const body = doc("M-1", "mirror text");
  files["skills/m.md"] = body;
  files["roles/dev/skills/m.md"] = body;
  files["source-briefs/brief.md"] = doc("S-1", "secret text");
  const dir = project(files);
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ derived: ["roles/**"], exclude: ["**/source-briefs/**"] }));
  kb(dir, "build");
  const before = readFileSync(join(dir, ".kbindex", "index.json"), "utf8");
  const parsed = JSON.parse(weave(dir, "plan", "--json"));
  const paths = parsed.batches.flatMap((batch) => batch.documents.map((entry) => entry.path));
  assert.equal(paths.length, 13); // 12 topic docs + skills/m.md
  assert.equal(new Set(paths).size, 13);
  assert.ok(!paths.some((p) => p.startsWith("roles/") || p.startsWith("source-briefs/")));
  for (const batch of parsed.batches) {
    assert.ok(batch.documents.length >= 10 && batch.documents.length <= 20);
  }
  assert.equal(readFileSync(join(dir, ".kbindex", "index.json"), "utf8"), before); // writes nothing
});

test("plan: --limit bounds the run; a stale index plans nothing and says so", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "docs/b.md": doc("B-1", "pallet storage"), "docs/c.md": doc("C-1", "invoice") });
  kb(dir, "build");
  const limited = JSON.parse(weave(dir, "plan", "--limit", "2", "--json"));
  assert.equal(limited.documents, 2);
  writeFileSync(join(dir, "docs", "a.md"), doc("A-1", "edited body") + "\n");
  const stale = spawnSync(process.execPath, [WEAVE, "plan", "--project", dir], { encoding: "utf8" });
  assert.equal(stale.status, 0);
  assert.match(stale.stdout, /index is stale/);
  const staleJson = JSON.parse(weave(dir, "plan", "--json"));
  assert.deepEqual(staleJson.batches, []);
  assert.ok(staleJson.stale.changed >= 1);
});

test("plan: the text mode prints the batches and their sizes", () => {
  const dir = project({ "docs/a.md": doc("A-1", "pallet dock"), "docs/b.md": doc("B-1", "pallet storage") });
  kb(dir, "build");
  const out = weave(dir, "plan");
  assert.match(out, /kb-weave plan: 2 documents in 1 batch\(es\)/);
  assert.match(out, /batch 1 \(2 documents\)/);
  assert.match(out, /docs\/a\.md \[orphan\]/);
});
