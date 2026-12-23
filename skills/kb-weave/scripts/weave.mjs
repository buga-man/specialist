#!/usr/bin/env node
/**
 * weave.mjs — the kb-weave CLI: the waves that turn the documentation corpus
 * into a typed network.
 *
 * Usage:
 *   node weave.mjs plan  [--limit <n>] [--project <dir>] [--json]
 *
 * The deterministic layer narrows and computes; the agent judges; the script
 * applies the mechanical parts; the agent applies the prose parts through its
 * own edits (D1). `plan` reads the index, the section statistics and the link
 * pass as held, never builds, never writes.
 *
 * Exit codes: 0 success, 2 usage, 1 runtime.
 * Dependencies: only Node (no npm packages).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import {
  listMarkdownFiles,
  readConfig,
  readIndex,
  readLinkPass,
  readSections,
} from "../../kb-index/scripts/lib/kb-fs.mjs";
import { selectPaths } from "../../kb-index/scripts/lib/kb-core.mjs";
import { deriveCoverage } from "../../kb-index/scripts/lib/kb-pass.mjs";
import { createSuggester, documentTermMaps } from "../../kb-index/scripts/lib/kb-suggest.mjs";
import { indexDivergence } from "../../kb-index/scripts/lib/kb-staleness.mjs";
import { planWaves } from "./lib/weave-plan.mjs";

/** Writes to stdout as UTF-8, whatever the console encoding is. */
function out(text) {
  process.stdout.write(Buffer.from(text, "utf8"));
}

/** Writes to stderr as UTF-8. */
function note(text) {
  process.stderr.write(Buffer.from(text, "utf8"));
}

export function parseArgs(argv) {
  const args = { _: [], project: process.cwd(), limit: null, json: false, help: false, error: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--project") {
      const value = argv[++i];
      if (!value) args.error = "--project needs a directory";
      else args.project = value;
    } else if (arg === "--limit") {
      const value = Number(argv[++i]);
      if (!Number.isFinite(value) || value <= 0) args.error = "--limit needs a positive number";
      else args.limit = Math.floor(value);
    } else if (arg === "--json") {
      args.json = true;
    } else if (arg === "-h" || arg === "--help") {
      args.help = true;
    } else {
      args._.push(arg);
    }
  }
  return args;
}

/** The decision ledger, when it exists — the planner skips documents already
 *  judged at their current hash. Absent or unreadable reads as empty. */
function readDecisions(projectDir) {
  try {
    const raw = readFileSync(join(projectDir, ".kbindex", "weave-ledger.json"), "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.entries)) return {};
    return Object.fromEntries(parsed.entries.filter((entry) => entry && typeof entry.path === "string").map((entry) => [entry.path, entry]));
  } catch {
    return {};
  }
}

function cmdPlan(projectDir, options = {}) {
  const index = readIndex(projectDir);
  const sections = readSections(projectDir);
  const notIndexed = "kb-weave: not indexed — run build\n";
  if (!index || !sections || !Array.isArray(sections.docs) || sections.docs.length === 0) {
    if (options.json) out(`${JSON.stringify({ batches: [], notIndexed: true })}\n`);
    else out(notIndexed);
    return;
  }
  const config = readConfig(projectDir);
  const divergence = indexDivergence(projectDir, selectPaths(listMarkdownFiles(projectDir), config));
  if (divergence) {
    const line = `kb-weave: index is stale (${divergence.changed.length} changed, ${divergence.added.length} added, ${divergence.missing.length} removed) — run build, then plan\n`;
    if (options.json) {
      out(
        `${JSON.stringify({
          batches: [],
          stale: {
            changed: divergence.changed.length,
            added: divergence.added.length,
            missing: divergence.missing.length,
          },
        })}\n`,
      );
    } else out(line);
    return;
  }

  const canonical = index.filter((record) => !record.mirrorOf);
  const canonicalPaths = new Set(canonical.map((record) => record.path));
  const termMaps = new Map([...documentTermMaps(sections)].filter(([path]) => canonicalPaths.has(path)));
  const suggester = createSuggester(termMaps);
  const ledger = readLinkPass(projectDir);
  const coverage = deriveCoverage({ records: index, entries: ledger?.entries ?? new Map(), config });
  const plan = planWaves({
    records: index,
    coverage,
    suggestions: suggester.suggestAll(),
    decisions: readDecisions(projectDir),
    config,
    limit: options.limit ?? undefined,
  });

  if (options.json) {
    out(`${JSON.stringify(plan)}\n`);
    return;
  }
  const lines = [`kb-weave plan: ${plan.documents} documents in ${plan.batches.length} batch(es)`];
  if (plan.total > plan.documents) lines.push(`  (--limit ${plan.documents} of ${plan.total} in the working set)`);
  for (const batch of plan.batches) {
    lines.push(`batch ${batch.index} (${batch.documents.length} documents)`);
    for (const doc of batch.documents) {
      lines.push(`  ${doc.path} [${doc.priority}] — ${doc.candidates.length} candidate(s)`);
    }
  }
  out(`${lines.join("\n")}\n`);
}

function main(argv) {
  const args = parseArgs(argv);
  if (args.error) {
    note(`kb-weave: ${args.error}\n`);
    process.exit(2);
  }
  if (args.help || args._.length === 0) {
    out(
      "usage: node weave.mjs plan [--limit <n>] [--project <dir>] [--json]\n",
    );
    return;
  }
  const command = args._[0];
  switch (command) {
    case "plan":
      cmdPlan(args.project, { json: args.json, limit: args.limit });
      break;
    default:
      note(`kb-weave: unknown command "${command}"\n`);
      process.exit(2);
  }
}

try {
  main(process.argv.slice(2));
} catch (error) {
  note(`kb-weave: ${error && error.message ? error.message : error}\n`);
  process.exit(1);
}
