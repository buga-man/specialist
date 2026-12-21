#!/usr/bin/env node
/**
 * measurement-calendar.mjs — generated measurement calendar from spec success
 * metrics and value reviews. Never invents values.
 *
 * Usage:
 *   node measurement-calendar.mjs <product-root> [--today YYYY-MM-DD]
 *        [--specs <dir>]... [--write] [--json]
 * Exit codes: 0 — built, 2 — usage/IO trouble.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));
const note = (text) => process.stderr.write(Buffer.from(text, "utf8"));

const METRICS_HEADING_RE = /^(?:success\s+metrics\b|метрики\s+успеха|метрик[а-яё]*)/i;

const COL = {
  metric: /^(?:metric|метрика)$/i,
  target: /^(?:target|цель)$/i,
  when: /^(?:when\s+measured|когда\s+мерим|когда\s+измеряем)$/i,
  owner: /(?:owner|владел[а-яё]*)/i,
  source: /(?:data\s+source|source|источник)/i,
};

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

export function parseSpecMetrics(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  const sec = section(lines, METRICS_HEADING_RE);
  if (!sec) return { metrics: [], hasTable: false };
  const tables = parseTables(sec);
  for (const t of tables) {
    if (!t.rows.length) continue;
    const header = t.rows[0].map(normCell);
    const hMetric = header.findIndex((c) => COL.metric.test(c));
    const hWhen = header.findIndex((c) => COL.when.test(c));
    if (hMetric === -1 || hWhen === -1) continue;
    const hTarget = header.findIndex((c) => COL.target.test(c));
    const hOwner = header.findIndex((c) => COL.owner.test(c));
    const hSource = header.findIndex((c) => COL.source.test(c));
    const metrics = [];
    for (const row of t.rows.slice(1)) {
      const metric = normCell(row[hMetric]);
      if (!metric) continue;
      metrics.push({
        metric,
        target: hTarget !== -1 ? normCell(row[hTarget]) : "",
        when: normCell(row[hWhen]),
        owner: hOwner !== -1 ? normCell(row[hOwner]) : "",
        source: hSource !== -1 ? normCell(row[hSource]) : "",
      });
    }
    return { metrics, hasTable: true };
  }
  return { metrics: [], hasTable: false };
}

function parseDateArg(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ""))) return null;
  const d = new Date(value + "T00:00:00Z");
  return Number.isNaN(d.getTime()) ? null : value;
}

function relPosix(root, file) {
  return relative(root, file).replace(/\\/g, "/");
}

export function buildCalendar(rootDir, { today, specsDirs = [] } = {}) {
  const root = resolve(rootDir);
  const day = parseDateArg(today ?? new Date().toISOString().slice(0, 10));
  if (!day) throw new Error("invalid --today date, expected YYYY-MM-DD");
  const rows = [];
  const skipped = [];
  const readSpecFile = (file, specName) => {
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch (error) {
      skipped.push({ spec: relPosix(root, file), reason: "cannot read: " + (error && error.message ? error.message : error) });
      return;
    }
    const parsed = parseSpecMetrics(text);
    if (!parsed.hasTable) {
      skipped.push({ spec: relPosix(root, file), reason: "no success-metrics table" });
      return;
    }
    if (!parsed.metrics.length) {
      skipped.push({ spec: relPosix(root, file), reason: "no metrics in the success-metrics table" });
      return;
    }
    for (const m of parsed.metrics) {
      rows.push({ spec: relPosix(root, file), specName, ...m });
    }
  };
  const isDir = (p) => {
    try {
      return existsSync(p) && statSync(p).isDirectory();
    } catch {
      return false;
    }
  };
  const listMd = (dir) => readdirSync(dir).filter((f) => f.endsWith(".md") && f.toLowerCase() !== "readme.md").sort();
  if (specsDirs.length) {
    for (const dir of specsDirs.map((d) => resolve(d))) {
      if (!isDir(dir)) {
        skipped.push({ spec: dir, reason: "specs directory not found" });
        continue;
      }
      for (const name of listMd(dir)) {
        const file = join(dir, name);
        if (statSync(file).isFile()) readSpecFile(file, name);
      }
      // An explicit directory may also be a chains root: <dir>/<slug>/spec.md.
      const subdirs = readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort();
      for (const folder of subdirs) {
        const file = join(dir, folder, "spec.md");
        let fileOk = false;
        try {
          fileOk = existsSync(file) && statSync(file).isFile();
        } catch {
          fileOk = false;
        }
        if (fileOk) readSpecFile(file, folder + ".md");
      }
    }
  } else {
    // The chain-folder layout keeps the business spec at docs/chains/<slug>/spec.md;
    // the legacy flat docs/specs/ directory stays readable so repositories migrate
    // chain by chain. Both sources feed the same calendar.
    const legacyDir = join(root, "docs", "specs");
    const chainsDir = join(root, "docs", "chains");
    const hasLegacy = isDir(legacyDir);
    const hasChains = isDir(chainsDir);
    if (!hasLegacy && !hasChains) {
      skipped.push({ spec: legacyDir, reason: "specs directory not found" });
    } else {
      if (hasLegacy) {
        for (const name of listMd(legacyDir)) {
          const file = join(legacyDir, name);
          if (statSync(file).isFile()) readSpecFile(file, name);
        }
      }
      if (hasChains) {
        const folders = readdirSync(chainsDir, { withFileTypes: true })
          .filter((e) => e.isDirectory())
          .map((e) => e.name)
          .sort();
        for (const folder of folders) {
          const file = join(chainsDir, folder, "spec.md");
          let fileOk = false;
          try {
            fileOk = existsSync(file) && statSync(file).isFile();
          } catch {
            fileOk = false;
          }
          if (fileOk) readSpecFile(file, folder + ".md");
        }
      }
    }
  }
  const productDir = join(root, "docs", "product");
  const valueReviews = [];
  if (existsSync(productDir) && statSync(productDir).isDirectory()) {
    for (const name of readdirSync(productDir).filter((f) => /-value\.md$/i.test(f)).sort()) {
      const file = join(productDir, name);
      if (!statSync(file).isFile()) continue;
      try {
        valueReviews.push({ file: relPosix(root, file), text: readFileSync(file, "utf8") });
      } catch {
        // unreadable review is simply not counted; the calendar still builds
      }
    }
  }
  for (const row of rows) {
    const lower = row.specName.toLowerCase();
    const review = valueReviews.find((v) => {
      const t = v.text.toLowerCase();
      // The review names the spec by its legacy basename or by its chain path.
      return (t.includes(lower) || t.includes(row.spec.toLowerCase())) && t.includes(row.metric.toLowerCase());
    });
    if (review) {
      row.status = "reviewed";
      row.valueReview = review.file;
      continue;
    }
    const dm = /\b(\d{4}-\d{2}-\d{2})\b/.exec(row.when);
    if (!dm) {
      row.status = "no date";
    } else if (dm[1] < day) {
      row.status = "overdue";
    } else if (dm[1] === day) {
      row.status = "due";
    } else {
      row.status = "scheduled";
    }
  }
  const summary = { reviewed: 0, scheduled: 0, due: 0, overdue: 0, "no date": 0 };
  for (const row of rows) summary[row.status] = (summary[row.status] ?? 0) + 1;
  return { root, today: day, rows, skipped, summary };
}

export function renderCalendar(calendar) {
  const lines = [];
  lines.push("# Measurement calendar");
  lines.push("");
  lines.push("- Generated: " + calendar.today);
  lines.push("- Product root: " + calendar.root.replace(/\\/g, "/"));
  lines.push(
    "- Summary: reviewed " + calendar.summary.reviewed +
    ", scheduled " + calendar.summary.scheduled +
    ", due " + calendar.summary.due +
    ", overdue " + calendar.summary.overdue +
    ", no date " + calendar.summary["no date"],
  );
  lines.push("");
  lines.push("| Spec | Metric | Target | When measured | Metric owner | Data source | Status |");
  lines.push("|---|---|---|---|---|---|---|");
  if (!calendar.rows.length) {
    lines.push("| — | No spec metrics found | — | — | — | — | — |");
  } else {
    for (const r of calendar.rows) {
      lines.push(
        "| " + r.spec + " | " + r.metric + " | " + (r.target || "—") + " | " + (r.when || "—") +
        " | " + (r.owner || "—") + " | " + (r.source || "—") + " | " + r.status + " |",
      );
    }
  }
  lines.push("");
  lines.push("## Specs without a success-metrics table");
  lines.push("");
  if (!calendar.skipped.length) lines.push("- None.");
  else for (const s of calendar.skipped) lines.push("- " + s.spec + " — " + s.reason);
  lines.push("");
  return lines.join("\n");
}

function main(argv) {
  let root = null;
  let today = null;
  let write = false;
  let json = false;
  const specsDirs = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--write") { write = true; continue; }
    if (a === "--json") { json = true; continue; }
    if (a === "--today") { today = argv[++i] ?? ""; continue; }
    if (a === "--specs") { specsDirs.push(argv[++i] ?? ""); continue; }
    if (a.startsWith("--")) { note("measurement-calendar: unknown option " + a + "\n"); process.exit(2); }
    if (!root) root = a;
    else { note("measurement-calendar: usage: node measurement-calendar.mjs <product-root> [--today YYYY-MM-DD] [--specs <dir>]... [--write] [--json]\n"); process.exit(2); }
  }
  if (!root) {
    note("measurement-calendar: usage: node measurement-calendar.mjs <product-root> [--today YYYY-MM-DD] [--specs <dir>]... [--write] [--json]\n");
    process.exit(2);
  }
  if (today !== null && !parseDateArg(today)) {
    note("measurement-calendar: invalid --today \"" + today + "\" — expected YYYY-MM-DD\n");
    process.exit(2);
  }
  let calendar;
  try {
    calendar = buildCalendar(root, { today: today ?? undefined, specsDirs });
  } catch (error) {
    note("measurement-calendar: " + (error && error.message ? error.message : error) + "\n");
    process.exit(2);
  }
  const md = renderCalendar(calendar);
  if (write) {
    const dir = join(calendar.root, "docs", "product");
    mkdirSync(dir, { recursive: true });
    const path = join(dir, "measurement-calendar.md");
    writeFileSync(path, md, "utf8");
    if (!json) out("measurement-calendar: " + path.replace(/\\/g, "/") + " — rows " + calendar.rows.length + ", skipped " + calendar.skipped.length + "\n");
  }
  if (json) out(JSON.stringify(calendar, null, 2) + "\n");
  else if (!write) out(md);
  process.exit(0);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("measurement-calendar.mjs");
if (isCli) main(process.argv.slice(2));
