/**
 * Tests for plan-context-core.mjs — the session orientation block.
 * Run: node --test hooks/lib/plan-context-core.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { computeHash } from "../../skills/kb-index/scripts/lib/kb-fs.mjs";
import { activePlanInfo } from "./spec-core.mjs";
import { buildPlanContext } from "./plan-context-core.mjs";

const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

function project(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "plan-context-"));
  dirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  return dir;
}

/** A project fixture that is also a git repository — a `.git` directory is all the
 *  bootstrap advisory checks for. */
function gitProject(files = {}) {
  const dir = project(files);
  mkdirSync(join(dir, ".git"), { recursive: true });
  return dir;
}

const APP = "---\nstatus: approved\n---\n";

const PLAN = [
  "---",
  "status: approved",
  "---",
  "",
  "# Plan",
  "",
  "### Task 1: Add export endpoint",
  "- Files: `src/api/export.ts`",
  "- Done: abc1234",
  "",
  "### Task 2: Wire route",
  "- Files: `src/routes.ts`",
  "",
  "### Task 3: Styles",
  "- Files: `src/**/*.css`",
  "",
].join("\n");

test("no plan or all tasks closed — null (silence)", () => {
  const donePlan = [
    "# Plan",
    "",
    "### Task 1: Add export endpoint",
    "- Files: `src/api/export.ts`",
    "- Done: abc1234",
    "",
  ].join("\n");
  assert.equal(buildPlanContext(project({})), null);
  assert.equal(buildPlanContext(project({ "docs/plans/2026-01-01-t.md": donePlan })), null);
});

test("active plan: count, task titles, the gate and the closure contract", () => {
  const text = buildPlanContext(project({ "docs/plans/2026-01-01-t.md": PLAN }));
  assert.ok(text.startsWith("plan-context: 2 open task(s)"));
  assert.ok(text.includes("2026-01-01-t.md"));
  assert.ok(text.includes("Task 2: Wire route"));
  assert.ok(text.includes("Task 3: Styles"));
  assert.ok(!text.includes("Task 1: Add export endpoint"), "a closed task must not be surfaced");
  assert.ok(text.includes('spec-gate (soft)'));
  assert.ok(text.includes('"- Done: <commit>"'));
  assert.ok(text.includes('checkboxes are progress, not closure'));
});

test("hard mode changes the gate wording; off — full silence", () => {
  const hard = project({ ".spec-gate": "hard\n", "docs/plans/2026-01-01-t.md": PLAN });
  assert.ok(buildPlanContext(hard).includes("spec-gate (hard)"));
  const off = project({ ".spec-gate": "off\n", "docs/plans/2026-01-01-t.md": PLAN });
  assert.equal(buildPlanContext(off), null);
});

test("documentation graph: the line names the ledger, the block and the CLI", () => {
  const dir = project({ ".spec-gate": "soft\n", ".kbindex/weave-ledger.json": "{}", ".kbindex/weave-edges.json": "{}" });
  const text = buildPlanContext(dir);
  assert.match(text, /Documentation graph/);
  assert.match(text, /## Related/);
  assert.match(text, /weave-ledger\.json/);
  assert.match(text, /kb\.mjs" related <path>/);
});

test("documentation graph: blocks only drop the ledger; nothing woven and mode off stay silent", () => {
  const blocks = buildPlanContext(project({ ".spec-gate": "soft\n", ".kbindex/weave-edges.json": "{}" }));
  assert.match(blocks, /Documentation graph/);
  assert.ok(!blocks.includes("weave-ledger.json"));
  const empty = buildPlanContext(project({ ".spec-gate": "soft\n" }));
  assert.ok(!(empty || "").includes("Documentation graph"));
  const off = buildPlanContext(project({ ".spec-gate": "off\n", ".kbindex/weave-ledger.json": "{}" }));
  assert.ok(!(off || "").includes("Documentation graph"));
});

test("role pin: announced with and without an open plan, and it survives mode off", () => {
  const noPlan = buildPlanContext(project({ ".spec-gate": "role: qa\n" }));
  assert.ok(noPlan.includes("Role pin:"), "the pin speaks before any plan exists");
  assert.ok(noPlan.includes("role: qa"));
  assert.ok(noPlan.includes("its own pack skills and dispatch"));
  assert.ok(!noPlan.includes("role-* entries"));
  assert.ok(noPlan.includes("dispatch protocol"));
  const withPlan = buildPlanContext(
    project({ ".spec-gate": "role: qa\n", "docs/plans/2026-01-01-t.md": PLAN }),
  );
  assert.ok(withPlan.startsWith("plan-context:"), "the plan orientation stays first");
  assert.ok(withPlan.includes("Role pin:"));
  const off = buildPlanContext(project({ ".spec-gate": "mode: off\nrole: dev\n" }));
  assert.ok(off.includes("Role pin:"), "the pin gates skills, not files — off keeps it");
  assert.ok(off.includes("role: dev"));
  assert.ok(!off.includes("plan-context:"), "off keeps the file gate silent");
});

test("role pin: an unknown role is not announced (fail-open, like the gate)", () => {
  // the .spec-gate marker itself may still produce the onboarding line — the point is
  // that no Role pin line appears for a role the map does not know
  const text = buildPlanContext(project({ ".spec-gate": "role: develop\n" }));
  assert.ok(!text.includes("Role pin:"));
});

test("fast without plans: a single profile block — the fast lane and stage skills", () => {
  const text = buildPlanContext(project({ ".spec-gate": "fast\n" }));
  assert.ok(text, "in fast mode the profile is injected even without open tasks");
  assert.ok(text.includes("SDD profile `fast`"));
  for (const skill of ["brainstorm", "system-thinking", "decompositor"]) {
    assert.ok(text.includes(skill), skill);
  }
  assert.ok(text.includes("mini-spec"));
  assert.ok(!text.includes("plan-context:"), "there must be no orientation without a plan");
});

test("fast with an open plan: plan orientation and the profile block together", () => {
  const dir = project({ ".spec-gate": "fast\n", "docs/plans/2026-01-01-t.md": PLAN });
  const text = buildPlanContext(dir);
  assert.ok(text.startsWith("plan-context: 2 open task(s)"));
  assert.ok(text.includes("spec-gate (soft)"), "for files fast behaves like soft");
  assert.ok(text.includes('checkboxes are progress, not closure'));
  assert.ok(text.includes("SDD profile `fast`"));
  assert.ok(text.includes("skill-gate hook blocks autonomous runs"));
});

test("soft and off without plans — still silence", () => {
  assert.equal(buildPlanContext(project({})), null);
  assert.equal(buildPlanContext(project({ ".spec-gate": "off\n" })), null);
});

test("active plan: many tasks — titles are truncated with an ellipsis", () => {
  const many = Array.from({ length: 7 }, (_, i) => `### Task ${i + 1}: Do thing ${i + 1}\n- Files: \`src/f${i}.ts\``).join("\n\n");
  const text = buildPlanContext(project({ "docs/plans/2026-01-01-t.md": APP + `# Plan\n\n${many}\n` }));
  assert.ok(text.startsWith("plan-context: 7 open task(s)"));
  assert.ok(text.includes("; …"));
});

test("spec-core.activePlanInfo exposes the new fields for plan-context", () => {
  const dir = project({ "docs/plans/2026-01-01-t.md": PLAN });
  const info = activePlanInfo(dir);
  assert.equal(info.openTaskCount, 2);
  assert.deepEqual(info.openPlans, ["docs/plans/2026-01-01-t.md"]);
  assert.deepEqual(info.openTaskTitles, ["Task 2: Wire route", "Task 3: Styles"]);
});

test("onboarding: .spec-gate present, CODESTYLE.md and the index absent — one line without a plan", () => {
  const text = buildPlanContext(project({ ".spec-gate": "soft\n" }));
  assert.ok(text, "an opt-in project gets a reminder even without a plan");
  assert.match(text, /^Onboarding:/);
  assert.ok(text.includes("no CODESTYLE.md"));
  assert.ok(text.includes("no documentation index"));
  assert.ok(text.includes("codestyle skill"));
  assert.ok(text.includes("kb-index skill"));
});

test("onboarding: names only what is missing", () => {
  const withDoc = project({ ".spec-gate": "soft\n", "CODESTYLE.md": "---\ncodestyle: 1\n---\n" });
  const t1 = buildPlanContext(withDoc);
  assert.ok(t1.includes("no documentation index"));
  assert.ok(!t1.includes("no CODESTYLE.md"));
  const withIndex = project({ ".spec-gate": "soft\n", ".kbindex/index.json": '{"schema":1,"records":[]}' });
  const t2 = buildPlanContext(withIndex);
  assert.ok(t2.includes("no CODESTYLE.md"));
  assert.ok(!t2.includes("no documentation index"));
});

test("onboarding: off and the full set — silence", () => {
  assert.equal(buildPlanContext(project({ ".spec-gate": "off\n" })), null);
  const full = project({ ".spec-gate": "soft\n", "CODESTYLE.md": "x", ".kbindex/index.json": "{}" });
  assert.equal(buildPlanContext(full), null);
});

test("bootstrap advisory: a git repository with no .spec-gate gets one line", () => {
  const text = buildPlanContext(gitProject({}));
  assert.ok(text, "an un-bootstrapped git repository gets the advisory");
  assert.match(text, /^Bootstrap:/);
  assert.ok(text.includes("bootstrap skill"));
  assert.ok(text.includes("ask the user once"), "the advisory orders a question, not an action");
  assert.ok(text.includes("mode: off"), "a decline names the escape hatch");
  assert.ok(!text.includes("\n"), "the advisory is a single line");
});

test("bootstrap advisory: any .spec-gate silences it — onboarding takes over", () => {
  assert.equal(buildPlanContext(gitProject({ ".spec-gate": "off\n" })), null);
  const text = buildPlanContext(gitProject({ ".spec-gate": "soft\n" }));
  assert.ok(text.includes("Onboarding:"));
  assert.ok(!text.includes("Bootstrap:"));
});

test("bootstrap advisory: silence outside a git repository", () => {
  assert.equal(buildPlanContext(project({})), null);
});

test("onboarding with an open plan: orientation and onboarding together", () => {
  const dir = project({ ".spec-gate": "soft\n", "docs/plans/2026-01-01-t.md": PLAN });
  const text = buildPlanContext(dir);
  assert.ok(text.startsWith("plan-context: 2 open task(s)"));
  assert.ok(text.includes("Onboarding:"));
});

test("fast + onboarding: the profile and onboarding in one block without a plan", () => {
  const text = buildPlanContext(project({ ".spec-gate": "fast\n" }));
  assert.ok(text.includes("SDD profile `fast`"));
  assert.ok(text.includes("Onboarding:"));
  assert.ok(text.indexOf("SDD profile") < text.indexOf("Onboarding:"));
});

test("buildPlanContext: an unparsable Files line is named before it blocks every code edit", () => {
  const dir = project({
    "docs/plans/p.md": APP + "### Task 1: X\n- Files: src/a.ts\n", // no backticks — scope unparsable
  });
  const text = buildPlanContext(dir);
  assert.ok(text, "the malformed open task still orients the session");
  assert.match(text, /no backticked paths/);
  assert.match(text, /code edits block/);
});

test("buildPlanContext: a well-formed plan does not carry the unparsed warning", () => {
  const dir = project({
    "docs/plans/p.md": APP + "### Task 1: X\n- Files: `src/a.ts`\n",
  });
  const text = buildPlanContext(dir);
  assert.ok(text);
  assert.doesNotMatch(text, /no backticked paths/);
});

test("buildPlanContext: a plan ending inside a code fence is named before its tasks vanish", () => {
  const dir = project({
    "docs/plans/p.md": APP + "### Task 1: X\n- Files: `src/a.ts`\n\n```markdown\nan example that never closes\n",
  });
  const text = buildPlanContext(dir);
  assert.ok(text, "the open task still orients the session");
  assert.match(text, /unbalanced/);
  assert.match(text, /invisible to the gate/);
  assert.doesNotMatch(text, /no backticked paths/);
});

// --- spec chain: the resume pointer is derived from docs/specs, never stored ---

const spec = (status) => `---\nid: x\nstatus: ${status}\n---\n\n# X\n`;

test("spec chain: approved business spec without a system spec — next is system-thinking", () => {
  const dir = project({ "docs/specs/2026-11-01-dark-mode.md": spec("approved") });
  const text = buildPlanContext(dir);
  assert.ok(text, "a mid-flight chain is worth a line even without a plan");
  assert.ok(text.includes('spec-chain "dark-mode"'));
  assert.ok(text.includes("next: system-thinking"));
  assert.ok(!text.includes("draft"));
});

test("spec chain: a draft frontier means approval is the next step, not the next skill", () => {
  const draftBusiness = project({ "docs/specs/2026-11-01-dark-mode.md": spec("draft") });
  assert.match(buildPlanContext(draftBusiness), /business spec is a draft/);
  const draftSystem = project({
    "docs/specs/2026-11-01-dark-mode.md": spec("approved"),
    "docs/specs/2026-11-03-dark-mode-implementation.md": spec("draft"),
  });
  const text = buildPlanContext(draftSystem);
  assert.match(text, /system spec is a draft/);
  assert.match(text, /then decompositor/);
});

test("spec chain: system spec ready — decompositor; repo specs — implementation-plan", () => {
  const files = (extra) => ({
    "docs/specs/2026-11-01-dark-mode.md": spec("approved"),
    "docs/specs/2026-11-03-dark-mode-implementation.md": spec("approved"),
    ...extra,
  });
  const sysOnly = buildPlanContext(project(files({})));
  assert.match(sysOnly, /system spec ready/);
  assert.match(sysOnly, /next: decompositor/);
  const withRepo = buildPlanContext(
    project(files({ "docs/specs/2026-11-04-dark-mode-api.md": spec("approved") })),
  );
  assert.match(withRepo, /1 repo spec\(s\) ready/);
  assert.match(withRepo, /next: implementation-plan/);
});

test("spec chain: plans in progress by count, executed plans — review; reviewed — silence", () => {
  const base = {
    "docs/specs/2026-11-01-dark-mode.md": spec("approved"),
    "docs/specs/2026-11-03-dark-mode-implementation.md": spec("approved"),
    "docs/specs/2026-11-04-dark-mode-api.md": spec("approved"),
    "docs/specs/2026-11-04-dark-mode-web.md": spec("approved"),
  };
  const onePlan = project({
    ...base,
    "docs/plans/2026-11-05-dark-mode-api.md": "# plan\n",
  });
  assert.match(buildPlanContext(onePlan), /plans cover 1\/2 repo spec\(s\)/);
  const bothPlans = project({
    ...base,
    "docs/plans/2026-11-05-dark-mode-api.md": "# plan\n",
    "docs/plans/2026-11-06-dark-mode-web.md": "# plan\n",
  });
  assert.match(buildPlanContext(bothPlans), /plan\(s\) executed/);
  assert.match(buildPlanContext(bothPlans), /next: spec-review/);
  const reviewed = project({
    ...bothPlans,
    "docs/specs/2026-11-07-dark-mode-api-review.md": spec("approved"),
  });
  assert.equal(buildPlanContext(reviewed), null, "a reviewed chain is complete — silence");
});

test("spec chain: -quality and -audit reports do not close the chain — only -review does", () => {
  const dir = project({
    "docs/specs/2026-11-01-dark-mode.md": spec("approved"),
    "docs/specs/2026-11-03-dark-mode-implementation.md": spec("approved"),
    "docs/specs/2026-11-04-dark-mode-api.md": spec("approved"),
    "docs/plans/2026-11-05-dark-mode-api.md": "# plan\n",
    "docs/specs/2026-11-07-dark-mode-api-quality.md": spec("approved"),
    "docs/specs/2026-11-08-dark-mode-api-audit.md": spec("approved"),
  });
  const text = buildPlanContext(dir);
  assert.match(text, /plan\(s\) executed/);
  assert.match(
    text,
    /next: spec-review/,
    "review-code's -quality and review-code (hunt mode)'s -audit are side reports, not acceptance",
  );
});

test("spec chain: arch-review's -arch side report is neither a repo spec nor acceptance", () => {
  const dir = project({
    "docs/specs/2026-11-01-dark-mode.md": spec("approved"),
    "docs/specs/2026-11-03-dark-mode-implementation.md": spec("approved"),
    "docs/specs/2026-11-04-dark-mode-api.md": spec("approved"),
    "docs/plans/2026-11-05-dark-mode-api.md": "# plan\n",
    "docs/specs/2026-11-06-dark-mode-api-arch.md": spec("approved"),
  });
  const text = buildPlanContext(dir);
  assert.match(text, /plan\(s\) executed/);
  assert.match(
    text,
    /next: spec-review/,
    "arch-review's -arch report is a side report: 1 repo spec, acceptance still open",
  );
  assert.doesNotMatch(text, /2 repo spec/);
  assert.doesNotMatch(
    text,
    /arch-review/,
    "the design pass is done — its hint is gone",
  );
});

test("spec chain: an executed plan of an unreviewed chain hints the design pass until an -arch report lands", () => {
  const without = project({
    "docs/specs/2026-11-01-dark-mode.md": spec("approved"),
    "docs/specs/2026-11-03-dark-mode-implementation.md": spec("approved"),
    "docs/specs/2026-11-04-dark-mode-api.md": spec("approved"),
    "docs/plans/2026-11-05-dark-mode-api.md": "# plan\n",
  });
  const text = buildPlanContext(without);
  assert.match(text, /next: spec-review/);
  assert.match(text, /arch-review/, "no -arch report yet — the pointer names the design pass");
});

test("spec chain: open plan tasks win — the plan orientation is the current signal", () => {
  const dir = project({
    "docs/specs/2026-11-01-dark-mode.md": spec("approved"),
    "docs/plans/2026-11-05-dark-mode-api.md": APP + "### Task 1: X\n- Files: `src/a.ts`\n",
  });
  const text = buildPlanContext(dir);
  assert.ok(text.startsWith("plan-context:"));
  assert.ok(!text.includes("spec-chain"), "no chain line while a plan is open");
});

test("spec chain: only the newest incomplete chain is reported — one line per session", () => {
  const dir = project({
    "docs/specs/2026-10-01-old-idea.md": spec("approved"),
    "docs/specs/2026-11-01-dark-mode.md": spec("approved"),
  });
  const text = buildPlanContext(dir);
  assert.match(text, /spec-chain "dark-mode"/);
  assert.ok(!text.includes("old-idea"));
});

test("spec chain: a fast-lane quick plan and unrelated specs do not join chains", () => {
  const dir = project({
    "docs/specs/2026-11-01-dark-mode.md": spec("approved"),
    "docs/plans/2026-11-02-typos-quick.md": "# quick\n",
    "docs/plans/2026-11-02-other-thing.md": "# plan\n",
  });
  const text = buildPlanContext(dir);
  assert.match(text, /business spec approved/); // "other-thing" is not dark-mode's plan
});

test("spec chain: a standalone refactor plan does not count as the topic's task plan", () => {
  const dir = project({
    "docs/specs/2026-11-01-dark-mode.md": spec("approved"),
    "docs/specs/2026-11-01-dark-mode-implementation.md": spec("approved"),
    "docs/specs/2026-11-01-dark-mode-web.md": spec("approved"),
    "docs/plans/2026-11-02-dark-mode-refactor.md": "# refactor\n",
  });
  const text = buildPlanContext(dir);
  // the refactor plan is not a task plan — the chain still asks for implementation-plan
  assert.match(text, /next: implementation-plan/);
});

test("spec chain: an uppercase .MD suffix is still a slug — a Windows filesystem makes it real", () => {
  const dir = project({ "docs/specs/2026-11-01-dark-mode.MD": spec("approved") });
  const text = buildPlanContext(dir);
  assert.ok(text, ".MD passes the suffix filter — the slug regex must not drop it");
  assert.match(text, /spec-chain "dark-mode"/);
});

// --- the stale wrapper: injected plan/spec text is historical context, never instructions ---

const STALE = /historical context/;

test("stale wrapper: rides with the plan orientation and with the chain line", () => {
  const withPlan = buildPlanContext(project({ "docs/plans/2026-01-01-t.md": PLAN }));
  assert.match(withPlan, STALE);
  assert.match(withPlan, /never re-run them blindly/);
  assert.ok(
    withPlan.indexOf("checkboxes are progress, not closure") < withPlan.indexOf("historical context"),
    "the wrapper closes the plan-derived text",
  );
  const withChain = buildPlanContext(project({ "docs/specs/2026-11-01-dark-mode.md": spec("approved") }));
  assert.match(withChain, STALE);
  assert.ok(
    withChain.indexOf("spec-chain") < withChain.indexOf("historical context"),
    "the wrapper closes the chain line",
  );
});

test("stale wrapper: absent when the block carries no plan/spec content", () => {
  const roleOnly = buildPlanContext(project({ ".spec-gate": "mode: off\nrole: qa\n" }));
  assert.ok(roleOnly.includes("Role pin:"));
  assert.doesNotMatch(roleOnly, STALE);
  const onboardingOnly = buildPlanContext(project({ ".spec-gate": "soft\n" }));
  assert.match(onboardingOnly, /^Onboarding:/);
  assert.doesNotMatch(onboardingOnly, STALE);
  const fastOnly = buildPlanContext(project({ ".spec-gate": "fast\n" }));
  assert.ok(fastOnly.includes("SDD profile `fast`"));
  assert.doesNotMatch(fastOnly, STALE);
});

test("an unapproved plan gates code edits — the orientation names it", () => {
  const draft = project({
    "docs/plans/2026-01-01-t.md": "---\nstatus: draft\n---\n\n# Plan\n\n### Task 1: X\n- Files: `src/a.ts`\n",
  });
  const text = buildPlanContext(draft);
  assert.ok(text, "an unapproved plan with open work is orientation-worthy");
  assert.match(text, /not approved/);
  assert.doesNotMatch(text, /open task/);
});

test("a draft beside an active approved plan — the draft opens nothing, the approved scope stands", () => {
  const dir = project({
    "docs/plans/2026-01-01-a.md": APP + "# Plan\n\n### Task 1: A\n- Files: `src/a.ts`\n",
    "docs/plans/2026-01-02-d.md": "---\nstatus: draft\n---\n\n# Draft\n\n### Task 1: D\n- Files: `src/d.ts`\n",
  });
  const text = buildPlanContext(dir);
  assert.match(text, /plan-context: 1 open task\(s\)[^\n]*2026-01-01-a\.md/, "the approved plan orients the session");
  assert.match(text, /2026-01-02-d\.md is not approved/);
  assert.match(text, /its tasks open nothing/);
  // The "every code edit blocks" claim would lie here — the approved plan's scope is open.
  assert.doesNotMatch(text, /code edits stay blocked/);
});

// --- the digest contract: the open plan's cited documents are judged ---

const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "skills", "kb-index", "scripts", "kb.mjs");

/** The index is built by the real CLI — the same artifact the live hook reads. */
function buildIndex(dir) {
  execFileSync(process.execPath, [CLI, "build", "--project", dir], { encoding: "utf8" });
}

const CITE_BODY = "# Note\n\n## Scope\nVehicles under 3.5 t only.";
const noteMd = (stamp) =>
  [
    "---",
    "digest:",
    '  - "Fact. [§Scope]"',
    ...(stamp ? [`digest-of: ${stamp}`] : []),
    "---",
    CITE_BODY,
  ].join("\n");

const CITE_PLAN = [
  "---",
  "status: approved",
  "---",
  "",
  "# Plan",
  "",
  "### Task 1: Update the notes",
  "- Files: `docs/note.md`",
].join("\n");

test("digest citation: a cited stale document is named — read the body, not the digest", () => {
  const dir = project({
    "docs/plans/2026-01-01-t.md": CITE_PLAN,
    "docs/note.md": noteMd("0".repeat(40)),
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ digestRequired: ["docs/*.md"] }));
  buildIndex(dir);
  const text = buildPlanContext(dir);
  assert.match(text, /kb-index: the open plan cites 1 document\(s\) below the digest contract/);
  assert.match(text, /— docs\/note\.md \(stale\): read their bodies, not their digests\./);
  assert.ok(
    text.indexOf("kb-index: the open plan cites") < text.indexOf("plan-context:"),
    "the digest line precedes the plan orientation",
  );
});

test("digest citation: the same document fresh — no line", () => {
  const dir = project({
    "docs/plans/2026-01-01-t.md": CITE_PLAN,
    "docs/note.md": noteMd(computeHash(CITE_BODY)),
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ digestRequired: ["docs/*.md"] }));
  buildIndex(dir);
  const text = buildPlanContext(dir);
  assert.ok(text, "the plan orientation stands");
  assert.doesNotMatch(text, /below the digest contract/);
});

test("digest citation: a cited document outside the required namespaces — no line", () => {
  const dir = project({
    "docs/plans/2026-01-01-t.md": CITE_PLAN,
    "docs/note.md": noteMd("0".repeat(40)),
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ digestRequired: ["docs/req/*.md"] }));
  buildIndex(dir);
  const text = buildPlanContext(dir);
  assert.ok(text);
  assert.doesNotMatch(text, /below the digest contract/);
});

test("digest citation: no index — no line, and none is built", () => {
  const dir = project({
    "docs/plans/2026-01-01-t.md": CITE_PLAN,
    "docs/note.md": noteMd("0".repeat(40)),
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ digestRequired: ["docs/*.md"] }));
  const text = buildPlanContext(dir);
  assert.ok(text, "the plan orientation stands without an index");
  assert.doesNotMatch(text, /below the digest contract/);
  assert.equal(existsSync(join(dir, ".kbindex")), false, "the hook never builds an index");
});

test("digest citation: an unapproved plan — no line even with a stale citation", () => {
  const dir = project({
    "docs/plans/2026-01-01-t.md": "---\nstatus: draft\n---\n\n# Plan\n\n### Task 1: X\n- Files: `docs/note.md`\n",
    "docs/note.md": noteMd("0".repeat(40)),
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ digestRequired: ["docs/*.md"] }));
  buildIndex(dir);
  const text = buildPlanContext(dir);
  assert.ok(text);
  assert.match(text, /not approved/);
  assert.doesNotMatch(text, /below the digest contract/);
});

test("digest citation: a draft beside the approved plan — the approved plan's stale citation is still named", () => {
  const dir = project({
    "docs/plans/2026-01-01-approved.md": CITE_PLAN,
    "docs/plans/2026-01-02-draft.md": "---\nstatus: draft\n---\n\n# Draft\n\n### Task 1: X\n- Files: `docs/other.md`\n",
    "docs/note.md": noteMd("0".repeat(40)),
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ digestRequired: ["docs/*.md"] }));
  buildIndex(dir);
  const text = buildPlanContext(dir);
  assert.match(text, /not approved/); // the draft is still named as such
  assert.match(text, /kb-index: the open plan cites 1 document\(s\) below the digest contract/);
  assert.match(text, /— docs\/note\.md \(stale\): read their bodies, not their digests\./);
});

test("digest citation: a cited path absent from disk is skipped, not a reading-list item", () => {
  const plan = [
    "---",
    "status: approved",
    "---",
    "",
    "# Plan",
    "",
    "### Task 1: Update the notes",
    "- Files: `docs/note.md` `docs/ghost-design.md`",
  ].join("\n");
  const dir = project({
    "docs/plans/2026-01-01-t.md": plan,
    "docs/note.md": noteMd("0".repeat(40)),
  });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ digestRequired: ["docs/*.md"] }));
  buildIndex(dir);
  const text = buildPlanContext(dir);
  assert.match(text, /cites 1 document\(s\) below the digest contract/); // the stale note only
  assert.match(text, /docs\/note\.md \(stale\)/);
  assert.doesNotMatch(text, /ghost-design/);
});

import { buildProductFixture } from "../../skills/product-index/scripts/lib/product-fixture.mjs";

test("the product block: a member session sees the catalog marks and the search order", () => {
  const fx = buildProductFixture();
  try {
    const text = buildPlanContext(join(fx.members.alpha, "src")) ?? "";
    assert.match(text, /product fixture \(3 участников/);
    assert.match(text, /alpha: uncataloged/);
    assert.match(text, /beta: uncataloged/);
    assert.match(text, /`product search`/);
    assert.match(text, /корень продукта/);
  } finally {
    fx.cleanup();
  }
});

test("the product block: a non-member under a found product gets the init advisory", () => {
  const fx = buildProductFixture();
  try {
    const text = buildPlanContext(fx.junkDir) ?? "";
    assert.match(text, /не входит в продукт/);
    assert.match(text, /`product init`/);
  } finally {
    fx.cleanup();
  }
});

test("the product block survives .spec-gate in a live mode but dies on mode: off", () => {
  const fx = buildProductFixture();
  try {
    writeFileSync(join(fx.members.alpha, ".spec-gate"), "mode: soft\n");
    const soft = buildPlanContext(fx.members.alpha) ?? "";
    assert.match(soft, /product fixture/);
    writeFileSync(join(fx.members.alpha, ".spec-gate"), "mode: off\n");
    const off = buildPlanContext(fx.members.alpha) ?? "";
    assert.doesNotMatch(off, /product fixture/);
  } finally {
    fx.cleanup();
  }
});

test("no product marker — nothing product-shaped in the context", () => {
  const dir = mkdtempSync(join(tmpdir(), "no-product-cwd-"));
  dirs.push(dir);
  const text = buildPlanContext(dir);
  assert.ok(!text || !text.includes("product fixture"));
});

test("chain layout: an open plan in docs/chains/<slug>/plans/ orients the session", () => {
  const rel = "docs/chains/2026-12-14-checkout/plans/api.md";
  const text = buildPlanContext(project({ [rel]: PLAN }));
  assert.ok(text.startsWith("plan-context: 2 open task(s)"));
  assert.ok(text.includes(rel));
});

test("chain layout: the spec-chain pointer walks docs/chains/<date>-<topic>/", () => {
  const dir = project({
    "docs/chains/2026-12-14-checkout/spec.md": "---\nid: 2026-12-14-checkout\nstatus: approved\n---\n# Checkout\n",
    "docs/chains/2026-12-14-checkout/system.md":
      "---\nid: 2026-12-14-checkout-implementation\nstatus: approved\n---\n# Checkout — implementation\n",
    "docs/chains/2026-12-14-checkout/repos/api.md":
      "---\nid: 2026-12-14-checkout-api\nstatus: approved\n---\n# api\n",
  });
  const text = buildPlanContext(dir);
  assert.match(text, /spec-chain "checkout": 1 repo spec\(s\) ready — next: implementation-plan/);
});

test("chain layout: a review report closes the chain; drafts name approval as the next step", () => {
  const draft = project({
    "docs/chains/2026-12-14-checkout/spec.md": "---\nstatus: draft\n---\n# Checkout\n",
  });
  assert.match(buildPlanContext(draft), /spec-chain "checkout": business spec is a draft/);
  const sysDraft = project({
    "docs/chains/2026-12-14-checkout/spec.md": "---\nstatus: approved\n---\n# Checkout\n",
    "docs/chains/2026-12-14-checkout/system.md": "---\nstatus: draft\n---\n# Sys\n",
  });
  assert.match(buildPlanContext(sysDraft), /spec-chain "checkout": system spec is a draft/);
  const closed = project({
    "docs/chains/2026-12-14-checkout/spec.md": "---\nstatus: approved\n---\n# Checkout\n",
    "docs/chains/2026-12-14-checkout/system.md": "---\nstatus: approved\n---\n# Sys\n",
    "docs/chains/2026-12-14-checkout/repos/api.md": "# repo\n",
    "docs/chains/2026-12-14-checkout/plans/api.md": "# plan\n",
    "docs/chains/2026-12-14-checkout/reports/api-review.md": "# review\n",
  });
  const text = buildPlanContext(closed);
  assert.ok(!text || !text.includes("spec-chain"));
});

test("chain layout wins a same-date tie with the legacy flat chain", () => {
  const dir = project({
    "docs/specs/2026-12-14-checkout.md": "---\nstatus: draft\n---\n# Old\n",
    "docs/chains/2026-12-14-checkout/spec.md": "---\nstatus: approved\n---\n# New\n",
  });
  const text = buildPlanContext(dir);
  assert.match(text, /business spec approved — next: system-thinking/);
});
