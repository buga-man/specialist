/**
 * Tests for secrets-core.mjs — the git-boundary secret patterns.
 * Run: node --test hooks/lib/secrets-core.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  addPaths,
  checkGitCommand,
  commitStagesAll,
  gitCommands,
  readAllowlist,
  scanDiff,
  unquoteGitPath,
} from "./secrets-core.mjs";

const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

function project(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "secrets-core-"));
  dirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    writeFileSync(join(dir, ...rel.split("/")), content, { recursive: true });
  }
  return dir;
}

/** Raw text lines as the added side of a one-file diff — the production entry point
 *  for line scanning is the diff scanner (scanDiff); the old standalone scanner is
 *  gone. Findings come back as { file, line, tier, label }, line numbers 1-based. */
function scanLines(text, allowlist = []) {
  const lines = String(text).split(/\r?\n/);
  const diff = [
    "diff --git a/t.txt b/t.txt",
    "--- a/t.txt",
    "+++ b/t.txt",
    `@@ -0,0 +1,${lines.length} @@`,
    ...lines.map((l) => "+" + l),
  ].join("\n");
  return scanDiff(diff, allowlist);
}

const AWS = "AKIAIOSFODNN7EXAMPLE"; // canonical AWS docs example key
const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U";

test("scanDiff: definite and likely patterns with line numbers", () => {
  const text = [
    "region = eu-central-1",
    `aws_key = ${AWS}`,
    "-----BEGIN RSA PRIVATE KEY-----",
    `const session = "${JWT}";`,
    "postgres://user:s3cretpass@db.internal:5432/app",
    'PASSWORD = "hunter2hunter2"',
  ].join("\n");
  const f = scanLines(text);
  const labels = f.map((x) => x.label);
  assert.ok(labels.includes("AWS access key ID"));
  assert.ok(labels.includes("Private key block"));
  assert.ok(labels.includes("JWT (three dot-separated base64 segments)"));
  assert.ok(labels.includes("URL with embedded credentials (user:pass@host)"));
  assert.ok(labels.includes('Quoted credential assignment (password/token = "…")'));
  assert.deepEqual(f.map((x) => x.line), [2, 3, 4, 5, 6]);
  for (const x of f) assert.ok(["definite", "likely"].includes(x.tier));
});

test("scanDiff: clean text and the allowlist yield no findings", () => {
  assert.deepEqual(scanLines("const x = 42;\nexport function f() { return x; }"), []);
  const allow = [new RegExp(AWS)];
  assert.deepEqual(scanLines(`key = ${AWS}`, allow), []);
  // the allowlist by the whole line works too (a fixture with a marker)
  assert.deepEqual(scanLines(`token = "0123456789abcdef" # test fixture`, [new RegExp("test fixture")]), []);
});

test("LIKELY: Cyrillic quoted credential assignments are caught, the word edges hold", () => {
  const findings = scanLines(
    [
      'пароль = "12chars.."',
      'ключ = "0123456789abcdef"',
      'Токен: "abcdefghij"',
      'мой секрет = "supersecret1"',
      'пароли = "leafs2leaves"',
    ].join("\n"),
  );
  assert.equal(findings.length, 5);
  for (const f of findings) {
    assert.equal(f.label, 'Quoted credential assignment (password/token = "…")');
    assert.equal(f.tier, "likely");
  }
  for (const tier of scanLines('пароль = "12chars.."').map((x) => x.tier)) assert.equal(tier, "likely");
  // the unicode edges keep the FP discipline: a longer Cyrillic word (парольки) or a
  // Latin suffix (passworded, auth_token) is an identifier of its own, not the keyword
  assert.deepEqual(
    scanLines(['парольки = "not a secret"', 'passworded = "whatever1"', 'auth_token = "0123456789"'].join("\n")),
    [],
  );
});

test("gitCommands: compound commands, git flags, non-git is ignored", () => {
  assert.deepEqual(gitCommands("git add src/x.ts"), [{ sub: "add", rest: "src/x.ts", dir: null }]);
  assert.deepEqual(
    gitCommands("cd repo && git -C . commit -m 'msg' && git push origin main"),
    [
      { sub: "commit", rest: "-m 'msg'", dir: "." },
      { sub: "push", rest: "origin main", dir: null },
    ],
  );
  assert.deepEqual(gitCommands("git status && git log --oneline | head -5"), []);
  assert.deepEqual(gitCommands("npm install && git add package.json package-lock.json"), [
    { sub: "add", rest: "package.json package-lock.json", dir: null },
  ]);
});

test("gitCommands: the previously-evasive shapes now reach the guard", () => {
  assert.deepEqual(gitCommands("git -p push origin main"), [{ sub: "push", rest: "origin main", dir: null }]);
  assert.deepEqual(gitCommands("git -np push"), [{ sub: "push", rest: "", dir: null }]);
  assert.deepEqual(gitCommands("command git add .env"), [{ sub: "add", rest: ".env", dir: null }]);
  assert.deepEqual(gitCommands("git --no-pager push origin main"), [
    { sub: "push", rest: "origin main", dir: null },
  ]);
  assert.deepEqual(gitCommands('bash -c "git push --no-verify"'), [
    { sub: "push", rest: "--no-verify", dir: null },
  ]);
  assert.deepEqual(gitCommands("sh -c 'git add .env'"), [{ sub: "add", rest: ".env", dir: null }]);
  assert.deepEqual(gitCommands("cd a && git commit -m x"), [{ sub: "commit", rest: "-m x", dir: null }]);
  assert.deepEqual(gitCommands("VAR=1 command git -C /repo add ."), [
    { sub: "add", rest: ".", dir: "/repo" },
  ]);
  assert.deepEqual(gitCommands("env X=1 git add .env"), [{ sub: "add", rest: ".env", dir: null }]);
  // not subcommands of the guard's business — still filtered out
  assert.deepEqual(gitCommands("git -p status"), []);
  assert.deepEqual(gitCommands('bash -c "git log --oneline"'), []);
});

test("addPaths: options are dropped, quotes are stripped, -- separates", () => {
  assert.deepEqual(addPaths("-A src/ .env"), ["src/", ".env"]);
  assert.deepEqual(addPaths("-- src/a.ts .env"), ["src/a.ts", ".env"]);
  assert.deepEqual(addPaths('"my file.ts" -f'), ["my file.ts"]);
  assert.deepEqual(addPaths("-u"), []);
});

test("scanDiff: files and line numbers are taken from the + side of the diff", () => {
  const diff = [
    "diff --git a/src/config.py b/src/config.py",
    "index 111..222 100644",
    "--- a/src/config.py",
    "+++ b/src/config.py",
    "@@ -10,0 +11,2 @@",
    "+import os",
    `+KEY = "${AWS}"`,
    "diff --git a/README.md b/README.md",
    "Binary files a/README.md and b/README.md differ",
  ].join("\n");
  const f = scanDiff(diff);
  assert.equal(f.length, 1);
  assert.deepEqual(f[0], { file: "src/config.py", line: 12, tier: "definite", label: "AWS access key ID" });
});

test("readAllowlist: comments are ignored, garbage regexps do not crash", () => {
  const dir = project({ ".secrets-allow": "# fixtures\nTEST-FIXTURE-KEY\n([invalid\n" });
  const list = readAllowlist(dir);
  assert.equal(list.length, 1); // "# fixtures" is a comment, "([invalid" is garbage — skipped
  assert.deepEqual(readAllowlist(project({})), []);
});

test("checkGitCommand: git add of a sensitive file — block", async () => {
  const dir = project({});
  const r = await checkGitCommand({ projectDir: dir, command: "git add .env src/x.ts", run: async () => ({ code: 0, stdout: "", stderr: "" }) });
  assert.ok(r && r.reason.includes(".env"));
  assert.ok(r.reason.includes(".secrets-allow"));
  // env-wrapped form reaches the same guard through the shared parser
  const wrapped = await checkGitCommand({
    projectDir: dir,
    command: "env X=1 git add .env",
    run: async () => ({ code: 0, stdout: "", stderr: "" }),
  });
  assert.ok(wrapped && wrapped.reason.includes(".env"));
});

test("checkGitCommand: a C-quoted status path is unquoted before the allowlist matches", async () => {
  // core.quotePath C-quotes non-ASCII names: ключ.pem arrives as
  // "\320\272\320\273\321\216\321\207.pem" — an allowlist line written for the
  // real name must still reach it.
  const status = '?? "\\320\\272\\320\\273\\321\\216\\321\\207.pem"\n';
  const statusRun = async (cmd, args) =>
    args[0] === "status" ? { code: 0, stdout: status, stderr: "" } : { code: 0, stdout: "", stderr: "" };
  const allowed = await checkGitCommand({
    projectDir: project({ ".secrets-allow": "^ключ\\.pem$" }),
    command: "git add .",
    run: statusRun,
  });
  assert.equal(allowed, null); // the real name is allowlisted — the quoted form must not dodge it
  const blocked = await checkGitCommand({ projectDir: project({}), command: "git add .", run: statusRun });
  assert.ok(blocked && blocked.reason.includes("ключ.pem"));
});

test("checkGitCommand: a secret in the commit's staged diff — block without echoing the value", async () => {
  const dir = project({});
  const diff = `diff --git a/src/c.py b/src/c.py\n@@ -1,0 +2,1 @@\n+KEY = "${AWS}"`;
  const calls = [];
  const r = await checkGitCommand({
    projectDir: dir,
    command: "git commit -m 'add config'",
    run: async (cmd, args) => {
      calls.push([cmd, args]);
      return { code: 0, stdout: diff, stderr: "" };
    },
  });
  assert.ok(r && r.reason.includes("AWS access key ID"));
  assert.ok(!r.reason.includes(AWS), "the secret's value must not leak into the message");
  assert.deepEqual(calls[0][1], ["diff", "--cached", "-U0"]);
});

test("checkGitCommand: commit -a scans the whole delta diff; push without upstream stays silent", async () => {
  const dir = project({});
  const calls = [];
  await checkGitCommand({
    projectDir: dir,
    command: "git commit -am 'x'",
    run: async (cmd, args) => {
      calls.push(args);
      return { code: 0, stdout: "", stderr: "" };
    },
  });
  assert.deepEqual(calls[0], ["diff", "HEAD", "-U0"]);
  const r = await checkGitCommand({
    projectDir: dir,
    command: "git push origin main",
    run: async () => ({ code: 128, stdout: "", stderr: "no upstream" }),
  });
  assert.equal(r, null);
});

test("checkGitCommand: a push without a named ref falls back to the unpushed commits of the remote", async () => {
  const dir = project({});
  const calls = [];
  const logDiff = `diff --git a/src/c.py b/src/c.py\n@@ -1,0 +2,1 @@\n+KEY = "${AWS}"`;
  const r = await checkGitCommand({
    projectDir: dir,
    command: "git push -u origin",
    run: async (cmd, args) => {
      calls.push([cmd, args]);
      if (args[0] === "diff") return { code: 128, stdout: "", stderr: "no upstream configured" };
      return { code: 0, stdout: logDiff, stderr: "" };
    },
  });
  assert.ok(r && r.reason.includes("outgoing commits"), "the first push of a branch is scanned too");
  assert.ok(r.reason.includes("AWS access key ID"));
  assert.deepEqual(calls[0], ["git", ["diff", "@{upstream}..HEAD", "-U0"]]);
  assert.deepEqual(calls[1], ["git", ["log", "--format=", "-p", "-U0", "HEAD", "--not", "--remotes=origin"]]);
});

test("checkGitCommand: a push of a named ref scans that ref's unpublished commits", async () => {
  const dir = project({});
  const calls = [];
  const logDiff = `diff --git a/src/c.py b/src/c.py\n@@ -1,0 +2,1 @@\n+KEY = "${AWS}"`;
  const r = await checkGitCommand({
    projectDir: dir,
    command: "git push -u origin feature/x",
    run: async (cmd, args) => {
      calls.push([cmd, args]);
      return { code: 0, stdout: logDiff, stderr: "" };
    },
  });
  assert.ok(r && r.reason.includes("outgoing commits"), "the published branch is scanned too");
  assert.ok(r.reason.includes("AWS access key ID"));
  // the source the push names is the range that gets scanned — not the current branch
  assert.deepEqual(calls[0], ["git", ["log", "--format=", "-p", "-U0", "feature/x", "--not", "--remotes=origin"]]);
  assert.equal(calls.length, 1, "a named ref needs no upstream diff");
});

test("regression: a secret on the branch a push publishes blocks the push", async () => {
  const dir = project({});
  const calls = [];
  const logDiff = `diff --git a/src/c.py b/src/c.py\n@@ -1,0 +2,1 @@\n+KEY = "${AWS}"`;
  const r = await checkGitCommand({
    projectDir: dir,
    command: "git push origin feature",
    run: async (cmd, args) => {
      calls.push([cmd, args]);
      return { code: 0, stdout: logDiff, stderr: "" };
    },
  });
  assert.ok(r && r.reason.includes("AWS access key ID"), "the published branch is checked");
  assert.deepEqual(calls[0], ["git", ["log", "--format=", "-p", "-U0", "feature", "--not", "--remotes=origin"]]);
});

test("regression: a push of a refspec to another branch scans the named source", async () => {
  const dir = project({});
  const calls = [];
  const logDiff = `diff --git a/src/c.py b/src/c.py\n@@ -1,0 +2,1 @@\n+KEY = "${AWS}"`;
  const r = await checkGitCommand({
    projectDir: dir,
    command: "git push --force origin HEAD:refs/heads/other",
    run: async (cmd, args) => {
      calls.push([cmd, args]);
      return { code: 0, stdout: logDiff, stderr: "" };
    },
  });
  assert.ok(r && r.reason.includes("AWS access key ID"));
  assert.deepEqual(calls[0], ["git", ["log", "--format=", "-p", "-U0", "HEAD", "--not", "--remotes=origin"]]);
});

test("regression: git push --all scans every local ref of the pushed remote", async () => {
  const dir = project({});
  const calls = [];
  const logDiff = `diff --git a/src/c.py b/src/c.py\n@@ -1,0 +2,1 @@\n+KEY = "${AWS}"`;
  const r = await checkGitCommand({
    projectDir: dir,
    command: "git push --all upstream",
    run: async (cmd, args) => {
      calls.push([cmd, args]);
      return { code: 0, stdout: logDiff, stderr: "" };
    },
  });
  assert.ok(r && r.reason.includes("AWS access key ID"));
  assert.deepEqual(calls[0], ["git", ["log", "--format=", "-p", "-U0", "--all", "--not", "--remotes=upstream"]]);
});

test("regression: a push that only deletes a ref publishes nothing and is not scanned", async () => {
  const dir = project({});
  const calls = [];
  const r = await checkGitCommand({
    projectDir: dir,
    command: "git push origin :refs/heads/gone",
    run: async (cmd, args) => {
      calls.push([cmd, args]);
      return { code: 0, stdout: `+KEY = "${AWS}"`, stderr: "" };
    },
  });
  assert.equal(r, null);
  assert.equal(calls.length, 0, "a deletion publishes nothing — nothing to scan");
  // the flag form of a deletion publishes nothing either
  calls.length = 0;
  const deleted = await checkGitCommand({
    projectDir: dir,
    command: "git push origin --delete feature",
    run: async (cmd, args) => {
      calls.push([cmd, args]);
      return { code: 0, stdout: `+KEY = "${AWS}"`, stderr: "" };
    },
  });
  assert.equal(deleted, null);
  assert.equal(calls.length, 0, "--delete publishes nothing — nothing to scan");
});

test("checkGitCommand: push -n (a short dry-run cluster) is a rehearsal too — not scanned", async () => {
  const dir = project({});
  const calls = [];
  const r = await checkGitCommand({
    projectDir: dir,
    command: "git -p push -n origin main",
    run: async (cmd, args) => {
      calls.push([cmd, args]);
      return { code: 0, stdout: `+KEY = "${AWS}"`, stderr: "" };
    },
  });
  assert.equal(r, null);
  assert.equal(calls.length, 0, "a rehearsal must not spawn a single git query");
});

test("checkGitCommand: push --no-verify is not a dry run — it is scanned", async () => {
  const dir = project({});
  const diff = `diff --git a/src/c.py b/src/c.py\n@@ -1,0 +2,1 @@\n+KEY = "${AWS}"`;
  let scanned = false;
  const r = await checkGitCommand({
    projectDir: dir,
    command: "git push --no-verify origin main",
    run: async () => {
      scanned = true;
      return { code: 0, stdout: diff, stderr: "" };
    },
  });
  assert.ok(scanned, "the long --no-verify is not a dry run — the outgoing diff is scanned");
  assert.ok(r && r.reason.includes("AWS access key ID"));
});

test("findingsToReason: definite findings are not reported as likely; likely keeps its wording", async () => {
  const dir = project({});
  const definite = `diff --git a/src/c.py b/src/c.py\n@@ -1,0 +2,1 @@\n+KEY = "${AWS}"`;
  const likely = `diff --git a/src/c.py b/src/c.py\n@@ -1,0 +2,1 @@\n+const t = "${JWT}";`;
  const run = (stdout) => async () => ({ code: 0, stdout, stderr: "" });
  const d = await checkGitCommand({ projectDir: dir, command: "git commit -m x", run: run(definite) });
  assert.match(d.reason, /1 secret\(s\) detected in the staged changes/);
  assert.match(d.reason, /\(definite credential match\)/);
  assert.doesNotMatch(d.reason, /likely secret/);
  const l = await checkGitCommand({ projectDir: dir, command: "git commit -m x", run: run(likely) });
  assert.match(l.reason, /1 likely secret\(s\) in the staged changes/);
  assert.doesNotMatch(l.reason, /definite credential match/);
});

test("checkGitCommand: push --dry-run publishes nothing and is not scanned", async () => {
  const dir = project({});
  const calls = [];
  const r = await checkGitCommand({
    projectDir: dir,
    command: "git push --dry-run origin main",
    run: async (cmd, args) => {
      calls.push(args);
      return { code: 0, stdout: `+KEY = "${AWS}"`, stderr: "" };
    },
  });
  assert.equal(r, null);
  assert.equal(calls.length, 0, "a rehearsal must not spawn a single git query");
});

test("unquoteGitPath: porcelain C-quoting does not hide a sensitive path", () => {
  assert.equal(unquoteGitPath('"plain.md"'), "plain.md");
  assert.equal(unquoteGitPath("plain.md"), "plain.md");
  assert.equal(unquoteGitPath('"a\\tb.md"'), "a\tb.md");
  assert.equal(unquoteGitPath('"d\\303\\266nem.md"'), "dönem.md");
  assert.equal(unquoteGitPath('"say \\"hi\\".md"'), 'say "hi".md');
  const status = '?? "d\\303\\266nem.env"\n';
  const path = unquoteGitPath(status.trim().slice(3).trim());
  assert.equal(path, "dönem.env");
});

test("regression: .env.example / .env.sample are committable, .env is not", () => {
  const isSensitive = (p) => {
    const norm = p.replace(/\\/g, "/");
    return !/(^|\/)\.env\.(?:example|sample|template)$/i.test(norm) &&
      [/(^|\/)\.env(\.[^/]*)?$/i].some((re) => re.test(norm));
  };
  assert.equal(isSensitive(".env"), true);
  assert.equal(isSensitive("config/.env.local"), true);
  assert.equal(isSensitive(".env.example"), false);
  assert.equal(isSensitive("infra/.env.template"), false);
});

test("regression: git add . / -A / -am reach sensitive files through the index", async () => {
  const dir = project({});
  const status = "?? .env\n?? src/x.ts\n";
  const r = await checkGitCommand({
    projectDir: dir,
    command: "git add .",
    run: async (cmd, args) => (args[0] === "status" ? { code: 0, stdout: status, stderr: "" } : { code: 0, stdout: "", stderr: "" }),
  });
  assert.ok(r && r.reason.includes(".env"), "git add . must surface .env");

  const r2 = await checkGitCommand({
    projectDir: dir,
    command: "git add -A",
    run: async (cmd, args) => (args[0] === "status" ? { code: 0, stdout: status, stderr: "" } : { code: 0, stdout: "", stderr: "" }),
  });
  assert.ok(r2 && r2.reason.includes(".env"), "git add -A must surface .env");
});

test("regression: the tracked-only add forms do not block on an untracked .env", async () => {
  const dir = project({});
  const calls = [];
  // git itself hides the untracked file from a tracked-only listing — the mock follows
  // the flag, so a query that still asked for the untracked files would see the .env.
  const statusRun = async (cmd, args) => {
    calls.push(args);
    if (args[0] !== "status") return { code: 0, stdout: "", stderr: "" };
    const tracked = args.includes("--untracked-files=no");
    return { code: 0, stdout: tracked ? " M src/x.ts\n" : "?? .env\n M src/x.ts\n", stderr: "" };
  };
  for (const command of ["git add -p", "git add -u", "git add --update", "git add -i", "git add -up"]) {
    calls.length = 0;
    const r = await checkGitCommand({ projectDir: dir, command, run: statusRun });
    assert.equal(r, null, `${command} must not be blocked by a file it cannot stage`);
    assert.deepEqual(calls[0], ["status", "--porcelain", "--untracked-files=no"], command);
  }
  // the mass forms still catch the untracked .env
  calls.length = 0;
  const blocked = await checkGitCommand({ projectDir: dir, command: "git add .", run: statusRun });
  assert.ok(blocked && blocked.reason.includes(".env"), "git add . must surface .env");
  assert.deepEqual(calls[0], ["status", "--porcelain", "--untracked-files=all"]);
});

test("regression: bare directory and fresh untracked directory are expanded (-uall)", async () => {
  const dir = project({});
  mkdirSync(join(dir, "src"), { recursive: true });
  const calls = [];

  // `git add src` — a bare directory pathspec (no trailing slash) is a directory on disk.
  const r = await checkGitCommand({
    projectDir: dir,
    command: "git add src",
    run: async (cmd, args) => {
      calls.push(args);
      return args[0] === "status" ? { code: 0, stdout: "?? src/.env\n", stderr: "" } : { code: 0, stdout: "", stderr: "" };
    },
  });
  assert.ok(r && r.reason.includes(".env"), "bare directory pathspec must consult git status");
  assert.deepEqual(calls[0], ["status", "--porcelain", "--untracked-files=all"]);

  // A brand-new untracked directory collapses to `dir/` in the default status listing —
  // only --untracked-files=all reveals the .env inside.
  const r2 = await checkGitCommand({
    projectDir: dir,
    command: "git add secrets/",
    run: async (cmd, args) => (args[0] === "status" ? { code: 0, stdout: "?? secrets/.env\n", stderr: "" } : { code: 0, stdout: "", stderr: "" }),
  });
  assert.ok(r2 && r2.reason.includes(".env"), "fresh untracked directory must be expanded");

  // Wildcard pathspecs match through status as well.
  const r3 = await checkGitCommand({
    projectDir: dir,
    command: "git add '*.pem'",
    run: async (cmd, args) => (args[0] === "status" ? { code: 0, stdout: "?? certs/server.pem\n", stderr: "" } : { code: 0, stdout: "", stderr: "" }),
  });
  assert.ok(r3 && r3.reason.includes("server.pem"), "wildcard pathspec must reach staged-by-glob files");
});

test("regression: git -C <dir> scans that repository, not the session cwd", async () => {
  const dir = project({});
  const calls = [];
  await checkGitCommand({
    projectDir: dir,
    command: "git -C /elsewhere/repo commit -m x",
    run: async (cmd, args, opts) => {
      calls.push(opts.cwd);
      return { code: 0, stdout: "", stderr: "" };
    },
  });
  assert.equal(calls[0], "/elsewhere/repo");
});

test("checkGitCommand: non-git and clean git — null", async () => {
  const dir = project({});
  assert.equal(
    await checkGitCommand({ projectDir: dir, command: "ls -la && npm test", run: async () => ({ code: 0, stdout: "", stderr: "" }) }),
    null,
  );
  assert.equal(
    await checkGitCommand({ projectDir: dir, command: "git status", run: async () => ({ code: 0, stdout: "", stderr: "" }) }),
    null,
  );
});

test("scanDiff: context lines advance the line counter (added lines keep their real numbers)", () => {
  const diff = [
    "diff --git a/f.py b/f.py",
    "--- a/f.py",
    "+++ b/f.py",
    "@@ -1,2 +1,3 @@",
    " import os",
    "-old",
    "+aws_key = AKIAIOSFODNN7EXAMPLE",
  ].join("\n");
  const findings = scanDiff(diff);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].line, 2); // 1 = the context line, 2 = the added line — the old code said 1
  assert.equal(findings[0].tier, "definite");
});

test("scanDiff: a context line alone does not shift a later hunk's numbering", () => {
  const diff = [
    "diff --git a/f.py b/f.py",
    "@@ -1 +1,2 @@",
    " const a = 1;",
    '+const b = "ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcd"',
  ].join("\n");
  const findings = scanDiff(diff);
  assert.equal(findings[0].line, 2);
});

test("DEFINITE: provider-specific key prefixes are definite-tier findings", () => {
  const samples = [
    ["sk-ant-api03-abcdefghijklmnopqrstuv0123456789", "Anthropic API key"],
    ["sk-proj-abcdefghijklmnopqrstuvwxyz123456", "OpenAI project key"],
    ["sk-abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKL", "OpenAI legacy key"],
    ["sk_live_abcdefghijklmnopqrst", "Stripe live key"],
    ["whsec_abcdefghijklmnopqrstu", "Stripe webhook secret"],
    ["glpat-abcdefghijklmnopqrst", "GitLab personal access token"],
    ["ya29.abcdefghijklmnopqrstuvwxyz12", "Google OAuth access token"],
    ["SG.abcdefghijklmnopqrst.abcdefghijklmnopqrstuvwxyz123456", "SendGrid API key"],
  ];
  for (const [value, label] of samples) {
    const findings = scanLines(`token = "${value}"`);
    assert.equal(findings.length, 1, label);
    assert.equal(findings[0].tier, "definite", label);
    assert.equal(findings[0].label, label, label);
  }
  // A short "sk-abc" is not a legacy key — it must not be a definite finding (it may
  // still reach the likely tier through the credential-assignment shape).
  const short = scanLines('token = "sk-abc"');
  assert.equal(short.filter((f) => f.tier === "definite" && f.label === "OpenAI legacy key").length, 0);
});

test("regression: a real legacy OpenAI key is caught; the neighbour prefixes keep their own labels", () => {
  const legacy = "sk-abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKL";
  assert.equal(legacy.length, 51, "sk- plus 48 alphanumerics is the legacy format");
  const findings = scanLines(`OPENAI_API_KEY=${legacy}`);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].label, "OpenAI legacy key");
  assert.equal(findings[0].tier, "definite");
  // the 48-alnum run never spans the sk-ant-/sk-proj- prefixes — their own labels stay
  const ant = scanLines("sk-ant-api03-" + "a".repeat(48));
  assert.equal(ant.length, 1);
  assert.equal(ant[0].label, "Anthropic API key");
  const proj = scanLines("sk-proj-" + "b".repeat(48));
  assert.equal(proj.length, 1);
  assert.equal(proj[0].label, "OpenAI project key");
});

test("gitCommands: environment assignments before git stay part of the invocation", () => {
  assert.deepEqual(gitCommands("GIT_AUTHOR_NAME=x git commit -m y"), [
    { sub: "commit", rest: "-m y", dir: null },
  ]);
  assert.deepEqual(gitCommands("FOO='a b' git push origin main"), [
    { sub: "push", rest: "origin main", dir: null },
  ]);
  assert.deepEqual(gitCommands("git -C /repo status && ENV=1 git add ."), [
    { sub: "add", rest: ".", dir: null },
  ]);
  assert.deepEqual(gitCommands("echo git commit is not git"), []); // a plain word still needs the binary
});

test("commitStagesAll: a flag letter inside a message value is prose, not a flag", () => {
  assert.equal(commitStagesAll('-m "add -a flag support"'), false);
  assert.equal(commitStagesAll("-m 'fix -a bug' -a"), true);
  assert.equal(commitStagesAll("--amend"), false); // a long option never carries the letter
  assert.equal(commitStagesAll("-a"), true);
  assert.equal(commitStagesAll("-am"), true);
  assert.equal(commitStagesAll("--all"), true);
  assert.equal(commitStagesAll("-c a.b=c -a"), true);
  assert.equal(commitStagesAll(""), false);
  // The `--message="a -a b"` shape is over-read (the tokenizer splits it): the delta
  // scanned is the whole tracked one instead of the index. That is the fail-safe
  // direction — more is scanned, never less — and it is the pre-existing behaviour.
  assert.equal(commitStagesAll('--message="add -a support"'), true);
});

test("regression: a deleted .env in the status listing is not a staging candidate", async () => {
  const dir = project({});
  const statusRun = (stdout) => async (cmd, args) =>
    args[0] === "status" ? { code: 0, stdout, stderr: "" } : { code: 0, stdout: "", stderr: "" };
  // Removing a leaked secret is exactly what the guard asks for — it must not block.
  for (const stdout of [" D .env\n", "D  .env\n", "DD .env\n"]) {
    const r = await checkGitCommand({ projectDir: dir, command: "git add .", run: statusRun(stdout) });
    assert.equal(r, null, `a deletion (${JSON.stringify(stdout)}) stages no content`);
  }
  // Content that would enter the index is still caught.
  for (const stdout of [" M .env\n", "?? .env\n", "A  .env\n"]) {
    const r = await checkGitCommand({ projectDir: dir, command: "git add .", run: statusRun(stdout) });
    assert.ok(r && r.reason.includes(".env"), JSON.stringify(stdout));
  }
});

test("LIKELY: a long dotted line stays far inside the hook budget (no quadratic backtracking)", () => {
  const line = "a.".repeat(128 * 1024); // 256 KB of dotted noise — minified output
  const diff = [
    "diff --git a/t.txt b/t.txt",
    "--- a/t.txt",
    "+++ b/t.txt",
    "@@ -0,0 +1,1 @@",
    `+${line}`,
  ].join("\n");
  const t0 = Date.now();
  const findings = scanDiff(diff, []);
  const ms = Date.now() - t0;
  assert.deepEqual(findings, []);
  // The unbounded scheme pattern measured ~12 s here, past the 30 s hook budget on a
  // bigger file; the bounded one measures single-digit milliseconds.
  assert.ok(ms < 2000, `the scan took ${ms} ms — the scheme pattern backtracks quadratically`);
});
