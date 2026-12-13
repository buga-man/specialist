/**
 * kb-staleness.mjs — the index-vs-disk divergence, one implementation for every
 * consumer: the Stop gates, git-watch, `kb.mjs status`, `kb.mjs delta` and the
 * search stamp. It lives beside the skill because hooks import from the skill,
 * never the reverse; hooks/lib/kb-gate-core.mjs re-exports it under its old name.
 *
 * Two-stage: a record whose mtime and size still match the file is trusted — only
 * the suspects are re-read and hashed.
 *
 * Fail-safe: a missing or broken index reads as "no verdict" (null).
 */
import { statSync } from "node:fs";
import { join } from "node:path";
import { comparableState, compareIndex, selectPaths } from "./kb-core.mjs";
import { computeHash, listMarkdownFiles, readConfig, readDoc, readIndex } from "./kb-fs.mjs";

/** True when the file on disk still has the mtime and size the index recorded —
 *  then its content hash is trusted from the index without re-reading the file. */
function unchanged(projectDir, path, record) {
  const { bytes, mtime } = record;
  if (!Number.isFinite(bytes) || !Number.isFinite(mtime) || mtime <= 0) return false;
  try {
    const stats = statSync(join(projectDir, ...String(path).split("/")));
    return stats.size === bytes && stats.mtimeMs === mtime;
  } catch {
    return false; // unreadable/missing — treat as changed; compareIndex will sort it out
  }
}

/**
 * The staleness verdict, or null when there is no index or it matches the disk.
 *
 * @param {string} projectDir
 * @param {string[]} [paths] — the corpus paths, when the caller has already listed them.
 * @returns {{ changed: string[], added: string[], missing: string[] } | null}
 */
export function indexDivergence(projectDir, paths) {
  const index = readIndex(projectDir);
  if (!index) return null;
  const config = readConfig(projectDir);
  // Both comparison sides hide the excluded paths (build keeps their stub records,
  // a caller's ready list keeps the excluded files) — an excluded edit never counts,
  // a stub never reads as missing.
  const { index: compared, corpus } = comparableState(
    index,
    paths || selectPaths(listMarkdownFiles(projectDir), config),
    config,
  );

  const byPath = new Map(compared.map((record) => [record.path, record]));
  const disk = corpus.map((path) => {
    const record = byPath.get(path);
    if (record && !unchanged(projectDir, path, record)) {
      // mtime+size drifted (or the record predates them) — re-hash to be sure.
      return { path, hash: computeHash(readDoc(projectDir, path)) };
    }
    return { path, hash: record ? record.hash : computeHash(readDoc(projectDir, path)) };
  });

  const { changed, added, missing } = compareIndex(compared, disk);
  if (!changed.length && !added.length && !missing.length) return null;
  return { changed, added, missing };
}
