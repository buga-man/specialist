#!/usr/bin/env node
/**
 * readiness-check.mjs — readiness gate for a product brief, an initiative, or
 * a business spec. Read-only: it reports findings and changes nothing.
 *
 * Usage: node readiness-check.mjs <artifact.md> [--kind brief|initiative|spec]
 * Exit codes: 0 — ready, 1 — findings, 2 — usage/IO trouble.
 */
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));
const note = (text) => process.stderr.write(Buffer.from(text, "utf8"));

const VALIDATION_RE = /(?:needs validation via|нужн[ао]\s+проверк[аи]\s+через|требует\s+проверки\s+через)/i;
const DO_NOTHING_RE = /(?:do\s+nothing|do\s+not\s+do|not\s+doing|no[- ]action|status\s+quo|не\s+делать|ничего\s+не\s+делать|бездейств[а-яё]*)/i;

const SUMMARY_RE = /^(?:business\s+summary\b|бизнес[а-яё-]*|резюме)/i;
const METRICS_RE = /^(?:success\s+metrics\b|метрик[а-яё]*)/i;
const ACCEPTANCE_RE = /^(?:acceptance\s+criteria\b|критерии\s+при[её]мки)/i;
const OPEN_RE = /^(?:open\s+questions\b|открытые\s+вопросы)/i;
const SCOPE_RE = /^(?:scope\b|область|рамки|границы)/i;

const LABELS = {
  problem: /(?:problem(?:\s+and\s+whose\s+it\s+is)?|проблем[а-яё]*)/i,
  value: /(?:value\s+hypothesis|гипотез[а-яё]*\s+ценност[а-яё]*)/i,
  cost: /(?:cost\s+of\s+inaction|стоимость\s+бездействия|цена\s+бездействия)/i,
  alternatives: /(?:alternatives?|альтернатив[а-яё]*)/i,
  estimate: /(?:estimate|оценк[а-яё]*)/i,
  ask: /(?:what\s+we\s+ask\s+from\s+the\s+business|что\s+(?:мы\s+)?просим\s+у\s+бизнеса|что\s+нужно\s+от\s+бизнеса)/i,
};

const METRIC_COL = {
  metric: /^(?:metric|метрика)$/i,
  owner: /(?:owner|владел[а-яё]*)/i,
  source: /(?:data\s+source|source|источник)/i,
};

function isBlankContent(text) {
  return !text || /^(?:tbd|n\/a|—|-|_+)$/i.test(String(text).trim());
}

function bareTbd(cell) {
  return /\bTBD\b/i.test(cell) && !VALIDATION_RE.test(cell);
}

function section(lines, headingRe) {
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = /^(#{1,6})\s+(.*)$/.exec(lines[i]);
    if (!m) continue;
    const text = m[2].replace(/^\d+[.)]?\s+/, "");
    if (headingRe.test(text)) {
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

function matchLabel(line, labelRe) {
  let rest = line.trim();
  if (!rest || rest.startsWith("|")) return null;
  rest = rest.replace(/^#{1,6}\s+/, "").replace(/^[-*+]\s+/, "").replace(/^\d+[.)]\s+/, "").replace(/^[*_]+/, "");
  const m = labelRe.exec(rest);
  if (!m || m.index !== 0) return null;
  let after = rest.slice(m[0].length).trim();
  after = after.replace(/^[*_]+/, "").trim();
  if (!after) return { matched: true, content: "" };
  if (!/^[:|—–-]/.test(after)) return null;
  after = after.replace(/^[:|—–-]\s*/, "").replace(/^[*_]+/, "").trim();
  return { matched: true, content: after };
}

function blockContent(lines, labelRe) {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith("|")) {
      const cells = line.split("|").slice(1, -1).map((c) => c.trim());
      if (cells.length >= 2) {
        const first = cells[0].replace(/^[*_]+|[*_]+$/g, "").trim();
        if (!/^:?-{2,}:?$/.test(first) && labelRe.test(first)) {
          return { found: true, content: cells.slice(1).filter((c) => !/^:?-{2,}:?$/.test(c)).join(" | ").trim() };
        }
      }
      continue;
    }
    const m = matchLabel(line, labelRe);
    if (!m) continue;
    const parts = [];
    if (m.content) parts.push(m.content);
    for (let j = i + 1; j < lines.length; j++) {
      const next = lines[j];
      if (/^#{1,6}\s+/.test(next)) break;
      if (Object.values(LABELS).some((re) => matchLabel(next, re))) break;
      if (!next.trim()) {
        if (parts.length) break;
        continue;
      }
      parts.push(next.trim());
    }
    return { found: true, content: parts.join("\n").trim() };
  }
  return { found: false, content: "" };
}

function alternativesList(content) {
  const marked = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^(?:[-*+]|\d+[.)]|\|)\s*/.test(l) && !/^\|?\s*:?-{2,}:?/.test(l));
  if (marked.length) return marked;
  return content.split(/\s*;\s*/).map((l) => l.trim()).filter(Boolean);
}

function splitTableRows(lines) {
  const rows = [];
  for (const line of lines) {
    if (!line.trim().startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    if (!cells.length) continue;
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
    rows.push(cells);
  }
  return rows;
}

function checkTbd(lines, findings) {
  for (let i = 0; i < lines.length; i++) {
    if (bareTbd(lines[i])) findings.push(`line ${i + 1}: bare TBD — write TBD — needs validation via <how>`);
  }
}

function checkOpenQuestions(lines, findings) {
  const sec = section(lines, OPEN_RE);
  if (sec === null) {
    findings.push("missing Open questions section");
    return;
  }
  const rows = splitTableRows(sec);
  if (rows.length >= 2) {
    const header = rows[0].map((c) => c.replace(/^[*_]+|[*_]+$/g, "").trim());
    const qCol = header.findIndex((c) => /^(?:#|№|question|вопрос)$/i.test(c));
    const aCol = header.findIndex((c) => /(?:working\s+assumption|assumption|допущение|предположение)/i.test(c));
    if (aCol === -1) findings.push("Open questions table has no Working assumption column");
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      const label = (qCol !== -1 && row[qCol]) || `row ${r}`;
      if (qCol !== -1 && (!row[qCol] || isBlankContent(row[qCol]))) findings.push(`open question "${label}": missing question`);
      if (aCol !== -1 && isBlankContent(row[aCol] ?? "")) findings.push(`open question "${label}": missing working assumption`);
    }
  }
}

function checkMetricsTable(lines, headingRe, findings, label) {
  const sec = section(lines, headingRe);
  if (sec === null) {
    findings.push(`missing ${label} section`);
    return;
  }
  const rows = splitTableRows(sec);
  if (!rows.length) {
    findings.push(`${label} section has no metric table`);
    return;
  }
  const header = rows[0].map((c) => c.replace(/^[*_]+|[*_]+$/g, "").trim());
  const hMetric = header.findIndex((c) => METRIC_COL.metric.test(c));
  const hOwner = header.findIndex((c) => METRIC_COL.owner.test(c));
  const hSource = header.findIndex((c) => METRIC_COL.source.test(c));
  if (hOwner === -1) findings.push(`${label}: missing metric owner column`);
  if (hSource === -1) findings.push(`${label}: missing data source column`);
  if (rows.length < 2) {
    findings.push(`${label}: no metric rows — name at least one metric`);
    return;
  }
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const name = (hMetric !== -1 && row[hMetric]) || `row ${r}`;
    if (hMetric !== -1 && isBlankContent(row[hMetric] ?? "")) findings.push(`${label} "${name}": missing metric name`);
    if (hOwner !== -1 && isBlankContent(row[hOwner] ?? "")) findings.push(`${label} metric "${name}": missing metric owner`);
    if (hSource !== -1 && isBlankContent(row[hSource] ?? "")) findings.push(`${label} metric "${name}": missing data source`);
  }
}

function checkSummaryBlocks(lines, findings) {
  const summary = section(lines, SUMMARY_RE);
  if (!summary) {
    findings.push("missing Business summary section");
    return;
  }
  for (const [key, name] of [
    ["value", "Value hypothesis"],
    ["cost", "Cost of inaction"],
    ["alternatives", "Alternatives"],
  ]) {
    const block = blockContent(summary, LABELS[key]);
    if (!block.found) findings.push(`missing Business summary block: ${name}`);
    else if (isBlankContent(block.content)) findings.push(`Business summary block "${name}" is empty`);
    else if (key === "alternatives") {
      const items = alternativesList(block.content);
      if (items.length < 2) findings.push("Business summary alternatives list fewer than two options — include at least two, including do nothing");
      if (!DO_NOTHING_RE.test(block.content)) findings.push("Business summary alternatives have no do-nothing option");
    }
  }
}

function requireHeading(lines, re, name, findings) {
  const sec = section(lines, re);
  if (sec === null) {
    findings.push(`missing ${name} section`);
    return null;
  }
  if (!hasContent(sec)) findings.push(`${name} section is empty`);
  return sec;
}

function checkInitiative(lines, findings) {
  for (const [key, name] of [
    ["problem", "Problem"],
    ["value", "Value hypothesis"],
    ["cost", "Cost of inaction"],
    ["alternatives", "Alternatives"],
    ["estimate", "Estimate"],
    ["ask", "What we ask from the business"],
  ]) {
    const block = blockContent(lines, LABELS[key]);
    if (!block.found) findings.push(`one-pager is missing block: ${name}`);
    else if (isBlankContent(block.content)) findings.push(`one-pager block "${name}" is empty`);
    else if (key === "alternatives") {
      const items = alternativesList(block.content);
      if (items.length < 2) findings.push("one-pager alternatives list fewer than two options — include at least two, including do nothing");
      if (!DO_NOTHING_RE.test(block.content)) findings.push("one-pager alternatives have no do-nothing option");
    } else if (key === "estimate") {
      if (!/(?:estimate|оценк[а-яё]*)/i.test(block.content)) findings.push("one-pager Estimate is not marked as an estimate");
      if (!/(?:source|источник|\[answer|\[assumption|\[ответ)/i.test(block.content)) findings.push("one-pager Estimate has no source marker");
    }
  }
  const sections = [
    ["Problem", /^(?:problem|проблема)$/i],
    ["Value hypothesis", /^(?:value\s+hypothesis|гипотеза\s+ценности)$/i],
    ["Affected actors", /^(?:affected\s+actors|затронутые\s+акторы|акторы)$/i],
    ["Estimate", /^(?:estimate|оценка)$/i],
    ["Alternatives", /^(?:alternatives|альтернативы)$/i],
    ["Risk that the value does not materialize", /^(?:risk|риск)(?:\s|$)/i],
    ["Why now", /^(?:why\s+now|почему\s+сейчас)$/i],
    ["Consciously not doing", /^(?:consciously\s+not\s+doing|сознательно\s+не\s+делаем)$/i],
  ];
  for (const [name, re] of sections) requireHeading(lines, re, name, findings);
  checkOpenQuestions(lines, findings);
  const text = lines.join("\n");
  if (/\((?:must|обязательно)\)/i.test(text) || /\bVerify:/i.test(text) || /Проверка:/i.test(text)) {
    findings.push("initiative contains acceptance criteria or a Verify marker — an initiative is not a spec; move them to brainstorm");
  }
}

function checkBrief(lines, findings) {
  const sections = [
    ["Problem or opportunity", /^(?:problem(?:\s+or\s+opportunity)?|проблема(?:\s+или\s+возможность)?)$/i],
    ["For whom", /^(?:for\s+whom|для\s+кого|аудитория)$/i],
    ["Goals and metrics", /^(?:goals\s+and\s+metrics|цели\s+и\s+метрики)$/i],
    ["Stakeholders", /^(?:stakeholders|стейкхолдеры|заинтересованные\s+стороны)$/i],
    ["Constraints", /^(?:constraints|ограничения)$/i],
    ["Sources", /^(?:sources|источники)$/i],
    [
      "Handoff to the initiatives mode",
      /^(?:handoff(?:\s+to\s+(?:the\s+initiatives\s+mode|product-discovery))?|передача.*(?:initiatives\s+mode|product-discovery).*)$/i,
    ],
  ];
  for (const [name, re] of sections) requireHeading(lines, re, name, findings);
  checkMetricsTable(lines, /^(?:goals\s+and\s+metrics|цели\s+и\s+метрики)$/i, findings, "Goals and metrics");
  checkOpenQuestions(lines, findings);
}

function checkSpec(lines, findings) {
  checkSummaryBlocks(lines, findings);
  const scope = requireHeading(lines, SCOPE_RE, "Scope", findings);
  if (scope) {
    const scopeText = scope.join("\n");
    if (!/(?:in\s+scope|в\s+объ[её]м[ее]|входит)/i.test(scopeText)) findings.push("Scope does not name what is in scope");
    if (!/(?:out\s+of\s+scope|вне\s+объ[её]ма|не\s+входит)/i.test(scopeText)) findings.push("Scope does not name what is out of scope");
  }
  const criteria = requireHeading(lines, ACCEPTANCE_RE, "Acceptance criteria", findings);
  if (criteria) {
    const numbered = criteria.filter((l) => /^\s*\d+[.)]\s+\S/.test(l));
    if (!numbered.length) findings.push("Acceptance criteria section has no numbered criteria");
  }
  checkMetricsTable(lines, METRICS_RE, findings, "Success metrics");
  checkOpenQuestions(lines, findings);
}

export function detectKind(text, file = "") {
  const base = basename(String(file || "")).toLowerCase();
  if (base === "brief.md") return "brief";
  const hasAcceptance = /^#{1,6}\s*(?:\d+[.\s]*)?\s*(?:acceptance\s+criteria|критерии\s+при[её]мки)/im.test(text);
  const hasSuccessMetrics = /^#{1,6}\s*(?:\d+[.\s]*)?\s*(?:success\s+metrics|метрик[а-яё]*)/im.test(text);
  if (hasAcceptance || hasSuccessMetrics) return "spec";
  if (/one-pager|одностраничник/i.test(text) || /^#{1,6}\s*(?:value\s+hypothesis|гипотеза\s+ценности)\b/im.test(text)) return "initiative";
  if (
    /handoff\s+to\s+(?:the\s+initiatives\s+mode|product-discovery)|передача.*(?:initiatives\s+mode|product-discovery)/i.test(text) ||
    (/stakeholders|стейкхолдеры/i.test(text) && /constraints|ограничения/i.test(text))
  ) {
    return "brief";
  }
  return null;
}

export function checkReadiness(text, { file = "", kind = "auto" } = {}) {
  const lines = String(text ?? "").split(/\r?\n/);
  const detected = kind && kind !== "auto" ? kind : detectKind(text, file);
  const findings = [];
  if (!["brief", "initiative", "spec"].includes(detected)) {
    return { kind: detected, findings: ["cannot determine the artifact kind — pass --kind brief|initiative|spec"] };
  }
  checkTbd(lines, findings);
  if (detected === "brief") checkBrief(lines, findings);
  else if (detected === "initiative") checkInitiative(lines, findings);
  else checkSpec(lines, findings);
  return { kind: detected, findings: [...new Set(findings)] };
}

function main(argv) {
  let file = null;
  let kind = "auto";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--kind") {
      kind = argv[++i] ?? "";
      if (!["auto", "brief", "initiative", "spec"].includes(kind)) {
        note(`readiness-check: unknown --kind "${kind}" (brief|initiative|spec)\n`);
        process.exit(2);
      }
      continue;
    }
    if (argv[i].startsWith("--")) {
      note(`readiness-check: unknown option ${argv[i]}\n`);
      process.exit(2);
    }
    if (!file) file = argv[i];
    else {
      note("readiness-check: usage: node readiness-check.mjs <artifact.md> [--kind brief|initiative|spec]\n");
      process.exit(2);
    }
  }
  if (!file) {
    note("readiness-check: usage: node readiness-check.mjs <artifact.md> [--kind brief|initiative|spec]\n");
    process.exit(2);
  }
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    note(`readiness-check: cannot read ${file}: ${error && error.message ? error.message : error}\n`);
    process.exit(2);
  }
  const result = checkReadiness(text, { file, kind });
  if (!result.findings.length) {
    out(`readiness-check: ${file} (${result.kind}) — ready\n`);
    process.exit(0);
  }
  out(`readiness-check: ${file} (${result.kind}) — ${result.findings.length} finding(s)\n`);
  for (const f of result.findings) out(`  - ${f}\n`);
  process.exit(1);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("readiness-check.mjs");
if (isCli) main(process.argv.slice(2));
