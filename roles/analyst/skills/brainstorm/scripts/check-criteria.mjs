#!/usr/bin/env node
/**
 * check-criteria.mjs — the mechanical part of the acceptance-criteria quality bar
 * (skills/brainstorm/references/ears-patterns.md), run over a business spec before it
 * is saved. A judgment call (is the criterion sharp enough?) stays with the agent;
 * this script catches the failures that never need judgment:
 *
 *   - error:   a must criterion without a `Verify:` — nobody decided how it is checked;
 *   - error:   a must criterion without a `Must-not:` — the boundary of the done state
 *              ("nothing else changes") is as load-bearing as the way to check it;
 *   - warning: unmeasurable wording in a criterion ("fast", "robust", "properly"…)
 *              — every subjective word carries a number, an example, or an oracle;
 *   - warning: the must-criteria count outside the 5–20 band — too few is a scope
 *              question, too many is several features pretending to be one;
 *   - warning: more than three blocking open questions — the picture is not one
 *              yet; resolve or split with the user instead of saving a question
 *              farm (fail-safe: no Open questions section or table → not checked);
 *   - info:    a criterion that does not start with a known EARS stem — intentional
 *              when the team's working language differs from the stems.
 *
 * Usage: node check-criteria.mjs <spec.md>
 * Exit codes: 0 — no errors (warnings are advice), 1 — errors found, 2 — usage/IO trouble.
 * Fail-safe: a spec without an "Acceptance criteria" section is nothing to check, exit 0.
 */
import { readFileSync } from "node:fs";

/** Writes to stdout as UTF-8, whatever the console encoding is. */
function out(text) {
  process.stdout.write(Buffer.from(text, "utf8"));
}

/** Writes to stderr as UTF-8. */
function note(text) {
  process.stderr.write(Buffer.from(text, "utf8"));
}

const MUST_BAND_LOW = 5;
const MUST_BAND_HIGH = 20;

/** Subjective words that need a number, an example, or an oracle around them.
 *  ASCII words use \w tails; Cyrillic needs its own class — \w is ASCII-only, so a
 *  bare \b never fires around a Cyrillic letter and a Russian spec's vague wording
 *  would slip past. The boundary is a lookaround, not a consumed class: the match
 *  is the bare word, never its neighboring character. The vague-word contract:
 *  this list and the boundary below must stay identical to
 *  test-analysis/scripts/probe.mjs's — compliance.mjs keeps the two in sync. */
const VAGUE = [
  "quick\\w*", "fast", "user-friendly", "robust\\w*", "seamless\\w*", "properly",
  "\\bcorrect(ly)?\\b", "efficient\\w*", "reliabl\\w*", "scalable", "flexible",
  "intuitive", "\\boptimal\\b", "significant(ly)?", "\\bbetter\\b", "appropriate",
  "adequate", "reasonable",
  "быстр[а-яё]*", "удобн[а-яё]*", "корректн[а-яё]*", "над[её]жн[а-яё]*",
  "стабильн[а-яё]*", "правильн[а-яё]*", "гибк[а-яё]*", "оптимальн[а-яё]*",
  "значительн[а-яё]*",
];
const VAGUE_RE = new RegExp(`(?:\\b|(?<![а-яёa-z]))(?:${VAGUE.join("|")})(?:\\b|(?![а-яёa-z]))`, "i");

/** EARS stems — a criterion not starting with one is info, not an error. */
const STEM_RE = /^(?:when |while |if |where |the system (?:shall|should) |untrusted )/i;

/** The criteria-section heading, bilingual: the team's working language may be either.
 *  Cyrillic branches are prefix stems, not \b-bounded words — JS \b is ASCII-only
 *  and never fires around Cyrillic letters. */
const CRITERIA_HEADING_RE =
  /^#{1,6}\s*(?:\d+[.\s]*)?\s*(?:acceptance criteria\b|критери[а-яё]*\s+при[ёе]мк|при[ёе]мочн[а-яё]*\s+критери[а-яё]*)/i;

/** The must marker, bilingual: the team's working language may be either.
 *  Cyrillic branches are paren-anchored stems, not \b-bounded words — JS \b is
 *  ASCII-only and never fires around Cyrillic letters; the anchoring also keeps
 *  (необязательно) — optional — from reading as must. */
const MUST_RE = /\(\s*(?:must|обязательн[а-яё]*)\s*\)/i;

/** The should marker, bilingual: the should-class spellings — (should),
 *  (желательно), (опционально), (необязательно) — negotiable, never owed a
 *  Verify; paren-anchored for the same reason as MUST_RE. */
const SHOULD_RE = /\(\s*(?:should|желательн[а-яё]*|опциональн[а-яё]*|необязательн[а-яё]*)\s*\)/i;

/** The Verify label, bilingual: the stem matches through a leading non-letter —
 *  \b is ASCII-only, and «перепроверка:» must not count as a Verify. */
const VERIFY_RE = /(?:^|[^\p{L}])(?:verify|провер[а-яё]*)\s*:/iu;

/** The Must-not label, bilingual: the boundary of the done state every must criterion
 *  names — «недопустимо:» carries exactly its weight. The same leading-non-letter
 *  boundary as VERIFY_RE (JS \b is ASCII-only and never fires around Cyrillic). */
const MUST_NOT_RE = /(?:^|[^\p{L}])(?:must-not|недопустим[а-яё]*)\s*:/iu;

/** The open-questions section heading, bilingual — a prefix stem for the Cyrillic
 *  side, as everywhere here (\b never fires around Cyrillic letters). */
const OPEN_QUESTIONS_HEADING_RE =
  /^#{1,6}\s*(?:\d+[.\s]*)?\s*(?:open questions\b|открыт[а-яё]*\s+вопрос)/i;

/** Blocking answers, bilingual: the cell must start with the word — "yes, until
 *  the API lands" blocks, "yes-but" written as "no" does not. The boundary is a
 *  negative letter-lookahead, not \b: JS \b is ASCII-only and never fires around
 *  Cyrillic («да,» would lose its edge and stop matching). */
const BLOCKING_YES_RE = /^(?:yes|да)(?![\p{L}])/iu;

const criteriaSection = (lines) => {
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (CRITERIA_HEADING_RE.test(lines[i])) {
      start = i + 1;
      break;
    }
  }
  if (start === -1) return null;
  let end = lines.length;
  for (let i = start; i < lines.length; i++) {
    if (/^#{1,6}\s+/.test(lines[i])) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end);
};

/** The numbered criteria as whole multi-line items: a numbered line starts an item,
 *  the following non-empty lines continue it — long criteria wrap, and the (must)
 *  marker and the Verify tail may land on the wrap, not on the numbered line. */
const splitCriteria = (lines) => {
  const items = [];
  for (const raw of lines) {
    const m = /^\s*\d+\.\s+(.*)$/.exec(raw);
    if (m) {
      items.push(m[1]);
    } else if (items.length > 0 && raw.trim() !== "") {
      items[items.length - 1] += ` ${raw.trim()}`;
    }
  }
  return items;
};

/** The number of blocking rows in the spec's Open questions table. The table's
 *  Blocking column decides (bilingual heading); rows without the column —
 *  or without the section — are nothing to count (fail-safe, never an error). */
export function countBlockingOpenQuestions(lines) {
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (OPEN_QUESTIONS_HEADING_RE.test(lines[i])) {
      start = i + 1;
      break;
    }
  }
  if (start === -1) return 0;
  let blocking = 0;
  let column = -1;
  for (let i = start; i < lines.length; i++) {
    if (/^#{1,6}\s+/.test(lines[i])) break; // the next section ends it
    if (!lines[i].startsWith("|")) continue;
    const cells = lines[i].split("|").slice(1, -1).map((c) => c.trim());
    if (cells.length < 2) continue;
    if (column === -1) {
      const idx = cells.findIndex((c) => /blocking|блок/i.test(c));
      if (idx !== -1) column = idx;
      continue; // the header row itself never counts
    }
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue; // the separator row
    if (BLOCKING_YES_RE.test(cells[column] ?? "")) blocking++;
  }
  return blocking;
}

export function checkCriteria(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  const section = criteriaSection(lines);
  if (!section) return { found: false, errors: [], warnings: [], infos: [], mustCount: 0, shouldCount: 0 };

  const errors = [];
  const warnings = [];
  const infos = [];
  let mustCount = 0;
  let shouldCount = 0;
  let criterionNo = 0;

  for (const body of splitCriteria(section)) {
    criterionNo++;
    const isMust = MUST_RE.test(body);
    if (isMust) mustCount++;
    if (!isMust && SHOULD_RE.test(body)) shouldCount++;
    if (isMust && !VERIFY_RE.test(body)) {
      errors.push(`criterion ${criterionNo} (must) has no Verify — every must criterion names the command or the manual check that decides it`);
    }
    if (isMust && !MUST_NOT_RE.test(body)) {
      errors.push(`criterion ${criterionNo} (must) has no Must-not — the boundary alongside the done state ("nothing else changes, no new endpoints, no silent retries"): a done criterion without its boundary is a license to overreach`);
    }
    const vague = VAGUE_RE.exec(body);
    if (vague) {
      warnings.push(`criterion ${criterionNo} uses unmeasurable wording: "${vague[0]}" — anchor it with a number, an example, or an oracle`);
    }
    if (!STEM_RE.test(body)) {
      infos.push(`criterion ${criterionNo} does not start with a known EARS stem (When/While/If/Where/The system shall) — intentional if the working language differs`);
    }
  }

  if (mustCount > 0 && mustCount < MUST_BAND_LOW) {
    warnings.push(`only ${mustCount} must criteria — very few for a real feature; check that the walk covered error paths and boundaries`);
  }
  if (mustCount > MUST_BAND_HIGH) {
    warnings.push(`${mustCount} must criteria — more than ~${MUST_BAND_HIGH} means the scope is really several features; split it with the user`);
  }
  const blocking = countBlockingOpenQuestions(lines);
  if (blocking > 3) {
    warnings.push(`${blocking} blocking open questions — more than three means the picture is not one yet; resolve or split with the user instead of saving a question farm`);
  }
  return { found: true, errors, warnings, infos, mustCount, shouldCount, blockingOpen: blocking };
}

function main(argv) {
  const file = argv[0];
  if (!file) {
    note("check-criteria: usage: node check-criteria.mjs <spec.md>\n");
    process.exit(2);
  }
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    note(`check-criteria: cannot read ${file}: ${error && error.message ? error.message : error}\n`);
    process.exit(2);
  }

  const report = checkCriteria(text);
  if (!report.found) {
    out(`check-criteria: no "Acceptance criteria" section in ${file} — nothing to check\n`);
    process.exit(0);
  }

  out(`check-criteria: ${file} — ${report.mustCount} must criteria${report.shouldCount ? `, ${report.shouldCount} should` : ""}${report.blockingOpen ? `, ${report.blockingOpen} blocking open question(s)` : ""}\n`);
  for (const line of report.errors) out(`  error: ${line}\n`);
  for (const line of report.warnings) out(`  warning: ${line}\n`);
  for (const line of report.infos) out(`  info: ${line}\n`);
  out(`Done: ${report.errors.length} error(s), ${report.warnings.length} warning(s), ${report.infos.length} info\n`);
  process.exit(report.errors.length ? 1 : 0);
}

// When imported by the tests, only checkCriteria runs; as a CLI, main() runs.
const isCli = process.argv[1] && process.argv[1].endsWith("check-criteria.mjs");
if (isCli) main(process.argv.slice(2));
