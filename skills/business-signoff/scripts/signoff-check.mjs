#!/usr/bin/env node
/**
 * signoff-check.mjs — mechanical check of a business sign-off (UAT) checklist.
 *
 *   - header fields Spec, Prepared by, Sign-off owner, Environment / data exist;
 *   - the Spec path exists under the product root; an optional Process map path
 *     exists when given;
 *   - section Scenarios carries a table with ID, Criterion, Role, Preconditions,
 *     Steps, Expected result, Verdict, Evidence / note;
 *   - every spec section 4 acceptance criterion is covered by a scenario and
 *     every referenced AC exists in the spec;
 *   - scenario IDs are UAT-n and unique; role, steps and expected result are
 *     filled; verdict is one of not run, pass, fail, blocked; pass, fail and
 *     blocked carry a non-empty evidence or note;
 *   - no bare TBD.
 *
 * The check validates structure and coverage only — it never invents or judges
 * a verdict. Verdicts are the sign-off owner's.
 *
 * Usage: node signoff-check.mjs <signoff.md> [--root <product-root>]
 * Exit codes: 0 — clean, 1 — findings, 2 — usage/IO trouble.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));
const note = (text) => process.stderr.write(Buffer.from(text, "utf8"));

const VALIDATION_RE = /(?:needs validation via|нужн[ао]\s+проверк[аи]\s+через|требует\s+проверки\s+через)/i;
const DASH_RE = /^(?:—|-|_+|n\/a|none|нет)$/i;
const VERDICTS = new Set(["not run", "pass", "fail", "blocked"]);

const SECTION_RE = /^(?:scenarios|сценарии)$/i;
const SPEC_AC_RE = /^(?:acceptance\s+criteria|критерии\s+при[её]мки)$/i;
const COLS = [
  { key: "id", label: "ID", re: /^(?:id|ид|№)$/i },
  { key: "criterion", label: "Criterion", re: /^(?:criterion|критерий)$/i },
  { key: "role", label: "Role", re: /^(?:role|роль)$/i },
  { key: "preconditions", label: "Preconditions", re: /^(?:preconditions?|предусловия)$/i },
  { key: "steps", label: "Steps", re: /^(?:steps?|шаги)$/i },
  { key: "expected", label: "Expected result", re: /^(?:expected\s+result|ожидаемый\s+результат)$/i },
  { key: "verdict", label: "Verdict", re: /^(?:verdict|вердикт|статус)$/i },
  { key: "evidence", label: "Evidence / note", re: /(?:evidence|note|доказательств|примечани|заметк)/i },
];

function section(lines, headingRe) {
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = /^(#{1,6})\s+(.*)$/.exec(lines[i]);
    if (!m) continue;
    const name = m[2].replace(/^[0-9]+[.)]?\s+/, "").trim();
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
  return String(c ?? "")
    .replace(/[*]+/g, "")
    .replace(/\x60/g, "")
    .trim();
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
  const tick = /\x60([^\x60]+)\x60/.exec(s);
  if (tick) return tick[1].trim();
  return s.split(/\s+/)[0].replace(/[.,;)]+$/, "");
}

function bareTbd(cell) {
  return /(?:^|\W)TBD(?:\W|$)/i.test(cell) && !VALIDATION_RE.test(cell);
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

function specCriteria(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  const sec = section(lines, SPEC_AC_RE);
  if (sec === null) return null;
  const criteria = [];
  let fence = false;
  for (const line of sec) {
    if (/^\s*\x60\x60\x60/.test(line) || /^\s*~~~/.test(line)) {
      fence = !fence;
      continue;
    }
    if (fence) continue;
    if (/^\s*\d+[.)]\s+\S/.test(line)) criteria.push("AC-" + (criteria.length + 1));
  }
  return criteria;
}

export function checkSignoff(text, { root, file = "" } = {}) {
  const lines = String(text ?? "").split(/\r?\n/);
  const findings = [];
  const rootDir = resolve(root ?? (file ? join(dirname(resolve(file)), "../../..") : "."));

  for (let i = 0; i < lines.length; i++) {
    if (bareTbd(lines[i])) findings.push("line " + (i + 1) + ": bare TBD — write TBD — needs validation via <how>");
  }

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

  const processMapRaw = fieldValue(lines, /^(?:process\s+map|карта\s+процесса)$/i);
  if (processMapRaw && !DASH_RE.test(processMapRaw) && !(bareTbd(processMapRaw) === false && /TBD/i.test(processMapRaw))) {
    checkPath(linkTarget(processMapRaw), rootDir, "Process map", findings);
  }

  for (const [label, re] of [
    ["Prepared by", /^(?:prepared\s+by|подготовил[а-яё]*|подготовлено)$/i],
    ["Sign-off owner", /^(?:sign-?off\s+owner|владелец\s+подписания|кому\s+подписывать)$/i],
    ["Environment / data", /^(?:environment\s*\/\s*data|окружение\s*\/\s*данные|окружение\s+и\s+данные)$/i],
  ]) {
    const value = fieldValue(lines, re);
    if (!value || DASH_RE.test(value)) findings.push("missing " + label + " header");
  }

  const sec = section(lines, SECTION_RE);
  let scenarioCount = 0;
  let table = null;
  if (sec === null) findings.push("missing Scenarios section");
  else {
    for (const t of parseTables(sec)) {
      if (t.rows.length && t.rows[0].some((c) => COLS[0].re.test(normCell(c)))) {
        table = t;
        break;
      }
    }
    if (!table) findings.push("Scenarios section has no scenario table with an ID column");
  }

  const referenced = new Set();
  const ids = new Set();
  if (table) {
    const header = table.rows[0].map(normCell);
    const idx = {};
    for (const col of COLS) {
      idx[col.key] = header.findIndex((c, i) => {
        const used = Object.values(idx);
        return !used.includes(i) && col.re.test(c);
      });
      if (idx[col.key] === -1) findings.push("Scenarios table has no " + col.label + " column");
    }
    const rows = table.rows.slice(1);
    scenarioCount = rows.length;
    if (!rows.length) findings.push("Scenarios table has no rows");
    for (const row of rows) {
      const cell = (key) => (idx[key] === -1 ? "" : normCell(row[idx[key]]));
      const id = cell("id");
      if (!/^UAT-\d+$/.test(id)) findings.push('scenario ID "' + (id || "missing") + '" is not UAT-n');
      else if (ids.has(id)) findings.push('duplicate scenario ID "' + id + '"');
      else ids.add(id);
      const label = id || "scenario";

      for (const key of ["role", "steps", "expected"]) {
        const value = cell(key);
        if (!value || DASH_RE.test(value)) {
          const labelName = key === "expected" ? "expected result" : key;
          findings.push('scenario "' + label + '": missing ' + labelName);
        }
      }

      const criteriaRaw = cell("criterion");
      if (!criteriaRaw) findings.push('scenario "' + label + '": missing criterion');
      else {
        for (const part of criteriaRaw.split(/[,;/]/).map((s) => s.trim()).filter(Boolean)) {
          if (!/^AC-\d+$/i.test(part)) findings.push('scenario "' + label + '": criterion "' + part + '" is not AC-n');
          else referenced.add(part.toUpperCase());
        }
      }

      const verdictRaw = cell("verdict").toLowerCase().replace(/\s+/g, " ");
      if (!VERDICTS.has(verdictRaw)) {
        findings.push('scenario "' + label + '": verdict "' + cell("verdict") + '" must be one of not run, pass, fail, blocked');
      } else if (verdictRaw !== "not run") {
        const evidence = cell("evidence");
        if (!evidence || DASH_RE.test(evidence)) {
          findings.push('scenario "' + label + '": verdict "' + verdictRaw + '" needs an evidence or note');
        }
      }
    }
  }

  if (specText !== null) {
    const criteria = specCriteria(specText);
    if (criteria === null) findings.push("spec has no Acceptance criteria section (section 4)");
    else if (!criteria.length) findings.push("spec section 4 has no numbered acceptance criteria");
    else {
      for (const ac of criteria) {
        if (!referenced.has(ac)) findings.push("spec criterion " + ac + " is not covered by any scenario");
      }
      for (const ac of referenced) {
        if (!criteria.includes(ac)) findings.push("scenario criterion " + ac + " is not in the spec acceptance criteria");
      }
    }
  }

  return { findings: [...new Set(findings)], root: rootDir, scenarioCount };
}

function main(argv) {
  let file = null;
  let root = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--root") { root = argv[++i] ?? null; continue; }
    if (argv[i].startsWith("--")) { note("signoff-check: unknown option " + argv[i] + "\n"); process.exit(2); }
    if (!file) file = argv[i];
    else { note("signoff-check: usage: node signoff-check.mjs <signoff.md> [--root <product-root>]\n"); process.exit(2); }
  }
  if (!file) {
    note("signoff-check: usage: node signoff-check.mjs <signoff.md> [--root <product-root>]\n");
    process.exit(2);
  }
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    note("signoff-check: cannot read " + file + ": " + (error && error.message ? error.message : error) + "\n");
    process.exit(2);
  }
  const result = checkSignoff(text, { root, file });
  if (!result.findings.length) {
    out("signoff-check: " + file + " — clean (" + result.scenarioCount + " scenario(s))\n");
    process.exit(0);
  }
  out("signoff-check: " + file + " — " + result.findings.length + " finding(s)\n");
  for (const f of result.findings) out("  - " + f + "\n");
  process.exit(1);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("signoff-check.mjs");
if (isCli) main(process.argv.slice(2));
