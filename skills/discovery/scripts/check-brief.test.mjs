/**
 * Tests for skills/discovery/scripts/check-brief.mjs — the structural validator for brief.
 * Run: node --test skills/project-brief/scripts/check-brief.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkReport, REQUIRED_HEADINGS } from "./check-brief.mjs";

const SCRIPT = fileURLToPath(new URL("./check-brief.mjs", import.meta.url));

const VALID = [
  "# project-brief report",
  "",
  "## Problem or opportunity",
  "Content.",
  "",
  "## For whom",
  "Content.",
  "",
  "## Goals and metrics",
  "Content.",
  "",
  "## Stakeholders",
  "Content.",
  "",
  "## Constraints",
  "Content.",
  "",
  "## Sources",
  "Content.",
  "",
  "## Open questions",
  "Content.",
  "",
  "## Handoff to the initiatives mode",
  "Content.",
].join("\n");

function runCli(text) {
  const dir = mkdtempSync(join(tmpdir(), "check-project-brief-"));
  try {
    const file = join(dir, "artifact.md");
    writeFileSync(file, text);
    return spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf8" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("check-brief: a valid artifact passes", () => {
  assert.deepEqual(REQUIRED_HEADINGS, ["Problem or opportunity", "For whom", "Goals and metrics", "Stakeholders", "Constraints", "Sources", "Open questions", "Handoff to the initiatives mode"]);
  assert.deepEqual(checkReport(VALID), []);
  const r = runCli(VALID);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("check-brief: a malformed artifact names the missing heading (CLI exits 1)", () => {
  const missing = "Handoff to the initiatives mode";
  const text = VALID.replace(`\n\n## ${missing}\nContent.`, "");
  const findings = checkReport(text);
  assert.equal(findings.length, 1);
  assert.match(findings[0], new RegExp(`missing required heading: ## ${missing}`));
  const r = runCli(text);
  assert.equal(r.status, 1);
  assert.match(r.stdout, new RegExp(`## ${missing}`));
});
