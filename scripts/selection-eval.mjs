#!/usr/bin/env node
/**
 * selection-eval.mjs — lexical router fixture validator.
 *
 * The pure core tokenizes a prompt, intersects it with each skill's name and
 * description, ranks the skills, and aggregates top-1/top-3 hits. Filesystem and
 * CLI code live at the bottom; no runtime dependencies are required.
 *
 * Baseline comparison uses hit rates rather than raw counts: prompts retired with
 * a skill are moved to its successor, so the fixture can outlive the corpus. A
 * missing baseline is informational; a regression against an existing baseline
 * exits 1. `--write-baseline` records the current result.
 *
 * Run: node scripts/selection-eval.mjs [--write-baseline]
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseFrontmatterStrict } from "./compliance.mjs";
import { SELECTION_EVAL_FIXTURE } from "./selection-eval.fixture.mjs";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const BASELINE_REL = "scripts/selection-eval.baseline.json";

/** Split text into lowercase Unicode letter/number tokens. @param {string} text */
export function tokenize(text) {
  return String(text ?? "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** Count distinct prompt tokens present in a skill's name + description. */
export function scorePrompt(prompt, skill) {
  const wanted = new Set(tokenize(prompt));
  const available = new Set(tokenize(`${skill?.name ?? ""} ${skill?.description ?? ""}`));
  let score = 0;
  for (const token of wanted) if (available.has(token)) score++;
  return score;
}

/** Rank skills by descending lexical score, with deterministic name tie-breaks. */
export function rankSkills(prompt, skills) {
  return skills
    .map((skill) => ({ ...skill, score: scorePrompt(prompt, skill) }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

/** Evaluate every fixture prompt and return counts plus explicit miss rows. */
export function evaluateFixture(fixture, skills) {
  const rows = fixture.map((entry) => {
    const ranked = rankSkills(entry.prompt, skills);
    const top = ranked.slice(0, 3);
    const top1 = top[0]?.name ?? null;
    const top3 = top.map((skill) => skill.name);
    const hit1 = top1 === entry.expect;
    const hit3 = top3.includes(entry.expect);
    return {
      prompt: entry.prompt,
      expect: entry.expect,
      top1,
      top3,
      hit1,
      hit3,
      score: top[0]?.score ?? 0,
    };
  });
  const total = rows.length;
  const top1 = rows.filter((row) => row.hit1).length;
  const top3 = rows.filter((row) => row.hit3).length;
  return {
    total,
    top1,
    top3,
    top1Rate: total ? top1 / total : 0,
    top3Rate: total ? top3 / total : 0,
    rows,
    misses: rows.filter((row) => !row.hit1),
    top3Misses: rows.filter((row) => !row.hit3),
  };
}

/** Parse the repository's strict frontmatter subset, throwing a named error. */
export function parseFrontmatter(text) {
  const { data, errors } = parseFrontmatterStrict(text);
  if (errors.length) throw new Error(`frontmatter: ${errors.join("; ")}`);
  return data;
}

/** Read all skill metadata from a repository root (the I/O adapter). */
export function loadSkills(rootDir = REPO_ROOT) {
  const root = join(rootDir, "skills");
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const path = join(root, entry.name, "SKILL.md");
      if (!existsSync(path)) return null;
      const data = parseFrontmatter(readFileSync(path, "utf8"));
      return { name: data.name ?? entry.name, description: data.description ?? "" };
    })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Compare current hit rates with a recorded baseline; return human findings. */
export function baselineFindings(current, baseline) {
  const currentRate = current.total ? current.top1 / current.total : 0;
  const baselineRate = Number.isFinite(baseline?.top1Rate)
    ? baseline.top1Rate
    : baseline?.total
      ? baseline.top1 / baseline.total
      : 0;
  if (currentRate + 1e-9 < baselineRate) {
    return [
      `top-1 rate ${currentRate.toFixed(4)} is below baseline ${baselineRate.toFixed(4)} ` +
        `(${current.top1}/${current.total}; baseline ${baseline.top1}/${baseline.total})`,
    ];
  }
  return [];
}

/** Serialize a deterministic baseline record. */
export function baselineRecord(result) {
  return {
    total: result.total,
    top1: result.top1,
    top3: result.top3,
    top1Rate: result.top1Rate,
    top3Rate: result.top3Rate,
  };
}

/** Render the required summary and a row for every top-1 miss. */
export function formatReport(result) {
  const lines = [
    `selection-eval: ${result.top1}/${result.total} top-1, ${result.top3}/${result.total} top-3`,
  ];
  if (!result.misses.length) lines.push("misses: none");
  for (const row of result.misses) {
    lines.push(
      `miss: expected=${row.expect} top1=${row.top1 ?? "none"} top3=${row.top3.join(",") || "none"}`,
    );
  }
  return lines.join("\n") + "\n";
}

function writeOutput(text, error = false) {
  const stream = error ? process.stderr : process.stdout;
  stream.write(Buffer.from(text, "utf8"));
}

/** CLI entry point; returns the process exit code. */
export function main(argv = process.argv.slice(2)) {
  const unknown = argv.filter((arg) => arg !== "--write-baseline");
  if (unknown.length) {
    writeOutput(`usage: node scripts/selection-eval.mjs [--write-baseline]\n`, true);
    return 2;
  }
  try {
    const result = evaluateFixture(SELECTION_EVAL_FIXTURE, loadSkills());
    const baselinePath = join(REPO_ROOT, BASELINE_REL);
    if (argv.includes("--write-baseline")) {
      writeFileSync(baselinePath, JSON.stringify(baselineRecord(result), null, 2) + "\n", "utf8");
      writeOutput(formatReport(result));
      writeOutput(`baseline: ${BASELINE_REL}\n`);
      return 0;
    }
    writeOutput(formatReport(result));
    if (!existsSync(baselinePath)) return 0;
    const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
    const findings = baselineFindings(result, baseline);
    if (findings.length) {
      writeOutput(findings.join("\n") + "\n", true);
      return 1;
    }
    return 0;
  } catch (error) {
    writeOutput(`selection-eval: ${error.message}\n`, true);
    return 2;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
