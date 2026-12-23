---
name: test-code
description: Write and maintain test code and assets — Python tests (pytest, fixtures, parametrize, mocking), Playwright Python E2E (POM, locators, network mocking), visual regression tests, and test data; heal broken automation and detect flaky tests to keep test automation stable.
---

# Test code

Test code in both directions: write it from cases, and keep it trustworthy when
the product moves under it. Pick by the trigger:

| Mode | Trigger | Artifact |
|---|---|---|
| `write` | Python test code, browser E2E, screenshot/layout-drift coverage, or test data is wanted | `test_*.py`, `conftest.py`, page objects, visual baselines, factories |
| `heal` | tests broke after a code or UI change, or instability is suspected | repaired tests (or `test.fixme()` with a reason), a prioritized flaky-fix list |

## Write mode

Apply `references/write.md` — pytest unit and integration (fixtures, parametrize,
markers, mocking), Playwright Python E2E (sync/async, POM, locators, network
mocking, Record mode), visual regression (Playwright, Percy, BackstopJS), and
test data (fixtures, factories, faker seeds). Detailed patterns live in
`references/patterns.md`, `references/playwright-patterns.md`,
`references/visual-regression.md`, `references/test-data.md`, and their
companions. The user runs `pytest` — this skill generates and configures, it
does not execute the suite.

## Heal mode

Apply `references/heal.md` — Mode A heals broken automation (reproduce in headed
or debug mode, diagnose selector/assertion/timeout/missing-element/network
causes, apply the matching strategy, or mark unfixable cases `test.fixme()` with
a reason); Mode B detects flaky tests from CI history and execution data
(races, shared state, time, external dependencies) with a prioritized fix list.
The flaky report runs the report core (report contract v2 — `sh-contracts`'s
`references/report-contract.md`):

Report core: Summary / Findings / Verdict / Next actions.

`scripts/check-report.mjs` validates the flaky report before handoff.

## Boundaries

Security and accessibility tests belong to `qa-nfr-analyst`; a case or a spec
comes from `test-design`; an intentional behavior change behind a broken
assertion goes through `triage`'s failure mode — never a silent edit. Neither
mode modifies production code, runs CI, or approves/merges changes.
