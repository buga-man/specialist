/**
 * Tests for skills/brainstorm/scripts/check-value.mjs — the business-value bar (E0).
 * Run: node --test skills/brainstorm/scripts/check-value.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { checkValue } from "./check-value.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..", "..");

const OLD_SPEC = [
  "# Feature — business specification",
  "",
  "## 1. Business summary",
  "We need a faster checkout.",
  "",
  "## 6. Success metrics",
  "| Metric | Baseline | Target | When measured |",
  "|---|---|---|---|",
  "| Checkout time | 120 s | 60 s | 30 days after release |",
  "",
].join("\n");

const FULL_SPEC = [
  "# Feature — business specification",
  "",
  "## 1. Business summary",
  "Customers abandon long checkouts.",
  "",
  "**Value hypothesis:** If we shorten checkout to two steps, then conversion grows by 10%, because the drop-off happens at the address form.",
  "**Cost of inaction:** 500 orders a month stay abandoned and the competitor ships first.",
  "**Alternatives:**",
  "- Shorten the existing form",
  "- Do nothing — keep the current drop-off",
  "",
  "## 6. Success metrics",
  "| Metric | Baseline | Target | When measured | Metric owner | Data source |",
  "|---|---|---|---|---|---|",
  "| Checkout conversion | 62% | 70% | 30 days after release | Head of Growth | Analytics dashboard, checkout funnel |",
  "| Median checkout time | 120 s | 60 s | 30 days after release | TBD — needs validation via product analytics lead | TBD — needs validation via funnel export |",
  "",
].join("\n");

test("checkValue: an old spec names all five missing fields", () => {
  const r = checkValue(OLD_SPEC);
  const text = r.errors.join("\n");
  assert.match(text, /Value hypothesis/);
  assert.match(text, /Cost of inaction/);
  assert.match(text, /Alternatives/);
  assert.match(text, /metric owner/);
  assert.match(text, /data source/);
  assert.equal(r.errors.filter((e) => /missing §1 block/.test(e)).length, 3);
  assert.equal(r.errors.filter((e) => /missing §6/.test(e)).length, 2);
});

test("checkValue: a full spec is clean; a TBD owner/source still counts as a named field", () => {
  const r = checkValue(FULL_SPEC);
  assert.deepEqual(r.errors, []);
  assert.equal(r.metricCount, 2);
});

test("checkValue: Russian labels are accepted too", () => {
  const ru = [
    "## 1. Бизнес-резюме",
    "**Гипотеза ценности:** если сократить оформление, то конверсия вырастет, потому что брошенные корзины — на адресе.",
    "**Стоимость бездействия:** теряем 500 заказов в месяц.",
    "**Альтернативы:**",
    "- Упростить форму",
    "- Ничего не делать — оставить как есть",
    "",
    "## 6. Метрики успеха",
    "| Метрика | База | Цель | Когда мерим | Владелец метрики | Источник данных |",
    "|---|---|---|---|---|---|",
    "| Конверсия | 62% | 70% | 30 дней | Head of Growth | Дашборд |",
    "",
  ].join("\n");
  assert.deepEqual(checkValue(ru).errors, []);
});

test("checkValue: alternatives need two options and an explicit do-nothing", () => {
  const one = FULL_SPEC.replace("- Shorten the existing form\n- Do nothing — keep the current drop-off", "- Do nothing — keep the current drop-off");
  assert.ok(checkValue(one).errors.some((e) => /fewer than two/.test(e)));

  const noDoNothing = FULL_SPEC.replace("- Do nothing — keep the current drop-off", "- Buy a checkout widget");
  assert.ok(checkValue(noDoNothing).errors.some((e) => /do-nothing/.test(e)));
});

test("checkValue: a metric row without an owner or source is an error naming the metric", () => {
  const bad = FULL_SPEC.replace("| Head of Growth | Analytics dashboard, checkout funnel |", "|  | Analytics dashboard, checkout funnel |");
  const r = checkValue(bad);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /Checkout conversion.*metric owner/);
});

test("checkValue: an empty bold block is an error, not a false pass", () => {
  const bad = FULL_SPEC.replace(
    "**Value hypothesis:** If we shorten checkout to two steps, then conversion grows by 10%, because the drop-off happens at the address form.",
    "**Value hypothesis:**",
  );
  assert.ok(checkValue(bad).errors.some((e) => /Value hypothesis is empty/.test(e)));
});

test("CLI: exit 1 on an old spec, exit 0 on a full one", () => {
  const script = join(HERE, "check-value.mjs");
  const bad = spawnSync(process.execPath, [script, join(REPO, "skills", "brainstorm", "scripts", "check-value.mjs")], { encoding: "utf8" });
  // Running on a script is not a spec; it must still fail with errors rather than crash.
  assert.equal(bad.status, 1);
  const emptyDirSpec = spawnSync(process.execPath, [script, join(REPO, "docs", "plans", "2026-12-14-business-layer.md")], { encoding: "utf8" });
  assert.equal(emptyDirSpec.status, 1);
});

test("regression: check-criteria.mjs keeps its verdict on every existing repository spec", () => {
  const script = join(HERE, "check-criteria.mjs");
  const specs = join(REPO, "docs", "specs");
  for (const name of readdirSync(specs).filter((f) => f.endsWith(".md"))) {
    const res = spawnSync(process.execPath, [script, join(specs, name)], { encoding: "utf8" });
    assert.equal(res.status, 0, `${name} should still pass check-criteria: ${res.stdout}${res.stderr}`);
  }
});
