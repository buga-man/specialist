/**
 * Tests for spec-core.mjs — the plan contract of the spec-gate hook.
 * Run: node --test hooks/lib/spec-core.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { activePlanInfo, applyPatchPaths, decide, editedFilePaths, isAlwaysAllowed, readGateConfig, readMode, scopeChangeNotes } from "./spec-core.mjs";

const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

/** Temp project dir; files are created by path ("/"-separated keys). */
function project(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "spec-core-"));
  dirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  return dir;
}

/** A temp project with the files committed — the Write-flip note needs a git HEAD
 *  to compare against (the only "before" a post-edit hook has). */
function gitProject(files = {}) {
  const dir = project(files);
  const git = (args) => execFileSync("git", args, { cwd: dir, stdio: ["ignore", "ignore", "ignore"] });
  git(["init", "-q"]);
  git(["config", "user.email", "t@example.com"]);
  git(["config", "user.name", "t"]);
  git(["add", "-A"]);
  git(["commit", "-qm", "init"]);
  return dir;
}

/** The approval prefix: a plan authorizes code edits only with `status: approved` in
 *  its frontmatter (the self-owned escape hatch — the agent cannot grant itself
 *  authorization). Inline fixtures below prepend it; APP is the minimal form. */
const APP = "---\nstatus: approved\n---\n";

const PLAN = [
  "---",
  "status: approved",
  "---",
  "",
  "# Plan",
  "",
  "### Task 1: Add export endpoint",
  "- Files: `src/api/export.ts`, `./src/api/export.test.ts`",
  "- Do:",
  "  1. write code",
  "- [x] write tests", // progress checkbox — must not close the task
  "",
  "### Task 2: Wire route",
  "- Files: `src/routes.ts`",
  "",
  "### Task 3: Styles",
  "- Files: `src/**/*.css`",
  "",
].join("\n");

test("gate: a draft plan is a proposal — it authorizes no code edits", () => {
  const dir = project({ "docs/plans/p.md": "---\nstatus: draft\n---\n\n### Task 1: X\n- Files: `src/a.ts`\n" });
  const edit = (p) => decide({ projectDir: dir, filePath: p, mode: "soft" });
  assert.equal(edit("src/a.ts").action, "block");
  assert.match(edit("src/a.ts").reason, /not approved/);
  assert.match(edit("src/a.ts").reason, /status: approved/);
  assert.equal(edit("docs/specs/x.md").action, "allow"); // docs stay editable
  const info = activePlanInfo(dir);
  assert.deepEqual(info.unapprovedPlans, ["docs/plans/p.md"]);
  assert.equal(info.hasOpenTasks, false);
});

test("gate: a plan without frontmatter is unapproved too; hard mode names the same reason", () => {
  const dir = project({ "docs/plans/p.md": "### Task 1: X\n- Files: `src/a.ts`\n" });
  const soft = decide({ projectDir: dir, filePath: "src/a.ts", mode: "soft" });
  assert.equal(soft.action, "block");
  assert.match(soft.reason, /not approved/);
  const hard = decide({ projectDir: dir, filePath: "src/a.ts", mode: "hard" });
  assert.match(hard.reason, /not approved/); // more specific than "no active plan"
});

test("gate: `status: approved` restores the plan's authorization", () => {
  const dir = project({ "docs/plans/p.md": APP + "### Task 1: X\n- Files: `src/a.ts`\n" });
  assert.equal(decide({ projectDir: dir, filePath: "src/a.ts", mode: "soft" }).action, "allow");
});

test("scopeChangeNotes: a plan status flip is a boundary note", () => {
  const notes = scopeChangeNotes({
    file_path: "docs/plans/p.md",
    old_string: "status: draft",
    new_string: "status: approved",
  });
  assert.ok(notes.some((n) => n.includes("approval status")));
  // Without a projectDir there is no "before" to compare a Write against — the
  // fail-safe is silence (the Files-line rule: a whole-file Write stays unnoted).
  const written = scopeChangeNotes({
    file_path: "docs/plans/p.md",
    content: APP + "### Task 1: X\n- Files: `src/a.ts`\n",
  });
  assert.deepEqual(written, []);
});

test("scopeChangeNotes: a Write flipping a plan to approved is a boundary note — git HEAD is the before", () => {
  const dir = gitProject({ "docs/plans/p.md": "---\nstatus: draft\n---\n### Task 1: X\n- Files: `src/a.ts`\n" });
  const flip = scopeChangeNotes(
    { file_path: "docs/plans/p.md", content: APP + "### Task 1: X\n- Files: `src/a.ts`\n" },
    dir,
  );
  assert.ok(flip.some((n) => n.includes("approval status")), "the Write route to a flip is called out");

  // A routine rewrite of an already-approved plan (a Done line lands) stays silent.
  const ok = gitProject({ "docs/plans/p.md": APP + "### Task 1: X\n- Files: `src/a.ts`\n" });
  const routine = scopeChangeNotes(
    { file_path: "docs/plans/p.md", content: APP + "### Task 1: X\n- Files: `src/a.ts`\n- Done: abc123\n" },
    ok,
  );
  assert.deepEqual(routine, []);

  // The fast lane's normal creation — a draft Write — has nothing to flip.
  const draft = scopeChangeNotes(
    { file_path: "docs/plans/p.md", content: "---\nstatus: draft\n---\n### Task 1: X\n- Files: `src/a.ts`\n" },
    dir,
  );
  assert.deepEqual(draft, []);

  // An untracked plan born approved — self-authorization at creation is a flip too.
  const unborn = project({}); // a git-less dir: git cannot answer, which is "no before"
  const born = scopeChangeNotes(
    { file_path: "docs/plans/p.md", content: APP + "### Task 1: X\n- Files: `src/a.ts`\n" },
    unborn,
  );
  assert.ok(born.some((n) => n.includes("approval status")));
});

test("readMode: soft by default, hard/off honored, garbage falls back", () => {
  const dir = project({});
  assert.equal(readMode(dir), "soft");
  writeFileSync(join(dir, ".spec-gate"), "hard\n");
  assert.equal(readMode(dir), "hard");
  writeFileSync(join(dir, ".spec-gate"), "OFF");
  assert.equal(readMode(dir), "off");
  writeFileSync(join(dir, ".spec-gate"), "sometimes");
  assert.equal(readMode(dir), "soft");
});

test("readMode: fast is accepted, case-insensitively", () => {
  const dir = project({});
  writeFileSync(join(dir, ".spec-gate"), "fast\n");
  assert.equal(readMode(dir), "fast");
  writeFileSync(join(dir, ".spec-gate"), "FAST");
  assert.equal(readMode(dir), "fast");
});

test("readGateConfig: the legacy bare word is the mode, role stays null", () => {
  const dir = project({ ".spec-gate": "fast\n" });
  assert.deepEqual(readGateConfig(dir), { mode: "fast", role: null, mutationGuard: false });
});

test("readGateConfig: the line format carries mode and role, with comments and case-insensitivity", () => {
  const dir = project({ ".spec-gate": "# pinned via dispatch\nmode: Hard\nrole: QA\n" });
  assert.deepEqual(readGateConfig(dir), { mode: "hard", role: "qa", mutationGuard: false });
});

test("readGateConfig: role without mode — the mode defaults to soft", () => {
  const dir = project({ ".spec-gate": "role: analyst\n" });
  assert.deepEqual(readGateConfig(dir), { mode: "soft", role: "analyst", mutationGuard: false });
});

test("readGateConfig: mutation-guard opts in only on an explicit on", () => {
  const dir = project({ ".spec-gate": "mutation-guard: on\n" });
  assert.deepEqual(readGateConfig(dir), { mode: "soft", role: null, mutationGuard: true });
  writeFileSync(join(dir, ".spec-gate"), "mutation-guard: ON\n"); // case-insensitive
  assert.equal(readGateConfig(dir).mutationGuard, true);
  writeFileSync(join(dir, ".spec-gate"), "mode: hard\nmutation-guard: off\n");
  assert.equal(readGateConfig(dir).mutationGuard, false);
  writeFileSync(join(dir, ".spec-gate"), "mutation-guard: maybe\n"); // unknown value — off
  assert.equal(readGateConfig(dir).mutationGuard, false);
});

test("readGateConfig: unknown keys and values are ignored, never restrictive", () => {
  // role validation is the consumer's job (skill-gate-core knows the roles map) —
  // the parser stays generic and preserves the word it was given.
  const dir = project({ ".spec-gate": "mode: sometimes\nrole: develop\ntempo: fast\n" });
  assert.deepEqual(readGateConfig(dir), { mode: "soft", role: "develop", mutationGuard: false });
});

test("decide (fast): file gate behaves exactly like soft", () => {
  const dir = project({ "docs/plans/p.md": PLAN });
  const edit = (p) => decide({ projectDir: dir, filePath: p, mode: "fast" });
  assert.equal(edit("src/api/export.ts").action, "allow"); // inside the open task's file list
  assert.equal(edit("src/other.ts").action, "block"); // outside the plan — scope creep
  assert.equal(edit("docs/specs/x.md").action, "allow"); // docs stay editable

  const bare = project({ ".spec-gate": "fast\n" }); // no open tasks — soft behavior
  assert.equal(decide({ projectDir: bare, filePath: "src/x.ts", mode: "fast" }).action, "allow");
});

test("isAlwaysAllowed: docs and markdown always, code never, .spec-gate is not exempt", () => {
  assert.equal(isAlwaysAllowed("docs/specs/2026-01-01-topic.md"), true);
  assert.equal(isAlwaysAllowed("docs/plans/p.md"), true);
  assert.equal(isAlwaysAllowed("README.md"), true);
  assert.equal(isAlwaysAllowed("src/x.ts"), false);
  assert.equal(isAlwaysAllowed(".spec-gate"), false);
});

test("activePlanInfo: open tasks, globs, ./ stripping", () => {
  const info = activePlanInfo(project({ "docs/plans/p.md": PLAN }));
  assert.equal(info.hasOpenTasks, true);
  assert.deepEqual(
    [...info.openFiles].sort(),
    ["src/**/*.css", "src/api/export.test.ts", "src/api/export.ts", "src/routes.ts"].sort(),
  );
});

test("closure: only explicit Done-markers close a task", () => {
  const open = (marker) =>
    activePlanInfo(
      project({ "docs/plans/p.md": APP + `### Task 1: X\n- Files: \`src/a.ts\`\n${marker}\n` }),
    ).hasOpenTasks;
  assert.equal(open("- Done: abc123"), false);
  assert.equal(open("- done — verified"), false);
  assert.equal(open("- [x] Done: abc"), false);
  assert.equal(open("- [x] write tests"), true); // checkbox without a Done marker
  assert.equal(open("- [x] done with step 3"), true); // "done" without ":" is prose
  assert.equal(open("- Done implementation work"), true); // no separator after the word
});

test("regression: a stray progress checkbox keeps the gate active (was: silent fail-open)", () => {
  const dir = project({
    "docs/plans/p.md": APP + "### Task 1: X\n- Files: `src/a.ts`\n- Do:\n  1. step\n- [x] step done\n",
  });
  assert.equal(activePlanInfo(dir).hasOpenTasks, true);
  assert.equal(decide({ projectDir: dir, filePath: "src/other.ts", mode: "soft" }).action, "block");
});

test("regression: mid-task checkbox does not block the task's own files (was: false block)", () => {
  const dir = project({
    "docs/plans/p.md":
      APP + "### Task 1: X\n- Files: `src/a.ts`\n- [x] step\n\n### Task 2: Y\n- Files: `src/b.ts`\n",
  });
  assert.equal(decide({ projectDir: dir, filePath: "src/a.ts", mode: "soft" }).action, "allow");
});

test("decide (soft, open plan): scope enforcement, globs, gated mode file", () => {
  const dir = project({ "docs/plans/p.md": PLAN });
  const edit = (p) => decide({ projectDir: dir, filePath: p, mode: "soft" });
  assert.equal(edit("src/api/export.ts").action, "allow");
  assert.equal(edit("src/other.ts").action, "block");
  assert.equal(edit("docs/specs/x.md").action, "allow");
  assert.equal(edit("docs/plans/p.md").action, "allow");
  assert.equal(edit(".spec-gate").action, "block"); // the agent cannot weaken the gate mid-plan
  assert.equal(edit("src/theme.css").action, "allow"); // glob match
  assert.equal(edit("src/deep/theme.css").action, "allow"); // ** crosses directories
  assert.equal(edit("src/theme.ts").action, "block"); // wrong extension for the glob
});

test("decide: soft without a plan allows, off allows, hard blocks and defers to the user", () => {
  const bare = project({});
  assert.equal(decide({ projectDir: bare, filePath: "src/x.ts", mode: "soft" }).action, "allow");
  assert.equal(decide({ projectDir: bare, filePath: "src/x.ts", mode: "off" }).action, "allow");
  const hard = decide({ projectDir: bare, filePath: "src/x.ts", mode: "hard" });
  assert.equal(hard.action, "block");
  assert.match(hard.reason, /ask the user/);
  assert.equal(decide({ projectDir: bare, filePath: "docs/x.md", mode: "hard" }).action, "allow");
});

test("decide: a closed task's files are blocked while another task is open", () => {
  const dir = project({
    "docs/plans/p.md":
      APP + "### Task 1: A\n- Files: `src/a.ts`\n- Done: abc\n\n### Task 2: B\n- Files: `src/b.ts`\n",
  });
  assert.equal(decide({ projectDir: dir, filePath: "src/a.ts", mode: "soft" }).action, "block");
  assert.equal(decide({ projectDir: dir, filePath: "src/b.ts", mode: "soft" }).action, "allow");
});

test("decide: plan without parsable Files lines is fail-safe (allow)", () => {
  const dir = project({ "docs/plans/p.md": APP + "### Task 1: X\n- Do: something\n" });
  assert.equal(decide({ projectDir: dir, filePath: "src/x.ts", mode: "soft" }).action, "allow");
});

test("regression: a Files line with no backticked paths blocks instead of silently opening the gate", () => {
  // Each of these has a "- Files:" line whose paths never parse — previously the whole
  // gate fell open, so every edit anywhere was allowed without a word.
  // A closed task is out of scope by design — only open tasks can trigger this.
  const cases = [
    APP + "### Task 1: X\n- Files: src/a.ts\n", // no backticks
    APP + "### Task 1: X\n- Files:\n  1. src/a.ts\n", // paths only in a nested list
  ];
  for (const plan of cases) {
    const dir = project({ "docs/plans/p.md": plan });
    const r = decide({ projectDir: dir, filePath: "src/unrelated.ts", mode: "soft" });
    assert.equal(r.action, "block", plan);
    assert.match(r.reason, /backticks/);
  }
});

test("regression: a wrapped Files line keeps its paths in scope (was: false block)", () => {
  const dir = project({
    "docs/plans/p.md": APP + [
      "### Task 1: importer",
      "- Files: `src/import.js`,",
      "  `src/utils/files.js`,",
      "  `src/import.test.js`",
      "- Verify: npm test → exit 0",
      "",
      "### Task 2: styles",
      "- Files:",
      "  `src/theme.css`",
      "",
      "Prose after a blank line mentions `src/not-a-scope.ts` — not a Files continuation.",
    ].join("\n"),
  });
  const info = activePlanInfo(dir);
  assert.equal(info.unparsedFiles, false);
  assert.deepEqual(
    [...info.openFiles].sort(),
    ["src/import.js", "src/import.test.js", "src/theme.css", "src/utils/files.js"].sort(),
  );
  const edit = (p) => decide({ projectDir: dir, filePath: p, mode: "soft" });
  assert.equal(edit("src/import.js").action, "allow"); // was the only one allowed before the fix
  assert.equal(edit("src/utils/files.js").action, "allow"); // was a false "scope creep" block
  assert.equal(edit("src/import.test.js").action, "allow"); // was a false "scope creep" block
  assert.equal(edit("src/theme.css").action, "allow"); // was the unparsed-files hard block
  assert.equal(edit("src/not-a-scope.ts").action, "block"); // prose after a blank line is not scope
});

test("regression: the plan template's Done placeholder closes nothing it should not", () => {
  // The old template shipped the literal line "- Done: <commit hash> (added by the executor…)",
  // which the gate reads as a real closure — a plan copied from it was fully closed.
  const dir = project({
    "docs/plans/p.md": APP + "### Task 1: X\n- Files: `src/a.ts`\n",
  });
  assert.equal(activePlanInfo(dir).hasOpenTasks, true);
  assert.equal(decide({ projectDir: dir, filePath: "src/other.ts", mode: "soft" }).action, "block");
});

test("decide: paths outside the project are not our concern", () => {
  // Drive-letter paths are only absolute on Windows; on POSIX the same intent is
  // expressed with a rooted path outside the project.
  const outside =
    process.platform === "win32"
      ? { projectDir: "C:/proj", filePath: "D:/elsewhere/x.ts" }
      : { projectDir: "/proj", filePath: "/elsewhere/x.ts" };
  assert.equal(decide({ ...outside, mode: "hard" }).action, "allow");
});

test("task headings match case-insensitively; paths compare case-insensitively on Windows", () => {
  const dir = project({
    "docs/plans/p.md": APP + "### TASK 1: X\n- Files: `src/api/export.ts`\n",
  });
  const info = activePlanInfo(dir);
  assert.equal(info.hasOpenTasks, true);
  assert.deepEqual(info.openFiles, ["src/api/export.ts"]);
  if (process.platform === "win32") {
    assert.equal(
      decide({ projectDir: dir, filePath: "Src/API/export.ts", mode: "soft" }).action,
      "allow",
    );
  }
});

const PATCH = [
  "*** Begin Patch",
  "*** Update File: src/api/export.ts",
  "@@",
  "-old",
  "+new",
  "*** Add File: ./src/new.ts",
  "+content",
  "*** Delete File: src/old.ts",
  "*** Update File: src/renamed.ts",
  "*** Move to: src/moved.ts",
  "*** End Patch",
].join("\n");

test("applyPatchPaths: Codex apply_patch payload yields deduplicated, normalized targets", () => {
  assert.deepEqual(applyPatchPaths(PATCH), [
    "src/api/export.ts",
    "src/new.ts",
    "src/old.ts",
    "src/renamed.ts",
    "src/moved.ts",
  ]);
});

test("applyPatchPaths: object wrappers, a bare file_path, and unknown shapes", () => {
  // Codex may wrap the patch text in an object field.
  assert.deepEqual(applyPatchPaths({ input: PATCH }), applyPatchPaths(PATCH));
  assert.deepEqual(applyPatchPaths({ patch: PATCH }), applyPatchPaths(PATCH));
  // An explicit file_path wins (Claude Code-style payload reaching the same code path).
  assert.deepEqual(applyPatchPaths({ file_path: "src/a.ts" }), ["src/a.ts"]);
  // A patch without the Begin Patch marker is not a patch; garbage is not a patch.
  assert.equal(applyPatchPaths("no markers here"), null);
  assert.equal(applyPatchPaths({ nothing: true }), null);
  assert.equal(applyPatchPaths(null), null);
});

test("editedFilePaths: explicit file, patch files (capped), unknown shape", () => {
  assert.deepEqual(editedFilePaths({ file_path: "src/a.ts" }), ["src/a.ts"]);
  assert.deepEqual(editedFilePaths({ notebook_path: "n.ipynb" }), ["n.ipynb"]);
  // OpenCode's camelCase field, with the host's leading-@ marker stripped.
  assert.deepEqual(editedFilePaths({ filePath: "@src/a.ts" }), ["src/a.ts"]);
  const many = { input: "*** Begin Patch\n" + Array.from({ length: 25 }, (_, i) => `*** Update File: f${i}.ts`).join("\n") };
  assert.equal(editedFilePaths(many).length, 20); // the default cap bounds absurd payloads
  assert.equal(editedFilePaths(many, 25).length, 25);
  const nine = { input: "*** Begin Patch\n" + Array.from({ length: 9 }, (_, i) => `*** Update File: f${i}.ts`).join("\n") };
  assert.equal(editedFilePaths(nine).length, 9); // realistic patches are never truncated
  assert.deepEqual(editedFilePaths({ nothing: true }), []);
  assert.deepEqual(editedFilePaths(null), []);
});

test("decide: an apply_patch payload is checked file by file — one out-of-scope file blocks", () => {
  const dir = project({
    "docs/plans/p.md": APP + "### Task 1: X\n- Files: `src/a.ts`\n",
  });
  const patch = "*** Begin Patch\n*** Update File: src/a.ts\n*** Add File: src/escape.ts\n*** End Patch";
  assert.equal(decide({ projectDir: dir, filePath: "src/a.ts", mode: "soft" }).action, "allow");
  assert.equal(decide({ projectDir: dir, filePath: "src/escape.ts", mode: "soft" }).action, "block");
  // The adapter path: every target of the patch is decided; docs targets stay allowed.
  const targets = applyPatchPaths(patch) ?? [];
  const verdicts = targets.map((p) => decide({ projectDir: dir, filePath: p, mode: "soft" }).action);
  assert.deepEqual(verdicts, ["allow", "block"]);
});

test("a fenced example inside a plan is prose, never the contract", () => {
  // A plan that shows the closing contract as an example must not have that example
  // read as a real closure (the fence spans the marker).
  const dir = project({
    "docs/plans/p.md": APP + [
      "### Task 1: X",
      "- Files: `src/a.ts`",
      "- Do:",
      "  1. step",
      "",
      "Example of closing (do NOT write it yourself):",
      "```markdown",
      "- Done: abc123",
      "```",
      "",
      "### Task 2: Y",
      "- Files: `src/b.ts`",
    ].join("\n"),
  });
  const info = activePlanInfo(dir);
  assert.equal(info.hasOpenTasks, true);
  assert.equal(info.unbalancedFence, false);
  assert.deepEqual([...info.openFiles].sort(), ["src/a.ts", "src/b.ts"]);
});

test("unbalancedFence: EOF inside a fence flags the plan — the swallowed tail is diagnosable", () => {
  const dir = project({
    "docs/plans/p.md": APP + [
      "### Task 1: X",
      "- Files: `src/a.ts`",
      "",
      "```markdown",
      "an example that never closes",
    ].join("\n"),
  });
  const info = activePlanInfo(dir);
  assert.equal(info.hasOpenTasks, true);
  assert.equal(info.unbalancedFence, true);
  // The gate itself stays fail-open (documented); the flag is for plan-context's warning.
  assert.equal(decide({ projectDir: dir, filePath: "src/other.ts", mode: "soft" }).action, "block");

  const balanced = project({ "docs/plans/p.md": APP + "### Task 1: X\n- Files: `src/a.ts`\n```md\nx\n```\n" });
  assert.equal(activePlanInfo(balanced).unbalancedFence, false);
});

test("path comparison follows the filesystem: case-insensitive on Windows and macOS, sensitive on Linux", () => {
  const dir = project({ "docs/plans/p.md": APP + "### Task 1: X\n- Files: `src/API/export.ts`\n" });
  const verdict = decide({ projectDir: dir, filePath: "src/api/export.ts", mode: "soft" });
  if (process.platform === "win32" || process.platform === "darwin") {
    assert.equal(verdict.action, "allow", "case-insensitive fs: the same file, no false block");
  } else {
    assert.equal(verdict.action, "block", "case-sensitive fs: those are two different files");
  }
});

test("scopeChangeNotes: an edit to a plan's - Files: line, and to an allowlist, is called out", () => {
  // An Edit touching a "- Files:" line of a plan — the shape a quiet scope expansion takes.
  const planNote = scopeChangeNotes({
    file_path: "docs/plans/2026-11-14-topic-repo.md",
    old_string: "- Files: `src/a.ts`",
    new_string: "- Files: `src/a.ts`, `src/b.ts`",
  });
  assert.equal(planNote.length, 1);
  assert.match(planNote[0], /- Files:/);
  assert.match(planNote[0], /scope line of a plan/);

  // A MultiEdit payload reads the delta from its edits array.
  const multi = scopeChangeNotes({
    file_path: "/proj/docs/plans/p.md",
    edits: [{ old_string: "prose", new_string: "more prose" }, { old_string: "- Files:", new_string: "- Files:" }],
  });
  assert.equal(multi.length, 1);

  // An edit of a plan that does not touch a scope line is the normal flow — no note.
  assert.deepEqual(
    scopeChangeNotes({ file_path: "docs/plans/p.md", old_string: "1. step", new_string: "1. step done" }),
    [],
  );
  // A whole-file Write of a plan is how plans are created (the fast lane) — no note.
  assert.deepEqual(scopeChangeNotes({ file_path: "docs/plans/p.md", content: "# plan\n- Files: `src/a.ts`\n" }), []);
  // A note fires once even when the delta touches several plan files (dedup).
  const patch = "*** Begin Patch\n*** Update File: docs/plans/a.md\n*** Update File: docs/plans/b.md\n*** End Patch";
  const dedup = scopeChangeNotes({ input: patch, new_string: "- Files: `src/a.ts`" });
  assert.equal(dedup.length, 1);

  // The allowlists: any touch is a boundary change worth a note.
  const allowlistCases = [
    ["(root)/.secrets-allow", "secrets-guard"],
    ["conf/.vuln-allow", "vuln-guard"],
  ];
  for (const [file, guard] of allowlistCases) {
    const notes = scopeChangeNotes({ file_path: file, new_string: "fixture-key" });
    assert.equal(notes.length, 1, file);
    assert.match(notes[0], new RegExp(guard));
  }

  // Ordinary code edits say nothing.
  assert.deepEqual(scopeChangeNotes({ file_path: "src/a.ts", new_string: "x" }), []);
  assert.deepEqual(scopeChangeNotes(null), []);
});

test("regression: Verify/Revert/Decision-log extras and plan-level sections do not perturb the gate", () => {
  const dir = project({
    "docs/plans/p.md": APP + [
      "### Task 1: X",
      "- Source: [repo spec §2]",
      "- Files: `src/a.ts`",
      "- Risk: touches auth",
      "- Revert: git revert <sha>",
      "- Criteria: AC-1",
      "- Verify: npm test -- a → pass",
      "- Verify (red): npm test -- a → fails before the feature exists",
      "- Commit: feat: a",
      "",
      "### Task 2: Y",
      "- Files: `src/b.ts`",
      "- Verify: npm test -- b → pass",
      "",
      "## Decision log",
      "- 2026-11-14: chose approach A — faster",
      "",
      "## Revert",
      "- Task 2: undo · Task 1: undo",
      "- After rollback: npm test → pass",
    ].join("\n"),
  });
  const info = activePlanInfo(dir);
  assert.equal(info.hasOpenTasks, true);
  assert.equal(info.openTaskCount, 2);
  assert.deepEqual([...info.openFiles].sort(), ["src/a.ts", "src/b.ts"]);
  assert.equal(decide({ projectDir: dir, filePath: "src/other.ts", mode: "soft" }).action, "block");
  assert.equal(decide({ projectDir: dir, filePath: "src/a.ts", mode: "soft" }).action, "allow");
});

test("bilingual plan markers: a Russian plan parses — Задача headings, Файлы scope, Сделано/Готово closure", () => {
  // The Russian spellings the repo's plan rules standardize (the 0.37.2 bilingual-marker
  // precedent): the same contract, the team's language.
  const plan = [
    "---",
    "status: approved",
    "---",
    "",
    "# План",
    "",
    "### Задача 1: Экспортный эндпоинт",
    "- Файлы: `src/api/export.ts`",
    "- Сделано: abc1234",
    "",
    "### Задача 2: Маршрут",
    "- Файлы: `src/routes.ts`",
    "- Готово: тесты зелёные",
    "",
    "### Задача 3: Стили",
    "- Файлы: `src/**/*.css`",
  ].join("\n");
  const dir = project({ "docs/plans/p.md": plan });
  const info = activePlanInfo(dir);
  assert.equal(info.hasOpenTasks, true);
  assert.equal(info.openTaskCount, 1, "the Russian Done markers closed tasks 1 and 2");
  assert.deepEqual(info.openTaskTitles, ["Задача 3: Стили"]);
  assert.deepEqual(info.openFiles, ["src/**/*.css"]);
  assert.equal(info.unparsedFiles, false);

  const edit = (p) => decide({ projectDir: dir, filePath: p, mode: "soft" });
  assert.equal(edit("src/theme.css").action, "allow"); // the open task's glob
  assert.equal(edit("src/api/export.ts").action, "block"); // a closed task's file is out
  assert.equal(edit("src/other.ts").action, "block"); // the soft-mode gate sees the open Russian tasks

  // Near-misses stay prose: a Russian "done" word without the separator never closes.
  const open = project({
    "docs/plans/p.md": APP + "### Задача 1: X\n- Файлы: `src/a.ts`\n- Сделали шаг\n",
  });
  assert.equal(activePlanInfo(open).hasOpenTasks, true);
});

test("bilingual plan markers: an edit of a Russian plan's - Файлы: scope line is called out", () => {
  const note = scopeChangeNotes({
    file_path: "docs/plans/p.md",
    old_string: "- Файлы: `src/a.ts`",
    new_string: "- Файлы: `src/a.ts`, `src/b.ts`",
  });
  assert.equal(note.length, 1);
  assert.match(note[0], /scope line of a plan/);
});
test("regression: a decorated - Files: marker is the scope marker (was: the gate fell open)", () => {
  // Markdown emphasis around the marker must not hide it: a decorated "- **Files:**"
  // used to parse as "no Files line at all" — the task looked scope-less, the
  // "unparsed" flag stayed false, and the gate allowed every file in the repository.
  const markers = [
    "- **Files:**",
    "- *Files:*",
    "- __Files:__",
    "- **Файлы:**",
    "- *Файлы:*",
    "- __Файлы:__",
  ];
  for (const marker of markers) {
    const dir = project({ "docs/plans/p.md": [APP, "### Task 1: X", marker + " `src/a.ts`"].join("\n") });
    const info = activePlanInfo(dir);
    assert.equal(info.hasOpenTasks, true, marker);
    assert.deepEqual(info.openFiles, ["src/a.ts"], marker);
    assert.equal(info.unparsedFiles, false, marker);
    assert.equal(decide({ projectDir: dir, filePath: "src/a.ts", mode: "soft" }).action, "allow", marker);
    const outside = decide({ projectDir: dir, filePath: "src/other.ts", mode: "soft" });
    assert.equal(outside.action, "block", marker);
    assert.match(outside.reason, /not in the file list/, marker);
  }
});

test("regression: a decorated - Files: marker with no backticked paths still blocks (was: the gate fell open)", () => {
  // The unparsed branch must survive the decoration fix: a marker the parser sees but
  // cannot read is a malformed plan, not an open gate.
  for (const marker of ["- **Files:**", "- *Файлы:*"]) {
    const dir = project({ "docs/plans/p.md": [APP, "### Task 1: X", marker + " src/a.ts"].join("\n") });
    const r = decide({ projectDir: dir, filePath: "src/unrelated.ts", mode: "soft" });
    assert.equal(r.action, "block", marker);
    assert.match(r.reason, /backticks/, marker);
  }
});

test("regression: a patch context line is not a scope change (was: a false note)", () => {
  // A unified diff context line — the line the patch leaves alone — starts with a
  // space. A patch that merely CONTAINS a "- Files:" line as context changes no
  // scope: the note must stay silent (it used to tell the agent to roll back an
  // edit it never made).
  const context = [
    "*** Begin Patch",
    "*** Update File: docs/plans/p.md",
    "@@",
    " - Files: `src/a.ts`",
    "+a new line",
    "*** End Patch",
  ].join("\n");
  assert.deepEqual(scopeChangeNotes({ input: context }), []);

  // The same line as a changed line — a "+" marker — is a scope change.
  const changed = context.replace(" - Files:", "+- Files:");
  const notes = scopeChangeNotes({ input: changed });
  assert.equal(notes.length, 1);
  assert.match(notes[0], /- Files:/);
});

test("regression: a patch context line is not an approval flip (was: a false note)", () => {
  const context = [
    "*** Begin Patch",
    "*** Update File: docs/plans/p.md",
    "@@",
    " status: approved",
    "+a new line",
    "*** End Patch",
  ].join("\n");
  assert.deepEqual(scopeChangeNotes({ input: context }), []);

  const changed = [
    "*** Begin Patch",
    "*** Update File: docs/plans/p.md",
    "@@",
    "-status: draft",
    "+status: approved",
    "*** End Patch",
  ].join("\n");
  const notes = scopeChangeNotes({ input: changed });
  assert.equal(notes.length, 1);
  assert.match(notes[0], /approval status/);
});

test("regression: a relative path that walks out of the project is not our concern (was: a false block)", () => {
  // The two spellings of one file must agree: "src/../../outside.ts" resolves to the
  // same file as the absolute path — outside the project, where the gate has nothing
  // to say (it used to read as an internal path and block as scope creep).
  const dir = project({ "docs/plans/p.md": [APP, "### Task 1: X", "- Files: `src/a.ts`"].join("\n") });
  assert.equal(decide({ projectDir: dir, filePath: "src/../../outside.ts", mode: "soft" }).action, "allow");
  assert.equal(decide({ projectDir: dir, filePath: join(dir, "..", "outside.ts"), mode: "soft" }).action, "allow");
});

test("a BOM or blank lines before the frontmatter fence do not un-approve a plan", () => {
  for (const prefix of ["\uFEFF", "\n\n", "\uFEFF\n"]) {
    const dir = project({ "docs/plans/p.md": prefix + APP + "### Task 1: X\n- Files: `src/a.ts`\n" });
    assert.equal(
      decide({ projectDir: dir, filePath: "src/a.ts", mode: "soft" }).action,
      "allow",
      JSON.stringify(prefix),
    );
  }
  // the status still decides
  const draft = project({ "docs/plans/p.md": "\uFEFF---\nstatus: draft\n---\n### Task 1: X\n- Files: `src/a.ts`\n" });
  assert.equal(decide({ projectDir: draft, filePath: "src/a.ts", mode: "soft" }).action, "block");
});

test("only a ### Task / ### Задача heading opens a task — ## and #### are sections", () => {
  const dir = project({
    "docs/plans/p.md": APP + [
      "## Task 1: X",
      "- Files: `src/a.ts`",
      "",
      "#### Task 2: Y",
      "- Files: `src/b.ts`",
      "",
      "### Task 3: Z",
      "- Files: `src/c.ts`",
    ].join("\n"),
  });
  const info = activePlanInfo(dir);
  assert.equal(info.openTaskCount, 1);
  assert.deepEqual(info.openFiles, ["src/c.ts"]);
  assert.equal(decide({ projectDir: dir, filePath: "src/a.ts", mode: "soft" }).action, "block");
  assert.equal(decide({ projectDir: dir, filePath: "src/c.ts", mode: "soft" }).action, "allow");
});

test("any other heading ends a task (fail-closed): a ##### subsection does not widen its scope", () => {
  const dir = project({
    "docs/plans/p.md": APP + [
      "### Task 1: X",
      "- Files: `src/a.ts`",
      "",
      "##### Detail",
      "- Files: `src/secret.ts`",
    ].join("\n"),
  });
  const info = activePlanInfo(dir);
  assert.equal(info.openTaskCount, 1);
  assert.deepEqual(info.openFiles, ["src/a.ts"]);
  assert.equal(decide({ projectDir: dir, filePath: "src/secret.ts", mode: "soft" }).action, "block");
});

test("a plan path may be a suffix of the edit path, never the other way round", () => {
  const dir = project({ "docs/plans/p.md": APP + "### Task 1: X\n- Files: `src/auth/login.ts`\n" });
  const edit = (p) => decide({ projectDir: dir, filePath: p, mode: "soft" }).action;
  assert.equal(edit("src/auth/login.ts"), "allow");
  assert.equal(edit("packages/app/src/auth/login.ts"), "allow"); // a monorepo sub-directory spelling
  assert.equal(edit("login.ts"), "block"); // a shorter, unrelated root file
  assert.equal(edit("other/login.ts"), "block");
});

test("docs/** follows the filesystem's case rule", () => {
  const caseInsensitive = process.platform === "win32" || process.platform === "darwin";
  assert.equal(isAlwaysAllowed("docs/notes.txt"), true);
  assert.equal(isAlwaysAllowed("Docs/notes.txt"), caseInsensitive);
  assert.equal(isAlwaysAllowed("src/Docs.ts"), false);
});

test("chain layout: a plan in docs/chains/<slug>/plans/ opens the same gate as docs/plans/", () => {
  const REL = "docs/chains/2026-12-14-checkout/plans/api.md";
  const dir = project({
    [REL]: APP + "### Task 1: X\n- Files: `src/a.ts`\n",
  });
  const info = activePlanInfo(dir);
  assert.equal(info.hasOpenTasks, true);
  assert.deepEqual(info.openPlans, [REL]);
  assert.deepEqual(info.openFiles, ["src/a.ts"]);
  assert.equal(decide({ projectDir: dir, filePath: "src/a.ts", mode: "soft" }).action, "allow");
  assert.equal(decide({ projectDir: dir, filePath: "src/b.ts", mode: "soft" }).action, "block");

  // The scope-line edit note covers the chain plan too.
  const notes = scopeChangeNotes({
    file_path: REL,
    old_string: "- Files: `src/a.ts`",
    new_string: "- Files: `src/a.ts`, `src/b.ts`",
  });
  assert.equal(notes.length, 1);
  assert.match(notes[0], /scope line of a plan/);
});

test("chain layout: a draft plan in a chain blocks code edits as unapproved", () => {
  const REL = "docs/chains/2026-12-14-checkout/plans/api.md";
  const dir = project({ [REL]: "---\nstatus: draft\n---\n### Task 1: X\n- Files: `src/a.ts`\n" });
  const info = activePlanInfo(dir);
  assert.equal(info.hasOpenTasks, false);
  assert.deepEqual(info.unapprovedPlans, [REL]);
  assert.equal(decide({ projectDir: dir, filePath: "src/a.ts", mode: "soft" }).action, "block");
});

test("both layouts are read together: a legacy plan and a chain plan share the open scope", () => {
  const dir = project({
    "docs/plans/2026-01-01-legacy-api.md": APP + "### Task 1: legacy\n- Files: `src/legacy.ts`\n",
    "docs/chains/2026-12-14-checkout/plans/api.md": APP + "### Task 1: chain\n- Files: `src/chain.ts`\n",
  });
  const info = activePlanInfo(dir);
  assert.equal(info.openTaskCount, 2);
  assert.deepEqual(info.openPlans.sort(), [
    "docs/chains/2026-12-14-checkout/plans/api.md",
    "docs/plans/2026-01-01-legacy-api.md",
  ]);
  assert.equal(decide({ projectDir: dir, filePath: "src/chain.ts", mode: "soft" }).action, "allow");
  assert.equal(decide({ projectDir: dir, filePath: "src/legacy.ts", mode: "soft" }).action, "allow");
  assert.equal(decide({ projectDir: dir, filePath: "src/other.ts", mode: "soft" }).action, "block");
});
