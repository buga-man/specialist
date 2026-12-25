/**
 * kb-build.mjs — the in-memory build of the index, the maps and the section
 * statistics of a project: the readers the CLI and the export/parity path share.
 *
 * Readers only, zero writes: `kb.mjs build` writes the artifacts, `kb.mjs export`
 * and `compliance.mjs` render the committed knowledge map from the same fresh
 * build, so an export can never disagree with the parity check because one of
 * them read a stale `index.json`.
 *
 * Incremental by default: a document whose mtime and size still match the
 * previous index record is reused without re-reading the file (the sections
 * artifact is reused with it). The entity artifact records the documents the
 * entity pass scanned, so an entity-free document is distinguished from one
 * the artifact predates: a reused record whose entities the entity artifact
 * does not hold is re-read for them only when it is not in the scanned list,
 * so a missing or deleted `entities.json` repopulates instead of emptying the
 * map while an unchanged entity-free document is never opened again. The
 * `reused` counter counts documents whose file was not read at all. A full
 * re-extract happens when the corpus file set changed, the index configuration
 * changed (fingerprint mismatch), or a record predates the mtime/bytes fields —
 * those also change every derived value, so nothing may be trusted.
 *
 * Fail-safe: a missing or corrupt artifact reads as "no previous index" — the
 * build simply computes everything.
 */
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  buildMaps,
  buildRecord,
  buildSections,
  brokenLinks,
  computeHash,
  decodePath,
  INDEX_SHAPE_VERSION,
  isExcluded,
  parseFrontmatter,
  RELATION_FIELDS,
  resolveRefs,
  selectPaths,
} from "./kb-core.mjs";
import { buildEntityMap, documentEntities } from "./kb-entities.mjs";
import {
  gitChangeDates,
  listMarkdownFiles,
  readConfig,
  readDoc,
  readEntities,
  readIndexMeta,
  readSections,
} from "./kb-fs.mjs";
import { markMirrors } from "./kb-mirrors.mjs";

/** The frontmatter fields that hold relations between documents. */
export const REF_KEYS = RELATION_FIELDS;

/** The modification time of a file, 0 when it cannot be read. */
export function mtimeOf(projectDir, relPath) {
  try {
    return statSync(join(projectDir, ...relPath.split("/"))).mtimeMs;
  } catch {
    return 0;
  }
}

/** The size of a file on disk — the second half of the stat gate (with mtime); a stat
 *  is cheap, reading the content is what the gate exists to avoid. */
export function sizeOf(projectDir, path) {
  try {
    return statSync(join(projectDir, ...path.split("/"))).size;
  } catch {
    return -1;
  }
}

/** The directory of a path; "" for the project root. */
function dirOf(path) {
  const cut = path.lastIndexOf("/");
  return cut === -1 ? "" : path.slice(0, cut);
}

/**
 * Builds the index, the maps and the section statistics of a project in memory.
 *
 * @param {string} projectDir — the project root.
 * @param {{ trackedOnly?: boolean }} [options] — `trackedOnly` builds from the
 *   tracked corpus only (no untracked drafts): the committed knowledge map and
 *   the parity check use it, so the map is reproducible from a clean clone.
 * @returns {{ records: object[], maps: Map<string, string>, refs: object,
 *   mirrors: { groups: object[], findings: object[] }, dirs: number,
 *   sections: object[], sectionCount: number, reused: number, scanned: string[],
 *   configFingerprint: string, config: object }} `scanned` lists the document
 *   paths the entity pass covered (entity-free documents included).
 */
export function buildIndex(projectDir, options = {}) {
  const config = readConfig(projectDir);
  const files = selectPaths(listMarkdownFiles(projectDir, options), config);
  const knownPaths = new Set(files);
  // The record shape rides in the fingerprint: after a shape bump (aliases,
  // stop-words) the incremental path refuses the previous index and rebuilds.
  const fingerprint = computeHash(JSON.stringify({ ...config, shape: INDEX_SHAPE_VERSION }));
  const previousMeta = readIndexMeta(projectDir);
  const previous = new Map((previousMeta?.records ?? []).map((record) => [record.path, record]));
  const prevSections = new Map((readSections(projectDir)?.docs ?? []).map((entry) => [entry.path, entry]));
  const reuseAllowed =
    previousMeta?.config === fingerprint && previousMeta?.records?.length !== undefined;
  const corpusChanged =
    previous.size !== knownPaths.size || [...knownPaths].some((path) => !previous.has(path));
  const reusable = reuseAllowed && !corpusChanged;

  const records = [];
  const sections = [];
  const entityDocs = [];
  // A reused record keeps its identifiers: the previous artifact is inverted back to
  // path → entities, so an incremental build does not re-read the document for them.
  const entitiesArtifact = readEntities(projectDir);
  const previousEntities = new Map();
  for (const entry of entitiesArtifact?.entities ?? []) {
    for (const doc of entry.documents || []) {
      if (!previousEntities.has(doc.path)) previousEntities.set(doc.path, []);
      previousEntities.get(doc.path).push({ entity: entry.entity, kind: entry.kind, line: doc.line });
    }
  }
  // The entity artifact's scanned paths: "this document has no identifiers" is
  // distinct from "the artifact predates this document" — only the second re-reads.
  const scannedEntities = new Set(
    Array.isArray(entitiesArtifact?.scanned) ? entitiesArtifact.scanned.map(String) : [],
  );
  let sectionCount = 0;
  let reused = 0;
  const scanned = [];

  for (const path of files) {
    const prev = reusable ? previous.get(path) : null;
    const mtime = mtimeOf(projectDir, path);
    const excluded = isExcluded(path, config);
    const prevExcludedShape = Boolean(prev) && !prev.gist && !prev.anchor && !(prev.links || []).length;
    const stateMatches = Boolean(prev) && excluded === prevExcludedShape;

    if (prev && stateMatches && prev.mtime === mtime && prev.bytes === sizeOf(projectDir, path)) {
      records.push({ ...prev, refs: [] }); // refs are recomputed for every record below
      let read = false;
      if (config.bodySearch && !excluded) {
        const sec = prevSections.get(path);
        if (sec) {
          sections.push(sec);
          sectionCount += sec.sections.length;
        } else {
          const entry = buildSections(path, readDoc(projectDir, path));
          read = true;
          if (entry) {
            sections.push(entry);
            sectionCount += entry.sections.length;
          }
        }
      }
      if (!excluded) {
        scanned.push(path);
        if (previousEntities.has(path)) {
          entityDocs.push({ path, entities: previousEntities.get(path) });
        } else if (!scannedEntities.has(path)) {
          // The entity artifact is missing or predates this document: an
          // incremental reuse must never silently drop its identifiers.
          const content = readDoc(projectDir, path);
          read = true;
          const parsed = parseFrontmatter(content);
          const entities = documentEntities(parsed.body, parsed.bodyStartLine, parsed.data, config.entityFields);
          if (entities.length) entityDocs.push({ path, entities });
        }
      }
      if (!read) reused++;
      continue;
    }

    const content = readDoc(projectDir, path);
    records.push(buildRecord({ path, content, knownPaths, mtime, excluded }));
    if (!excluded) {
      scanned.push(path);
      const parsed = parseFrontmatter(content);
      entityDocs.push({ path, entities: documentEntities(parsed.body, parsed.bodyStartLine, parsed.data, config.entityFields) });
    }
    if (config.bodySearch && !excluded) {
      const entry = buildSections(path, content);
      if (entry) {
        sections.push(entry);
        sectionCount += entry.sections.length;
      }
    }
  }

  // The mirror pass runs before the refs: a mirror repeats its canonical
  // document's id and slug, and resolving before the mark would make every
  // token that names the source ambiguous.
  const mirrors = markMirrors(records, config.derived);
  const refs = resolveRefs(records, REF_KEYS);
  for (const record of records) record.refs = refs.refs[record.path] || [];

  const dirs = new Set(records.map((record) => dirOf(record.path))).size;
  // The stored maps carry the change dates — the comparison signal of the
  // time-weight-edge doctrine; one helper call per build, silent when git
  // cannot answer (the maps keep today's shape).
  const freshness = gitChangeDates(projectDir, records.map((record) => record.path));
  return {
    records,
    maps: buildMaps(records, config.gistMaxChars, freshness.source === "git" ? freshness.dates : null),
    refs,
    mirrors,
    dirs,
    sections,
    sectionCount,
    entities: buildEntityMap(entityDocs),
    reused,
    scanned,
    configFingerprint: fingerprint,
    config,
  };
}

/**
 * The dead cross-references of the corpus: a link target that resolves to no
 * known document and does not exist on disk. The same rule the audit prints —
 * a target holding `<placeholder>` is template prose, a directory or image is
 * not a dead document reference, and a percent-encoded target is checked both
 * ways.
 *
 * @param {string} projectDir — the project root.
 * @param {Array<{ path: string }>} records — the records of the corpus.
 * @param {object} [config] — the index configuration when the caller already
 *   holds it; otherwise `.kbindex.json` is read once here, never per record.
 * @returns {Array<{ path: string, target: string }>} sorted by path and target.
 */
export function collectBrokenLinks(projectDir, records, config = readConfig(projectDir)) {
  const known = new Set(records.map((record) => record.path));
  const broken = [];
  for (const record of records) {
    if (isExcluded(record.path, config)) continue;
    for (const target of brokenLinks(readDoc(projectDir, record.path), record.path, known)) {
      if (/[<>]/.test(target)) continue;
      if (existsSync(join(projectDir, ...target.split("/")))) continue;
      const decoded = decodePath(target);
      if (decoded !== target && existsSync(join(projectDir, ...decoded.split("/")))) continue;
      broken.push({ path: record.path, target });
    }
  }
  return broken.sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1 : a.target < b.target ? -1 : a.target > b.target ? 1 : 0,
  );
}
