/**
 * Tests for the lexical selection router. The fixture is data, the scoring and
 * aggregation are pure functions; CLI baseline behavior is covered separately.
 * Run: node --test scripts/selection-eval.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  baselineFindings,
  evaluateFixture,
  parseFrontmatter,
  rankSkills,
  scorePrompt,
  tokenize,
} from "./selection-eval.mjs";
import { SELECTION_EVAL_FIXTURE } from "./selection-eval.fixture.mjs";

test("selection-eval: tokenize normalizes case and punctuation", () => {
  assert.deepEqual(tokenize("Find documentation, fast!"), ["find", "documentation", "fast"]);
  assert.deepEqual(tokenize("TEST-ID's"), ["test", "id", "s"]);
});

test("selection-eval: scorePrompt counts distinct lexical intersections", () => {
  const skill = { name: "kb-index", description: "Find documentation fast in a large corpus" };
  assert.equal(scorePrompt("find documentation", skill), 2);
  assert.equal(scorePrompt("find find documentation", skill), 2);
  assert.equal(scorePrompt("kb index", skill), 2);
  assert.equal(scorePrompt("unrelated words", skill), 0);
});

test("selection-eval: rankSkills orders by score and then by name", () => {
  const skills = [
    { name: "zeta", description: "find documentation" },
    { name: "alpha", description: "find documentation" },
    { name: "other", description: "unrelated" },
  ];
  assert.deepEqual(rankSkills("find documentation", skills).map((s) => s.name), [
    "alpha",
    "zeta",
    "other",
  ]);
});

test("selection-eval: evaluateFixture aggregates top-1, top-3 and misses", () => {
  const skills = [
    { name: "alpha", description: "find documentation" },
    { name: "beta", description: "write tests" },
  ];
  const result = evaluateFixture(
    [
      { prompt: "find documentation", expect: "alpha" },
      { prompt: "write tests", expect: "alpha" },
    ],
    skills,
  );
  assert.equal(result.total, 2);
  assert.equal(result.top1, 1);
  assert.equal(result.top3, 2);
  assert.equal(result.misses.length, 1);
  assert.equal(result.misses[0].expect, "alpha");
  assert.equal(result.misses[0].top1, "beta");
  assert.equal(result.top3Misses.length, 0);
});

test("selection-eval: parseFrontmatter reads the strict skill metadata", () => {
  const parsed = parseFrontmatter('---\nname: alpha\ndescription: "Do things: fast"\n---\n');
  assert.deepEqual(parsed, { name: "alpha", description: "Do things: fast" });
  assert.throws(() => parseFrontmatter("name: alpha\n"), /frontmatter/);
});

test("selection-eval: baseline compares rates so a smaller corpus can pass", () => {
  const baseline = { total: 4, top1: 3, top3: 4, top1Rate: 0.75, top3Rate: 1 };
  assert.deepEqual(baselineFindings({ total: 2, top1: 2, top3: 2 }, baseline), []);
  assert.equal(
    baselineFindings({ total: 4, top1: 2, top3: 4 }, baseline).length,
    1,
  );
});

test("selection-eval: fixture keeps transferred prompts after role entries retire", () => {
  assert.equal(SELECTION_EVAL_FIXTURE.length, 56);
  const expects = SELECTION_EVAL_FIXTURE.map((entry) => entry.expect);
  assert.equal(new Set(expects).size, 35);
  for (const retired of ["role-analyst", "role-architect", "role-dev", "role-qa", "role-writer", "sh-traceability", "sh-tracker", "lazy", "test-analysis", "qa-manual-test-designer", "qa-test-writer", "qa-test-healer", "defect-triage", "qa-analyze-test-run", "qa-failure-triage", "code-review", "bug-hunt", "tech-writer", "docs-sanity", "trace-audit", "requirements-intake", "research-synthesis", "project-brief", "product-discovery", "launch-plan", "business-case", "stakeholder-update", "qa-api-contract-curator"]) {
    assert.ok(!expects.includes(retired), retired);
  }
  assert.equal(expects.filter((name) => name === "dispatch").length, 6);
  for (const entry of SELECTION_EVAL_FIXTURE) {
    assert.ok(entry.prompt.length > 0);
    assert.ok(entry.expect.length > 0);
  }
});
