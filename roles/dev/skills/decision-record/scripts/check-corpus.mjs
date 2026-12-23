#!/usr/bin/env node
/**
 * check-corpus.mjs — the mechanical consistency of the decision corpus
 * (docs/decisions/, the decision-record skill's (technical mode) artifact):
 *
 *   - index ↔ files: an ADR file with no index row, a row with no file,
 *     and a row whose Status cell disagrees with the file's Status line;
 *   - the lifecycle vocabulary: a Status outside proposed / accepted /
 *     superseded by ADR-MMMM / deprecated;
 *   - supersession: the target record exists and is newer (numbers go in
 *     write order and never reuse — the new record points back at the old);
 *   - the two-way spec link: the ADR's Spec line resolves to an artifact,
 *     and the named spec's `decisions:` frontmatter carries the ADR back;
 *   - a spec listing an ADR the corpus does not carry.
 *
 * The judgment half — whether a record passes the offer rule, whether the
 * trade-off comparison is real — stays with decision-record (technical mode) and arch-review.
 *
 * Usage: node check-corpus.mjs [docs/decisions] [docs/specs]
 *   second root adds docs/plans/ and the docs/chains/ dossiers when present
 *   (executor reports are legal Spec-line sources).
 * Exit codes: 0 — clean or nothing to check, 1 — findings, 2 — usage/IO.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const STATUSES = ["proposed", "accepted", "deprecated"];
const STATUS_LINE_RE = /^-\s*Status:\s*(.+)$/im;
const SPEC_LINE_RE = /^-\s*Spec:\s*(.+)$/im;
const FILE_RE = /^(\d{4})-(.+)\.md$/;
const INDEX_ROW_RE = /^\|\s*ADR-(\d{4})\s*\|([^|]*)\|([^|]*)\|/;
const DECISIONS_INLINE_RE = /^decisions:\s*\[(.*)\]\s*$/;
const DECISIONS_EMPTY_RE = /^decisions:\s*$/;

/** The ADR ids a spec's `decisions:` frontmatter lists (inline list and the
 *  YAML list form both parsed). [] when the field is absent. */
export function specDecisionIds(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  if (lines[0] !== "---") return [];
  const ids = [];
  let inList = false;
  for (let i = 1; i < lines.length && lines[i] !== "---"; i++) {
    const inline = DECISIONS_INLINE_RE.exec(lines[i]);
    if (inline) {
      ids.push(...inline[1].split(",").map((s) => s.trim()).filter(Boolean));
      continue;
    }
    if (DECISIONS_EMPTY_RE.test(lines[i])) {
      inList = true;
      continue;
    }
    if (inList && /^\s+-\s+\S/.test(lines[i])) {
      ids.push(lines[i].replace(/^\s+-\s+/, "").trim());
      continue;
    }
    inList = false;
  }
  return ids;
}

/** The first token of the Spec line — the artifact the record graduated from
 *  names itself by (an id or a slug). */
export function specLineToken(text) {
  const m = SPEC_LINE_RE.exec(String(text ?? ""));
  if (!m) return null;
  return m[1].split(/[\s,;#]/).find((t) => t.length > 3) ?? null;
}

const norm = (s) => String(s ?? "").trim().toLowerCase();

/**
 * The audit. Pure — reads nothing; the CLI owns the files.
 * @param {{decisions: {name: string, text: string}[], index: {name: string, text: string}|null, specs: {name: string, text: string}[]}} corpus
 * @returns {string[]} findings — [] when clean
 */
export function auditCorpus(corpus) {
  const findings = [];
  const say = (m) => findings.push(m);

  if (!corpus.decisions.length && !corpus.index) return findings; // nothing to check

  const files = new Map(); // number -> {name, text, status, target}
  for (const file of corpus.decisions) {
    const m = FILE_RE.exec(file.name);
    if (!m) {
      say(`${file.name}: not NNNN-<slug>.md — the corpus names records by write order`);
      continue;
    }
    const no = Number(m[1]);
    if (files.has(no)) {
      say(`${file.name}: number ${m[1]} already used by ${files.get(no).name} — numbers never reuse`);
      continue;
    }
    const statusM = STATUS_LINE_RE.exec(file.text);
    const status = statusM ? norm(statusM[1]) : null;
    let target = null;
    if (status) {
      const sup = /superseded by adr-(\d{4})/i.exec(status);
      if (sup) {
        target = Number(sup[1]);
      } else if (!STATUSES.includes(status)) {
        say(`${file.name}: status "${statusM[1].trim()}" is outside the lifecycle vocabulary (proposed / accepted / superseded by ADR-MMMM / deprecated)`);
      }
    } else {
      say(`${file.name}: no Status line`);
    }
    files.set(no, { name: file.name, text: file.text, status, target });
  }

  for (const [no, file] of files) {
    if (file.target !== null) {
      const tgt = files.get(file.target);
      if (!tgt) {
        say(`${file.name}: superseded by ADR-${String(file.target).padStart(4, "0")}, which the corpus does not carry`);
      } else if (file.target <= no) {
        say(`${file.name}: superseded by ADR-${String(file.target).padStart(4, "0")} — but supersession points forward (the new record is newer); the numbers say otherwise`);
      }
    }
  }

  const rows = new Map(); // number -> {status}
  if (corpus.index) {
    if (!/\|\s*ADR\s*\|/.test(corpus.index.text)) {
      say(`${corpus.index.name}: no "| ADR |" table — the index is one table, or it is nothing`);
    }
    for (const line of corpus.index.text.split(/\r?\n/)) {
      const m = INDEX_ROW_RE.exec(line);
      if (m) rows.set(Number(m[1]), { status: norm(m[3]) });
    }
  } else {
    say("no README.md index in the corpus directory — the index is the one entry readers start from");
  }

  for (const [no, file] of files) {
    const row = rows.get(no);
    if (!row) {
      say(`${file.name}: no index row — every record appears in the index`);
    } else if (file.status && norm(row.status) !== norm(file.status)) {
      say(`${file.name}: the index row says "${row.status}", the file says "${file.status}" — supersession flips the row's Status, never only one of the two`);
    }
  }
  for (const [no] of rows) {
    if (!files.has(no)) {
      say(`the index carries ADR-${String(no).padStart(4, "0")}, which resolves to no file — a dead index row`);
    }
  }

  // The two-way spec link.
  const byToken = new Map(); // token (slug/id substring, lowercase) -> spec
  for (const spec of corpus.specs) {
    const slug = spec.name.replace(/\.md$/, "").toLowerCase();
    byToken.set(slug, spec);
    const idM = /^id:\s*(.+)$/m.exec(spec.text);
    if (idM) byToken.set(norm(idM[1]), spec);
  }
  const resolves = (token) => {
    const t = norm(token);
    for (const [key, spec] of byToken) {
      if (key === t || key.includes(t) || t.includes(key)) return spec;
    }
    return null;
  };

  const specById = new Map();
  for (const [no, file] of files) {
    const token = specLineToken(file.text);
    if (!token) continue;
    const spec = resolves(token);
    if (!spec) {
      say(`${file.name}: the Spec line names "${token}", which resolves to no artifact in the specs tree`);
      continue;
    }
    specById.set(no, spec);
    const ids = specDecisionIds(spec.text);
    const adr = `ADR-${String(no).padStart(4, "0")}`;
    if (!ids.some((x) => norm(x) === norm(adr))) {
      say(`${spec.name}: ${adr} names it in its Spec line, but the spec's decisions frontmatter does not carry it back — the link is one-way`);
    }
  }
  for (const spec of corpus.specs) {
    for (const id of specDecisionIds(spec.text)) {
      const m = /adr-(\d{4})/i.exec(id);
      if (!m) {
        say(`${spec.name}: decisions lists "${id}" — not an ADR id`);
        continue;
      }
      const no = Number(m[1]);
      if (!files.has(no)) {
        say(`${spec.name}: decisions lists ADR-${String(no).padStart(4, "0")}, which the corpus does not carry`);
      }
    }
  }

  return findings;
}

/** Every *.md under dir (flat), as {name, text}; [] when absent. */
function collect(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".md")) continue;
    try {
      out.push({ name, text: readFileSync(join(dir, name), "utf8") });
    } catch {
      // unreadable — reported as a finding by the empty audit, not here
    }
  }
  return out;
}

/** Every *.md under dir, recursively, as {name: posix relative path, text}; [] when absent. */
function collectTree(dir, prefix = "") {
  if (!existsSync(dir)) return [];
  const out = [];
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    const rel = prefix ? prefix + "/" + entry.name : entry.name;
    if (entry.isDirectory()) {
      out.push(...collectTree(full, rel));
    } else if (entry.name.toLowerCase().endsWith(".md") && entry.name.toLowerCase() !== "readme.md") {
      try {
        out.push({ name: rel, text: readFileSync(full, "utf8") });
      } catch {
        // unreadable — ignored like collect()
      }
    }
  }
  return out;
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("check-corpus.mjs");
if (isCli) {
  const corpusDir = process.argv[2] ?? "docs/decisions";
  const specsDir = process.argv[3] ?? "docs/specs";
  let index = null;
  try {
    const indexPath = join(corpusDir, "README.md");
    if (existsSync(indexPath)) index = { name: "README.md", text: readFileSync(indexPath, "utf8") };
  } catch {
    index = null;
  }
  const decisions = collect(corpusDir).filter((f) => f.name !== "README.md");
  const specs = [
    ...collect(specsDir),
    ...collect(join(specsDir, "..", "plans")),
    ...collectTree(join(specsDir, "..", "chains"), "chains"),
  ];
  if (!decisions.length && !index) {
    process.stdout.write(
      Buffer.from(`check-corpus: nothing to check — no corpus in ${corpusDir} (the corpus is opt-in per project)\n`, "utf8"),
    );
    process.exit(0);
  }
  const findings = auditCorpus({ decisions, index, specs });
  if (findings.length) {
    process.stdout.write(Buffer.from(findings.join("\n") + "\n", "utf8"));
    process.exit(1);
  }
  process.stdout.write(Buffer.from(`check-corpus: ${decisions.length} record(s), index and spec links consistent\n`, "utf8"));
  process.exit(0);
}
