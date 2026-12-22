/**
 * Tests for skills/implementation-plan/scripts/check-plan.mjs — the structural validator for plan.
 * Run: node --test skills/implementation-plan/scripts/check-plan.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkReport, REQUIRED_HEADINGS } from "./check-plan.mjs";

const SCRIPT = fileURLToPath(new URL("./check-plan.mjs", import.meta.url));

const VALID = [
  "# implementation-plan report",
  "",
  "## Constraints",
  "Content.",
  "",
  "## Tasks",
  "Content.",
].join("\n");

function runCli(text) {
  const dir = mkdtempSync(join(tmpdir(), "check-implementation-plan-"));
  try {
    const file = join(dir, "artifact.md");
    writeFileSync(file, text);
    return spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf8" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("check-plan: a valid artifact passes", () => {
  assert.deepEqual(REQUIRED_HEADINGS, ["Constraints", "Tasks"]);
  assert.deepEqual(checkReport(VALID), []);
  const r = runCli(VALID);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("check-plan: a malformed artifact names the missing heading (CLI exits 1)", () => {
  const missing = "Tasks";
  const text = VALID.replace(`\n\n## ${missing}\nContent.`, "");
  const findings = checkReport(text);
  assert.equal(findings.length, 1);
  assert.match(findings[0], new RegExp(`missing required heading: ## ${missing}`));
  const r = runCli(text);
  assert.equal(r.status, 1);
  assert.match(r.stdout, new RegExp(`## ${missing}`));
});
