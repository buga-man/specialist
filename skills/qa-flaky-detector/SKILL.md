---
name: qa-flaky-detector
description: Identify flaky tests from CI history and execution data — the four-pattern classification (race conditions, shared state, time dependence, external dependencies) with suggested fixes. Use when instability is suspected or the quarantine share grows; the quarantine thresholds themselves belong to qa-analyze-test-run, fixing the flagged code belongs to qa-test-healer, and one failing run is not flakiness evidence.
---

# Flaky test detection

Identify and classify flaky tests from CI history and test execution data. Flaky
tests pass and fail intermittently for the same code, wasting CI time and masking
real failures. This skill detects flakiness, classifies root causes into four
patterns, and suggests targeted fixes.

## 4-Pattern Classification

| Pattern | Description | Typical Causes | Suggested Fixes |
|---------|-------------|----------------|-----------------|
| **1. Race conditions** | Async timing, DOM not ready, API response order | Missing awaits, no explicit waits, parallel execution | Add explicit waits, `await` chains, `waitForSelector` |
| **2. Shared state** | Test order dependency, global state mutation, DB leftover | Global vars, singletons, uncleared DB/cache | Isolate tests, `beforeEach` cleanup, transactional rollback |
| **3. Time-dependency** | Timezone, date/time mocking, daylight saving | `new Date()`, `Date.now()`, hardcoded dates | Mock time (Jest `useFakeTimers`, `freezegun`), use fixed dates |
| **4. External dependencies** | Network calls, third-party APIs, file system | Live HTTP, external services, temp files | Mock/stub APIs, use fixtures, deterministic file paths |

Detailed patterns with code examples and fixes — `references/flaky-patterns.md`.

## Detection methods

1. **CI history analysis** — same test, different results across runs (pass/fail
   flip); compare JUnit XML, Allure, or CI job logs over N runs; a per-test pass
   share < 100% over 10+ runs → flag as flaky (`references/ci-analysis.md`).
2. **Statistical analysis** — the per-test pass share `passes / (passes + failures)`
   over recent runs; more runs → higher confidence; recommend 10+ runs minimum.
3. **Pattern matching (code-based)** — scan test code for known flaky signatures:
   no `await` on async operations, `setTimeout`/`setInterval` without cleanup,
   `new Date()`/`Date.now()` without mocking, direct HTTP calls or file I/O,
   shared globals and singletons, missing `beforeEach`/`afterEach` cleanup.

## Workflow

1. **Input** — CI artifacts (JUnit XML, Allure, GitHub Actions logs), test execution
   history, or test file paths.
2. **Collect** — parse results from N runs; build a pass/fail matrix per test.
3. **Detect** — identify tests with a pass share < 100%.
4. **Classify** — map each flaky test to one or more of the 4 patterns (code scan +
   heuristics).
5. **Suggest** — generate fix recommendations per pattern.
6. **Output** — the flaky test report in chat (the report core — `The report` below)
   and the prioritized fix list.

Flakiness is measured across runs, never judged from one run (code changed between
runs → "instability", not proven flakiness). The quarantine thresholds (per test and
per suite) and their mechanics belong to `qa-analyze-test-run` — this skill flags
the candidates.

## The report

Chat report, the report core — the report contract v2
(`code-review`, `references/report-contract.md`):

Report core: Summary / Findings / Verdict / Next actions.

- **Summary** — the sweep totals: runs analyzed, tests checked, the flaky count
  (pass share < 100% over the N runs).
- **Findings** — one row per flaky test: file:line, failure rate, runs, the
  classification (one or more of the 4 patterns), the priority.
- **Verdict** — the priority is the scale (High / Medium / Low): the verdict states
  the top-priority fact and the totals — the worst offender with its failure rate,
  and how many High / Medium / Low.
- **Next actions** — the prioritized fix list — High first (high rate, critical
  path, or easy fix), then Medium, then Low — routed to `qa-test-healer`; nothing
  flaky — `Next actions: none`.

## Handoffs

| Need | Skill |
|------|-------|
| Fix the flagged code (selectors, waits) | `qa-test-healer` |
| Cluster cards for the flaky roots | `qa-fail-cluster` |
| Quarantine marking and thresholds | `qa-analyze-test-run` |

## Scope

Can do: parse CI/test results, compute per-test pass shares, classify into the 4
patterns, scan code for signatures, produce the report and the fix list. Requires
confirmation: modifying test code directly (suggest only). Will not do: execute
tests or CI, guarantee fix effectiveness (suggestions are heuristic), touch
production. CI credentials come from the user or the environment — never hardcoded.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| No flaky tests found | Too few runs, or tests truly stable | Increase run count; verify CI artifacts parsed |
| All tests flagged | Threshold too strict | Raise the pass-share threshold; exclude known-broken tests |
| Wrong classification | Heuristics insufficient | Review code manually; extend the reference patterns |
| Missing CI data | Format not supported | Extend the parser for the format |
| Fix doesn't work | Root cause different | Re-classify; try an alternative pattern fix |
| Pass share 0% | Test always fails | Not flakiness — a broken test; route to the triage |
