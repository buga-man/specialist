import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePlan, frontier, scopeFiles } from "./frontier.mjs";

const PLAN = `---
id: demo-app
status: approved
---

# Demo — implementation plan

## Constraints
none

## Tasks

### Task 1: schema
- Source: [repo spec §1]
- Files: \`src/db.ts\`, \`src/db.test.ts\`
- Verify: \`npm t\` → green
- Commit: feat: schema

### Task 2: api
- Source: [repo spec §2]
- Blocked by: task 1
- Files: \`src/api.ts\`
- Verify: \`npm t\` → green
- Commit: feat: api

### Task 3: cli — independent of the schema
- Source: [repo spec §3]
- Files:
  \`src/cli.ts\`
  \`src/cli.test.ts\`
- Verify: \`npm t\` → green
- Commit: feat: cli

### Task 4: both worlds
- Source: [repo spec §4]
- Blocked by: task 1, task 3
- Files: \`src/db.ts\`, \`src/bridge.ts\`
- Verify: \`npm t\` → green
- Commit: feat: bridge
`;

test("parsePlan: tasks, files, blocked-by edges, wrapped Files lines", () => {
  const { tasks, defects } = parsePlan(PLAN);
  assert.deepEqual(defects, []);
  assert.deepEqual(tasks.map((t) => t.n), [1, 2, 3, 4]);
  assert.deepEqual(tasks[0].files, ["src/db.ts", "src/db.test.ts"]);
  assert.deepEqual(tasks[1].blockedBy, [1]);
  assert.deepEqual(tasks[2].files, ["src/cli.ts", "src/cli.test.ts"], "wrapped Files lines join the scope");
  assert.deepEqual(tasks[3].blockedBy, [1, 3]);
  assert.ok(tasks.every((t) => !t.done));
});

test("frontier: the diamond plan runs 1 and 3 first, then 2 or 4", () => {
  const { tasks } = parsePlan(PLAN);
  let f = frontier(tasks);
  assert.deepEqual(f.frontier.map((t) => t.n), [1, 3]);
  assert.deepEqual(f.conflicts, []);
  tasks[0].done = true; // task 1 closed → 2 unblocks, 4 still waits on 3
  f = frontier(tasks);
  assert.deepEqual(f.frontier.map((t) => t.n), [2, 3]);
  tasks[2].done = true;
  f = frontier(tasks);
  assert.deepEqual(f.frontier.map((t) => t.n), [2, 4]);
  assert.deepEqual(f.conflicts, [], "the shared file has an edge behind it — no conflict");
  tasks[1].done = true;
  tasks[3].done = true;
  assert.deepEqual(frontier(tasks).frontier, [], "all closed — the frontier is empty");
});

test("frontier: same-file pair without an edge is a conflict", () => {
  const { tasks } = parsePlan(
    "### Task 1: a\n- Files: `src/x.ts`\n\n### Task 2: b\n- Files: `src/x.ts`, `src/y.ts`\n",
  );
  const f = frontier(tasks);
  assert.deepEqual(f.frontier.map((t) => t.n), [1, 2]);
  assert.deepEqual(f.conflicts, [{ a: 1, b: 2, files: ["src/x.ts"] }]);
});

test("frontier: the same pair with a Blocked-by edge is not a conflict", () => {
  const { tasks } = parsePlan(
    "### Task 1: a\n- Files: `src/x.ts`\n\n### Task 2: b\n- Blocked by: task 1\n- Files: `src/x.ts`\n",
  );
  assert.deepEqual(frontier(tasks).conflicts, []);
  assert.deepEqual(frontier(tasks).frontier.map((t) => t.n), [1], "the edge serializes them");
});

test("parsePlan: Done lines close, checkboxes do not; fences hide headings", () => {
  const { tasks } = parsePlan(
    "### Task 1: a\n- Files: `src/a.ts`\n- [x] run the tests\n- Done: abc1234\n\n### Task 2: b\n- Files: `src/b.ts`\n\n```text\n### Task 3: not a task — inside a fence\n```\n",
  );
  assert.deepEqual(tasks.map((t) => t.n), [1, 2]);
  assert.equal(tasks[0].done, true);
  assert.equal(tasks[0].doneHash, "abc1234");
  assert.equal(tasks[1].done, false);
});

test("parsePlan: defects — duplicate numbers, missing blockers, pathless Files", () => {
  const { defects } = parsePlan(
    "### Task 1: a\n- Files: `src/a.ts`\n\n### Task 1: a again\n- Files: `src/b.ts`\n\n### Task 2: c\n- Blocked by: task 9\n- Files: `src/c.ts`\n\n### Task 3: d\n- Files: later\n",
  );
  assert.ok(defects.includes("duplicate task number: 1"));
  assert.ok(defects.includes("task 2: blocked by missing task 9"));
  assert.ok(defects.includes("task 3: Files line without backticked paths"));
});

test("scopeFiles: the deduplicated set; a missing task is null", () => {
  const { tasks } = parsePlan(PLAN);
  assert.deepEqual(scopeFiles(tasks, 4), ["src/db.ts", "src/bridge.ts"]);
  assert.equal(scopeFiles(tasks, 9), null);
});
