#!/usr/bin/env node
/**
 * research-check.mjs — mechanical check of a research synthesis or journey map.
 * Usage: node research-check.mjs <synthesis-or-journey.md>
 * Exit codes: 0 — clean, 1 — findings, 2 — usage/IO trouble.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));
const note = (text) => process.stderr.write(Buffer.from(text, "utf8"));

const VALIDATION_RE = /(?:needs validation via|нужн[ао]\s+проверк[аи]\s+через|требует\s+проверки\s+через)/i;
const DASH_RE = /^(?:—|-|_+|n\/a|none|нет)$/i;

const SUMMARY_RE = /^(?:summary|резюме|bluf)/i;
const EVIDENCE_RE = /^(?:evidence\s+table\b|таблица\s+доказательств|доказательства)/i;
const FINDINGS_RE = /^(?:findings|выводы)/i;
const OPPORTUNITIES_RE = /^(?:opportunities(?:\s+for\s+product-discovery)?|возможности)/i;
const STAGES_RE = /^(?:stages|этапы)/i;
const MOMENTS_RE = /^(?:moments\s+of\s+truth|ключевые\s+моменты)/i;
const NEXT_RE = /^(?:what\s+to\s+validate\s+next|что\s+проверить\s+дальше)/i;

const CONFIDENCE = new Map([
  ["high", "high"], ["medium", "medium"], ["low", "low"],
  ["высокая", "high"], ["высокий", "high"], ["средняя", "medium"], ["средний", "medium"], ["низкая", "low"], ["низкий", "low"],
]);

const EVIDENCE_COLS = {
  id: /^(?:id|ид)$/i,
  quote: /(?:quote|цитата)/i,
  source: /(?:source|источник)/i,
  date: /(?:date|дата)/i,
  observation: /(?:observation|наблюдение)/i,
  interpretation: /(?:interpretation|интерпретация|гипотеза)/i,
  confidence: /(?:confidence|уверенность)/i,
};
const JOURNEY_COLS = {
  stage: /^(?:stage|этап|стадия)$/i,
  touchpoint: /(?:touchpoint|точка\s+контакта|канал)/i,
  action: /(?:customer\s+action|action|действие|шаг)/i,
  pain: /(?:pain|боль)/i,
  evidence: /(?:evidence|доказательство)/i,
  opportunity: /(?:opportunity|возможность)/i,
};

function normCell(c) {
  return String(c ?? "").replace(/^\*+|\*+$/g, "").trim();
}

function bareTbd(cell) {
  return /\bTBD\b/i.test(cell) && !VALIDATION_RE.test(cell);
}

function scanTbd(lines, findings) {
  for (let i = 0; i < lines.length; i++) {
    if (bareTbd(lines[i])) findings.push("line " + (i + 1) + ": bare TBD — write TBD — needs validation via <how>");
  }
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

function fieldValue(lines, labelRe) {
  for (const line of lines) {
    const s = line.trim().replace(/^[-*+]\s+/, "").replace(/\*\*/g, "");
    const m = /^([^:]+):\s*(.*)$/.exec(s);
    if (m && labelRe.test(m[1].trim())) return m[2].trim();
  }
  return "";
}

function listEntries(lines) {
  return (lines ?? []).filter((l) => /^\s*(?:[-*+]|\d+[.)])\s+\S/.test(l));
}

function evidenceIds(text) {
  const ids = new Set();
  const sec = section(String(text ?? "").split(/\r?\n/), EVIDENCE_RE);
  if (!sec) return ids;
  for (const t of parseTables(sec)) {
    if (!t.rows.length) continue;
    const header = t.rows[0].map(normCell);
    const hId = header.findIndex((c) => EVIDENCE_COLS.id.test(c));
    if (hId === -1) continue;
    for (const row of t.rows.slice(1)) {
      const id = normCell(row[hId]).toUpperCase();
      if (/^E\d+$/.test(id)) ids.add(id);
    }
  }
  return ids;
}

function checkSynthesis(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  const findings = [];
  scanTbd(lines, findings);

  for (const [label, re] of [
    ["Method", /^(?:method|метод)$/i],
    ["Sample", /^(?:sample|выборка)$/i],
    ["Period", /^(?:period|период)$/i],
    ["Sources", /^(?:sources|источники)$/i],
  ]) {
    const v = fieldValue(lines, re);
    if (!v || DASH_RE.test(v)) findings.push("missing header field: " + label);
  }

  const summary = section(lines, SUMMARY_RE);
  if (summary === null) findings.push("missing Summary (BLUF) section");
  else if (!hasContent(summary)) findings.push("Summary (BLUF) section is empty");

  const evidence = section(lines, EVIDENCE_RE);
  const ids = new Set();
  if (evidence === null) {
    findings.push("missing Evidence table section");
  } else {
    const tables = parseTables(evidence);
    let table = null;
    for (const t of tables) {
      if (!t.rows.length) continue;
      const h = t.rows[0].map(normCell);
      if (h.some((c) => EVIDENCE_COLS.quote.test(c))) {
        table = t;
        break;
      }
    }
    if (!table) {
      findings.push("missing evidence table with a Quote column");
    } else {
      const header = table.rows[0].map(normCell);
      const col = (re) => header.findIndex((c) => re.test(c));
      const hId = col(EVIDENCE_COLS.id);
      const hQuote = col(EVIDENCE_COLS.quote);
      const hSource = col(EVIDENCE_COLS.source);
      const hDate = col(EVIDENCE_COLS.date);
      const hObs = col(EVIDENCE_COLS.observation);
      const hInterp = col(EVIDENCE_COLS.interpretation);
      const hConf = col(EVIDENCE_COLS.confidence);
      const required = [
        ["ID", hId], ["Quote", hQuote], ["Source", hSource], ["Date", hDate],
        ["Observation", hObs], ["Interpretation / hypothesis", hInterp], ["Confidence", hConf],
      ];
      for (const [name, idx] of required) {
        if (idx === -1) findings.push("evidence table has no " + name + " column");
      }
      for (const row of table.rows.slice(1)) {
        const id = hId !== -1 ? normCell(row[hId]).toUpperCase() : "";
        const label = id || "row";
        if (hId !== -1) {
          if (!/^E\d+$/.test(id)) findings.push('evidence row "' + label + '": ID must look like E1');
          else if (ids.has(id)) findings.push('evidence "' + id + '": duplicate ID');
          else ids.add(id);
        }
        if (hQuote !== -1) {
          const q = normCell(row[hQuote]);
          if (!q) findings.push('evidence "' + label + '": missing quote');
          else if (!/["“”«»]/.test(q)) findings.push('evidence "' + label + '": quote must be verbatim in quotation marks');
        }
        for (const [name, idx] of [["source", hSource], ["date", hDate], ["observation", hObs], ["interpretation", hInterp]]) {
          if (idx !== -1 && (!normCell(row[idx]) || DASH_RE.test(normCell(row[idx])))) {
            findings.push('evidence "' + label + '": missing ' + name);
          }
        }
        if (hConf !== -1) {
          const raw = normCell(row[hConf]);
          if (!raw) findings.push('evidence "' + label + '": missing confidence');
          else if (!CONFIDENCE.has(raw.toLowerCase())) findings.push('evidence "' + label + '": confidence "' + raw + '" is not high / medium / low');
        }
      }
    }
  }

  const findingsSec = section(lines, FINDINGS_RE);
  if (findingsSec === null) findings.push("missing Findings section");
  else {
    const entries = listEntries(findingsSec);
    if (!entries.length) findings.push("Findings section has no entries");
    for (const line of entries) {
      const refs = [...line.matchAll(/\bE\d+\b/gi)].map((m) => m[0].toUpperCase());
      if (!refs.length) findings.push('finding entry "' + line.trim().slice(0, 60) + '" does not reference an evidence ID');
      for (const ref of refs) if (!ids.has(ref)) findings.push('finding references missing evidence "' + ref + '"');
    }
  }

  const oppSec = section(lines, OPPORTUNITIES_RE);
  if (oppSec === null) findings.push("missing Opportunities for product-discovery section");
  else {
    const entries = listEntries(oppSec);
    if (!entries.length) {
      const plain = (oppSec ?? []).map((l) => l.trim()).filter(Boolean);
      if (!plain.length || !/^(?:none|нет)/i.test(plain[0])) findings.push("Opportunities section has no entries");
    }
    for (const line of entries) {
      const refs = [...line.matchAll(/\bE\d+\b/gi)].map((m) => m[0].toUpperCase());
      if (!refs.length && !/\[assumption:/i.test(line)) {
        findings.push('opportunity entry "' + line.trim().slice(0, 60) + '" needs an evidence ID or [assumption: why]');
      }
      for (const ref of refs) if (!ids.has(ref)) findings.push('opportunity references missing evidence "' + ref + '"');
    }
  }
  return findings;
}

function checkJourney(text, { file = "" } = {}) {
  const lines = String(text ?? "").split(/\r?\n/);
  const findings = [];
  scanTbd(lines, findings);

  for (const [name, re] of [
    ["Persona / actor", /^(?:persona(?:\s*\/\s*actor)?|персона|актор)$/i],
    ["Scenario / goal", /^(?:scenario(?:\s*\/\s*goal)?|сценарий|цель)$/i],
    ["Synthesis", /^(?:synthesis|синтез)$/i],
  ]) {
    const v = fieldValue(lines, re);
    if (!v || DASH_RE.test(v)) findings.push("missing header field: " + name);
  }

  let synthesisIds = null;
  const synthRaw = fieldValue(lines, /^(?:synthesis|синтез)$/i);
  if (synthRaw && !DASH_RE.test(synthRaw)) {
    let target = synthRaw;
    const link = /\[[^\]]*\]\(([^)\s]+)\)/.exec(synthRaw);
    if (link) target = link[1];
    target = target.replace(/`/g, "").trim();
    if (file) {
      const synthFile = resolve(dirname(resolve(file)), target);
      if (!existsSync(synthFile)) {
        findings.push('synthesis file "' + target + '" does not exist');
      } else {
        try {
          synthesisIds = evidenceIds(readFileSync(synthFile, "utf8"));
          if (!synthesisIds.size) findings.push('synthesis file "' + target + '" has no evidence table IDs');
        } catch (error) {
          findings.push('cannot read synthesis file "' + target + '": ' + (error && error.message ? error.message : error));
        }
      }
    }
  }

  const stages = section(lines, STAGES_RE);
  if (stages === null) {
    findings.push("missing Stages section");
  } else {
    const tables = parseTables(stages);
    let table = null;
    for (const t of tables) {
      if (!t.rows.length) continue;
      const h = t.rows[0].map(normCell);
      if (h.some((c) => JOURNEY_COLS.evidence.test(c))) {
        table = t;
        break;
      }
    }
    if (!table) {
      findings.push("missing stages table with an Evidence column");
    } else {
      const header = table.rows[0].map(normCell);
      const col = (re) => header.findIndex((c) => re.test(c));
      const hStage = col(JOURNEY_COLS.stage);
      const hTouch = col(JOURNEY_COLS.touchpoint);
      const hAction = col(JOURNEY_COLS.action);
      const hPain = col(JOURNEY_COLS.pain);
      const hEv = col(JOURNEY_COLS.evidence);
      const hOpp = col(JOURNEY_COLS.opportunity);
      for (const [name, idx] of [
        ["Stage", hStage], ["Touchpoint", hTouch], ["Customer action", hAction],
        ["Pain", hPain], ["Evidence", hEv], ["Opportunity", hOpp],
      ]) {
        if (idx === -1) findings.push("stages table has no " + name + " column");
      }
      const rows = table.rows.slice(1);
      if (!rows.length) findings.push("stages table has no rows");
      for (const row of rows) {
        const stage = hStage !== -1 ? normCell(row[hStage]) : "";
        const label = stage || "row";
        if (hStage !== -1 && (!stage || !/^J\d+(?:\s|$)/.test(stage.toUpperCase()))) findings.push('stage "' + label + '": ID must look like J1');
        for (const [name, idx] of [
          ["touchpoint", hTouch], ["customer action", hAction], ["pain", hPain], ["opportunity", hOpp],
        ]) {
          if (idx !== -1 && (!normCell(row[idx]) || DASH_RE.test(normCell(row[idx])))) findings.push('stage "' + label + '": missing ' + name);
        }
        if (hEv !== -1) {
          const ev = normCell(row[hEv]);
          const refs = [...ev.matchAll(/\bE\d+\b/gi)].map((m) => m[0].toUpperCase());
          if (!ev || DASH_RE.test(ev)) findings.push('stage "' + label + '": missing evidence');
          else if (!refs.length) findings.push('stage "' + label + '": evidence must cite evidence IDs (E1, ...)');
          else if (synthesisIds) for (const ref of refs) {
            if (!synthesisIds.has(ref)) findings.push('stage "' + label + '": evidence "' + ref + '" is not in the synthesis');
          }
        }
      }
    }
  }

  for (const [name, re] of [["Moments of truth", MOMENTS_RE], ["What to validate next", NEXT_RE]]) {
    const sec = section(lines, re);
    if (sec === null) findings.push("missing " + name + " section");
    else if (!hasContent(sec)) findings.push(name + " section is empty");
  }

  return findings;
}

export function checkResearch(text, { file = "" } = {}) {
  const base = String(file).replace(/\\/g, "/").toLowerCase();
  const isJourney = base.endsWith("-journey.md") || section(String(text ?? "").split(/\r?\n/), STAGES_RE) !== null;
  const findings = isJourney ? checkJourney(text, { file }) : checkSynthesis(text);
  return { kind: isJourney ? "journey" : "synthesis", findings: [...new Set(findings)] };
}

function main(argv) {
  const file = argv[0];
  if (!file || argv.length > 1) {
    note("research-check: usage: node research-check.mjs <synthesis-or-journey.md>\n");
    process.exit(2);
  }
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    note("research-check: cannot read " + file + ": " + (error && error.message ? error.message : error) + "\n");
    process.exit(2);
  }
  const result = checkResearch(text, { file });
  if (!result.findings.length) {
    out("research-check: " + file + " (" + result.kind + ") — clean\n");
    process.exit(0);
  }
  out("research-check: " + file + " (" + result.kind + ") — " + result.findings.length + " finding(s)\n");
  for (const f of result.findings) out("  - " + f + "\n");
  process.exit(1);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("research-check.mjs");
if (isCli) main(process.argv.slice(2));
