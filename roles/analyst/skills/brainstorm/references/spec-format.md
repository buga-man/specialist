# The business-spec format

The template brainstorm writes, verbatim as its SKILL.md carried it. Read at write
time; the invariants that survive every edit live in the SKILL.md's Rules.

```markdown
---
id: <topic>                # unique artifact id — follow the sibling docs' convention
parent: <id>               # upstream artifact if this spec refines one; else omit
children: []               # downstream specs — appended by system-thinking / decompositor
related: []                # potential links to other specs (other chains or sibling specs): <id> — informational, never a dependency
status: draft              # draft / approved
last-updated: YYYY-MM-DD
---

# <Topic> — business specification

- Date: YYYY-MM-DD
- Status: draft / approved
- Source: <link or reference to the original task>
- Related specs: <link> — <why they may connect> (optional — potential connections, never dependencies)
- Slug: <topic> — every downstream artifact of this feature lives in the chain folder
  docs/chains/YYYY-MM-DD-<topic>/ (spec.md, system.md, repos/<repo>.md,
  plans/<repo>.md, reports/, tests/); the legacy flat layout uses
  YYYY-MM-DD-<topic>[-implementation|-<repo>|-review] in docs/specs/ and
  YYYY-MM-DD-<topic>-<repo> in docs/plans/

## 1. Business summary
The problem, the desired outcome, and the value, in business prose. A reader
outside the project must understand what and why from this section alone.
**Value hypothesis:** If <X>, then <Y>, because <Z>.
**Cost of inaction:** what is lost if the work is not done.
**Alternatives:** at least two, including "do nothing":
- <alternative 1>
- Do nothing — <what happens if we do not act>

## 2. Scope
- In scope: ...
- Out of scope: ... (explicit, to prevent scope creep)
- Assumptions: the defaults chosen where the input was silent — one line each, reviewable.
- Constraints & dependencies: deadlines, compliance, other teams, budgets — the outer limits the work must respect.

## 3. System context (as-is)
The present system behind the spec — actors, business flows, data the business owns,
integrations, constraints — each row cited (`[found]` with a source, `[assumption: why]`
for inference, `[ambiguous]` stays visible). Shallow here (brainstorm's recon); deepened
by `system-analysis` when the spec bets on the present system. As-is only —
repositories, contracts, and change placement are the implementation spec's business.

## 4. Acceptance criteria
Numbered, verifiable statements; a business person can check each one.
Mark every criterion's source: [request], [docs], [answer #N].
Mark each must (the feature fails without it) or should (valuable, negotiable) — plans and reviews lean on the difference.
The markers and labels are bilingual — must is `(must)`/`(обязательно)`, the should class is `(should)`/`(желательно)`/`(опционально)`/`(необязательно)`, `Проверка:` is `Verify:`, `Недопустимо:` is `Must-not:` (the gates read them all; a should-class marker never reads as must).
Shape each criterion with an EARS pattern (references/ears-patterns.md) — a fixed stem:
"When <trigger>, the system shall …" / "While <state>, …" / "If <condition>, … shall not …"
/ a plain always-true property — so a fresh agent parses it without guessing.
Every must criterion carries a `Verify:` — the command that decides it, or an honest
manual check. spec-review runs or inspects exactly that, so the verdict is evidence,
not impression.
1. <EARS-shaped statement> (must) — Verify: <exact command → expected result, or "manual — <who observes what>">
2. ... (should)

## 5. Business cases
Only cases that are genuinely distinct (happy path + key alternatives and failures),
each as an actor → action → outcome sequence. Each case carries a priority tier —
P1 what the value stands on, P2 the important alternatives, P3 the rest — and the
P1 tier alone is a shippable slice: had nothing else landed, the feature would
still be worth merging. Priorities are the plan's slicing order.

### Case: <name> (P1)
1. ...

## 6. Success metrics
How the outcome is measured after release. Every metric names its owner and its
data source; a metric without an owner and a data source is `TBD`, not a metric.
| Metric | Baseline | Target | When measured | Metric owner | Data source |
|---|---|---|---|---|---|
| <metric> | <baseline> | <target> | <when> | <owner, or TBD — needs validation via <how>> | <source, or TBD — needs validation via <how>> |

## 7. Glossary
Only when domain terms appear in the criteria: term → definition a reader outside the
project can use; only concepts unique to this context (a general programming concept
belongs nowhere); rejected synonyms under `Avoid:` at the naming boundaries; written
inline as terms resolve, never in a burst at the end — a glossary is not a running spec.
A criterion built on an undefined term is unverifiable, however well shaped.

## 8. Open questions
| # | Question | Working assumption | Risk if the assumption is wrong | Blocking |

Blocking = yes means downstream skills must not start before it resolves —
"one coherent picture" is enforced here. More than three blocking rows: the picture
is not one yet — resolve or split with the user (check-criteria flags it).

## 9. Decisions and rationale
Key business decisions made during brainstorming and why alternatives were rejected.

## 10. Amendments
Append-only log of approved changes to this spec (a spec may change — never silently):
- YYYY-MM-DD: <what and why> (approved by <user>, source: <task or ruling>)
A change request against an approved spec is classified by impact before it lands:
wording only → apply as an amendment; touches an acceptance criterion → the user
re-confirms the criterion — never edited silently; contradicts a recorded decision →
a conflict, raised and decided, not resolved in place. While the spec sits with an
external reviewer, it freezes — changes land after the verdict, so the text under
review stays the text that was reviewed.
```
