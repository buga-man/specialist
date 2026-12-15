---
name: qa-flaky-detector
description: Identify flaky tests from CI history and execution data — classify as race conditions, shared state, time dependence, or external dependencies and suggest fixes. Use when instability is suspected or quarantine share grows; quarantine thresholds belong to qa-analyze-test-run, fixes to qa-test-healer, and one failing run is not flakiness evidence.
---

# Flaky test detection

Identify intermittent failures from CI history and execution data, classify each
root cause into four patterns, and suggest targeted fixes.

## Four-pattern classification

| Pattern | Typical causes | Suggested fixes |
|---|---|---|
| Race conditions | async timing, DOM not ready, response order, missing awaits | explicit waits, await chains, waitFor |
| Shared state | test order dependency, global state, leftover DB or cache | isolation, beforeEach cleanup, rollback |
| Time dependence | timezone, date or time mocking, daylight saving | fake timers, fixed dates |
| External dependencies | live HTTP, third-party services, filesystem | mocks and stubs, fixtures, deterministic paths |

Detailed patterns with code examples — `references/flaky-patterns.md`.

## Detection methods

1. **CI history** — compare JUnit XML, Allure, or CI logs over N runs; a per-test
   pass share under 100% across 10+ runs flags a candidate
   (`references/ci-analysis.md`).
2. **Statistics** — pass share is passes divided by passes plus failures; more runs
   mean higher confidence; 10+ runs minimum.
3. **Code scan** — look for known flaky signatures: no await on async work, uncleaned
   timers, unmocked dates, direct HTTP or file I/O, shared globals, missing cleanup.

## Workflow

1. **Input** — CI artifacts, execution history, or test file paths.
2. **Collect** — parse N runs into a pass/fail matrix per test.
3. **Detect** — flag tests with a pass share under 100%.
4. **Classify** — map each flagged test to one or more patterns.
5. **Suggest** — prioritized fixes per pattern.
6. **Output** — the chat report and the prioritized fix list.

## The report

Chat report, the report core (report contract v2 — `code-review`,
`references/report-contract.md`):

Report core: Summary / Findings / Verdict / Next actions.

- **Summary** — runs analyzed, tests checked, flaky count.
- **Findings** — one row per flaky test: file-line, failure rate, runs, pattern,
  priority.
- **Verdict** — the top-priority offender and totals by priority (High, Medium, Low);
  the priority scale is stated here.
- **Next actions** — the prioritized fix list routed to `qa-test-healer`; nothing
  flaky — `Next actions: none`.

## Handoffs

| Need | Skill |
|---|---|
| Fix flagged selectors, waits, or assertions | `qa-test-healer` |
| Cluster cards for flaky roots | `qa-fail-cluster` |
| Quarantine thresholds and marking | `qa-analyze-test-run` |
| Requirements verdict on one failure | `qa-failure-triage` |

## Boundaries

Can do: parse results, compute pass shares, classify patterns, scan code, produce the
report and fix list. Requires confirmation: modifying test code directly (suggest
only). Will not do: execute tests or CI, guarantee fix effectiveness, touch production.
CI credentials come from the user or environment — never hardcoded.

Pitfalls: flakiness is measured across runs, never from one run; a pass share of 0% is
a broken test, not flakiness — route it to triage; too few runs give false negatives;
wrong classification — review the code manually.
