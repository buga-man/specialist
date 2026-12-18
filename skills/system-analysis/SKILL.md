---
name: system-analysis
description: Check a drafted business spec against how the system behaves today — the as-is picture (actors, flows, owned data, integrations, constraints) written back into its System context — and reconstruct a business process as an evidence-backed canonical Markdown map (passport, scenario, Mermaid actor-lane flowchart, sequence diagram, step table, as-is vs to-be divergences) plus an offline HTML view. Use when the spec bets on the present system, asks to analyze the system behind it, or asks for process visualization from code or specs. As-is only — repos and change placement belong to system-thinking; observable sources only.
---

# System analysis

Take a drafted business specification and verify it against how the system behaves
**today** — the as-is picture, in the business's own lens. The spec's claims about the
present system are hypotheses; this skill tests them before the architect builds on
them. The deliverable is the same spec, hardened: System context filled with cited
facts, criteria the present system contradicts sharpened, what stays unknown left
visible.

The lens is the boundary. This skill models **what is**: actors, flows, data,
integrations, constraints as the business experiences them. It never models **how to
change it** — repositories, contracts, blast radius, and rollout are `system-thinking`'s
deliverable.

## When to run — and when to skip

The trigger is **load-bearing as-is claims**: the spec's criteria, scope, or business
cases bet on how the system behaves today.

- **Run the deep pass** when the change spans several subsystems or systems, moves or
  migrates data, integrates with neighbor systems, or carries NFR-sensitive behavior —
  a criterion that silently assumes today's behavior is a trap the acceptance stage
  springs later.
- **Skip** when brainstorm's shallow recon already settled the picture and nothing
  load-bearing stays open — running the parade on a local form is ceremony, and the
  architect re-verifies the as-is at repo level anyway.

**Fail-closed**: whether the claims are load-bearing cannot be determined → run the
pass; a shallow answer to a deep question is a guess wearing analysis clothes.

## Flow

```
1 read the spec → 2 study docs → 3 recon the present behavior → 4 model the as-is
                                                                    │
                                                                    ▼
                                                  5 questions (batched) ◄── found
                                                                    │         contradictions
                                                                    ▼
                                              6 write back — harden the spec
```

Move through the stages in order. Never ask the human what you can find out in the
code or the docs.

## 1. Read the spec

- Extract every claim about today's system — "the system already does X", "orders come
  from Y", "users see Z". Each is a hypothesis carrying a verification debt.
- Classify by load-bearing-ness: which claims, if wrong, break a criterion, a scope
  boundary, or a business case? Those claims drive the depth of stage 3.
- The spec's Open questions are your lead list — resolving them is part of this work,
  the same way they lead the architect's pass.

## 2. Study documentation

- `kb-index` finds the way: user manuals, process descriptions, domain docs, previous
  specs of the area.
- Reuse the spec's glossary. A term the docs use differently from the spec is a
  finding — terminology drift found here is cheaper than qa's drift finding after
  implementation.

## 3. Recon the present behavior — the business lens

For every load-bearing claim, find the present truth. The questions are the business's,
not the repo's:

- **Actors** — who feeds the system, who works in it, who reads its output; what each
  one's goal is today.
- **Business flows** — the steps a touched process takes today: trigger, steps, outcome,
  who owns each step.
- **Data the business owns** — entities, their names, ownership, lifecycle. Field
  shapes are `system-thinking`'s contracts; here a fact is "the business keeps orders
  for seven years", not a schema.
- **Integrations at business level** — what feeds what ("orders arrive from the
  marketplace's cabinet"), never which API.
- **Constraints the system lives under** — legal, SLA, volumes, seasons, permissions as
  the roles experience them.
- **Observed behavior at the boundaries** — what an actor actually sees today: screens,
  reports, messages, files.

Every fact is citable: `[found]` with `file:line` or a document reference,
`[assumption: why]` for inference, `[ambiguous]` when docs and code disagree and nobody
has been asked yet. A wide surface — several subsystems, or a separate docs corpus —
splits into scout missions (see Scouts).

## Scouts — parallel recon (stage 3)

The pass splits naturally by subsystem or flow — one read-only scout per area, every
scout a fresh context. Dispatch the `scouts` skill (grant first; no grant — sequential,
the same report contract). Missions are one subsystem or one business flow, never "look
at the repo"; reports carry citable facts with `file:line`, ready to become System
context rows, uncertainties as a separate list. Scout findings stay hypotheses until
re-verified here before they enter the spec. Stage 4 stays yours — scouts supply
material, not conclusions.

## 4. Model the as-is

- Assemble actors, flows, entities, integrations, constraints into one picture — the
  same bar as brainstorm's: it forms one picture, or the analysis is not done.
- Contradictions between spec claims and found behavior are **the product**: each
  becomes a sharpened criterion, a scope correction, or a stage-5 question. A
  contradiction quietly absorbed into prose is a future acceptance failure.
- Work the spec never mentioned lives here too — a flow the change touches, an actor
  nobody named, a constraint the criteria ignore. Finding it is this skill's main
  value, the business-lens twin of the architect's unmentioned-work hunt.

## 5. Ask the human

- Batched in one message, most critical first, at most 10 — the analyst question budget
  applies (brainstorm's rules, unchanged): numbered questions, each with its
  recommendation, each naming the ambiguity it removes.
- Ask only what would change the spec; everything else gets an assumption to overturn.
- Docs and code disagree about present behavior → that is a question for the process
  owner, not a coin flip in the analyst's head.

## 6. Write back — harden the spec

- Fill the spec's **System context** section: actors, flows, data, integrations,
  constraints — each row cited.
- Sharpen the criteria the present system contradicts; where a criterion is silently
  about today, make the change's delta visible — a criterion today's system already
  satisfies cannot prove the feature worked.
- What stays unresolved goes to Open questions with a working assumption, blocking
  when downstream cannot start without it.
- The analysis lands **in the spec it hardens** — no separate file. An oversized
  picture (a landscape, not a feature) earns its own doc —
  `docs/chains/YYYY-MM-DD-<topic>/context.md`, cross-linked both ways; the two-edit
  metadata rule applies (`parent` set, the id appended to the parent's `children`).

## Rules

- **As-is only.** No repositories, no contracts, no change placement, no technology
  choices — a solution idea found mid-analysis is recorded as a finding for
  `system-thinking`, never designed here.
- **Every as-is statement carries its source** — the citation discipline is the
  architect's, reused verbatim: `[found]` carries evidence, an inference carries its
  reason, an unresolved point stays `[ambiguous]` and visible.
- **Criteria stay business-verifiable.** Hardening sharpens `Verify:` and the EARS
  shape; it never turns a criterion into an implementation detail.
- **No code in the spec** — the business spec's rule stands (brainstorm's Rules).

## Process-map mode

When the ask is to reconstruct how a business process really runs — from code, specs,
and process-owner answers — assemble the canonical evidence-backed map at
`<product-root>/docs/product/processes/YYYY-MM-DD-<process>.md` (passport,
plain-language scenario, actor-lane Mermaid flowchart, sequence diagram, step table,
as-is vs to-be divergences) plus its derived offline HTML view. The full protocol
lives in `references/process-map.md`; the format in `references/map-format.md`,
diagram patterns in `references/mermaid-patterns.md`, and the builder/checker in
`scripts/process-map.mjs` (`--html` derives the HTML view, `check` is the mechanical
bar). As-is still means observable sources only; unknown steps stay
`[assumption: why]` or an open question.

## Next

The hardened spec moves to `system-thinking` — repositories, contracts, blast radius —
and, on a nontrivial feature, through `test-analysis` first (holes, missed criteria,
corner-case axes). The architect re-verifies the as-is at repo level; a contradiction
that survives to them comes back as an amendment proposal — that loop is the safety
net, not a reason to skip this pass.
