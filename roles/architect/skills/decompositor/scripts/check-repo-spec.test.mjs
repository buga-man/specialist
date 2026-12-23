/**
 * Tests for skills/decompositor/scripts/check-repo-spec.mjs — the structural validator for repo-spec.
 * Run: node --test skills/decompositor/scripts/check-repo-spec.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkReport, REQUIRED_HEADINGS } from "./check-repo-spec.mjs";

const SCRIPT = fileURLToPath(new URL("./check-repo-spec.mjs", import.meta.url));

const VALID = [
  "# decompositor report",
  "",
  "## Role in the feature",
  "Content.",
  "",
  "## Changes",
  "Content.",
  "",
  "## Repo-side contracts",
  "Content.",
  "",
  "## Tests",
  "Content.",
  "",
  "## Order and dependencies",
  "Content.",
  "",
  "## Open questions",
  "Content.",
  "",
  "## Decisions and rationale",
  "Content.",
  "",
  "## Amendments",
  "Content.",
].join("\n");

function runCli(text) {
  const dir = mkdtempSync(join(tmpdir(), "check-decompositor-"));
  try {
    const file = join(dir, "artifact.md");
    writeFileSync(file, text);
    return spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf8" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("check-repo-spec: a valid artifact passes", () => {
  assert.deepEqual(REQUIRED_HEADINGS, ["Role in the feature", "Changes", "Repo-side contracts", "Tests", "Order and dependencies", "Open questions", "Decisions and rationale", "Amendments"]);
  assert.deepEqual(checkReport(VALID), []);
  const r = runCli(VALID);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("check-repo-spec: a malformed artifact names the missing heading (CLI exits 1)", () => {
  const missing = "Amendments";
  const text = VALID.replace(`\n\n## ${missing}\nContent.`, "");
  const findings = checkReport(text);
  assert.equal(findings.length, 1);
  assert.match(findings[0], new RegExp(`missing required heading: ## ${missing}`));
  const r = runCli(text);
  assert.equal(r.status, 1);
  assert.match(r.stdout, new RegExp(`## ${missing}`));
});
