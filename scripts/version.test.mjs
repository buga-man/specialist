/**
 * Tests for version.mjs — the quoted-only version rewrite. The CLI itself needs no
 * test fixture: it is five file writes guarded by the manifest-sync test in hooks.
 * Run: node --test scripts/version.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { applyVersion, bumpVersion, compareVersions, VERSION_FILES } from "./version.mjs";

test("applyVersion: replaces every quoted occurrence, reports the count", () => {
  const mkt = [
    '{\n  "plugins": [',
    '{ "name": "specialist", "version": "0.47.0" },',
    '{ "name": "specialist-analyst", "version": "0.47.0" }',
    '],\n  "metadata": { "version": "0.47.0" },\n  "version": "0.47.0"\n}\n',
  ].join("");
  const { text, count } = applyVersion(mkt, "0.47.0", "0.47.1");
  assert.equal(count, 4);
  assert.equal(text.includes("0.47.0"), false);
  assert.equal(text.split('"0.47.1"').length - 1, 4);
});

test("applyVersion: unquoted and version-adjacent text is untouched", () => {
  const pkg = '{\n  "name": "specialist",\n  "version": "0.47.0",\n  "depends": ">=0.40.0"\n}\n';
  const { text, count } = applyVersion(pkg, "0.47.0", "0.48.0");
  assert.equal(count, 1);
  assert.equal(text.includes(">=0.40.0"), true);
  assert.equal(text.includes('"0.48.0"'), true);
});

test("applyVersion: no occurrence — zero count, text untouched", () => {
  const { text, count } = applyVersion('{"version": "9.9.9"}', "0.47.0", "0.48.0");
  assert.equal(count, 0);
  assert.equal(text, '{"version": "9.9.9"}');
});

test("VERSION_FILES: exactly the six static manifests", () => {
  assert.deepEqual(VERSION_FILES, [
    "package.json",
    "plugin.json",
    ".claude-plugin/plugin.json",
    ".zcode-plugin/plugin.json",
    ".minimax-plugin/plugin.json",
    ".claude-plugin/marketplace.json",
  ]);
});

/** A copy of the six manifests, all on the given version (one file drifted). */
function manifestTree(version, drift = null) {
  const dir = mkdtempSync(join(tmpdir(), "version-bump-"));
  for (const rel of VERSION_FILES) {
    const abs = join(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, `{ "version": "${rel === drift ? "9.9.9" : version}" }\n`);
  }
  return dir;
}

test("compareVersions: numeric and semver-aware — 0.10.0 is above 0.9.0", () => {
  assert.equal(compareVersions("0.10.0", "0.9.0"), 1);
  assert.equal(compareVersions("0.9.0", "0.10.0"), -1);
  assert.equal(compareVersions("1.2.3", "1.2.3"), 0);
  assert.equal(compareVersions("1.2.4", "1.2.3"), 1);
  assert.equal(compareVersions("2.0.0", "1.99.99"), 1);
});

test("bumpVersion: a manifest without the old version aborts the whole bump — nothing is written", () => {
  const dir = manifestTree("0.62.0", "plugin.json");
  try {
    const before = VERSION_FILES.map((rel) => readFileSync(join(dir, rel), "utf8"));
    const result = bumpVersion(dir, "0.62.0", "0.63.0");
    assert.equal(result.findings.length, 1);
    assert.equal(result.written.length, 0);
    assert.ok(result.findings[0].includes('plugin.json: no "0.62.0" found'));
    const after = VERSION_FILES.map((rel) => readFileSync(join(dir, rel), "utf8"));
    assert.deepEqual(after, before); // the tree is byte-identical — the bump is atomic
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("bumpVersion: a downgrade is refused and the same version is a no-op — nothing is written", () => {
  const dir = manifestTree("0.62.0");
  try {
    const before = VERSION_FILES.map((rel) => readFileSync(join(dir, rel), "utf8"));
    const downgrade = bumpVersion(dir, "0.62.0", "0.61.0");
    assert.equal(downgrade.written.length, 0);
    assert.equal(downgrade.findings.length, 0);
    assert.ok(downgrade.note.includes("only moves forward"));
    const same = bumpVersion(dir, "0.62.0", "0.62.0");
    assert.equal(same.written.length, 0);
    assert.ok(same.note.includes("already the current version"));
    const after = VERSION_FILES.map((rel) => readFileSync(join(dir, rel), "utf8"));
    assert.deepEqual(after, before);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("bumpVersion: a forward bump rewrites all six manifests", () => {
  const dir = manifestTree("0.62.0");
  try {
    const result = bumpVersion(dir, "0.62.0", "0.63.0");
    assert.deepEqual(result.findings, []);
    assert.equal(result.written.length, 6);
    for (const rel of VERSION_FILES) {
      const text = readFileSync(join(dir, rel), "utf8");
      assert.ok(text.includes('"0.63.0"'), rel);
      assert.ok(!text.includes('"0.62.0"'), rel);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
