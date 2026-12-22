/**
 * Tests for skills/requirements-intake/scripts/requirements-check.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkRequirementsText } from "./requirements-check.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "requirements-check.mjs");

const CLEAN = `# Statement of work — requirements matrix

## Requirements
| ID | Source quote | Interpretation | Priority | Status | Handled by | Reason / next step |
|---|---|---|---|---|---|---|
| R-1 | "The portal shall show order status within 5 seconds." [source §1.2, p. 4] | Order status is visible to the customer within five seconds. | must | in-scope | docs/specs/2026-12-14-order-status.md | — |
| R-2 | "SMS notifications are required." [source §2] | Notifications by SMS. | should | out-of-scope | — | Mobile app push is the chosen channel; SMS is not planned. |
| R-3 | "Reports shall be exportable." [source §3] | Export of reports. | must | needs-clarification | — | A. Petrova — export format and volume must be clarified. |
| R-4 | "The portal shall show order status." [source §4] | same as R-1 | could | duplicate | R-1 | — |
| R-5 | "Single sign-on is desired." [source §5] | SSO login. | should | in-scope | TBD — needs validation via security review | — |
`;

function fixture(text) {
  const dir = mkdtempSync(join(tmpdir(), "requirements-check-"));
  mkdirSync(join(dir, "docs", "specs"), { recursive: true });
  writeFileSync(join(dir, "docs", "specs", "2026-12-14-order-status.md"), "# spec\n");
  const file = join(dir, "matrix.md");
  writeFileSync(file, text);
  return { dir, file, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("requirements-check: a clean matrix exits 0 and checks handler links against the root", () => {
  const f = fixture(CLEAN);
  try {
    const res = spawnSync(process.execPath, [SCRIPT, f.file, "--root", f.dir], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /clean/);
    assert.deepEqual(checkRequirementsText(CLEAN, { root: f.dir }).findings, []);
  } finally {
    f.cleanup();
  }
});

test("requirements-check: names missing reasons, next steps, duplicate targets, handler links and bare TBD", () => {
  const broken = `## Requirements
| ID | Source quote | Interpretation | Priority | Status | Handled by | Reason / next step |
|---|---|---|---|---|---|---|
| R-1 | "A" | reading | must | in-scope | docs/specs/missing.md | — |
| R-2 | "B" | reading | should | out-of-scope | — | — |
| R-3 | "C" | reading | must | needs-clarification | — |  |
| R-4 | "D" | reading | could | duplicate | R-99 | — |
| R-5 | "E" | reading | urgent | unknown | — | — |
| R-6 |  | reading | TBD | in-scope | — |  |
`;
  const f = fixture(broken);
  try {
    const { findings } = checkRequirementsText(broken, { root: f.dir });
    const text = findings.join("\n");
    assert.match(text, /R-1.*"docs\/specs\/missing\.md" does not exist/);
    assert.match(text, /R-2.*out-of-scope without a reason/);
    assert.match(text, /R-3.*needs-clarification without an owner or next step/);
    assert.match(text, /R-4.*R-99 which is not in this matrix/);
    assert.match(text, /R-5.*priority "urgent"/);
    assert.match(text, /R-5.*status "unknown"/);
    assert.match(text, /R-6.*missing source quote/);
    assert.match(text, /bare TBD/);
    const res = spawnSync(process.execPath, [SCRIPT, f.file, "--root", f.dir], { encoding: "utf8" });
    assert.equal(res.status, 1);
  } finally {
    f.cleanup();
  }
});

test("requirements-check: a matrix without the table is a finding", () => {
  const r = checkRequirementsText("# Matrix\n\nNo table here.\n");
  assert.match(r.findings.join("\n"), /missing requirements table/);
});

test("requirements-check: a header-only matrix is clean and an invalid ID is named", () => {
  const headerOnly = "## Requirements\n| ID | Source quote | Interpretation | Priority | Status | Handled by | Reason / next step |\n|---|---|---|---|---|---|---|\n";
  assert.deepEqual(checkRequirementsText(headerOnly, { root: "." }).findings, []);
  const badId = [
    "## Requirements",
    "| ID | Source quote | Interpretation | Priority | Status | Handled by | Reason / next step |",
    "|---|---|---|---|---|---|---|",
    '| X-1 | "A" | reading | must | in-scope | — | — |',
    "",
  ].join("\n");
  const text = checkRequirementsText(badId, { root: "." }).findings.join("\n");
  assert.match(text, /ID must look like R-1/);
});
