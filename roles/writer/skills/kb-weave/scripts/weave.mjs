#!/usr/bin/env node
/**
 * weave.mjs — the kb-weave CLI: the waves that turn the documentation corpus
 * into a typed network.
 *
 * Usage:
 *   node weave.mjs plan  [--prefix <dir>] [--limit <n>] [--candidates <n>] [--min-score <n>] [--siblings] [--project <dir>] [--json]
 *   node weave.mjs record <decisions.json|-> [--wave <n>] [--project <dir>] [--json]
 *   node weave.mjs decisions [--project <dir>] [--json]
 *   node weave.mjs apply [<decisions.json|->] [--write] [--project <dir>] [--json]
 *   node weave.mjs verify [--wave <n>] [--project <dir>] [--json]
 *   node weave.mjs neighbors <path|id> [--type <t>] [--project <dir>] [--json]
 *   node weave.mjs explain <a> <b> [--project <dir>] [--json]
 *   node weave.mjs context <path|id> [--depth <n>] [--project <dir>] [--json]
 *   node weave.mjs ledger export|import <file> | ledger sync [--project <dir>] [--json]
 *   node weave.mjs graph [--ego <path>] [--depth <n>] [--wave <n>] [--html] [--out <file>] [--project <dir>] [--json]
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
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, posix, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";
import {
  listMarkdownFiles,
  readConfig,
  readDoc,
  readEntities,
  readIndex,
  readSections,
} from "../../kb-index/scripts/lib/kb-fs.mjs";
import { SYMMETRIC_RELATION_FIELDS, fencedLines, isExcluded, resolveTarget, selectPaths } from "../../kb-index/scripts/lib/kb-core.mjs";
import { createSuggester, documentTermMaps } from "../../kb-index/scripts/lib/kb-suggest.mjs";
import { indexDivergence } from "../../kb-index/scripts/lib/kb-staleness.mjs";
import { applyMetadata, normalizePath } from "./lib/weave-apply.mjs";
import { RELATED_END, RELATED_START, anchorSlug, appendRelatedLine, applyRelatedBlock, renderRelatedBlock } from "./lib/weave-related.mjs";
import { contextOf, explain, neighborsOf, webEdges } from "./lib/weave-query.mjs";
import { graphModel, renderGraphHtml } from "./lib/weave-graph.mjs";
import { renderWeaveReport, waveVerdict } from "./lib/weave-report.mjs";
import { planWaves } from "./lib/weave-plan.mjs";
import { edgeFindings, entriesOfWave, entryFindings, highestWave, isSafeEvidencePath, mergeDecisions, normalizeEntry, parseLedger, serializeLedger } from "./lib/weave-ledger.mjs";

/** Writes to stdout as UTF-8, whatever the console encoding is. */
function out(text) {
  process.stdout.write(Buffer.from(text, "utf8"));
}

/** Writes to stderr as UTF-8. */
function note(text) {
  process.stderr.write(Buffer.from(text, "utf8"));
}

export function parseArgs(argv) {
  const args = { _: [], project: process.cwd(), limit: null, prefix: "", wave: null, fromApply: null, type: "", depth: null, candidates: null, minScore: null, siblings: false, out: null, ego: null, html: false, json: false, write: false, force: false, rebuild: false, help: false, error: null };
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
    } else if (arg === "--prefix") {
      const value = argv[++i];
      if (!value) args.error = "--prefix needs a directory";
      else args.prefix = String(value).replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
    } else if (arg === "--wave") {
      const value = Number(argv[++i]);
      if (!Number.isInteger(value) || value < 0) args.error = "--wave needs a non-negative integer";
      else args.wave = value;
    } else if (arg === "--from-apply") {
      const value = argv[++i];
      if (!value) args.error = "--from-apply needs a file (or - for stdin)";
      else args.fromApply = value;
    } else if (arg === "--ego") {
      const value = argv[++i];
      if (!value) args.error = "--ego needs a document";
      else args.ego = String(value);
    } else if (arg === "--html") {
      args.html = true;
    } else if (arg === "--out") {
      const value = argv[++i];
      if (!value) args.error = "--out needs a file";
      else args.out = String(value);
    } else if (arg === "--candidates") {
      const value = Number(argv[++i]);
      if (!Number.isInteger(value) || value < 1) args.error = "--candidates needs a positive integer";
      else args.candidates = value;
    } else if (arg === "--min-score") {
      const value = Number(argv[++i]);
      if (!Number.isFinite(value) || value < 0) args.error = "--min-score needs a non-negative number";
      else args.minScore = value;
    } else if (arg === "--siblings") {
      // Same-directory documents are offered as candidates only on request:
      // by default they flood the judge with package cliques.
      args.siblings = true;
    } else if (arg === "--type") {
      const value = argv[++i];
      if (!value) args.error = "--type needs an edge type";
      else args.type = String(value);
    } else if (arg === "--depth") {
      const value = Number(argv[++i]);
      if (!Number.isInteger(value) || value < 1) args.error = "--depth needs a positive integer";
      else args.depth = value;
    } else if (arg === "--force") {
      args.force = true;
    } else if (arg === "--rebuild") {
      args.rebuild = true;
    } else if (arg === "--write") {
      args.write = true;
    } else if (arg === "--json") {
      args.json = true;
    } else if (arg === "-h" || arg === "--help") {
      args.help = true;
    } else if (arg.startsWith("-")) {
      // A misspelled flag must not read as "no flag": --limt would plan the whole
      // working set, --writ would be a silent dry-run.
      args.error = `unknown flag "${arg}"`;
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

/** The planner over the stores as they are: the same records, suggestions,
 *  entities, decisions and configuration `plan` reads. Returns null when the
 *  index or the section statistics have not been built yet. */
function computePlan(projectDir, index, config, decisions, options = {}) {
  const sections = options.sections !== undefined ? options.sections : readSections(projectDir);
  if (!index || !sections || !Array.isArray(sections.docs) || sections.docs.length === 0) return null;
  const canonical = index.filter((record) => !record.mirrorOf);
  const canonicalPaths = new Set(canonical.map((record) => record.path));
  const termMaps = new Map([...documentTermMaps(sections)].filter(([path]) => canonicalPaths.has(path)));
  const suggester = createSuggester(termMaps);
  return planWaves({
    records: index,
    suggestions: suggester.suggestAll(),
    decisions,
    entities: readEntities(projectDir)?.entities ?? [],
    candidates: options.candidates ?? 5,
    minScore: options.minScore ?? undefined,
    siblings: options.siblings === true,
    config,
    limit: options.limit ?? undefined,
    prefix: options.prefix ?? "",
  });
}

/** The plan payload's own size in bytes — the cost line of the wave. */
function planBytesOf(plan) {
  return plan ? Buffer.byteLength(JSON.stringify(plan), "utf8") : null;
}

/** Records the decisions handed in as JSON — the hash always comes from the
 *  index at record time (the post-apply hash, D2), never from the caller. */
function cmdRecord(projectDir, source, options = {}) {
  const config = readConfig(projectDir);
  // The hash comes from the index, so a diverging index would stamp a stale hash
  // and leave every woven document stale — the guard `plan` already has.
  const divergence = indexDivergence(projectDir, selectPaths(listMarkdownFiles(projectDir), config));
  if (divergence && !options.rebuild) {
    const counts = `${divergence.changed.length} changed, ${divergence.added.length} added, ${divergence.missing.length} removed`;
    if (options.json) {
      out(`${JSON.stringify({
        entries: 0,
        refused: "index-diverged",
        index: {
          changed: divergence.changed.length,
          added: divergence.added.length,
          missing: divergence.missing.length,
        },
      })}\n`);
    } else {
      out(`kb-weave record: the index diverges from the files (${counts}) — run build, then record (or pass --rebuild)\n`);
    }
    return;
  }
  if (divergence && options.rebuild) runKb(projectDir, ["build"]);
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
  if (options.fromApply === "-" && source === "-") {
    note("kb-weave: the decisions and the apply result cannot both come from stdin\n");
    process.exit(2);
  }
  const applied = options.fromApply ? applyResult(options.fromApply) : { edits: new Map(), reciprocal: new Map() };
  const incoming = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.entries) ? parsed.entries : [];
  const previous = readWeaveLedger(projectDir);
  // D8: a mirror and an excluded document are never judged and never written.
  const hashes = new Map(
    index
      .filter((record) => !record.mirrorOf && !isExcluded(record.path, config))
      .map((record) => [record.path, record.hash]),
  );
  // The ledger may not hold what the tool would refuse: an entry that carries a
  // finding is not merged, so the document stays in the working set instead of
  // leaving it with nothing written.
  const vocabulary = { docTypes: config.docTypes, statuses: config.statuses };
  const priorByPath = new Map(previous.entries.map((entry) => [entry.path, entry]));
  // D10: an entry that carries no candidate digest or plan size gets both from the
  // plan this record's judge would have read — computed once, lazily.
  let planDerived = false;
  let derivedPlan = null;
  let derivedPlanBytes = null;
  const plannedByPath = new Map();
  const ensurePlan = () => {
    if (planDerived) return;
    planDerived = true;
    derivedPlan = computePlan(projectDir, index, config, new Map(priorByPath));
    derivedPlanBytes = planBytesOf(derivedPlan);
    if (derivedPlan) {
      for (const batch of derivedPlan.batches || []) {
        for (const doc of batch.documents || []) plannedByPath.set(doc.path, doc);
      }
    }
  };
  const refused = [];
  const judged = [];
  for (const entry of incoming) {
    if (!entry || typeof entry !== "object") continue;
    const rawPath = String(entry.path ?? "");
    // The index key is the canonical spelling; a ./ or backslash or doubled-slash
    // spelling is a finding, never silently skipped or written.
    if (rawPath !== normalizePath(rawPath)) {
      refused.push({ path: rawPath, rules: ["not-canonical"] });
      continue;
    }
    const normalized = normalizeEntry(entry);
    const problems = entryFindings(normalized, vocabulary);
    if (problems.length) {
      refused.push({ path: rawPath, rules: problems.map((problem) => problem.rule) });
      continue;
    }
    // Canonicalize an accepted target through the index: split the fragment and
    // keep it as the anchor; an unresolved token stays raw.
    const accepted = (normalized.accepted || []).map((edge) => {
      const [token, fragment = ""] = String(edge.target ?? "").split("#");
      const resolved = resolveTarget(index, token);
      if (!resolved.path) return edge;
      const anchor = String(edge.anchor ?? "").trim() || fragment.trim();
      return { ...edge, target: resolved.path, ...(anchor ? { anchor } : {}) };
    });
    if (!normalized.candidateDigest || normalized.planBytes === null) ensurePlan();
    const prior = priorByPath.get(rawPath);
    const planned = plannedByPath.get(rawPath);
    const candidateDigest =
      normalized.candidateDigest || (planned && planned.candidateDigest) || (prior && prior.candidateDigest) || "";
    const sameState =
      prior &&
      prior.hash === hashes.get(rawPath) &&
      (!candidateDigest || !prior.candidateDigest || prior.candidateDigest === candidateDigest);
    const planBytes =
      normalized.planBytes !== null
        ? normalized.planBytes
        : sameState && Number.isInteger(prior.planBytes)
          ? prior.planBytes
          : derivedPlanBytes !== null
            ? derivedPlanBytes
            : prior && Number.isInteger(prior.planBytes)
              ? prior.planBytes
              : null;
    const base = { ...normalized, accepted, candidateDigest, planBytes };
    const written = applied.edits.get(rawPath);
    const back = applied.reciprocal.get(rawPath);
    const next = { ...base };
    if (written) next.bodyEdits = [...(normalized.bodyEdits || []), ...written];
    if (back) next.reciprocal = [...(normalized.reciprocal || []), ...back];
    judged.push(next);
  }
  const merged = mergeDecisions({ previous: previous.entries, incoming: judged, hashes, wave: options.wave ?? undefined });

  writeFileSync(weaveLedgerPath(projectDir), serializeLedger(merged.entries), { encoding: "utf8" });
  if (options.json) {
    out(
      `${JSON.stringify({
        entries: merged.entries.length,
        recorded: judged.length,
        skipped: merged.skipped,
        refused,
        wave: merged.wave,
        ...(previous.corrupt ? { previousLedger: "corrupt" } : {}),
      })}\n`,
    );
    return;
  }
  const lines = [`kb-weave record: ${judged.length} decision(s) recorded, ${merged.entries.length} in the ledger (wave ${merged.wave})`];
  if (merged.skipped.length) lines.push(`  skipped (not in the index): ${merged.skipped.join(", ")}`);
  for (const entry of refused) {
    lines.push(`  refused (a finding — not recorded): ${entry.path} — ${entry.rules.join(", ")}`);
  }
  if (previous.corrupt) lines.push("  the previous ledger was unreadable and was rebuilt");
  out(`${lines.join("\n")}\n`);
}

/** A decisions entry with the hash it was judged at — an input-only field: the
 *  ledger never stores it, `apply` only compares it with the index. The raw
 *  accepted edges ride along (not enumerable) so the write gate can still see an
 *  evidence reference normalization had to drop. */
function withJudged(entry) {
  const normalized = normalizeEntry(entry);
  normalized.judgedHash = String(entry?.judgedHash ?? "");
  Object.defineProperty(normalized, "rawAccepted", {
    value: Array.isArray(entry?.accepted) ? entry.accepted : [],
    enumerable: false,
  });
  return normalized;
}

/** The hrefs of a document's marked `## Related` region — the links the tool wrote. */
function relatedHrefs(content) {
  const lines = String(content ?? "").split(/\r?\n/);
  const inside = fencedLines(lines);
  const hrefs = [];
  let region = false;
  for (let i = 0; i < lines.length; i++) {
    if (inside[i]) continue;
    const line = lines[i].trim();
    if (line === RELATED_START) {
      region = true;
      continue;
    }
    if (line === RELATED_END) {
      region = false;
      continue;
    }
    if (!region) continue;
    // A destination wrapped in `<>` (a path holding a space or a bracket) is one
    // destination; the angle brackets are not part of the path.
    const match = /\[[^\]]*\]\((?:<([^>]*)>|([^)]*))\)/.exec(line);
    if (match) hrefs.push((match[1] !== undefined ? match[1] : match[2]).trim().split("#")[0].trim());
  }
  return hrefs.filter(Boolean);
}

/** The evidence reference the committed block carries under each edge, keyed by
 *  `<type>\0<target>\0<anchor>`. The index keeps no file reference (owner ruling
 *  3), so `ledger sync` reads the reference from the marked region itself. */
function relatedEvidenceOf(projectDir, path) {
  const lines = readDoc(projectDir, path).split(/\r?\n/);
  const inside = fencedLines(lines);
  const dir = posix.dirname(path);
  const byEdge = new Map();
  let region = false;
  let current = null;
  for (let i = 0; i < lines.length; i++) {
    if (inside[i]) continue;
    const line = lines[i].trim();
    if (line === RELATED_START) {
      region = true;
      current = null;
      continue;
    }
    if (line === RELATED_END) {
      region = false;
      current = null;
      continue;
    }
    if (!region) continue;
    const edge = /^- ([a-z_]+): \[[^\]]*\]\((?:<([^>]*)>|([^)]*))\)(?:\s+\u2014\s+(.*))?$/.exec(line);
    if (edge) {
      const [rawPath, fragment = ""] = (edge[2] !== undefined ? edge[2] : edge[3]).trim().split("#");
      const target = posix.join(dir, rawPath.trim());
      current = `${edge[1]}\u0000${target}\u0000${fragment.trim()}`;
      continue;
    }
    const evidence = /^- evidence:\s*(.+):(\d+)$/.exec(line);
    if (evidence && current) {
      byEdge.set(current, { path: evidence[1].trim(), line: Number(evidence[2]) });
    }
  }
  return byEdge;
}

/** What an `apply --write --json` result carries: the body edits by path (kinds and
 *  one-line summaries, never the edited text) and the reciprocal writes by source. */
function applyResult(fromApply) {
  const raw = fromApply === "-" ? readFileSync(0, "utf8") : readFileSync(fromApply, "utf8");
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    note(`kb-weave: the apply result is not valid JSON — ${error.message}\n`);
    process.exit(1);
  }
  // A dry-run result describes writes that never happened: recording it would put
  // bodyEdits and reciprocal writes into the ledger for documents left untouched.
  if (parsed?.dryRun === true) {
    const name = fromApply === "-" ? "stdin" : fromApply;
    note(`kb-weave: the apply result "${name}" is a dry-run — nothing was written, so it cannot be recorded\n`);
    process.exit(2);
  }
  const edits = new Map();
  for (const change of Array.isArray(parsed?.changes) ? parsed.changes : []) {
    const items = [];
    if (change.related) {
      const lines = Array.isArray(change.block) ? change.block.length : 0;
      items.push({ kind: "related-block", summary: `${change.related}, ${lines} line(s)` });
    }
    if (change.added && Object.keys(change.added).length) {
      items.push({ kind: "frontmatter", summary: Object.keys(change.added).sort().join(", ") });
    }
    if (items.length) edits.set(String(change.path ?? ""), items);
  }
  const reciprocal = new Map();
  for (const item of Array.isArray(parsed?.reciprocal) ? parsed.reciprocal : []) {
    const from = String(item.from ?? "");
    if (!from) continue;
    if (!reciprocal.has(from)) reciprocal.set(from, []);
    reciprocal.get(from).push({ to: String(item.path ?? ""), type: String(item.type ?? ""), reason: item.reason });
  }
  return { edits, reciprocal };
}

/** The decisions to apply: the file when one is given, else the ledger. The file
 *  is what makes the documented flow work — judge → apply → verify → record at
 *  the post-apply hash — since `record` comes after `apply`. */
function readDecisions(projectDir, source) {
  if (!source) {
    // Without a file the ledger is the source — and only its last wave: applying
    // the whole ledger would rewrite the Related block of every judged document.
    const ledger = readWeaveLedger(projectDir);
    const wave = highestWave(ledger.entries);
    return { entries: entriesOfWave(ledger.entries, wave).map((entry) => withJudged(entry)), corrupt: ledger.corrupt, wave };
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
  return { entries: incoming.map((entry) => withJudged(entry)), corrupt: false, wave: null };
}

/** Applies the accepted metadata and the marked Related block. Dry-run is the
 *  default: without `--write` it prints the diff and changes nothing. Every
 *  refusal is a finding — nothing is skipped in silence. */
function cmdApply(projectDir, options = {}, source) {
  const index = readIndex(projectDir);
  if (!index) {
    if (options.json) out(`${JSON.stringify({ changes: [], notIndexed: true })}\n`);
    else out("kb-weave: not indexed — run build\n");
    return;
  }
  const config = readConfig(projectDir);
  const decisions = readDecisions(projectDir, source);
  const byPath = new Map(index.map((record) => [record.path, record]));
  const resolve = (target) => {
    // A section-anchored target: `path#heading-anchor` — the anchor is checked below.
    const [token, fragment = ""] = String(target ?? "").split("#");
    const resolved = resolveTarget(index, token);
    if (!resolved.path) return null; // unknown or ambiguous — never guessed
    const record = byPath.get(resolved.path);
    if (!record) return null;
    // An excluded document is never read beyond its metadata, and no edge points at it.
    if (isExcluded(record.path, config)) return { path: record.path, id: "", title: record.title || "", excluded: true };
    const anchor = fragment.trim();
    if (anchor && !anchorsOf(resolved.path).has(anchor)) return { path: resolved.path, id: record.id || "", title: record.title || "", unknownAnchor: anchor };
    return { path: resolved.path, id: record.id || "", title: record.title || "", anchor };
  };
  /** The anchors a document's headings render as: a heading inside a fenced code
   *  block is code, not a heading. Read and parsed once per target per apply. */
  const anchorCache = new Map();
  const anchorsOf = (path) => {
    if (anchorCache.has(path)) return anchorCache.get(path);
    const anchors = new Set();
    const lines = readDoc(projectDir, path).split(/\r?\n/);
    const inside = fencedLines(lines);
    for (let i = 0; i < lines.length; i++) {
      if (inside[i]) continue;
      const match = /^#{1,6}\s+(.*)$/.exec(lines[i].trim());
      if (match) anchors.add(anchorSlug(match[1]));
    }
    anchorCache.set(path, anchors);
    return anchors;
  };
  const changes = [];
  const findings = [];
  const unjudged = [];
  const reciprocal = [];
  const sourcePlans = [];
  for (const entry of decisions.entries) {
    // Only a canonical document of the index is ever written: an unknown path, a
    // non-canonical spelling, a mirror and an excluded document stop here.
    const rawPath = String(entry.path ?? "");
    const path = normalizePath(rawPath);
    const record = byPath.get(path);
    if (rawPath !== path || !record || record.mirrorOf || isExcluded(path, config)) {
      findings.push({
        path: rawPath,
        rule: "not-canonical",
        field: "*",
        detail: "not a canonical document of the index (unknown, a non-canonical spelling, a mirror or excluded) — never written",
      });
      continue;
    }
    const judgedHash = String(entry.judgedHash ?? "");
    if (judgedHash && judgedHash !== record.hash && !options.force) {
      findings.push({
        path,
        rule: "stale-decision",
        field: "judgedHash",
        detail: `the document was judged at ${judgedHash.slice(0, 8)} and the index holds ${String(record.hash).slice(0, 8)} — the decisions are not applied (pass --force to apply anyway)`,
      });
      continue;
    }
    if (!judgedHash) unjudged.push(path);
    const abs = join(projectDir, ...path.split("/"));
    if (!existsSync(abs)) {
      findings.push({
        path,
        rule: "missing-document",
        field: "*",
        detail: "the document is not on disk — the decisions are not applied",
      });
      continue;
    }

    // The closed edge vocabulary, the field names and the owner's taxonomy are
    // checked before anything is written; a refused item becomes a finding.
    const problems = entryFindings(entry, { docTypes: config.docTypes, statuses: config.statuses });
    findings.push(...problems);
    const badFields = new Set();
    for (const problem of problems) {
      if (["field-name", "unapproved-taxonomy", "unknown-doc-type", "unknown-status"].includes(problem.rule)) {
        badFields.add(problem.field);
      }
    }
    const metadata = {};
    for (const [field, value] of Object.entries(entry.metadata ?? {})) {
      if (!badFields.has(field)) metadata[field] = value;
    }
    // An accepted edge that carries any finding is not written. The per-edge rule
    // is the same entryFindings applied above; the raw edges are checked too so a
    // dropped unsafe evidence reference still stops its edge.
    const markEdge = (edge) => `${String(edge?.target ?? "")}\u0000${String(edge?.type ?? "")}`;
    const blocked = new Set();
    for (const edge of entry.accepted ?? []) {
      if (edgeFindings(edge, { path }).length) blocked.add(markEdge(edge));
    }
    for (const edge of entry.rawAccepted ?? []) {
      if (edgeFindings(edge, { path }).length) blocked.add(markEdge(edge));
    }
    const accepted = [];
    for (const edge of entry.accepted ?? []) {
      if (blocked.has(markEdge(edge))) continue;
      // A stored anchor is resolved the same way as a target fragment.
      const [targetToken, targetFragment = ""] = String(edge.target ?? "").split("#");
      const anchorWanted = String(edge.anchor ?? "").trim() || targetFragment.trim();
      const where = resolve(anchorWanted ? `${targetToken}#${anchorWanted}` : targetToken);
      if (!where) {
        findings.push({
          path,
          rule: "unresolved-target",
          field: edge.target,
          detail: "the target names no document of the index, or several — the edge is not written",
        });
        continue;
      }
      if (where.unknownAnchor) {
        findings.push({
          path,
          rule: "unknown-anchor",
          field: edge.target,
          detail: `the target document has no heading that renders as "#${where.unknownAnchor}" — the edge is not written`,
        });
        continue;
      }
      if (where.excluded) {
        findings.push({
          path,
          rule: "excluded-target",
          field: edge.target,
          detail: "the target is an excluded document — its body is never read and no edge points at it",
        });
        continue;
      }
      accepted.push({ ...edge, target: where.path, ...(where.anchor ? { anchor: where.anchor } : {}) });
    }

    const hasMetadata = Object.keys(metadata).length > 0;
    const hasEdges = accepted.length > 0;
    if (!hasMetadata && !hasEdges) continue;
    let content = readDoc(projectDir, path);
    let changed = false;
    let added = null;
    let relatedAction = null;
    let blockLines = null;
    if (hasMetadata) {
      const result = applyMetadata(content, metadata, { path });
      findings.push(...result.findings);
      if (result.changed) {
        content = result.content;
        changed = true;
        added = result.added;
      }
    }
    if (hasEdges) {
      const block = renderRelatedBlock(accepted, resolve, path);
      const result = applyRelatedBlock(content, block, { path });
      findings.push(...result.findings);
      // Nothing is deleted silently: a block that would drop a committed line
      // stops the document, and the owner decides.
      if (result.removed.length) {
        for (const line of result.removed) {
          findings.push({
            path,
            rule: "removed-edge",
            field: line,
            detail: "the new block drops this line — the document is not written",
          });
        }
        continue;
      }
      if (result.changed) {
        content = result.content;
        changed = true;
        relatedAction = result.action;
        blockLines = block.split(/\r?\n/);
      }
      // The reciprocal side of a symmetric edge follows the write that happened:
      // a refused block writes nothing anywhere.
      if (!result.findings.length) {
        for (const edge of accepted) {
          if (!SYMMETRIC_RELATION_FIELDS.includes(edge.type) || edge.target === path) continue;
          const targetRecord = byPath.get(edge.target);
          if (!targetRecord || targetRecord.mirrorOf || isExcluded(edge.target, config)) continue;
          const item = {
            path: edge.target,
            from: path,
            type: edge.type,
            reason: edge.reason,
            // The reciprocal side carries the evidence and the anchor with it:
            // a symmetric edge is written on both documents, and neither side
            // may lose the reference that lets a reader re-check the judgement.
            ...(edge.evidence ? { evidence: edge.evidence } : {}),
            ...(edge.anchor ? { anchor: edge.anchor } : {}),
          };
          reciprocal.push(item);
        }
      }
    }
    if (!changed) continue;
    const change = {
      path,
      ...(added ? { added } : {}),
      ...(relatedAction ? { related: relatedAction } : {}),
      ...(blockLines ? { block: blockLines } : {}),
    };
    sourcePlans.push({ change, path, content, abs });
  }

  // Every write is computed before the first byte lands: a reciprocal target
  // that refuses stops the pair, so the source is never left written alone.
  const contents = new Map(sourcePlans.map((plan) => [plan.path, plan.content]));
  const refusedSources = new Map();
  const reciprocalChanges = [];
  const writtenReciprocal = [];
  for (const item of reciprocal) {
    const abs = join(projectDir, ...item.path.split("/"));
    if (!existsSync(abs)) {
      findings.push({ path: item.path, rule: "missing-document", field: "*", detail: "the reciprocal target is not on disk — nothing is written" });
      refusedSources.set(item.from, { target: item.path, rules: ["missing-document"] });
      continue;
    }
    const content = contents.has(item.path) ? contents.get(item.path) : readDoc(projectDir, item.path);
    // One rendered edge line with its evidence lines, appended to the target's
    // existing region — the rest of the region (anchored edges, prose) is never
    // re-rendered.
    const rendered = renderRelatedBlock(
      [
        {
          target: item.from,
          type: item.type,
          reason: item.reason,
          ...(item.evidence ? { evidence: item.evidence } : {}),
          ...(item.anchor ? { anchor: item.anchor } : {}),
        },
      ],
      resolve,
      item.path,
    );
    const edgeLines = rendered
      .split(/\r?\n/)
      .filter((line) => /^- [a-z_]+: \[/.test(line) || /^\s+- evidence: /.test(line));
    const result = appendRelatedLine(content, edgeLines, { path: item.path });
    findings.push(...result.findings);
    if (result.findings.length) {
      refusedSources.set(item.from, { target: item.path, rules: [...new Set(result.findings.map((finding) => finding.rule))] });
      continue;
    }
    writtenReciprocal.push(item);
    if (!result.changed) continue;
    contents.set(item.path, result.content);
    reciprocalChanges.push({ path: item.path, related: result.action, block: edgeLines, reciprocal: true });
  }
  const refusedPaths = new Set(refusedSources.keys());
  for (const plan of sourcePlans) {
    if (refusedPaths.has(plan.path)) {
      const refusal = refusedSources.get(plan.path);
      findings.push({
        path: plan.path,
        rule: "reciprocal-refused",
        field: refusal.target,
        detail: `the reciprocal write to ${refusal.target} refused (${refusal.rules.join(", ")}) — the source document is not written either`,
      });
      contents.delete(plan.path);
      continue;
    }
    changes.push(plan.change);
  }
  for (const change of reciprocalChanges) {
    if (refusedPaths.has(change.path)) continue;
    changes.push(change);
  }
  if (options.write) {
    for (const [changedPath, content] of contents) {
      if (!changes.some((change) => change.path === changedPath)) continue;
      writeFileSync(join(projectDir, ...changedPath.split("/")), content, { encoding: "utf8" });
    }
  }

  if (options.json) {
    out(
      `${JSON.stringify({
        changes,
        findings,
        written: options.write ? changes.length : 0,
        dryRun: !options.write,
        wave: decisions.wave ?? null,
        reciprocal: writtenReciprocal,
        ...(findings.some((finding) => finding.rule === "unapproved-taxonomy") ? { taxonomy: "not configured" } : {}),
        ...(unjudged.length ? { unjudged } : {}),
        ...(decisions.corrupt ? { ledger: "corrupt" } : {}),
      })}\n`,
    );
    return;
  }
  const lines = [];
  if (Number.isInteger(decisions.wave)) lines.push(`kb-weave apply: the ledger's wave ${decisions.wave}`);
  if (decisions.corrupt) lines.push("kb-weave: the decision ledger is unreadable — no metadata read");
  if (!changes.length && !findings.length) lines.push("kb-weave apply: nothing to apply");
  for (const change of changes) {
    lines.push(change.path);
    if (change.added) {
      for (const field of Object.keys(change.added).sort()) {
        lines.push(`  + ${field}: ${JSON.stringify(change.added[field])}`);
      }
    }
    if (change.related) lines.push(`  + related block (${change.related})`);
    for (const line of change.block || []) lines.push(`      ${line}`);
  }
  for (const finding of findings) {
    lines.push(`  ! ${finding.path} — ${finding.rule}: ${finding.detail}`);
  }
  if (findings.some((finding) => finding.rule === "unapproved-taxonomy")) {
    lines.push("  ! taxonomy not configured — no doc-type/status written; the wave may still run");
  }
  if (unjudged.length) {
    lines.push(`  ! no judgedHash on ${unjudged.length} decision(s) — applied without the staleness check: ${unjudged.slice(0, 5).join(", ")}`);
  }
  if (writtenReciprocal.length) {
    lines.push(`  reciprocal: ${writtenReciprocal.length} document(s) outside the batch receive the other side of a symmetric edge`);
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
    windowsHide: true,
  });
  if (result.error || result.status !== 0) {
    throw new Error(`kb.mjs ${args.join(" ")} failed: ${(result.stderr || result.error?.message || "").trim()}`);
  }
  return result.stdout;
}

/** The `git diff` of the wave's files — the before/after quotes of the report.
 *  A directory without git answers with empty diff; the report simply has no
 *  quotes. */
/** The paths of the wave git sees as changed against HEAD — staged and unstaged. */
function gitChangedPaths(projectDir, paths) {
  if (!paths.length) return [];
  const result = spawnSync("git", ["diff", "--name-only", "HEAD", "--", ...paths], { cwd: projectDir, encoding: "utf8", windowsHide: true });
  if (result.error || result.status !== 0) return [];
  return result.stdout.split("\n").map((line) => line.trim()).filter(Boolean);
}

function waveDiff(projectDir, paths) {
  if (!paths.length) return "";
  // Against HEAD, not the index: a staged wave must still be quoted, and a
  // repository without commits answers with no diff instead of an error.
  const result = spawnSync(
    "git",
    ["diff", "--no-color", "-U0", "HEAD", "--", ...paths],
    { cwd: projectDir, encoding: "utf8", maxBuffer: 16 * 1024 * 1024, windowsHide: true },
  );
  if (result.error || result.status !== 0) return "";
  return result.stdout || "";
}

/** Verifies a wave (D10): build → pass → audit → coverage → lint, then the
 *  report. Writes no document — only the store the commands own; `--out` writes
 *  the wave report to the named file. */
function cmdVerify(projectDir, options = {}) {
  runKb(projectDir, ["build"]);
  runKb(projectDir, ["pass"]);
  const audit = JSON.parse(runKb(projectDir, ["audit", "--json"]));
  const coverage = JSON.parse(runKb(projectDir, ["coverage", "--json"]));
  const lint = JSON.parse(runKb(projectDir, ["lint", "--json"]));

  const ledger = readWeaveLedger(projectDir);
  const waveNumber = Number.isInteger(options.wave) ? options.wave : highestWave(ledger.entries);
  const scoped = entriesOfWave(ledger.entries, waveNumber);
  const wave = {
    current: waveNumber,
    total: ledger.entries.length,
    waves: new Set(ledger.entries.map((entry) => (Number.isInteger(entry.wave) ? entry.wave : 0))).size,
  };
  const ledgerEdited = scoped.filter((entry) => (entry.bodyEdits || []).length).map((entry) => entry.path);
  // Documents written outside the batch by a reciprocal symmetric edge are the
  // wave's too: they enter the diff and the wave's own broken-link check.
  const reciprocalDocuments = [...new Set(
    scoped.flatMap((entry) => (entry.reciprocal || []).map((item) => String(item.to ?? "").trim()).filter(Boolean)),
  )].sort();
  const wavePaths = [...new Set([...scoped.map((entry) => entry.path), ...reciprocalDocuments])];
  const editedPaths = [...new Set([...ledgerEdited, ...reciprocalDocuments, ...gitChangedPaths(projectDir, wavePaths)])];
  const diff = waveDiff(projectDir, editedPaths);

  const records = readIndex(projectDir) || [];
  const config = readConfig(projectDir);
  const recordByPath = new Map(records.map((record) => [record.path, record]));
  // A path verify reads must be a canonical, non-mirror, non-excluded record of
  // the index — never a traversal, a mirror or an excluded body.
  const canonicalRecord = (path) => {
    const text = String(path ?? "");
    const record = recordByPath.get(text);
    return record && !record.mirrorOf && !isExcluded(record.path, config) ? record : null;
  };
  const verifyFindings = [];
  for (const entry of scoped) {
    for (const problem of entryFindings(entry, { docTypes: config.docTypes, statuses: config.statuses })) {
      if (problem.rule === "unsafe-evidence") verifyFindings.push(problem);
    }
  }
  // The wave's own broken edges: a link inside the marked `## Related` region of a
  // document this wave wrote that no longer resolves. Everything else the audit
  // reports is the corpus's baseline, not this wave's verdict.
  const waveLinks = new Set();
  for (const path of wavePaths) {
    if (!canonicalRecord(path)) {
      verifyFindings.push({
        path,
        rule: "not-canonical",
        field: "*",
        detail: "the wave link is read only from a canonical, non-mirror, non-excluded document of the index — not read",
      });
      continue;
    }
    const dir = posix.dirname(path) === "." ? "" : posix.dirname(path);
    for (const href of relatedHrefs(readDoc(projectDir, path))) {
      waveLinks.add(`${path}\u0000${posix.join(dir, href)}`);
    }
  }
  // The web the ledger describes, and the wave's own numbers: the same union the
  // read commands use — the committed blocks (which carry the reciprocal side a
  // symmetric edge wrote outside the batch) plus the ledger's decisions over them.
  const resolveEdge = (token) => resolveTarget(records, token).path || null;
  const edgeList = webEdges({ records, entries: ledger.entries, resolve: resolveEdge });
  const edgesByType = {};
  for (const edge of edgeList) edgesByType[edge.type] = (edgesByType[edge.type] || 0) + 1;
  const mark = (from, to, type) => `${from}\u0000${to}\u0000${type}`;
  const written = new Set(edgeList.map((edge) => mark(edge.from, edge.to, edge.type)));
  const symmetric = edgeList.filter((edge) => SYMMETRIC_RELATION_FIELDS.includes(edge.type));
  const reciprocal = symmetric.filter((edge) => written.has(mark(edge.to, edge.from, edge.type))).length;
  const parent = new Map();
  const find = (node) => {
    let root = node;
    while (parent.get(root) !== root) root = parent.get(root);
    return root;
  };
  for (const edge of edgeList) {
    for (const node of [edge.from, edge.to]) if (!parent.has(node)) parent.set(node, node);
    const a = find(edge.from);
    const b = find(edge.to);
    if (a !== b) parent.set(a, b);
  }
  // Hubs by provenance: a protocol edge does not make a hub, an explicit or
  // identifier edge does.
  const hubCounts = new Map();
  for (const edge of edgeList) {
    if (edge.provenance !== "explicit" && edge.provenance !== "identifier") continue;
    hubCounts.set(edge.to, (hubCounts.get(edge.to) || 0) + 1);
  }
  const hubs = [...hubCounts.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(0, 3)
    .map(([path, count]) => ({ path, count }));
  // The edges of the wave without a provenance or an evidence reference, and the
  // references the report quotes from the file — never stored in the ledger.
  const thin = [];
  const evidence = [];
  for (const entry of scoped) {
    for (const edge of entry.accepted || []) {
      const missing = [!edge.provenance && "provenance", !edge.evidence && "evidence"].filter(Boolean).join(", ");
      if (missing) thin.push({ path: entry.path, target: edge.target, type: edge.type, missing });
      if (!edge.evidence) continue;
      const evidencePath = String(edge.evidence.path ?? "");
      const safe = isSafeEvidencePath(evidencePath);
      const record = safe ? canonicalRecord(evidencePath) : null;
      if (!record || record.path !== evidencePath) {
        verifyFindings.push({
          path: entry.path,
          rule: "unsafe-evidence",
          field: edge.target,
          detail: safe
            ? `the evidence reference "${evidencePath}" is not a canonical, non-mirror, non-excluded document of the index — not read`
            : `the evidence reference "${evidencePath}" is not a safe single-line relative path — not read`,
        });
        continue;
      }
      const line = readDoc(projectDir, record.path).split(/\r?\n/)[edge.evidence.line - 1] ?? "";
      evidence.push({
        path: entry.path,
        target: edge.target,
        type: edge.type,
        reference: `${evidencePath}:${edge.evidence.line}`,
        quote: line.trim(),
      });
    }
  }
  const network = {
    hubs,
    judged: ledger.entries.length,
    canonical: audit.canonicalDocuments ?? 0,
    documentsWithEdges: new Set(edgeList.map((edge) => edge.from)).size,
    edgesByType,
    symmetric: symmetric.length,
    reciprocal,
    orphans: Array.isArray(audit.orphans) ? audit.orphans.length : 0,
    components: new Set([...parent.keys()].map((node) => find(node))).size,
  };
  const accepted = scoped.reduce((total, entry) => total + (entry.accepted || []).length, 0);
  const rejected = scoped.reduce((total, entry) => total + (entry.rejected || []).length, 0);
  const classes = {};
  for (const entry of scoped) {
    for (const item of entry.rejected || []) {
      const name = String(item.class || "other");
      classes[name] = (classes[name] || 0) + 1;
    }
  }
  const measurement = {
    accepted,
    rejected,
    candidates: accepted + rejected,
    classes,
    planBytes: scoped.map((entry) => entry.planBytes).find((value) => Number.isInteger(value)) ?? null,
  };
  const allBroken = Array.isArray(audit.brokenLinks) ? audit.brokenLinks : [];
  const isWaveLink = (item) => waveLinks.has(`${item.path}\u0000${item.target}`);
  const waveBrokenLinks = allBroken.filter(isWaveLink);
  const baselineBrokenLinks = allBroken.filter((item) => !isWaveLink(item));
  const skipped = {
    mirrors: records.filter((record) => record.mirrorOf).length,
    excluded: records.filter((record) => isExcluded(record.path, config)).length,
  };
  const verdict = waveVerdict({ coverage, audit, lint, waveBrokenLinks });

  if (options.json) {
    out(
      `${JSON.stringify({
        verdict: verdict.verdict,
        reason: verdict.reason,
        coverage,
        audit: {
          documents: audit.documents,
          canonicalDocuments: audit.canonicalDocuments,
          mirrorDocuments: audit.mirrorDocuments,
          excludedDocuments: audit.excludedDocuments,
          brokenLinks: audit.brokenLinks,
          waveBrokenLinks,
          baselineBrokenLinks,
          network,
          measurement,
          thin,
          evidence,
          verifyFindings,
          reciprocalDocuments,
          orphans: audit.orphans.length,
          weakOrphans: audit.weakOrphans.length,
          closureCandidates: audit.closureCandidates.length,
        },
        reciprocalDocuments,
        lint: { findings: lint.findings.length },
        skipped,
        wave,
        ledger: { documents: scoped.length, total: ledger.entries.length, corrupt: ledger.corrupt },
        ...(ledger.corrupt ? { ledgerCorrupt: true } : {}),
      })}\n`,
    );
    return;
  }

  const report = renderWeaveReport({
      ledgerEntries: scoped,
      audit,
      coverage,
      lint,
      diff,
      diffAvailable: diff !== "",
      skipped,
      wave,
      waveBrokenLinks,
      baselineBrokenLinks,
      network,
      measurement,
      thin,
      evidence,
      reciprocalDocuments,
      verifyFindings,
    });
  // The wave's review surface as a file beside the wave commit — an explicit path,
  // never a default.
  if (options.out) {
    writeFileSync(options.out, report, { encoding: "utf8" });
    out("kb-weave verify: the wave report written to " + options.out + "\n");
    return;
  }
  out(report);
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

/** The woven web: the index's marked regions and the ledger's decisions over them. */
function webOf(projectDir) {
  const index = readIndex(projectDir);
  if (!index) return null;
  const ledger = readWeaveLedger(projectDir);
  const resolve = (token) => resolveTarget(index, token).path || null;
  return { index, ledger, edges: webEdges({ records: index, entries: ledger.entries, resolve }) };
}

/** A document argument resolved against the index, or exit with the candidates. */
function targetOrExit(index, arg) {
  const resolved = resolveTarget(index, arg);
  if (resolved.path) return resolved.path;
  if (resolved.error === "ambiguous") {
    note(`kb-weave: "${resolved.value}" matches several documents:\n`);
    for (const candidate of resolved.candidates) note(`  ${candidate}\n`);
  } else note(`kb-weave: no document for "${resolved.value}"\n`);
  process.exit(1);
}

/** `weave neighbors <path> [--type <t>]` — the typed edges of a document, both ways. */
function cmdNeighbors(projectDir, arg, options = {}) {
  const web = webOf(projectDir);
  if (!web) {
    out("kb-weave: not indexed — run build\n");
    return;
  }
  const path = targetOrExit(web.index, arg);
  const list = neighborsOf(path, web.edges, { type: options.type });
  if (options.json) {
    out(`${JSON.stringify({ path, neighbors: list })}\n`);
    return;
  }
  const lines = [`${path} — ${list.length} typed edge(s)`];
  for (const edge of list) {
    const arrow = edge.dir === "out" ? "→" : "←";
    const other = edge.dir === "out" ? edge.to : edge.from;
    lines.push(`  ${arrow} ${edge.type}: ${other}${edge.reason ? ` — ${edge.reason}` : ""}`);
  }
  if (!list.length) lines.push("  (no typed edges)");
  out(`${lines.join("\n")}\n`);
}

/** `weave explain <a> <b>` — the cheapest chain of typed edges between two documents. */
function cmdExplain(projectDir, argA, argB, options = {}) {
  const web = webOf(projectDir);
  if (!web) {
    out("kb-weave: not indexed — run build\n");
    return;
  }
  const from = targetOrExit(web.index, argA);
  const to = targetOrExit(web.index, argB);
  const steps = explain(from, to, web.edges);
  if (options.json) {
    out(`${JSON.stringify({ from, to, steps, hops: steps ? steps.length : null })}\n`);
    return;
  }
  if (!steps) {
    out(`kb-weave: no chain of typed edges between ${from} and ${to}\n`);
    return;
  }
  const lines = [from];
  for (const step of steps) {
    const arrow = step.direction === "out" ? "→" : "←";
    lines.push(`  ${arrow} ${step.type}: ${step.to}${step.reason ? ` — ${step.reason}` : ""}`);
  }
  lines.push(`${steps.length} hop(s)`);
  out(`${lines.join("\n")}\n`);
}

/** `weave context <path|id> [--depth <n>]` — the neighbourhood of a document as a tree. */
function cmdContext(projectDir, arg, options = {}) {
  const web = webOf(projectDir);
  if (!web) {
    out("kb-weave: not indexed — run build\n");
    return;
  }
  const path = targetOrExit(web.index, arg);
  const tree = contextOf(path, web.edges, { depth: options.depth ?? 2 });
  if (options.json) {
    out(`${JSON.stringify(tree)}\n`);
    return;
  }
  const lines = [];
  const walk = (node, indent) => {
    lines.push(`${indent}${node.path}`);
    for (const edge of node.edges) lines.push(`${indent}  → ${edge.type}: ${edge.path}${edge.reason ? ` — ${edge.reason}` : ""}`);
    for (const child of node.children || []) walk(child, `${indent}  `);
  };
  walk(tree, "");
  out(`${lines.join("\n")}\n`);
}

/** `weave ledger export|import <file>` and `weave ledger sync` — the portable memory. */
function cmdLedger(projectDir, action, target, options = {}) {
  const ledgerPath = weaveLedgerPath(projectDir);
  const previous = readWeaveLedger(projectDir);
  if (action === "export") {
    if (!target) {
      note("kb-weave: ledger export needs a destination file\n");
      process.exit(2);
    }
    // The destination is always explicit: an export is a committed artifact, never a default.
    writeFileSync(target, serializeLedger(previous.entries), { encoding: "utf8" });
    out(`kb-weave ledger export: ${previous.entries.length} entr(ies) written to ${target}\n`);
    return;
  }
  if (action === "import") {
    if (!target) {
      note("kb-weave: ledger import needs a file\n");
      process.exit(2);
    }
    let parsed;
    try {
      parsed = parseLedger(readFileSync(target, "utf8"));
    } catch (error) {
      note(`kb-weave: the export file cannot be read — ${error.message}\n`);
      process.exit(1);
    }
    if (parsed.corrupt) {
      out("kb-weave: the export file is not a weave ledger — nothing imported\n");
      return;
    }
    const index = readIndex(projectDir) || [];
    const current = new Map(index.map((record) => [record.path, record.hash]));
    const byPath = new Map(previous.entries.map((entry) => [entry.path, entry]));
    let imported = 0;
    for (const entry of parsed.entries) {
      const local = byPath.get(entry.path);
      // A local decision at the index's current hash is authoritative; nothing is deleted.
      if (local && local.hash && local.hash === current.get(entry.path)) continue;
      byPath.set(entry.path, normalizeEntry(entry));
      imported++;
    }
    writeFileSync(ledgerPath, serializeLedger([...byPath.values()]), { encoding: "utf8" });
    out(`kb-weave ledger import: ${imported} entr(ies) imported, ${byPath.size} in the ledger\n`);
    return;
  }
  if (action === "sync") {
    const index = readIndex(projectDir);
    if (!index) {
      out("kb-weave: not indexed — run build\n");
      return;
    }
    const config = readConfig(projectDir);
    const byPath = new Map(previous.entries.map((entry) => [entry.path, entry]));
    let rebuilt = 0;
    for (const record of index) {
      if (record.mirrorOf || isExcluded(record.path, config)) continue;
      const edges = record.weaveEdges || [];
      const local = byPath.get(record.path);
      // The committed block is the truth: a previous entry whose block no longer
      // holds an edge keeps no stale accepted edge.
      if (!edges.length) {
        if (local && (local.accepted || []).length) {
          byPath.set(record.path, normalizeEntry({ ...local, hash: record.hash, accepted: [] }));
        }
        continue;
      }
      // The evidence reference the committed block carries under each edge: the
      // index keeps no file reference (owner ruling 3), so sync reads the block.
      const evidenceByEdge = relatedEvidenceOf(projectDir, record.path);
      const accepted = edges.map((edge) => {
        const evidence = evidenceByEdge.get(`${edge.type}\u0000${edge.target}\u0000${String(edge.anchor ?? "")}`);
        return {
          target: edge.target,
          type: edge.type,
          reason: edge.reason,
          ...(edge.anchor ? { anchor: edge.anchor } : {}),
          ...(evidence ? { evidence } : {}),
        };
      });
      // A local entry at the same hash keeps its rejections and its wave.
      if (local && local.hash === record.hash) {
        byPath.set(record.path, normalizeEntry({ ...local, accepted }));
      } else {
        byPath.set(record.path, normalizeEntry({ path: record.path, hash: record.hash, accepted }));
        rebuilt++;
      }
    }
    writeFileSync(ledgerPath, serializeLedger([...byPath.values()]), { encoding: "utf8" });
    out(`kb-weave ledger sync: ${rebuilt} entr(ies) rebuilt from the Related blocks, ${byPath.size} in the ledger\n`);
    return;
  }
  note(`kb-weave: unknown ledger action "${action ?? ""}" — export, import or sync\n`);
  process.exit(2);
}

/** The short commit of the project, or "" when git cannot answer. */
function headCommit(projectDir) {
  const result = spawnSync("git", ["rev-parse", "--short", "HEAD"], { cwd: projectDir, encoding: "utf8", windowsHide: true });
  return result.error || result.status !== 0 ? "" : String(result.stdout || "").trim();
}

/** `weave graph` — the model as JSON, or the human view as one self-contained page. */
function cmdGraph(projectDir, options = {}) {
  const web = webOf(projectDir);
  if (!web) {
    out("kb-weave: not indexed — run build\n");
    return;
  }
  const mode = options.ego ? "ego" : options.wave === null || options.wave === undefined ? "corpus" : "wave";
  const seed = options.ego ? targetOrExit(web.index, options.ego) : "";
  const waveEntries = mode === "wave" ? entriesOfWave(web.ledger.entries, options.wave) : [];
  const rejections = waveEntries.flatMap((entry) =>
    (entry.rejected || []).map((item) => ({ path: entry.path, target: item.target, reason: item.reason })),
  );
  // The corpus page is a committed artifact with a configured path and must render
  // byte-identically, so it carries no stamp; the wave page is written once, beside
  // the wave report, stamped with its wave and the commit it was rendered at.
  const destination = options.out || (mode === "corpus" ? readConfig(projectDir).knowledgeGraph : null);
  if (options.html && !destination) {
    note("kb-weave: graph --html needs --out for this mode\n");
    process.exit(2);
  }
  const projectRoot = resolve(projectDir);
  // --out writes exactly where the caller named; a configured knowledgeGraph is
  // project-relative and must resolve inside the project root.
  const destinationPath = destination
    ? (options.out ? resolve(String(options.out)) : resolve(projectRoot, String(destination)))
    : null;
  if (options.html && !options.out && destinationPath) {
    const rel = relative(projectRoot, destinationPath);
    if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) {
      note(`kb-weave: configured knowledgeGraph "${destination}" resolves outside the project — refused\n`);
      process.exit(2);
    }
  }
  // The hrefs are relative to the page's own directory: for a page inside the
  // project its directory relative to the root, and for a page outside the
  // project the prefix that walks from the page's directory to the project root.
  let baseDir = "";
  let hrefPrefix = "";
  if (destinationPath) {
    const rel = relative(projectRoot, destinationPath);
    if (rel !== "" && !rel.startsWith("..") && !isAbsolute(rel)) {
      const dir = posix.dirname(rel.replace(/\\/g, "/"));
      baseDir = dir === "." ? "" : dir;
    } else {
      const pageDir = posix.normalize(dirname(destinationPath).replace(/\\/g, "/"));
      const rootPosix = posix.normalize(projectRoot.replace(/\\/g, "/"));
      const prefix = posix.relative(pageDir, rootPosix);
      hrefPrefix = prefix === "." ? "" : prefix;
    }
  }
  const model = graphModel({
    edges: web.edges,
    faces: new Map(web.index.map((record) => [record.path, record])),
    mode,
    seed,
    depth: options.depth ?? 2,
    wave: options.wave ?? null,
    rejections,
    baseDir,
    hrefPrefix,
    stamp: mode === "wave" ? { wave: options.wave ?? null, commit: headCommit(projectDir) } : {},
  });
  if (options.json) {
    out(`${JSON.stringify(model)}\n`);
    return;
  }
  if (!options.html) {
    out(`kb-weave graph: mode ${mode}, ${model.nodes.length} document(s), ${model.edges.length} edge(s), ${model.rejections.length} rejection(s)\n`);
    return;
  }
  mkdirSync(dirname(destinationPath), { recursive: true });
  writeFileSync(destinationPath, renderGraphHtml(model, { title: `kb-weave — ${mode}` }), { encoding: "utf8" });
  out(`kb-weave graph: ${model.nodes.length} document(s), ${model.edges.length} edge(s) written to ${destination}\n`);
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

  const plan = computePlan(projectDir, index, config, decisionsMap(projectDir), {
    candidates: options.candidates,
    minScore: options.minScore,
    siblings: options.siblings === true,
    limit: options.limit,
    prefix: options.prefix,
    sections,
  });
  if (!plan) {
    if (options.json) out(`${JSON.stringify({ batches: [], notIndexed: true })}\n`);
    else out(notIndexed);
    return;
  }

  if (options.json) {
    // The plan payload's own size is the input the judge reads — the cost line of the wave.
    const payload = JSON.stringify(plan);
    out(`${JSON.stringify({ ...plan, cost: { planBytes: Buffer.byteLength(payload, "utf8") } })}\n`);
    return;
  }
  const lines = [`kb-weave plan: ${plan.documents} documents in ${plan.batches.length} batch(es)`];
  if (plan.total > plan.documents) lines.push(`  (--limit ${plan.documents} of ${plan.total} in the working set)`);
  for (const batch of plan.batches) {
    lines.push(`batch ${batch.index} (${batch.documents.length} documents)`);
    for (const doc of batch.documents) {
      const short = doc.hash ? ` ${String(doc.hash).slice(0, 8)}` : "";
      const why = doc.reopen && doc.reopen !== "never-judged" ? ` (${doc.reopen})` : "";
      const judged = doc.previous
        ? `, judged in wave ${doc.previous.wave ?? 0} (${doc.previous.accepted.length} accepted, ${doc.previous.rejected.length} rejected)`
        : "";
      const inbound = doc.inbound ? doc.inbound.links.length + doc.inbound.refs.length + doc.inbound.ledger.length : 0;
      lines.push(`  ${doc.path} [${doc.priority}]${short} — ${doc.candidates.length} candidate(s)${why}${judged}${inbound ? `, ← ${inbound} inbound` : ""}`);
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
        "usage: node weave.mjs plan [--prefix <dir>] [--limit <n>] [--candidates <n>] [--min-score <n>] [--siblings] [--project <dir>] [--json]\n" +
        "       node weave.mjs record <decisions.json|-> [--wave <n>] [--rebuild] [--from-apply <file>] [--project <dir>] [--json]\n" +
        "       node weave.mjs decisions [--project <dir>] [--json]\n" +
        "       node weave.mjs apply [<decisions.json|->] [--write] [--force] [--project <dir>] [--json]\n" +
        "       node weave.mjs verify [--wave <n>] [--out <file>] [--project <dir>] [--json]\n" +
        "       node weave.mjs neighbors <path|id> [--type <t>] [--project <dir>] [--json]\n" +
        "       node weave.mjs explain <a> <b> [--project <dir>] [--json]\n" +
        "       node weave.mjs context <path|id> [--depth <n>] [--project <dir>] [--json]\n" +
        "       node weave.mjs ledger export|import <file> · ledger sync [--project <dir>] [--json]\n" +
        "       node weave.mjs graph [--ego <path>] [--depth <n>] [--wave <n>] [--html] [--out <file>] [--project <dir>] [--json]\n",
    );
    return;
  }
  const command = args._[0];
  const positional = args._.slice(1);
  const takes = { record: 1, apply: 1, neighbors: 1, explain: 2, context: 1, ledger: 2 }[command] ?? 0;
  if (positional.length > takes) {
    note(`kb-weave: ${command} takes ${takes} argument(s), got ${positional.length}\n`);
    process.exit(2);
  }
  switch (command) {
    case "plan":
      cmdPlan(args.project, { json: args.json, limit: args.limit, prefix: args.prefix, candidates: args.candidates, minScore: args.minScore, siblings: args.siblings });
      break;
    case "ledger":
      cmdLedger(args.project, positional[0], positional[1], { json: args.json });
      break;
    case "graph":
      cmdGraph(args.project, { json: args.json, html: args.html, out: args.out, ego: args.ego, depth: args.depth, wave: args.wave });
      break;
    case "neighbors":
      if (!positional[0]) {
        note("kb-weave: neighbors needs a document\n");
        process.exit(2);
      }
      cmdNeighbors(args.project, positional[0], { json: args.json, type: args.type });
      break;
    case "explain":
      if (positional.length < 2) {
        note("kb-weave: explain needs two documents\n");
        process.exit(2);
      }
      cmdExplain(args.project, positional[0], positional[1], { json: args.json });
      break;
    case "context":
      if (!positional[0]) {
        note("kb-weave: context needs a document\n");
        process.exit(2);
      }
      cmdContext(args.project, positional[0], { json: args.json, depth: args.depth });
      break;
    case "record":
      cmdRecord(args.project, positional[0], { json: args.json, wave: args.wave, rebuild: args.rebuild, fromApply: args.fromApply });
      break;
    case "decisions":
      cmdDecisions(args.project, { json: args.json });
      break;
    case "apply":
      cmdApply(args.project, { json: args.json, write: args.write, force: args.force }, positional[0]);
      break;
    case "verify":
      cmdVerify(args.project, { json: args.json, wave: args.wave, out: args.out });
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
