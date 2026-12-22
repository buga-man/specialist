/**
 * test.test.mjs — the test runner's discovery: which files run, which are the
 * derived mirrors that must not run twice, and why the runner never runs itself.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { isTestFile, testFiles } from "./test.mjs";

/** The runner itself — the file that must not be handed to `node --test`. */
const RUNNER = fileURLToPath(new URL("test.mjs", import.meta.url));
const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));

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
  assert.ok(!isTestFile("skills/decompositor/scripts/check-repo-spec.mjs")); // checker CLI, not a -spec test
  assert.ok(isTestFile("skills/decompositor/scripts/check-repo-spec.test.mjs"));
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

test("testFiles: the runner excludes itself — node's convention makes a file named test.mjs a test file", () => {
  assert.ok(isTestFile("scripts/test.mjs")); // the premise: node would run it
  assert.deepEqual(testFiles(["scripts/test.mjs", "scripts/test.test.mjs", "scripts/compliance.test.mjs"]), [
    "scripts/compliance.test.mjs",
    "scripts/test.test.mjs",
  ]);
});

test("the runner starts no second run inside a run — the marker stops the nesting", () => {
  // The marker the runner puts on its child: a module loaded under it must not start a
  // run of its own. Without it the runner runs itself, and the nested run runs it again.
  const res = spawnSync(process.execPath, [RUNNER], {
    cwd: REPO_ROOT,
    env: { ...process.env, SPECIALIST_TEST_RUNNER_CHILD: "1" },
    encoding: "utf8",
  });
  assert.equal(res.status, 0);
  assert.equal(res.stdout, "");
});
