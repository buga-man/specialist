/**
 * mutation-guard-core.mjs — the outward-mutation classifier for the mutation-guard hook.
 *
 * The policy it encodes: any mutation outside the agent's working copy — a push to a
 * remote, a history rewrite, a forced discard of working-tree state — runs on the
 * user's explicit command, never on the agent's initiative. A second class with the
 * same destination: the hook bypasses — `git commit --no-verify`, `git push
 * --no-verify`, `git -c core.hooksPath=<any> <cmd>` — shapes that silence the very git
 * hooks the other guards ride on. Commits are deliberately not here: one task =
 * one commit is the framework's own loop (spec-implementation).
 *
 * Recognized shapes (per segment of a && / || / ; chain, seen through the shared
 * parser's wrappers — env prefixes, `command`, one bash/sh -c level — and with the
 * git global options stripped): git push, git reset --hard, git rebase, git branch -D
 * / forced delete (-df / -fd clusters and split `-d -f` / `--force --delete` forms
 * too), git clean, `git stash drop|clear`, `git checkout [--] <paths>`,
 * `git checkout <ref> -- <paths>`, a path-like checkout operand (`git checkout
 * src/index.ts`, `git checkout index.ts`) or a forced checkout (`-f`/`--force`),
 * `git restore <paths>` (without --staged — unstaging discards nothing), and
 * `git filter-branch`, `git update-ref -d`, `git reflog expire --expire=now` and
 * `git gc --prune=now` (history loss), and
 * the bypass class: `git commit --no-verify` (short `-n` too, alone or inside a
 * short-flag cluster), `git push --no-verify` (the long form only — a push's `-n` is
 * --dry-run), and `git -c core.hooksPath=<any> <cmd>` among the leading global
 * options (behind a valueless global too — the parser decodes those).
 *
 * Fail-safe direction: this core only ever says "block"; the adapter runs it solely
 * when .spec-gate opted in (`mutation-guard: on`), and any parse doubt reads as
 * "not recognized" — an unrecognized command is the host permission flow's business,
 * not this guard's.
 *
 * Pure data and pure functions only — no I/O (the house rule for cores).
 */
import { canonicalGitCommand, parseGitSegment, shellSegments, shellTokens, shortClusterHas, unquoteToken, unwrapSegment } from "./git-command-core.mjs";

/** One segment matches an outward/history mutation → the reason line for the block.
 *  They match the canonical "git <subcommand …>" form (the wrappers and the global
 *  options are already gone). */
const MUTATION_PATTERNS = [
  { re: /^git\s+push\b/, what: "pushes to a remote" },
  { re: /^git\s+reset\s+(?:-[a-z]+\s+)*--hard\b/, what: "hard-resets history" },
  { re: /^git\s+rebase\b/, what: "rewrites history (rebase)" },
  { re: /^git\s+clean\b/, what: "deletes untracked files" },
  // `git stash drop|clear` destroys saved work with no working-copy trail — the same
  // hard-to-undo class as clean. Creating a stash or popping one is safe and not here.
  { re: /^git\s+stash\s+(?:drop|clear)\b/, what: "discards stashed work (stash drop/clear)" },
  // `git checkout -- <paths>` and `git checkout <ref> -- <paths>` both overwrite the
  // working tree; the optional ref (HEAD~2, a branch) makes the discard even deeper.
  { re: /^git\s+checkout\s+(?:\S+\s+)?--\s/, what: "discards working-tree changes" },
  // History-rewrite shapes: they destroy commits or reflog state with no easy undo.
  { re: /^git\s+filter-branch\b/, what: "rewrites history (filter-branch)" },
  { re: /^git\s+update-ref\s+-d\b/, what: "deletes a ref (update-ref -d) — commits lose their reference" },
  { re: /^git\s+reflog\s+expire\b.*--expire=now\b/, what: "expires the whole reflog now (reflog expire --expire=now)" },
  { re: /^git\s+gc\b.*--prune=now\b/, what: "prunes unreachable objects now (gc --prune=now)" },
];

/** `git commit` skipping the commit hooks: the long `--no-verify` or its short `-n`
 *  (alone or inside a short-flag cluster, e.g. `-nm "x"`). The cluster is scanned left
 *  to right and stops at `m` — the message option swallows the rest of the cluster, so
 *  `-amn` is `-a -m"n"`, not a no-verify. Options that take a value (`-m`, `--message`,
 *  `-C <commit>` reuse…) skip their value token: only actual flags are examined.
 *  Receives the canonical form (wrappers and global options already stripped). */
function commitSkipsHooks(segment) {
  const m = segment.match(/^git\s+commit\b(.*)$/);
  if (!m) return null;
  const VALUE_OPTS = new Set([
    "-m", "-F", "-t", "-C", "-c", "--message", "--file", "--template",
    "--reuse-message", "--reedit-message", "--fixup", "--squash",
  ]);
  const what = "bypasses the commit hooks (--no-verify)";
  const args = shellTokens(m[1]);
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (VALUE_OPTS.has(a)) {
      i++; // the next token is the option's value — never a flag
      continue;
    }
    if (a === "--no-verify") return what;
    if (/^-[^-]/.test(a)) {
      for (const ch of a.slice(1)) {
        if (ch === "m") break; // the message swallows the rest of the cluster
        if (ch === "n") return what;
      }
    }
  }
  return null;
}

/** `git push --no-verify` — the long form only: for push the short `-n` is --dry-run,
 *  not a bypass (the short and the long flag diverge between subcommands). The plain
 *  push itself is the mutation pattern's business; this only sharpens the reason.
 *  Receives the canonical form. */
function pushSkipsHooks(segment) {
  const m = segment.match(/^git\s+push\b(.*)$/);
  if (!m) return null;
  return shellTokens(m[1]).includes("--no-verify")
    ? "bypasses the push hooks (--no-verify)"
    : null;
}

/** `git -c core.hooksPath=<any> <cmd>`: pointing git at a different hooks directory
 *  disables every git-boundary gate at once — the single most efficient bypass there
 *  is, so any command riding on it classifies. The leading global options are walked
 *  by the shared parser (`parseGitSegment`), which decodes the valueless ones too
 *  (`--no-pager`, `-p`, `--git-dir=/x`): the `-c` setting hides behind them, and a
 *  walk that steps over the options by pairs never reaches it (2026-12-11 — the
 *  bypass hid behind exactly one valueless global). `-C <dir>` and `-c <cfg>` may
 *  repeat and interleave; the key matches case-insensitively (git normalizes config
 *  keys), and an empty value counts too — it disables hooks outright. Other `-c`
 *  settings (user.name) are ordinary configuration, not a bypass. This one reads the
 *  wrapper-free but NOT canonicalized segment: the `-c` values it inspects live
 *  exactly in the raw tokens. */
function hooksPathDisplaced(segment) {
  const invocation = parseGitSegment(segment);
  if (!invocation) return null;
  for (const { flag, value } of invocation.globals) {
    if (flag !== "-c") continue;
    if (/^core\.hookspath\s*=/i.test(String(value ?? ""))) {
      return "displaces the hooks directory (core.hooksPath), silencing every git-boundary gate at once";
    }
  }
  return null;
}

/** `git branch` force-deletes: a `-D` short flag (alone or combined, e.g. `-Dv`), a
 *  cluster combining delete and force (`-df`, `-fd`, `-dfv` …), or a force flag next
 *  to a delete flag in any spelling (`-d -f`, `-f --delete`, `--force --delete`,
 *  `--delete --force`). A plain `-d` (delete a merged branch) is deliberately not the
 *  guard's business — the opt-in is for the hard-to-undo shapes. */
function branchForceDeletes(segment) {
  const m = segment.match(/^git\s+branch\b(.*)$/);
  if (!m) return null;
  const args = shellTokens(m[1]);
  // A short-flag cluster containing the uppercase D (-D, -Dv): /i stays off — `-d` is
  // not a force delete.
  if (args.some((a) => a === "-D" || shortClusterHas([a], "D"))) {
    return "force-deletes branches";
  }
  // Force meets delete — as long flags, as separate short flags, or combined inside
  // one cluster (-df / -fd): every spelling of "delete whether merged or not".
  const hasForce = args.some((a) => a === "--force" || shortClusterHas([a], "f"));
  const hasDelete = args.some((a) => a === "-d" || a === "--delete" || shortClusterHas([a], "d"));
  if (hasForce && hasDelete) return "force-deletes branches";
  return null;
}

/** A path-like checkout operand (slash/backslash or `name.ext`) or a forced
 *  checkout (`-f`/`--force`) discards working-tree changes; branch creation
 *  (`-b`/`-B` without `-f`) and bare non-path-like operands (`main`, `-`, `HEAD`)
 *  are branch/ref switches. Tokens are unquoted first — the canonical form keeps
 *  quoting, so `git checkout "src/index.ts"` must classify like the bare form.
 *  Documented false positives (pure core has no filesystem): `feature/x`, `v1.2`;
 *  documented limitation: extensionless root files such as `Makefile`. */
function pathLike(token) {
  return /[\\/]/.test(token) || /^[^\s/\\][^/\\]*\.[^/\\]+$/.test(token);
}

function checkoutDiscards(segment) {
  const m = segment.match(/^git\s+checkout\b(.*)$/);
  if (!m) return null;
  const tokens = shellTokens(m[1]).map(unquoteToken);
  if (tokens.some((t) => t === "--force") || shortClusterHas(tokens, "f")) {
    return "discards working-tree changes (checkout -f)";
  }
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (/^-[A-Za-z]*[bB]$/.test(t) || t === "-b" || t === "-B") {
      i++; // branch creation: the next token is the new branch name
      continue;
    }
    if (t.startsWith("-")) continue; // flags and the `-` previous-branch switch
    if (pathLike(t)) return "discards working-tree changes (checkout <path>)";
  }
  return null;
}

/** `git restore` discards uncommitted work unless it only unstages (--staged).
 *  --worktree restores the working tree even next to --staged, so it counts as
 *  a discard in every combination. Receives the canonical form. */
function restoreDiscards(segment) {
  const m = segment.match(/^git\s+restore\b(.*)$/);
  if (!m) return null;
  if (m[1].includes("--worktree")) return "discards working-tree changes (restore --worktree)";
  return m[1].includes("--staged") ? null : "discards working-tree changes (restore)";
}

/** Classify a whole Bash command line. Returns { action: "block", reason } when some
 *  segment is an outward/history mutation or a hook bypass the guard covers, or null
 *  when it is not (plain commits, ordinary work, unrecognized shapes — not this
 *  guard's business). */
export function decideMutation(command) {
  const mutationWhat = (seg) => {
    for (const { re, what } of MUTATION_PATTERNS) if (re.test(seg)) return what;
    return branchForceDeletes(seg) ?? checkoutDiscards(seg) ?? restoreDiscards(seg);
  };
  for (const rawSegment of shellSegments(command)) {
    const raw = rawSegment.trim();
    if (!raw) continue;
    // The wrappers and the global options are stripped for matching (`ENV=x git push`,
    // `command git push`, `bash -c "git push"`, `git -c user.name=x push` are the
    // mutations they plainly are); the block message still quotes the command as the
    // agent typed it. The displaced-hooksPath check keeps reading the wrapper-free but
    // uncanonicalized tokens (the -c values it inspects live exactly there).
    const inner = unwrapSegment(raw);
    const segment = canonicalGitCommand(inner);
    // The bypass class first: `git push --no-verify` is both a push and a bypass, and
    // the bypass reading names the sharper reason to hand the agent.
    const bypass = hooksPathDisplaced(inner) ?? commitSkipsHooks(segment) ?? pushSkipsHooks(segment);
    if (bypass) {
      return {
        action: "block",
        reason:
          `mutation-guard: "${raw}" ${bypass}. The git-boundary gates (secrets-guard, ` +
          "vuln-guard, suite-gate) are git hooks — this shape skips them. Issue the plain " +
          "command instead and let the hooks speak; when one blocks, fix what it points " +
          "at. Skipping hooks is the user's decision — ask them to run it themselves, or " +
          "set `mutation-guard: off` in .spec-gate.",
      };
    }
    const found = mutationWhat(segment);
    if (found) {
      return {
        action: "block",
        reason:
          `mutation-guard: "${raw}" ${found}. Outward and history-mutating operations ` +
          "run on the user's explicit command, not the agent's initiative — confirm with " +
          "the user in chat; if they already approved, ask them to run it themselves, or " +
          "have them set `mutation-guard: off` in .spec-gate. Commits are not affected " +
          "(one task = one commit stays the framework's own loop).",
      };
    }
  }
  return null;
}
