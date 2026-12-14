#!/usr/bin/env node
/**
 * requirements-check.mjs — mechanical check of an external requirements matrix.
 *
 *   - the table has ID, Source quote, Interpretation, Priority, Status, Handled
 *     by and Reason / next step columns;
 *   - every row has a unique R-n ID, a non-empty quote and interpretation;
 *   - priority is must / should / could and status is in-scope / out-of-scope /
 *     needs-clarification / duplicate;
 *   - out-of-scope carries a reason; needs-clarification carries an owner or
 *     next step; duplicate points to an existing requirement ID;
 *   - in-scope names an initiative/spec path (checked against --root when given)
 *     or TBD — needs validation via <how>;
 *   - every TBD carries its "needs validation via" path.
 *
 * Usage: node requirements-check.mjs <matrix.md> [--root <product-root>]
 * Exit codes: 0 — clean, 1 — findings, 2 — usage/IO trouble.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));
const note = (text) => process.stderr.write(Buffer.from(text, "utf8"));

const COL = {
  id: /^(?:id|ид)$/i,
  quote: /^(?:source\s+quote|quote|цитата(?:\s+источника)?)$/i,
  interpretation: /^(?:interpretation|трактовка|интерпретация)$/i,
  priority: /^(?:priority|приоритет)$/i,
  status: /^(?:status|статус)$/i,
  handled: /^(?:handled\s+by|где\s+учтено|связ(?:ан|ано)?)$/i,
  reason: /^(?:reason\s*\/?\s*next\s+step|reason|next\s+step|причина(?:\s*\/?\s*следующий\s+шаг)?|следующий\s+шаг)$/i,
};

const PRIORITY = new Map([
  ["must", "must"],
  ["обязательно", "must"],
  ["should", "should"],
  ["желательно", "should"],
  ["could", "could"],
  ["можно", "could"],
  ["опционально", "could"],
]);
const STATUS = new Map([
  ["in-scope", "in-scope"],
  ["out-of-scope", "out-of-scope"],
  ["needs-clarification", "needs-clarification"],
  ["duplicate", "duplicate"],
  ["в-объёме", "in-scope"],
  ["вне-объёма", "out-of-scope"],
  ["нужно-уточнение", "needs-clarification"],
  ["дубль", "duplicate"],
]);
const PLACEHOLDER_RE = /^(?:—|-|_+|n\/a|none|нет)$/i;
const VALIDATION_RE = /(?:needs validation via|нужн[ао]\s+проверк[аи]\s+через|требует\s+проверки\s+через)/i;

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

function linkTarget(cell) {
  const s = normCell(cell);
  const m = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/.exec(s);
  if (m) return m[1].split("#")[0].trim();
  return s;
}

function bareTbd(cell) {
  const s = normCell(cell);
  if (!/\bTBD\b/i.test(s)) return false;
  return !VALIDATION_RE.test(s);
}

export function checkRequirementsText(text, { root = null, exists = null } = {}) {
  const lines = String(text ?? "").split(/\r?\n/);
  const findings = [];
  const tables = parseTables(lines);
  let table = null;
  let header = null;
  for (const t of tables) {
    if (!t.rows.length) continue;
    const h = t.rows[0].map(normCell);
    const hId = h.findIndex((c) => COL.id.test(c));
    const hStatus = h.findIndex((c) => COL.status.test(c));
    if (hId !== -1 && hStatus !== -1) {
      table = t.rows.slice(1);
      header = h;
      break;
    }
  }
  if (!table) {
    return { findings: ["missing requirements table with ID and Status columns"] };
  }
  const col = (re) => header.findIndex((c) => re.test(c));
  const hId = col(COL.id);
  const hQuote = col(COL.quote);
  const hInterp = col(COL.interpretation);
  const hPriority = col(COL.priority);
  const hStatus = col(COL.status);
  const hHandled = col(COL.handled);
  const hReason = col(COL.reason);
  if (hQuote === -1) findings.push("requirements table has no Source quote column");
  if (hInterp === -1) findings.push("requirements table has no Interpretation column");
  if (hPriority === -1) findings.push("requirements table has no Priority column");
  if (hStatus === -1) findings.push("requirements table has no Status column");
  if (hHandled === -1) findings.push("requirements table has no Handled by column");
  if (hReason === -1) findings.push("requirements table has no Reason / next step column");

  const ids = new Set();
  for (const row of table) {
    const id = normCell(row[hId]);
    if (!id) findings.push("requirements row without an ID");
    else if (!/^R-\d+$/i.test(id)) findings.push(`requirement "${id}": ID must look like R-1`);
    else if (ids.has(id.toUpperCase())) findings.push(`requirement "${id}": duplicate ID`);
    else ids.add(id.toUpperCase());
    const label = id || "row";
    if (hQuote !== -1 && !normCell(row[hQuote])) findings.push(`requirement "${label}": missing source quote`);
    if (hInterp !== -1 && !normCell(row[hInterp])) findings.push(`requirement "${label}": missing interpretation`);
    if (hPriority !== -1) {
      const raw = normCell(row[hPriority]);
      if (!raw) findings.push(`requirement "${label}": missing priority`);
      else if (!PRIORITY.has(raw.toLowerCase())) findings.push(`requirement "${label}": priority "${raw}" is not must / should / could`);
    }
    let status = null;
    if (hStatus !== -1) {
      const raw = normCell(row[hStatus]);
      if (!raw) findings.push(`requirement "${label}": missing status`);
      else {
        status = STATUS.get(raw.toLowerCase()) ?? null;
        if (!status) findings.push(`requirement "${label}": status "${raw}" is not in-scope / out-of-scope / needs-clarification / duplicate`);
      }
    }
    const handled = hHandled !== -1 ? normCell(row[hHandled]) : "";
    const reason = hReason !== -1 ? normCell(row[hReason]) : "";
    if (status === "out-of-scope" && (!reason || PLACEHOLDER_RE.test(reason))) {
      findings.push(`requirement "${label}": out-of-scope without a reason`);
    }
    if (status === "needs-clarification" && (!reason || PLACEHOLDER_RE.test(reason))) {
      findings.push(`requirement "${label}": needs-clarification without an owner or next step`);
    }
    if (status === "duplicate") {
      const m = /\bR-\d+\b/i.exec(handled) || /\bR-\d+\b/i.exec(reason);
      if (!m) findings.push(`requirement "${label}": duplicate must name the original requirement ID (R-n)`);
    }
    if (status === "in-scope") {
      if (!handled || PLACEHOLDER_RE.test(handled)) {
        findings.push(`requirement "${label}": in-scope without a handler — link an initiative or spec, or write TBD — needs validation via <how>`);
      } else {
        const target = linkTarget(handled);
        if (/^[a-z][a-z0-9+.-]*:\/\//i.test(target)) {
          findings.push(`requirement "${label}": handler must be a path relative to the product root, not a URL`);
        } else if (!/^TBD\b/i.test(target)) {
          const checkExists = exists ?? (root ? (t) => existsSync(join(resolve(root), t)) : null);
          if (checkExists && !checkExists(target)) {
            findings.push(`requirement "${label}": handler "${target}" does not exist`);
          }
        }
      }
    }
    for (const [ci, cell] of row.entries()) {
      if (bareTbd(cell)) findings.push(`requirement "${label}": bare TBD in column "${header[ci] ?? ci + 1}" — write TBD — needs validation via <how>`);
    }
  }
  // The duplicate check above may see a forward reference; verify once more after all IDs are collected.
  const dupFindings = [];
  const seenIds = new Set(table.map((r) => normCell(r[hId]).toUpperCase()).filter((x) => /^R-\d+$/.test(x)));
  for (const row of table) {
    const id = normCell(row[hId]);
    const st = hStatus !== -1 ? STATUS.get(normCell(row[hStatus]).toLowerCase()) : null;
    if (st !== "duplicate") continue;
    const m = /\bR-\d+\b/i.exec(normCell(row[hHandled])) || /\bR-\d+\b/i.exec(normCell(row[hReason]));
    if (m && !seenIds.has(m[0].toUpperCase())) dupFindings.push(`requirement "${id}": duplicate points to ${m[0]} which is not in this matrix`);
  }
  for (const f of dupFindings) {
    if (!findings.includes(f)) findings.push(f);
  }
  return { findings: [...new Set(findings)] };
}

export function checkRequirementsFile(file, { root = null } = {}) {
  const text = readFileSync(file, "utf8");
  return checkRequirementsText(text, { root });
}

function main(argv) {
  let file = null;
  let root = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--root") { root = argv[++i] ?? null; continue; }
    if (argv[i].startsWith("--")) { note(`requirements-check: unknown option ${argv[i]}\n`); process.exit(2); }
    if (!file) file = argv[i];
    else { note("requirements-check: usage: node requirements-check.mjs <matrix.md> [--root <product-root>]\n"); process.exit(2); }
  }
  if (!file) {
    note("requirements-check: usage: node requirements-check.mjs <matrix.md> [--root <product-root>]\n");
    process.exit(2);
  }
  let result;
  try {
    result = checkRequirementsFile(file, { root });
  } catch (error) {
    note(`requirements-check: cannot read ${file}: ${error && error.message ? error.message : error}\n`);
    process.exit(2);
  }
  if (!result.findings.length) {
    out(`requirements-check: ${file} — clean\n`);
    process.exit(0);
  }
  out(`requirements-check: ${file} — ${result.findings.length} finding(s)\n`);
  for (const f of result.findings) out(`  - ${f}\n`);
  process.exit(1);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("requirements-check.mjs");
if (isCli) main(process.argv.slice(2));
