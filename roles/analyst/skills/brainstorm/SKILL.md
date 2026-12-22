---
name: brainstorm
description: Turn a raw task or feature request into a business specification before planning or implementation — research the request and system, ask up to 10 questions per round (two rounds at most), then write the spec with acceptance criteria and business cases. No code, only business meaning and verifiable criteria. Not for bug reports — root-cause owns those.
---

# Business brainstorm

Turn a raw task into a **business specification** — the foundation for all further work
(hardening, planning, implementation). Tasks arrive as a few lines that hide most of
the real requirements; this process surfaces them.

The spec answers **what and why**. It never answers how at the code level.

## Flow

```
1 read the request → 2 study docs → 3 recon the system → 4 ask the frontier (≤10, batched)
→ 5 process answers — gaps left? one refine round → 6 one coherent picture → write the spec
```

Move through the stages in order. **Facts are yours to find** — recon, docs, scouts; **decisions are the user's** — never ask the human what you can find out yourself.

## 1. Read the request

- Restate it in one sentence: desired outcome, for whom, why it matters — what you cannot fill in is your first list of gaps.
- Separate what is explicitly given from what is implied or missing.

## 2. Study the documentation

- Documentation may live in a separate docs repo or scattered across code repos — locate it first; ask for links only if you cannot find it.
- Collect: what the system already does in the affected area, where the new logic will fit, how similar features are described and accepted (terms, conventions, existing criteria).
- A large or scattered corpus makes this stage a scout candidate (see Scouts).

## 3. Recon the system

- Explore the code just enough to map existing capabilities and integration points:
  subsystems, responsibilities, the flows the change touches. Reconnaissance, not
  design — contracts, blast radius, and change placement are system-thinking's job.
- Record findings as citable facts: "the system already does X in subsystem Y".
- Several subsystems to map split cleanly into scout missions (see Scouts).
- Load-bearing claims about today's behavior are `system-analysis`'s material — this
  stage stays reconnaissance; the deep as-is pass runs there when the spec bets on the
  present system.

## Scouts — parallel recon (stages 2–3)

Stages 2 and 3 are independent research areas (a separate docs repo, several
subsystems) — a large surface dispatches the `scouts` skill (grant first; no grant —
sequential, same report contract). Missions are the docs corpus or one
subsystem/flow, never "look at the repo"; the report contract is citable facts with
`file:line`, ready to become spec sources, uncertainties as a separate list. Scout
findings stay hypotheses until re-verified here before they feed a criterion or a
question.

## 4. Ask the human

- **Ask the whole frontier.** Recompute it at the start of each round: every question
  whose prerequisites are already settled — askable *now* without guessing at answers
  not yet heard — and ask all of it in one batched message; a question hanging on an
  open answer belongs to a later round.
- Direct questions are a scarce resource: **at most 10 per round**, most critical first.
- Every question is numbered and carries its recommendation, phrased so "yes" accepts it —
  `➡️ recommended: X, because …`. The user answers by number ("1 yes, 2 the second option");
  an open-ended question spends the scarcest resource on reading instead of deciding.
- Ask only questions whose answers would change the spec; each question must name the ambiguity it removes.
- Order what makes the cut by what it moves — **scope > security/privacy > user
  experience > technical detail**. Below the line, and anywhere a reasonable default
  exists, propose the assumption instead — "I assume X — correct me if wrong": a question
  a good default answers is noise wearing a question mark.
- An unknown the spec needs but nobody can answer yet is written into the draft as
  `TBD — needs validation via <how>`, never dressed up as a requirement.
- Questions you did not ask become the spec's Open questions, each with your working assumption.

## 5. Process the answers

- Integrate the answers into scope and criteria.
- Recompute the frontier: contradictions and new unknowns may have settled prerequisites —
  one more short round under the same rules; two rounds is the normal maximum, leftovers
  go to Open questions. The interview ends when the frontier is empty: nothing silently
  assumed, every gap resolved or on record.

## 6. Write the spec — only when everything forms one picture

- If it does not, say what is missing and stop — a spec built on resolvable guesses is waste.
- **A genuinely foggy effort is not forced into one spec**: spec the settled part and
  name the fog as decision areas in Open questions — ticket a question when you can
  state it precisely *now*, not when you can answer it; vaguer than that, it stays out
  until it sharpens.
- **A decision that resists prose gets a prototype**: a throwaway artifact the user reacts
  to beats a paragraph they puzzle over. It lives on a throwaway branch, never in the
  spec — the spec records the verdict and links the branch as the decision's primary
  source. The architect-side twin is `arch-prototyping` — a design fork is prototyped
  for measurement, not for reaction.
- **The builder check before saving**: hand the draft to a fresh scout (see Scouts) reading
  it as a builder who cannot ask the author — only "places you would have to guess, and a
  wrong guess would matter" come back, ranked; answer them or convert them to explicit
  assumptions ("a default the reader never heard is one they could not reject").
- Before the criteria are final, run the quality bar (references/ears-patterns.md) over every
  must criterion and walk the set for completeness: every business case is covered by at least
  one criterion, error paths and boundaries (limits, empty, maximum, permission edges) are
  present or explicitly deferred, and no criterion survives the fail test (nothing concrete
  could fail it). 5–15 must criteria is the normal band; over ~20 means
  several features — split with the user. Every must names its **Must-not** —
  the boundary defined alongside the done state ("nothing else changes, no new
  endpoints"): a done criterion without its boundary is a license to overreach.
  The mechanical part of the bar — Verify and
  Must-not presence on must, unmeasurable wording, the count band — is checked by
  `node "<skill-dir>/scripts/check-criteria.mjs" <spec-path>` before saving; fix what it names.
- **The business-value bar** — checked before saving by
  `node "<skill-dir>/scripts/check-value.mjs" <spec-path>`; fix what it names:
  - **An initiative without alternatives is not a spec** — §1 names the value
    hypothesis, the cost of inaction, and at least two alternatives including
    "do nothing" (references/spec-format.md).
  - **A metric without an owner and a data source is TBD, not a metric** — §6
    names both for every metric; an unknown is written as
    `TBD — needs validation via <how>`, never invented.
- **The ambiguity and coverage bar** — checked before saving by
  `node "<skill-dir>/scripts/check-ambiguity.mjs" <spec-path>`; fix what it names:
  - **A vague criterion is not verifiable** — "fast", "convenient", "etc." and
    their Russian equivalents in §4 are findings; replace them with a measurable
    threshold or move the prose out of the criterion. A bare `TBD` inside a
    criterion is a finding too.
  - **Walk the NFR coverage checklist** (`references/nfr-checklist.md`) before
    the criteria are final: roles and permissions, error paths and boundaries,
    data lifecycle, audit, performance, availability, security and privacy,
    localization, accessibility, integrations, compliance, observability —
    each is either a requirement in the spec or explicitly closed in Scope.- **Value-first, above the formal bar**: a formally perfect spec describing the wrong problem
  is worse than a rough spec describing the right one. Two checks before anything else passes:
  - **Problem, not solution** — strip implementation from the summary and criteria; the
    need must stand alone. If the "problem" collapses without the how, it was a solution
    looking for a problem — go back and name the pain.
  - **No gold-plating** — every criterion traces to the stated value; a criterion beyond
    what the value needs is cost without a customer — cut it or split it into its own feature.
- Save as `docs/chains/YYYY-MM-DD-<topic>/spec.md` in the main repository of the task; if the location is unclear, ask once.
- After the user approves the spec, this skill is done. Planning and implementation are separate work.

## Spec format

The full template — frontmatter, the section skeleton, and the rules annotated on
it (the bilingual criteria markers, the glossary discipline, the blocking rows) —
lives in `references/spec-format.md`; read it at write time.

## Rules

- **No code in the spec**: no file paths, APIs, data schemas. Business language only;
  domain terms fine, design not.
- **Nothing silently assumed**: anything unresolved is visible in Open questions.
- **Frontmatter is part of the spec**: copy the sibling docs' field set — two edits:
  set `parent`, append the id to the parent's `children`.
- **Potential connections are links, not obligations**: when another spec touches the
  same domain or business object, record its id in `related` (informational — it
  never blocks planning or implementation) and name the link with a one-line reason
  in the header's Related specs line.
- **Every acceptance criterion is verifiable** by a business person — a must criterion
  names its `Verify:` and follows an EARS pattern (references/ears-patterns.md).

## Next

The approved spec moves to `system-analysis` when its system picture is load-bearing — the
as-is claims verified, the System context written back — then to `system-thinking` —
which repositories change, which contracts
connect them, what breaks — and, on a nontrivial feature, through `test-design`'s analysis mode first
(holes, missed criteria, corner-case axes). Nothing downstream starts from an unaccepted spec.
