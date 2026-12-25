/**
 * kb-fs.mjs — the file and git layer of the kb-index skill.
 *
 * Everything the pure core (kb-core.mjs) must not do: reading files, listing
 * the markdown of a project, asking git for its root, writing the generated
 * index and maps.
 *
 * The index lives in .kbindex/ of the project and is never committed. Only
 * that directory is written.
 *
 * Fail-safe: a missing file reads as an empty text, a broken index reads as
 * null, and a project without git falls back to a walk of the file system.
 * A discarded artifact — corrupt, oversized, or foreign to the on-disk schema —
 * warns once to stderr per project, then reads as missing (rebuilt).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { computeHash, digestIssues, digestState, parseDigest, parseFrontmatter } from "./kb-core.mjs";

export { computeHash };

/** Directories that never hold documents of the corpus. */
const SKIP_DIRS = new Set([".git", "node_modules", ".kbindex", "dist", "build", "vendor", ".claude"]);

/** The on-disk contract marker `writeIndex`/`writeSections` stamp (`"schema": 1`):
 *  a parsed artifact whose marker is missing or foreign was not written by this
 *  skill and reads as no artifact — rebuilt. Not kb.mjs's INDEX_SHAPE_VERSION,
 *  which rides the config fingerprint; this constant only marks the file family. */
const INDEX_SCHEMA = 1;

/** Whole-file read caps: the generated index artifacts (the hooks read
 *  index.json at every Stop — the same 64 MiB the hooks' maxBuffer convention
 *  uses) and a single document (16 MiB of markdown is a corpus, not a face).
 *  Over the cap the file reads as missing/corrupt — rebuilt or skipped. */
const MAX_INDEX_BYTES = 64 * 1024 * 1024;
const MAX_DOC_BYTES = 16 * 1024 * 1024;

/** One stderr line per project per process: a discarded artifact is rebuilt,
 *  and silent discarding hides why the corpus went stale. */
const warnedProjects = new Set();
function warnDiscard(projectDir, what) {
  if (warnedProjects.has(projectDir)) return;
  warnedProjects.add(projectDir);
  console.error(`kb-index: ${what} — rebuilding`);
}

/** The directory of the generated index inside a project. */
export function indexDir(projectDir) {
  return join(projectDir, ".kbindex");
}

/** The root of the git repository the directory belongs to, or null. */
export function gitRoot(cwd) {
  const result = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8" });
  if (result.error || result.status !== 0) return null;
  return result.stdout.trim() || null;
}

/**
 * The checked-out branch's short name, "HEAD" when detached, or null when git
 * cannot answer (no repository, a failed spawn). Never throws.
 *
 * A repository without commits has no HEAD to resolve — `git rev-parse` fails
 * there — but git still knows which branch it is on, so the unborn branch is
 * answered by `git branch --show-current`. The answer is a branch name exactly
 * as git prints it: no glob, no `refs/heads/` prefix.
 *
 * @param {string} projectDir
 * @returns {string | null}
 */
export function currentBranch(projectDir) {
  const opts = { cwd: projectDir, encoding: "utf8", windowsHide: true };
  const result = spawnSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], opts);
  if (!result.error && result.status === 0) return result.stdout.trim() || null;
  const unborn = spawnSync("git", ["branch", "--show-current"], opts);
  if (unborn.error || unborn.status !== 0) return null;
  return unborn.stdout.trim() || null;
}

/** Every markdown file of a project, relative and posix, sorted. */
export function listMarkdownFiles(projectDir, options = {}) {
  const files = gitMarkdownFiles(projectDir, options);
  if (files) return files;
  return walkMarkdown(projectDir, projectDir);
}

/** The markdown files git knows about, or null when git cannot answer.
 *  `--cached` also lists files deleted from the worktree but still in the index —
 *  they are filtered out here, so a deletion never indexes as an empty document. */
function gitMarkdownFiles(projectDir, options = {}) {
  if (!gitRoot(projectDir)) return null;
  // `--others` brings the uncommitted drafts in — the working-tree index wants
  // them; `trackedOnly` drops them, because the committed knowledge map must be
  // reproducible from a clean clone (an untracked file exists on one machine
  // only and would break the map parity check there).
  const args = options.trackedOnly
    ? ["ls-files", "-z", "--cached", "--", "*.md"]
    : ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "*.md"];
  const result = spawnSync("git", args, { cwd: projectDir, encoding: "utf8" });
  if (result.error || result.status !== 0) return null;
  return [
    ...new Set(
      result.stdout
        .split("\0")
        .filter(Boolean)
        .map((path) => path.split("\\").join("/"))
        .filter((path) => !path.split("/").some((segment) => SKIP_DIRS.has(segment)))
        .filter((path) => existsSync(join(projectDir, ...path.split("/")))),
    ),
  ].sort();
}

/**
 * The change dates of documents — the dates the freshness predicates read.
 *
 * A document's change date is the latest git **author** date among the commits
 * that touch it: the committer date moves to today for every commit a rebase
 * or an amend carries, the author date survives. A path the worktree diff
 * names (an uncommitted change), or that no commit named (untracked), is
 * dated by the local calendar day of its file mtime — the day of the edit,
 * not of a checkout.
 *
 * When git cannot answer — no repository, a shallow history, a failed walk,
 * an output over the budget — the answer is silence: `source: "none"` with the
 * reason, an empty map. An mtime fallback would be the old wrong answer: on a
 * fresh clone every mtime is the checkout time.
 *
 * A constant three spawns, never one per file; the history walk is bounded by
 * the `<trees>` pathspec (the top-level segments of the requested paths) and
 * an explicit `maxBuffer` (the default budget is 1 MiB and stops a real
 * repository's walk with `ENOBUFS`). Every listing runs with `-z` — under the
 * default `core.quotepath` git octal-quotes a non-ASCII path — and with
 * `--relative` and the project as its working directory, so a project that is
 * a subdirectory of its repository still gets project-relative keys.
 *
 * @param {string} projectDir
 * @param {string[]} paths — project-relative posix paths.
 * @param {{ maxBuffer?: number }} [options]
 * @returns {{ source: "git" | "none", reason: string, dates: Map<string, string> }}
 *          `dates` maps each path to `YYYY-MM-DD`; empty when `source` is `"none"`.
 */
export function gitChangeDates(projectDir, paths, options = {}) {
  const dates = new Map();
  const list = [...new Set(paths.map((p) => String(p)))];
  if (list.length === 0) return { source: "none", reason: "no paths to date", dates };
  const spawnOpts = {
    cwd: projectDir,
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: options.maxBuffer ?? 256 * 1024 * 1024,
  };

  const shallow = spawnSync("git", ["rev-parse", "--is-shallow-repository"], spawnOpts);
  if (shallow.error || shallow.status !== 0) return { source: "none", reason: "not a git repository", dates };
  if (shallow.stdout.trim() === "true") return { source: "none", reason: "shallow history", dates };

  const trees = [...new Set(list.map((p) => p.split("/")[0]))];

  // One history walk over the corpus's trees. `D<date>` opens a record, every
  // other token is a path; a path keeps the latest date of the records naming it.
  const log = spawnSync(
    "git",
    ["log", "--format=D%as", "--name-only", "-z", "--relative", "--", ...trees],
    spawnOpts,
  );
  if (log.error || log.status !== 0) {
    const code = log.error?.code ?? log.status;
    return { source: "none", reason: `the history walk failed (${code})`, dates };
  }
  let current = "";
  for (const token of log.stdout.split("\0")) {
    const line = token.replace(/^[\r\n]+/, "");
    if (!line) continue;
    const dated = /^D(\d{4}-\d{2}-\d{2})$/.exec(line);
    if (dated) {
      current = dated[1];
      continue;
    }
    if (current && (!dates.has(line) || line > dates.get(line))) dates.set(line, current);
  }

  // The worktree diff names the paths with an uncommitted change.
  const diff = spawnSync(
    "git",
    ["diff-index", "--name-only", "-z", "--relative", "HEAD", "--", ...trees],
    spawnOpts,
  );
  const changed = new Set(
    (diff.error ? "" : diff.stdout)
      .split("\0")
      .map((line) => line.replace(/^[\r\n]+/, ""))
      .filter(Boolean),
  );

  // An edited path (the diff named it) or an uncommitted one (no record named
  // it) is dated by the local calendar day of its mtime — local, not UTC.
  for (const path of list) {
    if (!changed.has(path) && dates.has(path)) continue;
    const stat = statOf(projectDir, path);
    if (stat) dates.set(path, localDay(stat.mtimeMs));
  }
  return { source: "git", reason: "", dates };
}

/** The local calendar day of a timestamp: `YYYY-MM-DD` in the machine's zone —
 *  an evening edit must not read as yesterday. */
export function localDay(ms) {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Every markdown file under a directory, skipping the service ones. Symlinks are
 *  resolved: file symlinks ending in .md count, directory symlinks are walked —
 *  with a seen-set so a cycle cannot recurse forever. */
function walkMarkdown(root, current, seen = new Set()) {
  const files = [];
  let entries;
  try {
    entries = readdirSync(current, { withFileTypes: true });
  } catch {
    return files;
  }
  const real = (() => {
    try {
      return realpathSync(current);
    } catch {
      return current;
    }
  })();
  if (seen.has(real)) return files; // symlink cycle — already walked
  seen.add(real);
  for (const entry of entries) {
    const path = join(current, entry.name);
    let kind = entry.isDirectory() ? "dir" : entry.isFile() && entry.name.endsWith(".md") ? "file" : null;
    if (!kind && entry.isSymbolicLink()) {
      try {
        const target = statSync(path); // follows the link
        kind = target.isDirectory() ? "dir" : target.isFile() && entry.name.endsWith(".md") ? "file" : null;
      } catch {
        kind = null; // broken symlink — skip
      }
    }
    if (kind === "dir") {
      if (SKIP_DIRS.has(entry.name)) continue;
      files.push(...walkMarkdown(root, path, seen));
      continue;
    }
    if (kind !== "file") continue;
    files.push(relative(root, path).split(sep).join("/"));
  }
  return files.sort();
}

/** The text of a document; a missing file reads as an empty text. A file over
 *  the read cap reads as missing too — the corpus is never whole-read into
 *  memory through one document. A leading UTF-8 BOM is stripped: Notepad and
 *  PowerShell write one by default on Windows, and "\uFEFF---" would fail the
 *  frontmatter check so silently that the whole document loses its metadata
 *  (the hash covers the stripped text — a BOM flip re-indexes the file, as a
 *  content change should). */
export function readDoc(projectDir, relPath, options = {}) {
  const abs = join(projectDir, ...String(relPath).split("/"));
  try {
    if (statSync(abs).size > (options.maxBytes ?? MAX_DOC_BYTES)) {
      warnDiscard(projectDir, "oversized document read as missing");
      return "";
    }
    return readFileSync(abs, "utf8").replace(/^\uFEFF/, "");
  } catch {
    return "";
  }
}

/** The records of the index, or null when there is no usable index. */
export function readIndex(projectDir) {
  return readIndexMeta(projectDir)?.records ?? null;
}

/**
 * The live digest verdict of one document, read from the file rather than from
 * the index: the index may lag an edit, and the stamp must reflect the current
 * body. A missing file or one without frontmatter reads as state "none".
 *
 * @param {string} projectDir
 * @param {string} relPath
 * @returns {{ digest: string[], digestOf: string, bodyHash: string, issues: string[], state: string }}
 */
export function readDigest(projectDir, relPath) {
  const { data, body } = parseFrontmatter(readDoc(projectDir, relPath));
  const digest = parseDigest(data);
  const digestOf = typeof data["digest-of"] === "string" ? data["digest-of"] : "";
  const bodyHash = computeHash(body);
  return {
    digest,
    digestOf,
    bodyHash,
    issues: digestIssues(digest, body),
    state: digestState({ digest, digestOf, bodyHash }),
  };
}

/** The stat of a corpus file, or null when it cannot be read. */
function statOf(projectDir, relPath) {
  try {
    return statSync(join(projectDir, ...String(relPath).split("/")));
  } catch {
    return null;
  }
}

/**
 * The two-stage digest verdict: a record whose mtime and size still match the
 * file is trusted — the verdict is read from the record's four fields; a
 * suspect (the file changed after the build, the record predates the digest
 * fields — a shape older than 3 — or there is no record at all) is re-read
 * from the file with `readDigest`.
 *
 * @param {string} projectDir
 * @param {string} relPath
 * @param {Record<string, unknown> | null} record — the index record, when there is one.
 * @returns {{ digest: string[], digestOf: string, bodyHash: string, issues: string[], state: string }}
 */
export function digestVerdict(projectDir, relPath, record) {
  const stat = statOf(projectDir, relPath);
  if (
    record &&
    Array.isArray(record.digest) &&
    typeof record.digestOf === "string" &&
    Array.isArray(record.digestIssues) &&
    stat &&
    Number.isFinite(record.mtime) &&
    record.mtime > 0 &&
    record.mtime === stat.mtimeMs &&
    record.bytes === stat.size
  ) {
    return {
      digest: record.digest,
      digestOf: record.digestOf,
      bodyHash: record.bodyHash,
      issues: record.digestIssues,
      state: digestState(record),
    };
  }
  return readDigest(projectDir, relPath);
}

/** The whole index artifact (records plus the build metadata), or null when
 *  there is no usable index. An unreadable file (over the cap, unparseable)
 *  and one whose "schema" marker is missing or foreign all read as no index —
 *  the build rebuilds; each kind of discard warns once to stderr per project.
 *  A file that is simply absent stays silent — no index is the normal first run. */
export function readIndexMeta(projectDir, options = {}) {
  const file = join(indexDir(projectDir), "index.json");
  try {
    if (statSync(file).size > (options.maxBytes ?? MAX_INDEX_BYTES)) {
      warnDiscard(projectDir, "oversized index discarded");
      return null;
    }
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    if (!parsed || parsed.schema !== INDEX_SCHEMA) {
      warnDiscard(projectDir, "foreign index schema discarded");
      return null;
    }
    if (!Array.isArray(parsed.records)) return null;
    return parsed;
  } catch (error) {
    if (error?.code !== "ENOENT") warnDiscard(projectDir, "corrupt index discarded");
    return null;
  }
}

/** The configuration keys readConfig knows. A key outside this set is ignored —
 *  and named once on stderr, because a misspelled key disables a feature in
 *  silence. */
const KNOWN_CONFIG_KEYS = new Set([
  "roots",
  "include",
  "exclude",
  "digestRequired",
  "conventions",
  "baseBranches",
  "derived",
  "gistMaxChars",
  "bodySearch",
  "knowledgeMap",
  "knowledgeGraph",
  "linkPass",
  "docTypes",
  "statuses",
  "entityFields",
]);

const warnedConfigProjects = new Set();

/** One stderr line per project per process naming the unknown keys — a config
 *  that never turns restrictive by accident, and never nags either. */
function warnUnknownKeys(projectDir, parsed) {
  if (warnedConfigProjects.has(projectDir)) return;
  const unknown = Object.keys(parsed)
    .filter((key) => !KNOWN_CONFIG_KEYS.has(key))
    .sort();
  if (!unknown.length) return;
  warnedConfigProjects.add(projectDir);
  for (const key of unknown) console.error(`kb-index: unknown .kbindex.json key "${key}" — ignored`);
}

/** The configuration of the index, with the defaults for what is not set. */
export function readConfig(projectDir) {
  const config = { roots: [], include: [], exclude: [], digestRequired: [], conventions: [], baseBranches: [], derived: [], gistMaxChars: 120, bodySearch: true, knowledgeMap: "docs/KNOWLEDGE-MAP.md", knowledgeGraph: "docs/KNOWLEDGE-MAP.html", linkPass: "report", docTypes: [], statuses: [], entityFields: ["source", "origin"] };
  try {
    const raw = readFileSync(join(projectDir, ".kbindex.json"), "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return config;
    warnUnknownKeys(projectDir, parsed);
    for (const field of ["roots", "include", "exclude", "digestRequired", "conventions", "baseBranches", "derived", "docTypes", "statuses", "entityFields"]) {
      if (Array.isArray(parsed[field])) config[field] = parsed[field].map((item) => String(item));
    }
    if (Number.isFinite(parsed.gistMaxChars) && parsed.gistMaxChars > 0) {
      config.gistMaxChars = Math.floor(parsed.gistMaxChars);
    }
    if (typeof parsed.bodySearch === "boolean") config.bodySearch = parsed.bodySearch;
    if (typeof parsed.knowledgeGraph === "string" && parsed.knowledgeGraph.trim()) {
      config.knowledgeGraph = parsed.knowledgeGraph.trim().replace(/\\/g, "/").replace(/^\/+/, "");
    }
    if (typeof parsed.knowledgeMap === "string" && parsed.knowledgeMap.trim()) {
      config.knowledgeMap = parsed.knowledgeMap.trim().replace(/\\/g, "/").replace(/^\/+/, "");
    }
    // The gate's third half is opt-in: "report" (default) or "enforce"; anything
    // else reads as the safe default — a malformed value never turns a gate on.
    if (parsed.linkPass === "enforce" || parsed.linkPass === "report") config.linkPass = parsed.linkPass;
  } catch {
    /* no configuration — the defaults cover the whole project */
  }
  return config;
}

/**
 * Writes the index. The file is the public contract of the skill: other hooks
 * read it, so its shape is versioned by the "schema" field; build metadata
 * (e.g. the configuration fingerprint for incremental rebuilds) rides along
 * as extra top-level fields the contract readers ignore. Written compactly:
 * the machine contract is read by hooks at every Stop, and on a corpus of
 * thousands of documents the indentation doubles the file.
 */
export function writeIndex(projectDir, records, meta = {}) {
  const dir = indexDir(projectDir);
  mkdirSync(dir, { recursive: true });
  const text = `${JSON.stringify({ schema: 1, ...meta, records })}\n`;
  writeFileSync(join(dir, "index.json"), text, { encoding: "utf8" });
  // The index ignores itself: nothing of it ever reaches git.
  writeFileSync(join(dir, ".gitignore"), "*\n", { encoding: "utf8" });
}

/** Writes the maps of the corpus; the maps of the previous run are removed. */
export function writeMaps(projectDir, maps) {
  const dir = join(indexDir(projectDir), "maps");
  rmSync(dir, { recursive: true, force: true });
  for (const [mapDir, content] of maps) {
    const target =
      mapDir === ""
        ? join(dir, "INDEX.md")
        : join(dir, ...mapDir.split("/"), "INDEX.md");
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content, { encoding: "utf8" });
  }
}

/**
 * Writes the section statistics — the derived artifact of the body search.
 * It holds no text of any document: only per-section term counts, headings
 * and lines. An empty list is written as well, so a stale artifact never
 * survives a rebuild with the body search turned off. Written compactly: on
 * a corpus of thousands of documents the indentation would double the file.
 */
export function writeSections(projectDir, docs) {
  const dir = indexDir(projectDir);
  mkdirSync(dir, { recursive: true });
  const text = `${JSON.stringify({ schema: 1, docs })}\n`;
  writeFileSync(join(dir, "sections.json"), text, { encoding: "utf8" });
}

/** The link-pass ledger path inside the store. */
function linkPassPath(projectDir) {
  return join(indexDir(projectDir), "link-pass.json");
}

/**
 * Reads the link-pass ledger. A missing file is `null`; a corrupt one or one
 * with a foreign schema is `{ entries: empty, corrupt: true }` — the caller
 * decides what silence means, and no verdict is ever trusted from this file.
 *
 * @param {string} projectDir
 * @returns {{ entries: Map<string, { path: string, hash: string, proposals: string[] }>, corrupt: boolean } | null}
 */
export function readLinkPass(projectDir) {
  const file = linkPassPath(projectDir);
  try {
    if (statSync(file).size > MAX_INDEX_BYTES) return { entries: new Map(), corrupt: true };
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    if (!parsed || typeof parsed !== "object" || parsed.schema !== 1 || !Array.isArray(parsed.entries)) {
      return { entries: new Map(), corrupt: true };
    }
    const entries = new Map();
    for (const entry of parsed.entries) {
      if (!entry || typeof entry.path !== "string" || typeof entry.hash !== "string") continue;
      const proposals = Array.isArray(entry.proposals) ? entry.proposals.map((item) => String(item)).sort() : [];
      entries.set(entry.path, { path: entry.path, hash: entry.hash, proposals });
    }
    return { entries, corrupt: false };
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    return { entries: new Map(), corrupt: true };
  }
}

/**
 * Writes the link-pass ledger deterministically: entries and proposals sorted,
 * no timestamps — a second pass over an unchanged corpus leaves the file
 * byte-identical. Derived and erasable, inside the self-ignoring store.
 */
export function writeLinkPass(projectDir, entries) {
  const dir = indexDir(projectDir);
  mkdirSync(dir, { recursive: true });
  const sorted = entries
    .map((entry) => ({
      path: entry.path,
      hash: entry.hash,
      proposals: [...(entry.proposals || [])].sort(),
    }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  writeFileSync(linkPassPath(projectDir), `${JSON.stringify({ schema: 1, entries: sorted })}\n`, {
    encoding: "utf8",
  });
}

/**
 * Writes the identifier map — paths and lines only, never the text around them.
 * `scanned` names every document path the entity pass covered, entity-free ones
 * included, so an incremental build tells "no entities" from "not scanned".
 */
export function writeEntities(projectDir, entities, scanned = []) {
  const dir = indexDir(projectDir);
  mkdirSync(dir, { recursive: true });
  const paths = Array.isArray(scanned) ? scanned.map(String) : [];
  writeFileSync(
    join(dir, "entities.json"),
    `${JSON.stringify({ schema: 1, entities, scanned: paths })}\n`,
    { encoding: "utf8" },
  );
}

/** The identifier map, or null when there is no usable artifact — the same
 *  verdict readIndexMeta hands down (cap, parse, "schema" marker), with the
 *  same once-per-project warning. */
export function readEntities(projectDir, options = {}) {
  const file = join(indexDir(projectDir), "entities.json");
  try {
    if (statSync(file).size > (options.maxBytes ?? MAX_INDEX_BYTES)) {
      warnDiscard(projectDir, "oversized entities artifact discarded");
      return null;
    }
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    if (!parsed || parsed.schema !== INDEX_SCHEMA) {
      warnDiscard(projectDir, "foreign entities schema discarded");
      return null;
    }
    if (!Array.isArray(parsed.entities)) return null;
    return parsed;
  } catch (error) {
    if (error?.code !== "ENOENT") warnDiscard(projectDir, "corrupt entities artifact discarded");
    return null;
  }
}

/**
 * The section statistics, or null when there is no usable artifact — the same
 * verdict readIndexMeta hands down (cap, parse, "schema" marker), with the
 * same once-per-project warning.
 */
export function readSections(projectDir, options = {}) {
  const file = join(indexDir(projectDir), "sections.json");
  try {
    if (statSync(file).size > (options.maxBytes ?? MAX_INDEX_BYTES)) {
      warnDiscard(projectDir, "oversized sections artifact discarded");
      return null;
    }
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    if (!parsed || parsed.schema !== INDEX_SCHEMA) {
      warnDiscard(projectDir, "foreign sections schema discarded");
      return null;
    }
    if (!Array.isArray(parsed.docs)) return null;
    return parsed;
  } catch (error) {
    if (error?.code !== "ENOENT") warnDiscard(projectDir, "corrupt sections artifact discarded");
    return null;
  }
}
