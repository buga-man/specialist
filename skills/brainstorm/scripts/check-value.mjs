#!/usr/bin/env node
/**
 * check-value.mjs — the mechanical part of the business-value bar (E0): a spec
 * states why the work is worth doing and how it will be measured. Run it beside
 * check-criteria.mjs before saving a business spec. The script catches what
 * never needs judgment:
 *
 *   - error: section 1 lacks the Value hypothesis block (if X, then Y, because Z);
 *   - error: section 1 lacks the Cost of inaction block;
 *   - error: section 1 lacks Alternatives, fewer than two, or none is "do nothing";
 *   - error: section 6 lacks the metric owner field or the data source field;
 *   - error: a metric row in section 6 leaves owner or data source empty.
 *
 * Labels are bilingual (English and Russian) because the spec is written in the
 * team's working language. A TBD value is allowed in the owner/source cells —
 * the field is present, the honest placeholder names what validates it. This is
 * a separate script on purpose: existing specs are not retrofitted and
 * check-criteria.mjs keeps its behavior.
 *
 * Usage: node check-value.mjs <spec.md>
 * Exit codes: 0 — clean, 1 — errors found, 2 — usage/IO trouble.
 */
import { readFileSync } from "node:fs";

const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));
const note = (text) => process.stderr.write(Buffer.from(text, "utf8"));

const SUMMARY_HEADING_RE =
  /^#{1,6}\s*(?:\d+[.\s]*)?\s*(?:business summary\b|бизнес[а-яё-]*|резюме\b)/i;
const METRICS_HEADING_RE =
  /^#{1,6}\s*(?:\d+[.\s]*)?\s*(?:success metrics\b|метрик[а-яё]*)/i;

const LABELS = {
  value: /(?:value hypothesis|гипотез[а-яё]*\s+ценност[а-яё]*)/i,
  cost: /(?:cost of inaction|стоимость\s+бездействия|цена\s+бездействия)/i,
  alternatives: /(?:alternatives\b|альтернатив[а-яё]*)/i,
};
const OWNER_LABEL_RE = /(?:owner|владел[а-яё]*)/i;
const SOURCE_LABEL_RE = /(?:data\s+source|source\s+of\s+data|источник[а-яё]*\s+данных|источник\b)/i;
const DO_NOTHING_RE =
  /(?:do\s+nothing|do\s+not\s+do|not\s+doing|no[- ]action|status\s+quo|не\s+делать|ничего\s+не\s+делать|бездейств[а-яё]*)/i;

/** The lines of a numbered section: from its heading up to the next heading of
 *  the same or higher level. Null when the heading is absent. */
function section(lines, headingRe) {
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = /^(#{1,6})\s/.exec(lines[i]);
    if (m && headingRe.test(lines[i])) {
      start = i + 1;
      level = m[1].length;
      break;
    }
  }
  if (start === -1) return null;
  let end = lines.length;
  for (let i = start; i < lines.length; i++) {
    const m = /^(#{1,6})\s/.exec(lines[i]);
    if (m && m[1].length <= level) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end);
}

/** Strips the markdown decoration around a block label ("- **Label:** ..."):
 *  returns { labelMatch, content } when the line opens the label, else null. */
function matchLabel(line, labelRe) {
  let rest = line.trim();
  if (!rest || rest.startsWith("|")) return null; // table rows handled elsewhere
  rest = rest.replace(/^#{1,6}\s+/, "");
  rest = rest.replace(/^[-*+]\s+/, "");
  rest = rest.replace(/^\d+[.)]\s+/, "");
  rest = rest.replace(/^[*_]+/, "");
  const m = labelRe.exec(rest);
  if (!m || m.index !== 0) return null;
  let after = rest.slice(m[0].length).trim();
  after = after.replace(/^[*_]+/, "").trim(); // the closing bold marker
  if (!after) return { matched: true, content: "" };
  if (!/^[:|—–-]/.test(after)) {
    // "Alternatives considered" still opens the block only with a separator or as
    // a whole heading; otherwise it is ordinary prose mentioning the word.
    return null;
  }
  after = after.replace(/^[:|—–-]\s*/, "").trim();
  after = after.replace(/^[*_]+/, "").trim();
  return { matched: true, content: after };
}

/** The content of one labeled block: the rest of its line plus the following
 *  lines up to another known label, heading, or blank-then-new-paragraph. */
function blockContent(lines, labelRe) {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const table = tableLabelCell(line, labelRe);
    if (table) return { found: true, content: table };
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

/** A two-cell table row whose first cell is a label: "| Label | content |". */
function tableLabelCell(line, labelRe) {
  if (!line.trim().startsWith("|")) return null;
  const cells = line.split("|").slice(1, -1).map((c) => c.trim());
  if (cells.length < 2) return null;
  const first = cells[0].replace(/^[*_]+|[*_]+$/g, "").trim();
  if (/^:?-{2,}:?$/.test(first)) return null;
  if (!labelRe.test(first)) return null;
  return cells.slice(1).filter((c) => !/^:?-{2,}:?$/.test(c)).join(" | ").trim();
}

function isBlankContent(text) {
  return !text || /^(?:tbd|n\/a|—|-|_+)$/i.test(text.trim());
}

/** Counts the alternatives listed in a block: list items, table rows, or
 *  semicolon/comma separated items when written as one line. */
function alternativesList(content) {
  const marked = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^(?:[-*+]|\d+[.)]|\|)\s*/.test(l) && !/^\|?\s*:?-{2,}:?/.test(l));
  if (marked.length) return marked;
  return content
    .split(/\s*;\s*/)
    .map((l) => l.trim())
    .filter(Boolean);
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

export function checkValue(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  const errors = [];
  const summary = section(lines, SUMMARY_HEADING_RE);
  const metrics = section(lines, METRICS_HEADING_RE);

  // --- section 1: the three business-value blocks ---
  if (!summary) {
    errors.push("missing §1 Business summary section");
  } else {
    const value = blockContent(summary, LABELS.value);
    if (!value.found) errors.push("missing §1 block: Value hypothesis");
    else if (isBlankContent(value.content)) errors.push("§1 Value hypothesis is empty — state if X, then Y, because Z");

    const cost = blockContent(summary, LABELS.cost);
    if (!cost.found) errors.push("missing §1 block: Cost of inaction");
    else if (isBlankContent(cost.content)) errors.push("§1 Cost of inaction is empty — state what is lost if the work is not done");

    const alternatives = blockContent(summary, LABELS.alternatives);
    if (!alternatives.found) {
      errors.push("missing §1 block: Alternatives");
    } else {
      const items = alternativesList(alternatives.content);
      if (items.length < 2) {
        errors.push("§1 Alternatives lists fewer than two options — name at least two, including do nothing");
      }
      if (!DO_NOTHING_RE.test(alternatives.content)) {
        errors.push("§1 Alternatives has no do-nothing option — include it explicitly");
      }
    }
  }

  // --- section 6: every metric names an owner and a data source ---
  if (!metrics) {
    errors.push("missing §6 Success metrics section");
    errors.push("missing §6 metric owner field");
    errors.push("missing §6 data source field");
  } else {
    const rows = splitTableRows(metrics);
    let metricCount = 0;
    if (rows.length >= 1) {
      const header = rows[0];
      const ownerCol = header.findIndex((c) => OWNER_LABEL_RE.test(c));
      const sourceCol = header.findIndex((c) => SOURCE_LABEL_RE.test(c));
      if (ownerCol === -1) errors.push("missing §6 metric owner field");
      if (sourceCol === -1) errors.push("missing §6 data source field");
      for (let r = 1; r < rows.length; r++) {
        metricCount++;
        const row = rows[r];
        if (ownerCol !== -1 && isBlankContent(row[ownerCol] ?? "")) {
          errors.push(`§6 metric "${row[0] || r}" has no metric owner — write the owner or TBD — needs validation via <how>`);
        }
        if (sourceCol !== -1 && isBlankContent(row[sourceCol] ?? "")) {
          errors.push(`§6 metric "${row[0] || r}" has no data source — write the source or TBD — needs validation via <how>`);
        }
      }
      // A table header without metric data rows is still a metric section with
      // no fields if neither column exists; the two errors above already tell.
    } else {
      // Bullet/field form: one metric per numbered/bullet block, each carrying
      // owner and source labels. A section with no labels lacks both fields.
      const blocks = [];
      for (const line of metrics) {
        if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(line)) blocks.push(line.trim());
        else if (blocks.length && line.trim()) blocks[blocks.length - 1] += " " + line.trim();
      }
      const units = blocks.length ? blocks : metrics.join("\n").split(/\r?\n/).filter((l) => l.trim());
      metricCount = blocks.length;
      let hasOwner = false;
      let hasSource = false;
      for (const unit of units) {
        const owner = OWNER_LABEL_RE.exec(unit);
        const source = SOURCE_LABEL_RE.exec(unit);
        if (owner) hasOwner = true;
        if (source) hasSource = true;
        if (blocks.length) {
          const ownerVal = owner ? unit.slice(owner.index + owner[0].length).replace(/^[*_\s:—-]+/, "").split(/[;,|]/)[0] : "";
          const sourceVal = source ? unit.slice(source.index + source[0].length).replace(/^[*_\s:—-]+/, "").split(/[;,|]/)[0] : "";
          if (!owner || isBlankContent(ownerVal)) {
            errors.push(`${unit.slice(0, 60)}… has no metric owner — write the owner or TBD — needs validation via <how>`);
          }
          if (!source || isBlankContent(sourceVal)) {
            errors.push(`${unit.slice(0, 60)}… has no data source — write the source or TBD — needs validation via <how>`);
          }
        }
      }
      if (!hasOwner) errors.push("missing §6 metric owner field");
      if (!hasSource) errors.push("missing §6 data source field");
    }
    return { errors: dedupe(errors), metricCount };
  }
  return { errors: dedupe(errors), metricCount: 0 };
}

function dedupe(list) {
  return [...new Set(list)];
}

function main(argv) {
  const file = argv[0];
  if (!file) {
    note("check-value: usage: node check-value.mjs <spec.md>\n");
    process.exit(2);
  }
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    note(`check-value: cannot read ${file}: ${error && error.message ? error.message : error}\n`);
    process.exit(2);
  }
  const report = checkValue(text);
  out(`check-value: ${file} — ${report.errors.length} error(s)\n`);
  for (const line of report.errors) out(`  error: ${line}\n`);
  out(`Done: ${report.errors.length} error(s)\n`);
  process.exit(report.errors.length ? 1 : 0);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("check-value.mjs");
if (isCli) main(process.argv.slice(2));
