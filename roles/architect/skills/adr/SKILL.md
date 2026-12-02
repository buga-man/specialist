---
name: adr
description: Record an architecture decision that must outlive the feature as an ADR in docs/decisions/ — offered only when the change is hard to reverse, surprising without context, and a real trade-off. Use when a spec decision should survive the feature, when implementation escalates a design ruling mid-build, or when the user asks to record, promote, or supersede a decision.
---

# ADR — decisions that outlive the feature

A feature spec holds its own decision records (its Decisions section). A decision that
outlives the feature — a public contract, a schema, a framework choice, a deliberate
deviation others will try to "fix" — graduates into the decision corpus:
`docs/decisions/NNNN-<slug>.md` with a `README.md` index. This corpus is the one place
a fresh session, a reviewer, or arch-review reads architecture memory from.

## The offer rule — all three or no ADR

Offer an ADR only when **all three** hold; otherwise the spec's own decision record is
enough:

1. **Hard to reverse** — outward consumers, migrations, removals of existing behavior;
   a shape others now build against (an outbox table other systems subscribe to) counts.
2. **Surprising without context** — a competent reader would want to change it back.
3. **A real trade-off** — a competitive alternative was rejected for a named reason.

A record without compared alternatives is a default, not a decision — weigh the
alternatives before writing. The spec's record already carries them → promote it
(restated into the template's sections, nothing invented); it does not → build the
comparison first.

## Consent

- Ask before initializing `docs/decisions/` — the corpus is opt-in per project.
- Ask before writing each ADR — one line naming the decision; the user's "yes" admits
  it. A decision record without the user's decision behind it is fiction.

## Flow

1. Name the decision in one sentence; check the offer rule.
2. Read the index for a decision this one extends or supersedes — the corpus is
   append-only, supersession is a new record pointing back.
3. Write `docs/decisions/NNNN-<slug>.md` per the format reference (see Format below);
   append a row to the index. Numbers go in write order and never reuse.
4. Cross-link: the ADR's Spec line names the section or report it graduated from; a
   spec's decision record gains the ADR link in return — the spec's `decisions:`
   frontmatter lists the ADR id (check-corpus walks the link both ways) — but only
   where the source's owning discipline allows the edit (a spec — yes; an executor's
   report — never: the ADR's Spec line alone carries that pointer).
5. Run `node "<skill-dir>/scripts/check-corpus.mjs"` after writing — the corpus's
   internal consistency is mechanical: index ↔ files, supersession targets, number
   order, the two-way `decisions:` links; fix what it names before handing the
   corpus on.

## Intake — where candidates come from

- **Spec records the feature outgrew** — the Decisions section flags hard-to-reverse
  entries; promote them when the feature ships: restate the record into the template's
  sections (the rejected alternatives become Alternatives rows; nothing is invented).
- **arch-review's promotion list** — its post-build walk names the spec's hard-to-reverse
  records that still lack their ADR; graduate them under the same restatement rule.
- **Implementation rulings** — dev hit a fork the specs did not decide, chose a path,
  and reported `decision — why — what it costs if wrong`. Grade it against the offer
  rule: holds → ADR; holds not → the ruling stays in the executor's report and the
  spec's Amendments log records the deviation. A ruling that dies with the merge was a
  decision made in secret.

## Format

The full template — the ADR skeleton, the quality bar, and the index shape — lives in
`references/adr-format.md`; read it at write time.

## Lifecycle — append-only

`proposed` → `accepted` (the user decides) → `superseded by ADR-MMMM` — a new record
that references the old one and names why the trade-off flipped; the old file keeps its
place in history, never edited away. `deprecated` when the decision stops mattering and
nothing replaces it.

## Boundaries

- **Can do autonomously** — read the corpus, grade a ruling against the offer rule,
  draft a record for review.
- **Requires confirmation** — initializing the corpus; writing, accepting, or
  superseding a record (each is a user-approved decision).
- **Will not do** — feature-scoped decisions (the spec's own decision section owns
  them); code changes (spec-implementation edits, arch-review reports, this skill
  records); reversing a decision in place (supersession only).

## Next

`arch-review` checks plans and branches against this corpus — and names, in its
post-build walk, the spec's hard-to-reverse records that still lack their record here
(the promotion list); a fresh session starts here when architectural context is missing.
