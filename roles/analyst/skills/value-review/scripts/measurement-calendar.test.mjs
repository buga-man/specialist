/**
 * Tests for skills/value-review/scripts/measurement-calendar.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCalendar, parseSpecMetrics } from "./measurement-calendar.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "measurement-calendar.mjs");

const SPEC = `# Checkout — business specification

## 6. Success metrics
| Metric | Baseline | Target | When measured | Metric owner | Data source |
|---|---|---|---|---|---|
| Checkout conversion | 62% | 70% | 2026-12-31 | Head of Growth | funnel dashboard |
| Order confirmation time | 10 min | 5 min | 2026-12-14 | Ops lead | ops export |
| Refund rate | 4% | 2% | 2026-12-10 | Finance | ledger |
| Support tickets | 100/mo | 60/mo | 30 days after release | Support lead | helpdesk |
| Cart errors | 20/day | 5/day | 2027-01-15 | Dev lead | logs |
`;

const VALUE_REVIEW = `# Checkout conversion — value review

- Spec: docs/specs/2026-12-14-checkout.md

| Metric | Target | Actual | Verdict |
|---|---|---|---|
| Checkout conversion | 70% | 68% | not achieved |
`;

const NO_METRICS = `# Legacy feature — business specification

## 1. Business summary
No metrics yet.
`;

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "measurement-calendar-"));
  mkdirSync(join(root, "docs", "specs"), { recursive: true });
  mkdirSync(join(root, "docs", "product"), { recursive: true });
  writeFileSync(join(root, "docs", "specs", "2026-12-14-checkout.md"), SPEC);
  writeFileSync(join(root, "docs", "specs", "2026-12-01-legacy.md"), NO_METRICS);
  writeFileSync(join(root, "docs", "product", "2026-12-14-checkout-value.md"), VALUE_REVIEW);
  return { root, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

test("parseSpecMetrics: reads the English and Russian success-metrics table", () => {
  const p = parseSpecMetrics(SPEC);
  assert.equal(p.hasTable, true);
  assert.equal(p.metrics.length, 5);
  assert.equal(p.metrics[0].metric, "Checkout conversion");
  assert.equal(p.metrics[0].owner, "Head of Growth");
  const ru = `## 6. Метрики успеха
| Метрика | База | Цель | Когда мерим | Владелец метрики | Источник данных |
|---|---|---|---|---|---|
| Конверсия | 62% | 70% | 2026-12-31 | Head of Growth | Дашборд |
`;
  const r = parseSpecMetrics(ru);
  assert.equal(r.metrics.length, 1);
  assert.equal(r.metrics[0].when, "2026-12-31");
});

test("measurement-calendar: builds all statuses, writes the calendar, and is deterministic", () => {
  const f = fixture();
  try {
    const cal = buildCalendar(f.root, { today: "2026-12-14" });
    const status = Object.fromEntries(cal.rows.map((r) => [r.metric, r.status]));
    assert.equal(status["Checkout conversion"], "reviewed");
    assert.equal(status["Order confirmation time"], "due");
    assert.equal(status["Refund rate"], "overdue");
    assert.equal(status["Support tickets"], "no date");
    assert.equal(status["Cart errors"], "scheduled");
    assert.deepEqual(cal.summary, { reviewed: 1, scheduled: 1, due: 1, overdue: 1, "no date": 1 });
    assert.ok(cal.skipped.some((s) => /2026-12-01-legacy\.md/.test(s.spec) && /no success-metrics table/.test(s.reason)));

    const res = spawnSync(process.execPath, [SCRIPT, f.root, "--today", "2026-12-14", "--write"], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const outFile = join(f.root, "docs", "product", "measurement-calendar.md");
    assert.ok(existsSync(outFile));
    const first = readFileSync(outFile, "utf8");
    assert.match(first, /\| docs\/specs\/2026-12-14-checkout\.md \| Refund rate \| 2% \| 2026-12-10 \| Finance \| ledger \| overdue \|/);
    assert.match(first, /- Summary: reviewed 1, scheduled 1, due 1, overdue 1, no date 1/);
    assert.match(first, /2026-12-01-legacy\.md — no success-metrics table/);
    const res2 = spawnSync(process.execPath, [SCRIPT, f.root, "--today", "2026-12-14", "--write"], { encoding: "utf8" });
    assert.equal(res2.status, 0);
    assert.equal(readFileSync(outFile, "utf8"), first, "same inputs and date produce the same calendar");
  } finally {
    f.cleanup();
  }
});

test("measurement-calendar: chain layout — docs/chains/<slug>/spec.md feeds the same rows", () => {
  const root = mkdtempSync(join(tmpdir(), "measurement-calendar-chain-"));
  try {
    mkdirSync(join(root, "docs", "chains", "2026-12-14-checkout"), { recursive: true });
    mkdirSync(join(root, "docs", "product"), { recursive: true });
    writeFileSync(join(root, "docs", "chains", "2026-12-14-checkout", "spec.md"), SPEC);
    writeFileSync(
      join(root, "docs", "product", "2026-12-14-checkout-value.md"),
      VALUE_REVIEW.replace("docs/specs/2026-12-14-checkout.md", "docs/chains/2026-12-14-checkout/spec.md"),
    );
    const cal = buildCalendar(root, { today: "2026-12-14" });
    const status = Object.fromEntries(cal.rows.map((r) => [r.metric, r.status]));
    assert.equal(status["Checkout conversion"], "reviewed");
    assert.equal(status["Order confirmation time"], "due");
    assert.ok(cal.rows.every((r) => r.spec === "docs/chains/2026-12-14-checkout/spec.md"));
    assert.ok(!cal.skipped.some((s) => /specs directory not found/.test(s.reason)));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("measurement-calendar: JSON mode and invalid --today", () => {
  const f = fixture();
  try {
    const ok = spawnSync(process.execPath, [SCRIPT, f.root, "--today", "2026-12-14", "--json"], { encoding: "utf8" });
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    const parsed = JSON.parse(ok.stdout);
    assert.equal(parsed.rows.length, 5);
    const bad = spawnSync(process.execPath, [SCRIPT, f.root, "--today", "2026-13-99"], { encoding: "utf8" });
    assert.equal(bad.status, 2);
  } finally {
    f.cleanup();
  }
});
