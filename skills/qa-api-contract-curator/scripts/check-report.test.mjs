/**
 * Tests for skills/qa-api-contract-curator/scripts/check-report.mjs — the structural validator for report.
 * Run: node --test skills/qa-api-contract-curator/scripts/check-report.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkReport, REQUIRED_HEADINGS } from "./check-report.mjs";

const SCRIPT = fileURLToPath(new URL("./check-report.mjs", import.meta.url));

const VALID = [
  "# qa-api-contract-curator report",
  "",
  "## Summary",
  "What was examined and how it came out.",
  "",
  "## Findings",
  "Findings table.",
  "",
  "## Verdict",
  "Terminal fact.",
  "",
  "## Next actions",
  "Next actions: none.",
].join("\n");

function runCli(text) {
  const dir = mkdtempSync(join(tmpdir(), "check-qa-api-contract-curator-"));
  try {
    const file = join(dir, "artifact.md");
    writeFileSync(file, text);
    return spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf8" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("check-report: a valid artifact passes", () => {
  assert.deepEqual(REQUIRED_HEADINGS, ["Summary", "Findings", "Verdict", "Next actions"]);
  assert.deepEqual(checkReport(VALID), []);
  const r = runCli(VALID);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("check-report: a malformed artifact names the missing heading (CLI exits 1)", () => {
  const missing = "Verdict";
  const text = VALID.replace(`## ${missing}\nTerminal fact.\n\n`, "");
  const findings = checkReport(text);
  assert.equal(findings.length, 1);
  assert.match(findings[0], new RegExp(`missing required heading: ## ${missing}`));
  const r = runCli(text);
  assert.equal(r.status, 1);
  assert.match(r.stdout, new RegExp(`## ${missing}`));
});
