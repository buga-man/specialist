---
name: qa-test-writer
description: Write and maintain test code and test assets — Python tests (pytest unit and integration — fixtures, parametrize, markers, conftest, mocking), Playwright Python E2E (sync/async, POM, locators, network mocking, optional Record Mode), visual regression tests (Playwright screenshots, Percy, BackstopJS with baseline management), and realistic test data (fixtures, factory patterns, faker seeds). Use when Python test code, browser E2E, screenshot/layout-drift coverage, or test data is wanted. Security and accessibility tests belong to qa-nfr-analyst; flaky detection and healing belong to qa-test-healer.
---

# Python test writer

Write Python test code from structured test cases (`test-design`,
`qa-manual-test-designer`) or from code. Unit, integration, and browser E2E share
one workflow — choose the mode by what must be exercised.

## Modes

| Mode | When | References |
|---|---|---|
| **Unit and integration — pytest** | functions, classes, modules, API layers without a browser | `references/patterns.md`, `references/assertions.md`, `references/config.md`, `references/best-practices.md` |
| **Browser E2E — Playwright Python** | real user flows in a browser, sync or async API | `references/playwright-patterns.md`, `references/playwright-config.md`, `references/playwright-best-practices.md` |
| **Record mode — E2E** | the user wants live browser capture | Playwright MCP navigates and records, then generate Python code from the steps |

Screenshot and layout-drift coverage belongs to `qa-test-writer`;
security and accessibility tests to `qa-nfr-analyst`; test data and factories
to `qa-test-writer`; healing broken tests to `qa-test-healer`. An intentional
behavior change behind a broken assertion goes through `qa-failure-triage`, not a
silent edit.

## Shared workflow

1. **Read test cases** — specs, requirements, `test-design` cases, or manual designs.
2. **Analyze the target** — functions, classes, dependencies for pytest; pages,
   flows, selectors for E2E.
3. **Generate tests** — `test_{module}.py` or `test_{feature}.py`; the steps and
   expected results map to assertions.
4. **Configure** — `conftest.py`, `pytest.ini`, or `pyproject.toml`; add shared
   fixtures and markers.
5. **Run** — the user runs `pytest`; report what the suite needs.

Optional Context7 MCP fetches current pytest or Playwright documentation when syntax
or plugin APIs need verification; without it, proceed from the installed docs and
never block on the MCP.

## Mode A — pytest unit and integration

- **Structure** — `test_` functions, plain `assert`, classes for grouped tests,
  Arrange-Act-Assert, one assert focus per test, descriptive names.
- **Fixtures** — function default; class, module, session for shared setup; `yield`
  for teardown; `autouse` where a fixture must run implicitly.
- **Parametrize** — data-driven cases with `@pytest.mark.parametrize`; unique ids.
- **Markers** — `skip`, `skipif`, `xfail`, and project markers registered in config.
- **Mocking** — `unittest.mock.patch` and `MagicMock`, `pytest-mock` (`mocker`),
  `monkeypatch` for attributes and environment variables.
- **Isolation** — function-scoped fixtures for mutable state; reset mocks and data.
- **Config** — `pyproject.toml` (`[tool.pytest.ini_options]`) preferred, `pytest.ini`
  legacy; plugins: pytest-cov, pytest-xdist, pytest-asyncio, pytest-html.

Detailed patterns — `references/patterns.md`; assertion forms —
`references/assertions.md`; config — `references/config.md`; scope, naming, and
isolation — `references/best-practices.md`.

## Mode B — Playwright Python E2E

- **Sync or async** — default sync API; async requires `pytest.mark.asyncio` and
  `playwright_pytest_asyncio` in pytest config; do not mix modes in one file.
- **pytest-playwright fixtures** — `page`, `browser`, `context`, `playwright`;
  custom fixtures in `conftest.py`.
- **Page Object Model** — base page, page-specific classes, reusable component
  objects; place them under `pages/` or `page_objects/`.
- **Locators** — `get_by_role` first, then `get_by_test_id`, `get_by_text`,
  `get_by_label`, CSS selector last.
- **Auto-wait** — use `expect` assertions and Playwright auto-waiting; avoid fixed
  `wait_for_timeout` calls.
- **Network** — `page.route(url, handler)` before navigation for API mocking;
  `page.unroute()` to clear.
- **Record mode** — use the Playwright MCP (navigate, snapshot, click, type; lock the
  browser before actions), then generate Python test code from the recorded steps.
  Generate mode needs no MCP.

Detailed patterns — `references/playwright-patterns.md`; config and plugin —
`references/playwright-config.md`; POM, locators, async, isolation —
`references/playwright-best-practices.md`.

## Visual regression mode

For screenshot comparison and layout-drift coverage, apply `references/visual-regression.md` —
Playwright `toHaveScreenshot()`, Percy, BackstopJS; checkpoints, masking, thresholds,
baseline management, and the integrations. References: `references/visual-patterns.md`,
`references/visual-best-practices.md`, `references/visual-config.md`.

## Test data mode

For fixtures, factory patterns, and faker-based seeds that make data consistent and
reproducible, apply `references/test-data.md` with `references/factory-patterns.md` and
`references/faker-guide.md`.

## Boundaries

Can do: generate tests from specs and cases, add fixtures and conftest, parametrize,
markers, mocking, POM, stable locators, network mocking, pytest and pytest-playwright
configuration, Record Mode through the Playwright MCP.

Requires confirmation: changing production code to satisfy tests, adding dependencies,
navigating to URLs not provided for Record Mode, overriding project-level config.

Will not do: execute tests (the user runs `pytest`), modify CI/CD pipelines, approve
or merge changes.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Fixture not found | Scope or conftest location | Keep `conftest.py` in the test directory or a parent; check scope |
| Tests pass alone, fail together | Shared mutable state | Use function-scoped fixtures; avoid module/session scope for mutable data |
| Parametrize id collision | Duplicate ids | Pass unique `ids` |
| monkeypatch not persisting | Wrong target path | Patch where the object is used |
| Element not found or timeout | Selector too specific, dynamic content, overlay | Prefer role/test-id locators; `expect` with timeout; check overlays |
| API mock not applied | Route registered too late | Call `page.route` before `page.goto` |

## References

| Topic | File |
|---|---|
| Pytest fixtures, parametrize, conftest, async, mocking | `references/patterns.md` |
| Pytest assertion forms, exceptions, warnings | `references/assertions.md` |
| Pytest configuration | `references/config.md` |
| Pytest scopes, naming, isolation, coverage | `references/best-practices.md` |
| Playwright sync/async, fixtures, POM, network | `references/playwright-patterns.md` |
| pytest-playwright configuration | `references/playwright-config.md` |
| Playwright POM, locators, async, isolation | `references/playwright-best-practices.md` |
