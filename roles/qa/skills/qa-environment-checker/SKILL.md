---
name: qa-environment-checker
description: Verify test-environment readiness before execution — services, databases, required accounts, configurations, dependencies, and tool availability. Use before a run or a suite on a new or long-idle environment.
---

# Environment checker

## Purpose

Verify that the test environment is ready for test execution. Checks service health, database connectivity, required accounts, configuration files, dependencies, and tool availability. Produces an environment readiness report with pass/fail per check, setup instructions for failures, and automated fix suggestions.

## Checks Performed

| Category | Checks |
|----------|--------|
| **Service health** | API endpoints responding (HTTP 2xx), health endpoints |
| **Database** | Connectivity, schema state, migrations applied |
| **Accounts/credentials** | Required test accounts exist; credentials valid |
| **Configuration** | Config files present and valid (JSON, YAML, .env) |
| **Dependencies** | Node.js, Python, Playwright browsers, npm/pnpm packages |
| **Tools** | git, npm/pnpm/yarn, docker, CLI tools available |
| **Environment variables** | .env validation; required vars set |
| **Port availability** | Required ports free (e.g., 3000, 5432, 8080) |
| **Disk space** | Sufficient space for test artifacts |
| **Network** | Connectivity to external services if needed |

See `references/health-checks.md` for service health patterns and `references/dependency-matrix.md` for dependency requirements by test type.

## Output Format

The readiness report carries the report core (report contract v2 — mirrored in
`references/report-contract.md` of this skill): `## Summary` (the BLUF + totals),
`## Findings` (the per-check rows, Pass / Fail / Skip), `## Verdict` (the checker's
scale: Ready / Not ready), the failed-checks summary as the impact zone, and
`## Next actions` — the setup steps **are** the next actions when the verdict is
Not ready; when Ready, `Next actions: none — proceed to the run`.

Report core: Summary / Findings / Verdict / Next actions.

### Environment Readiness Report Template

```markdown
# Environment Readiness Report

**Generated:** [timestamp]
**Target:** [project/env name]

## Summary
[BLUF: what was checked (scope, test type, environment) and how it came out — one line.]
| Status | Count |
|--------|-------|
| Pass   | X     |
| Fail   | Y     |
| Skip   | Z     |

## Findings

### [Category]: [Check name]
- **Status:** Pass / Fail / Skip
- **Details:** [output or error message]
- **Fix (if failed):** [setup instructions or command]
- **Auto-fix available:** Yes / No

## Verdict
**Overall:** Ready / Not ready

## Failed Checks Summary
1. [Check] — [Brief fix]
2. [Check] — [Brief fix]

## Next actions
[Setup instructions for the failed checks — step-by-step, commands included.
When every check passed: `Next actions: none — proceed to the run.`]

## References
- Health checks: references/health-checks.md
- Dependency matrix: references/dependency-matrix.md
```

## Workflow

1. **Identify scope** — User specifies project, test type (E2E, API, unit), or config path
2. **Load dependency matrix** — Use `references/dependency-matrix.md` for required tools per test type
3. **Run checks** — Execute health checks, connectivity tests, config validation
4. **Collect results** — Pass/fail per check with details
5. **Generate report** — Structured output per template
6. **Provide fix suggestions** — Setup instructions, commands, or automated fix scripts for failures

## Integration with Other Skills

| Need | Skill | Usage |
|------|-------|-------|
| Run tests after env ready | qa-pytest-writer, qa-playwright-py-writer | Environment checker runs first |
| API contract for health | qa-api-contract-curator | Health endpoint specs |
| Test data setup | qa-data-factory | Seed data after DB check passes |

## Scope

Can do: check service health, config files, tool availability, env vars, ports;
produce the readiness report with fix suggestions. Requires confirmation:
installing dependencies or modifying the system (suggest only), creating
accounts or credentials, running migrations. Will not do: execute actual tests
(only verify the environment), deploy or provision infrastructure, expose
secrets in reports. Seeding the data after the DB check passes is
`qa-data-factory`.

## References

| Topic | File |
|-------|------|
| Service health check patterns | `references/health-checks.md` |
| Dependency matrix by test type | `references/dependency-matrix.md` |

## Quality Checklist

- [ ] All relevant checks run per test type (see dependency-matrix)
- [ ] Report includes pass/fail and fix suggestions for failures
- [ ] Setup instructions are actionable (commands, steps)
- [ ] Skip reason documented when check skipped

## Troubleshooting

| Symptom | Likely Cause | Fix |
|---------|--------------|-----|
| Health check fails but service works | Wrong URL, auth, or timeout | Verify health endpoint in config; check health-checks.md |
| Dependency check reports missing | Wrong version or path | Update dependency-matrix for project stack |
| Config validation fails | Schema mismatch | Compare expected vs actual schema; document in report |
| Port check false positive | Process bound to different interface | Check 127.0.0.1 vs 0.0.0.0; document in health-checks |
| Report too noisy | Too many checks | Scope to test type; use dependency-matrix to filter |
| Auto-fix suggested but risky | Modifies system state | Mark as manual; require user confirmation |
