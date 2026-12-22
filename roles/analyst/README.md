# specialist-analyst

The analyst role of the specialist framework — a project idea to a brief and docs-only workspace (project-brief), requirements intake from documents and correspondence (requirements-intake), a business goal to ranked product initiatives, the roadmap and observable-product improvement candidates (product-discovery), a raw task to a business spec and the as-is system picture or an evidence-backed process map (brainstorm, system-analysis), research synthesis and journey maps (research-synthesis), readiness checks before handoff and business sign-off checklists (readiness-check), decision and assumption logs (decision-log), the product glossary (product-glossary), the value loop after release and portfolio reviews with the measurement calendar (value-review), launch plans (launch-plan), business cases (business-case), stakeholder updates (stakeholder-update), product-layer federation (product-index), and the knowledge index that keeps the project's documentation navigable. Skills-only plugin; the guards ship with the full specialist bundle.

Generated from the repository's roles map (`scripts/roles.mjs`) — do not edit by
hand; rebuild with `node scripts/compliance.mjs --fix`.

## Skills

- `project-brief`
- `requirements-intake`
- `product-discovery`
- `brainstorm`
- `system-analysis`
- `research-synthesis`
- `readiness-check`
- `decision-log`
- `product-glossary`
- `value-review`
- `launch-plan`
- `business-case`
- `stakeholder-update`
- `product-index`
- `role-analyst`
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
/plugin install specialist-analyst@specialist
```

Codex CLI — `codex plugin add specialist-analyst@specialist`; OpenCode — point
`skills` array of `opencode.json` at this directory's `skills/`; skills only,
without the plugin — `bash scripts/copy-skills.sh <target> --role analyst`.

A skills-only plugin: the guards (spec-gate, secrets-guard, vuln-guard, suite-gate,
edit-guard) ship with the full `specialist` bundle. Do not install it together with
the bundle — the skill names collide. Role switching mid-session is governed by the
`dispatch` skill.
