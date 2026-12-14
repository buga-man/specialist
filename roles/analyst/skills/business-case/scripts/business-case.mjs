#!/usr/bin/env node
/**
 * business-case.mjs — validate user-supplied business-case inputs and compute
 * payback, NPV, ROI, and a ±20% sensitivity. Renders a markdown business case.
 *
 * Usage: node business-case.mjs <inputs.json> [--out <business-case.md>]
 * Exit codes: 0 — written, 1 — invalid inputs (findings), 2 — usage/IO.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));
const note = (text) => process.stderr.write(Buffer.from(text, "utf8"));

const UNITS = ["year", "quarter", "month"];
const PLURAL = { year: "years", quarter: "quarters", month: "months" };

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const nonEmpty = (v) => typeof v === "string" && v.trim().length > 0;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validateInputs(input) {
  const findings = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return ["inputs must be a JSON object"];
  }
  if (!nonEmpty(input.title)) findings.push("missing title");
  if (!nonEmpty(input.currency)) findings.push("missing currency");
  if (!UNITS.includes(input.periodUnit)) findings.push("periodUnit must be one of year, quarter, month");
  if (!isNum(input.discountRate) || input.discountRate < 0 || input.discountRate >= 1) {
    findings.push("discountRate must be a finite number in [0, 1)");
  }
  if (!nonEmpty(input.discountRateSource)) findings.push("missing discountRateSource — the rate needs a source");
  if (input.date !== undefined && !DATE_RE.test(String(input.date))) findings.push("date must be YYYY-MM-DD when present");
  for (const key of ["benefits", "costs"]) {
    const arr = input[key];
    if (!Array.isArray(arr) || arr.length === 0) {
      findings.push(key + " must be a non-empty array of numbers");
      continue;
    }
    if (!arr.every((n) => isNum(n) && n >= 0)) findings.push(key + " must contain only finite numbers >= 0");
  }
  if (Array.isArray(input.benefits) && Array.isArray(input.costs) && input.benefits.length !== input.costs.length) {
    findings.push("benefits and costs must have the same number of periods");
  }
  if (!nonEmpty(input.benefitsSource)) findings.push("missing benefitsSource — benefit numbers need a source");
  if (!nonEmpty(input.costsSource)) findings.push("missing costsSource — cost numbers need a source");
  return [...new Set(findings)];
}

function paybackPeriods(nets) {
  let cum = 0;
  for (let i = 0; i < nets.length; i++) {
    const prev = cum;
    cum += nets[i];
    if (cum >= 0) {
      if (i === 0) return 1;
      return nets[i] > 0 ? i + (-prev) / nets[i] : i;
    }
  }
  return null;
}

function scenario(benefits, costs, bFactor, cFactor, rate) {
  const bs = benefits.map((v) => v * bFactor);
  const cs = costs.map((v) => v * cFactor);
  const nets = bs.map((v, i) => v - cs[i]);
  const totalBenefits = bs.reduce((a, v) => a + v, 0);
  const totalCosts = cs.reduce((a, v) => a + v, 0);
  const npv = nets.reduce((sum, net, i) => sum + net / Math.pow(1 + rate, i + 1), 0);
  const roi = totalCosts > 0 ? ((totalBenefits - totalCosts) / totalCosts) * 100 : null;
  return { payback: paybackPeriods(nets), npv, roi, totalBenefits, totalCosts };
}

export function evaluateBusinessCase(input) {
  const findings = validateInputs(input);
  if (findings.length) return { findings };
  const rate = input.discountRate;
  const base = scenario(input.benefits, input.costs, 1, 1, rate);
  const variants = [
    { name: "Base", b: 1, c: 1 },
    { name: "Benefits -20%", b: 0.8, c: 1 },
    { name: "Benefits +20%", b: 1.2, c: 1 },
    { name: "Costs -20%", b: 1, c: 0.8 },
    { name: "Costs +20%", b: 1, c: 1.2 },
    { name: "Downside (benefits -20%, costs +20%)", b: 0.8, c: 1.2 },
    { name: "Upside (benefits +20%, costs -20%)", b: 1.2, c: 0.8 },
  ];
  const sensitivity = variants.map((r) =>
    Object.assign({ name: r.name }, scenario(input.benefits, input.costs, r.b, r.c, rate)),
  );
  const nets = input.benefits.map((v, i) => v - input.costs[i]);
  return { findings: [], result: { input, base, nets, sensitivity } };
}

function fmt(n) {
  if (!Number.isFinite(n)) return "n/a";
  const sign = n < 0 ? "-" : "";
  return sign + Math.abs(n).toFixed(2);
}

function fmtPayback(p, unit, periods) {
  if (p === null) return "not recovered within " + periods + " " + PLURAL[unit];
  return p.toFixed(2) + " " + PLURAL[unit];
}

function fmtRoi(roi) {
  return roi === null ? "n/a (no costs)" : roi.toFixed(1) + "%";
}

function pct(rate) {
  return (rate * 100).toFixed(1).replace(/\.0$/, "") + "%";
}

function slug(text) {
  const s = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || "business-case";
}

export function renderBusinessCase(result) {
  const { input, base, nets, sensitivity } = result;
  const unit = input.periodUnit;
  const n = nets.length;
  const currency = input.currency.trim();
  const lines = [];
  lines.push("---");
  const idParts = [input.date, slug(input.title), "business-case"].filter(Boolean);
  lines.push("id: " + idParts.join("-"));
  lines.push("status: draft");
  if (input.date) lines.push("last-updated: " + input.date);
  lines.push("---", "");
  lines.push("# " + input.title.trim() + " — business case", "");
  lines.push("- Currency: " + currency);
  lines.push("- Period unit: " + unit + " (" + n + " periods)");
  lines.push("- Discount rate: " + pct(input.discountRate) + " (source: " + input.discountRateSource.trim() + ")");
  lines.push("- Benefits source: " + input.benefitsSource.trim());
  lines.push("- Costs source: " + input.costsSource.trim());
  lines.push("", "## Inputs", "", "| Period | Benefits | Costs | Net |", "|---|---|---|---|");
  for (let i = 0; i < n; i++) {
    lines.push("| " + (i + 1) + " | " + fmt(input.benefits[i]) + " | " + fmt(input.costs[i]) + " | " + fmt(nets[i]) + " |");
  }
  lines.push(
    "| **Total** | **" + fmt(base.totalBenefits) + "** | **" + fmt(base.totalCosts) +
      "** | **" + fmt(base.totalBenefits - base.totalCosts) + "** |",
  );
  lines.push("", "## Results", "");
  lines.push("- Payback: " + fmtPayback(base.payback, unit, n));
  lines.push("- NPV: " + fmt(base.npv) + " " + currency + " (end-of-period discounting at " + pct(input.discountRate) + ")");
  lines.push(
    "- ROI: " + fmtRoi(base.roi) + " (total benefits " + fmt(base.totalBenefits) +
      " vs total costs " + fmt(base.totalCosts) + ")",
  );
  lines.push("", "## Sensitivity (±20%)", "", "| Scenario | Payback | NPV | ROI |", "|---|---|---|---|");
  for (const row of sensitivity) {
    lines.push(
      "| " + row.name + " | " + fmtPayback(row.payback, unit, n) + " | " + fmt(row.npv) + " " + currency +
        " | " + fmtRoi(row.roi) + " |",
    );
  }
  lines.push("", "## Assumptions and limits", "");
  lines.push("- Every number above comes from the named sources; this script performs no estimates and converts no currency.");
  lines.push(
    "- Benefits and costs are net cash flows per " + unit +
      "; payback is the first period where cumulative net turns non-negative, interpolated inside the crossing period.",
  );
  lines.push("- NPV discounts each period end at the given rate; ROI is (total benefits - total costs) / total costs.");
  lines.push("- Sensitivity scales each series by ±20% independently; the Downside and Upside rows combine both moves.");
  lines.push("- A business case aids the decision; approval and the decision record belong to the sign-off process.");
  return lines.join("\n") + "\n";
}

function main(argv) {
  let file = null;
  let outFile = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") { outFile = argv[++i] ?? null; continue; }
    if (argv[i].startsWith("--")) { note("business-case: unknown option " + argv[i] + "\n"); process.exit(2); }
    if (!file) file = argv[i];
    else { note("business-case: usage: node business-case.mjs <inputs.json> [--out <file.md>]\n"); process.exit(2); }
  }
  if (!file) {
    note("business-case: usage: node business-case.mjs <inputs.json> [--out <file.md>]\n");
    process.exit(2);
  }
  let raw;
  try {
    raw = readFileSync(file, "utf8");
  } catch (error) {
    note("business-case: cannot read " + file + ": " + (error && error.message ? error.message : error) + "\n");
    process.exit(2);
  }
  let input;
  try {
    input = JSON.parse(raw);
  } catch (error) {
    note("business-case: " + file + " is not valid JSON: " + (error && error.message ? error.message : error) + "\n");
    process.exit(2);
  }
  const { findings, result } = evaluateBusinessCase(input);
  if (findings.length) {
    out("business-case: " + file + " — " + findings.length + " finding(s)\n");
    for (const f of findings) out("  - " + f + "\n");
    process.exit(1);
  }
  const md = renderBusinessCase(result);
  if (outFile) {
    try {
      mkdirSync(dirname(outFile), { recursive: true });
      writeFileSync(outFile, md, "utf8");
    } catch (error) {
      note("business-case: cannot write " + outFile + ": " + (error && error.message ? error.message : error) + "\n");
      process.exit(2);
    }
    out("business-case: wrote " + outFile + "\n");
  } else {
    out(md);
  }
  process.exit(0);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("business-case.mjs");
if (isCli) main(process.argv.slice(2));
