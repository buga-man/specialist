#!/usr/bin/env node
/**
 * kb.mjs — the kb-index skill CLI: the index and the directory maps over a project's documentation.
 *
 * Usage:
 *   node kb.mjs build   [--project <dir>]
 *   node kb.mjs search  <query> [--project <dir>] [--limit <n>]
 *                       [--status <s>] [--type <t>] [--service <s>]
 *                       [--updated-since <date>] [--json]
 *   node kb.mjs map     <dir> [--project <dir>] [--json]
 *   node kb.mjs digest  <path|id> [--project <dir>] [--json]
 *   node kb.mjs health  [--project <dir>] [--json]
 *   node kb.mjs related <path|id> [--project <dir>] [--json]
 *   node kb.mjs suggest <path|id> [--limit <n>] [--emit-patch] [--project <dir>] [--json]
 *   node kb.mjs suggest --orphans|--all [--limit <n>] [--project <dir>] [--json]
 *   node kb.mjs path    <path|id> <path|id> [--project <dir>] [--json]
 *   node kb.mjs status  [--project <dir>]
 *   node kb.mjs delta   [--project <dir>] [--json]
 *   node kb.mjs graph   [--kind <k>] [--mirrors] [--project <dir>] [--json]
 *   node kb.mjs backlinks <path|id> [--project <dir>] [--json]
 *   node kb.mjs export  [--write] [--project <dir>]
 *   node kb.mjs lint    [<path-prefix>] [--project <dir>] [--json]
 *   node kb.mjs pass    [--project <dir>] [--json]
 *   node kb.mjs coverage [--project <dir>] [--json]
 *   node kb.mjs audit   [--project <dir>] [--json]
 *   node kb.mjs clean   [--project <dir>]
 *
 * The index lives in <project>/.kbindex/ and is not versioned:
 *   index.json             — the contract { "schema": 1, "records": [...] };
 *   sections.json          — per-section term statistics for the body search;
 *   maps/<dir>/INDEX.md    — the directory maps ("" — the root, maps/INDEX.md).
 * The search is two-tier: first over the document's "face" (id, title, gist,
 * anchor, path), then over the body — BM25 over sections. search, map, related
 * and path build the index themselves when it is absent.
 *
 * Exit codes: 0 — success; 1 — error (no map, directory not found); 2 — invocation error.
 * Dependencies: only Node (no npm packages).
 */
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve as resolvePath, sep } from "node:path";
import process from "node:process";
import {
  buildGraph,
  canonicalPath,
  buildRecord,
  brokenLinks,
  chainFindings,
  classifyCycle,
  cut,
  decodePath,
  driftStamps,
  dependencyCycles,
  digestState,
  didYouMean,
  DRAFT_STALE_DAYS,
  duplicateIds,
  freshnessFindings,
  hubDocuments,
  INDEX_SHAPE_VERSION,
  isExcluded,
  matchesPattern,
  parseFrontmatter,
  planClosureFindings,
  planCitedPaths,
  relatedOf,
  relationFieldFindings,
  RELATION_FIELDS,
  resolveTarget,
  searchWithBody,
  selectPaths,
  shortestPath,
  snippetOf,
  statusChainFindings,
} from "./lib/kb-core.mjs";
import {
  digestVerdict,
  gitChangeDates,
  indexDir,
  listMarkdownFiles,
  localDay,
  readConfig,
  readDoc,
  readDigest,
  readIndex,
  readLinkPass,
  readSections,
  writeIndex,
  writeEntities,
  writeLinkPass,
  writeMaps,
  writeSections,
} from "./lib/kb-fs.mjs";
import { buildIndex, collectBrokenLinks, mtimeOf } from "./lib/kb-build.mjs";
import { renderKnowledgeMap } from "./lib/kb-export.mjs";
import { lintCorpus } from "./lib/kb-lint.mjs";
import { canonicalDocuments, deriveCoverage, recordPass } from "./lib/kb-pass.mjs";
import { createSuggester, documentTermMaps, renderSuggestPatch } from "./lib/kb-suggest.mjs";
import { indexDivergence } from "./lib/kb-staleness.mjs";

/** The frontmatter fields that hold relations between documents. */
const REF_KEYS = RELATION_FIELDS;

/** A gist that starts with one of these is service text, not an essence. */
const BOILERPLATE = ["status:", "date:", "owner:", "source:", "slug:", "role:", "key:"];

/** A gist shorter than this is counted apart. */
const SHORT_GIST = 40;

export function parseArgs(argv) {
  const args = { _: [], project: process.cwd(), limit: 10, limitSet: false, help: false, json: false, all: false, orphans: false, mirrors: false, write: false, emitPatch: false, face: {}, error: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--project") {
      const value = argv[++i];
      if (!value) args.error = "--project needs a directory";
      else args.project = value;
    } else if (arg === "--limit") {
      const value = Number(argv[++i]);
      if (!Number.isFinite(value) || value <= 0) args.error = "--limit needs a positive number";
      else {
        args.limit = Math.floor(value);
        args.limitSet = true;
      }
    } else if (arg === "--all") {
      args.all = true;
    } else if (arg === "--orphans") {
      args.orphans = true;
    } else if (arg === "--mirrors") {
      args.mirrors = true;
    } else if (arg === "--write") {
      args.write = true;
    } else if (arg === "--emit-patch") {
      args.emitPatch = true;
    } else if (arg === "--kind") {
      const value = argv[++i];
      if (!value) args.error = "--kind needs a value (link, mention, ref or weave)";
      else if (!["link", "mention", "ref", "weave"].includes(value)) args.error = "--kind needs one of link, mention, ref, weave";
      else args.kind = value;
    } else if (arg === "--json") {
      args.json = true;
    } else if (arg === "--updated-since") {
      const value = argv[++i];
      if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) args.error = "--updated-since needs a date YYYY-MM-DD";
      else args.updatedSince = value;
    } else if (arg === "--status" || arg === "--type" || arg === "--service") {
      const value = argv[++i];
      if (!value) args.error = `${arg} needs a value`;
      else args.face[arg.slice(2)] = value.toLowerCase();
    } else if (arg === "-h" || arg === "--help") args.help = true;
    else args._.push(arg);
  }
  return args;
}

/** Writes to stdout as UTF-8, whatever the console encoding is. */
function out(text) {
  process.stdout.write(Buffer.from(text, "utf8"));
}

/** Writes to stderr as UTF-8. */
function note(text) {
  process.stderr.write(Buffer.from(text, "utf8"));
}

/** The directory of a path; "" for the project root. */
function dirOf(path) {
  const cut = path.lastIndexOf("/");
  return cut === -1 ? "" : path.slice(0, cut);
}

/** Which kind of gist a document has. */
function gistKind(gist) {
  if (!gist) return "empty";
  const plain = gist
    .toLowerCase()
    .replace(/\*/g, "")
    .trim()
    .replace(/^[-+•]\s*/, "")
    .trim();
  if (BOILERPLATE.some((marker) => plain.startsWith(marker))) return "boilerplate";
  if (gist.length < SHORT_GIST) return "short";
  return "usable";
}

/** The report of a build. */
function buildReport({ records, refs, mirrors, dirs, sectionCount, reused = 0 }) {
  const kinds = { usable: 0, empty: 0, boilerplate: 0, short: 0 };
  const ids = new Map();
  let withAnchor = 0;

  for (const record of records) {
    kinds[gistKind(record.gist)]++;
    if (record.anchor) withAnchor++;
    if (record.id) ids.set(record.id, (ids.get(record.id) || 0) + 1);
  }

  // The same grouping audit uses — build and audit never disagree about ids.
  const { duplicates, templates } = duplicateIds(records);

  const digests = { fresh: 0, stale: 0, unverified: 0, none: 0 };
  for (const record of records) digests[digestState(record)]++;

  const mirrorRecords = records.filter((record) => record.mirrorOf).length;
  const canonical = records.length - mirrorRecords;

  const lines = [
    `kb-index: ${records.length} documents, ${dirs} directories`,
    `gist: ${kinds.usable} usable, ${kinds.empty} empty, ${kinds.boilerplate} boilerplate, ${kinds.short} short`,
    `anchor: ${withAnchor} with anchor, ${records.length - withAnchor} without`,
    `id: ${ids.size} unique, ${duplicates.length} duplicated, ${templates.length} templates`,
    `refs: ${refs.resolved} resolved, ${refs.ambiguous} ambiguous, ${refs.freeText} free text`,
    `sections: ${sectionCount} (body search)`,
    `digest: ${digests.fresh} fresh, ${digests.stale} stale, ${digests.unverified} unverified, ${digests.none} none`,
    `mirrors: ${mirrors.groups.length} group(s), ${mirrorRecords} mirror record(s)`,
    `canonical: ${canonical} documents`,
  ];
  for (const finding of mirrors.findings.slice(0, 20)) {
    lines.push(`  ${finding.kind}: ${finding.members.join(", ")}`);
  }
  if (reused > 0) lines.push(`incremental: ${reused} of ${records.length} documents reused from the previous index`);
  return lines.join("\n");
}

/** The path of a map inside the index directory. */
function mapPath(projectDir, dir) {
  return dir === "" ? join(indexDir(projectDir), "maps", "INDEX.md") : join(indexDir(projectDir), "maps", ...dir.split("/"), "INDEX.md");
}

/** The nearest ancestor of a directory that has a map, or null. */
function nearestMap(projectDir, dir) {
  let current = dir;
  for (;;) {
    try {
      const content = readFileSync(mapPath(projectDir, current), "utf8");
      if (content) return { dir: current, content };
    } catch {
      /* no map here */
    }
    if (current === "") return null;
    current = dirOf(current);
  }
}

/** The typed edges of a record as `type count` pairs — count desc, then name. */
function relationsOf(edges) {
  const counts = new Map();
  for (const edge of edges) counts.set(edge.type, (counts.get(edge.type) || 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([type, count]) => `${type} ${count}`)
    .join(", ");
}

/** The cheap marker the session-start hook reads: does the index hold typed edges?
 *  Written only when it does, removed when it does not — two existsSync calls decide. */
function writeWeaveMarker(projectDir, records) {
  const typed = records.filter((record) => (record.weaveEdges || []).length);
  const file = join(indexDir(projectDir), "weave-edges.json");
  if (!typed.length) {
    rmSync(file, { force: true });
    return;
  }
  const edges = typed.reduce((total, record) => total + record.weaveEdges.length, 0);
  writeFileSync(file, `${JSON.stringify({ schema: 1, documents: typed.length, edges })}\n`, { encoding: "utf8" });
}

/** Writes every artifact of one build: the explicit build and the auto-build
 *  of a command without an index must leave the same store behind. */
function writeBuiltArtifacts(projectDir, built) {
  writeIndex(projectDir, built.records, { config: built.configFingerprint });
  writeMaps(projectDir, built.maps);
  writeSections(projectDir, built.sections);
  writeEntities(projectDir, built.entities, built.scanned);
  writeWeaveMarker(projectDir, built.records);
}

function cmdBuild(projectDir) {
  const built = buildIndex(projectDir);
  writeBuiltArtifacts(projectDir, built);
  out(`${buildReport(built)}\n`);
}

/** How many hits of a search keep their full face — the gist or the answering
 *  line. The rest of the list is paths only: the agent reads the top of the
 *  list attentively, the tail is a reminder that the list goes on. */
const FULL_HITS = 5;

/** The CLI flag → the record field it filters. `--type` reads the record's
 *  `docType` (the frontmatter's `doc-type`/`type`); the flag keeps its short
 *  name, the record keeps its field — this map is the only place they meet. */
const FACE_FIELD = { status: "status", type: "docType", service: "service" };

/** Keeps only the records whose face matches the --status/--type/--service
 *  filters. The filter runs before the search, so both tiers — face and body —
 *  see the same narrowed corpus. */
function filterByFace(records, face) {
  const keys = Object.keys(face);
  if (!keys.length) return records;
  return records.filter((record) =>
    keys.every((key) => String(record[FACE_FIELD[key] ?? key] ?? "").toLowerCase() === face[key]),
  );
}

/** The answering line of a body hit: read from the file at the anchor of its
 *  best section, cut to a window around the query word. The agent sees why the
 *  document matched without opening it. */
function bodySnippet(projectDir, hit, query) {
  if (!hit.anchor) return null;
  return snippetOf(readDoc(projectDir, hit.path), hit.anchor.line, query);
}

/** Keeps the documents touched on or after a date — by the frontmatter's
 *  last-updated, else by the file's modification day. "What changed since the
 *  release", without opening anything. */
function filterUpdated(records, since) {
  if (!since) return records;
  const dayOf = (record) =>
    record.lastUpdated ||
    (record.mtime > 0 ? new Date(record.mtime).toISOString().slice(0, 10) : "");
  return records.filter((record) => dayOf(record) >= since);
}

function cmdSearch(projectDir, query, limit, options = {}) {
  const records = filterUpdated(
    filterByFace(recordsOf(projectDir), options.face || {}),
    options.updatedSince,
  );
  // The index is a snapshot; on a branch where no gate enforces it, this line is
  // the only place the agent learns that the hits may lag the files.
  const divergence = indexDivergence(
    projectDir,
    selectPaths(listMarkdownFiles(projectDir), readConfig(projectDir)),
  );
  const stamp = divergence
    ? `index: ${divergence.changed.length} changed, ${divergence.added.length} added, ${divergence.missing.length} removed since the last build — these hits may lag the files; kb.mjs delta lists them`
    : null;
  const { face, body } = searchWithBody(records, readSections(projectDir), query);
  // The paths whose digest is fresh — the middle layer exists there, and the
  // tag says so; a hit without the tag never mentions the digest.
  const freshDigests = new Set(
    records.filter((record) => digestState(record) === "fresh").map((record) => record.path),
  );
  // The typed edges a hit carries — the web is visible where the agent already reads.
  const typedEdges = new Map(
    records.filter((record) => (record.weaveEdges || []).length).map((record) => [record.path, record.weaveEdges]),
  );

  if (options.json) {
    // The same economy as the text mode: --limit bounds both tiers, and the
    // answering line (a file read per hit) is computed for the head only —
    // a machine consumer gets the same shape, not an unbounded dump.
    const cutFace = face.slice(0, limit);
    const cutBody = body.slice(0, limit);
    const total = face.length + body.length;
    const changed = changeDatesOf(projectDir, [...new Set([...cutFace, ...cutBody].map((hit) => hit.path))]);
    const dated = (hit) => (changed && changed.has(hit.path) ? { changed: changed.get(hit.path) } : {});
    out(
      `${JSON.stringify({
        query,
        filters: { ...(options.face || {}), ...(options.updatedSince ? { updatedSince: options.updatedSince } : {}) },
        face: cutFace.map((hit) => ({ ...hit, ...(freshDigests.has(hit.path) ? { digest: true } : {}), ...(typedEdges.has(hit.path) ? { relations: typedEdges.get(hit.path).length } : {}), ...dated(hit) })),
        body: cutBody.map((hit, index) => ({
          ...hit,
          ...(freshDigests.has(hit.path) ? { digest: true } : {}),
          ...(typedEdges.has(hit.path) ? { relations: typedEdges.get(hit.path).length } : {}),
          ...dated(hit),
          snippet: index < FULL_HITS ? bodySnippet(projectDir, hit, query) : null,
        })),
        ...(divergence
          ? {
              stale: {
                changed: divergence.changed.length,
                added: divergence.added.length,
                missing: divergence.missing.length,
              },
            }
          : {}),
        ...(total === 0 ? { didYouMean: didYouMean(records, query) } : {}),
        ...(total > cutFace.length + cutBody.length ? { truncated: total - (cutFace.length + cutBody.length) } : {}),
      })}\n`,
    );
    return;
  }

  const hits = [...face, ...body];
  if (!hits.length) {
    const lines = ["kb-index: no matches"];
    // A typo in an identifier must not read as "the document does not exist":
    // the closest id or slug within a small edit distance is offered instead.
    for (const suggestion of didYouMean(records, query)) {
      const where = suggestion.path ? ` (${suggestion.path})` : "";
      lines.push(`did you mean: ${suggestion.suggestion}${where}?`);
    }
    if (stamp) lines.push(stamp);
    out(`${lines.join("\n")}\n`);
    return;
  }

  const shown = hits.slice(0, limit);
  const changed = changeDatesOf(projectDir, shown.map((hit) => hit.path));
  const lines = [];
  shown.forEach((hit, index) => {
    const anchor =
      hit.anchor && hit.anchor.heading ? `§${hit.anchor.heading}:${hit.anchor.line}` : "";
    // The pipeline state rides on the face: "draft" before a read saves the agent
    // a wasted read; docType says which kind of document answered. A body hit
    // is marked `~` — the match is weaker there, and the agent should know.
    // "digest" joins the tags when the middle layer is fresh — read it, not the body.
    const tags = [hit.status, hit.docType, freshDigests.has(hit.path) ? "digest" : ""]
      .filter(Boolean)
      .join("/");
    const tier = index >= face.length ? "~ " : "";
    const date = changed && changed.has(hit.path) ? ` (changed ${changed.get(hit.path)})` : "";
    const typed = typedEdges.get(hit.path);
    const head = `${tier}${hit.id}  ${hit.path}${date}${tags ? `  [${tags}]` : ""}${anchor ? `  ${anchor}` : ""}${typed ? `  relations: ${relationsOf(typed)}` : ""}`;
    lines.push(head);
    if (index >= FULL_HITS) return; // the tail carries the path — nothing more
    if (index >= face.length) {
      const snippet = bodySnippet(projectDir, hit, query);
      if (snippet) lines.push(`       ${snippet.text}`);
    } else if (hit.gist) {
      lines.push(`       ${cut(hit.gist, 200)}`);
    }
  });
  if (hits.length > shown.length) lines.push(`… and ${hits.length - shown.length} more (--limit ${limit})`);
  if (stamp) lines.push(stamp);
  out(`${lines.join("\n")}\n`);
}

function cmdMap(projectDir, dir, options = {}) {
  let target = dir.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+$/, "");
  if (target === "." || target === "./") target = ""; // the root's name on the CLI and in the index
  if (target.split("/").includes("..")) {
    // nearestMap walks the maps tree upwards; a ".." segment would walk it out of
    // .kbindex — reading INDEX.md files the corpus never held.
    note("kb-index: map takes a directory inside the project, not \"..\"\n");
    process.exit(2);
  }
  const records = recordsOf(projectDir);

  // The JSON map is the exact directory — no lift to the parent map, so the
  // machine consumer never mistakes borrowed rows for the directory's own.
  if (options.json) {
    const documents = records
      .filter((record) => dirOf(record.path) === target)
      .map((record) => ({
        id: record.id,
        title: record.title,
        status: record.status,
        docType: record.docType,
        service: record.service,
        gist: record.gist,
        anchor: record.anchor,
        path: record.path,
      }));
    const changed = changeDatesOf(projectDir, documents.map((document) => document.path));
    const datedDocuments = documents.map((document) => ({
      ...document,
      ...(changed && changed.has(document.path) ? { changed: changed.get(document.path) } : {}),
    }));
    if (!documents.length) {
      note(`kb-index: no documents in ${target || "."}\n`);
      process.exit(1);
    }
    out(`${JSON.stringify({ dir: target, documents: datedDocuments })}\n`);
    return;
  }

  const found = nearestMap(projectDir, target);
  if (!found) {
    note(`kb-index: no map for ${target || "."} and no map in its parents\n`);
    process.exit(1);
  }
  if (found.dir !== target) note(`kb-index: no map for ${target || "."}, showing ${found.dir || "."}\n`);
  out(found.content);
}

/** The live verdict of one document's digest. Read from the file, not from the
 *  index: the index may lag an edit, and the stamp must reflect the current
 *  body. The last line is always the body hash — the stamp to paste into
 *  `digest-of` once the facts are refreshed. A relative path is used as is
 *  when the file exists; anything else resolves through the index. */
function cmdDigest(projectDir, arg, options = {}) {
  let path = String(arg).replace(/\\/g, "/");
  if (!existsSync(join(projectDir, ...path.split("/")))) {
    path = targetOf(recordsOf(projectDir), arg);
  }
  const verdict = readDigest(projectDir, path);

  if (options.json) {
    out(`${JSON.stringify({ path, ...verdict })}\n`);
    return;
  }

  const short = (hash) => String(hash || "").slice(0, 8);
  const wordings = {
    fresh: `fresh — digest-of ${short(verdict.digestOf)} matches the body`,
    stale: `STALE — the body changed after the digest was written (digest-of ${short(verdict.digestOf)}, body ${short(verdict.bodyHash)})`,
    unverified: "unverified — the digest carries no digest-of stamp",
    none: "none — the document carries no digest",
  };
  const lines = [path, `digest: ${wordings[verdict.state]}`];
  verdict.digest.forEach((fact, index) => lines.push(`  ${index + 1}. ${fact}`));
  if (verdict.issues.length) {
    lines.push(`issues: ${verdict.issues.length}`);
    for (const issue of verdict.issues) lines.push(`  ${issue}`);
  }
  lines.push(`body hash: ${verdict.bodyHash}`);
  out(`${lines.join("\n")}\n`);
}

/** The knowledge contract over the required namespaces (D7): coverage
 *  (none, unverified), freshness (stale), grounding (issues). Every document
 *  in a `digestRequired` namespace is judged with the two-stage verdict; a
 *  required path that the exclude patterns also match contradicts the
 *  configuration and fails the verdict. The verdict is the output — the
 *  command always exits 0. */
function cmdHealth(projectDir, options = {}) {
  const config = readConfig(projectDir);
  const patterns = config.digestRequired || [];

  if (!patterns.length) {
    if (options.json) {
      out(`${JSON.stringify({ configured: false, verdict: "n/a" })}\n`);
    } else {
      out("digestRequired is not configured — nothing to hold to the contract\nverdict: n/a\n");
    }
    return;
  }

  const records = recordsOf(projectDir);
  const files = selectPaths(listMarkdownFiles(projectDir), config);
  const byPath = new Map(records.map((record) => [record.path, record]));
  const inScope = files.filter((path) => patterns.some((pattern) => matchesPattern(pattern, path)));

  const entries = [];
  for (const path of inScope) {
    if (isExcluded(path, config)) {
      entries.push({ path, state: "excluded", issues: [] }); // the configuration contradicts itself
      continue;
    }
    const verdict = digestVerdict(projectDir, path, byPath.get(path));
    entries.push({ path, state: verdict.state, issues: verdict.issues });
  }

  const coverage = entries.filter((entry) => entry.state === "none" || entry.state === "unverified");
  const freshness = entries.filter((entry) => entry.state === "stale");
  const grounding = entries.filter((entry) => entry.issues.length > 0);
  const excludedOnes = entries.filter((entry) => entry.state === "excluded");
  const below = entries.filter((entry) => entry.state !== "fresh" || entry.issues.length > 0);
  const verdict = below.length === 0 ? "pass" : "fail";

  if (options.json) {
    out(
      `${JSON.stringify({
        configured: true,
        patterns,
        documents: entries.length,
        coverage,
        freshness,
        grounding,
        excluded: excludedOnes.map((entry) => entry.path),
        below,
        verdict,
      })}\n`,
    );
    return;
  }

  const freshCount = entries.length - coverage.length - freshness.length - excludedOnes.length;
  const lines = [
    `digestRequired: ${patterns.join(", ")} — ${entries.length} document${entries.length === 1 ? "" : "s"}`,
    `coverage: fresh ${freshCount} of ${entries.length}, none ${coverage.filter((entry) => entry.state === "none").length}, unverified ${coverage.filter((entry) => entry.state === "unverified").length}`,
    `freshness: ${freshness.length} stale`,
    `grounding: ${grounding.length} with issues`,
  ];
  if (excludedOnes.length) {
    lines.push(`excluded (required, but excluded by the configuration): ${excludedOnes.length}`);
    for (const entry of excludedOnes) lines.push(`  ${entry.path}`);
  }
  for (const entry of below) {
    if (entry.state === "excluded") continue; // already listed under the excluded head
    if (!entry.issues.length) {
      lines.push(`  ${entry.path} — ${entry.state}`);
      continue;
    }
    lines.push(`  ${entry.path} — ${entry.state}, ${entry.issues.length} issue${entry.issues.length === 1 ? "" : "s"}:`);
    for (const issue of entry.issues) lines.push(`    ${issue}`);
  }
  lines.push(`verdict: ${verdict}`);
  out(`${lines.join("\n")}\n`);
}

/** Builds the index when it is absent; returns the records. The same config fingerprint
 *  cmdBuild writes rides along: without it an auto-built index would cost the next
 *  explicit build its incremental reuse. */
function recordsOf(projectDir) {
  let records = readIndex(projectDir);
  if (!records) {
    const built = buildIndex(projectDir);
    writeBuiltArtifacts(projectDir, built);
    records = built.records;
  }
  return records;
}

/** Resolves a CLI argument to a document or exits with a message. */
function targetOf(records, arg) {
  const resolved = resolveTarget(records, arg);
  if (resolved.path) return resolved.path;
  if (resolved.error === "ambiguous") {
    note(`kb-index: "${resolved.value}" matches several documents:\n`);
    for (const candidate of resolved.candidates) note(`  ${candidate}\n`);
  } else {
    note(`kb-index: no document for "${resolved.value}"\n`);
  }
  process.exit(1);
}

/** The label of a neighbor line: the title when there is one, else nothing. */
function neighborLabel(record) {
  if (!record) return "";
  const name = record.title || record.id;
  return name ? ` — ${name}` : "";
}

function cmdRelated(projectDir, arg, options = {}) {
  const records = recordsOf(projectDir);
  const path = targetOf(records, arg);
  const record = records.find((entry) => entry.path === path);
  const graph = buildGraph(records, { canonical: true });
  const neighbors = relatedOf(path, graph);

  if (options.json) {
    out(
      `${JSON.stringify({
        path,
        id: record ? record.id : "",
        title: record ? record.title : "",
        neighbors: neighbors.map((neighbor) => {
          const other = graph.byPath.get(neighbor.path);
          return {
            path: neighbor.path,
            relations: neighbor.relations,
            mutual: neighbor.mutual,
            title: other ? other.title : "",
            gist: other ? other.gist : "",
          };
        }),
      })}\n`,
    );
    return;
  }

  const head = record && (record.title || record.id) ? `${record.title || record.id}  (${path})` : path;
  const lines = [head];
  for (const neighbor of neighbors.slice(0, 30)) {
    const other = graph.byPath.get(neighbor.path);
    for (const relation of neighbor.relations) {
      const arrow = relation.dir === "out" ? "→" : "←";
      // A typed edge carries its one-line reason: it lives on the record that wrote it.
      const source = relation.dir === "out" ? record : other;
      const typed =
        relation.kind === "weave"
          ? (source?.weaveEdges || []).find((edge) => edge.type === relation.key && edge.target === (relation.dir === "out" ? neighbor.path : path))
          : null;
      lines.push(`  ${arrow} ${relation.key}: ${neighbor.path}${neighborLabel(other)}${typed && typed.reason ? ` — ${typed.reason}` : ""}`);
    }
    // The gist decides the follow-up without opening the neighbor: most
    // neighbors are visited only to be ruled out.
    if (other && other.gist) lines.push(`       ${cut(other.gist, 100)}`);
  }
  if (lines.length === 1) lines.push("  (no related documents)");
  out(`${lines.join("\n")}\n`);
}

/** Lexical neighbours of a document, from the section term statistics. Read-only:
 *  reads the index and `sections.json` as held, never builds, never writes. A
 *  suggestion is a candidate for a human to judge, never a link (D5). */
function cmdSuggest(projectDir, arg, options = {}) {
  const index = readIndex(projectDir);
  const sections = readSections(projectDir);
  const notIndexed = "kb-index: not indexed — run build\n";
  if (!index || !sections || !Array.isArray(sections.docs) || sections.docs.length === 0) {
    if (options.json) out(`${JSON.stringify({ entries: [], notIndexed: true })}\n`);
    else out(notIndexed);
    return;
  }

  const config = readConfig(projectDir);
  const canonical = index.filter((record) => !record.mirrorOf && !isExcluded(record.path, config));
  const canonicalPaths = new Set(canonical.map((record) => record.path));
  const allMaps = documentTermMaps(sections);
  const termMaps = new Map([...allMaps].filter(([path]) => canonicalPaths.has(path)));
  const limit = options.limitSet ? options.limit : undefined;

  let targets;
  if (options.all) {
    targets = canonical.map((record) => record.path).sort();
  } else if (options.orphans) {
    const graph = buildGraph(index, { canonical: true });
    const referenced = new Set();
    for (const edge of graph.edges) if (edge.kind !== "mention") referenced.add(edge.to);
    targets = canonical
      .filter((record) => !referenced.has(record.path))
      .map((record) => record.path)
      .sort();
  } else {
    const resolved = resolveTarget(index, arg);
    if (!resolved.path) {
      if (resolved.error === "ambiguous") {
        note(`kb-index: "${resolved.value}" matches several documents:\n`);
        for (const candidate of resolved.candidates || []) note(`kb-index:   ${candidate}\n`);
      } else {
        note(`kb-index: no document for "${resolved.value}"\n`);
      }
      process.exit(1);
    }
    targets = [canonicalPath(resolved.path, new Map(index.map((record) => [record.path, record])))];
  }

  const suggester = createSuggester(termMaps, { ...(limit ? { limit } : {}) });
  const entries = targets.map((path) => ({
    path,
    suggestions: termMaps.has(path) ? suggester.suggestFor(path) : [],
  }));

  // The index is a snapshot: every mode that reads it as held — the patch
  // included — carries the divergence stamp when it may lag the files.
  const divergence = indexDivergence(
    projectDir,
    selectPaths(listMarkdownFiles(projectDir), config),
  );
  const stamp = divergence
    ? `index: ${divergence.changed.length} changed, ${divergence.added.length} added, ${divergence.missing.length} removed since the last build — these suggestions may lag the files; kb.mjs delta lists them`
    : null;

  if (options.emitPatch) {
    if (options.all || options.orphans) {
      note("kb-index: suggest --emit-patch needs one document, not --all or --orphans\n");
      process.exit(2);
    }
    const entry = entries[0];
    const record = index.find((item) => item.path === entry.path);
    const existing = new Set([
      ...((record && record.links) || []),
      ...((record && record.refs) || []).map((ref) => ref.resolved).filter(Boolean),
      ...((record && record.weaveEdges) || []).map((edge) => edge.target).filter(Boolean),
    ]);
    const byPath = new Map(index.map((item) => [item.path, item]));
    const patch = renderSuggestPatch({
      path: entry.path,
      suggestions: entry.suggestions,
      existing,
      idOf: (target) => byPath.get(target)?.id || "",
    });
    out(patch ?? `kb-index: nothing to suggest for ${entry.path}\n`);
    if (stamp) out(`${stamp}\n`);
    return;
  }

  if (options.json) {
    out(
      `${JSON.stringify({
        entries,
        ...(divergence
          ? {
              stale: {
                changed: divergence.changed.length,
                added: divergence.added.length,
                missing: divergence.missing.length,
              },
            }
          : {}),
      })}\n`,
    );
    return;
  }

  const lines = [];
  for (const entry of entries) {
    lines.push(entry.path);
    if (!entry.suggestions.length) lines.push("  (no suggestions)");
    for (const suggestion of entry.suggestions) {
      lines.push(
        `  ${suggestion.score.toFixed(3)}  ${suggestion.path} — shared: ${suggestion.shared.join(", ")}`,
      );
    }
  }
  if (!entries.length) lines.push("kb-index: no documents to suggest for");
  if (stamp) lines.push(stamp);
  out(`${lines.join("\n")}\n`);
}

/** The stale-index stamp, the same line `search` prints: the commands that read
 *  the index as held must say when it may lag the files. */
function indexStamp(projectDir, consequence) {
  const divergence = indexDivergence(
    projectDir,
    selectPaths(listMarkdownFiles(projectDir), readConfig(projectDir)),
  );
  if (!divergence) return { stamp: null, divergence: null };
  return {
    divergence,
    stamp: `index: ${divergence.changed.length} changed, ${divergence.added.length} added, ${divergence.missing.length} removed since the last build — ${consequence}; kb.mjs delta lists them`,
  };
}

/** The typed edge list of the corpus as data (D6). Canonical by default — a
 *  mirror is not a node of its own — and `--mirrors` shows the raw view. */
function cmdGraph(projectDir, options = {}) {
  const records = readIndex(projectDir);
  if (!records) {
    if (options.json) out(`${JSON.stringify({ nodes: [], edges: [], notIndexed: true })}\n`);
    else out("kb-index: not indexed — run build\n");
    return;
  }
  const raw = Boolean(options.mirrors);
  const graph = buildGraph(records, { canonical: !raw });
  const nodes = (raw ? records : records.filter((record) => !record.mirrorOf))
    .map((record) => record.path)
    .sort();
  const edges = (options.kind ? graph.edges.filter((edge) => edge.kind === options.kind) : graph.edges)
    .slice()
    .sort((a, b) =>
      a.from < b.from ? -1 : a.from > b.from ? 1
      : a.to < b.to ? -1 : a.to > b.to ? 1
      : a.kind < b.kind ? -1 : a.kind > b.kind ? 1
      : a.key < b.key ? -1 : a.key > b.key ? 1 : 0,
    );
  const { stamp, divergence } = indexStamp(projectDir, "these edges may lag the files");

  if (options.json) {
    out(
      `${JSON.stringify({
        nodes,
        edges: edges.map(({ from, to, kind, key }) => ({ from, to, kind, key })),
        ...(divergence
          ? {
              stale: {
                changed: divergence.changed.length,
                added: divergence.added.length,
                missing: divergence.missing.length,
              },
            }
          : {}),
      })}\n`,
    );
    return;
  }

  const counts = { link: 0, mention: 0, ref: 0, weave: 0 };
  for (const edge of edges) counts[edge.kind] = (counts[edge.kind] || 0) + 1;
  const lines = [
    `kb-index: ${nodes.length} nodes, edges: ${edges.length} (link ${counts.link}, mention ${counts.mention}, ref ${counts.ref}, weave ${counts.weave})`,
  ];
  for (const edge of edges.slice(0, 50)) {
    const key = edge.kind === "ref" || edge.kind === "weave" ? `:${edge.key}` : "";
    lines.push(`  ${edge.from} → ${edge.to}  ${edge.kind}${key}`);
  }
  if (edges.length > 50) lines.push(`… and ${edges.length - 50} more (--json for all)`);
  if (stamp) lines.push(stamp);
  out(`${lines.join("\n")}\n`);
}

/** Who points at this document, grouped by kind (D6). */
function cmdBacklinks(projectDir, arg, options = {}) {
  const records = readIndex(projectDir);
  if (!records) {
    if (options.json) out(`${JSON.stringify({ backlinks: [], notIndexed: true })}\n`);
    else out("kb-index: not indexed — run build\n");
    return;
  }
  const resolved = resolveTarget(records, arg);
  if (!resolved.path) {
    if (resolved.error === "ambiguous") {
      note(`kb-index: "${resolved.value}" matches several documents:\n`);
      for (const candidate of resolved.candidates || []) note(`kb-index:   ${candidate}\n`);
    } else {
      note(`kb-index: no document for "${resolved.value}"\n`);
    }
    process.exit(1);
  }
  const byPath = new Map(records.map((record) => [record.path, record]));
  const path = canonicalPath(resolved.path, byPath);
  const graph = buildGraph(records, { canonical: true });
  const backlinks = graph.edges
    .filter((edge) => edge.to === path)
    .map(({ from, kind, key }) => ({ from, kind, key }))
    .sort((a, b) =>
      a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.from < b.from ? -1 : a.from > b.from ? 1 : 0,
    );
  const byKind = { link: 0, mention: 0, ref: 0, weave: 0 };
  for (const entry of backlinks) byKind[entry.kind] = (byKind[entry.kind] || 0) + 1;
  const { stamp, divergence } = indexStamp(projectDir, "these backlinks may lag the files");

  if (options.json) {
    out(
      `${JSON.stringify({
        path,
        backlinks,
        byKind,
        ...(divergence
          ? {
              stale: {
                changed: divergence.changed.length,
                added: divergence.added.length,
                missing: divergence.missing.length,
              },
            }
          : {}),
      })}\n`,
    );
    return;
  }

  const lines = [`${path} — backlinks: ${backlinks.length} (link ${byKind.link}, mention ${byKind.mention}, ref ${byKind.ref}, weave ${byKind.weave})`];
  for (const kind of ["link", "ref", "weave", "mention"]) {
    const group = backlinks.filter((entry) => entry.kind === kind);
    if (!group.length) continue;
    lines.push(`  ${kind}:`);
    for (const entry of group) {
      const key = entry.kind === "ref" ? ` (${entry.key})` : "";
      lines.push(`    ${entry.from}${key}`);
    }
  }
  if (!backlinks.length) lines.push("  (nothing points at this document)");
  if (stamp) lines.push(stamp);
  out(`${lines.join("\n")}\n`);
}

/** The knowledge map as a generated document (D7). Prints by default; `--write`
 *  writes exactly the configured path. Rendered from a fresh in-memory build —
 *  the same build compliance parity renders from — so the committed map never
 *  disagrees with the check because one side read a stale index. */
function cmdExport(projectDir, options = {}) {
  // The map is rendered from a fresh in-memory build, so `--write` needs no
  // stored index — the command compliance names must work on a clean clone.
  if (!options.write && !readIndex(projectDir)) {
    out("kb-index: not indexed — run build\n");
    return;
  }
  // The committed map is reproducible from a clean clone: the tracked corpus
  // only, so an untracked draft on this machine cannot change the render.
  const built = buildIndex(projectDir, { trackedOnly: true });
  const brokenLinks = collectBrokenLinks(projectDir, built.records, built.config);
  const map = renderKnowledgeMap({
    records: built.records,
    brokenLinks,
    shapeVersion: INDEX_SHAPE_VERSION,
    config: built.config,
  });
  if (!options.write) {
    out(map);
    return;
  }
  const rel = built.config.knowledgeMap;
  const abs = resolvePath(projectDir, ...rel.split("/"));
  // The map is the one document this CLI writes: it must stay inside the project.
  const root = resolvePath(projectDir);
  if (abs !== root && !abs.startsWith(root + sep)) {
    note(`kb-index: knowledgeMap "${rel}" points outside the project — refused\n`);
    process.exit(2);
  }
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, map, { encoding: "utf8" });
  out(`kb-index: knowledge map written to ${rel}\n`);
}

/** The frontmatter contract of the corpus, as a report (D8). Read-only: reads
 *  the index, the frontmatter and the bodies, prints findings, exits 0. */
function cmdLint(projectDir, prefix, options = {}) {
  const records = readIndex(projectDir);
  if (!records) {
    if (options.json) out(`${JSON.stringify({ findings: [], notIndexed: true })}\n`);
    else out("kb-index: not indexed — run build\n");
    return;
  }
  const clean = String(prefix ?? "").replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+$/, "");
  const config = readConfig(projectDir);
  const scoped = (clean ? records.filter((record) => record.path === clean || record.path.startsWith(`${clean}/`)) : records).filter(
    (record) => !record.mirrorOf && !isExcluded(record.path, config),
  );
  const frontmatter = {};
  const bodies = {};
  for (const record of scoped) {
    const parsed = parseFrontmatter(readDoc(projectDir, record.path));
    frontmatter[record.path] = parsed.data;
    bodies[record.path] = parsed.body;
  }
  const findings = lintCorpus({
    records: scoped,
    frontmatter,
    bodies,
    knownPaths: records.filter((record) => !record.mirrorOf).map((record) => record.path),
    corpusRecords: records,
    docTypes: config.docTypes,
    statuses: config.statuses,
  });
  const { stamp, divergence } = indexStamp(projectDir, "these findings may lag the files");

  if (options.json) {
    out(
      `${JSON.stringify({
        documents: scoped.length,
        findings,
        ...(divergence
          ? {
              stale: {
                changed: divergence.changed.length,
                added: divergence.added.length,
                missing: divergence.missing.length,
              },
            }
          : {}),
      })}\n`,
    );
    return;
  }
  const lines = [];
  if (!findings.length) lines.push(`kb-index: lint clean (${scoped.length} documents)`);
  else lines.push(`kb-index: lint findings: ${findings.length} in ${scoped.length} documents`);
  for (const finding of findings) lines.push(`  ${finding.path} — ${finding.rule}: ${finding.detail}`);
  if (stamp) lines.push(stamp);
  out(`${lines.join("\n")}\n`);
}

/** Runs the link pass: every canonical document gets its ledger entry at its
 *  current hash; only the unprocessed and the stale ones are recomputed (D10). */
function cmdPass(projectDir, options = {}) {
  const records = readIndex(projectDir);
  const sections = readSections(projectDir);
  if (!records || !sections || !Array.isArray(sections.docs) || sections.docs.length === 0) {
    if (options.json) out(`${JSON.stringify({ computed: 0, reused: 0, notIndexed: true })}\n`);
    else out("kb-index: not indexed — run build\n");
    return;
  }
  const config = readConfig(projectDir);
  const canonical = canonicalDocuments(records, config);
  const canonicalPaths = new Set(canonical.map((record) => record.path));
  const termMaps = new Map([...documentTermMaps(sections)].filter(([path]) => canonicalPaths.has(path)));
  const previous = readLinkPass(projectDir);
  const entries = previous?.entries ?? new Map();
  const suggester = createSuggester(termMaps);
  const result = recordPass({
    records,
    entries,
    config,
    proposalsOf: (path) => suggester.suggestFor(path).map((suggestion) => suggestion.path),
  });
  writeLinkPass(projectDir, result.entries);

  if (options.json) {
    out(
      `${JSON.stringify({
        documents: result.entries.length,
        computed: result.computed,
        reused: result.reused,
        ...(previous?.corrupt ? { ledger: "corrupt" } : {}),
      })}\n`,
    );
    return;
  }
  const lines = [
    `kb-index: link pass — ${result.entries.length} documents, ${result.computed} computed, ${result.reused} reused`,
  ];
  if (previous?.corrupt) lines.push("  the previous ledger was unreadable and was rebuilt from scratch");
  out(`${lines.join("\n")}\n`);
}

/** The coverage state of the link pass at read time (D10). Never stores a
 *  verdict and never trusts a stale index: a diverging index answers `unknown`. */
function cmdCoverage(projectDir, options = {}) {
  const records = readIndex(projectDir);
  if (!records) {
    if (options.json) {
      out(
        `${JSON.stringify({ documents: 0, unprocessed: 0, stale: 0, pending: 0, linked: 0, mentioned: 0, noSuggestions: 0, verdict: "unknown", notIndexed: true })}\n`,
      );
    }
    else out("kb-index: not indexed — run build\n");
    return;
  }
  const config = readConfig(projectDir);
  const ledger = readLinkPass(projectDir);
  const coverage = deriveCoverage({ records, entries: ledger?.entries ?? new Map(), config });
  const { stamp, divergence } = indexStamp(projectDir, "this verdict cannot be trusted until the index is rebuilt");
  const verdict = divergence ? "unknown" : coverage.verdict;

  if (options.json) {
    out(
      `${JSON.stringify({
        documents: coverage.documents,
        ...coverage.counts,
        verdict,
        ...(ledger?.corrupt ? { ledger: "corrupt" } : {}),
        // The divergence lives under `index`: `stale` is a count of this
        // command's contract and must stay a number in every scenario.
        ...(divergence
          ? {
              index: {
                changed: divergence.changed.length,
                added: divergence.added.length,
                missing: divergence.missing.length,
              },
            }
          : {}),
      })}\n`,
    );
    return;
  }
  const lines = [
    `coverage: unprocessed ${coverage.counts.unprocessed} · stale ${coverage.counts.stale} · pending ${coverage.counts.pending} · linked ${coverage.counts.linked} · mentioned ${coverage.counts.mentioned} · no-suggestions ${coverage.counts.noSuggestions}`,
  ];
  if (ledger?.corrupt) lines.push("  the link-pass ledger is unreadable — treated as empty");
  lines.push(`verdict: ${verdict}`);
  if (stamp) lines.push(stamp);
  out(`${lines.join("\n")}\n`);
}

function cmdPath(projectDir, argA, argB, options = {}) {
  const records = recordsOf(projectDir);
  const from = targetOf(records, argA);
  const to = targetOf(records, argB);
  if (from === to) {
    note("kb-index: both arguments point at the same document\n");
    process.exit(2);
  }

  const steps = shortestPath(from, to, buildGraph(records, { canonical: true }));
  if (!steps) {
    note(`kb-index: no chain of documents between ${from} and ${to}\n`);
    process.exit(1);
  }

  if (options.json) {
    out(
      `${JSON.stringify({
        from,
        to,
        steps: steps.map((step) => ({
          from: step.from,
          to: step.to,
          relation: step.edge.key,
          direction: step.edge.from === step.from ? "out" : "in",
        })),
        hops: steps.length,
      })}\n`,
    );
    return;
  }

  const lines = [from];
  for (const step of steps) {
    const arrow = step.edge.from === step.from ? "→" : "←";
    lines.push(`  ${arrow} ${step.edge.key} ${arrow} ${step.to}`);
  }
  lines.push(`${steps.length} hop${steps.length === 1 ? "" : "s"}`);
  out(`${lines.join("\n")}\n`);
}

/** Everything the audit knows, as data — the text and the JSON renderings come
 *  from this one object, so the two never diverge. */
function auditReport(projectDir) {
  const { records, refs, mirrors } = buildIndex(projectDir);
  // The canonical view: a mirror is not a document of its own — it carries
  // mirrorOf and is excluded from the orphan and hub counts, and every edge
  // pointing at it is remapped to its canonical document.
  const canonicalRecords = records.filter((record) => !record.mirrorOf);
  const graph = buildGraph(records, { canonical: true });

  // The same function counts the id state of both reports, so build and audit
  // never disagree: collisions inside one domain, placeholders named apart.
  const { duplicates, templates } = duplicateIds(canonicalRecords);

  const ambiguous = Object.entries(refs.refs).flatMap(([path, list]) =>
    list
      .filter((ref) => ref.resolved === null)
      .map((ref) => ({ path, key: ref.key, value: ref.value, candidates: ref.candidates })),
  );

  // The supersedes chain — a structural contract, reported beside the broken
  // links and independent of any namespace.
  const supersession = chainFindings(records, refs);

  // The status chains — an in-force record resting on a not-yet-in-force one,
  // reported beside the cycles: the pipeline's own health.
  const statusChains = statusChainFindings(records);

  // Dead cross-references: link targets that resolve to no known document AND do not
  // exist on disk (a link to an image or a directory is not a dead document reference;
  // a `<placeholder>` target is template prose, not a reference).
  const known = new Set(records.map((record) => record.path));
  const broken = [];
  const config = readConfig(projectDir);
  // One read per document: the broken links, the bodies the closure check reads
  // and the raw frontmatter the relation-field findings read. A mirror repeats its
  // source and an excluded document is never read beyond its metadata, so neither is
  // opened here — the baseline counts canonical documents only.
  const bodies = {};
  const frontmatter = {};
  for (const record of records) {
    if (record.mirrorOf || isExcluded(record.path, config)) continue;
    const content = readDoc(projectDir, record.path);
    const parsed = parseFrontmatter(content);
    bodies[record.path] = parsed.body;
    frontmatter[record.path] = parsed.data;
    for (const target of brokenLinks(content, record.path, known)) {
      if (/[<>]/.test(target)) continue;
      if (existsSync(join(projectDir, ...target.split("/")))) continue;
      // The target is reported as written; the file it names may be the decoded
      // one — a link to a file whose name holds `%20` is not broken.
      const decoded = decodePath(target);
      if (decoded !== target && existsSync(join(projectDir, ...decoded.split("/")))) continue;
      broken.push({ path: record.path, target });
    }
  }

  // Orphans: nothing links to them and no ref resolves to them — isolated documents
  // an agent searching the corpus will never reach through the graph. The list
  // stays the complete structural fact; the conventions globs only name the
  // subset exempt from the noise class (the sweep's stop-list, D4).
  const referenced = new Set();
  const mentioned = new Set();
  for (const edge of graph.edges) {
    if (edge.kind === "mention") mentioned.add(edge.to);
    else referenced.add(edge.to);
  }
  const orphans = canonicalRecords.filter((record) => !referenced.has(record.path)).map((record) => record.path);
  // A mention is not a relation: the structural list stays whole, and the weak
  // list names the orphans some document at least names in backticks.
  const weakOrphans = orphans.filter((path) => mentioned.has(path));
  const conventions = config.conventions;
  const conventionOrphans = orphans.filter((path) => conventions.some((pattern) => matchesPattern(pattern, path)));

  // Pipeline-state health: a draft aging out, and content that changed after the
  // frontmatter's last-updated — the spec pipeline keys on both. The predicates
  // read the change dates of the documents' history, not the filesystem clock:
  // the mtime is the checkout time on a fresh clone, which fired a quarter of a
  // real corpus as false positives. When git cannot answer, the predicates are
  // silent with the reason.
  // The closure check dates the paths a plan cites — they are commonly code,
  // not corpus documents — so the git walk covers them beside the records.
  const cited = new Set();
  for (const record of canonicalRecords) {
    const body = bodies[record.path];
    if (typeof body === "string") for (const path of planCitedPaths(body)) cited.add(path);
  }
  const freshness = gitChangeDates(projectDir, [...records.map((record) => record.path), ...cited]);
  const { staleDrafts, drifted } = freshnessFindings(records, freshness.dates, localDay(Date.now()));
  const stamps = freshness.source === "git" ? driftStamps(canonicalRecords, freshness.dates) : [];
  const closureCandidates =
    freshness.source === "git" ? planClosureFindings(canonicalRecords, bodies, freshness.dates) : [];
  const relationFields = relationFieldFindings(canonicalRecords, frontmatter);
  const committed = [];
  const edited = [];
  for (const [path, changed] of freshness.dates) {
    if (!known.has(path)) continue; // a cited code path, not a corpus document
    const day = mtimeDayOf(projectDir, path);
    (day !== null && day === changed ? edited : committed).push(path);
  }

  // The cycles, classified: a declared hierarchy (children one way, parent back)
  // is the corpus's own structure and stays on the counter only; a mutual
  // depends_on pair and an unclassified cycle are what a reader must judge.
  const cycles = dependencyCycles(records);
  const cycleKinds = cycles.map((cycle) => classifyCycle(records, cycle));
  const cycleClasses = { declared: 0, mutual: 0, unclassified: 0 };
  for (const kind of cycleKinds) cycleClasses[kind]++;

  const kinds = { usable: 0, empty: 0, boilerplate: 0, short: 0 };
  for (const record of records) kinds[gistKind(record.gist)]++;

  return {
    documents: records.length,
    gist: kinds,
    withoutGist: records.filter((record) => !record.gist).map((record) => record.path),
    withoutAnchor: records.filter((record) => !record.anchor).map((record) => record.path),
    duplicateIds: duplicates,
    templateIds: templates,
    loadBearing: records.filter((record) => record.loadBearing).map((record) => record.path),
    ambiguousRefs: ambiguous,
    supersession,
    statusChains,
    brokenLinks: broken,
    orphans,
    weakOrphans,
    conventionOrphans,
    staleDraftDays: DRAFT_STALE_DAYS,
    staleDrafts,
    drifted,
    driftStamps: stamps,
    closureCandidates,
    relationSpellings: relationFields.spellings,
    relationCandidates: relationFields.candidates,
    freshness: { source: freshness.source, reason: freshness.reason, committed, edited },
    cycles: cycles,
    cycleKinds: cycleKinds,
    cycleClasses: cycleClasses,
    hubs: hubDocuments(records, 10, { canonical: true }),
    mirrorFindings: mirrors.findings,
    mirrorGroups: mirrors.groups.length,
    canonicalDocuments: canonicalRecords.length,
    mirrorDocuments: records.filter((record) => record.mirrorOf).length,
    excludedDocuments: records.filter((record) => isExcluded(record.path, config)).length,
  };
}

/** The change dates of the named documents, or null when git cannot answer —
 *  the audit's own dates (git author date, or the edit day), the comparison
 *  signal of search and map. */
function changeDatesOf(projectDir, paths) {
  const freshness = gitChangeDates(projectDir, paths);
  return freshness.source === "git" ? freshness.dates : null;
}

/** The local calendar day of a corpus file's mtime, or null when it cannot be read. */
function mtimeDayOf(projectDir, relPath) {
  try {
    return localDay(statSync(join(projectDir, ...relPath.split("/"))).mtimeMs);
  } catch {
    return null;
  }
}

/** The text rendering of the audit report — the shape agents already read. */
function renderAudit(report) {
  const lines = ["kb-index audit"];
  lines.push(`duplicate ids within one domain (two records under one top-level directory share an id): ${report.duplicateIds.length}`);
  for (const { id, paths } of report.duplicateIds) {
    lines.push(`  ${id}`);
    for (const path of paths) lines.push(`    ${path}`);
  }
  lines.push(`template ids (placeholder-shaped *-NNN — not collisions): ${report.templateIds.length}`);
  for (const { id, paths } of report.templateIds) {
    lines.push(`  ${id}`);
    for (const path of paths) lines.push(`    ${path}`);
  }

  lines.push(`ambiguous refs (a relation token that matches several documents): ${report.ambiguousRefs.length}`);
  for (const { path, key, value, candidates } of report.ambiguousRefs) {
    lines.push(`  ${path} — ${key}: ${value} → ${candidates.join(", ")}`);
  }

  lines.push(`supersession (a supersedes edge whose target is missing, ambiguous, or not superseded): ${report.supersession.length}`);
  for (const finding of report.supersession.slice(0, 20)) lines.push(`  ${finding}`);

  lines.push(`broken links (a target that is neither a known document nor a file on disk, after percent-decoding): ${report.brokenLinks.length}`);
  for (const { path, target } of report.brokenLinks.slice(0, 20)) lines.push(`  ${path} → ${target}`);

  lines.push(
    `mirror groups (same content hash; the canonical member is the one outside the derived globs): ${report.mirrorGroups} group(s), ${report.canonicalDocuments} canonical document(s), ${report.mirrorDocuments} mirror record(s), ${report.excludedDocuments} excluded record(s) — neither is read`,
  );
  for (const finding of report.mirrorFindings.slice(0, 20)) {
    lines.push(`  ${finding.kind}: ${finding.members.join(", ")}`);
  }

  lines.push(`orphan documents (nothing points at them — no link and no relation resolves to them): ${report.orphans.length}`);
  lines.push(
    `weak orphans (strict orphans that only a mention reaches — a mention is not a relation): ${report.weakOrphans.length}`,
  );
  lines.push(
    `orphans when mentions are counted (strict orphans minus the weak ones): ${report.orphans.length - report.weakOrphans.length}`,
  );
  if (report.conventionOrphans.length > 0) {
    lines.push(`  under a conventions glob, exempt from the noise class: ${report.conventionOrphans.length}`);
  }
  const exempt = new Set(report.conventionOrphans);
  for (const path of report.orphans.filter((p) => !exempt.has(p)).slice(0, 20)) lines.push(`  ${path}`);

  lines.push(
    `dependency cycles (resolved relations that return to their start): ${report.cycles.length} — ${report.cycleClasses.declared} declared hierarchy (two records name each other as parent and child), ${report.cycleClasses.mutual} mutual depends_on, ${report.cycleClasses.unclassified} unclassified`,
  );
  const listed = report.cycles
    .map((cycle, i) => ({ cycle, kind: report.cycleKinds[i] }))
    .filter(({ kind }) => kind !== "declared")
    .slice(0, 20);
  for (const { cycle, kind } of listed) lines.push(`  ${kind}: ${[...cycle, cycle[0]].join(" → ")}`);

  lines.push(`status chains (an approved/accepted/active/final record resting on a draft/proposed one — its parent, its sole depends_on, or a proposed child): ${report.statusChains.length}`);
  for (const { path, key, target, status, targetStatus } of report.statusChains.slice(0, 20)) {
    lines.push(`  ${path} — ${key}: ${target} (${status} on ${targetStatus})`);
  }

  lines.push(
    `hub documents (most pointed at — in-degree by kind, ranked by markdown links, resolved relations and weave edges; a mention is shown but never makes a hub): ${report.hubs.length}`,
  );
  const marked = new Set(report.loadBearing);
  for (const { path, links, refs, weave, mentions } of report.hubs) {
    lines.push(
      `  ${path} — ${links} links in, ${refs} relations in${weave ? `, ${weave} weave in` : ""}, ${mentions} mentions in${marked.has(path) ? " [load-bearing]" : ""}`,
    );
  }
  lines.push(`load-bearing documents (marked load-bearing in the frontmatter): ${report.loadBearing.length}`);
  for (const path of report.loadBearing.slice(0, 20)) lines.push(`  ${path}`);

  lines.push(
    `drafts older than ${report.staleDraftDays} days (status draft and the last change — git author date, or the edit time of an uncommitted change — more than ${report.staleDraftDays} days before today): ${report.staleDrafts.length}`,
  );
  for (const path of report.staleDrafts.slice(0, 20)) lines.push(`  ${path}`);
  lines.push(`content changed after last-updated (the same change date is later than the frontmatter's last-updated): ${report.drifted.length}`);
  const stampOf = new Map((report.driftStamps || []).map((entry) => [entry.path, entry.stamp]));
  for (const path of report.drifted.slice(0, 20)) {
    const stamp = stampOf.get(path);
    lines.push(`  ${path}${stamp ? ` — change date ${stamp} is the correct last-updated` : ""}`);
  }
  lines.push(`plan-closure candidates (a document with Files lines and no Done line whose cited paths changed after last-updated): ${report.closureCandidates.length}`);
  for (const entry of report.closureCandidates.slice(0, 20)) {
    lines.push(`  ${entry.path} — ${entry.moved} of ${entry.cited} cited paths moved`);
  }
  lines.push(`relation field spellings (a hyphenated relation key read under its canonical name): ${report.relationSpellings.length}`);
  for (const entry of report.relationSpellings.slice(0, 20)) {
    lines.push(`  ${entry.path} — ${entry.field} → ${entry.canonical}`);
  }
  lines.push(`relation field candidates (a frontmatter key the resolver does not read whose value names a document): ${report.relationCandidates.length}`);
  for (const entry of report.relationCandidates.slice(0, 20)) {
    lines.push(`  ${entry.path} — ${entry.field}: ${entry.token}`);
  }
  lines.push(
    report.freshness.source === "git"
      ? `freshness (how the documents are dated): ${report.freshness.committed.length} by their last commit, ${report.freshness.edited.length} by an uncommitted change`
      : `freshness (how the documents are dated): n/a — ${report.freshness.reason}; the file mtime is the checkout time on a fresh clone, so stale drafts and drift are not reported`,
  );

  lines.push(`documents without gist (no description, no summary, no prose paragraph): ${report.withoutGist.length}`);
  for (const path of report.withoutGist.slice(0, 20)) lines.push(`  ${path}`);
  lines.push(`documents without anchor (no ## or ### section): ${report.withoutAnchor.length}`);
  for (const path of report.withoutAnchor.slice(0, 20)) lines.push(`  ${path}`);

  return lines.join("\n");
}

function cmdAudit(projectDir, options = {}) {
  const report = auditReport(projectDir);
  if (options.json) {
    out(`${JSON.stringify(report)}\n`);
    return;
  }
  out(`${renderAudit(report)}\n`);
}

/** The index-vs-disk divergence on demand — what a Stop block would say, printed
 *  without blocking. Answers "why does the gate complain" in one command. Two-stage
 *  like the gate: a file whose mtime and size still match is trusted from the index,
 *  only the suspects are re-read and hashed. */
function cmdStatus(projectDir) {
  const index = readIndex(projectDir);
  if (!index) {
    out("kb-index: no index — run build\n");
    return;
  }
  const files = selectPaths(listMarkdownFiles(projectDir), readConfig(projectDir));
  // One listing, one probe: the same two-stage comparison the gates run.
  const divergence = indexDivergence(projectDir, files) || { changed: [], added: [], missing: [] };

  const lines = [`kb-index: ${index.length} documents indexed, ${files.length} on disk`];
  const section = (name, list) => {
    lines.push(`${name}: ${list.length}`);
    for (const path of list.slice(0, 20)) lines.push(`  ${path}`);
  };
  section("changed", divergence.changed);
  section("added", divergence.added);
  section("missing", divergence.missing);
  const total = divergence.changed.length + divergence.added.length + divergence.missing.length;
  lines.push(total === 0 ? "index is fresh" : "index is stale — run build");
  out(`${lines.join("\n")}\n`);
}

/** The documents the index does not describe — the operational layer of a branch:
 *  what changed, appeared or vanished since the last build, each with its live face
 *  (read from the file, never from the index). Deterministic and read-only: it
 *  builds nothing and decides nothing about relevance. */
function cmdDelta(projectDir, options = {}) {
  const index = readIndex(projectDir);
  if (!index) {
    out("kb-index: no index — run build\n");
    return;
  }
  const config = readConfig(projectDir);
  const files = selectPaths(listMarkdownFiles(projectDir), config);
  const divergence = indexDivergence(projectDir, files) || { changed: [], added: [], missing: [] };
  const knownPaths = new Set(files);
  const byPath = new Map(index.map((record) => [record.path, record]));

  const faceOf = (path, record) => ({
    path,
    id: record.id || "",
    title: record.title || "",
    status: record.status || "",
    docType: record.docType || "",
    gist: record.gist || "",
    anchor: record.anchor ? { heading: record.anchor.heading, line: record.anchor.line } : null,
  });
  /** The live face of a document on disk — read from the file, never from the index. */
  const liveFace = (path) =>
    faceOf(
      path,
      buildRecord({
        path,
        content: readDoc(projectDir, path),
        knownPaths,
        mtime: mtimeOf(projectDir, path),
        excluded: isExcluded(path, config),
      }),
    );
  /** A file that is gone has no live face — the index record is what the agent still sees. */
  const indexedFace = (path) => faceOf(path, byPath.get(path) || {});

  const report = {
    changed: divergence.changed.map(liveFace),
    added: divergence.added.map(liveFace),
    missing: divergence.missing.map(indexedFace),
  };
  if (options.json) {
    out(`${JSON.stringify(report)}\n`);
    return;
  }

  const total = report.changed.length + report.added.length + report.missing.length;
  if (total === 0) {
    out("kb-index: index is in sync\n");
    return;
  }
  const lines = [
    `kb-index: ${total} documents differ from the index (${report.changed.length} changed, ${report.added.length} added, ${report.missing.length} removed)`,
  ];
  const section = (name, faces) => {
    for (const face of faces) {
      lines.push(`${name}: ${face.path}`);
      const tags = [face.status, face.docType].filter(Boolean).join("/");
      const anchor = face.anchor ? `  §${face.anchor.heading}:${face.anchor.line}` : "";
      lines.push(`  ${face.id || ""}  ${face.title || ""}${tags ? `  [${tags}]` : ""}${anchor}`.trimEnd());
      if (face.gist) lines.push(`  ${cut(face.gist, 200)}`);
    }
  };
  section("changed", report.changed);
  section("added", report.added);
  section("removed", report.missing);
  out(`${lines.join("\n")}\n`);
}

function cmdClean(projectDir) {
  rmSync(indexDir(projectDir), { recursive: true, force: true });
  out("kb-index: .kbindex removed\n");
}

function main(argv) {
  const args = parseArgs(argv);
  if (args.error) {
    note(`kb-index: ${args.error}\n`);
    process.exit(2);
  }
  const command = args._[0];

  if (args.help || !command) {
    note(
      [
        "usage: kb.mjs build|search|map|digest|health|related|path|status|delta|audit|clean [--project <dir>] [--limit <n>]",
        "        suggest <path|id>|--orphans|--all [--limit <n>] [--emit-patch] [--json]",
        "        graph [--kind <k>] [--mirrors] [--json]  ·  backlinks <path|id> [--json]",
        "        export [--write]  ·  lint [<prefix>]  ·  pass  ·  coverage",
        "        search [--status <s>] [--type <t>] [--service <s>] [--updated-since <date>]",
        "        map|digest|health|related|path|delta|audit|suggest|graph|backlinks|coverage|lint|pass|export [--json]",
        "  build              — rebuild the index, the sections and the maps, print the report",
        "  search <query>     — find documents by their face, then by their body sections;",
        "                       a word with a leading - must not appear; the filters narrow",
        "                       the corpus before the search",
        "  map <dir>          — print the map of a directory",
        "  digest <path|id>   — the live verdict over one document's digest and its",
        "                       body hash — the stamp to paste into digest-of",
        "  health             — the knowledge contract over the digestRequired",
        "                       namespaces: coverage, freshness, grounding",
        "  related <path|id>  — the documents linked to and from one document",
        "  path <a> <b>       — the shortest chain of documents between two documents",
        "  status             — the index-vs-disk divergence, without the gate",
        "  delta              — the documents the index does not describe: changed, added, removed, with their live faces",
        "  audit              — report on the quality of the data",
        "  suggest            — lexical neighbours from shared rare terms, read-only; --emit-patch prints a block to paste",
        "  graph · backlinks  — the typed edge list (link, mention, ref, weave) and who points at a document",
        "  export [--write]   — print or write the committed knowledge map (docs/KNOWLEDGE-MAP.md)",
        "  lint [<prefix>]    — the frontmatter contract as a report (never edits, exit 0)",
        "  pass · coverage    — record the link pass (.kbindex/link-pass.json) and derive its coverage verdict",
        "  clean              — remove .kbindex",
      ].join("\n") + "\n",
    );
    process.exit(command ? 0 : 2);
  }

  switch (command) {
    case "build":
      cmdBuild(args.project);
      break;
    case "status":
      cmdStatus(args.project);
      break;
    case "delta":
      cmdDelta(args.project, { json: args.json });
      break;
    case "search": {
      const query = args._.slice(1).join(" ").trim();
      if (!query) {
        note("kb-index: search needs a query\n");
        process.exit(2);
      }
      cmdSearch(args.project, query, args.limit, {
        json: args.json,
        face: args.face,
        updatedSince: args.updatedSince,
      });
      break;
    }
    case "map": {
      const dir = args._[1];
      if (!dir) {
        note("kb-index: map needs a directory\n");
        process.exit(2);
      }
      cmdMap(args.project, dir, { json: args.json });
      break;
    }
    case "digest": {
      const target = args._[1];
      if (!target) {
        note("kb-index: digest needs a document path or an id\n");
        process.exit(2);
      }
      cmdDigest(args.project, target, { json: args.json });
      break;
    }
    case "health":
      cmdHealth(args.project, { json: args.json });
      break;
    case "related": {
      const target = args._[1];
      if (!target) {
        note("kb-index: related needs a document path or an id\n");
        process.exit(2);
      }
      cmdRelated(args.project, target, { json: args.json });
      break;
    }
    case "path": {
      const [a, b] = args._.slice(1);
      if (!a || !b) {
        note("kb-index: path needs two documents (paths or ids)\n");
        process.exit(2);
      }
      cmdPath(args.project, a, b, { json: args.json });
      break;
    }
    case "suggest": {
      if (!args._[1] && !args.all && !args.orphans) {
        note("kb-index: suggest needs a document path or an id (or --orphans / --all)\n");
        process.exit(2);
      }
      cmdSuggest(args.project, args._[1], {
        json: args.json,
        limit: args.limit,
        limitSet: args.limitSet,
        all: args.all,
        orphans: args.orphans,
        emitPatch: args.emitPatch,
      });
      break;
    }
    case "graph":
      cmdGraph(args.project, { json: args.json, kind: args.kind, mirrors: args.mirrors });
      break;
    case "backlinks": {
      const target = args._[1];
      if (!target) {
        note("kb-index: backlinks needs a document path or an id\n");
        process.exit(2);
      }
      cmdBacklinks(args.project, target, { json: args.json });
      break;
    }
    case "export":
      cmdExport(args.project, { write: args.write });
      break;
    case "lint":
      cmdLint(args.project, args._[1], { json: args.json });
      break;
    case "pass":
      cmdPass(args.project, { json: args.json });
      break;
    case "coverage":
      cmdCoverage(args.project, { json: args.json });
      break;
    case "audit":
      cmdAudit(args.project, { json: args.json });
      break;
    case "clean":
      cmdClean(args.project);
      break;
    default:
      note(`kb-index: unknown command "${command}"\n`);
      process.exit(2);
  }
}

try {
  main(process.argv.slice(2));
} catch (error) {
  note(`kb-index: ${error && error.message ? error.message : error}\n`);
  process.exit(1);
}
