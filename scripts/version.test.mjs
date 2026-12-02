/**
 * Tests for version.mjs — the quoted-only version rewrite. The CLI itself needs no
 * test fixture: it is five file writes guarded by the manifest-sync test in hooks.
 * Run: node --test scripts/version.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyVersion, VERSION_FILES } from "./version.mjs";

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

test("VERSION_FILES: exactly the five static manifests", () => {
  assert.deepEqual(VERSION_FILES, [
    "package.json",
    "plugin.json",
    ".claude-plugin/plugin.json",
    ".zcode-plugin/plugin.json",
    ".claude-plugin/marketplace.json",
  ]);
});
