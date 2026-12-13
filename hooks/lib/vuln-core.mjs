/**
 * vuln-core.mjs — shared logic for the vuln-guard hook (semgrep engine).
 *
 * Runs semgrep where a vulnerability becomes permanent — in a commit — and, per project
 * opt-in, on every edit. Semgrep is an engine, not a requirement: when it is not on
 * PATH (`semgrep` or `python -m semgrep`, how pip installs it on any of the three
 * platforms) the hook is a no-op — the only cost is a few quick probe spawns per scan.
 *
 * Design decisions (agreed 2026-11-08):
 *   - Default trigger: `git commit` only — seconds of scan are invisible at the
 *     checkpoint, while per-edit scans tax every keystroke-sized change. Per-project
 *     mode file `.vuln-guard`: absent/garbage = commit-only, "always"/"edit" = also
 *     edits, "off" = the hook does nothing at all (commit included).
 *   - Rules: the project's own semgrep.yml / .semgrep.yml when present, otherwise
 *     p/security-audit plus language packs matched to the file extensions. The first
 *     registry fetch needs the network (cached by semgrep afterwards); a failed fetch
 *     yields the visible "unscanned" note (was: silence — the defect this fixes).
 *   - Exit-code mapping: 0 = clean, 1 = findings (returned), anything else = the
 *     "unscanned" note in the existing reason shape — never a finding, never silence.
 *     Scanner trouble must not read as a clean scan. The note rides the reason channel
 *     where that channel is post-hoc feedback (the edit scans) and goes to stderr as
 *     an advisory on the commit gate, whose reason channel would hold the commit: a
 *     broken config or a failed registry fetch must never block a commit, but "commit
 *     unscanned" must never be silent either.
 *   - False-positive escapes: semgrep's native inline "# nosemgrep:<rule-id>" and the
 *     `.vuln-allow` file (one regex per line, matched against rule id or path).
 *
 * `run()` is injected so both the Claude Code hook (child_process) and the pi extension
 * (pi.exec) share this logic.
 */
import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";
import { commitStagesAll, gitCommands, readAllowlist } from "./secrets-core.mjs";

const MAX_FILES = 50;
const MAX_FINDINGS_SHOWN = 20;
const MAX_MESSAGE = 300;

/** Mode file `.vuln-guard` in the project root: commit (default) / always / off. */
export function readVulnMode(projectDir) {
  try {
    const p = join(projectDir, ".vuln-guard");
    if (existsSync(p)) {
      const v = readFileSync(p, "utf8").trim().toLowerCase();
      if (v === "always" || v === "edit") return "always";
      if (v === "off") return "off";
    }
  } catch {
    /* fall through to default */
  }
  return "commit";
}

/** Find the semgrep binary through the injected run(): first of `semgrep`,
 *  `python -m semgrep`, `py -3 -m semgrep` that answers --version with exit 0.
 *  Private: the scan entry points (checkGitCommit / scanSingleFile /
 *  scanEditedFiles) probe through scanFiles — no external importer. */
async function probeSemgrep(run) {
  const attempts = [
    ["semgrep", []],
    ["python", ["-m", "semgrep"]],
    ["py", ["-3", "-m", "semgrep"]],
  ];
  for (const [cmd, base] of attempts) {
    const r = await run(cmd, [...base, "--version"], { timeout: 15000 });
    if (r.code === 0) return { cmd, base };
  }
  return null;
}

/** Project-local ruleset wins; null means "use registry packs". */
export function resolveConfig(projectDir) {
  for (const f of ["semgrep.yml", ".semgrep.yml"]) {
    const p = join(projectDir, f);
    if (existsSync(p)) return p;
  }
  return null;
}

const LANG_PACKS = [
  [/\.py$/i, "p/python"],
  [/\.tsx?$/i, "p/typescript"],
  [/\.(js|jsx|mjs|cjs)$/i, "p/javascript"],
  [/\.(kt|kts)$/i, "p/kotlin"],
];

/** Registry packs for a file set: security-audit always, plus one pack per language seen. */
export function registryPacks(files) {
  const packs = new Set(["p/security-audit"]);
  for (const f of files) {
    for (const [re, pack] of LANG_PACKS) if (re.test(f)) packs.add(pack);
  }
  return [...packs];
}

/** semgrep severity → our three tiers; unknown values read as low. */
const SEVERITY = { CRITICAL: "high", HIGH: "high", ERROR: "high", MEDIUM: "medium", WARNING: "medium", LOW: "low", INFO: "low" };
const SEVERITY_RANK = { high: 0, medium: 1, low: 2 };

/** Parse semgrep --json output into {rule, file, line, message, severity} findings;
 *  garbage → []. */
export function parseSemgrepJson(text) {
  try {
    const data = JSON.parse(String(text));
    const results = Array.isArray(data?.results) ? data.results : [];
    return results.map((r) => ({
      rule: String(r?.check_id ?? "?"),
      file: String(r?.path ?? "?"),
      line: Number(r?.start?.line ?? 0),
      message: String(r?.extra?.message ?? "").slice(0, MAX_MESSAGE),
      severity: SEVERITY[String(r?.extra?.metadata?.severity ?? "").toUpperCase()] || "low",
    }));
  } catch {
    return []; // fail-safe: unparsable output is silence, not a block
  }
}

const clip = (s) => (s.length > MAX_MESSAGE ? s.slice(0, MAX_MESSAGE - 1) + "…" : s);

function findingsToReason(findings, what, truncated) {
  // Highest severity first, so the actionable rows survive the MAX_FINDINGS_SHOWN cut.
  const sorted = [...findings].sort(
    (a, b) => (SEVERITY_RANK[a.severity] ?? 2) - (SEVERITY_RANK[b.severity] ?? 2),
  );
  const rows = sorted
    .slice(0, MAX_FINDINGS_SHOWN)
    .map((f) => `  - [${f.severity}] ${f.file}:${f.line} — ${f.rule} — ${clip(f.message)}`)
    .join("\n");
  const extra = truncated ? `\n(only the first ${MAX_FILES} staged files were scanned)` : "";
  return (
    `vuln-guard: semgrep found ${findings.length} potential vulnerability/ies in ${what}.\n${rows}${extra}\n` +
    "Fix the issue, or if the finding is a false positive: suppress it inline with " +
    "`# nosemgrep: <rule-id>` on the line, or add a matching regex for the rule id / path " +
    "to .vuln-allow in the project root."
  );
}

async function scanFiles({ projectDir, files, run, what, cwd = projectDir }) {
  if (!files.length) return null;
  const engine = await probeSemgrep(run);
  if (!engine) return null; // no semgrep — nothing to scan with, stay silent

  const local = resolveConfig(projectDir);
  const configArgs = local ? ["--config", local] : registryPacks(files).flatMap((p) => ["--config", p]);
  const truncated = files.length > MAX_FILES;
  const r = await run(engine.cmd, [
    ...engine.base,
    "scan",
    "--json",
    "--quiet",
    ...configArgs,
    ...files.slice(0, MAX_FILES),
  ], { cwd, timeout: 60000 });

  // Semgrep exits 0 even when it reports findings (only --error would make findings exit 1) —
  // the truth lives in the JSON. Accept 0 and 1 as "scan completed"; anything else is a
  // broken scanner/config/registry (an unexpected exit): the scan did not happen, so it
  // must not read as clean. Not a finding either — the note says "unscanned", and the
  // caller decides the channel (the commit gate stays fail-open, see checkGitCommit).
  if (r.code !== 0 && r.code !== 1) {
    return {
      unscanned: true,
      reason:
        `vuln-guard: semgrep exited with ${r.code} — the ${what} went unscanned ` +
        "(a broken semgrep config, a failed registry fetch, or a crashed scanner; this is " +
        "not a clean result). Fix the semgrep setup and re-run, or scan manually.",
    };
  }
  const allowlist = readAllowlist(projectDir, ".vuln-allow");
  const findings = parseSemgrepJson(r.stdout).filter(
    (f) => !allowlist.some((re) => re.test(f.rule) || re.test(f.file)),
  );
  if (!findings.length) return null;
  return { reason: findingsToReason(findings, what, truncated) };
}

/** The repository root of a directory — `git diff --name-only` prints its paths
 *  relative to the root, whatever directory the command ran in. Falls back to the
 *  directory itself when git cannot answer (silence over a wrong root). */
async function repoRoot(dir, run) {
  const r = await run("git", ["rev-parse", "--show-toplevel"], { cwd: dir, timeout: 15000 });
  const root = String(r.stdout ?? "").trim();
  return r.code === 0 && root ? root : dir;
}

/** Staged files of a commit command: -a/-am → whole tracked delta, else the index. */
async function commitFiles(projectDir, rest, run) {
  const args = commitStagesAll(rest)
    ? ["diff", "HEAD", "--name-only", "--diff-filter=ACMR"]
    : ["diff", "--cached", "--name-only", "--diff-filter=ACMR"];
  const r = await run("git", args, { cwd: projectDir, timeout: 15000 });
  if (r.code !== 0) return [];
  return r.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}

/**
 * Decide whether a shell command may run. Returns null (nothing to report) or
 * { reason }. Reacts to `git commit` only — the boundary where a vulnerability
 * becomes history. `git -C <dir> commit` operates on <dir>, the same as secrets-guard.
 *
 * An unexpected semgrep exit keeps this gate fail-open — a broken config or a failed
 * registry fetch must never hold every commit hostage — but the "unscanned" note is
 * not dropped: it goes to stderr as an advisory (the user's channel), because this
 * gate's own reason channel would block the commit and scanner trouble is not a
 * finding. The one stderr write in the core: without it the note has no channel at
 * all, and silence is the defect it exists to prevent.
 */
export async function checkGitCommit({ projectDir, command, run }) {
  if (readVulnMode(projectDir) === "off") return null; // `.vuln-guard = off` disables the hook entirely
  for (const { sub, rest, dir: cmdDir } of gitCommands(command)) {
    if (sub !== "commit") continue;
    const dir = cmdDir || projectDir;
    const files = await commitFiles(dir, rest, run);
    // The names are relative to the repository root, so semgrep must run there: with
    // `git -C <subdir> commit` it used to start in the subdirectory, find none of the
    // targets, exit 2 and print "unscanned" — the commit went through unscanned.
    // The config and the allowlist still come from the directory the commit names.
    const result = await scanFiles({
      projectDir: dir,
      files,
      run,
      what: "the staged changes",
      cwd: await repoRoot(dir, run),
    });
    if (result && result.unscanned) {
      console.error(result.reason); // visible, non-blocking — the commit proceeds
      continue;
    }
    if (result) return result;
  }
  return null;
}

/** Scan one edited file (PostToolUse / tool_result, mode "always"). */
export async function scanSingleFile({ projectDir, filePath, run }) {
  let rel;
  try {
    rel = isAbsolute(filePath) ? relative(projectDir, filePath) : filePath;
  } catch {
    return null;
  }
  const relNorm = rel.replace(/\\/g, "/");
  if (!relNorm || relNorm.startsWith("..") || isAbsolute(relNorm)) return null;
  return scanFiles({ projectDir, files: [relNorm], run, what: `the edited file ${relNorm}` });
}

/** Scan several edited files in one batch (a patch payload may touch many): the paths
 *  are normalized like scanSingleFile's, deduplicated, and scanned in a single semgrep
 *  invocation — one probe and one spawn for the whole patch instead of per file. */
export async function scanEditedFiles({ projectDir, files, run }) {
  const seen = new Set();
  for (const filePath of files) {
    let rel;
    try {
      rel = isAbsolute(filePath) ? relative(projectDir, filePath) : filePath;
    } catch {
      continue;
    }
    const relNorm = rel.replace(/\\/g, "/");
    if (!relNorm || relNorm.startsWith("..") || isAbsolute(relNorm) || seen.has(relNorm)) continue;
    seen.add(relNorm);
  }
  const rels = [...seen];
  if (!rels.length) return null;
  return scanFiles({
    projectDir,
    files: rels,
    run,
    what: rels.length === 1 ? `the edited file ${rels[0]}` : `the edited files (${rels.length})`,
  });
}
