# The initiative format

One file per initiative: `docs/product/YYYY-MM-DD-<initiative>.md`. The content
is written in the team's working language; the section order is fixed. The
initiative is **not a spec** — no acceptance criteria, no `Verify:`, no file
paths, no API, no architecture.

```markdown
---
id: YYYY-MM-DD-<initiative>
status: draft
last-updated: YYYY-MM-DD
---

# <Initiative name>

## One-pager — the decision requested
- **Problem and whose it is:** <one or two sentences, the affected actor>
- **Value hypothesis:** if <X>, then <Y>, because <Z>
- **Cost of inaction:** <what is lost if we do not do it>
- **Alternatives:** <option A>; <option B>; do nothing — <what happens>
- **Estimate:** impact <a> × confidence <b> ÷ effort <c> = <score>
  — an estimate, source: [answer #N] or [assumption: why]
- **What we ask from the business:** <decision / data / access, and from whom>

## Problem
<The problem, for whom, the evidence — [answer #N], [docs: path], or
[assumption: why].>

## Value hypothesis
If <X>, then <Y>, because <Z>.

## Affected actors
- <actor> — <how the initiative touches them>

## Estimate
- Impact: <number> — estimate, source: <...>
- Confidence: <number> — estimate, source: <...>
- Effort: <number> — estimate, source: <...>
- Score: impact × confidence ÷ effort = <score>

## Alternatives
- <alternative 1> — <why it loses or wins against this one>
- <alternative 2>
- Do nothing — <the consequence of not acting>

## Risk that the value does not materialize
<What would make the hypothesis false, and how we would notice.>

## Why now
<The trigger, window, or dependency that makes this timely.>

## Consciously not doing
<What this initiative leaves out on purpose, and why.>

## Open questions
| # | Question | Working assumption |
|---|---|---|
```

The one-pager is self-contained: a reader outside the project can copy that block
into a Confluence page, a Notion page, or a slide without rewriting it. There is
no separate one-pager file.

## Handoff to brainstorm

The selected initiative stays a file. The handoff is the file path plus a raw
task in the user's words; `brainstorm` reads the initiative as an input
artifact and turns it into a business spec. Never hand off through chat memory.
