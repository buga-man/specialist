#!/usr/bin/env node
/**
 * glossary-check.mjs — mechanical check of docs/product/glossary.md.
 *
 *   - a table with Term, Definition, Synonyms / avoid and Owner columns exists;
 *   - every row has a non-empty term, definition and owner;
 *   - terms and synonyms (including the avoid markers) are unique across rows;
 *   - no bare TBD without "needs validation via" (or the Russian equivalent).
 *
 * Usage: node glossary-check.mjs <glossary.md>
 * Exit codes: 0 — clean, 1 — findings, 2 — usage/IO trouble.
 */
import { readFileSync } from "node:fs";

const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));
const note = (text) => process.stderr.write(Buffer.from(text, "utf8"));

const COL = {
  term: /^(?:term|термин)$/i,
  definition: /^(?:definition|определение)$/i,
  synonyms: /^(?:synonyms?\s*\/?\s*avoid|synonyms?|синонимы(?:\s*\/?\s*избегать)?)$/i,
  owner: /^(?:owner|владелец)$/i,
};
const VALIDATION_RE = /(?:needs validation via|нужн[ао]\s+проверк[аи]\s+через|требует\s+проверки\s+через)/i;
const DASH_RE = /^(?:—|-|_+|n\/a|none|нет)$/i;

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

function synonyms(cell) {
  const s = normCell(cell);
  if (!s || DASH_RE.test(s)) return [];
  return s
    .split(/[;,]/)
    .map((x) => x.replace(/^avoid\s*:/i, "").replace(/\(avoid\)/i, "").replace(/^избегать\s*:/i, "").trim())
    .filter((x) => x && !DASH_RE.test(x));
}

function bareTbd(cell) {
  const s = normCell(cell);
  return /\bTBD\b/i.test(s) && !VALIDATION_RE.test(s);
}

export function checkGlossary(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  const findings = [];
  const tables = parseTables(lines);
  let rows = null;
  let header = null;
  for (const t of tables) {
    if (!t.rows.length) continue;
    const h = t.rows[0].map(normCell);
    const hasTerm = h.findIndex((c) => COL.term.test(c));
    const hasDef = h.findIndex((c) => COL.definition.test(c));
    if (hasTerm !== -1 && hasDef !== -1) {
      rows = t.rows.slice(1);
      header = h;
      break;
    }
  }
  if (!rows) return { findings: ["missing glossary table with Term and Definition columns"] };
  const hTerm = header.findIndex((c) => COL.term.test(c));
  const hDef = header.findIndex((c) => COL.definition.test(c));
  const hSyn = header.findIndex((c) => COL.synonyms.test(c));
  const hOwner = header.findIndex((c) => COL.owner.test(c));
  if (hSyn === -1) findings.push("glossary table has no Synonyms / avoid column");
  if (hOwner === -1) findings.push("glossary table has no Owner column");

  const seen = new Map();
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];
    const term = normCell(row[hTerm]);
    const def = normCell(row[hDef]);
    const owner = hOwner !== -1 ? normCell(row[hOwner]) : "";
    const label = term || "row";
    if (!term) findings.push("glossary row without a term");
    if (!def) findings.push(`term "${label}": missing definition`);
    if (hOwner !== -1 && !owner) findings.push(`term "${label}": missing owner`);
    if (term) {
      const key = term.toLowerCase();
      const prev = seen.get(key);
      if (prev && prev.row !== rowIndex) findings.push(`term "${label}": duplicates term "${prev.label}"`);
      else if (!prev) seen.set(key, { label, row: rowIndex });
    }
    if (hSyn !== -1) {
      for (const syn of synonyms(row[hSyn])) {
        const key = syn.toLowerCase();
        if (key === term.toLowerCase()) continue;
        const prev = seen.get(key);
        if (prev && prev.row !== rowIndex) findings.push(`term "${label}": synonym "${syn}" conflicts with term "${prev.label}"`);
        else if (!prev) seen.set(key, { label, row: rowIndex });
      }
    }
    if (hSyn !== -1 && !normCell(row[hSyn])) findings.push(`term "${label}": missing Synonyms / avoid cell (write — when none)`);
    for (const [ci, cell] of row.entries()) {
      if (bareTbd(cell)) findings.push(`term "${label}": bare TBD in column "${header[ci] ?? ci + 1}" — write TBD — needs validation via <how>`);
    }
  }
  return { findings: [...new Set(findings)] };
}

function main(argv) {
  const file = argv[0];
  if (!file || argv.length > 1) {
    note("glossary-check: usage: node glossary-check.mjs <glossary.md>\n");
    process.exit(2);
  }
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    note(`glossary-check: cannot read ${file}: ${error && error.message ? error.message : error}\n`);
    process.exit(2);
  }
  const report = checkGlossary(text);
  if (!report.findings.length) {
    out(`glossary-check: ${file} — clean\n`);
    process.exit(0);
  }
  out(`glossary-check: ${file} — ${report.findings.length} finding(s)\n`);
  for (const f of report.findings) out(`  - ${f}\n`);
  process.exit(1);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("glossary-check.mjs");
if (isCli) main(process.argv.slice(2));
