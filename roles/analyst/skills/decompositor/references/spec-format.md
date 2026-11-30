# The repo-spec format

The template decompositor writes, verbatim as its SKILL.md carried it. Read at write
time; the invariants that survive every edit live in the SKILL.md's Rules.

```markdown
---
id: <topic>-<repo>         # unique artifact id — follow the sibling docs' convention
parent: <system-spec-id>   # for a multi-page system spec: the package README's id
children: []               # plans — appended by implementation-plan
depends-on: []             # sibling specs this one waits for: <id>#<section> — each with a one-line reason
status: draft              # draft / approved
last-updated: YYYY-MM-DD
---

# <Topic> — <repo-name> implementation spec

- Date: YYYY-MM-DD
- Status: draft / approved
- Business spec: <link> · System spec: <link>
- Repository: <name>
- Ambiguity policy: what the implementer does on an ambiguity the specs do not cover —
  halt and ask (the default), or skip and report; silence is not an option

## 1. Role in the feature
What this repo contributes and receives; existing modules and patterns
this builds on (referenced, not guessed).
Business criteria covered: which business-spec acceptance criteria this
repo's changes serve — the semantic traceability spec-review verifies against.

## 2. Changes
Per change: what and why (source: [system spec §N] / [found] / [assumption: why] / [answer #N]),
where — file paths and modules to add or modify, and the pattern to follow.
Each change is reuse / extend / new; `new` carries its `searched:` evidence.
Short illustrative snippets where they pin down intent.
A change serving a business criterion carries `Verify:` (command → expected, or "manual — what is observed").
UI changes carry an elements table (element | type | visible when | label | behavior).

## 3. Repo-side contracts
Each contract from the system spec as seen from this repo: what it
implements or consumes, key semantics.

## 4. Tests
What to test and how this repo tests (frameworks, locations, conventions).

## 5. Order and dependencies
Which other repos' changes this waits for; what waits for this repo.

## 6. Open questions
| # | Question | Working assumption | Risk if wrong | Blocking |

## 7. Decisions and rationale

## 8. Amendments
Append-only log of approved changes to this spec (a spec may change — never silently):
- YYYY-MM-DD: <what and why> (approved by <user>, source: <task or ruling>)
```
