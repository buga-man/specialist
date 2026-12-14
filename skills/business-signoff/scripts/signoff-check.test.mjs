/**
 * Tests for skills/business-signoff/scripts/signoff-check.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkSignoff } from "./signoff-check.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "signoff-check.mjs");

const SPEC = [
  "# Checkout — business specification",
  "",
  "## 4. Acceptance criteria",
  "1. When the cart has one item, the system shall show express checkout (must) — Verify: manual",
  "2. When the order total is under 50 USD, the system shall hide express checkout (must) — Verify: manual",
  "",
  "## 5. Business cases",
  "1. Buyer opens the cart.",
  "",
].join("\n");

const SIGNOFF = [
  "# Express checkout — business sign-off",
  "",
  "- Spec: [Checkout spec](docs/specs/2026-12-14-checkout.md)",
  "- Process map: —",
  "- Prepared by: Analyst",
  "- Sign-off owner: Head of Product",
  "- Environment / data: staging, demo data",
  "",
  "## Scenarios",
  "",
  "| ID | Criterion | Role | Preconditions | Steps | Expected result | Verdict | Evidence / note |",
  "|---|---|---|---|---|---|---|---|",
  "| UAT-1 | AC-1 | Buyer | Cart with one item | Open the cart, look at payment | Express checkout is shown | pass | screenshot 2026-12-18 |",
  "| UAT-2 | AC-2 | Buyer | Cart under 50 USD | Open the cart, look at payment | Express checkout is hidden | not run |  |",
  "",
].join("\n");

function fixture(dir, signoff) {
  const specDir = join(dir, "docs", "specs");
  const signoffDir = join(dir, "docs", "product", "signoff");
  mkdirSync(specDir, { recursive: true });
  mkdirSync(signoffDir, { recursive: true });
  writeFileSync(join(specDir, "2026-12-14-checkout.md"), SPEC, "utf8");
  const file = join(signoffDir, "2026-12-20-express-checkout-signoff.md");
  writeFileSync(file, signoff, "utf8");
  return file;
}

test("checkSignoff accepts a complete checklist", () => {
  const dir = mkdtempSync(join(tmpdir(), "signoff-"));
  try {
    const file = fixture(dir, SIGNOFF);
    const result = checkSignoff(SIGNOFF, { file });
    assert.deepEqual(result.findings, []);
    assert.equal(result.scenarioCount, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("checkSignoff reports coverage, verdict and evidence gaps", () => {
  const broken = SIGNOFF
    .replace("| UAT-2 | AC-2 |", "| UAT-2 | AC-7 |")
    .replace("| Express checkout is shown | pass | screenshot 2026-12-18 |", "| Express checkout is shown | pass |  |")
    .replace("| Express checkout is hidden | not run |", "|  | maybe |");
  const dir = mkdtempSync(join(tmpdir(), "signoff-"));
  try {
    const file = fixture(dir, broken);
    const { findings } = checkSignoff(broken, { file });
    assert.ok(findings.some((f) => f.includes("AC-2 is not covered")));
    assert.ok(findings.some((f) => f.includes("AC-7 is not in the spec")));
    assert.ok(findings.some((f) => f.includes('verdict "pass" needs an evidence')));
    assert.ok(findings.some((f) => f.includes('verdict "maybe"')));
    assert.ok(findings.some((f) => f.includes("missing expected result")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("checkSignoff checks header fields, spec path and duplicate IDs", () => {
  const broken = SIGNOFF
    .replace("docs/specs/2026-12-14-checkout.md", "docs/specs/missing.md")
    .replace("- Sign-off owner: Head of Product", "- Sign-off owner: —")
    .replace("| UAT-2 |", "| UAT-1 |");
  const dir = mkdtempSync(join(tmpdir(), "signoff-"));
  try {
    const file = fixture(dir, broken);
    const { findings } = checkSignoff(broken, { file });
    assert.ok(findings.some((f) => f.includes("Spec path")));
    assert.ok(findings.some((f) => f.includes("missing Sign-off owner")));
    assert.ok(findings.some((f) => f.includes('duplicate scenario ID "UAT-1"')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI exits 0 on clean and 1 on findings", () => {
  const dir = mkdtempSync(join(tmpdir(), "signoff-cli-"));
  try {
    const file = fixture(dir, SIGNOFF);
    const ok = spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf8" });
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.ok(ok.stdout.includes("clean"));
    const brokenFile = fixture(dir, SIGNOFF.replace("| UAT-1 | AC-1 |", "| UAT-1 | AC-9 |"));
    const bad = spawnSync(process.execPath, [SCRIPT, brokenFile], { encoding: "utf8" });
    assert.equal(bad.status, 1);
    assert.ok(bad.stdout.includes("AC-1 is not covered"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
