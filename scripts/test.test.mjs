/**
 * test.test.mjs — the test runner's discovery: which files run, and which are the
 * derived mirrors that must not run twice.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { isTestFile, testFiles } from "./test.mjs";

test("isTestFile: the node naming conventions count, the others do not", () => {
  assert.ok(isTestFile("hooks/lib/spec-core.test.mjs"));
  assert.ok(isTestFile("skills/kb-index/scripts/kb.mjs.test.mjs"));
  assert.ok(isTestFile("scripts/check-extensions.test.mjs"));
  assert.ok(isTestFile("scripts/foo-test.mjs"));
  assert.ok(isTestFile("scripts/foo_test.mjs"));
  assert.ok(isTestFile("scripts/test.mjs"));
  assert.ok(isTestFile("scripts/test-foo.mjs"));
  assert.ok(isTestFile("scripts/test/nested.mjs")); // a test directory: every file counts
  assert.ok(!isTestFile("scripts/check-extensions.mjs"));
  assert.ok(isTestFile("scripts/foo.spec.mjs"));
  assert.ok(!isTestFile("skills/kb-index/scripts/kb.mjs"));
  assert.ok(!isTestFile("skills/test-analysis/scripts/probe.mjs")); // a test-prefixed directory is not a test file
  assert.ok(!isTestFile("docs/reviews/2026-12-11-plugin-review.md"));
});

test("testFiles: the derived mirrors are excluded, the sources are not", () => {
  const files = [
    "hooks/lib/spec-core.test.mjs",
    "roles/qa/skills/spec-review/SKILL.md",
    "roles/qa/skills/kb-index/scripts/kb.mjs.test.mjs",
    "scripts/compliance.test.mjs",
    "skills/change-impact/scripts/codemap-js.test.mjs",
    "skills/kb-index/scripts/kb.mjs",
  ];
  assert.deepEqual(testFiles(files), [
    "hooks/lib/spec-core.test.mjs",
    "scripts/compliance.test.mjs",
    "skills/change-impact/scripts/codemap-js.test.mjs",
  ]);
});

test("testFiles: the list is posix and sorted, whatever the host wrote", () => {
  const files = ["skills\\a\\b.test.mjs", "hooks\\z.test.mjs"];
  assert.deepEqual(testFiles(files), ["hooks/z.test.mjs", "skills/a/b.test.mjs"]);
});

test("testFiles: an empty repository yields no arguments", () => {
  assert.deepEqual(testFiles([]), []);
});
