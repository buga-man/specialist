/**
 * Tests for skills/qa-manual-test-designer/scripts/check-case.mjs — the case and
 * charter structural validator dispatched on the H1.
 * Run: node --test skills/qa-manual-test-designer/scripts/check-case.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkCase } from "./check-case.mjs";

const SCRIPT = fileURLToPath(new URL("./check-case.mjs", import.meta.url));

const VALID_CASE = [
  "# Test Case",
  "",
  "## [TC-1] Login",
  "",
  "**Module:** Auth",
  "",
  "## Preconditions",
  "User exists.",
  "",
  "## Test Steps",
  "",
  "| # | Action | Expected Result |",
  "|---|--------|-----------------|",
  "| 1 | Log in | Dashboard opens |",
  "",
  "## Postconditions",
  "Logged in.",
  "",
  "## Test Data",
  "demo / secret.",
  "",
  "## Traceability",
  "- **Requirement ID:** [REQ-1]",
  "",
  "## Automation Status",
  "Manual",
  "",
].join("\n");

const VALID_CHARTER = [
  "# Exploratory Testing Session Charter",
  "",
  "**Charter:** Explore checkout",
  "**Date:** 2026-12-22",
  "**Tester:** QA",
  "**Time-box:** 90 minutes",
  "",
  "## Mission",
  "Learn where checkout breaks.",
  "",
  "## Areas to Explore",
  "1. Cart",
  "",
  "## Setup",
  "- Build: local",
  "",
  "## Session Notes",
  "| Time | Action | Observation | Issue? |",
  "",
  "## Debrief",
  "- Bugs found: 0",
  "",
].join("\n");

function runCli(text) {
  const dir = mkdtempSync(join(tmpdir(), "check-case-"));
  try {
    const file = join(dir, "case.md");
    writeFileSync(file, text);
    return spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf8" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("check-case: a valid test case passes (CLI exits 0)", () => {
  assert.deepEqual(checkCase(VALID_CASE), []);
  const r = runCli(VALID_CASE);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("check-case: a case missing Traceability names it (CLI exits 1)", () => {
  const text = VALID_CASE.replace("## Traceability\n- **Requirement ID:** [REQ-1]\n\n", "");
  const findings = checkCase(text);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /missing required heading: ## Traceability/);
  const r = runCli(text);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Traceability/);
});

test("check-case: a case without the Test Steps table header is malformed", () => {
  const text = VALID_CASE.replace("| # | Action | Expected Result |\n|---|--------|-----------------|\n", "");
  const findings = checkCase(text);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /Test Steps table header/);
});

test("check-case: a valid charter passes", () => {
  assert.deepEqual(checkCase(VALID_CHARTER), []);
});

test("check-case: a charter missing a field or heading is malformed", () => {
  const noField = VALID_CHARTER.replace("**Time-box:** 90 minutes\n", "");
  const f1 = checkCase(noField);
  assert.equal(f1.length, 1);
  assert.match(f1[0], /missing charter field: \*\*Time-box:\*\*/);
  const noDebrief = VALID_CHARTER.replace("## Debrief\n- Bugs found: 0\n", "");
  const f2 = checkCase(noDebrief);
  assert.equal(f2.length, 1);
  assert.match(f2[0], /missing required heading: ## Debrief/);
});

test("check-case: an unrecognized H1 is named", () => {
  const findings = checkCase("# Something else\n\n## Summary\nx\n");
  assert.equal(findings.length, 1);
  assert.match(findings[0], /unrecognized H1/);
});
