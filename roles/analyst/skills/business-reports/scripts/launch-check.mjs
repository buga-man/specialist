#!/usr/bin/env node
/**
 * launch-check.mjs — mechanical check of a launch plan.
 *
 *   - header fields Initiative, Spec, Launch date, Launch owner exist;
 *   - the Initiative and Spec paths exist under the product root;
 *   - sections Audience and communication, Enablement, Rollout and access,
 *     Measurement, Risks and rollback, Decision needed exist and are non-empty;
 *   - the Measurement table covers every metric from spec section 6 exactly
 *     (no missing, no invented metric) with target, when measured, owner,
 *     data source and value review date on every row;
 *   - every risk bullet names an owner;
 *   - no bare TBD.
 *
 * Usage: node launch-check.mjs <launch.md> [--root <product-root>]
 * Exit codes: 0 — clean, 1 — findings, 2 — usage/IO trouble.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));
const note = (text) => process.stderr.write(Buffer.from(text, "utf8"));

const VALIDATION_RE = /(?:needs validation via|нужн[ао]\s+проверк[аи]\s+через|требует\s+проверки\s+через)/i;
const DASH_RE = /^(?:—|-|_+|n\/a|none|нет)$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}/;
const BULLET_RE = /^\s*(?:[-*+]|\d+[.)])\s+\S/;

const METRICS_HEADING_RE = /^(?:success\s+metrics\b|метрики\s+успеха|метрик[а-яё]*)/i;
const SECTION_RE = {
  audience: /^(?:audience\s+and\s+communication|аудитория\s+и\s+коммуникации)/i,
  enablement: /^(?:enablement|обучение|подготовка)/i,
  rollout: /^(?:rollout\s+and\s+access|раскатка\s+и\s+доступ|выкат(?:ка)?\s+и\s+доступ)/i,
  measurement: /^(?:measurement|измерения|метрики)/i,
  risks: /^(?:risks\s+and\s+rollback|риски\s+и\s+откат)/i,
  decision: /^(?:decision\s+needed|нужно\s+решение|требуется\s+решение)/i,
};
const MEASURE_COLS = {
  metric: /^(?:metric|метрика)$/i,
  target: /^(?:target|цель)$/i,
  when: /^(?:when\s+measured|когда\s+мерим|когда\s+измеряем)$/i,
  owner: /(?:metric\s+owner|owner|владел[а-яё]*)/i,
  source: /(?:data\s+source|source|источник)/i,
  review: /(?:value\s+review\s+date|review\s+date|дата\s+разбора\s+ценности|дата\s+пересмотра)/i,
};

function section(lines, headingRe) {
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = /^(#{1,6})\s+(.*)$/.exec(lines[i]);
    if (!m) continue;
    const name = m[2].replace(/^\d+[.)]?\s+/, "");
    if (headingRe.test(name)) {
      start = i + 1;
      level = m[1].length;
      break;
    }
  }
  if (start === -1) return null;
  const body = [];
  for (let i = start; i < lines.length; i++) {
    const m = /^(#{1,6})\s/.exec(lines[i]);
    if (m && m[1].length <= level) break;
    body.push(lines[i]);
  }
  return body;
}

function hasContent(lines) {
  return (lines ?? []).some((l) => l.trim() && !/^[-*_]{3,}$/.test(l.trim()));
}

function parseTables(lines) {
  const tables = [];
  let cur = null;
  for (const line of lines) {
    if (line.trim().startsWith("|")) {
      const cells = line.split("|").slice(1, -1).map((c) => c.trim());
      if (!cells.length) continue;
      const sep = cells.every((c) => /^:?-{2,}:?$/.test(c));
      if (!cur) cur = { rows: [] };
      if (!sep) cur.rows.push(cells);
    } else if (cur) {
      if (cur.rows.length) tables.push(cur);
      cur = null;
    }
  }
  if (cur && cur.rows.length) tables.push(cur);
  return tables;
}

function normCell(c) {
  return String(c ?? "").replace(/^\*+|\*+$/g, "").trim();
}

function fieldValue(lines, labelRe) {
  for (const line of lines) {
    const s = line.trim().replace(/^[-*+]\s+/, "").replace(/\*\*/g, "");
    const m = /^([^:]+):\s*(.*)$/.exec(s);
    if (m && labelRe.test(m[1].trim())) return m[2].trim();
  }
  return "";
}

function linkTarget(cell) {
  const s = String(cell ?? "").trim();
  const md = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/.exec(s);
  if (md) return md[1].split("#")[0].trim();
  const tick = /`([^`]+)`/.exec(s);
  if (tick) return tick[1].trim();
  return s.split(/\s+/)[0].replace(/[.,;)]+$/, "");
}

function bareTbd(cell) {
  return /\bTBD\b/i.test(cell) && !VALIDATION_RE.test(cell);
}

function checkPath(target, root, field, findings) {
  if (!target) return;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(target)) return;
  const clean = target.replace(/^\.\//, "");
  let ok = false;
  try {
    ok = existsSync(join(root, clean)) && statSync(join(root, clean)).isFile();
  } catch {
    ok = false;
  }
  if (!ok) findings.push(field + ' path "' + target + '" does not exist under the product root');
}

function specMetrics(text) {
  const sec = section(String(text ?? "").split(/\r?\n/), METRICS_HEADING_RE);
  if (!sec) return null;
  for (const t of parseTables(sec)) {
    if (!t.rows.length) continue;
    const header = t.rows[0].map(normCell);
    const hMetric = header.findIndex((c) => /^(?:metric|метрика)$/i.test(c));
    if (hMetric === -1) continue;
    return t.rows.slice(1).map((r) => normCell(r[hMetric])).filter(Boolean);
  }
  return null;
}

export function checkLaunch(text, { root, file = "" } = {}) {
  const lines = String(text ?? "").split(/\r?\n/);
  const findings = [];
  const rootDir = resolve(root ?? (file ? join(dirname(resolve(file)), "../../..") : "."));

  for (let i = 0; i < lines.length; i++) {
    if (bareTbd(lines[i])) findings.push("line " + (i + 1) + ": bare TBD — write TBD — needs validation via <how>");
  }

  const initiativeRaw = fieldValue(lines, /^(?:initiative|инициатива)$/i);
  if (!initiativeRaw || DASH_RE.test(initiativeRaw)) findings.push("missing Initiative header");
  else checkPath(linkTarget(initiativeRaw), rootDir, "Initiative", findings);

  const specRaw = fieldValue(lines, /^(?:spec|specification|спецификация)$/i);
  let specText = null;
  if (!specRaw || DASH_RE.test(specRaw)) findings.push("missing Spec header");
  else {
    const target = linkTarget(specRaw);
    const specPath = join(rootDir, target.replace(/^\.\//, ""));
    let ok = false;
    try {
      ok = existsSync(specPath) && statSync(specPath).isFile();
    } catch {
      ok = false;
    }
    if (!ok) findings.push('Spec path "' + target + '" does not exist under the product root');
    else {
      try {
        specText = readFileSync(specPath, "utf8");
      } catch {
        specText = null;
      }
    }
  }

  const launchDate = fieldValue(lines, /^(?:launch\s+date|дата\s+запуска)$/i);
  if (!launchDate || DASH_RE.test(launchDate)) findings.push("missing Launch date header");
  else if (!DATE_RE.test(launchDate) && !/^TBD\b/i.test(launchDate)) findings.push('Launch date "' + launchDate + '" is not YYYY-MM-DD');
  const launchOwner = fieldValue(lines, /^(?:launch\s+owner|владелец\s+запуска)$/i);
  if (!launchOwner || DASH_RE.test(launchOwner)) findings.push("missing Launch owner header");

  const secs = {};
  for (const [key, re] of Object.entries(SECTION_RE)) {
    const body = section(lines, re);
    secs[key] = body;
    if (body === null) findings.push("missing " + key + " section");
    else if (!hasContent(body)) findings.push(key + " section is empty");
  }

  const launchMetrics = [];
  if (secs.measurement) {
    const tables = parseTables(secs.measurement);
    let table = null;
    for (const t of tables) {
      if (!t.rows.length) continue;
      const h = t.rows[0].map(normCell);
      if (h.some((c) => MEASURE_COLS.metric.test(c))) { table = t; break; }
    }
    if (!table) {
      findings.push("Measurement section has no measurement table with a Metric column");
    } else {
      const header = table.rows[0].map(normCell);
      const col = (re) => header.findIndex((c) => re.test(c));
      const hMetric = col(MEASURE_COLS.metric);
      const hTarget = col(MEASURE_COLS.target);
      const hWhen = col(MEASURE_COLS.when);
      const hOwner = col(MEASURE_COLS.owner);
      const hSource = col(MEASURE_COLS.source);
      const hReview = col(MEASURE_COLS.review);
      for (const [name, idx] of [
        ["Target", hTarget], ["When measured", hWhen], ["Metric owner", hOwner],
        ["Data source", hSource], ["Value review date", hReview],
      ]) {
        if (idx === -1) findings.push("Measurement table has no " + name + " column");
      }
      const rows = table.rows.slice(1);
      if (!rows.length) findings.push("Measurement table has no rows");
      for (const row of rows) {
        const name = hMetric !== -1 ? normCell(row[hMetric]) : "row";
        if (hMetric !== -1 && (!name || DASH_RE.test(name))) findings.push("measurement row without a metric name");
        else launchMetrics.push(name);
        for (const [field, idx] of [
          ["target", hTarget], ["when measured", hWhen], ["metric owner", hOwner],
          ["data source", hSource], ["value review date", hReview],
        ]) {
          if (idx !== -1 && (!normCell(row[idx]) || DASH_RE.test(normCell(row[idx])))) {
            findings.push('measurement "' + name + '": missing ' + field);
          }
        }
      }
    }
  }

  if (specText !== null) {
    const specList = specMetrics(specText);
    if (specList === null) {
      findings.push("spec has no success-metrics table — the launch plan cannot trace measurements");
    } else {
      const launchLower = launchMetrics.map((m) => m.toLowerCase());
      for (const metric of specList) {
        if (!launchLower.includes(metric.toLowerCase())) findings.push('measurement missing spec metric "' + metric + '" — every section 6 metric must appear');
      }
      for (const metric of launchMetrics) {
        if (!specList.some((s) => s.toLowerCase() === metric.toLowerCase())) findings.push('measurement metric "' + metric + '" is not in the spec section 6 success metrics');
      }
    }
  }

  if (secs.risks) {
    const bullets = secs.risks.filter((l) => BULLET_RE.test(l));
    for (const line of bullets) {
      const m = /(?:owner|владелец)\s*:\s*(.*)$/i.exec(line);
      if (!m || !m[1].trim()) findings.push('risk item "' + line.trim().slice(0, 60) + '": missing owner');
    }
  }

  return { findings: [...new Set(findings)], root: rootDir };
}

function main(argv) {
  let file = null;
  let root = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--root") { root = argv[++i] ?? null; continue; }
    if (argv[i].startsWith("--")) { note("launch-check: unknown option " + argv[i] + "\n"); process.exit(2); }
    if (!file) file = argv[i];
    else { note("launch-check: usage: node launch-check.mjs <launch.md> [--root <product-root>]\n"); process.exit(2); }
  }
  if (!file) {
    note("launch-check: usage: node launch-check.mjs <launch.md> [--root <product-root>]\n");
    process.exit(2);
  }
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    note("launch-check: cannot read " + file + ": " + (error && error.message ? error.message : error) + "\n");
    process.exit(2);
  }
  const result = checkLaunch(text, { root, file });
  if (!result.findings.length) {
    out("launch-check: " + file + " — clean\n");
    process.exit(0);
  }
  out("launch-check: " + file + " — " + result.findings.length + " finding(s)\n");
  for (const f of result.findings) out("  - " + f + "\n");
  process.exit(1);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("launch-check.mjs");
if (isCli) main(process.argv.slice(2));
