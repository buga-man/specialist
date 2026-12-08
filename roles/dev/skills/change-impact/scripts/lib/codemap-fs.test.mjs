/**
 * Tests for the codemap file layer: discovery, digests, freshness.
 * Run: node --test skills/change-impact/scripts/lib/codemap-fs.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, utimesSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { buildIndex, compareIndex, ensureFreshIndex, readIndex, cleanIndex, discoverFiles, readConfig } from "./codemap-fs.mjs";

function project(files) {
  const dir = mkdtempSync(join(tmpdir(), "codemap-fs-"));
  for (const [rel, text] of Object.entries(files)) {
    const abs = join(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, text);
  }
  process.on("exit", () => {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
  });
  return dir;
}

test("build produces the index, the self-gitignore, and a fresh verdict", () => {
  const dir = project({
    "a.mjs": 'import { b } from "./b.mjs";\nb();\n',
    "b.mjs": "export const b = () => 1;\n",
  });
  const summary = buildIndex(dir);
  assert.equal(summary.total, 2);
  assert.equal(summary.reparsed, 2);
  assert.equal(summary.unresolved, 0);
  assert.equal(compareIndex(dir).state, "fresh");
  assert.ok(existsSync(join(dir, ".codemap", "index.json")));
  assert.equal(readFileSync(join(dir, ".codemap", ".gitignore"), "utf8"), "*\n");
});

test("two builds of an untouched tree are byte-identical", () => {
  const dir = project({ "a.mjs": "export const a = 1;\n", "lib/b.ts": "export const b: number = 2;\n" });
  buildIndex(dir);
  const first = readFileSync(join(dir, ".codemap", "index.json"));
  buildIndex(dir);
  const second = readFileSync(join(dir, ".codemap", "index.json"));
  assert.deepEqual(first, second);
  const summary = buildIndex(dir);
  assert.equal(summary.reused, 2);
  assert.equal(summary.reparsed, 0);
});

test("an edit goes stale naming the file, then rebuilds fresh", () => {
  const dir = project({ "a.mjs": "export const a = 1;\n", "b.mjs": "export const b = 2;\n" });
  buildIndex(dir);
  writeFileSync(join(dir, "a.mjs"), "export const a = 11;\nfunction extra() {}\n");
  const compare = compareIndex(dir);
  assert.equal(compare.state, "stale");
  assert.deepEqual(compare.changed, ["a.mjs"]);
  const ensured = ensureFreshIndex(dir);
  assert.equal(ensured.rebuilt, true);
  assert.equal(compareIndex(dir).state, "fresh");
  const index = readIndex(dir);
  assert.ok(index.files["a.mjs"].symbols.some((s) => s.name === "extra"));
});

test("a touch without a content change goes stale and rebuilds cheap", () => {
  const dir = project({ "a.mjs": "export const a = 1;\n" });
  buildIndex(dir);
  const abs = join(dir, "a.mjs");
  const future = new Date(Date.now() + 5000);
  utimesSync(abs, future, future);
  const compare = compareIndex(dir);
  assert.equal(compare.state, "stale");
  assert.deepEqual(compare.changed, ["a.mjs"]);
  buildIndex(dir);
  assert.equal(compareIndex(dir).state, "fresh");
});

test("a deleted file is reported missing and leaves the index on rebuild", () => {
  const dir = project({ "a.mjs": 'import { b } from "./b.mjs";\n', "b.mjs": "export const b = 2;\n" });
  buildIndex(dir);
  rmSync(join(dir, "b.mjs"));
  const compare = compareIndex(dir);
  assert.equal(compare.state, "stale");
  assert.deepEqual(compare.missing, ["b.mjs"]);
  const ensured = ensureFreshIndex(dir);
  assert.equal(ensured.rebuilt, true);
  assert.equal(Object.keys(readIndex(dir).files).length, 1);
});

test("discovery skips the ignored dirs and honors the config excludes", () => {
  const dir = project({
    "a.mjs": "export const a = 1;\n",
    "node_modules/dep/index.js": "module.exports = 1;\n",
    "dist/out.js": "var x = 1;\n",
    "vendor/v.js": "var v = 1;\n",
    "notes/readme.json": "{}",
    ".codemap.json": JSON.stringify({ exclude: ["vendor"] }),
  });
  const config = readConfig(dir);
  assert.deepEqual(discoverFiles(dir, config), ["a.mjs"]);
});

test("a shape mismatch forces a full rebuild with the shape reason", () => {
  const dir = project({ "a.mjs": "export const a = 1;\n" });
  buildIndex(dir);
  const indexPath = join(dir, ".codemap", "index.json");
  const index = JSON.parse(readFileSync(indexPath, "utf8"));
  index.shape = 99;
  writeFileSync(indexPath, Buffer.from(JSON.stringify(index), "utf8"));
  const compare = compareIndex(dir);
  assert.equal(compare.state, "stale");
  assert.equal(compare.reason, "shape");
});

test("a config change invalidates the fingerprint with the config reason", () => {
  const dir = project({ "a.mjs": "export const a = 1;\n" });
  buildIndex(dir);
  writeFileSync(join(dir, ".codemap.json"), JSON.stringify({ exclude: ["nothing"] }));
  const compare = compareIndex(dir);
  assert.equal(compare.state, "stale");
  assert.equal(compare.reason, "config");
});

test("clean removes the artifact directory entirely", () => {
  const dir = project({ "a.mjs": "export const a = 1;\n" });
  buildIndex(dir);
  assert.equal(cleanIndex(dir), true);
  assert.equal(existsSync(join(dir, ".codemap")), false);
  assert.equal(compareIndex(dir).state, "missing");
  assert.equal(cleanIndex(dir), false);
});
