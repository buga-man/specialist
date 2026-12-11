---
name: qa-test-reviewer
description: Code review for test code — structure, assertion quality, coverage alignment, anti-patterns, and a code-smell catalog with before/after examples, ending in a ready-for-merge verdict. Use when test code needs a review; product code belongs to code-review, and the test-case document review is qa-review-tc.
---

# Test code reviewer

## Purpose

Perform code review on test files to assess quality, identify anti-patterns, and recommend improvements. Analyzes test structure, assertion quality, coverage alignment, naming conventions, and mocking correctness. Produces a structured review report with severity ratings and suggested fixes.

## Review Criteria

| Criterion | What to Check |
|-----------|---------------|
| **Test structure** | describe/it nesting, setup/teardown placement, logical grouping |
| **Assertion quality** | Specific vs vague assertions; one logical assertion per test |
| **Coverage alignment** | Test ↔ requirement traceability; tests map to intended behavior |
| **TC/AC correspondence** | Every step/expect of the linked test case is reflected in the code; no speculative "just in case" asserts |
| **Stability** | Explicit waits and conditions; no brittle timeout hacks without a reason |
| **Anti-patterns** | Hardcoded data, shared state, sleep waits, implementation coupling |
| **Naming conventions** | Descriptive test names; consistent style (should/expect format) |
| **DRY vs DAMP** | Shared setup where appropriate; readable tests over excessive abstraction |
| **Mocking correctness** | Mocks verify behavior; no over-mocking; correct setup/teardown |

See `references/anti-patterns.md` for the full catalog with before/after examples.

## Code Smell Catalog

| Smell | Description | See |
|-------|-------------|-----|
| **Magic numbers in tests** | Unexplained literals (timeouts, IDs, counts) | `references/anti-patterns.md` |
| **Copy-paste test duplication** | Nearly identical tests; should use parametrize/fixtures | `references/anti-patterns.md` |
| **Assertion-free tests** | Tests that run code but never assert | `references/anti-patterns.md` |
| **Over-mocking** | Mocking everything; tests verify mocks, not behavior | `references/anti-patterns.md` |
| **Test logic (if/for in tests)** | Conditional logic inside tests; tests should be deterministic | `references/anti-patterns.md` |
| **Ignored tests without explanation** | skip/xfail/todo with no reason | `references/anti-patterns.md` |
| **Hardcoded URLs/selectors** | Brittle strings; should use constants or config | `references/anti-patterns.md` |

Each smell includes before/after examples in `references/anti-patterns.md`.

## The code-hygiene compact check

The same disciplines development code is held to, applied to test code — one pass,
not a second review:

- principles where they pay (SRP, DRY, KISS, YAGNI) — function length, nesting,
  naming, shared fixtures;
- no secrets or credentials in fixtures, constants, or code — they belong in the
  environment;
- linter-clean per the project's configuration;
- traceability markers present — the test-case ID and the requirement link.

## Output Format

The review report carries the report core — the report contract v2
(`code-review`, `references/report-contract.md`): `## Summary` (files reviewed,
issue counts per severity), `## Findings` (the `### [Severity] [Issue title]`
entries — Critical / High / Medium / Low is the scale), `## Verdict` (the overall
assessment in the scale's words + the merge call it carries), `## Next actions`
(the prioritized fixes).

Report core: Summary / Findings / Verdict / Next actions.

### Review Report Template

```markdown
# Test Review Report: [file/module name]

## Summary
- **Files reviewed:** [count]
- **Issues found:** [count] (Critical: X, High: Y, Medium: Z, Low: W)

## Findings

### [Severity] [Issue title]
**Location:** [file:line]
**Smell:** [from catalog]
**Description:** [what's wrong]
**Suggested fix:**
[before/after code or instructions]

## Verdict
**Overall assessment:** Pass / Needs improvement / Fail — the merge call:
ready for merge / not ready

## Next actions
1. [Priority action]
2. [Secondary action]

## References
- Anti-patterns: references/anti-patterns.md
- Checklist: references/review-checklist.md
```

### Severity Levels

| Level | When to use |
|-------|-------------|
| **Critical** | Tests are broken, misleading, or will cause false confidence |
| **High** | Significant maintainability or reliability issues |
| **Medium** | Best-practice violations; improves quality |
| **Low** | Style or minor improvements |

## Workflow

1. **Receive test files** — User provides path(s) or content
2. **Apply review checklist** — Use `references/review-checklist.md` systematically
3. **Identify smells** — Map findings to `references/anti-patterns.md` catalog
4. **Assign severity** — Critical/High/Medium/Low per impact
5. **Suggest fixes** — Provide before/after examples where applicable
6. **Produce report** — Structured output per template above
7. **Verdict** — two statements, named: the overall assessment (the template scale —
   Pass / Needs improvement / Fail — grades the test code) and the merge call it
   carries (ready for merge / not ready), derived from the severity table

## Scope

Can do: review test files for structure, assertions, anti-patterns; produce the
severity-graded report with suggested fixes. Requires confirmation: applying
fixes directly to test code (review only). Will not do: modify production
application code, execute tests, implement fixes — this skill reviews and
recommends only. The test-case **document** review is `qa-review-tc`.

## References

| Topic | File |
|-------|------|
| Anti-patterns catalog with before/after examples | `references/anti-patterns.md` |
| Comprehensive test review checklist | `references/review-checklist.md` |

## Quality Checklist

- [ ] All review criteria from checklist applied
- [ ] Issues mapped to code smell catalog where applicable
- [ ] Severity assigned per impact (Critical/High/Medium/Low)
- [ ] The hygiene pass ran (principles, secrets, linter) and the merge verdict is stated

## Troubleshooting

| Symptom | Likely Cause | Fix |
|---------|--------------|-----|
| Report too verbose | Every minor issue listed | Focus on High/Critical; group Low by category |
| Before/after unclear | Example too abstract | Use concrete code from reviewed file |
| Checklist incomplete | Missing framework-specific checks | See review-checklist.md for Jest/pytest/Playwright sections |
| Severity inconsistent | Subjective judgment | Use severity table; Critical = broken/misleading |
| User wants fixes applied | Skill is review-only | Clarify scope; offer to generate patch as separate step |
