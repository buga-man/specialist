#!/usr/bin/env node
/**
 * check-contracts.mjs — the mechanical half of the contract bar that
 * system-thinking's spec format states (§3 Contracts, §4 Invariants):
 *
 *   - per contract block: the checklist rows the format names — fields,
 *     an example pair, an error table, limits (or an explicit "no limits"),
 *     the compatibility class, and the contract test that verifies it;
 *   - a contract classified breaking that names no migration plan;
 *   - per invariant: a source ([found] with file:line, a decision record,
 *     an ADR) and a checking path (a test, a contract test, arch-review) —
 *     an invariant without either is a wish;
 *   - a hard-to-reverse decision record without its date.
 *
 * Everything else — whether a contract is complete in meaning, whether the
 * alternatives really lost for the stated reason — is judgment and stays with
 * the architect and arch-review. This script quotes, it does not judge.
 *
 * Labels are read bilingually (the team's working language may be either);
 * Cyrillic stems are plain substring matches, never \b — JS \b is ASCII-only.
 *
 * Usage: node check-contracts.mjs <spec.md>
 * Exit codes: 0 — clean or nothing to check, 1 — findings, 2 — usage/IO.
 */
import { readFileSync } from "node:fs";

/** The Contracts section heading, bilingual (the format numbers it; the
 *  number prefix is tolerated away, and so is a qualifier before the word —
 *  "Repo-side contracts"). Sections live at ## or deeper — an H1 whose last
 *  word is "contracts" is a title, not the section. Cyrillic stems are plain
 *  prefixes, never \b. */
const CONTRACTS_HEADING_RE =
  /^#{2,6}\s*(?:\d+[.\s]*)?\s*(?:.*\s)?(?:contracts\b|контракт[а-яё]*)/i;
const INVARIANTS_HEADING_RE =
  /^#{1,6}\s*(?:\d+[.\s]*)?\s*(?:invariants\b|инвариант[а-яё]*)/i;
const DECISIONS_HEADING_RE =
  /^#{1,6}\s*(?:\d+[.\s]*)?\s*(?:decisions?\b|решени[а-яё]*)/i;
const HEADING_RE = /^#{1,6}\s/;

/** The checklist rows of the contract block, bilingual stems. A row the
 *  block never mentions is a named gap in the format's own words: "a gap in
 *  it is an unmade decision that resurfaces in implementation as the dev
 *  role's guess". */
const CHECKLIST = [
  ["fields", /field|параметр|пол/i, "Fields/parameters"],
  ["example pair", /example|пример/i, "Example pair"],
  ["error table", /error|ошибк/i, "Error table"],
  ["limits", /limit|лимит|ограничен|no limits/i, "Limits"],
  ["compatibility", /compat|совместим|breaking|ломающ|additive|аддитив/i, "Compatibility"],
  ["verified by", /verified by|verified:|провер/i, "Verified by"],
];

const SOURCE_TAG_RE = /\[found\]|\[spec\]|\badr-\d{4}|record|запис|решени/i;
const CHECKING_PATH_RE =
  /\btest|contract test|arch-review|walk|проверк|тест|рев/i;
const HARD_TO_REVERSE_RE = /hard-to-reverse|необратим/i;
const DATE_RE = /\d{4}-\d{2}-\d{2}/;

/** The top-level `- ` bullets of a section, each with its indented tail
 *  (the block), as text. [] when the section is absent or carries none. */
export function contractBlocks(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  const start = lines.findIndex((l) => CONTRACTS_HEADING_RE.test(l));
  if (start === -1) return null;
  const blocks = [];
  let current = null;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (HEADING_RE.test(line)) break;
    if (/^- /.test(line)) {
      if (current) blocks.push(current);
      current = line;
    } else if (current && line.trim() !== "") {
      current += `\n${line}`;
    }
  }
  if (current) blocks.push(current);
  return blocks;
}

/** The contract's name: the head of the top-level bullet, up to the first
 *  colon, markdown emphasis and backticks stripped. */
export function contractName(block) {
  const head = block.split(/\r?\n/)[0].replace(/^- /, "");
  const cut = head.search(/[:：]/);
  const name = (cut === -1 ? head : head.slice(0, cut))
    .replace(/[*`_]/g, "")
    .trim();
  return name || "(unnamed contract)";
}

/** Section lines under the first heading matching `re`, or null. */
function sectionLines(text, re) {
  const lines = String(text ?? "").split(/\r?\n/);
  const start = lines.findIndex((l) => re.test(l));
  if (start === -1) return null;
  const out = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (HEADING_RE.test(lines[i])) break;
    out.push(lines[i]);
  }
  return out;
}

/**
 * The audit. Pure — reads nothing; the CLI owns the file.
 * @returns {string[]} findings — [] when clean
 */
export function auditContracts(text) {
  const findings = [];
  const say = (m) => findings.push(m);

  const blocks = contractBlocks(text);
  if (blocks === null) {
    say("no Contracts section — the format's §3 is the change's load-bearing half");
  } else if (blocks.length === 0) {
    say("the Contracts section is empty — a cross-repo change without contracts is a stack of unmade decisions");
  } else {
    for (const block of blocks) {
      const name = contractName(block);
      for (const [, re, label] of CHECKLIST) {
        if (!re.test(block)) {
          say(`contract ${name}: no ${label} row — the checklist row is an unmade decision the dev role's guess resolves`);
        }
      }
      if (/breaking|ломающ/i.test(block) && !/migration|миграц/i.test(block)) {
        say(`contract ${name}: classified breaking with no migration plan — breaking is a decision, the plan is its other half`);
      }
    }
  }

  const invariants = sectionLines(text, INVARIANTS_HEADING_RE);
  if (invariants !== null) {
    let no = 0;
    for (const line of invariants) {
      if (!/^\s*(?:\d+[.)]\s+|-\s+)/.test(line) || line.trim() === "") continue;
      no += 1;
      if (!SOURCE_TAG_RE.test(line)) {
        say(`invariant ${no}: names no source — [found] with file:line, a decision record, or an ADR`);
      }
      if (!CHECKING_PATH_RE.test(line)) {
        say(`invariant ${no}: marks no checking path — a test, a contract test, or arch-review; an invariant nobody checks is a wish`);
      }
    }
  }

  const decisions = sectionLines(text, DECISIONS_HEADING_RE);
  if (decisions !== null) {
    for (const line of decisions) {
      if (HARD_TO_REVERSE_RE.test(line) && !DATE_RE.test(line)) {
        say(`a hard-to-reverse decision record carries no date — the format names the date part of the record`);
      }
    }
  }

  return findings;
}

/** The spec does not look like an implementation spec — not an error, an
 *  honest "nothing to check" (the same bar docs-audit's trace walk holds). */
export function looksLikeImplementationSpec(fileName, text) {
  return /-implementation\b/.test(String(fileName ?? "")) || contractBlocks(text) !== null;
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("check-contracts.mjs");
if (isCli) {
  const path = process.argv[2];
  if (!path) {
    process.stdout.write(
      Buffer.from("usage: node check-contracts.mjs <spec.md>\n  <spec.md>  the implementation spec to audit\n", "utf8"),
    );
    process.exit(2);
  }
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    process.stdout.write(Buffer.from(`check-contracts: cannot read ${path}\n`, "utf8"));
    process.exit(2);
  }
  if (!looksLikeImplementationSpec(path, text)) {
    process.stdout.write(
      Buffer.from("check-contracts: nothing to check — not an implementation spec (no Contracts section, slug not -implementation)\n", "utf8"),
    );
    process.exit(0);
  }
  const findings = auditContracts(text);
  if (findings.length) {
    process.stdout.write(Buffer.from(findings.join("\n") + "\n", "utf8"));
    process.exit(1);
  }
  process.stdout.write(Buffer.from("check-contracts: the contract checklist holds — no mechanical findings\n", "utf8"));
  process.exit(0);
}
