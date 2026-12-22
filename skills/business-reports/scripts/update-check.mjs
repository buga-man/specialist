#!/usr/bin/env node
/**
 * update-check.mjs — mechanical check of a stakeholder status update.
 *
 *   - header fields Date, Period, Audience are present;
 *   - sections Summary, Done, Next, Blocked, Decisions needed, Sources exist
 *     and are not empty;
 *   - every Done and Next bullet carries a source path that exists under the
 *     product root (or a URL);
 *   - a percentage in Done, Next, or Blocked must be backed by a source;
 *   - every Decisions needed bullet names an owner;
 *   - every TBD carries "needs validation via";
 *   - relative links in Sources resolve under the product root.
 *
 * Usage: node update-check.mjs <update.md> [--root <product-root>]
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

const SECTION_RE = {
  summary: /^(?:summary|резюме)/i,
  done: /^(?:done|сделано)/i,
  next: /^(?:next|далее|следующее)/i,
  blocked: /^(?:blocked|блокеры|заблокировано)/i,
  decisions: /^(?:decisions?\s+needed|нужны\s+решения|требуются\s+решения)/i,
  sources: /^(?:sources|источники)/i,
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

function fieldValue(lines, labelRe) {
  for (const line of lines) {
    const s = line.trim().replace(/^[-*+]\s+/, "").replace(/\*\*/g, "");
    const m = /^([^:]+):\s*(.*)$/.exec(s);
    if (m && labelRe.test(m[1].trim())) return m[2].trim();
  }
  return "";
}

function bareTbd(cell) {
  return /\bTBD\b/i.test(cell) && !VALIDATION_RE.test(cell);
}

function extractSource(line) {
  const m = /(?:source|источник)\s*:\s*(.+)$/i.exec(line);
  if (!m) return null;
  const tail = m[1].trim();
  const md = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/.exec(tail);
  if (md) return md[1].split("#")[0].trim();
  const tick = /`([^`]+)`/.exec(tail);
  if (tick) return tick[1].trim();
  const token = tail.split(/\s+/)[0];
  return token ? token.replace(/[.,;)]+$/, "") : null;
}

function checkPath(target, root, label, findings) {
  if (!target) return;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(target)) return;
  const clean = target.replace(/^\.\//, "");
  const abs = join(root, clean);
  let ok = false;
  try {
    ok = existsSync(abs) && statSync(abs).isFile();
  } catch {
    ok = false;
  }
  if (!ok) findings.push(label + ': source "' + target + '" does not exist under the product root');
}

export function checkUpdate(text, { root, file = "" } = {}) {
  const lines = String(text ?? "").split(/\r?\n/);
  const findings = [];
  const rootDir = resolve(root ?? (file ? join(dirname(resolve(file)), "../../..") : "."));

  for (let i = 0; i < lines.length; i++) {
    if (bareTbd(lines[i])) findings.push("line " + (i + 1) + ": bare TBD — write TBD — needs validation via <how>");
  }

  const date = fieldValue(lines, /^(?:date|дата)$/i);
  if (!date || !DATE_RE.test(date)) findings.push("missing or invalid Date header (YYYY-MM-DD)");
  const period = fieldValue(lines, /^(?:period|период)$/i);
  if (!period || DASH_RE.test(period)) findings.push("missing Period header");
  const audience = fieldValue(lines, /^(?:audience|аудитория)$/i);
  if (!audience || DASH_RE.test(audience)) findings.push("missing Audience header");

  const secs = {};
  for (const [key, re] of Object.entries(SECTION_RE)) {
    const body = section(lines, re);
    secs[key] = body;
    if (body === null) findings.push("missing " + key + " section");
    else if (!hasContent(body)) findings.push(key + " section is empty");
  }

  for (const key of ["done", "next"]) {
    const body = secs[key];
    if (!body) continue;
    for (const line of body.filter((l) => BULLET_RE.test(l))) {
      const label = key + ' item "' + line.trim().slice(0, 60) + '"';
      const target = extractSource(line);
      if (!target) findings.push(label + ": missing source");
      else checkPath(target, rootDir, label, findings);
    }
  }

  for (const key of ["done", "next", "blocked"]) {
    const body = secs[key];
    if (!body) continue;
    for (const line of body.filter((l) => BULLET_RE.test(l))) {
      if (/\d+(?:[.,]\d+)?\s*%/.test(line) && !extractSource(line)) {
        findings.push(key + ' item "' + line.trim().slice(0, 60) + '": percentage without a source');
      }
    }
  }

  if (secs.decisions) {
    for (const line of secs.decisions.filter((l) => BULLET_RE.test(l))) {
      const m = /(?:owner|владелец)\s*:\s*(.*)$/i.exec(line);
      const value = m ? m[1].trim().replace(/[.;)]+$/, "") : "";
      if (!m || !value) findings.push('decision item "' + line.trim().slice(0, 60) + '": missing owner');
    }
  }

  if (secs.sources) {
    const textBlock = secs.sources.join("\n");
    for (const m of textBlock.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      checkPath(m[1].split("#")[0].trim(), rootDir, "Sources", findings);
    }
  }

  return { findings: [...new Set(findings)], root: rootDir };
}

function main(argv) {
  let file = null;
  let root = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--root") { root = argv[++i] ?? null; continue; }
    if (argv[i].startsWith("--")) { note("update-check: unknown option " + argv[i] + "\n"); process.exit(2); }
    if (!file) file = argv[i];
    else { note("update-check: usage: node update-check.mjs <update.md> [--root <product-root>]\n"); process.exit(2); }
  }
  if (!file) {
    note("update-check: usage: node update-check.mjs <update.md> [--root <product-root>]\n");
    process.exit(2);
  }
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    note("update-check: cannot read " + file + ": " + (error && error.message ? error.message : error) + "\n");
    process.exit(2);
  }
  const result = checkUpdate(text, { root, file });
  if (!result.findings.length) {
    out("update-check: " + file + " — clean\n");
    process.exit(0);
  }
  out("update-check: " + file + " — " + result.findings.length + " finding(s)\n");
  for (const f of result.findings) out("  - " + f + "\n");
  process.exit(1);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("update-check.mjs");
if (isCli) main(process.argv.slice(2));
