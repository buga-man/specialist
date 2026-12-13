---
id: 2026-12-13-kb-base-branch-scope
children: []
status: approved
last-updated: 2026-12-13
---

# kb-index: the gates enforce on base branches, a branch reads its delta (0.64.0)

- Date: 2026-12-13
- Status: implemented — released as 0.64.0
- Source: the user request of 2026-12-13 («Подготовь план реализации своих идей») after the assessment of the same day. **No separate spec** — the design decisions are recorded here as D1–D8; the plan is the design record.
- Repository: specialist (single repository; the pack ships to five hosts, all changes land here)
- Branch: `feat/kb-base-branch-scope` — created from `main` before Task 1; one branch for the whole plan.
- Execution: one task = one commit, in order. Task 6 carries two commits (sources first, then the `compliance --fix` output) because the WIP guard refuses `--fix` over a dirty `skills/` tree [scripts/compliance.mjs].
- Ambiguity: on an ambiguity this plan does not cover — halt and ask. Silence is not an option.
- Blast-radius class: small (one repo, local interfaces, additive contracts) — no arch-review pass; the invariants below are owned by the tasks named next to them.

> **For agentic workers:** implement task-by-task. Every task is TDD: the failing test first, then the minimal code, then the green run, then the commit. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** on a branch that is not a base branch the kb-index Stop gate and the git-watch index signal stay silent; the agent learns that the index lags from a stamp on every `search` and from a new `kb.mjs delta` command that lists exactly the documents the index does not describe. On base branches — and in every project that does not configure `baseBranches` — everything behaves as today, byte for byte.

**Architecture:** one divergence probe in the skill (`kb-staleness.mjs`) serves every consumer — the Stop gates, git-watch, `status`, `delta` and the search stamp — so the comparison exists once. A `baseBranches` list in `.kbindex.json` plus a `gateScope` verdict decides whether the hooks enforce. No second index, no reads of git objects, no language model anywhere.

**Tech stack:** Node (zero dependencies, `spawnSync` for git), `node --test`.

## Global constraints

- The pack carries **zero runtime dependencies** (package.json has no `dependencies`).
- `kb-core.mjs` stays pure; IO lives in `kb-fs.mjs` and the new `kb-staleness.mjs`.
- **Layering:** hooks import from `skills/kb-index/scripts/lib/`, never the reverse. A skill CLI must not import `hooks/lib/*`.
- **Fail-safe everywhere:** no git, a detached HEAD, a broken config, any internal error → today's behavior (enforce) or silence — never a new block, never a crash.
- `baseBranches` defaults to `[]`, and an empty list means **today's behavior**. Every existing test stays green except where a task names the edit.
- `INDEX_SHAPE_VERSION` does not move; `index.json` and `sections.json` keep their shape; `search --json` gains one **additive** field.
- CLI output goes through `out()` / `note()` (Buffer UTF-8), never `console.log`.
- Skill budgets: `skills/kb-index/SKILL.md` ≤ 220 lines / 13 KB (today 169 lines / 8403 bytes); `skills/bootstrap/SKILL.md` (107 lines / 6213 bytes).
- Test chain `npm test` = `scripts/test.mjs` + `check-extensions` + `skill-size` + `compliance` — green at every task tip. Single-file runs use `node --test <file>`; a name filter is `--test-name-pattern <re>` (`node --test -k` does not exist on Node 26).
- Documents are English. The `roles/` trees are derived from `skills/` — they follow in Task 6, not per edit.
- `.spec-gate`: these edits touch files outside any open plan's `- Files:` list; if the repository's gate is in a blocking mode, run this plan with it soft/off (the 2026-12-11 feature recorded the same decision).
- **`docs/*-design.md` is a `digestRequired` namespace in this repository** — editing `docs/kb-index-design.md` makes its digest stale; Task 6 owns the refresh.

## Measured facts (2026-12-13, this repository, 447 records / 450 files on disk)

| Probe | Cost |
|---|---|
| stat pass over all 447 records (mtime + size) | 6 ms |
| suspects after a checkout (needing read + sha1) | 233 of 447 |
| listing the corpus (`git ls-files` spawn + `existsSync`) | 68 ms |
| `indexStaleness` average in the current dirty state | 75 ms |
| `git rev-parse --abbrev-ref HEAD` | 23 ms |
| `kb.mjs search` end to end | 267 ms |
| `kb.mjs status` end to end | 184 ms |

Consequences the plan is built on: the rebuild itself is cheap and incremental — the cost of "the index is rebuilt on every change" is the **blocked turn**, not the build. A search stamp that runs the full probe adds roughly 70–150 ms to a 267 ms command. A Stop on a non-base branch drops from listing + stat pass to one `git rev-parse`.

## Decisions

- **D1 — the key is the branch, but only for enforcement, not for the build.** `build` keeps reading the working tree; the gates simply stop demanding it outside the base branches. The alternative (building the index from the git objects of a base branch) loses untracked files, needs `ls-tree`/`cat-file`, and buys nothing the scope does not already give.
- **D2 — silence, not an advisory, at Stop.** On Claude Code an exit-0 Stop hook does not reach the agent, and `additionalContext` exists for PostToolUse/SessionStart, not Stop [docs/hooks.md:9-13]. An advisory at Stop would be invisible. The agent is told at the two points where the message lands: the git-watch signal (a PostToolUse channel on all five hosts) and the search stamp.
- **D3 — fail-safe to enforcement.** No configuration, no git, a detached HEAD (`HEAD`) → enforce. Silence must never be the answer to a question we could not ask.
- **D4 — the digest half follows the same scope.** Silent on a non-base branch, enforced on a base branch, so a drift surfaces at merge; `kb.mjs health` and `kb.mjs digest` keep reporting on demand, unchanged.
- **D5 — `delta` is deterministic and writes nothing.** No language model, no "relevance": the documents that differ from the index, with their live faces. "Only what the task needs" is a filter the agent applies by reading a short list, not a computation the script performs.
- **D6 — the stamp runs the real probe.** A cheaper probe (stat only, or HEAD versus a recorded commit) misses exactly the common case — an uncommitted document — and would print a false "fresh". The measured cost is accepted and recorded above.
- **D7 — one probe, in the skill.** `indexStaleness` moves to `skills/kb-index/scripts/lib/kb-staleness.mjs`; `kb-gate-core.mjs` re-exports it under the old name so no adapter changes its import. `cmdStatus`'s private copy is deleted.
- **D8 — not in this plan:** a second index per branch; asking for branches at runtime (the list is configuration, asked once by bootstrap); the kb-search-adoption work (MCP server, `ask`, step 0, counters) — specified and planned on `feat/kb-search-enhancement`, it stays its own plan.

## File map

| File | Change | Responsibility |
|---|---|---|
| `skills/kb-index/scripts/lib/kb-staleness.mjs` | create | the index-vs-disk divergence, the only copy |
| `skills/kb-index/scripts/lib/kb-staleness.test.mjs` | create | its tests |
| `skills/kb-index/scripts/lib/kb-fs.mjs` | modify | `currentBranch`, `baseBranches` in `readConfig` |
| `skills/kb-index/scripts/kb.mjs` | modify | `status` through the probe, `delta`, the search stamp |
| `hooks/lib/kb-gate-core.mjs` | modify | re-export the probe, `gateScope` |
| `hooks/lib/kb-gate.mjs`, `kb-gate-codex.mjs`, `extensions/kb-gate.ts` | modify | skip the whole verdict outside the base branches |
| `hooks/lib/git-watch-host.mjs` | modify | the index half of the signal only on base branches |
| `skills/kb-index/references/config.md`, `SKILL.md`, `skills/bootstrap/SKILL.md` | modify | the configuration field, the `delta` workflow, the one question |
| `docs/hooks.md`, `docs/skills.md`, `docs/kb-index-design.md`, `CHANGELOG.md` | modify | parity and the record |

---

### Task 1: one divergence probe for every consumer

**Files:**
- Create: `skills/kb-index/scripts/lib/kb-staleness.mjs`, `skills/kb-index/scripts/lib/kb-staleness.test.mjs`
- Modify: `hooks/lib/kb-gate-core.mjs`, `hooks/lib/kb-gate-core.test.mjs`, `skills/kb-index/scripts/kb.mjs`

**Interfaces:**
- Produces: `indexDivergence(projectDir: string, paths?: string[]) → { changed: string[], added: string[], missing: string[] } | null` — `null` when there is no index or it matches the disk. Tasks 2–5 consume it; `hooks/lib/kb-gate-core.mjs` keeps exporting the same function as `indexStaleness`.
- Consumes: `comparableState`, `compareIndex`, `selectPaths` (kb-core.mjs), `computeHash`, `listMarkdownFiles`, `readConfig`, `readDoc`, `readIndex` (kb-fs.mjs) — all existing.

- [x] **Step 1: write the failing test file** `skills/kb-index/scripts/lib/kb-staleness.test.mjs` — the four `indexStaleness` cases moved out of `hooks/lib/kb-gate-core.test.mjs` (`in sync → null; no index → null`, `an edited, an added and a deleted document are named`, `an mtime-only touch re-hashes and stays honest`, `the excluded files never count`), with the import line changed to `import { indexDivergence } from "./kb-staleness.mjs";` and every call renamed `indexDivergence`. Copy the `project()` / `indexTo()` / `requireIn()` helpers and the temp-dir cleanup from `hooks/lib/kb-gate-core.test.mjs` into the new file unchanged (they import `computeHash` and `writeIndex` from `./kb-fs.mjs`).

- [x] **Step 2: run it to see it fail**

  Run: `node --test skills/kb-index/scripts/lib/kb-staleness.test.mjs`
  Expected: FAIL — `Cannot find module './kb-staleness.mjs'`.

- [x] **Step 3: create the module**

```js
/**
 * kb-staleness.mjs — the index-vs-disk divergence, one implementation for every
 * consumer: the Stop gates, git-watch, `kb.mjs status`, `kb.mjs delta` and the
 * search stamp. It lives beside the skill because hooks import from the skill,
 * never the reverse; hooks/lib/kb-gate-core.mjs re-exports it under its old name.
 *
 * Two-stage: a record whose mtime and size still match the file is trusted — only
 * the suspects are re-read and hashed.
 *
 * Fail-safe: a missing or broken index reads as "no verdict" (null).
 */
import { statSync } from "node:fs";
import { join } from "node:path";
import { comparableState, compareIndex, selectPaths } from "./kb-core.mjs";
import { computeHash, listMarkdownFiles, readConfig, readDoc, readIndex } from "./kb-fs.mjs";

/** True when the file on disk still has the mtime and size the index recorded —
 *  then its content hash is trusted from the index without re-reading the file. */
function unchanged(projectDir, path, record) {
  const { bytes, mtime } = record;
  if (!Number.isFinite(bytes) || !Number.isFinite(mtime) || mtime <= 0) return false;
  try {
    const stats = statSync(join(projectDir, ...String(path).split("/")));
    return stats.size === bytes && stats.mtimeMs === mtime;
  } catch {
    return false; // unreadable/missing — treat as changed; compareIndex will sort it out
  }
}

/**
 * The staleness verdict, or null when there is no index or it matches the disk.
 *
 * @param {string} projectDir
 * @param {string[]} [paths] — the corpus paths, when the caller has already listed them.
 * @returns {{ changed: string[], added: string[], missing: string[] } | null}
 */
export function indexDivergence(projectDir, paths) {
  const index = readIndex(projectDir);
  if (!index) return null;
  const config = readConfig(projectDir);
  // Both comparison sides hide the excluded paths (build keeps their stub records,
  // a caller's ready list keeps the excluded files) — an excluded edit never counts,
  // a stub never reads as missing.
  const { index: compared, corpus } = comparableState(
    index,
    paths || selectPaths(listMarkdownFiles(projectDir), config),
    config,
  );

  const byPath = new Map(compared.map((record) => [record.path, record]));
  const disk = corpus.map((path) => {
    const record = byPath.get(path);
    if (record && !unchanged(projectDir, path, record)) {
      // mtime+size drifted (or the record predates them) — re-hash to be sure.
      return { path, hash: computeHash(readDoc(projectDir, path)) };
    }
    return { path, hash: record ? record.hash : computeHash(readDoc(projectDir, path)) };
  });

  const { changed, added, missing } = compareIndex(compared, disk);
  if (!changed.length && !added.length && !missing.length) return null;
  return { changed, added, missing };
}
```

- [x] **Step 4: run the new test file**

  Run: `node --test skills/kb-index/scripts/lib/kb-staleness.test.mjs`
  Expected: PASS (4 tests).

- [x] **Step 5: rewire `hooks/lib/kb-gate-core.mjs`** — delete the `indexStaleness` function and the private `unchanged` helper, delete the imports only they used (`statSync`, `join`, `comparableState`, `compareIndex`, `computeHash`, `readDoc`), and add next to the other exports:

```js
// The divergence probe lives with the skill (hooks import from skills, never the
// reverse); it keeps its old name here so no adapter changes its import.
export { indexDivergence as indexStaleness } from "../../skills/kb-index/scripts/lib/kb-staleness.mjs";
```

  `digestStaleness` keeps its own imports (`isExcluded`, `matchesPattern`, `selectPaths`, `digestVerdict`, `listMarkdownFiles`, `readConfig`, `readIndex`). In `hooks/lib/kb-gate-core.test.mjs`, replace the four moved tests with one:

```js
test("kb-gate-core re-exports the skill's divergence probe under its old name", async () => {
  const { indexDivergence } = await import("../../skills/kb-index/scripts/lib/kb-staleness.mjs");
  assert.equal(indexStaleness, indexDivergence);
});
```

  and drop the imports that test file no longer uses (`utimesSync`, `unlinkSync`, `statSync`, `computeHash`, `writeIndex`) if no remaining test needs them — check each before deleting.

- [x] **Step 6: rewire `cmdStatus` in `skills/kb-index/scripts/kb.mjs`** — add `import { indexDivergence } from "./lib/kb-staleness.mjs";` next to the other `./lib/` imports and replace the body of `cmdStatus` with:

```js
function cmdStatus(projectDir) {
  const index = readIndex(projectDir);
  if (!index) {
    out("kb-index: no index — run build\n");
    return;
  }
  const files = selectPaths(listMarkdownFiles(projectDir), readConfig(projectDir));
  // One listing, one probe: the same two-stage comparison the gates run.
  const divergence = indexDivergence(projectDir, files) || { changed: [], added: [], missing: [] };

  const lines = [`kb-index: ${index.length} documents indexed, ${files.length} on disk`];
  const section = (name, list) => {
    lines.push(`${name}: ${list.length}`);
    for (const path of list.slice(0, 20)) lines.push(`  ${path}`);
  };
  section("changed", divergence.changed);
  section("added", divergence.added);
  section("missing", divergence.missing);
  const total = divergence.changed.length + divergence.added.length + divergence.missing.length;
  lines.push(total === 0 ? "index is fresh" : "index is stale — run build");
  out(`${lines.join("\n")}\n`);
}
```

  The output is byte-identical to today's; `mtimeOf` and `sizeOf` stay (build uses them).

- [x] **Step 7: run the affected tests, then the chain**

  Run: `node --test skills/kb-index/scripts/lib/kb-staleness.test.mjs hooks/lib/kb-gate-core.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs`
  Expected: all pass, including the existing `status` tests.
  Run: `npm test`
  Expected: exit 0.

- [x] **Step 8: commit**

```bash
git add skills/kb-index/scripts/lib/kb-staleness.mjs skills/kb-index/scripts/lib/kb-staleness.test.mjs hooks/lib/kb-gate-core.mjs hooks/lib/kb-gate-core.test.mjs skills/kb-index/scripts/kb.mjs
git commit -m "refactor(kb): one divergence probe — the gates, status, delta and the stamp share it"
```

**Risk:** the re-export must not change what adapters import — the identity test is the guard.
**Revert:** `git revert` the commit; no stored data changes.

---

### Task 2: `baseBranches` — the Stop gates enforce only there

**Files:**
- Modify: `skills/kb-index/scripts/lib/kb-fs.mjs`, `skills/kb-index/scripts/lib/kb-fs.test.mjs`, `hooks/lib/kb-gate-core.mjs`, `hooks/lib/kb-gate-core.test.mjs`, `hooks/lib/kb-gate.mjs`, `hooks/lib/kb-gate.test.mjs`, `hooks/lib/kb-gate-codex.mjs`, `hooks/lib/kb-gate-codex.test.mjs`, `extensions/kb-gate.ts`
- Blocked by: Task 1 (the adapters keep importing from kb-gate-core).

**Interfaces:**
- Produces: `currentBranch(projectDir: string) → string | null` (kb-fs.mjs; `"HEAD"` when detached); `readConfig(...).baseBranches: string[]` (default `[]`); `gateScope(projectDir: string) → { enforce: boolean, branch: string | null, baseBranches: string[] }` (kb-gate-core.mjs). Task 3 consumes `gateScope`.
- Consumes: `indexStaleness`, `digestStaleness`, `gateMessage` (unchanged signatures).

- [x] **Step 1: write the failing tests.** In `skills/kb-index/scripts/lib/kb-fs.test.mjs` (helpers `project()`, `gitProject()`, `execFileSync` already exist there; add `currentBranch` to the kb-fs import):

```js
test("currentBranch: the branch, HEAD when detached, null without git", () => {
  const dir = gitProject({ "docs/a.md": "# A\n" });
  const branch = currentBranch(dir);
  assert.ok(branch && branch !== "HEAD", `a branch name, got ${branch}`);
  execFileSync("git", ["checkout", "-q", "-b", "feat/x"], { cwd: dir });
  assert.equal(currentBranch(dir), "feat/x");
  execFileSync("git", ["checkout", "-q", "--detach"], { cwd: dir });
  assert.equal(currentBranch(dir), "HEAD");
  assert.equal(currentBranch(project({ "docs/a.md": "# A\n" })), null);
});
```

  In the existing `"config: .kbindex.json is read, without it — the defaults"` test add `baseBranches: [],` to the `deepEqual` object and, after the existing `config` assertions:

```js
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main", 5] }));
  assert.deepEqual(readConfig(dir).baseBranches, ["main", "5"]);
```

  In `hooks/lib/kb-gate-core.test.mjs` add `execFileSync` to the `node:child_process` import, `gateScope` to the kb-gate-core import, a helper and three tests:

```js
/** A temp project that is a git repository with the given branch checked out. */
function gitProject(files = {}, branch = "main") {
  const p = project(files);
  execFileSync("git", ["init", "-q"], { cwd: p.dir });
  execFileSync("git", ["checkout", "-q", "-b", branch], { cwd: p.dir });
  return p;
}

test("gateScope: no baseBranches — enforce, whatever the branch", () => {
  const p = gitProject({ "docs/a.md": "# A\n" }, "feat/x");
  assert.equal(gateScope(p.dir).enforce, true);
});

test("gateScope: a named base branch enforces, another branch does not", () => {
  const p = gitProject({ "docs/a.md": "# A\n" }, "feat/x");
  writeFileSync(join(p.dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main", "dev"] }));
  assert.deepEqual(gateScope(p.dir), { enforce: false, branch: "feat/x", baseBranches: ["main", "dev"] });
  execFileSync("git", ["checkout", "-q", "-b", "main"], { cwd: p.dir });
  assert.equal(gateScope(p.dir).enforce, true);
});

test("gateScope: no git and a detached HEAD enforce (fail-safe)", () => {
  const plain = project({ "docs/a.md": "# A\n" });
  writeFileSync(join(plain.dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main"] }));
  assert.equal(gateScope(plain.dir).enforce, true); // git cannot answer
  const p = gitProject({ "docs/a.md": "# A\n" }, "feat/x");
  writeFileSync(join(p.dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main"] }));
  execFileSync("git", ["add", "-A"], { cwd: p.dir });
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "init"], { cwd: p.dir });
  execFileSync("git", ["checkout", "-q", "--detach"], { cwd: p.dir });
  assert.equal(gateScope(p.dir).enforce, true);
});
```

  In `hooks/lib/kb-gate.test.mjs` (runner `runHook(payload, cwd)` → `{ status, stdout, stderr }`; add `execFileSync` to its imports):

```js
test("hook: a non-base branch — a stale index does not block, and nothing is said", () => {
  const dir = project({ "a.md": "# a", ".kbindex/index.json": indexFile([{ path: "a.md", hash: "stale" }]) });
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["checkout", "-q", "-b", "feat/x"], { cwd: dir });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main"] }));
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0);
  assert.equal(r.stderr, "");
});

test("hook: a base branch — the same stale index blocks", () => {
  const dir = project({ "a.md": "# a", ".kbindex/index.json": indexFile([{ path: "a.md", hash: "stale" }]) });
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["checkout", "-q", "-b", "main"], { cwd: dir });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main"] }));
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /documentation index is stale/);
});
```

  Mirror the same two cases in `hooks/lib/kb-gate-codex.test.mjs` with that file's `runHook` (silence is an empty `stdout`: `assert.equal(r.status, 0); assert.equal(r.stdout, "");`; the block case asserts `r.stdout` matches `/"decision":"block"/`).

- [x] **Step 2: run the tests to see them fail**

  Run: `node --test skills/kb-index/scripts/lib/kb-fs.test.mjs hooks/lib/kb-gate-core.test.mjs hooks/lib/kb-gate.test.mjs hooks/lib/kb-gate-codex.test.mjs`
  Expected: FAIL — `currentBranch` / `gateScope` are not exported; the hook tests block on `feat/x`.

- [x] **Step 3: implement `currentBranch` and the config field in `kb-fs.mjs`** — next to `gitRoot`:

```js
/** The checked-out branch's short name, "HEAD" when detached, or null when git
 *  cannot answer (no repository, a failed spawn). Never throws. */
export function currentBranch(projectDir) {
  const result = spawnSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
    cwd: projectDir,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.error || result.status !== 0) return null;
  return result.stdout.trim() || null;
}
```

  and in `readConfig`: add `baseBranches: []` to the defaults object and `"baseBranches"` to the array-field list `["roots", "include", "exclude", "digestRequired", "conventions"]`.

- [x] **Step 4: implement `gateScope` in `hooks/lib/kb-gate-core.mjs`** — import `currentBranch` from kb-fs and add:

```js
/**
 * Whether the Stop gate enforces its verdict in this project right now.
 *
 * Enforce unless the project names its base branches and the checked-out branch
 * is not one of them. No configuration, no git, a detached HEAD: enforce — the
 * gate's standing fail-safe is that silence must never be the answer to a
 * question we could not ask.
 *
 * @param {string} projectDir
 * @returns {{ enforce: boolean, branch: string | null, baseBranches: string[] }}
 */
export function gateScope(projectDir) {
  const baseBranches = readConfig(projectDir).baseBranches || [];
  const branch = currentBranch(projectDir);
  const enforce =
    !baseBranches.length || branch === null || branch === "HEAD" || baseBranches.includes(branch);
  return { enforce, branch, baseBranches };
}
```

- [x] **Step 5: skip the verdict in the three adapters.**
  `hooks/lib/kb-gate.mjs` — add `gateScope` to the kb-gate-core import and, right after `const projectDir = resolveProjectDir(payload);` (before `readIndex`):

```js
  if (!gateScope(projectDir).enforce) process.exit(0); // not a base branch — the index is the base's map
```

  `hooks/lib/kb-gate-codex.mjs` — the same line (silence is an empty stdout, so `process.exit(0)` with nothing printed).
  `extensions/kb-gate.ts` — add `gateScope` to the kb-gate-core import and make it the first line of `gateBlock`:

```ts
  if (!gateScope(projectDir).enforce) return null; // not a base branch — both wirings stay silent
```

  The scope check runs before listing the corpus: on a non-base branch a Stop costs one `git rev-parse`.

- [x] **Step 6: run the tests, then the chain**

  Run: `node --test skills/kb-index/scripts/lib/kb-fs.test.mjs hooks/lib/kb-gate-core.test.mjs hooks/lib/kb-gate.test.mjs hooks/lib/kb-gate-codex.test.mjs`
  Expected: all pass.
  Run: `npm test`
  Expected: exit 0 (`check-extensions` covers `extensions/kb-gate.ts`).

- [x] **Step 7: commit**

```bash
git add skills/kb-index/scripts/lib/kb-fs.mjs skills/kb-index/scripts/lib/kb-fs.test.mjs hooks/lib/kb-gate-core.mjs hooks/lib/kb-gate-core.test.mjs hooks/lib/kb-gate.mjs hooks/lib/kb-gate.test.mjs hooks/lib/kb-gate-codex.mjs hooks/lib/kb-gate-codex.test.mjs extensions/kb-gate.ts
git commit -m "feat(kb-gate): baseBranches — the Stop gate enforces only on the base branches"
```

**Risk:** a project whose main branch is not in its own list silently loses the gate — D3's defaults (empty list = enforce everywhere) keep that from happening by accident.
**Revert:** `git revert`; an empty `baseBranches` restores today's behavior without the revert.

---

### Task 3: git-watch asks for a rebuild only on base branches

**Files:**
- Modify: `hooks/lib/git-watch-host.mjs`
- Create: `hooks/lib/git-watch-host.test.mjs`
- Blocked by: Task 2 (`gateScope`).

**Interfaces:**
- Consumes: `gateScope` (kb-gate-core.mjs), `indexStaleness`, `codestyleState`, `signalMessage` — signatures unchanged.
- Produces: `watchSignal(projectDir)` keeps its signature; its `index` half is `null` outside the base branches.

- [x] **Step 1: write the failing test** `hooks/lib/git-watch-host.test.mjs`:

```js
/**
 * Tests for git-watch-host.mjs — which artifacts the signal speaks about in a
 * real project. Run: node --test hooks/lib/git-watch-host.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { watchSignal } from "./git-watch-host.mjs";

const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

/** A git project on `branch` with one document and a stale index (hash "stale"). */
function project(branch, baseBranches) {
  const dir = mkdtempSync(join(tmpdir(), "git-watch-host-"));
  dirs.push(dir);
  mkdirSync(join(dir, "docs"), { recursive: true });
  writeFileSync(join(dir, "docs", "a.md"), "# A\n");
  mkdirSync(join(dir, ".kbindex"), { recursive: true });
  writeFileSync(join(dir, ".kbindex", "index.json"), JSON.stringify({ schema: 1, records: [{ path: "docs/a.md", hash: "stale" }] }));
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ baseBranches }));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["checkout", "-q", "-b", branch], { cwd: dir });
  return dir;
}

test("watchSignal: a base branch — the stale index is signalled", () => {
  const signal = watchSignal(project("main", ["main"]));
  assert.match(signal, /documentation index is stale/);
});

test("watchSignal: a non-base branch — the index is not mentioned", () => {
  assert.equal(watchSignal(project("feat/x", ["main"])), null); // no CODESTYLE.md, no index signal
});

test("watchSignal: no baseBranches — today's signal", () => {
  assert.match(watchSignal(project("feat/x", [])), /documentation index is stale/);
});
```

- [x] **Step 2: run it to see it fail**

  Run: `node --test hooks/lib/git-watch-host.test.mjs`
  Expected: FAIL — the second test gets a signal mentioning the index.

- [x] **Step 3: implement** — in `hooks/lib/git-watch-host.mjs`, import `gateScope` next to `indexStaleness` and replace `watchSignal`:

```js
/** The one-line git-watch signal for the given project directory, or null. The
 *  index half speaks only where the Stop gate enforces (gateScope): on a feature
 *  branch a stale index is the expected state, and the agent learns about it from
 *  the search stamp and `kb.mjs delta`. The CODESTYLE half is unchanged. */
export function watchSignal(projectDir) {
  const scope = gateScope(projectDir);
  return signalMessage({
    index: scope.enforce ? indexState(projectDir) : null,
    codestyle: codestyleState(projectDir),
    kbCli: KB_CLI,
    projectDir,
  });
}
```

- [x] **Step 4: run the tests, then the chain**

  Run: `node --test hooks/lib/git-watch-host.test.mjs hooks/lib/git-watch-core.test.mjs hooks/lib/git-watch.test.mjs`
  Expected: all pass.
  Run: `npm test`
  Expected: exit 0.

- [x] **Step 5: commit**

```bash
git add hooks/lib/git-watch-host.mjs hooks/lib/git-watch-host.test.mjs
git commit -m "feat(git-watch): the index signal speaks only on the base branches"
```

**Risk:** an agent on a feature branch no longer hears "rebuild" after a `git pull` — the stamp and `delta` (Tasks 4–5) are what replaces it, so Tasks 4 and 5 must land before this reaches a release.
**Revert:** `git revert`.

---

### Task 4: `kb.mjs delta` — what the index does not describe

**Files:**
- Modify: `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Blocked by: Task 1 (`indexDivergence`).

**Interfaces:**
- Consumes: `indexDivergence`, `buildRecord`, `isExcluded`, `selectPaths`, `listMarkdownFiles`, `readConfig`, `readDoc`, `readIndex`, `mtimeOf`.
- Produces: the `delta` command — text and `--json`. Text shape:

```
kb-index: 3 documents differ from the index (1 changed, 1 added, 1 removed)
changed: docs/req/REQ-001.md
  REQ-001  Collection  [draft/br]  §Problem:7
  Complaints from five channels of the store.
added: docs/req/REQ-002.md
  ...
removed: docs/req/REQ-000.md
  REQ-000  Old  [draft]  §Scope:3
  The face the index still holds.
```

  JSON shape: `{ "changed": [face…], "added": [face…], "missing": [face…] }` where a face is `{ path, id, title, status, docType, gist, anchor: { heading, line } | null }`. For `changed` and `added` the face is built live from the file; for `missing` it is the record the index still holds.

- [x] **Step 1: write the failing tests** in `skills/kb-index/scripts/kb.mjs.test.mjs` (helpers `project(files, { git })` and `kb(dir, ...args)` exist):

```js
const DOC2 = [
  "---", "id: REQ-002", "title: Returns", "status: draft", "doc-type: br", "---", "",
  "# REQ-002", "", "## Scope", "Returns within thirty days.", "",
].join("\n");

test("delta: names what changed, appeared and vanished, with the live face", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC, "docs/req/REQ-000.md": DOC });
  kb(dir, "build");
  writeFileSync(join(dir, "docs", "req", "REQ-001.md"), DOC.replace("Complaints from five channels", "Complaints from six channels"));
  writeFileSync(join(dir, "docs", "req", "REQ-002.md"), DOC2);
  rmSync(join(dir, "docs", "req", "REQ-000.md"));
  const out = kb(dir, "delta");
  assert.match(out, /3 documents differ from the index \(1 changed, 1 added, 1 removed\)/);
  assert.match(out, /changed: docs\/req\/REQ-001\.md/);
  assert.match(out, /REQ-001  Collection/);
  assert.match(out, /Complaints from six channels/); // the live gist, not the indexed one
  assert.match(out, /added: docs\/req\/REQ-002\.md/);
  assert.match(out, /removed: docs\/req\/REQ-000\.md/);
});

test("delta: an index in sync says so; no index asks for a build", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  assert.match(kb(dir, "delta"), /index is in sync/);
  const bare = project({ "docs/req/REQ-001.md": DOC });
  assert.match(kb(bare, "delta"), /no index — run build/);
});

test("delta: --json carries the faces and writes nothing", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  writeFileSync(join(dir, "docs", "req", "REQ-002.md"), DOC2);
  const before = readFileSync(join(dir, ".kbindex", "index.json"), "utf8");
  const report = JSON.parse(kb(dir, "delta", "--json"));
  assert.deepEqual(report.added.map((f) => f.path), ["docs/req/REQ-002.md"]);
  assert.equal(report.added[0].id, "REQ-002");
  assert.equal(report.added[0].anchor.heading, "Scope");
  assert.deepEqual(report.changed, []);
  assert.deepEqual(report.missing, []);
  assert.equal(readFileSync(join(dir, ".kbindex", "index.json"), "utf8"), before);
});
```

  `readFileSync` and `rmSync` are already imported in that file.

- [x] **Step 2: run them to see them fail**

  Run: `node --test --test-name-pattern delta skills/kb-index/scripts/kb.mjs.test.mjs`
  Expected: FAIL — `kb-index: unknown command "delta"`.

- [x] **Step 3: implement `cmdDelta`** in `kb.mjs` (next to `cmdStatus`); `buildRecord`, `isExcluded`, `selectPaths`, `readDoc`, `readIndex`, `readConfig`, `listMarkdownFiles` and `cut` are already imported there — add only `indexDivergence`:

```js
/** The documents the index does not describe — the operational layer of a branch:
 *  what changed, appeared or vanished since the last build, each with its live face
 *  (read from the file, never from the index). Deterministic and read-only: it
 *  builds nothing and decides nothing about relevance. */
function cmdDelta(projectDir, options = {}) {
  const index = readIndex(projectDir);
  if (!index) {
    out("kb-index: no index — run build\n");
    return;
  }
  const config = readConfig(projectDir);
  const files = selectPaths(listMarkdownFiles(projectDir), config);
  const divergence = indexDivergence(projectDir, files) || { changed: [], added: [], missing: [] };
  const knownPaths = new Set(files);
  const byPath = new Map(index.map((record) => [record.path, record]));

  const liveFace = (path) => {
    const record = buildRecord({
      path,
      content: readDoc(projectDir, path),
      knownPaths,
      mtime: mtimeOf(projectDir, path),
      excluded: isExcluded(path, config),
    });
    return {
      path,
      id: record.id,
      title: record.title,
      status: record.status,
      docType: record.docType,
      gist: record.gist,
      anchor: record.anchor ? { heading: record.anchor.heading, line: record.anchor.line } : null,
    };
  };
  /** A file that is gone has no live face — the index record is what the agent still sees. */
  const indexedFace = (path) => {
    const record = byPath.get(path) || {};
    return {
      path,
      id: record.id,
      title: record.title,
      status: record.status,
      docType: record.docType,
      gist: record.gist,
      anchor: record.anchor ? { heading: record.anchor.heading, line: record.anchor.line } : null,
    };
  };

  const report = {
    changed: divergence.changed.map(liveFace),
    added: divergence.added.map(liveFace),
    missing: divergence.missing.map(indexedFace),
  };
  if (options.json) {
    out(`${JSON.stringify(report)}\n`);
    return;
  }

  const total = report.changed.length + report.added.length + report.missing.length;
  if (total === 0) {
    out("kb-index: index is in sync\n");
    return;
  }
  const lines = [
    `kb-index: ${total} documents differ from the index (${report.changed.length} changed, ${report.added.length} added, ${report.missing.length} removed)`,
  ];
  const section = (name, faces) => {
    for (const face of faces) {
      lines.push(`${name}: ${face.path}`);
      const tags = [face.status, face.docType].filter(Boolean).join("/");
      const anchor = face.anchor ? `  §${face.anchor.heading}:${face.anchor.line}` : "";
      lines.push(`  ${face.id || ""}  ${face.title || ""}${tags ? `  [${tags}]` : ""}${anchor}`.trimEnd());
      if (face.gist) lines.push(`  ${cut(face.gist, 200)}`);
    }
  };
  section("changed", report.changed);
  section("added", report.added);
  section("removed", report.missing);
  out(`${lines.join("\n")}\n`);
}
```

- [x] **Step 4: wire the command** — in `main()`: the usage line becomes `"usage: kb.mjs build|search|map|digest|health|related|path|status|delta|audit|clean [--project <dir>] [--limit <n>]"`, the `map|digest|health|related|path|audit [--json]` line becomes `map|digest|health|related|path|delta|audit [--json]`, a help entry `"  delta              — the documents the index does not describe: changed, added, removed, with their live faces"` goes after `status`, and the switch gains:

```js
    case "delta":
      cmdDelta(args.project, { json: args.json });
      break;
```

- [x] **Step 5: run the tests, then the chain**

  Run: `node --test skills/kb-index/scripts/kb.mjs.test.mjs`
  Expected: all pass.
  Run: `npm test`
  Expected: exit 0.

- [x] **Step 6: commit**

```bash
git add skills/kb-index/scripts/kb.mjs skills/kb-index/scripts/kb.mjs.test.mjs
git commit -m "feat(kb): delta — the documents the index does not describe, with their live faces"
```

**Risk:** `buildRecord` on a large added file costs one read per diverging document — bounded by the size of the delta, which is the point.
**Revert:** `git revert`.

---

### Task 5: the search stamp — the index never lies by omission

**Files:**
- Modify: `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Blocked by: Task 1 (`indexDivergence`).

**Interfaces:**
- Consumes: `indexDivergence`.
- Produces: text mode — one trailing line, printed in **both** the hits path and the `no matches` path, only when the index lags:

```
index: 1 changed, 1 added, 0 removed since the last build — these hits may lag the files; kb.mjs delta lists them
```

  JSON mode — one additive field `"stale": { "changed": n, "added": n, "missing": n }`, absent when the index is in sync. The kb-search-adoption contract (C1/D6) mirrors the CLI's `--json`; an additive field breaks no consumer.

- [x] **Step 1: write the failing tests**:

```js
test("search: a lagging index stamps the output; a fresh one does not", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  assert.doesNotMatch(kb(dir, "search", "complaints"), /^index:/m);
  writeFileSync(join(dir, "docs", "req", "REQ-002.md"), DOC2);
  assert.match(kb(dir, "search", "complaints"), /^index: 0 changed, 1 added, 0 removed since the last build/m);
});

test("search: no matches still carries the stamp", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  writeFileSync(join(dir, "docs", "req", "REQ-002.md"), DOC2);
  const out = kb(dir, "search", "nothingmatchesthis");
  assert.match(out, /no matches/);
  assert.match(out, /^index: 0 changed, 1 added, 0 removed/m);
});

test("search --json: stale carries the counts, absent when in sync", () => {
  const dir = project({ "docs/req/REQ-001.md": DOC });
  kb(dir, "build");
  assert.equal(JSON.parse(kb(dir, "search", "complaints", "--json")).stale, undefined);
  writeFileSync(join(dir, "docs", "req", "REQ-002.md"), DOC2);
  assert.deepEqual(JSON.parse(kb(dir, "search", "complaints", "--json")).stale, { changed: 0, added: 1, missing: 0 });
});
```

  (`DOC2` is the constant Task 4 Step 1 added to this same file — one definition, do not redeclare it.)

- [x] **Step 2: run them to see them fail**

  Run: `node --test --test-name-pattern "search: " skills/kb-index/scripts/kb.mjs.test.mjs`
  Expected: FAIL — no `index:` line, no `stale` field.

- [x] **Step 3: implement.** In `cmdSearch`, after `recordsOf(projectDir)` has run (a search that built a missing index itself is in sync by construction):

```js
  // The index is a snapshot; on a branch where no gate enforces it, this line is
  // the only place the agent learns that the hits may lag the files.
  const divergence = indexDivergence(
    projectDir,
    selectPaths(listMarkdownFiles(projectDir), readConfig(projectDir)),
  );
  const stamp = divergence
    ? `index: ${divergence.changed.length} changed, ${divergence.added.length} added, ${divergence.missing.length} removed since the last build — these hits may lag the files; kb.mjs delta lists them`
    : null;
```

  In the JSON branch add to the printed object `...(divergence ? { stale: { changed: divergence.changed.length, added: divergence.added.length, missing: divergence.missing.length } } : {})`. In the text `no matches` branch push `stamp` into `lines` when it is not null. In the hits branch, after the `… and N more` line, `if (stamp) lines.push(stamp);`.

- [x] **Step 4: run the tests, then the chain**

  Run: `node --test skills/kb-index/scripts/kb.mjs.test.mjs`
  Expected: all pass.
  Run: `npm test`
  Expected: exit 0.

- [x] **Step 5: measure and record** — run `node skills/kb-index/scripts/kb.mjs search "kb-index" --project .` three times on this repository and write the median wall time into the Task 6 CHANGELOG entry as the cost of the stamp (the plan's baseline: 267 ms without it).

- [x] **Step 6: commit**

```bash
git add skills/kb-index/scripts/kb.mjs skills/kb-index/scripts/kb.mjs.test.mjs
git commit -m "feat(kb): every search stamps how far the index lags the files"
```

**Risk:** +70–150 ms per search on a 450-document corpus (measured probes above). If a user reports it as slow, the cheap fix is a `--no-stamp` flag — deliberately not in v1 (YAGNI; the stamp is the contract that replaces the gate).
**Revert:** `git revert`.

---

### Task 6: the record — docs, the bootstrap question, mirrors, release

**Files:**
- Modify: `skills/kb-index/references/config.md`, `skills/kb-index/SKILL.md`, `skills/bootstrap/SKILL.md`, `docs/hooks.md`, `docs/skills.md`, `docs/kb-index-design.md`, `.kbindex.json`, `CHANGELOG.md`, `package.json` (through `scripts/version.mjs`)
- Derived (second commit): `docs/skill-index.md`, `roles/`
- Blocked by: Tasks 1–5.

**Interfaces:** consumes nothing new; produces the documented contract.

- [x] **Step 1: `references/config.md`** — add the field to the example and the list:

```json
  "baseBranches": ["main", "dev", "stage"],
```

```markdown
- `baseBranches` — the branches on which the Stop gate and the git-watch index
  signal enforce a fresh index. Empty (the default) means every branch. On any
  other branch the gates stay silent: the index describes the base corpus,
  `kb.mjs delta` shows what the branch changed, and every `search` prints a
  stamp when the index lags the files. No git, a detached HEAD or a broken
  config → enforcement (fail-safe).
```

- [x] **Step 2: `skills/kb-index/SKILL.md`** — add a section after "After editing a document" (keep the file ≤ 220 lines; today 169):

```markdown
## When the branch is not a base branch

A project may name its base branches (`baseBranches` in `.kbindex.json`). On any
other branch the Stop gate and git-watch stay silent — the index is the base
corpus's map, and rebuilding it after every edit of a branch that may never land
is noise. Two things replace the gate:

- every `search` prints `index: N changed, M added, K removed …` when the index
  lags the files — read it before trusting the hits;
- `kb.mjs delta` lists exactly those documents with their live faces. It is the
  task's working set: what your branch changed, nothing else.

On a base branch (or without `baseBranches`) the gates behave as always: rebuild
after an edit.
```

- [x] **Step 3: `skills/bootstrap/SKILL.md`** — in the survey list add "current branch" is already reported; in the gap-list table add one row:

```markdown
| `.kbindex.json` `baseBranches` | ask once which branches must keep a fresh index (`main`/`dev`/`stage`…); an empty list keeps the gate on every branch — the default |
```

  and in step 3, after the kb-index command line: "When the user names base branches, write them into `.kbindex.json` next to any other field (never overwrite an existing file — show the diff first)."

- [x] **Step 4: `docs/hooks.md`** — in `## kb-gate` add after "**What does not block:**":

```markdown
**Branch scope.** When `.kbindex.json` names `baseBranches`, the whole verdict —
index and digests — is enforced only on those branches; on any other branch the
hook exits before listing the corpus (one `git rev-parse`). No configuration, no
git or a detached HEAD keeps the enforcement. The agent learns about a lagging
index from the `search` stamp and `kb.mjs delta` instead.
```

  and in `## git-watch` replace the first bullet with:

```markdown
- **the kb-index index diverged from disk** → signal: rebuild it now — it is a pure
  derivative of the data, no permission needed (the Stop gate will not release the turn
  with a stale index anyway); outside the configured `baseBranches` this half stays
  silent, like the gate;
```

- [x] **Step 5: `docs/skills.md`** — in the `## kb-index` section, append to the **Health** bullet: "`kb.mjs delta` — the documents the index does not describe (changed, added, removed) with their live faces, read-only" and to the **Config** bullet: "`baseBranches` — the branches on which the gates enforce a fresh index (empty = every branch)".

- [x] **Step 6: `docs/kb-index-design.md`** — append to §8 a paragraph with the branch scope (D1–D4) and the measured numbers, and add an `Evolution 2026-12-13 (0.64.0)` entry to §16 naming Tasks 1–5. **Then refresh its digest** — this file is inside `digestRequired`:

```bash
node skills/kb-index/scripts/kb.mjs digest docs/kb-index-design.md
```

  Update the `digest` facts in its frontmatter so they cover the new §8 paragraph and the Evolution entry (each fact ≤ 240 characters, ending in a `[§<heading>]` anchor), paste the printed `body hash` into `digest-of`, then run `node skills/kb-index/scripts/kb.mjs build` once.

- [x] **Step 7: this repository's own `.kbindex.json`** — add `"baseBranches": ["main"]`. The repository works on `feat/*` branches and its gate blocks every turn that touches a document; the owner may drop the line to keep the gate everywhere (that is the default).

- [x] **Step 8: run the chain, then commit the sources**

  Run: `npm test`
  Expected: exit 0.
```bash
git add skills/kb-index/references/config.md skills/kb-index/SKILL.md skills/bootstrap/SKILL.md docs/hooks.md docs/skills.md docs/kb-index-design.md .kbindex.json
git commit -m "docs(kb): the base-branch scope, delta and the search stamp"
```

- [x] **Step 9: regenerate the derived trees and commit them** — from a clean tree:

```bash
node scripts/compliance.mjs --fix
git add docs/skill-index.md roles/
git commit -m "chore(derived): rebuild the role mirrors for the kb-index branch scope"
```

- [x] **Step 10: release 0.64.0** — a minor: a new command, a new configuration field, an additive JSON field, no shape bump. The order is the 0.61.2 release order: sources committed first; then `node scripts/version.mjs set 0.64.0` (if `main` has moved past 0.63.1, take the next minor after the current version) and `node scripts/compliance.mjs --fix` from a clean tree, committing whatever the version bump changed in the manifests, the catalog and the mirrors; a `CHANGELOG.md` entry under `## [0.64.0] — 2026-12-13` describing the scope, the silence on non-base branches, `delta`, the stamp and the measured stamp cost from Task 5 Step 5; `npm test` green; then PR, ci-gate green, merge, tag `v0.64.0` on the merge commit, the plugin cache relinked.

**Risk:** forgetting the digest refresh in Step 6 leaves the repository's own gate red — the `build` in that step and `npm test` are the guard.
**Revert:** `git revert` the two commits; `.kbindex.json`'s line can be dropped by hand.

## Review focus

- The re-export in Task 1 must keep every adapter's import working — the identity test owns it.
- Task 3 lands before Tasks 4–5 in commit order but must not ship alone: without the stamp and `delta`, silence on a feature branch would be invisible. The release is Task 6.
- `baseBranches` names are matched exactly against `git rev-parse --abbrev-ref HEAD` — no globs, no `refs/heads/` prefix. A project that uses `release/*` branches lists them or gets no enforcement there.
- The search stamp runs the full probe on every search (D6). If a corpus makes that painful, the fallback is a records-only stat pass plus `git status --porcelain`, not a silent "fresh".
- Unowned: what a project should do about long-lived branches that never merge — the gate is silent there by design; `kb.mjs health` and `delta` are the tools.
