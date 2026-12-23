/**
 * Tests for skills/business-reports/scripts/business-case.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateBusinessCase, renderBusinessCase, validateInputs } from "./business-case.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "business-case.mjs");

const INPUT = {
  title: "Shorten checkout",
  currency: "USD",
  periodUnit: "year",
  discountRate: 0.1,
  discountRateSource: "finance policy memo 2026-11",
  benefits: [150, 150, 150],
  benefitsSource: "Growth model 2026-12",
  costs: [200, 100, 100],
  costsSource: "Delivery estimate 2026-12",
  date: "2026-12-14",
};

test("validateInputs rejects missing sources and mismatched series", () => {
  const findings = validateInputs({
    title: "X",
    currency: "USD",
    periodUnit: "year",
    discountRate: 0.1,
    benefits: [1, 2],
    costs: [1],
  });
  assert.ok(findings.some((f) => f.includes("discountRateSource")));
  assert.ok(findings.some((f) => f.includes("benefitsSource")));
  assert.ok(findings.some((f) => f.includes("costsSource")));
  assert.ok(findings.some((f) => f.includes("same number of periods")));
  assert.ok(Array.isArray(validateInputs(null)));
  assert.ok(validateInputs({ ...INPUT, periodUnit: "decade" }).some((f) => f.includes("periodUnit")));
});

test("evaluateBusinessCase computes payback, NPV and ROI", () => {
  const { findings, result } = evaluateBusinessCase(INPUT);
  assert.deepEqual(findings, []);
  assert.equal(result.base.payback, 2);
  assert.ok(Math.abs(result.base.npv - 33.4335) < 0.01);
  assert.equal(result.base.roi, 12.5);
  assert.equal(result.sensitivity.length, 7);
  const lowBenefits = result.sensitivity.find((r) => r.name === "Benefits -20%");
  assert.equal(lowBenefits.payback, null);
  assert.equal(lowBenefits.roi, -10);
});

test("renderBusinessCase includes the sources and the sensitivity table", () => {
  const { result } = evaluateBusinessCase(INPUT);
  const md = renderBusinessCase(result);
  assert.ok(md.includes("# Shorten checkout — business case"));
  assert.ok(md.includes("finance policy memo 2026-11"));
  assert.ok(md.includes("not recovered within 3 years"));
  assert.ok(md.includes("| Base | 2.00 years | 33.43 USD | 12.5% |"));
  assert.ok(md.includes("id: 2026-12-14-shorten-checkout-business-case"));
});

test("CLI writes the business case and fails on unsourced inputs", () => {
  const dir = mkdtempSync(join(tmpdir(), "business-case-"));
  try {
    const inputPath = join(dir, "case.json");
    const outPath = join(dir, "docs", "product", "business-cases", "case.md");
    writeFileSync(inputPath, JSON.stringify(INPUT), "utf8");
    const ok = spawnSync(process.execPath, [SCRIPT, inputPath, "--out", outPath], { encoding: "utf8" });
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.ok(existsSync(outPath));
    assert.ok(readFileSync(outPath, "utf8").includes("# Shorten checkout — business case"));

    const badPath = join(dir, "bad.json");
    writeFileSync(badPath, JSON.stringify({ ...INPUT, costsSource: "" }), "utf8");
    const bad = spawnSync(process.execPath, [SCRIPT, badPath], { encoding: "utf8" });
    assert.equal(bad.status, 1);
    assert.ok(bad.stdout.includes("costsSource"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
