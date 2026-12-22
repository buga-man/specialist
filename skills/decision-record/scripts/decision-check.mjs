#!/usr/bin/env node
/**
 * decision-check.mjs — mechanical check of the product decision log and the
 * assumptions register under docs/product.
 *
 * Decision records (docs/product/decisions/*.md):
 *   - frontmatter with id, status (proposed / accepted / rejected / superseded)
 *     and last-updated;
 *   - Decision owner and Date fields; Review date for proposed and accepted;
 *   - non-empty sections Decision, Context and problem, Options considered
 *     (at least two options), Consequences;
 *   - superseded records point at an existing decision file;
 *   - no bare TBD.
 *
 * Assumptions register (docs/product/assumptions.md):
 *   - table with ID, Assumption, Owner, How to validate, Review date, Status,
 *     Source;
 *   - unique A-n IDs, known statuses (open / confirmed / refuted);
 *   - open rows carry owner, validation method and review date; every row
 *     carries a source; no bare TBD.
 *
 * Usage: node decision-check.mjs <product-docs-dir>
 * Exit codes: 0 — clean, 1 — findings, 2 — usage/IO trouble.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));
const note = (text) => process.stderr.write(Buffer.from(text, "utf8"));

const DECISION_STATUS = new Map([
  ["proposed", "proposed"],
  ["accepted", "accepted"],
  ["rejected", "rejected"],
  ["superseded", "superseded"],
  ["предложено", "proposed"],
  ["принято", "accepted"],
  ["отклонено", "rejected"],
  ["заменено", "superseded"],
]);
const ASSUMPTION_STATUS = new Map([
  ["open", "open"],
  ["confirmed", "confirmed"],
  ["refuted", "refuted"],
  ["открыто", "open"],
  ["подтверждено", "confirmed"],
  ["опровергнуто", "refuted"],
]);
const VALIDATION_RE = /(?:needs validation via|нужн[ао]\s+проверк[аи]\s+через|требует\s+проверки\s+через)/i;
const DASH_RE = /^(?:—|-|_+|n\/a|none|нет)$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}/;

function normCell(c) {
  return String(c ?? "").replace(/^\*+|\*+$/g, "").trim();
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

function frontmatter(lines) {
  if (lines[0]?.trim() !== "---") return null;
  const data = {};
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === "---") return data;
    const m = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(lines[i].trim());
    if (m) data[m[1]] = m[2].trim();
  }
  return null;
}

function bareTbd(cell) {
  return /\bTBD\b/i.test(cell) && !VALIDATION_RE.test(cell);
}

function scanTbd(lines, label, findings) {
  for (let i = 0; i < lines.length; i++) {
    if (bareTbd(lines[i])) {
      findings.push(`${label}: bare TBD at line ${i + 1} — write TBD — needs validation via <how>`);
    }
  }
}

function fieldValue(lines, labelRe) {
  for (const line of lines) {
    let s = line.trim().replace(/^[-*+]\s+/, "").replace(/\*\*/g, "");
    const m = /^([^:]+):\s*(.*)$/.exec(s);
    if (m && labelRe.test(m[1].trim())) return m[2].trim();
  }
  return "";
}

function section(lines, headingRe) {
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = /^(#{1,6})\s+(.*)$/.exec(lines[i]);
    if (m && headingRe.test(m[2])) {
      start = i + 1;
      level = m[1].length;
      break;
    }
  }
  if (start === -1) return null;
  const outLines = [];
  for (let i = start; i < lines.length; i++) {
    const m = /^(#{1,6})\s+/.exec(lines[i]);
    if (m && m[1].length <= level) break;
    outLines.push(lines[i]);
  }
  return outLines;
}

function hasContent(lines) {
  return (lines ?? []).some((l) => l.trim() && !/^[-*_]{3,}$/.test(l.trim()));
}

function countOptions(lines) {
  const bullets = (lines ?? []).filter((l) => /^\s*(?:[-*+]|\d+[.)])\s+\S/.test(l));
  if (bullets.length) return bullets.length;
  const tables = parseTables(lines ?? []);
  if (!tables.length) return 0;
  const rows = tables[0].rows;
  if (!rows.length) return 0;
  let start = 0;
  if (/^(?:option|вариант)/i.test(normCell(rows[0][0]))) start = 1;
  return Math.max(0, rows.length - start);
}

function linkTarget(cell) {
  const s = normCell(cell);
  const m = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/.exec(s);
  return (m ? m[1] : s).split("#")[0].trim();
}

function checkDecisionFile(file, label, opts) {
  const findings = [];
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  const fm = frontmatter(lines);
  if (!fm) {
    findings.push(`${label}: missing frontmatter (id, status, last-updated)`);
    return findings;
  }
  if (!fm.id) findings.push(`${label}: frontmatter id is missing`);
  if (!fm.status) findings.push(`${label}: frontmatter status is missing`);
  else if (!DECISION_STATUS.has(fm.status.toLowerCase())) {
    findings.push(`${label}: status "${fm.status}" is not proposed / accepted / rejected / superseded`);
  }
  if (!fm["last-updated"]) findings.push(`${label}: frontmatter last-updated is missing`);
  const status = fm.status ? DECISION_STATUS.get(fm.status.toLowerCase()) ?? null : null;

  if (status === "superseded" && !/^---\s*$/m.test(lines[1] ?? "")) {
    // placeholder guard — never trips; kept for clarity
  }
  const owner = fieldValue(lines, /^(?:decision\s+owner|владелец\s+решения)$/i);
  if (!owner || DASH_RE.test(owner)) findings.push(`${label}: missing Decision owner`);
  const date = fieldValue(lines, /^(?:date|дата)$/i);
  if (!date || DASH_RE.test(date)) findings.push(`${label}: missing Date`);
  else if (!DATE_RE.test(date)) findings.push(`${label}: Date "${date}" is not YYYY-MM-DD`);
  const review = fieldValue(lines, /^(?:review\s+date|дата\s+пересмотра)$/i);
  const reviewPresent = review && !DASH_RE.test(review) && !(/^TBD/i.test(review) && !VALIDATION_RE.test(review));
  if ((status === "proposed" || status === "accepted") && !reviewPresent) {
    findings.push(`${label}: ${status} decision needs a Review date (a date or "whenever <trigger>")`);
  }

  if (status === "superseded") {
    const targetRaw = fieldValue(lines, /^(?:superseded\s+by|заменено|заменён\s+записью)$/i);
    if (!targetRaw || DASH_RE.test(targetRaw)) {
      findings.push(`${label}: superseded decision must name the newer record in "Superseded by"`);
    } else {
      const target = linkTarget(targetRaw);
      const candidates = [
        resolve(opts.docsDir, target),
        resolve(opts.decisionsDir, target),
        resolve(opts.docsDir, "decisions", target),
      ];
      if (!candidates.some((p) => existsSync(p))) {
        findings.push(`${label}: superseded-by target "${target}" does not exist`);
      }
    }
  }

  const required = [
    ["Decision", /^(?:decision|решение)$/i],
    ["Context and problem", /^(?:context(?:\s+and\s+problem)?|контекст(?:\s+и\s+проблема)?)$/i],
    ["Options considered", /^(?:options\s+considered|рассмотренные\s+варианты|варианты)$/i],
    ["Consequences", /^(?:consequences|последствия)$/i],
  ];
  for (const [name, re] of required) {
    const body = section(lines, re);
    if (body === null) findings.push(`${label}: missing section "${name}"`);
    else if (!hasContent(body)) findings.push(`${label}: section "${name}" is empty`);
  }
  const optionsBody = section(lines, /^(?:options\s+considered|рассмотренные\s+варианты|варианты)$/i);
  if (optionsBody && countOptions(optionsBody) < 2) {
    findings.push(`${label}: Options considered names fewer than two options`);
  }
  scanTbd(lines, label, findings);
  return findings;
}

function checkAssumptionsFile(file, label) {
  const findings = [];
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  const tables = parseTables(lines);
  const COLS = {
    id: /^(?:id|ид)$/i,
    assumption: /^(?:assumption|допущение)$/i,
    owner: /^(?:owner|владелец)$/i,
    validate: /^(?:how\s+to\s+validate|как\s+проверить|способ\s+проверки)$/i,
    review: /^(?:review\s+date|дата\s+пересмотра)$/i,
    status: /^(?:status|статус)$/i,
    source: /^(?:source|источник)$/i,
  };
  let header = null;
  let rows = null;
  for (const t of tables) {
    if (!t.rows.length) continue;
    const h = t.rows[0].map(normCell);
    if (h.some((c) => COLS.id.test(c)) && h.some((c) => COLS.status.test(c))) {
      header = h;
      rows = t.rows.slice(1);
      break;
    }
  }
  if (!rows) {
    findings.push(`${label}: missing assumptions table with ID and Status columns`);
    return findings;
  }
  const col = (re) => header.findIndex((c) => re.test(c));
  const hId = col(COLS.id);
  const hAssumption = col(COLS.assumption);
  const hOwner = col(COLS.owner);
  const hValidate = col(COLS.validate);
  const hReview = col(COLS.review);
  const hStatus = col(COLS.status);
  const hSource = col(COLS.source);
  for (const [name, idx] of [
    ["Assumption", hAssumption],
    ["Owner", hOwner],
    ["How to validate", hValidate],
    ["Review date", hReview],
    ["Status", hStatus],
    ["Source", hSource],
  ]) {
    if (idx === -1) findings.push(`${label}: assumptions table has no ${name} column`);
  }
  const ids = new Set();
  for (const row of rows) {
    const id = normCell(row[hId]);
    const label2 = id || "row";
    if (!id) findings.push(`${label}: assumption row without an ID`);
    else if (!/^A-\d+$/i.test(id)) findings.push(`${label}: assumption "${id}" — ID must look like A-1`);
    else if (ids.has(id.toUpperCase())) findings.push(`${label}: assumption "${id}": duplicate ID`);
    else ids.add(id.toUpperCase());
    const assumption = hAssumption !== -1 ? normCell(row[hAssumption]) : "";
    if (hAssumption !== -1 && (!assumption || DASH_RE.test(assumption))) findings.push(`${label}: assumption "${label2}": missing assumption text`);
    if (hOwner !== -1 && (!normCell(row[hOwner]) || DASH_RE.test(normCell(row[hOwner])))) {
      findings.push(`${label}: assumption "${label2}": missing owner`);
    }
    const statusRaw = hStatus !== -1 ? normCell(row[hStatus]) : "";
    const status = statusRaw ? ASSUMPTION_STATUS.get(statusRaw.toLowerCase()) ?? null : null;
    if (hStatus !== -1 && !status) findings.push(`${label}: assumption "${label2}": status "${statusRaw}" is not open / confirmed / refuted`);
    if (status === "open") {
      for (const [colName, idx] of [
        ["how to validate", hValidate],
        ["review date", hReview],
      ]) {
        if (idx !== -1) {
          const v = normCell(row[idx]);
          if (!v || DASH_RE.test(v)) findings.push(`${label}: open assumption "${label2}" has no ${colName}`);
        }
      }
    }
    if (hSource !== -1) {
      const v = normCell(row[hSource]);
      if (!v || DASH_RE.test(v)) findings.push(`${label}: assumption "${label2}": missing source`);
    }
    for (const [ci, cell] of row.entries()) {
      if (bareTbd(cell)) findings.push(`${label}: assumption "${label2}": bare TBD in column "${header[ci] ?? ci + 1}" — write TBD — needs validation via <how>`);
    }
  }
  scanTbd(lines.filter((l) => !l.trim().startsWith("|")), label, findings);
  return findings;
}

export function checkDecisionLog(docsDir) {
  const abs = resolve(docsDir);
  const findings = [];
  const decisionsDir = join(abs, "decisions");
  let decisionCount = 0;
  let hasDecisionsDir = false;
  try {
    hasDecisionsDir = existsSync(decisionsDir) && statSync(decisionsDir).isDirectory();
  } catch {
    hasDecisionsDir = false;
  }
  if (hasDecisionsDir) {
    for (const name of readdirSync(decisionsDir).filter((f) => f.endsWith(".md")).sort()) {
      const file = join(decisionsDir, name);
      if (!statSync(file).isFile()) continue;
      decisionCount++;
      findings.push(...checkDecisionFile(file, `decisions/${name}`, { docsDir: abs, decisionsDir }));
    }
  }
  const assumptionsFile = join(abs, "assumptions.md");
  let assumptionCount = 0;
  if (existsSync(assumptionsFile)) {
    const before = findings.length;
    findings.push(...checkAssumptionsFile(assumptionsFile, "assumptions.md"));
    const countMatches = 0;
    assumptionCount = readFileSync(assumptionsFile, "utf8").split(/\r?\n/).filter((l) => /^\|\s*A-\d+\s*\|/i.test(l)).length;
  }
  if (!hasDecisionsDir && !existsSync(assumptionsFile)) {
    findings.push(`no decisions directory and no assumptions.md found in ${docsDir}`);
  }
  return { findings: [...new Set(findings)], decisionCount, assumptionCount };
}

function main(argv) {
  if (argv.length !== 1 || argv[0].startsWith("--")) {
    note("decision-check: usage: node decision-check.mjs <product-docs-dir>\n");
    process.exit(2);
  }
  let report;
  try {
    report = checkDecisionLog(argv[0]);
  } catch (error) {
    note(`decision-check: cannot read ${argv[0]}: ${error && error.message ? error.message : error}\n`);
    process.exit(2);
  }
  if (!report.findings.length) {
    out(`decision-check: ${argv[0]} — clean (${report.decisionCount} decision(s), ${report.assumptionCount} assumption(s))\n`);
    process.exit(0);
  }
  out(`decision-check: ${argv[0]} — ${report.findings.length} finding(s)\n`);
  for (const f of report.findings) out(`  - ${f}\n`);
  process.exit(1);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("decision-check.mjs");
if (isCli) main(process.argv.slice(2));
