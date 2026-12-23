/**
 * Tests for skills/business-reports/scripts/launch-check.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkLaunch } from "./launch-check.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "launch-check.mjs");

const SPEC = [
  "# Checkout — business specification",
  "",
  "## 6. Success metrics",
  "| Metric | Baseline | Target | When measured | Metric owner | Data source |",
  "|---|---|---|---|---|---|",
  "| Checkout conversion | 62% | 70% | 30 days after release | Head of Growth | funnel dashboard |",
  "| Order confirmation time | 10 min | 5 min | 30 days after release | Ops lead | ops export |",
  "",
].join("\n");

const CLEAN = [
  "# Shorten checkout — launch plan",
  "",
  "- Initiative: [Shorten checkout](docs/product/2026-12-14-shorten-checkout.md)",
  "- Spec: [Checkout spec](docs/specs/2026-12-14-checkout.md)",
  "- Launch date: 2026-12-20",
  "- Launch owner: A. Petrova, PM",
  "",
  "## Audience and communication",
  "| Audience | Message | Channel | When | Owner |",
  "|---|---|---|---|---|",
  "| Customers | Checkout is shorter | In-app banner | 2026-12-20 | PM |",
  "",
  "## Enablement",
  "- Support training on the new flow — owner: Support lead",
  "",
  "## Rollout and access",
  "- 10% feature flag, then 100% after one day — owner: Tech lead",
  "",
  "## Measurement",
  "| Metric | Target | When measured | Metric owner | Data source | Value review date |",
  "|---|---|---|---|---|---|",
  "| Checkout conversion | 70% | 30 days after release | Head of Growth | funnel dashboard | 2027-01-15 |",
  "| Order confirmation time | 5 min | 30 days after release | Ops lead | ops export | 2027-01-15 |",
  "",
  "## Risks and rollback",
  "- Payment regression — trigger: error rate spike — rollback: turn the flag off — owner: Tech lead",
  "",
  "## Decision needed",
  "- None — the plan is within the approved scope.",
  "",
].join("\n");

function fixture(launch, spec = SPEC) {
  const root = mkdtempSync(join(tmpdir(), "launch-check-"));
  mkdirSync(join(root, "docs", "product", "launches"), { recursive: true });
  mkdirSync(join(root, "docs", "specs"), { recursive: true });
  writeFileSync(join(root, "docs", "specs", "2026-12-14-checkout.md"), spec);
  writeFileSync(join(root, "docs", "product", "2026-12-14-shorten-checkout.md"), "# Initiative\n");
  const file = join(root, "docs", "product", "launches", "2026-12-14-shorten-checkout-launch.md");
  writeFileSync(file, launch);
  return { root, file, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

test("launch-check: a clean launch plan covering every spec metric exits 0", () => {
  const f = fixture(CLEAN);
  try {
    assert.deepEqual(checkLaunch(CLEAN, { file: f.file }).findings, []);
    const res = spawnSync(process.execPath, [SCRIPT, f.file], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /clean/);
  } finally {
    f.cleanup();
  }
});

test("launch-check: names missing spec metrics, invented metrics, missing owners, bare TBD and missing section", () => {
  const broken = CLEAN
    .replace("| Order confirmation time | 5 min | 30 days after release | Ops lead | ops export | 2027-01-15 |\n", "")
    .replace("| Checkout conversion | 70% | 30 days after release | Head of Growth | funnel dashboard | 2027-01-15 |", "| Checkout conversion | 70% | 30 days after release |  | funnel dashboard | 2027-01-15 |\n| Dashboard visits | 1000 | 2027-01-01 | PM | dashboard | 2027-01-15 |")
    .replace("- Launch date: 2026-12-20", "- Launch date: TBD")
    .replace("## Enablement", "## Notes")
    .replace("- Payment regression — trigger: error rate spike — rollback: turn the flag off — owner: Tech lead", "- Payment regression — trigger: error rate spike — rollback: turn the flag off");
  const f = fixture(broken);
  try {
    const text = checkLaunch(broken, { file: f.file }).findings.join("\n");
    assert.match(text, /measurement missing spec metric "Order confirmation time"/);
    assert.match(text, /measurement metric "Dashboard visits" is not in the spec/);
    assert.match(text, /measurement "Checkout conversion": missing metric owner/);
    assert.match(text, /bare TBD/);
    assert.match(text, /missing enablement section/);
    assert.match(text, /risk item .*missing owner/);
    const res = spawnSync(process.execPath, [SCRIPT, f.file], { encoding: "utf8" });
    assert.equal(res.status, 1);
  } finally {
    f.cleanup();
  }
});

test("launch-check: missing spec path and missing initiative path are findings", () => {
  const broken = CLEAN
    .replace("docs/product/2026-12-14-shorten-checkout.md", "docs/product/missing.md")
    .replace("docs/specs/2026-12-14-checkout.md", "docs/specs/missing.md");
  const f = fixture(broken);
  try {
    const text = checkLaunch(broken, { file: f.file }).findings.join("\n");
    assert.match(text, /Initiative path "docs\/product\/missing\.md" does not exist/);
    assert.match(text, /Spec path "docs\/specs\/missing\.md" does not exist/);
  } finally {
    f.cleanup();
  }
});

test("launch-check: a spec without a success-metrics table is a finding", () => {
  const f = fixture(CLEAN, "# Spec\n\nNo metrics here.\n");
  try {
    const text = checkLaunch(CLEAN, { file: f.file }).findings.join("\n");
    assert.match(text, /spec has no success-metrics table/);
  } finally {
    f.cleanup();
  }
});
