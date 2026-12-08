# specialist-qa

The QA/reviewer role of the specialist framework — spec-side test analysis (holes, missed criteria, corner cases), test design, acceptance against the specs, live-stand acceptance, quality review, adversarial bug and security hunting, defect triage. Skills-only plugin; the guards ship with the full specialist bundle.

Generated from the repository's roles map (`scripts/roles.mjs`) — do not edit by
hand; rebuild with `node scripts/compliance.mjs --fix`.

## Skills

- `test-analysis`
- `test-design`
- `spec-review`
- `stand-acceptance`
- `code-review`
- `bug-hunt`
- `defect-triage`
- `role-qa`
- `qa-analyze-test-run`
- `qa-test-run-triage`
- `qa-fail-cluster`
- `qa-update-ba-open-questions`
- `qa-record-ba-answer`
- `qa-requirements-verification`
- `qa-failure-triage`
- `qa-playwright-py-writer`
- `qa-pytest-writer`
- `qa-data-factory`
- `qa-diagram-generator`
- `qa-flaky-detector`
- `qa-test-healer`
- `qa-test-reviewer`
- `qa-accessibility-test-writer`
- `qa-security-test-writer`
- `qa-visual-regression-writer`
- `qa-manual-test-designer`
- `qa-testcase-from-ui`
- `qa-browser-data-collector`
- `qa-changelog-analyzer`
- `qa-nfr-analyst`
- `qa-plan-creator`
- `qa-environment-checker`
- `qa-bug-ticket-creator`
- `qa-review-artifact`
- `qa-review-autotest-code`
- `qa-review-br-spec`
- `qa-verify-requirements`
- `qa-api-contract-curator`
- `playwright-cli`
- `qa-check-tc`
- `dispatch`
- `bootstrap`
- `scouts`
- `retro`
- `sh-traceability`
- `sh-tracker`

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
