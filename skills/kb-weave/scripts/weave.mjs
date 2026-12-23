#!/usr/bin/env node
/**
 * weave.mjs — the kb-weave CLI: the waves that turn the documentation corpus
 * into a typed network.
 *
 * Usage:
 *   node weave.mjs plan  [--limit <n>] [--project <dir>] [--json]
 *   node weave.mjs record <decisions.json|-> [--project <dir>] [--json]
 *   node weave.mjs decisions [--project <dir>] [--json]
 *   node weave.mjs apply [--write] [--project <dir>] [--json]
 *   node weave.mjs verify [--project <dir>] [--json]
 *
 * The deterministic layer narrows and computes; the agent judges; the script
 * applies the mechanical parts; the agent applies the prose parts through its
 * own edits (D1). `plan` reads the index, the section statistics and the link
 * pass as held, never builds, never writes.
 *
 * Exit codes: 0 success, 2 usage, 1 runtime.
 * Dependencies: only Node (no npm packages).
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";
import {
  listMarkdownFiles,
  readConfig,
  readDoc,
  readIndex,
  readLinkPass,
  readSections,
} from "../../kb-index/scripts/lib/kb-fs.mjs";
import { selectPaths } from "../../kb-index/scripts/lib/kb-core.mjs";
import { deriveCoverage } from "../../kb-index/scripts/lib/kb-pass.mjs";
import { createSuggester, documentTermMaps } from "../../kb-index/scripts/lib/kb-suggest.mjs";
import { indexDivergence } from "../../kb-index/scripts/lib/kb-staleness.mjs";
import { resolveTarget } from "../../kb-index/scripts/lib/kb-core.mjs";
import { applyMetadata } from "./lib/weave-apply.mjs";
import { applyRelatedBlock, renderRelatedBlock } from "./lib/weave-related.mjs";
import { renderWeaveReport, waveVerdict } from "./lib/weave-report.mjs";
import { isExcluded } from "../../kb-index/scripts/lib/kb-core.mjs";
import { planWaves } from "./lib/weave-plan.mjs";
import { mergeDecisions, parseLedger, serializeLedger } from "./lib/weave-ledger.mjs";

/** Writes to stdout as UTF-8, whatever the console encoding is. */
function out(text) {
  process.stdout.write(Buffer.from(text, "utf8"));
}

/** Writes to stderr as UTF-8. */
function note(text) {
  process.stderr.write(Buffer.from(text, "utf8"));
}

export function parseArgs(argv) {
  const args = { _: [], project: process.cwd(), limit: null, json: false, write: false, help: false, error: null };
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
    } else if (arg === "--write") {
      args.write = true;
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

/** The weave decision ledger path inside the store. */
function weaveLedgerPath(projectDir) {
  return join(projectDir, ".kbindex", "weave-ledger.json");
}

/** Reads the decision ledger; a missing file is an empty ledger, a corrupt one
 *  is reported to the caller and never trusted. */
function readWeaveLedger(projectDir) {
  if (!existsSync(weaveLedgerPath(projectDir))) return { entries: [], corrupt: false, missing: true };
  try {
    return { ...parseLedger(readFileSync(weaveLedgerPath(projectDir), "utf8")), missing: false };
  } catch {
    return { entries: [], corrupt: true, missing: false };
  }
}

/** The ledger as a path → entry map, the planner's `decisions` input. */
function decisionsMap(projectDir) {
  const ledger = readWeaveLedger(projectDir);
  return new Map(ledger.entries.map((entry) => [entry.path, entry]));
}

/** Records the decisions handed in as JSON — the hash always comes from the
 *  index at record time (the post-apply hash, D2), never from the caller. */
function cmdRecord(projectDir, source, options = {}) {
  const index = readIndex(projectDir);
  if (!index) {
    if (options.json) out(`${JSON.stringify({ entries: 0, notIndexed: true })}\n`);
    else out("kb-weave: not indexed — run build\n");
    return;
  }
  if (!source) {
    note("kb-weave: record needs a decisions file (or - for stdin)\n");
    process.exit(2);
  }
  const raw = source === "-" ? readFileSync(0, "utf8") : readFileSync(source, "utf8");
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    note(`kb-weave: the decisions file is not valid JSON — ${error.message}\n`);
    process.exit(1);
  }
  const incoming = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.entries) ? parsed.entries : [];
  const previous = readWeaveLedger(projectDir);
  const hashes = new Map(index.filter((record) => !record.mirrorOf).map((record) => [record.path, record.hash]));
  const merged = mergeDecisions({ previous: previous.entries, incoming, hashes });

  writeFileSync(weaveLedgerPath(projectDir), serializeLedger(merged.entries), { encoding: "utf8" });
  if (options.json) {
    out(
      `${JSON.stringify({
        entries: merged.entries.length,
        recorded: incoming.length,
        skipped: merged.skipped,
        ...(previous.corrupt ? { previousLedger: "corrupt" } : {}),
      })}\n`,
    );
    return;
  }
  const lines = [`kb-weave record: ${incoming.length} decision(s) recorded, ${merged.entries.length} in the ledger`];
  if (merged.skipped.length) lines.push(`  skipped (not in the index): ${merged.skipped.join(", ")}`);
  if (previous.corrupt) lines.push("  the previous ledger was unreadable and was rebuilt");
  out(`${lines.join("\n")}\n`);
}

/** Applies the ledger's accepted metadata to the frontmatter. Dry-run is the
 *  default: without `--write` it prints the diff and changes nothing. */
function cmdApply(projectDir, options = {}) {
  const index = readIndex(projectDir);
  if (!index) {
    if (options.json) out(`${JSON.stringify({ changes: [], notIndexed: true })}\n`);
    else out("kb-weave: not indexed — run build\n");
    return;
  }
  const ledger = readWeaveLedger(projectDir);
  const byPath = new Map(index.map((record) => [record.path, record]));
  const resolve = (target) => {
    const resolved = resolveTarget(index, target);
    const path = resolved.path || String(target);
    const record = byPath.get(path);
    return { path, label: (record && (record.id || record.title)) || path };
  };
  const changes = [];
  const findings = [];
  for (const entry of ledger.entries) {
    const hasMetadata = entry.metadata && Object.keys(entry.metadata).length > 0;
    const hasEdges = Array.isArray(entry.accepted) && entry.accepted.length > 0;
    if (!hasMetadata && !hasEdges) continue;
    let content = readDoc(projectDir, entry.path);
    let changed = false;
    let added = null;
    let relatedAction = null;
    if (hasMetadata) {
      const result = applyMetadata(content, entry.metadata, { path: entry.path });
      findings.push(...result.findings);
      if (result.changed) {
        content = result.content;
        changed = true;
        added = result.added;
      }
    }
    if (hasEdges) {
      const block = renderRelatedBlock(entry.accepted, resolve, entry.path);
      const result = applyRelatedBlock(content, block, { path: entry.path });
      findings.push(...result.findings);
      if (result.changed) {
        content = result.content;
        changed = true;
        relatedAction = result.action;
      }
    }
    if (!changed) continue;
    changes.push({
      path: entry.path,
      ...(added ? { added } : {}),
      ...(relatedAction ? { related: relatedAction } : {}),
    });
    if (options.write) writeFileSync(join(projectDir, ...entry.path.split("/")), content, { encoding: "utf8" });
  }

  if (options.json) {
    out(
      `${JSON.stringify({
        changes,
        findings,
        written: options.write ? changes.length : 0,
        dryRun: !options.write,
        ...(ledger.corrupt ? { ledger: "corrupt" } : {}),
      })}\n`,
    );
    return;
  }
  const lines = [];
  if (ledger.corrupt) lines.push("kb-weave: the decision ledger is unreadable — no metadata read");
  if (!changes.length && !findings.length) lines.push("kb-weave apply: nothing to apply");
  for (const change of changes) {
    lines.push(change.path);
    if (change.added) {
      for (const field of Object.keys(change.added).sort()) {
        lines.push(`  + ${field}: ${JSON.stringify(change.added[field])}`);
      }
    }
    if (change.related) lines.push(`  + related block (${change.related})`);
  }
  for (const finding of findings) {
    lines.push(`  ! ${finding.path} — ${finding.rule}: ${finding.detail}`);
  }
  if (changes.length) {
    lines.push(
      options.write
        ? `kb-weave apply: ${changes.length} document(s) written`
        : "dry-run — no file changed; pass --write to apply",
    );
  }
  out(`${lines.join("\n")}\n`);
}

/** The kb.mjs CLI next door — the wave verification drives the deterministic
 *  layer through it (the protocol says `build` → `pass` → `audit` → `coverage` →
 *  `lint`), never a second copy of it. */
const KB_CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "kb-index", "scripts", "kb.mjs");

/** Runs a kb.mjs command against the project and returns its stdout. */
function runKb(projectDir, args) {
  const result = spawnSync(process.execPath, [KB_CLI, ...args, "--project", projectDir], {
    encoding: "utf8",
  });
  if (result.error || result.status !== 0) {
    throw new Error(`kb.mjs ${args.join(" ")} failed: ${(result.stderr || result.error?.message || "").trim()}`);
  }
  return result.stdout;
}

/** The `git diff` of the wave's files — the before/after quotes of the report.
 *  A directory without git answers with empty diff; the report simply has no
 *  quotes. */
function waveDiff(projectDir, paths) {
  if (!paths.length) return "";
  const result = spawnSync(
    "git",
    ["diff", "--no-color", "-U0", "--", ...paths],
    { cwd: projectDir, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
  );
  if (result.error || result.status !== 0) return "";
  return result.stdout || "";
}

/** Verifies a wave (D10): build → pass → audit → coverage → lint, then the
 *  report. Writes no document — only the store the commands own. */
function cmdVerify(projectDir, options = {}) {
  runKb(projectDir, ["build"]);
  runKb(projectDir, ["pass"]);
  const audit = JSON.parse(runKb(projectDir, ["audit", "--json"]));
  const coverage = JSON.parse(runKb(projectDir, ["coverage", "--json"]));
  const lint = JSON.parse(runKb(projectDir, ["lint", "--json"]));

  const ledger = readWeaveLedger(projectDir);
  const editedPaths = [...new Set(ledger.entries.flatMap((entry) => (entry.bodyEdits || []).map(() => entry.path)))];
  const diff = waveDiff(projectDir, editedPaths);

  const records = readIndex(projectDir) || [];
  const config = readConfig(projectDir);
  const skipped = {
    mirrors: records.filter((record) => record.mirrorOf).length,
    excluded: records.filter((record) => isExcluded(record.path, config)).length,
  };
  const verdict = waveVerdict({ coverage, audit, lint });

  if (options.json) {
    out(
      `${JSON.stringify({
        verdict: verdict.verdict,
        reason: verdict.reason,
        coverage,
        audit: {
          documents: audit.documents,
          canonicalDocuments: audit.canonicalDocuments,
          brokenLinks: audit.brokenLinks,
          orphans: audit.orphans.length,
          weakOrphans: audit.weakOrphans.length,
          closureCandidates: audit.closureCandidates.length,
        },
        lint: { findings: lint.findings.length },
        skipped,
        ledger: { documents: ledger.entries.length, corrupt: ledger.corrupt },
        ...(ledger.corrupt ? { ledgerCorrupt: true } : {}),
      })}\n`,
    );
    return;
  }

  out(
    renderWeaveReport({
      ledgerEntries: ledger.entries,
      audit,
      coverage,
      lint,
      diff,
      skipped,
    }),
  );
}

/** Prints the decision ledger back. */
function cmdDecisions(projectDir, options = {}) {
  const ledger = readWeaveLedger(projectDir);
  if (ledger.missing) {
    if (options.json) out(`${JSON.stringify({ entries: [] })}\n`);
    else out("kb-weave: no decisions recorded yet\n");
    return;
  }
  if (options.json) {
    out(`${JSON.stringify({ entries: ledger.entries, ...(ledger.corrupt ? { corrupt: true } : {}) })}\n`);
    return;
  }
  const lines = [];
  if (ledger.corrupt) lines.push("kb-weave: the decision ledger is unreadable — treated as empty");
  if (!ledger.entries.length) lines.push("kb-weave: no decisions recorded yet");
  for (const entry of ledger.entries) {
    lines.push(
      `${entry.path} — accepted ${entry.accepted.length}, rejected ${entry.rejected.length}, metadata ${Object.keys(entry.metadata).length}, bodyEdits ${entry.bodyEdits.length}${entry.digests.authored ? ", digest authored" : ""}`,
    );
    for (const accepted of entry.accepted) lines.push(`  + ${accepted.type}: ${accepted.target} — ${accepted.reason}`);
    for (const rejected of entry.rejected) lines.push(`  - ${rejected.target} — ${rejected.reason}`);
  }
  out(`${lines.join("\n")}\n`);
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
    decisions: decisionsMap(projectDir),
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
        "usage: node weave.mjs plan [--limit <n>] [--project <dir>] [--json]\n" +
        "       node weave.mjs record <decisions.json|-> [--project <dir>] [--json]\n" +
        "       node weave.mjs decisions [--project <dir>] [--json]\n" +
        "       node weave.mjs apply [--write] [--project <dir>] [--json]\n" +
        "       node weave.mjs verify [--project <dir>] [--json]\n",
    );
    return;
  }
  const command = args._[0];
  switch (command) {
    case "plan":
      cmdPlan(args.project, { json: args.json, limit: args.limit });
      break;
    case "record":
      cmdRecord(args.project, args._[1], { json: args.json });
      break;
    case "decisions":
      cmdDecisions(args.project, { json: args.json });
      break;
    case "apply":
      cmdApply(args.project, { json: args.json, write: args.write });
      break;
    case "verify":
      cmdVerify(args.project, { json: args.json });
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
