/**
 * git-command-core.mjs — the one parser of git invocations inside a (possibly
 * compound) shell command. secrets-core (gitCommands), mutation-guard-core
 * (canonicalization and wrapper stripping) and git-watch (via secrets-core) all
 * consume it, so a shape the parser sees through cannot evade one guard while
 * another sees it.
 *
 * What the parse sees through, per segment of a && / || / ; / | / newline chain:
 *   - leading environment assignments: `VAR=x VAR2="v y" git push`;
 *   - the `env` wrapper: `env -i VAR=x git push` (flags `-i`/`-p`/`-v`, `-u NAME`
 *     and attached `-uNAME`, `-C DIR`/`-CDIR`, assignments and one `--`
 *     terminator);
 *   - the `command` builtin prefix: `command git push`;
 *   - ONE level of `bash -c "…"` / `sh -c '…'` — the inner string is the real
 *     command and runs through the same pipeline (env/command stripping included,
 *     a second shell level is not unwrapped);
 *   - git's global options: valueless short flags and clusters (`-p`, `-np`),
 *     value-taking globals (`-C <dir>`, `-c <k=v>`, `--git-dir <dir>`), long flags
 *     with or without `=` (`--no-pager`, `--paginate`, `--git-dir=x`) — then the
 *     subcommand word is located.
 *
 * A segment yields at most one invocation:
 *   { gitArgs, subcommands, dir, rest, segment, globals }
 *     gitArgs     — everything after the `git` word, tokens joined with single
 *                   spaces, per-token quoting preserved as written;
 *     subcommands — the word(s) at the subcommand position ([] when none is
 *                   located — a bare `git`, a dangling `-C`, …);
 *     dir         — the `-C <dir>` target, unquoted, or null;
 *     rest        — the tokens after the subcommand word, joined the same way;
 *     segment     — the wrapper-free segment the invocation was parsed from;
 *     globals     — the leading global options the parser consumed, in order:
 *                   [{ flag, value }] — the option token as written ("-c",
 *                   "-C", "--no-pager", "--git-dir=/tmp/x") and the value token
 *                   that follows it, unquoted (null for a valueless option).
 *
 * Documented blind spots (the same ones every Bash core here has): the segment
 * split is quote-unaware (a `&&` inside a quoted string splits the command), the
 * shell unwrap is one level deep, `command` flags (`command -p git …`) and
 * short-flag clusters hiding a value (`-Cx` read as `-C x`) are not decoded, and
 * an unrecognized shape reads as "no git invocation" — the guards' own doctrine
 * (fail-open parse, fail-closed policy) is untouched here.
 *
 * Pure data and pure functions only — no I/O (the house rule for cores).
 */

/** Quote-aware tokenization of a command string — the shape the other Bash cores
 *  use: a quoted `-m "fix --no-verify flag"` message stays ONE token, so a flag
 *  named inside prose does not count as a flag. */
export function shellTokens(s) {
  return String(s ?? "").match(/"[^"]*"|'[^']*'|\S+/g) ?? [];
}

/** Split a (possibly compound) shell command into its raw segments — `&&`, `||`,
 *  `;`, `|` and newlines separate. Quoting is honored: a separator inside a quoted
 *  string belongs to that string, so `bash -c "git add . && git push"` stays one
 *  segment (and its inner command line is split after the unwrap) and a commit
 *  message `"fix; git push"` is not a second command. An unbalanced quote falls
 *  back to the quote-unaware split — a shape no parser can trust, and a false split
 *  only ever produces segments the guards do not recognize. */
export function shellSegments(command) {
  const s = String(command ?? "");
  const out = [];
  let cur = "";
  let quote = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quote) {
      cur += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === "&" && s[i + 1] === "&") {
      out.push(cur);
      cur = "";
      i++;
      continue;
    }
    if (ch === "|" && s[i + 1] === "|") {
      out.push(cur);
      cur = "";
      i++;
      continue;
    }
    if (ch === ";" || ch === "|" || ch === "\n") {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  if (quote) return s.split(/&&|\|\||;|\||\n/); // unbalanced — the naive split
  out.push(cur);
  return out;
}

/** Strips one pair of surrounding quotes ("…" or '…'); other tokens pass through. */
export function unquoteToken(token) {
  const t = String(token);
  return /^".*"$/.test(t) || /^'.*'$/.test(t) ? t.slice(1, -1) : t;
}

/** [firstToken, restOfString], or null — whitespace separates, quotes keep a token. */
function takeToken(s) {
  const m = /^\s*("[^"]*"|'[^']*'|\S+)/.exec(s);
  return m ? [m[1], s.slice(m[0].length)] : null;
}

// The value of an assignment may be empty (`VAR= git push` is valid shell) — an
// empty value still consumes the head, so the invocation behind it stays visible.
const ASSIGN_WORD = /^[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S*)(?:\s+|$)/;
const HEAD_WORD = /^([A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S*)|command)(?:\s+|$)/;
const ENV_HEAD = /^env(?:\s+|$)/;
const IS_SHELL = (token) => {
  const w = unquoteToken(token);
  return w === "bash" || w === "sh";
};

/** Consumes an `env`-wrapper head: the `env` word, then repeatedly `-i`/`-p`/`-v`
 *  flags, `-u NAME` pairs, VAR=value assignments (quoted values allowed, as
 *  HEAD_WORD already handles), and one `--` terminator. Stops at the first other
 *  token and returns the remainder. A dangling `-u` (no name follows) returns the
 *  empty string — no invocation results (fail-safe). String-based like stripHead:
 *  a quoted assignment value must not split. */
function consumeEnvHead(s) {
  let rest = s.replace(ENV_HEAD, "").trim();
  let terminated = false;
  for (;;) {
    if (!rest) return rest;
    if (!terminated) {
      const dash = /^--(?:\s+|$)/.exec(rest);
      if (dash) {
        terminated = true;
        rest = rest.slice(dash[0].length).trim();
        continue;
      }
      const flag = /^-[ipv]+(?:\s+|$)/.exec(rest);
      if (flag) {
        rest = rest.slice(flag[0].length).trim();
        continue;
      }
      const u = /^-u(?:\s+|$)/.exec(rest);
      if (u) {
        const afterU = rest.slice(u[0].length).trim();
        const name = takeToken(afterU);
        if (!name) return ""; // dangling -u consumes the remainder — no invocation
        rest = name[1].trim();
        continue;
      }
      const uAttached = /^-u\S+(?:\s+|$)/.exec(rest);
      if (uAttached) {
        rest = rest.slice(uAttached[0].length).trim();
        continue;
      }
      const cPair = /^-C(?:\s+|$)/.exec(rest);
      if (cPair) {
        const afterC = rest.slice(cPair[0].length).trim();
        const dir = takeToken(afterC);
        if (!dir) return ""; // dangling -C consumes the remainder — no invocation
        rest = dir[1].trim();
        continue;
      }
      const cAttached = /^-C\S+(?:\s+|$)/.exec(rest);
      if (cAttached) {
        rest = rest.slice(cAttached[0].length).trim();
        continue;
      }
    }
    const assign = ASSIGN_WORD.exec(rest);
    if (assign) {
      rest = rest.slice(assign[0].length).trim();
      continue;
    }
    return rest;
  }
}

/** Strips leading environment assignments, `env` wrappers and `command` builtin
 *  prefixes — in any alternation (`VAR=x env A=1 command git push` too), none of
 *  them consumed as git's own. The head is matched on the string, not token-wise:
 *  a quoted value with spaces (`VAR2="v y"`) would otherwise be split by the
 *  tokenizer. */
export function stripHead(segment) {
  let s = String(segment ?? "").trim();
  for (;;) {
    if (ENV_HEAD.test(s)) {
      s = consumeEnvHead(s);
      continue;
    }
    const m = HEAD_WORD.exec(s);
    if (!m) return s;
    s = s.slice(m[0].length).trim();
  }
}

/** One segment with its wrappers removed: env assignments, `env` wrappers and
 *  `command` prefixes, then — at most once — a `bash -c "…"` / `sh -c '…'` wrap whose inner string is
 *  the real command. The inner text itself loses its env/command heads but is not
 *  unwrapped a second time (a documented one-level cap). Anything else passes
 *  through unchanged. */
export function unwrapSegment(segment) {
  const s = stripHead(segment);
  const head = takeToken(s);
  if (!head || !IS_SHELL(head[0])) return s;
  let rest = head[1];
  let afterC = null;
  for (;;) {
    const flag = takeToken(rest);
    if (!flag) break;
    const tok = unquoteToken(flag[0]);
    if (/^-[A-Za-z]*c$/.test(tok)) {
      afterC = flag[1]; // everything after the `-c` flag token
      break;
    }
    if (/^-[A-Za-z]+$/.test(tok)) {
      rest = flag[1]; // bash's own flags (-l, -r, -lc …) — skipped
      continue;
    }
    break;
  }
  if (afterC === null) return s;
  // bash semantics: the first token after -c is the command string; further
  // tokens are $0, $1 … — not part of the command.
  const inner = takeToken(afterC);
  return inner ? stripHead(unquoteToken(inner[0])) : s;
}

/** Git global options that take a separate value token (`--git-dir <dir>`); the
 *  `=` form (`--git-dir=x`) is always valueless-position here. */
const VALUE_LONG_GLOBALS = new Set(["--git-dir", "--work-tree", "--namespace", "--super-prefix"]);

/** Parses ONE wrapper-free segment into a git invocation, or null when the segment
 *  is not a `git`-headed command. Walks the leading global options (valueless
 *  short flags and clusters, `-C`/`-c` with their value tokens, long flags with or
 *  without `=`), then reads the subcommand word. The globals it consumed are
 *  exposed in `globals` (additive — the other fields are unchanged): a guard that
 *  must read a global's value (`-c core.hooksPath=/x`) reads it here, and not by
 *  stepping over the options by pairs — the valueless ones (`--no-pager`, `-p`)
 *  shift such a walk off the `-c` and hide it. */
export function parseGitSegment(segment) {
  const toks = shellTokens(segment);
  if (!toks.length || unquoteToken(toks[0]) !== "git") return null;
  let dir = null;
  const globals = [];
  let i = 1;
  while (i < toks.length) {
    const t = toks[i];
    const takesValue =
      t === "-C" || t === "-c" || (t.startsWith("--") && VALUE_LONG_GLOBALS.has(t) && !t.includes("="));
    if (takesValue) {
      if (i + 1 >= toks.length) {
        globals.push({ flag: t, value: null }); // a dangling value-taking global — no value follows
        i = toks.length; // no subcommand follows
        break;
      }
      const value = unquoteToken(toks[i + 1]);
      globals.push({ flag: t, value });
      if (t === "-C") dir = value; // --git-dir names the .git dir, not the worktree — not a cwd
      i += 2;
      continue;
    }
    if (t.startsWith("-")) {
      globals.push({ flag: t, value: null }); // valueless short flag/cluster or long flag (`-p`, `-np`, `--no-pager`, `--git-dir=x`)
      i += 1;
      continue;
    }
    break; // the subcommand word
  }
  const subcommands = i < toks.length ? [unquoteToken(toks[i])] : [];
  return {
    gitArgs: toks.slice(1).join(" "),
    subcommands,
    dir,
    rest: toks.slice(i + 1).join(" "),
    segment: String(segment).trim(),
    globals,
  };
}

/** Every git invocation in a (possibly compound) shell command: each segment is
 *  unwrapped (env assignments, `command`, one bash/sh -c level) and parsed. */
export function gitInvocations(command) {
  const out = [];
  for (const raw of shellSegments(command)) {
    const segment = raw.trim();
    if (!segment) continue;
    // An unwrapped `bash -c "…"` string is a command line of its own: its own
    // `&&` / `;` / `|` separators are split here and every part is parsed, so
    // `bash -c "git status && git push"` cannot hide the push from the guards. Each
    // part still gets its env/command heads stripped; a second shell level is not
    // unwrapped (the documented one-level cap).
    for (const part of shellSegments(unwrapSegment(segment))) {
      const p = part.trim();
      if (!p) continue;
      const invocation = parseGitSegment(stripHead(p));
      if (invocation) out.push(invocation);
    }
  }
  return out;
}

/** The canonical "git <subcommand …>" form of one shell segment: the wrappers
 *  (env assignments, `command`, one bash/sh -c level) and the recognized global
 *  options are stripped; the subcommand and its arguments remain, per-token
 *  quoting as written. A segment that is not a git invocation comes back
 *  unchanged; a git head without a located subcommand reduces to "git". */
export function canonicalGitCommand(segment) {
  const inner = unwrapSegment(segment);
  const invocation = parseGitSegment(inner);
  if (!invocation) return segment;
  if (!invocation.subcommands.length) return "git";
  return ["git", ...invocation.subcommands, invocation.rest].filter(Boolean).join(" ");
}

/** True when one of the tokens is a short-flag cluster containing the letter
 *  (`-n`, `-np`, `-df` …) — the shape where short and long flags diverge between
 *  subcommands and only the parsed cluster letters tell them apart. */
export function shortClusterHas(tokens, letter) {
  return tokens.some((tok) => /^-[^-]/.test(tok) && tok.slice(1).includes(letter));
}
