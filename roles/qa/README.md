# specialist-qa

The QA/reviewer role of the specialist framework — spec-side test analysis (holes, missed criteria, corner cases), test design, case review, QA plans and diagrams, acceptance against the specs, live-stand acceptance and environment readiness, quality review with test-code review and regression scope, adversarial bug and security hunting, defect triage, run analysis with bug tickets, failing-test healing, Python/Playwright test writing with visual regression and test data, manual test design, NFR analysis, and API contract curation. Skills-only plugin; the guards ship with the full specialist bundle.

Generated from the repository's roles map (`scripts/roles.mjs`) — do not edit by
hand; rebuild with `node scripts/compliance.mjs --fix`.

## Skills

- `test-analysis`
- `spec-review`
- `stand-acceptance`
- `code-review`
- `bug-hunt`
- `defect-triage`
- `role-qa`
- `qa-analyze-test-run`
- `qa-failure-triage`
- `qa-test-healer`
- `qa-test-writer`
- `qa-manual-test-designer`
- `qa-nfr-analyst`
- `qa-api-contract-curator`
- `dispatch`
- `bootstrap`
- `scouts`
- `retro`
- `sh-contracts`
- `sh-traceability`
- `sh-tracker`
- `kb-index`
- `test-design`

## Install

```
/plugin marketplace add https://github.com/buga-man/specialist.git
/plugin install specialist-qa@specialist
```

Codex CLI — `codex plugin add specialist-qa@specialist`; OpenCode — point
`skills` array of `opencode.json` at this directory's `skills/`; skills only,
without the plugin — `bash scripts/copy-skills.sh <target> --role qa`.

A skills-only plugin: the guards (spec-gate, secrets-guard, vuln-guard, suite-gate,
edit-guard) ship with the full `specialist` bundle. Do not install it together with
the bundle — the skill names collide. Role switching mid-session is governed by the
`dispatch` skill.
