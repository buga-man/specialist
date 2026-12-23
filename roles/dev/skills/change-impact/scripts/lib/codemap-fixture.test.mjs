/**
 * Acceptance tests: the codemap corpus holds the hand-written answer key.
 * Run: node --test skills/change-impact/scripts/lib/codemap-fixture.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { impactClosure, callersOf, findCycles } from "./codemap-core.mjs";
import { buildIndex, readIndex, toGraph } from "./codemap-fs.mjs";
import { buildCorpus, answerKey } from "./codemap-fixture.mjs";

function corpusProject() {
  const dir = mkdtempSync(join(tmpdir(), "codemap-fixture-"));
  buildCorpus(dir);
  process.on("exit", () => {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
  });
  return dir;
}

test("the corpus holds the answer key end to end", () => {
  const dir = corpusProject();
  const summary = buildIndex(dir);
  const key = answerKey();
  assert.equal(summary.total, key.files);
  assert.equal(summary.unresolved, key.unresolved);

  const graph = toGraph(readIndex(dir));

  const mainImports = graph.files["app/main.mjs"].imports.map((i) => i.resolved);
  assert.deepEqual(mainImports, key.mainImportResolutions);

  const star = graph.files["lib/barrel.mjs"].exports.find((e) => e.name === "*");
  assert.equal(star.from, key.starTarget);

  const helperCall = graph.files["app/main.mjs"].calls.find((c) => c.to === "helper");
  assert.deepEqual(helperCall, key.barrelHelperCall);

  const baseCall = graph.files["app/main.mjs"].calls.find((c) => c.to === "base");
  assert.deepEqual(baseCall, key.defaultConstruct);

  const cyrCall = graph.files["app/main.mjs"].calls.find((c) => c.to === "Калькулятор");
  assert.deepEqual(cyrCall, key.cyrillicConstruct);

  const typeImport = graph.files["svc/сервис.ts"].imports.find((i) => i.kind === "type-only");
  assert.equal(typeImport.resolved, key.typeOnlyResolution);

  const impact = impactClosure(graph, "lib/util.mjs");
  const depths = Object.fromEntries(impact.items.map((i) => [i.path, i.depth]));
  assert.deepEqual(depths, key.utilImpactDepths);
  for (const [path, via] of Object.entries(key.utilImpactVias)) {
    assert.deepEqual(impact.items.find((i) => i.path === path).via, via);
  }

  const orphan = impactClosure(graph, "lib/orphan.mjs");
  assert.equal(orphan.items.length, key.orphanImpactItems);
  assert.deepEqual(orphan.items[1].via, key.orphanImpactVia);
  assert.deepEqual(orphan.items[2].via, key.orphanImpactSecondVia);

  assert.deepEqual(findCycles(graph), key.cycles);
  assert.deepEqual(callersOf(graph, "helper"), key.helperCallers);

  // Python: the package core — direct importers land one edge away, the
  // Cyrillic symbol resolves across files in both import styles
  const py = key.python;
  const coreImpact = impactClosure(graph, "py_pkg/core.py");
  assert.deepEqual(coreImpact.items.map((i) => i.path), py.coreImpactPaths);
  for (const [path, via] of Object.entries(py.coreImpactVias)) {
    assert.deepEqual(coreImpact.items.find((i) => i.path === path).via, via);
  }
  const initImports = graph.files["py_pkg/__init__.py"].imports;
  assert.equal(initImports.find((i) => i.spec === ".").resolved, py.selfAnchorResolution);
  const mainPyImports = graph.files["app_py/main.py"].imports;
  assert.equal(mainPyImports.find((i) => i.spec === "py_pkg.core").resolved, py.absoluteCoreResolution);
  assert.equal(mainPyImports.find((i) => i.spec === "py_pkg").resolved, py.packageImportResolution);
  assert.deepEqual(callersOf(graph, "ядро"), py.cyrillicCallers);

  // Rust: the idiomatic lib↔module cycle, the mod edge, and the pub use chain
  const rs = key.rust;
  const utilImpact = impactClosure(graph, "rs_src/util.rs");
  assert.equal(utilImpact.items.length, rs.utilImpactItems);
  assert.deepEqual(utilImpact.items.slice(1).map((i) => i.via[0]), rs.utilImpactVias);
  const libImports = graph.files["rs_src/lib.rs"].imports;
  assert.equal(libImports.find((i) => i.kind === "mod").resolved, rs.modResolution);
  const bootCallRs = graph.files["rs_src/lib.rs"].calls.find((c) => c.to === "util_fn");
  assert.deepEqual(bootCallRs, rs.bootCall);
  const hiddenCall = graph.files["rs_src/util.rs"].calls.find((c) => c.to === "hidden");
  assert.deepEqual(hiddenCall, rs.hiddenCall);
  const make = graph.files["rs_src/lib.rs"].exports.find((e) => e.name === "make");
  assert.equal(make.from, rs.makeReexportFrom);
});

test("rebuilds over the untouched corpus are byte-identical", () => {
  const dir = corpusProject();
  buildIndex(dir);
  const first = readFileSync(join(dir, ".codemap", "index.json"));
  buildIndex(dir);
  const second = readFileSync(join(dir, ".codemap", "index.json"));
  assert.deepEqual(first, second);
});

test("fixture edge: buildCorpus creates missing nested parents and returns the sorted list", () => {
  const root = mkdtempSync(join(tmpdir(), "codemap-fixture-edge-"));
  try {
    const dir = join(root, "missing", "corpus");
    const res = buildCorpus(dir);
    assert.equal(res.root, dir);
    assert.equal(res.files.length, answerKey().files);
    assert.deepEqual([...res.files], [...res.files].sort());
    for (const rel of res.files) {
      assert.ok(readFileSync(join(dir, ...rel.split("/")), "utf8").length > 0, rel);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
