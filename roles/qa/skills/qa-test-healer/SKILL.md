---
name: qa-test-healer
description: Heal broken automation — run the failing test in headed or debug mode, diagnose the failure (selector, assertion, timeout, missing element, network change), apply a targeted fix, or mark unfixable cases test.fixme() with an explanation. Use when tests broke after a code or UI change; flakiness is qa-flaky-detector, intentional behavior changes go through qa-failure-triage.
---

# Test healer

Restore broken tests after a code or UI change: reproduce the failure, diagnose its
cause, apply a targeted fix, or mark an unfixable case as `test.fixme()` with a clear
reason.

## Healing workflow

1. **Receive failing tests** — test paths, error output, or CI failure logs.
2. **Reproduce** — run the test in headed or debug mode with verbose output.
3. **Diagnose** — selector, assertion, timeout, missing element, or network change.
4. **Apply the matching strategy** from the table and `references/fix-strategies.md`.
5. **Re-run to verify** — confirm the test passes.
6. **If unfixable** — mark it `test.fixme('explanation')` for manual review.

## Fix strategies

| Failure type | Strategy |
|---|---|
| Broken selector | Inspect the DOM via accessibility snapshot; use a stable locator (role, test id) |
| Changed assertion | Intentional product change → update expected values; otherwise flag for review |
| Timeout | Explicit waits, expect timeout, or waitFor for async content |
| Missing element | Check whether the feature was removed or redesigned; flag or fixme |
| Network change | Update mocks, routes, or retry handling for flaky endpoints |

Detailed before/after examples — `references/fix-strategies.md`. Error parsing, DOM
comparison, and network analysis — `references/diagnosis-patterns.md`.

## MCP integration

Playwright MCP: run tests, navigate to the failure state, take accessibility
snapshots, inspect the DOM, verify fixes. Lock the browser before interactions and
unlock when done. Without the MCP, run from the terminal and analyze the output.

## Boundaries

Can do: fix selectors, assertions, waits, mocks, and routes; mark unfixable tests
`test.fixme()`; verify by re-run. Requires confirmation: rewriting test logic or
changing test intent, adding cases, significant structure changes. Will not do:
modify production code, execute tests in CI without a request, approve or merge
changes.

An intentional product change behind a broken assertion is not healed silently — it
goes through `qa-failure-triage`. Run-wide flakiness classification is
`qa-flaky-detector`. If a fix works once and then fails again, suspect a race or shared
state and add isolation rather than retries.

## References

| Topic | File |
|---|---|
| Fix strategies with before/after examples | `references/fix-strategies.md` |
| Error parsing, DOM comparison, network analysis | `references/diagnosis-patterns.md` |
