# The ADR format

The template adr writes, verbatim as its SKILL.md carried it. Read at write time; the
invariants that survive every edit live in the SKILL.md's Rules.

````markdown
# ADR-NNNN: <title in one line>

- Date: YYYY-MM-DD   (the record's write date; the decision's own date, when it
  differs, is named in the Context or the Deciders line)
- Status: proposed | accepted | superseded by ADR-MMMM | deprecated
- Deciders: <who approved — the user; who drafted>
- Spec: <spec id and section this graduates from, or the executor report a mid-build
  ruling came from>

## Context

Two to five sentences: the forces at play and why a decision was needed now.
Longer than five — the decision is not understood yet; go back before writing.

## Decision

One to three sentences, active voice: "We will X." A reader six months from now
repeats the decision from this section alone.

## Alternatives considered

Per alternative, one row each: **<option>** — pros / cons / why it lost.
A missing alternative means the offer rule's third question fails.

## Consequences

- Positive: what becomes easier or possible.
- Negative: what this costs, what gets harder.
- Risks: what breaks if the decision is wrong, and the early signal to watch.
````

Quality bar: readable in two minutes; a context longer than five sentences fails the
bar; "we just picked it" without a rejected alternative is a default, not a record —
it does not pass review.

Numbers are assigned in write order (NNNN starts at 0001) and never reuse — an
abandoned draft's number stays burned. A record whose decision predates the corpus
carries the decision date in Context or Deciders, the write date in the Date line.

The index (`docs/decisions/README.md`) is one table — `| ADR | Title | Status | Date |`,
newest last. The corpus is append-only: supersession appends a new ADR and flips the
old row's Status; no file is ever deleted or rewritten.
