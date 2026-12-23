/**
 * Tests for skills/review-code/scripts/report-core.mjs and check-report.mjs.
 * Run: node --test skills/review-code/scripts/check-report.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkReport, REQUIRED_HEADINGS } from "./check-report.mjs";
import { validateDocument } from "./report-core.mjs";

const SCRIPT = fileURLToPath(new URL("./check-report.mjs", import.meta.url));

const VALID = [
  "# Quality report",
  "",
  "## Summary",
  "Reviewed the diff; nothing blocking.",
  "",
  "## Findings",
  "No findings.",
  "",
  "## Verdict",
  "Clean.",
  "",
  "## Next actions",
  "Next actions: none.",
  "",
].join("\n");

function runCli(text) {
  const dir = mkdtempSync(join(tmpdir(), "check-report-"));
  try {
    const file = join(dir, "report.md");
    writeFileSync(file, text);
    return spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf8" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("check-report: a valid report passes (CLI exits 0)", () => {
  assert.deepEqual(REQUIRED_HEADINGS, ["Summary", "Findings", "Verdict", "Next actions"]);
  assert.deepEqual(checkReport(VALID), []);
  const r = runCli(VALID);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("check-report: nonsense content with the correct headings passes", () => {
  const text = "# Anything\n\n## Summary\nblah\n\n## Findings\nqqq\n\n## Verdict\nnope\n\n## Next actions\nzzz\n";
  assert.deepEqual(checkReport(text), []);
});

test("check-report: a missing heading is named (CLI exits 1)", () => {
  const text = VALID.replace("## Verdict\nClean.\n\n", "");
  const findings = checkReport(text);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /missing required heading: ## Verdict/);
  const r = runCli(text);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /## Verdict/);
});

test("check-report: an out-of-order heading is a finding", () => {
  const text = "# R\n\n## Summary\ns\n\n## Findings\nf\n\n## Next actions\nn\n\n## Verdict\nv\n";
  const findings = checkReport(text);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /out of order: ## Next actions/);
});

test("check-report: a heading inside a code fence does not satisfy the check", () => {
  const text = "# R\n\n## Summary\ns\n\n```md\n## Findings\n```\n\n## Verdict\nv\n\n## Next actions\nn\n";
  const findings = checkReport(text);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /missing required heading: ## Findings/);
});

test("report-core: numbering and case normalize; duplicates use first occurrence", () => {
  const numbered = "# S\n\n## 1. Summary\ns\n\n## 2. Findings\nf\n\n## 3. Verdict\nv\n\n## 4. Next actions\nn\n";
  assert.deepEqual(validateDocument(numbered, ["Summary", "Findings", "Verdict", "Next actions"]), []);
  const lower = "# S\n\n## summary\ns\n\n## findings\nf\n\n## verdict\nv\n\n## next actions\nn\n";
  assert.deepEqual(validateDocument(lower, ["Summary", "Findings", "Verdict", "Next actions"]), []);
  // Findings appears before Summary; a duplicate Findings later must not satisfy order
  const dup = "# S\n\n## Findings\nf\n\n## Summary\ns\n\n## Findings\nf2\n\n## Verdict\nv\n\n## Next actions\nn\n";
  const findings = checkReport(dup);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /out of order: ## Findings/);
});

test("check-report: missing file is a usage/IO error (exit 2)", () => {
  const r = spawnSync(process.execPath, [SCRIPT, "does-not-exist-report.md"], { encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /cannot read/);
});
