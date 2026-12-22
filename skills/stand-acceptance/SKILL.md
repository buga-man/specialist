---
name: stand-acceptance
description: Live acceptance on a project's local docker stand for what a local run cannot prove (a spec-review verdict of unverifiable) — evidence-backed PASS/FAIL lines, READY / NOT READY verdict, and exploratory charters — plus environment readiness before execution (services, databases, accounts, configuration, dependencies, tools, ports) with a pass/fail readiness report and setup steps. The login, token, service, browser, log/DB, and rebuild recipe lives in references/stand-recipe.md; the readiness checks live in references/environment-readiness.md. Use when checking a change on the running stand or verifying a test environment before a run.
---

# Acceptance on the stand (docker compose, project `<project>`)

Live acceptance of the implementation: the spec-review verdict "unverifiable —
check on a live environment" is verified here. The stand is a local docker
compose; the credentials, paths and container/service/DB names of the concrete
machine live in environment variables / personal settings — the plugin holds
none of them (placeholders `<...>`).

The **concrete recipe** — shell login and token minting, direct service calls,
browser checks, logs and DB, service rebuild, service tests — lives in
`references/stand-recipe.md`; read it when working the stand. This file is the
acceptance protocol: what counts as evidence and how the verdict is earned.

The skill is deliberately command- and project-specific (the stand of a concrete
project, Windows wrappers) — a conscious exception to the plugin's portability
rule; do not generalize it to other projects.

## The acceptance report

Chat-only, and it runs the report core — the report contract v2
(`code-review`, `references/report-contract.md`):

Report core: Summary / Findings / Verdict / Next actions.

Run `node scripts/check-report.mjs <report-path>` before handoff (exit 0 clean, 1 findings naming the heading).

- **Summary** — what stand and build were accepted, the totals (checks passed, failed,
  open), and the coverage line: what could not be checked is named with what is missing —
  an open item, never a silent PASS.
- **Findings** — each acceptance check is one line — **PASS / FAIL + evidence**: the
  command, URL, or artifact and what exactly was observed (output, status, row count,
  screenshot). "Works" without an observation is not a check.
- **Verdict** — **READY / NOT READY** over all lines: one FAIL on a criterion is NOT
  READY, unless the user explicitly accepted the risk — record that acceptance next to
  the line. **Local green is not stand acceptance**: a passing pytest (the recipe's
  service tests) or a green local build earns nothing here — only what was observed on
  the stand counts toward the verdict.
- **Next actions** — READY → merge is the user's call. A defect observed on the stand is
  not debugged here — it routes to root-cause (repro → red test → minimal fix); the
  report cites the observation and leaves the fixing to that pass. An open item goes
  back into the plan — never into silence.

## Environment readiness (a mode of this skill)

Before a run on a new or long-idle environment, verify it is ready — service health,
database connectivity, accounts, configuration, dependencies, tools, environment
variables, ports, disk, and network — and produce a pass/fail report with setup steps
for failures. The checks table, workflow, boundaries, and pitfalls live in
`references/environment-readiness.md`; service health patterns in
`references/health-checks.md`, requirements by test type in
`references/dependency-matrix.md`, and the fill-in template in
`templates/env-readiness-template.md`. The same report core applies: totals
(Pass / Fail / Skip), per-check rows with status, details, and fix, and
**Ready / Not ready** as the verdict. Nothing is installed or changed without the
user's confirmation; ready-environment test code belongs to `qa-test-writer`,
`qa-manual-test-designer`, and `qa-nfr-analyst`.

## Exploratory charters (a mode of this skill)

Scripted checks (the `stand`-graded rows of the cases artifact) prove what was written
down; a charter hunts what was not. The charter shape — mission / scope / time-box —
is the scouts charter (bug-hunt's numbers: 25–45 minutes on the stand). Explore within
it, logging every observation as a one-line note with the command/URL that produced
it. Findings land as PASS/FAIL + evidence lines like any other acceptance line; FAIL
routes to `defect-triage`, and the debrief's two lines (what the charter got right,
where the next one should aim) ride along — the next charter inherits the aim, not
just the findings.

---

Moved from a command skill (2026-11-06): personal paths and names replaced with `<placeholders>`.
The concrete recipe moved to `references/stand-recipe.md` (2026-12-02): the protocol
travels with every role install, the recipe is read at the stand.
