# specialist-writer

The writer role of the specialist framework — after the implementation lands: the as-built delivery report (what each feature added, the impact it carries) with test cases derived from the implemented logic, the docs audit and the end-user manual, corpus hygiene sweeps, and the traceability audit. The delivery report feeds the spec audit; acceptance stays with qa. Skills-only plugin; the guards ship with the full specialist bundle.

Generated from the repository's roles map (`scripts/roles.mjs`) — do not edit by
hand; rebuild with `node scripts/compliance.mjs --fix`.

## Skills

- `delivery-report`
- `tech-writer`
- `docs-sanity`
- `trace-audit`
- `role-writer`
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
/plugin install specialist-writer@specialist
```

Codex CLI — `codex plugin add specialist-writer@specialist`; OpenCode — point
`skills` array of `opencode.json` at this directory's `skills/`; skills only,
without the plugin — `bash scripts/copy-skills.sh <target> --role writer`.

A skills-only plugin: the guards (spec-gate, secrets-guard, vuln-guard, suite-gate,
edit-guard) ship with the full `specialist` bundle. Do not install it together with
the bundle — the skill names collide. Role switching mid-session is governed by the
`dispatch` skill.
