# specialist-architect

The architect role of the specialist framework — the business spec to system truth: implementation specs (repositories, contracts, blast radius), per-repository specs, decision records for what outlives the feature, feasibility prototyping for the forks analysis cannot settle, design-conformance review, and API contract formalization into OpenAPI (api-contracts). The business spec binds the architect; the system and repo specs bind dev; the plan is its argument. Skills-only plugin; the guards ship with the full specialist bundle.

Generated from the repository's roles map (`scripts/roles.mjs`) — do not edit by
hand; rebuild with `node scripts/compliance.mjs --fix`.

## Skills

- `system-thinking`
- `arch-prototyping`
- `decompositor`
- `arch-review`
- `api-contracts`
- `dispatch`
- `decision-record`
- `bootstrap`
- `scouts`
- `retro`
- `sh-contracts`
- `kb-index`
- `test-design`
- `kb-weave`

## Install

```
/plugin marketplace add https://github.com/buga-man/specialist.git
/plugin install specialist-architect@specialist
```

Codex CLI — `codex plugin add specialist-architect@specialist`; OpenCode — point
`skills` array of `opencode.json` at this directory's `skills/`; skills only,
without the plugin — `bash scripts/copy-skills.sh <target> --role architect`.

A skills-only plugin: the guards (spec-gate, secrets-guard, vuln-guard, suite-gate,
edit-guard) ship with the full `specialist` bundle. Do not install it together with
the bundle — the skill names collide. Role switching mid-session is governed by the
`dispatch` skill.
