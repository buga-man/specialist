/**
 * product-fixture.mjs — a builder of throwaway product trees for tests: one
 * product root with a manifest, two git members (one commit each, pinned
 * identity — CI runners carry no git identity; the kb-fs.test.mjs idiom), one
 * docs member, one worktree-shaped directory (.git as a file) and one
 * junk-named directory. The builder owns the bytes; the tests own the
 * assertions (the kb-fixture convention).
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const GIT_IDENTITY = [
  "-c", "user.name=product-fixture",
  "-c", "user.email=product-fixture@test.invalid",
  "-c", "commit.gpgsign=false",
];

function runGit(cwd, args) {
  const res = spawnSync("git", [...GIT_IDENTITY, ...args], { cwd, encoding: "utf8" });
  if (res.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed in ${cwd}: ${res.stderr}`);
  }
}

function writeFile(dir, rel, text) {
  const p = join(dir, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, text);
}

/** A commit with the pinned identity — the tests use it to move a member's
 *  HEAD after the fixture is built. */
export function fixtureCommit(dir, message) {
  runGit(dir, ['add', '-A']);
  runGit(dir, ['commit', '-m', message, '--allow-empty']);
}

/** Materialize the fixture product; the returned cleanup() erases the tree. */
export function buildProductFixture() {
  const root = mkdtempSync(join(tmpdir(), "product-fixture-"));
  const manifest = {
    schema: 1,
    product: "fixture",
    members: [
      { name: "alpha", path: "alpha", kind: "repo" },
      { name: "beta", path: "beta", kind: "repo" },
      { name: "notes", path: "notes", kind: "docs" },
    ],
    excludes: [],
    docs: ["*.md"],
  };
  mkdirSync(join(root, ".product"), { recursive: true });
  writeFileSync(join(root, "README.md"), "# fixture product\nThe fixture product overview for the root docs tier.\n");
  writeFileSync(join(root, ".product", "product.json"), JSON.stringify(manifest, null, 2));
  const seeds = [
    ["alpha", {
      "README.md": "# alpha\n\nThe alpha engine runs the brakage rules.\n",
      "src/engine.py": "def run():\n    return 1\n",
      "package-lock.json": "{}\n",
      "lib.min.js": "!function(){}()\n",
    }],
    ["beta", { "README.md": "# beta\n\nThe beta api serves the engine.\n", "src/api.js": "export function api() {\n  return 2;\n}\n" }],
  ];
  const members = {};
  for (const [name, files] of seeds) {
    const dir = join(root, name);
    mkdirSync(dir, { recursive: true });
    for (const [rel, text] of Object.entries(files)) writeFile(dir, rel, text);
    if (name === "alpha") {
      // the Layer 0 fodder: a dependency directory and an oversized binary
      writeFile(dir, "node_modules/dep/index.js", "module.exports = 1;\n");
      const big = Buffer.alloc(1024 * 1024 + 16);
      big.write("MZ", 0, "latin1");
      writeFileSync(join(dir, "big.exe"), big);
    }
    runGit(dir, ["init"]);
    runGit(dir, ["add", "-A"]);
    runGit(dir, ["commit", "-m", "fixture seed"]);
    members[name] = dir;
  }
  const notes = join(root, "notes");
  mkdirSync(notes, { recursive: true });
  writeFileSync(join(notes, "overview.md"), "# overview\nThe fixture product overview.\n");
  members.notes = notes;
  const worktreeDir = join(root, "wt-alpha-verify");
  mkdirSync(worktreeDir, { recursive: true });
  writeFileSync(join(worktreeDir, ".git"), "gitdir: /nonexistent/real-gitdir\n");
  const junkDir = join(root, "tags-tmp-sandbox");
  mkdirSync(junkDir, { recursive: true });
  writeFileSync(join(junkDir, "scratch.md"), "# scratch\n");
  return {
    root,
    manifestPath: join(root, ".product", "product.json"),
    members,
    worktreeDir,
    junkDir,
    cleanup() {
      rmSync(root, { recursive: true, force: true });
    },
  };
}
