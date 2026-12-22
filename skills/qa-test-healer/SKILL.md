---
name: qa-test-healer
description: Keep test automation stable — heal broken tests after a code or UI change (reproduce in headed or debug mode, fix selector, assertion, timeout, missing element, or network causes, or mark unfixable cases test.fixme with an explanation) and detect flaky tests from CI history and execution data (race conditions, shared state, time dependence, external dependencies) with a prioritized fix list. Use when tests broke or instability is suspected. Intentional behavior changes go through qa-failure-triage; run-wide analysis is qa-analyze-test-run.
---

# Test stability — heal broken automation, detect flaky tests

Two modes of keeping automation trustworthy. **Mode A** restores tests broken by a
code or UI change; **Mode B** identifies intermittent failures across runs and
produces a prioritized fix list. One failing run is not flakiness evidence —
route a single failure through `qa-failure-triage` / `qa-analyze-test-run` first.

## Mode A — heal broken automation

Restore broken tests after a code or UI change: reproduce the failure, diagnose its
cause, apply a targeted fix, or mark an unfixable case as `test.fixme()` with a clear
reason.

### Healing workflow

1. **Receive failing tests** — test paths, error output, or CI failure logs.
2. **Reproduce** — run the test in headed or debug mode with verbose output.
3. **Diagnose** — selector, assertion, timeout, missing element, or network change.
4. **Apply the matching strategy** from the table and `references/fix-strategies.md`.
5. **Re-run to verify** — confirm the test passes.
6. **If unfixable** — mark it `test.fixme('explanation')` for manual review.

### Fix strategies

| Failure type | Strategy |
|---|---|
| Broken selector | Inspect the DOM via accessibility snapshot; use a stable locator (role, test id) |
| Changed assertion | Intentional product change → update expected values; otherwise flag for review |
| Timeout | Explicit waits, expect timeout, or waitFor for async content |
| Missing element | Check whether the feature was removed or redesigned; flag or fixme |
| Network change | Update mocks, routes, or retry handling for flaky endpoints |

Detailed before/after examples — `references/fix-strategies.md`. Error parsing, DOM
comparison, and network analysis — `references/diagnosis-patterns.md`.

### MCP integration

Playwright MCP: run tests, navigate to the failure state, take accessibility
snapshots, inspect the DOM, verify fixes. Lock the browser before interactions and
unlock when done. Without the MCP, run from the terminal and analyze the output.

### Boundaries

Can do: fix selectors, assertions, waits, mocks, and routes; mark unfixable tests
`test.fixme()`; verify by re-run. Requires confirmation: rewriting test logic or
changing test intent, adding cases, significant structure changes. Will not do:
modify production code, execute tests in CI without a request, approve or merge
changes.

An intentional product change behind a broken assertion is not healed silently — it
goes through `qa-failure-triage`. If a fix works once and then fails again, suspect a
race or shared state and use Mode B rather than retries.

## Mode B — detect flaky tests

Identify intermittent failures from CI history and execution data, classify each root
cause into four patterns, and suggest targeted fixes.

### Four-pattern classification

| Pattern | Typical causes | Suggested fixes |
|---|---|---|
| Race conditions | async timing, DOM not ready, response order, missing awaits | explicit waits, await chains, waitFor |
| Shared state | test order dependency, global state, leftover DB or cache | isolation, beforeEach cleanup, rollback |
| Time dependence | timezone, date or time mocking, daylight saving | fake timers, fixed dates |
| External dependencies | live HTTP, third-party services, filesystem | mocks and stubs, fixtures, deterministic paths |

Detailed patterns with code examples — `references/flaky-patterns.md`.

### Detection methods

1. **CI history** — compare JUnit XML, Allure, or CI logs over N runs; a per-test
   pass share under 100% across 10+ runs flags a candidate
   (`references/ci-analysis.md`).
2. **Statistics** — pass share is passes divided by passes plus failures; more runs
   mean higher confidence; 10+ runs minimum.
3. **Code scan** — look for known flaky signatures: no await on async work, uncleaned
   timers, unmocked dates, direct HTTP or file I/O, shared globals, missing cleanup.

### Workflow

1. **Input** — CI artifacts, execution history, or test file paths.
2. **Collect** — parse N runs into a pass/fail matrix per test.
3. **Detect** — flag tests with a pass share under 100%.
4. **Classify** — map each flagged test to one or more patterns.
5. **Suggest** — prioritized fixes per pattern.
6. **Output** — the chat report and the prioritized fix list.

### The report

Chat report, the report core (report contract v2 — `code-review`,
`references/report-contract.md`):

Report core: Summary / Findings / Verdict / Next actions.

Run `node scripts/check-report.mjs <report-path>` before handoff (exit 0 clean, 1 findings naming the heading).

- **Summary** — runs analyzed, tests checked, flaky count.
- **Findings** — one row per flaky test: file-line, failure rate, runs, pattern,
  priority.
- **Verdict** — the top-priority offender and totals by priority (High, Medium, Low);
  the priority scale is stated here.
- **Next actions** — the prioritized fix list routed to Mode A; nothing flaky —
  `Next actions: none`.

### Handoffs

| Need | Skill |
|---|---|
| Fix flagged selectors, waits, or assertions | Mode A of this skill |
| Cluster cards for flaky roots | `qa-analyze-test-run` |
| Quarantine thresholds and marking | `qa-analyze-test-run` |
| Requirements verdict on one failure | `qa-failure-triage` |

### Boundaries

Can do: parse results, compute pass shares, classify patterns, scan code, produce the
report and fix list. Requires confirmation: modifying test code directly (suggest
only). Will not do: execute tests or CI, guarantee fix effectiveness, touch production.
CI credentials come from the user or environment — never hardcoded.

Pitfalls: flakiness is measured across runs, never from one run; a pass share of 0% is
a broken test, not flakiness — route it to triage; too few runs give false negatives;
wrong classification — review the code manually.

## References

| Topic | File |
|---|---|
| Fix strategies with before/after examples | `references/fix-strategies.md` |
| Error parsing, DOM comparison, network analysis | `references/diagnosis-patterns.md` |
| CI history formats, per-test pass share, output shape | `references/ci-analysis.md` |
| Four flaky patterns with code examples | `references/flaky-patterns.md` |