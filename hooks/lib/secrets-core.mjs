/**
 * secrets-core.mjs — shared logic for the secrets-guard hook.
 *
 * Keeps secrets out of git history by guarding the boundary where a leak becomes
 * permanent: `git add` of sensitive files, `git commit` (staged diff) and `git push`
 * (outgoing diff). Two finding tiers:
 *   - definite: high-certainty secret formats (AWS keys, private key blocks, cloud
 *     provider tokens) — always blocked;
 *   - likely: high-signal shapes that legitimate fixtures also produce (JWT, URLs with
 *     embedded credentials, quoted credential assignments) — blocked too, with an
 *     explicit escape hatch.
 *
 * The escape hatch is the `.secrets-allow` file in the project root: one regex per line
 * (empty lines and `#` comments ignored). A line of the diff (or an added file path)
 * matching any allowlist regex is skipped. Invalid regexes are skipped — fail-safe.
 *
 * Findings never echo the secret value itself: only file, line, and a pattern label.
 * `run()` is injected so both the Claude Code hook (child_process) and the pi extension
 * (pi.exec) share this logic. Any internal error must degrade to "allow" (fail-safe) —
 * that decision lives in the adapters; this core returns null on its own uncertainty.
 *
 * The git invocations come from the shared parser (git-command-core.mjs): env prefixes,
 * `command`, one bash/sh -c level and git's global options are seen through — a shape
 * the parser resolves cannot evade this guard while mutation-guard or git-watch see it.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gitInvocations, shellTokens, shortClusterHas } from "./git-command-core.mjs";

/** High-certainty secret formats. */
export const DEFINITE = [
  { label: "AWS access key ID", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: "Private key block", re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY( BLOCK)?-----/ },
  { label: "GitHub token", re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { label: "Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { label: "Google OAuth access token", re: /\bya29\.[A-Za-z0-9_-]{20,}\b/ },
  { label: "Slack token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { label: "Anthropic API key", re: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/ },
  { label: "OpenAI project key", re: /\bsk-proj-[A-Za-z0-9_-]{20,}\b/ },
  // The real legacy format is "sk-" + 48 alphanumerics (the "sk-None-" literal was a template artifact that never matched a real key, and 48 alnum never spans the "sk-ant-"/"sk-proj-" prefixes).
  { label: "OpenAI legacy key", re: /\bsk-[A-Za-z0-9]{48}\b/ },
  { label: "Stripe live key", re: /\b[sr]k_live_[A-Za-z0-9]{16,}\b/ },
  { label: "Stripe webhook secret", re: /\bwhsec_[A-Za-z0-9]{16,}\b/ },
  { label: "GitLab personal access token", re: /\bglpat-[A-Za-z0-9_-]{16,}\b/ },
  { label: "SendGrid API key", re: /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/ },
];

/** High-signal shapes a legitimate fixture can also produce — blocked with the
 *  allowlist escape hatch called out in the reason. */
const LIKELY = [
  { label: "JWT (three dot-separated base64 segments)", re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/ },
  // The scheme is length-bounded: an unbounded `[a-z][a-z0-9+.-]*` backtracks one
  // character at a time from every dot of a long dotted line (minified output), which
  // is quadratic — 256 KB measured 12.8 s, enough for the 30 s hook budget to run out
  // on a megabyte. No real URI scheme is longer than 15 characters.
  { label: "URL with embedded credentials (user:pass@host)", re: /\b[a-z][a-z0-9+.-]{0,15}:\/\/[^\s/:@]+:[^\s/@]{6,}@/i },
  // The keyword edges mirror \b with unicode classes (never \b next to Cyrillic —
  // it is ASCII-bound there): the keyword must be a whole word, letters/digits/
  // underscore around it read as a longer identifier. The keyword list covers the
  // English and the Russian vocabulary of a credential assignment alike.
  {
    label: 'Quoted credential assignment (password/token = "…")',
    re:
      /(?<![\p{L}\p{N}_])(?:passw(?:or)?d|passwd|pwd|secret|api_?key|token|auth|пароль|пароли|ключ|ключи|токен|токены|секрет|секреты)(?![\p{L}\p{N}_])\s*[:=]\s*["'][^"']{8,}["']/iu,
  },
];

/** The scan list with the tier precomputed — allocated once, not per diff line. */
const PATTERNS = [
  ...DEFINITE.map((p) => ({ ...p, tier: "definite" })),
  ...LIKELY.map((p) => ({ ...p, tier: "likely" })),
];

/** File names that should not enter git regardless of content. */
const SENSITIVE_PATHS = [
  /(^|\/)\.env(\.[^/]*)?$/i,
  /(^|\/)id_(rsa|ed25519|ecdsa|dsa)(\.[^/]*)?$/i,
  /\.(pem|key|p12|pfx|jks|keystore)$/i,
  /(^|\/)credentials?[^/]*\.json$/i,
  /(^|\/)service-account[^/]*\.json$/i,
  /(^|\/)\.npmrc$/i,
  /(^|\/)\.netrc$/i,
];

/** Committed by design — templates carry keys, never values. */
const NOT_SENSITIVE = /(^|\/)\.env\.(?:example|sample|template)$/i;

const isSensitivePath = (p) => {
  const norm = p.replace(/\\/g, "/");
  return !NOT_SENSITIVE.test(norm) && SENSITIVE_PATHS.some((re) => re.test(norm));
};

const MAX_FINDINGS = 20;

/** Parse an allowlist file (one regex per line, `#` comments and blanks ignored,
 *  invalid regexes skipped). Shared by secrets-guard (.secrets-allow) and
 *  vuln-guard (.vuln-allow). */
export function readAllowlist(projectDir, fileName = ".secrets-allow") {
  const out = [];
  try {
    const p = join(projectDir, fileName);
    if (!existsSync(p)) return out;
    for (const raw of readFileSync(p, "utf8").split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      try {
        out.push(new RegExp(line));
      } catch {
        /* invalid regex — skip, never block the workflow over the guard's own config */
      }
    }
  } catch {
    /* fall through with what we have */
  }
  return out;
}

/** `git commit` options whose value is the next token — a flag letter inside that
 *  value is prose, not a flag. */
const COMMIT_VALUE_FLAGS = new Set([
  "-m", "--message", "-F", "--file", "-C", "--reuse-message", "-c", "--reedit-message",
  "--fixup", "--squash", "-t", "--template", "--author", "--date",
]);

/** True when a `git commit` command stages tracked changes itself (`-a` / `-am` / `--all`
 *  / any short-flag cluster containing "a"). Shared with vuln-guard. */
export function commitStagesAll(rest) {
  const tokens = shellTokens(String(rest ?? ""));
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].replace(/^["']|["']$/g, "");
    if (COMMIT_VALUE_FLAGS.has(t)) {
      i++; // the value of `-m "add -a flag support"` is a message, not a flag
      continue;
    }
    if (t === "--all") return true;
    if (t.startsWith("--")) continue; // long options never carry the letter
    if (/^-[A-Za-z]*a[A-Za-z]*$/.test(t)) return true; // -a, -am, -na …
  }
  return false;
}

const allowlisted = (text, allowlist) => allowlist.some((re) => re.test(text));

/** Unquotes a `git status --porcelain` path. With the default core.quotePath, paths
 *  holding non-ASCII or special characters are C-quoted ("a\tb.md" with a literal tab,
 *  "dönem.md"), and the quotes would let such a path dodge the sensitive-path patterns.
 *  Escapes handled: \" \\ \t \n \r and octal \\NNN — the octal bytes are git's UTF-8
 *  payload, so they are decoded as a byte sequence, not per character. A non-quoted
 *  value is returned as is. */
export function unquoteGitPath(path) {
  const s = String(path ?? "");
  if (s.length < 2 || s[0] !== '"' || s[s.length - 1] !== '"') return s;
  const body = s.slice(1, -1);
  let out = "";
  let bytes = null; // octal runs collect here, then decode as UTF-8
  const flushBytes = () => {
    if (bytes) {
      out += Buffer.from(bytes).toString("utf8");
      bytes = null;
    }
  };
  for (let i = 0; i < body.length; i++) {
    if (body[i] !== "\\" || i + 1 >= body.length) {
      flushBytes();
      out += body[i];
      continue;
    }
    const c = body[++i];
    if (c === "n") {
      flushBytes();
      out += "\n";
    } else if (c === "t") {
      flushBytes();
      out += "\t";
    } else if (c === "r") {
      flushBytes();
      out += "\r";
    } else if (c >= "0" && c <= "7") {
      let octal = c;
      while (octal.length < 3 && i + 1 < body.length && body[i + 1] >= "0" && body[i + 1] <= "7") {
        octal += body[++i];
      }
      (bytes ??= []).push(parseInt(octal, 8));
    } else {
      flushBytes();
      out += c; // \" \\ and anything unexpected — the character itself
    }
  }
  flushBytes();
  return out;
}

/** The remote a `git push` names — its first non-flag argument; git's own default is
 *  "origin". A lone refspec ("git push HEAD:feat" names no remote) reads as the default
 *  too; a full push URL contains ":" and also falls back — a wrong remote just fails the
 *  fallback query, which is silence (fail-safe). */
function pushRemote(rest) {
  const first = addPaths(rest)[0];
  return first && !first.includes(":") && first !== "." ? first : "origin";
}

/** What a `git push` publishes: the sources of the refspecs it names and whether it
 *  publishes every local ref (`--all` / `--mirror`). A refspec is `src` or
 *  `src:dst`; the first positional argument without a colon names the repository (git's
 *  own rule), a colon-bearing one is a refspec, and so is every argument after it. An
 *  empty src is a deletion — it publishes nothing (as does `--delete <ref>`). */
function pushTargets(rest) {
  const tokens = shellTokens(rest);
  const positional = tokens
    .map((t) => t.replace(/^["']|["']$/g, ""))
    .filter((t) => t && !t.startsWith("-"));
  const refspecs = [];
  let repositorySeen = false;
  for (const t of positional) {
    if (!repositorySeen && !t.includes(":")) {
      repositorySeen = true;
      continue;
    }
    refspecs.push(t);
  }
  // "--delete <ref>" is the deletion in flag form — it publishes nothing either.
  const deletes = tokens.includes("--delete");
  return {
    // a leading "+" forces the update — it is not part of the source name
    sources: deletes ? [] : refspecs.map((r) => r.split(":")[0].replace(/^\+/, "")).filter((s) => s.length > 0),
    named: refspecs.length > 0,
    allRefs: tokens.includes("--all") || tokens.includes("--mirror"),
  };
}

/** The first secret pattern matching a line of text, or null — the most certain
 *  pattern wins by order; the allowlist (whole line or the match itself) skips. */
const firstFinding = (text, allowlist) => {
  for (const { label, re, tier } of PATTERNS) {
    const m = re.exec(text);
    if (!m) continue;
    if (allowlisted(text, allowlist) || allowlisted(m[0], allowlist)) continue;
    return { tier, label };
  }
  return null;
};

/** Extract git invocations with the given subcommands (default: add|commit|push) from
 *  a (possibly compound) shell command. A thin ops filter over the shared parser
 *  (git-command-core.mjs) — env assignments before `git`, `command` and one bash/sh -c
 *  level are part of the invocation. The { sub, rest, dir } shape is the shared
 *  contract with git-watch (treeChangingCommands), vuln-guard and suite-gate. */
export function gitCommands(command, ops = "add|commit|push") {
  const opRe = new RegExp(`^(?:${ops})$`);
  const out = [];
  for (const { subcommands, rest, dir } of gitInvocations(command)) {
    const sub = subcommands[0];
    if (sub && opRe.test(sub)) out.push({ sub, rest, dir });
  }
  return out;
}

/** Paths a `git add` command names explicitly (options dropped, quotes stripped). */
export function addPaths(rest) {
  const parts = String(rest).match(/"[^"]*"|'[^']*'|\S+/g) || [];
  const paths = [];
  let options = true;
  for (const p of parts) {
    const unq = p.replace(/^["']|["']$/g, "");
    if (unq === "--") { options = false; continue; }
    if (options && unq.startsWith("-")) continue;
    paths.push(unq);
  }
  return paths.filter((p) => p && !p.startsWith("-"));
}

/** The tracked-only `git add` forms: `-u`/`--update`, `-p`/`--patch`, `-i`/`--interactive`
 *  (also inside a short-flag cluster, e.g. `-up`). They stage modifications of tracked
 *  files only — an untracked file is never among them, so it must not be a candidate. */
function addIsTrackedOnly(rest) {
  const tokens = shellTokens(rest);
  if (tokens.includes("--update") || tokens.includes("--patch") || tokens.includes("--interactive")) return true;
  return shortClusterHas(tokens, "u") || shortClusterHas(tokens, "p") || shortClusterHas(tokens, "i");
}

/** Parse a unified diff: findings map to the added lines ("+" side). */
export function scanDiff(diffText, allowlist = []) {
  const findings = [];
  let file = "";
  let ln = 0;
  for (const line of String(diffText).split(/\r?\n/)) {
    const fm = /^diff --git a\/(.*) b\/(.*)$/.exec(line);
    if (fm) { file = fm[2]; ln = 0; continue; }
    if (file && line.startsWith("Binary files")) { file = ""; continue; }
    const hm = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hm) { ln = parseInt(hm[1], 10); continue; }
    if (!file || !ln) continue;
    if (line.startsWith("+")) {
      if (line.startsWith("+++")) continue;
      const found = firstFinding(line.slice(1), allowlist);
      if (found) findings.push({ file, line: ln, ...found });
      if (findings.length >= MAX_FINDINGS) break;
      ln++;
      continue;
    }
    if (line.startsWith(" ")) ln++; // a context line also occupies a line on the "+" side
    // "-", "\", and the header lines advance nothing.
  }
  return findings;
}

function findingsToReason(findings, kind) {
  const where = kind === "push" ? "the outgoing commits" : "the staged changes";
  // A definite match is not a guess — the reason must not call it "likely"; the
  // likely-only wording is kept as is.
  const definite = findings.some((f) => f.tier === "definite");
  const headline = definite
    ? `${findings.length} secret(s) detected in ${where} (definite credential match)`
    : `${findings.length} likely secret(s) in ${where}`;
  const rows = findings
    .slice(0, MAX_FINDINGS)
    .map((f) => `  - ${f.file}:${f.line} — ${f.label}`)
    .join("\n");
  return (
    `secrets-guard: ${headline} — committing them puts them in git history, ` +
    `which is practically irreversible once pushed.\n${rows}\n` +
    "If a finding is a legitimate non-secret (test fixture, placeholder, docs example), add a matching regex line " +
    "to .secrets-allow in the project root and repeat the command. Otherwise remove the secret from the changes " +
    "and rotate it if it was ever committed before."
  );
}

function sensitiveToReason(paths) {
  return (
    `secrets-guard: \`git add\` targets sensitive file(s): ${paths.join(", ")} — they should not enter git history.\n` +
    "If the file is genuinely safe to commit (allowlisted fixture, docs example), add a matching regex line to " +
    ".secrets-allow in the project root and repeat the command; otherwise stage the files without it."
  );
}

/** Pathspec that covers more than one explicit file: `.`, a directory (with or
 *  without a trailing slash — decided on disk) or a wildcard. */
const isDirSpec = (dir, p) => {
  if (p === "." || p.endsWith("/") || /[*?]/.test(p)) return true;
  try {
    return statSync(join(dir, ...p.split("/"))).isDirectory();
  } catch {
    return false; // a path that does not exist (yet) reads as a single-file pathspec
  }
};

/** Wildcard pathspec → regexp (`*` crosses anything, `?` is one char). */
function globToRegExp(glob) {
  return new RegExp(
    "^" +
      String(glob)
        .replace(/[.+^${}()|[\]\\]/g, "\\$&")
        .replace(/\*/g, ".*")
        .replace(/\?/g, ".") +
      "$",
  );
}

/** Does a status line fall under a directory/wildcard pathspec? */
function matchesPathspec(path, spec) {
  if (spec === ".") return true;
  if (/[*?]/.test(spec)) return globToRegExp(spec).test(path);
  const prefix = spec.replace(/^\.\//, "").replace(/\/+$/, "");
  return path === prefix || path.startsWith(prefix + "/");
}

/**
 * Decide whether a shell command may run. Returns null (nothing suspicious) or
 * { reason }. Purely async: git diffs are fetched through the injected run().
 */
export async function checkGitCommand({ projectDir, command, run }) {
  const allowlist = readAllowlist(projectDir);
  for (const { sub, rest, dir: cmdDir } of gitCommands(command)) {
    // `git -C <dir>` operates on <dir>, not on the session's cwd.
    const dir = cmdDir || projectDir;
    if (sub === "add") {
      // Explicit file paths are enough on their own. A directory (`.`, `src/`, bare
      // `src`), a wildcard (`*.pem`) or no path at all (`-A`) only reveals its contents
      // through the index — consult git status. `--untracked-files=all` is required: the
      // default listing collapses a fresh untracked directory to `dir/`, hiding a `.env`
      // inside it.
      const explicit = addPaths(rest);
      const dirSpecs = explicit.filter((p) => isDirSpec(dir, p));
      let candidates = explicit.filter((p) => !dirSpecs.includes(p));
      if (!explicit.length || dirSpecs.length) {
        // The tracked-only forms (-u/-p/-i) never stage an untracked file — their status
        // query must not report one, or an untracked .env blocks a command that cannot
        // stage it.
        const untracked = addIsTrackedOnly(rest) ? "--untracked-files=no" : "--untracked-files=all";
        const r = await run("git", ["status", "--porcelain", untracked], { cwd: dir, timeout: 15000 });
        if (r.code === 0 && r.stdout) {
          // core.quotePath C-quotes non-ASCII names ("d\303\266nem.md"); unquoted, an
          // allowlist regex written for the real name could never match them.
          const fromIndex = r.stdout
            .split(/\r?\n/)
            .filter((l) => l.trim())
            // A deletion (" D", "D ", "DD") stages no content — removing a leaked
            // secret is exactly what the guard's own reason asks for, so it is no
            // candidate for the sensitive-path check.
            .filter((l) => l[0] !== "D" && l[1] !== "D")
            .map((l) => unquoteGitPath(l.slice(3).replace(/^.* -> /, "").trim()));
          const underSpecs = (p) => !dirSpecs.length || dirSpecs.some((d) => matchesPathspec(p, d));
          candidates = candidates.concat(fromIndex.filter(underSpecs));
        }
      }
      const sensitive = candidates.filter((p) => !allowlisted(p, allowlist) && isSensitivePath(p));
      if (sensitive.length) return { reason: sensitiveToReason(sensitive) };
      continue;
    }
    if (sub === "commit") {
      const diffArgs = commitStagesAll(rest)
        ? ["diff", "HEAD", "-U0"] // -a / -am stages tracked changes at commit time — scan the whole delta
        : ["diff", "--cached", "-U0"];
      const r = await run("git", diffArgs, { cwd: dir, timeout: 15000 });
      if (r.code !== 0 || !r.stdout) continue; // nothing staged / git trouble — not our finding
      const findings = scanDiff(r.stdout, allowlist);
      if (findings.length) return { reason: findingsToReason(findings, "commit") };
      continue;
    }
    // push: everything the push would publish. A dry run publishes nothing — a rehearsal
    // must not be blocked for the secrets it would have leaked. The dry-run reads off
    // the parsed argument tokens: the long `--dry-run`, or a short cluster containing
    // `n` (for push, `-n` is --dry-run; long flags like --no-verify are not).
    const pushArgs = shellTokens(rest);
    if (pushArgs.includes("--dry-run") || shortClusterHas(pushArgs, "n")) continue;
    // The published range is the source the push names — not the current branch's
    // upstream: `git push origin feature` from `main` publishes `feature`.
    const remote = pushRemote(rest);
    const { sources, named, allRefs } = pushTargets(rest);
    const diffs = [];
    if (allRefs) {
      // --all / --mirror publish every local ref — one range over all of them, so
      // nothing published escapes the scan.
      const all = await run(
        "git",
        ["log", "--format=", "-p", "-U0", "--all", "--not", `--remotes=${remote}`],
        { cwd: dir, timeout: 15000 },
      );
      if (all.code === 0 && all.stdout) diffs.push(all.stdout);
    } else if (sources.length) {
      // The published commits are the commits of the named source that the pushed
      // remote does not hold yet — a secret committed on that source reaches the server.
      for (const src of sources) {
        const r = await run(
          "git",
          ["log", "--format=", "-p", "-U0", src, "--not", `--remotes=${remote}`],
          { cwd: dir, timeout: 15000 },
        );
        if (r.code === 0 && r.stdout) diffs.push(r.stdout);
      }
    } else if (named) {
      continue; // a deletion (`git push origin :refs/heads/x`) publishes nothing
    } else {
      // No ref named — the current branch's upstream is what the push publishes.
      const upstream = await run("git", ["diff", "@{upstream}..HEAD", "-U0"], { cwd: dir, timeout: 15000 });
      if (upstream.code === 0) {
        if (upstream.stdout) diffs.push(upstream.stdout);
      } else {
        // No upstream — the first push of a branch, the dominant feature-flow shape. The
        // commits the push would send are the ones on HEAD that no remote-tracking ref of
        // the pushed remote holds; `git log -p` over exactly those yields the unified diffs
        // scanDiff parses. A repository with no remote refs at all (a first push) scans the
        // whole history — correct: that push publishes all of it.
        const unpushed = await run(
          "git",
          ["log", "--format=", "-p", "-U0", "HEAD", "--not", `--remotes=${remote}`],
          { cwd: dir, timeout: 15000 },
        );
        if (unpushed.code === 0 && unpushed.stdout) diffs.push(unpushed.stdout);
      }
    }
    for (const diff of diffs) {
      if (!diff) continue; // nothing outgoing / git trouble — not our finding
      const findings = scanDiff(diff, allowlist);
      if (findings.length) return { reason: findingsToReason(findings, "push") };
    }
  }
  return null;
}
