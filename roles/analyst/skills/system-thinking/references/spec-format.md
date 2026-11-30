# The system-spec format

The template system-thinking writes, verbatim as its SKILL.md carried it. Read at
write time; the invariants that survive every edit live in the SKILL.md's Rules.

```markdown
---
id: <topic>                # unique artifact id — follow the sibling docs' convention
parent: <business-spec-id>
children: []               # repo specs — appended by decompositor
depends-on: []             # lateral needs: <sibling-id>#<section> — each with a one-line reason in prose
status: draft              # draft / approved
last-updated: YYYY-MM-DD
---

# <Topic> — implementation specification

- Date: YYYY-MM-DD
- Status: draft / approved
- Business spec: <link>
- Repositories affected: <list>

## 1. System view
How the change maps onto the system: the repos and subsystems involved and why.
A diagram of interactions, before → after where helpful.

## 2. Changes by repository
### <repo-name>
- <change> — what changes and why, traced to its source: [spec] / [found] / [assumption: why] / [answer #N]

## 3. Contracts
Contracts crossing repo boundaries (API endpoints, events, schemas) — meaning, not code.
Each contract is complete or visibly incomplete — a gap in it is an unmade decision
that resurfaces in implementation as the dev role's guess:
- <contract>: parties, purpose, key semantics
- Fields/parameters: name, type, meaning (or a schema reference) — every one named
- Example pair: one request and one successful response, minimal
- Error table: the failure outcomes (code/status/event) and what each means
- Limits: pagination, rate, payload size — or an explicit "no limits"
- Compatibility: what breaks for existing consumers, migration notes; a change to an
  existing contract is classified **breaking** (some consumer breaks — a migration
  plan and the user's decision are mandatory) or **additive** (existing consumers
  unaffected)
- Verified by: the repository that owns the contract test — a contract nobody tests is a wish, not a contract

## 4. Data migration and rollback
- Migration per repo: what changes for stored data, in which order, over which compatibility window.
- Rollback: what reverts what (flag / revert / migration-down) and what is irreversible — irreversibility is part of the approval discussion, never a footnote.

## 5. Impact and risks
- Behavior changes visible to users or consumers — each listed explicitly with its approved decision
- Blast radius: what else depends on the changed pieces
- Observability and operations: what must be visible when this misbehaves — logs, metrics, alerts
- Security and permissions: what the change grants, exposes, or tightens

## 6. Open questions
| # | Question | Working assumption | Risk if wrong | Blocking |

## 7. Decisions and rationale
Architectural decisions — each discussed with the user — recorded as decision records in
a fixed shape: **context → decision → alternatives rejected (with the reason each lost)
→ consequences**. A decision without compared alternatives is not a decision but a
default; it earns its record only when the comparison exists.
Decisions that are hard to reverse (public contracts, schemas, migrations, removals of
existing behavior) are listed as a separate sub-list, each with the date, the rejected
reversible alternative, and the revert cost: these outlive the feature, and every
downstream skill — and tech-writer's audit — reads them first.
Records are **append-only**: a superseded decision is never edited away — a new record
is appended, referencing the one it replaces and naming why; the history of decisions is
itself architecture memory. A record may be one paragraph — the value is that the
decision and its reason exist, not its length. Two qualifications earn a record even
with no alternative weighed: **deliberate deviations** from the obvious path (the record
stops the next reader from "fixing" the deliberate — and names the simpler alternative
it beat and why that fails; no alternative named, not justified) and **constraints not
visible in the code** (a license window, a residency rule).

## 8. Amendments
Append-only log of approved changes to this spec (a spec may change — never silently):
- YYYY-MM-DD: <what and why> (approved by <user>, source: <task or ruling>)
- An amendment changing an existing contract or public interface carries its
  blast-radius class — breaking / additive — and a breaking one names its migration
  plan; the class is part of the record, not of the conversation
```
