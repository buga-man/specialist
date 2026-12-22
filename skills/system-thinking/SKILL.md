---
name: system-thinking
description: Turn an approved business spec into an implementation spec — which repositories change, which contracts connect them, what breaks. Use when specs exist and the user asks how to implement them, wants a repo-by-repo breakdown, or needs API contracts defined. Verify against docs and code, hunt omitted work, and settle behavior-affecting decisions with the user. No code.
---

# System thinking

Turn a business specification into an **implementation specification**: which repositories
change, what changes in each, which contracts connect them, and what breaks. Act as an
experienced systems designer — assume the spec is incomplete, verify everything in code,
and keep every architectural decision explicit; the analysis of what is lives in the
analyst role (`system-analysis`).

The spec answers **where and how the system changes**: repositories, subsystems, contracts,
rollout order. It still contains no code.

## Flow

```
1 read the spec → 2 study docs → 3 recon all repos → 4 critical analysis
                                                            │
                                                            ▼
                                          5 questions (batched) ◄── architecture or behavior
                                                            │         changes: always discussed
                                                            ▼
                                              6 one coherent picture → write the spec
```

Move through the stages in order. Never ask the human what you can find out in the code.

## Scale the ceremony — classify before the stages

Before running the full pipeline, classify the change by **blast radius** — ceremony
scales with it, and a full stage parade on a trivial fix is as harmful as a fast lane
on a cross-repo contract:

- **trivial** — one point, local effect, no contracts → stop here, no implementation
  spec; spec-implementation's fast profile owns such work — the mini-spec in the quick
  plan's header is the change's whole documentation. Reference it, do not reinvent.
- **small** — one repo, local interfaces → shortened pass: the same stages, each run on
  the affected area only; the spec format stays intact.
- **standard** — the full pipeline as written.
- **large / cross-repo** — contracts between repos, migrations, rollout → full pass,
  no fast lane — a shortcut here multiplies across every repo it skipped.

**Fail-closed**: what a step or decision actually touches cannot be determined → mark it
an open question / risk for the user (stage 5); never fit the class to the scheme's
convenience.

## 1. Read the spec

- Read the whole business spec. Its Open questions are your lead list — resolving them is part of this work.
- The spec's System context (when `system-analysis` hardened it) is the analyst's verified
  as-is picture — trust it as the best available ground truth about today, re-verify its
  load-bearing rows in code (stage 2–3), and bounce a failed row back as an amendment
  proposal, never a silent rewrite.
- If the input is a raw task without a business spec, stop: run the brainstorm skill first.

## 2. Study documentation and code

- Locate documentation for the affected area, in the docs repo and inside code repos.
- Treat the spec's claims as hypotheses, not ground truth: verify each in code before trusting it.

## 3. Recon every repository the change touches

- Enumerate **all** repos that must change. A "backend task" often needs frontend changes and
  vice versa; a data model change ripples into API, UI, migrations, and docs. Hunt for the
  work the spec did not mention — finding it is this skill's main value — and for the work it
  duplicates: what the spec orders built new may already exist as another repo's service,
  endpoint, or job. Found → reuse becomes a contract, not a new build.
- For each repo: what exists today in the affected area, where the change lands, and its
  **blast radius** — who else consumes the modules, endpoints, and schemas being touched.
  Follow dependencies in both directions: upstream callers and downstream dependencies.
- More than one repo — or one repo with a wide blast radius — splits into per-repo scout
  missions (see Scouts).

## Scouts — parallel repo recon (stage 3)

Repo recon splits naturally by repository: one read-only scout per repo. When the
change touches several repos — or one repo with a wide blast radius — dispatch the
`scouts` skill (grant first; no grant — sequential; every scout a fresh context) and
keep the analysis (stage 4) in the main context. The specifics:

- Missions per repo: what exists today in the affected area, where the change lands,
  the blast radius (upstream callers, downstream dependencies), and the work the spec
  never mentioned (frontend, migrations, compatibility); an existing service,
  endpoint, or job that could replace a "new build" is called out explicitly.
- **Report contract**: findings tagged `[found]` with `file:line`; reuse candidates and
  unmentioned work as their own lists; uncertainties separately. The tags survive into
  the spec — traceability does not break on delegation.
- Stage 4 stays yours — scouts supply material, not conclusions (the fan-in rules of
  `scouts` apply unchanged).

## 4. Critical analysis

- Walk the spec requirement by requirement and map each to concrete changes; anything unmapped is a gap.
- Walk the surfaces the spec usually forgets: user-facing UI/UX, permissions and security,
  data migration and backward compatibility, failure modes, observability and operations, performance.
- Mark every statement with its source, and be honest about certainty: `[spec]` — stated in
  the spec; `[found]` — verified in code or docs, carrying `file:line` evidence; `[assumption:
  why]` — your inference, carrying the reason; `[ambiguous]` — could not be resolved, must stay
  visible, never blended silently into prose. A risk or impact without evidence is `[ambiguous]`,
  not a fact.

## 5. Ask the human

- Questions are welcome here — batch them in one message, most critical first (the analyst question budget).
- Ask only what would change the result; for the rest, propose an assumption to confirm.
- **Hard rule**: if a change alters existing behavior, breaks a contract, or requires a
  non-trivial architectural decision, stop and discuss it with the user. Present the
  alternatives with trade-offs and your recommendation — an architecture-class decision
  carries at least two real approaches; a single-option presentation is a default
  wearing a decision's clothes. Architecture and behavior changes
  are always explicit decisions — never silent defaults, never buried in Open questions.

## 6. Write the spec — only when everything forms one picture

- If a decision is still open and it blocks the design, the spec is not ready: say exactly what is missing.
- The mechanical half of the contract bar runs before saving:
  `node "<skill-dir>/scripts/check-contracts.mjs" <spec-path>` — the contract
  checklist, breaking-without-migration, invariant sources and checking paths;
  fix what it names.
- Save as `docs/chains/YYYY-MM-DD-<topic>/system.md` in the business spec's chain folder (legacy flat name: `<slug>-implementation.md`); cross-link them.
- This skill ends with the approved implementation spec. Planning and coding are separate work.
- At ship time, the spec's hard-to-reverse decision records that the feature outlives
  graduate into the decision corpus (`decision-record` (technical mode)) — offer the promotion; the spec keeps the
  record and gains an ADR link.

## Spec format

The full template — frontmatter, the section skeleton, and the rules annotated on it
(the bilingual markers, the blocking rule for Open questions) — lives in
`references/spec-format.md`; read it at write time.

## Rules

- **No code**: contracts, boundaries, and data semantics — not implementations. Contract-level field lists are fine when they carry meaning.
- **Authority ladder**: the business spec binds the architect; system and repository specs bind dev; the plan is its argument. Contradictions return as amendment proposals, never silent rewrites.
- **Invariants are written**: numbered MUST/NEVER statements a reviewer can check mechanically belong in the system spec.
- **Architecture and behavior changes are always explicit**: discussed with the user and listed in Impact, never slipped into a changes list.
- **Traceability**: every change cites its source (`[spec]`, `[found]`, `[assumption: why]`, `[answer]`); a change with no source is a new decision — surface it as such. Certainty is part of the citation: `[found]` carries `file:line`, an inference carries its reason, an unresolved point stays `[ambiguous]` and visible.
- **Dependencies are typed**: when this spec needs an output of a sibling spec, record it in `depends-on` (`<id>#<section>`) with a reason — a silent cross-spec need is how integration surprises happen.
- **Potential links are not dependencies**: a spec that touches the same domain but is not needed for this one goes to `related` (ids, informational) and the header's Related specs line — never into `depends-on`, where it would block the pipeline.
- **Metadata is two-way**: two edits — set `parent`, append the id to the parent's
  `children`; walk.mjs names the desync a traceability defect.
- **Cross-repo order matters**: state rollout and migration dependencies explicitly.

## Next

The approved system spec moves to `decompositor` — one repo spec per repository, each
carrying only its own side of the contracts. The landing order across repositories comes
from this spec's rollout, not from the repo specs.
