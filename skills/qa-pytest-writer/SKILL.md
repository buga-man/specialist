---
name: qa-pytest-writer
description: Generate pytest unit and integration tests for Python — fixtures, parametrize, markers, and conftest patterns, from test-case specifications or code. Use when Python test code is wanted; browser E2E automation belongs to qa-playwright-py-writer.
---

# Pytest test writer

## Purpose

Write pytest unit and integration tests from test case specifications. Transform structured test cases (from qa-manual-test-designer, qa-testcase-from-ui, or specs) into executable pytest code with fixtures, parametrization, markers, and conftest patterns.

## Key Features

| Feature | Description |
| ------- | ----------- |
| **Fixtures** | Scope: function, class, module, session; autouse, yield for teardown |
| **@pytest.mark.parametrize** | Data-driven tests with multiple input/output sets |
| **Markers** | skip, skipif, xfail, custom markers for categorization |
| **conftest.py** | Shared fixtures across test modules/directories |
| **Plugin ecosystem** | pytest-cov, pytest-xdist, pytest-asyncio, pytest-html, pytest-factoryboy |
| **Assertion introspection** | Rich failure output; plain `assert` statements |

## Workflow

1. **Read test cases** — From specs, requirements, or manual test designs
2. **Analyze Python code** — Inspect module under test: functions, classes, dependencies
3. **Generate test files** — Produce `test_{module}.py` with test functions
4. **Add fixtures/conftest** — Shared setup, teardown, parametrization
5. **Run** — User runs `pytest` to execute tests

## Context7 MCP

Optional — for current pytest documentation when fixture/parametrize syntax or
plugin APIs need verification. Without it, work from the installed pytest
documentation; never block on the MCP.

## Key Patterns

| Pattern | Usage |
| ------- | ----- |
| `test_` prefix | Test functions: `def test_something():` |
| `assert` | Plain assertions; no special API needed |
| Fixtures | `def fixture_name():` with scope, autouse, yield |
| `@pytest.mark.parametrize` | Data-driven tests |
| Markers | `@pytest.mark.skip`, `@pytest.mark.skipif`, `@pytest.mark.xfail` |
| conftest.py | Shared fixtures in package/directory |
| monkeypatch | Built-in for patching attributes/env |
| tmp_path | Built-in temporary directory fixture |
| unittest.mock | `patch`, `MagicMock` for mocking |

## Mocking

| Approach | Use Case |
| -------- | -------- |
| **unittest.mock.patch** | Patch modules, classes, functions |
| **unittest.mock.MagicMock** | Create mock objects with configurable behavior |
| **pytest-mock (mocker)** | `mocker` fixture wraps patch; cleaner syntax |
| **monkeypatch** | Built-in; patch attributes, env vars, sys.path |

## Configuration

- **pytest.ini** — Legacy config (markers, addopts, testpaths)
- **pyproject.toml** — Modern config under `[tool.pytest.ini_options]`
- **conftest.py** — Fixtures, hooks, plugin config

See `references/config.md` for configuration patterns.

## Plugin Recommendations

| Plugin | Purpose |
| ------ | ------- |
| pytest-cov | Code coverage reporting |
| pytest-xdist | Parallel test execution |
| pytest-asyncio | Async test support |
| pytest-html | HTML test reports |
| pytest-factoryboy | Factory fixtures for models |

The test-data strategy and the seeded factories — `qa-data-factory`; this skill
consumes the fixtures.

## File Naming

- `test_{module}.py` — Preferred (e.g., `test_calculator.py`)
- Place in `tests/` or colocated with source per project convention

## Scope

Can do: generate the tests from the specs, add fixtures and conftest, parametrize,
markers, mocking, pytest config. Requires confirmation: changing production code to
satisfy tests; tests for requirements not in the source documents; overriding
project-level pytest config. Will not do: execute tests (user runs `pytest`),
Python browser E2E (`qa-playwright-py-writer`), modify CI/CD pipelines.

## References

- `references/patterns.md` — Fixtures, parametrize, conftest, async testing, mocking
- `references/assertions.md` — Assertion patterns: comparison, exceptions, warnings, approximate
- `references/config.md` — pyproject.toml, pytest.ini, conftest.py, markers, plugins
- `references/best-practices.md` — Fixture scope, naming, organization, test isolation, coverage

## Quality Checklist

- [ ] Tests match test case steps and expected results
- [ ] Fixtures are properly scoped (function vs session)
- [ ] Assertions are specific (avoid only truthiness where value matters)
- [ ] Teardown via yield in fixtures where resources need cleanup
- [ ] No hardcoded secrets or sensitive data
- [ ] Coverage targets considered if specified in requirements

## Troubleshooting

| Symptom | Likely Cause | Fix |
| ------- | ------------ | --- |
| Fixture not found | Scope or conftest location | Ensure conftest.py in same dir or parent; check fixture scope |
| Parametrize id collision | Duplicate ids | Use `ids` parameter for unique test names |
| Tests pass individually, fail together | Shared mutable state | Use function-scoped fixtures; avoid module/session for mutable data |
| monkeypatch not persisting | Wrong target path | Patch where object is used (e.g., `mymodule.func` not `builtins.func`) |
| Async tests fail | Missing pytest-asyncio | Add `@pytest.mark.asyncio`; install pytest-asyncio |
| Coverage not collected | Plugin not configured | Add pytest-cov; run `pytest --cov=src` |
| Import errors in tests | Path/sys.path | Add `conftest.py` with `sys.path` or use `pyproject.toml` pythonpath |
