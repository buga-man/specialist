#!/usr/bin/env node
/**
 * roadmap-check.mjs — the mechanical check of docs/product/roadmap.md against
 * the initiative files in the same folder (E3).
 *
 *   - every initiative file (YYYY-MM-DD-*.md except brief.md, roadmap.md,
 *     *-value.md, scans and reports) is either a roadmap row or a
 *     "consciously not doing" row;
 *   - every roadmap row links an existing initiative file and carries a
 *     priority, a rationale, a horizon (Now / Next / Later) and dependencies;
 *   - every "consciously not doing" row carries a reason;
 *   - the executive summary exists and is not empty.
 *
 * Usage: node roadmap-check.mjs [docsDir]   (default: docs/product)
 * Exit codes: 0 — clean, 1 — violations, 2 — usage/IO trouble.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));
const note = (text) => process.stderr.write(Buffer.from(text, "utf8"));

const EXEC_RE = /^#{1,6}\s*(?:\d+[.)]?\s*)?(?:executive\s+summary|резюме\s+для\s+руководства|краткое\s+резюме)\b/i;
const ROADMAP_RE = /^#{1,6}\s*(?:\d+[.)]?\s*)?(?:roadmap|портфель|дорожная\s+карта)\b/i;
const NOT_DOING_RE = /^#{1,6}\s*(?:\d+[.)]?\s*)?(?:consciously\s+not\s+doing|not\s+doing|сознательно\s+не\s+делаем|не\s+делаем)\b/i;

const COL = {
  id: /^(?:id|идентификатор|код)$/i,
  initiative: /^(?:initiative|инициатива|name|название)$/i,
  link: /^(?:link|file|reference|ссылка|файл)$/i,
  priority: /^(?:priority|приоритет)/i,
  rationale: /^(?:rationale|basis|обоснование)/i,
  horizon: /^(?:horizon|горизонт)/i,
  depends: /^(?:depends\s+on|dependencies|зависимости|зависит\s+от)/i,
  reason: /^(?:reason|причина)/i,
};

const HORIZON_RE = /^(?:now|next|later|сейчас|далее|следующий|позже|потом)$/i;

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
      if (!cur) cur = { rows: [], seps: [] };
      if (sep) cur.seps.push(cur.rows.length);
      else cur.rows.push(cells);
    } else if (cur) {
      if (cur.rows.length) tables.push(cur);
      cur = null;
    }
  }
  if (cur && cur.rows.length) tables.push(cur);
  return tables;
}

/** Splits a markdown document into named sections by heading; the heading line
 *  itself is excluded. */
function sectionsByHeading(lines, headingRe) {
  const outSections = [];
  let cur = null;
  for (const line of lines) {
    const m = /^(#{1,6})\s/.exec(line);
    if (m) {
      if (cur) outSections.push(cur);
      cur = headingRe.test(line) ? { lines: [], heading: line } : null;
      continue;
    }
    if (cur) cur.lines.push(line);
  }
  if (cur) outSections.push(cur);
  return outSections;
}

function nonEmptyLines(lines) {
  return lines.map((l) => l.trim()).filter((l) => l && !/^[-*_]{3,}$/.test(l));
}

/** A markdown link target from a cell: [text](target) → target, or the raw
 *  trimmed value if it is a plain relative path. */
function linkTarget(cell) {
  const s = normCell(cell);
  const m = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/.exec(s);
  if (m) return m[1].split("#")[0].trim();
  if (/^[^\s|]+\.md$/i.test(s)) return s;
  return "";
}

function isInitiativeFile(name) {
  if (!name.endsWith(".md")) return false;
  const lower = name.toLowerCase();
  if (["brief.md", "roadmap.md", "readme.md"].includes(lower)) return false;
  if (/(?:^|[-_])(value|opportunity-scan|pilot-report|scan|report)\.md$/i.test(name)) return false;
  return /^\d{4}-\d{2}-\d{2}-.+\.md$/.test(name);
}

export function parseRoadmap(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  const report = {
    executive: null,
    roadmapTable: null,
    notDoingTable: null,
    roadmapHeader: [],
    notDoingHeader: [],
  };
  const exec = sectionsByHeading(lines, EXEC_RE);
  for (const s of exec) {
    const content = nonEmptyLines(s.lines);
    if (content.length) {
      report.executive = content;
      break;
    }
  }
  if (!report.executive && exec.length) report.executive = [];
  // The document title "# Roadmap" matches the same heading rule as the
  // section "## Roadmap": take the first matching section that actually
  // carries a table.
  for (const s of sectionsByHeading(lines, ROADMAP_RE)) {
    const tables = parseTables(s.lines);
    if (tables.length) {
      report.roadmapTable = tables[0].rows.slice(1);
      report.roadmapHeader = tables[0].rows[0].map(normCell);
      break;
    }
  }
  for (const s of sectionsByHeading(lines, NOT_DOING_RE)) {
    const tables = parseTables(s.lines);
    if (tables.length) {
      report.notDoingTable = tables[0].rows.slice(1);
      report.notDoingHeader = tables[0].rows[0].map(normCell);
      break;
    }
  }
  return report;
}

function findColumn(header, re) {
  return header.findIndex((h) => re.test(h));
}

export function checkRoadmapText(text, { initFiles = [], exists = () => true } = {}) {
  const findings = [];
  const r = parseRoadmap(text);

  if (!r.executive) {
    findings.push("missing executive summary — the roadmap opens with 5–7 lines: what now / what next / what not doing / decision needed");
  } else if (!r.executive.length) {
    findings.push("executive summary is empty");
  }

  if (!r.roadmapTable) {
    findings.push("missing roadmap table (section Roadmap with columns ID, Initiative, Priority, Rationale, Horizon, Depends on)");
  } else {
    const hId = findColumn(r.roadmapHeader, COL.id);
    const hInit = findColumn(r.roadmapHeader, COL.initiative);
    const hLink = findColumn(r.roadmapHeader, COL.link);
    const hPriority = findColumn(r.roadmapHeader, COL.priority);
    const hRationale = findColumn(r.roadmapHeader, COL.rationale);
    const hHorizon = findColumn(r.roadmapHeader, COL.horizon);
    const hDepends = findColumn(r.roadmapHeader, COL.depends);
    if (hPriority === -1) findings.push("roadmap table has no Priority column");
    if (hRationale === -1) findings.push("roadmap table has no Rationale column");
    if (hHorizon === -1) findings.push("roadmap table has no Horizon column");
    if (hDepends === -1) findings.push("roadmap table has no Depends on column");
    if (hInit === -1 && hLink === -1) findings.push("roadmap table has no Initiative or Link column");
    for (let i = 0; i < r.roadmapTable.length; i++) {
      const row = r.roadmapTable[i];
      const label = (hId !== -1 && normCell(row[hId])) || (hInit !== -1 && normCell(row[hInit])) || `row ${i + 1}`;
      let target = "";
      if (hLink !== -1) target = linkTarget(row[hLink]);
      if (!target && hInit !== -1) target = linkTarget(row[hInit]);
      if (!target) {
        findings.push(`roadmap row "${label}": missing link to the initiative file`);
      } else if (!exists(target)) {
        findings.push(`roadmap row "${label}": link target "${target}" does not exist`);
      }
      if (hPriority !== -1 && !normCell(row[hPriority])) {
        findings.push(`roadmap row "${label}": missing priority`);
      }
      if (hRationale !== -1 && !normCell(row[hRationale])) {
        findings.push(`roadmap row "${label}": missing rationale`);
      }
      if (hHorizon !== -1) {
        const hz = normCell(row[hHorizon]);
        if (!hz) findings.push(`roadmap row "${label}": missing horizon`);
        else if (!HORIZON_RE.test(hz)) findings.push(`roadmap row "${label}": horizon "${hz}" is not Now / Next / Later`);
      }
      if (hDepends !== -1 && !normCell(row[hDepends])) {
        findings.push(`roadmap row "${label}": missing dependencies (write — when there are none)`);
      }
    }
  }

  if (!r.notDoingTable) {
    findings.push("missing consciously-not-doing table (section Consciously not doing with columns Initiative, Link, Reason)");
  } else {
    if (!r.notDoingTable.length) findings.push("consciously-not-doing section is empty — name what we do not do");
    const hReason = findColumn(r.notDoingHeader, COL.reason);
    const hInit = findColumn(r.notDoingHeader, COL.initiative);
    const hLink = findColumn(r.notDoingHeader, COL.link);
    if (hReason === -1) findings.push("consciously-not-doing table has no Reason column");
    for (let i = 0; i < r.notDoingTable.length; i++) {
      const row = r.notDoingTable[i];
      const label = (hInit !== -1 && normCell(row[hInit])) || (hLink !== -1 && normCell(row[hLink])) || `row ${i + 1}`;
      if (hReason !== -1 && !normCell(row[hReason])) {
        findings.push(`consciously not doing "${label}": missing reason`);
      }
      if (hLink !== -1) {
        const target = linkTarget(row[hLink]);
        if (target && !exists(target)) {
          findings.push(`consciously not doing "${label}": link target "${target}" does not exist`);
        }
      }
    }
  }

  // Coverage: every initiative file is a roadmap row or a not-doing row.
  const linked = new Set();
  const collectLinks = (rows, header, initCol, linkCol) => {
    for (const row of rows ?? []) {
      for (const col of [linkCol, initCol]) {
        if (col === -1 || col === undefined) continue;
        const t = linkTarget(row[col]);
        if (t) linked.add(t.replace(/^\.\//, ""));
      }
    }
  };
  if (r.roadmapTable) {
    collectLinks(
      r.roadmapTable,
      r.roadmapHeader,
      findColumn(r.roadmapHeader, COL.initiative),
      findColumn(r.roadmapHeader, COL.link),
    );
  }
  if (r.notDoingTable) {
    collectLinks(
      r.notDoingTable,
      r.notDoingHeader,
      findColumn(r.notDoingHeader, COL.initiative),
      findColumn(r.notDoingHeader, COL.link),
    );
  }
  for (const file of initFiles) {
    if (!linked.has(file)) {
      findings.push(`orphan initiative: "${file}" is neither in the roadmap table nor in consciously not doing`);
    }
  }
  return { findings, parsed: r };
}

export function checkRoadmapDir(dir) {
  const abs = resolve(dir);
  let stat;
  try {
    stat = statSync(abs);
  } catch (error) {
    return { error: `cannot read directory ${dir}: ${error.message}`, findings: [] };
  }
  if (!stat.isDirectory()) return { error: `${dir} is not a directory`, findings: [] };
  const roadmapPath = join(abs, "roadmap.md");
  if (!existsSync(roadmapPath)) {
    return { findings: ["roadmap.md not found in " + dir], parsed: null };
  }
  const text = readFileSync(roadmapPath, "utf8");
  const initFiles = readdirSync(abs).filter((f) => isInitiativeFile(f)).sort();
  const exists = (target) => {
    if (/^[a-z]+:\/\//i.test(target) || target.startsWith("/")) return false;
    try {
      return statSync(join(abs, target)).isFile();
    } catch {
      return false;
    }
  };
  return checkRoadmapText(text, { initFiles, exists });
}

function main(argv) {
  if (argv.length > 1) {
    note("roadmap-check: usage: node roadmap-check.mjs [docsDir]\n");
    process.exit(2);
  }
  const dir = argv[0] || join("docs", "product");
  const result = checkRoadmapDir(dir);
  if (result.error) {
    note(`roadmap-check: ${result.error}\n`);
    process.exit(2);
  }
  if (!result.findings.length) {
    out(`roadmap-check: ${dir} — clean\n`);
    process.exit(0);
  }
  out(`roadmap-check: ${dir} — ${result.findings.length} finding(s)\n`);
  for (const f of result.findings) out(`  - ${f}\n`);
  process.exit(1);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("roadmap-check.mjs");
if (isCli) main(process.argv.slice(2));
