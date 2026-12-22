/**
 * Tests for scripts/check-syntax.mjs — the tracked .mjs syntax pass.
 * Run: node --test scripts/check-syntax.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { syntaxTargets, runSyntaxCheck, syntaxFindings } from "./check-syntax.mjs";

test("syntaxTargets: keeps tracked .mjs outside roles/, drops roles/ and non-.mjs", () => {
  assert.deepEqual(
    syntaxTargets([
      "hooks/lib/x.mjs",
      "roles/qa/skills/x.mjs",
      "roles\\qa\\skills\\y.mjs",
      "skills/a/scripts/b.mjs",
      "README.md",
      "scripts/y.mjs",
      "hooks/lib/a.ts",
    ]),
    ["hooks/lib/x.mjs", "scripts/y.mjs", "skills/a/scripts/b.mjs"],
  );
  assert.deepEqual(syntaxTargets([]), []);
  assert.deepEqual(syntaxTargets(null), []);
});

test("syntaxFindings/runSyntaxCheck: a fake checker parse error exits non-zero and names the file", () => {
  const checker = (file) =>
    file === "hooks/lib/bad.mjs"
      ? { status: 1, stderr: "SyntaxError: Unexpected token", stdout: "" }
      : { status: 0, stderr: "", stdout: "" };
  const findings = syntaxFindings(["hooks/lib/good.mjs", "hooks/lib/bad.mjs"], checker);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /hooks\/lib\/bad\.mjs/);
  assert.match(findings[0], /SyntaxError/);
  const capture = [];
  const orig = process.stdout.write;
  process.stdout.write = (chunk) => {
    capture.push(String(chunk));
    return true;
  };
  try {
    assert.equal(runSyntaxCheck(["hooks/lib/good.mjs", "hooks/lib/bad.mjs"], checker), 1);
    assert.equal(runSyntaxCheck(["hooks/lib/good.mjs"], checker), 0);
  } finally {
    process.stdout.write = orig;
  }
  assert.match(capture.join(""), /hooks\/lib\/bad\.mjs/);
  assert.match(capture.join(""), /1 syntax error/);
});
