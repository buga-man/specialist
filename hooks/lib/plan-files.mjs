/**
 * plan-files.mjs — the I/O discovery of plan files under both layouts.
 *
 * A plan lives either in the legacy flat directory (`docs/plans/*.md`) or in its
 * chain dossier (`docs/chains/<slug>/plans/*.md`). The gates and the orientation
 * hook read the same list; the registry (skills/dispatch/scripts/artifacts.mjs) owns
 * the path templates, this module owns the disk walk.
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const isDir = (p) => {
  try {
    return existsSync(p) && statSync(p).isDirectory();
  } catch {
    return false;
  }
};

/** Repo-relative posix paths of every plan file, sorted. Never throws. */
export function planFiles(projectDir) {
  const out = [];
  const addMarkdown = (dir, prefix) => {
    let names = [];
    try {
      names = readdirSync(dir);
    } catch {
      return;
    }
    for (const f of names) {
      if (f.toLowerCase().endsWith(".md")) out.push(prefix + "/" + f);
    }
  };
  addMarkdown(join(projectDir, "docs", "plans"), "docs/plans");
  const chainsDir = join(projectDir, "docs", "chains");
  if (isDir(chainsDir)) {
    let slugs = [];
    try {
      slugs = readdirSync(chainsDir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort();
    } catch {
      slugs = [];
    }
    for (const slug of slugs) {
      const plansDir = join(chainsDir, slug, "plans");
      if (isDir(plansDir)) addMarkdown(plansDir, "docs/chains/" + slug + "/plans");
    }
  }
  return out.sort();
}

/** Absolute path of a plan ref returned by planFiles. */
export function planAbsPath(projectDir, rel) {
  return join(projectDir, ...String(rel).split("/"));
}
