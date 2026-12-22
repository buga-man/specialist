# Environment readiness mode

Verify that the environment is ready before tests run — service health, database
connectivity, accounts, configuration, dependencies, tools, variables, ports, disk,
and network. Produces a readiness report with pass/fail per check and setup steps for
failures.

This is the environment-readiness sub-mode of the stand mode: the readiness report is chat-only and runs the
report core (report contract v2 — `review-code`'s `sh-contracts`'s `references/report-contract.md`)
with the stand-mode report skeleton.

## Checks performed

| Category | Checks |
|---|---|
| Service health | API endpoints responding (HTTP 2xx), health endpoints |
| Database | Connectivity, schema state, migrations applied |
| Accounts and credentials | Required test accounts exist; credentials valid |
| Configuration | Config files present and valid (JSON, YAML, .env) |
| Dependencies | Node.js, Python, Playwright browsers, package managers |
| Tools | git, npm/pnpm/yarn, docker, CLI tools available |
| Environment variables | Required variables set; .env validation |
| Ports, disk, network | Required ports free, space for artifacts, external reachability |

Service health patterns — `references/health-checks.md`; requirements by test type —
`references/dependency-matrix.md`; fill-in template —
`templates/env-readiness-template.md`.

## Workflow

1. **Identify scope** — project, test type (unit, API, E2E), or config path.
2. **Load the dependency matrix** — required tools per test type.
3. **Run checks** — health, connectivity, config validation, tool availability.
4. **Collect results** — pass, fail, or skip with details; document every skip reason.
5. **Report** — the readiness report below.
6. **Suggest fixes** — setup commands and steps; nothing is installed or changed
   without the user's confirmation.

## Output

The readiness report carries the report core (report contract v2 — `review-code`'s
`sh-contracts`'s `references/report-contract.md`): `## Summary` — the BLUF and totals
(Pass / Fail / Skip) → `## Findings` — per-check rows with status, details, and fix →
`## Verdict` — Ready / Not ready, with the failed-checks summary as the impact zone →
`## Next actions` — the setup steps when Not ready; when Ready,
`Next actions: none — proceed to the run`.

## Boundaries

Can do: check service health, config files, tool availability, environment variables,
and ports; produce the readiness report with actionable fix suggestions.

Requires confirmation: installing dependencies or modifying the system, creating
accounts or credentials, running migrations.

Will not do: execute tests, deploy or provision infrastructure, expose secrets in
reports. Seeding data after the DB check passes belongs to `test-code`'s test-data
mode; health endpoint specs are `qa-api-contract-curator`; ready-environment test code
belongs to `test-code`, `test-design`'s manual mode, and `qa-nfr-analyst`.

## Pitfalls

- A failing health check with a working service — verify the URL, auth, and timeout in
  config first.
- Port false positives — check 127.0.0.1 versus 0.0.0.0 binding.
- A noisy report — scope checks to the test type through the dependency matrix.
- A risky auto-fix — mark it manual and require user confirmation.

## References

| Topic | File |
|---|---|
| Service health check patterns | `references/health-checks.md` |
| Dependency matrix by test type | `references/dependency-matrix.md` |
| Environment readiness report template | `templates/env-readiness-template.md` |
