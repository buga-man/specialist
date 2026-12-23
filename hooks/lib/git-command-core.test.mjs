/**
 * Tests for git-command-core.mjs — the one parser of git invocations inside a
 * (possibly compound) shell command. The bar of every case: the shapes that used to
 * evade the per-core regexes (valueless short globals and clusters, env prefixes,
 * `command`, one bash/sh -c level, long globals) resolve to the same invocation a
 * plain `git push` yields, and non-git segments stay invisible.
 * Pure functions, no I/O and no mocks.
 * Run: node --test hooks/lib/git-command-core.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canonicalGitCommand,
  gitInvocations,
  parseGitSegment,
  shortClusterHas,
  shellSegments,
  shellTokens,
  stripHead,
  unwrapSegment,
} from "./git-command-core.mjs";

test("a plain invocation: gitArgs, subcommand, dir, rest", () => {
  assert.deepEqual(parseGitSegment("git push origin main"), {
    gitArgs: "push origin main",
    subcommands: ["push"],
    dir: null,
    rest: "origin main",
    segment: "git push origin main",
    globals: [],
  });
  assert.deepEqual(parseGitSegment("git commit -m 'msg'"), {
    gitArgs: "commit -m 'msg'",
    subcommands: ["commit"],
    dir: null,
    rest: "-m 'msg'", // per-token quoting preserved
    segment: "git commit -m 'msg'",
    globals: [],
  });
});

test("previously-evasive shapes: valueless short globals and clusters", () => {
  assert.deepEqual(parseGitSegment("git -p push origin main").subcommands, ["push"]);
  assert.deepEqual(parseGitSegment("git -np push").subcommands, ["push"]);
  assert.deepEqual(parseGitSegment("git -qnp push").subcommands, ["push"]);
  assert.equal(parseGitSegment("git -p push origin main").rest, "origin main");
  assert.deepEqual(parseGitSegment("gitk --all"), null); // gitk is not git
});

test("previously-evasive shapes: env assignments and the command builtin", () => {
  const env = parseGitSegment(unwrapSegment("ENV=x git push"));
  assert.deepEqual(env.subcommands, ["push"]);
  assert.equal(env.gitArgs, "push");
  assert.deepEqual(parseGitSegment(unwrapSegment('VAR=1 VAR2="v y" git push')).subcommands, ["push"]);
  assert.deepEqual(parseGitSegment(unwrapSegment("FOO='a b' GIT_AUTHOR_NAME=x git push")).subcommands, ["push"]);
  assert.deepEqual(parseGitSegment(unwrapSegment("command git push")).subcommands, ["push"]);
  assert.deepEqual(parseGitSegment(unwrapSegment("VAR=x command git push")).subcommands, ["push"]);
  assert.equal(parseGitSegment("echo git push"), null); // the binary word is still needed
  assert.equal(parseGitSegment(unwrapSegment("FOO=git push")), null); // `FOO=git` is an assignment, `push` is not git
});

test("previously-evasive shapes: long globals with and without =", () => {
  assert.deepEqual(parseGitSegment("git --no-pager push").subcommands, ["push"]);
  assert.deepEqual(parseGitSegment("git --paginate push").subcommands, ["push"]);
  assert.deepEqual(parseGitSegment("git --git-dir=/tmp/x push").subcommands, ["push"]);
  assert.deepEqual(parseGitSegment("git --git-dir /tmp/x push").subcommands, ["push"]);
  assert.deepEqual(parseGitSegment("git -c core.pager=cat -C /tmp/r status").subcommands, ["status"]);
});

test("the leading global options are exposed: the flag and its value, in order", () => {
  assert.deepEqual(parseGitSegment("git push").globals, []);
  assert.deepEqual(parseGitSegment("git --no-pager -C /tmp/r -c a.b=c status").globals, [
    { flag: "--no-pager", value: null }, // a valueless global
    { flag: "-C", value: "/tmp/r" },
    { flag: "-c", value: "a.b=c" },
  ]);
  assert.deepEqual(parseGitSegment('git -c "core.hooksPath=/tmp/my hooks" commit').globals, [
    { flag: "-c", value: "core.hooksPath=/tmp/my hooks" }, // the value token, unquoted
  ]);
  assert.deepEqual(parseGitSegment("git --git-dir=/tmp/x push").globals, [
    { flag: "--git-dir=/tmp/x", value: null }, // the = form carries its value in the flag itself
  ]);
  assert.deepEqual(parseGitSegment("git -c").globals, [{ flag: "-c", value: null }]); // a dangling global
  assert.deepEqual(parseGitSegment("git commit -c HEAD").globals, []); // the subcommand's own options are not globals
  assert.equal(parseGitSegment("echo git push"), null); // no invocation at all
});

test("the -C target lands in dir, unquoted; --git-dir does not (it names .git, not the worktree)", () => {
  assert.equal(parseGitSegment("git -C /tmp/repo status").dir, "/tmp/repo");
  assert.equal(parseGitSegment('git -C "my dir" push').dir, "my dir");
  assert.equal(parseGitSegment("git --git-dir=/tmp/x/.git status").dir, null);
});

test("a bare git, a dangling -C, a lone global — no subcommand located", () => {
  assert.deepEqual(parseGitSegment("git").subcommands, []);
  assert.deepEqual(parseGitSegment("git -C").subcommands, []);
  assert.deepEqual(parseGitSegment("git --no-pager").subcommands, []);
  assert.equal(parseGitSegment("git").rest, "");
});

test("bash -c / sh -c: the inner string is the real command (one level)", () => {
  assert.deepEqual(parseGitSegment(unwrapSegment('bash -c "git push --no-verify"')).rest, "--no-verify");
  assert.deepEqual(parseGitSegment(unwrapSegment("sh -c 'git add .env'")).subcommands, ["add"]);
  assert.deepEqual(parseGitSegment(unwrapSegment('bash -lc "git push"')).subcommands, ["push"]);
  // one level: a second shell wrap is not decoded — the documented cap
  assert.equal(unwrapSegment(`bash -c "bash -c 'git push'"`), "bash -c 'git push'");
  // env/command heads are still stripped inside the inner text
  assert.equal(unwrapSegment('bash -c "VAR=x command git push"'), "git push");
  // a wrapper that is not a shell wrap passes through
  assert.equal(unwrapSegment("git push"), "git push");
  assert.equal(unwrapSegment("bash script.sh"), "bash script.sh");
});

test("gitInvocations: compound commands and wrappers, one invocation per git word", () => {
  const invs = gitInvocations("cd a && git commit -m x || ENV=y git push");
  assert.deepEqual(
    invs.map((i) => [i.subcommands[0], i.rest]),
    [
      ["commit", "-m x"],
      ["push", ""],
    ],
  );
  assert.deepEqual(gitInvocations('bash -c "git push"').map((i) => i.subcommands[0]), ["push"]);
  // a compound inner command is split after the unwrap — nothing hides behind the wrap
  assert.deepEqual(gitInvocations('bash -c "cd a && git push"').map((i) => i.subcommands[0]), ["push"]);
  assert.deepEqual(gitInvocations("FOO=1 bash -c 'git add .env'").map((i) => i.subcommands[0]), ["add"]);
  assert.deepEqual(gitInvocations("gitk --all && echo git push"), []);
  assert.deepEqual(
    gitInvocations('bash -c "git add . && git push"').map((i) => i.subcommands),
    [["add"], ["push"]],
  );
  // a separator inside a quoted value is not a second command
  assert.deepEqual(gitInvocations('git commit -m "fix; git push"').map((i) => i.subcommands), [["commit"]]);
  // an empty env value still consumes the head, so the invocation behind it stays visible
  assert.deepEqual(gitInvocations("VAR= git push").map((i) => i.subcommands), [["push"]]);
});

test("env wrappers: flags, -u pairs, assignments and -- are stripped", () => {
  const cases = [
    ["env FOO=1 git push", "git push"],
    ["env -i git push", "git push"],
    ["env -u HOME A=1 git push", "git push"],
    ["env -- FOO=1 git push", "git push"],
    ["env FOO=1 command git push", "git push"],
    ["VAR=x env A=1 git push", "git push"],
    ["env -p git push", "git push"],
    ["env -uHOME A=1 git push", "git push"],
    ["env -C /tmp git push", "git push"],
    ["env -C/tmp git push", "git push"],
    ["env FOO=1 ls", "ls"],
    ["env", ""],
  ];
  for (const [input, expected] of cases) assert.equal(unwrapSegment(input), expected, input);
  // a name-less -u consumes the remainder — no invocation results (fail-safe)
  assert.equal(parseGitSegment(unwrapSegment("env -u")), null);
  assert.equal(parseGitSegment(unwrapSegment("env -u git push")), null);
  // the same rows through the git parser: wrapped git rows yield an invocation, the rest null
  assert.deepEqual(parseGitSegment(unwrapSegment("env FOO=1 git push")).subcommands, ["push"]);
  assert.deepEqual(parseGitSegment(unwrapSegment("env -i git push")).subcommands, ["push"]);
  assert.deepEqual(parseGitSegment(unwrapSegment("env -u HOME A=1 git push")).subcommands, ["push"]);
  assert.deepEqual(parseGitSegment(unwrapSegment("env -- FOO=1 git push")).subcommands, ["push"]);
  assert.deepEqual(parseGitSegment(unwrapSegment("env FOO=1 command git push")).subcommands, ["push"]);
  assert.deepEqual(parseGitSegment(unwrapSegment("VAR=x env A=1 git push")).subcommands, ["push"]);
  assert.deepEqual(parseGitSegment(unwrapSegment("env -p git push")).subcommands, ["push"]);
  assert.deepEqual(parseGitSegment(unwrapSegment("env -uHOME A=1 git push")).subcommands, ["push"]);
  assert.deepEqual(parseGitSegment(unwrapSegment("env -C /tmp git push")).subcommands, ["push"]);
  assert.deepEqual(parseGitSegment(unwrapSegment("env -C/tmp git push")).subcommands, ["push"]);
  assert.equal(parseGitSegment(unwrapSegment("env -u git push")), null);
  assert.equal(parseGitSegment(unwrapSegment("env FOO=1 ls")), null);
  assert.equal(parseGitSegment(unwrapSegment("env")), null);
  // quoted -u name and git global options after the env wrapper
  assert.equal(unwrapSegment('env -u "MY VAR" git push'), "git push");
  assert.equal(canonicalGitCommand("env FOO=1 git -C sub push"), "git push");
});

test("stripHead: env assignments and the command builtin, empty values included", () => {
  assert.equal(stripHead("git push"), "git push");
  assert.equal(stripHead("VAR= git push"), "git push");
  assert.equal(stripHead('VAR="v y" command git push'), "git push");
  assert.equal(stripHead("FOO='a b' git push"), "git push");
});

test("shellSegments and shellTokens: the shared primitives", () => {
  assert.deepEqual(shellSegments("a && b; c || d | e\nf"), ["a ", " b", " c ", " d ", " e", "f"]);
  // a separator inside quotes belongs to the string, not to the command line
  assert.deepEqual(shellSegments('bash -c "a && b" ; c'), ['bash -c "a && b" ', " c"]);
  assert.deepEqual(shellSegments('git commit -m "fix; git push"'), ['git commit -m "fix; git push"']);
  // an unbalanced quote falls back to the quote-unaware split (fail-closed)
  assert.deepEqual(shellSegments('echo "unbalanced && git push'), ['echo "unbalanced ', " git push"]);
  assert.deepEqual(shellTokens('git commit -m "a && b"'), ["git", "commit", "-m", '"a && b"']);
  assert.deepEqual(shellTokens(""), []);
  assert.deepEqual(shellTokens(null), []);
});

test("canonicalGitCommand: wrappers and globals stripped, arguments preserved", () => {
  assert.equal(canonicalGitCommand("git push"), "git push"); // byte-identical for the plain shape
  assert.equal(canonicalGitCommand("git commit -m 'msg'"), "git commit -m 'msg'");
  assert.equal(canonicalGitCommand("git -C ../other -c user.name=x push"), "git push");
  assert.equal(canonicalGitCommand("git -C ../other -c user.name=x -c a.b=y push origin main"), "git push origin main");
  assert.equal(canonicalGitCommand("git --no-pager push"), "git push");
  assert.equal(canonicalGitCommand("git -p -np push"), "git push");
  assert.equal(canonicalGitCommand("ENV=x command git push origin"), "git push origin");
  assert.equal(canonicalGitCommand('bash -c "git push --no-verify"'), "git push --no-verify");
  assert.equal(canonicalGitCommand("git -C /tmp -c core.pager=cat --no-pager log --oneline"), "git log --oneline");
  assert.equal(canonicalGitCommand("npm test"), "npm test"); // non-git — unchanged
  assert.equal(canonicalGitCommand("echo 'git push'"), "echo 'git push'"); // not a git head
  assert.equal(canonicalGitCommand("git -C"), "git"); // a git head without a subcommand
});

test("shortClusterHas: cluster letters, never long flags", () => {
  assert.equal(shortClusterHas(["-n"], "n"), true);
  assert.equal(shortClusterHas(["-np"], "n"), true);
  assert.equal(shortClusterHas(["-pn"], "n"), true);
  assert.equal(shortClusterHas(["-df"], "d"), true);
  assert.equal(shortClusterHas(["--dry-run"], "n"), false);
  assert.equal(shortClusterHas(["--no-verify"], "n"), false);
  assert.equal(shortClusterHas(["origin"], "n"), false);
  assert.equal(shortClusterHas(["-D"], "d"), false); // case-sensitive
  assert.equal(shortClusterHas([], "n"), false);
});
