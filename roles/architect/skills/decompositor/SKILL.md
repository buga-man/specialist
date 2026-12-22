---
name: decompositor
description: Turn a system spec into precise per-repository implementation specs — exact modules, files to add or change, repo conventions, repo-side contracts, and tests. Use when business and system specs exist and the user asks to decompose work per repository, prepare a repo-level spec, or define what changes in a named repo. Paths and short snippets allowed — no finished implementation.
---

# Decompositor

Break a system specification down into **per-repository implementation specs**: for each
repo — exactly what changes, where, following the repo's own conventions, and what it
waits from other repos. The system spec says where the system changes; this skill makes
each repo's part concrete enough to plan work from.

The output is still a specification: file paths, patterns, anchoring snippets — not an
implementation.

## Flow

```
1 read both specs → 2 study repo docs → 3 deep recon of the repo → 4 map the changes
                                                                        │
                                                                        ▼
                                                       5 questions (batched) → 6 refine
                                                                        │
                                                                        ▼
                                                    one coherent picture → write the repo spec
```

## 1. Read the specs and choose the scope

- Read the business spec and the system spec. If neither exists, stop: send the task upstream (brainstorm, then system-thinking).
- If the user named a repository, decompose that one. Otherwise take the repos from the system spec, confirm the order (follow its rollout order), and decompose repo by repo.
- One run produces one repository's spec. Never mix repos in a single spec.

## 2. Study the repo's documentation and conventions

- Locate the repo's own docs (README, architecture notes, contribution guides) and how similar features are structured here: layering, naming, where routes, handlers, models, and tests live.
- The system spec's claims about this repo are hypotheses — verify each in code.

## 3. Deep recon of the repo

- Inventory the affected area: existing modules to extend or reuse, and what will be new. "New" is
  a claim, not a default: an entity declared new (function, class, endpoint, role, permission,
  setting, catalog) is searched for first — by concept and synonyms, in the registries. Found → the
  change becomes "extend/reuse X" with its path; not found → the spec records `searched: <what, where>`.
- Take every contract from the system spec that touches this repo and find its counterpart in the code (endpoint, consumer, schema).
- Map the in-repo blast radius: callers, configs, and tests the change touches.
- A wide area splits into scout missions (see Scouts).

## Scouts — parallel deep recon (stages 2–3)

The deep recon splits into independent areas: the repo's docs and conventions, the
inventory of the affected area, contract counterparts, the in-repo blast radius. When
the area is large, dispatch the `scouts` skill (grant first; no grant — sequential;
every scout a fresh context) and keep the mapping (stage 4) in the main context.
Missions: "find the counterpart of contract X", "inventory how `<area>` is
structured", "who consumes module Y". The `searched:` evidence for anything declared
new is collected with the same rigor whether by you or by a scout; scout findings
stay hypotheses until your check in the main context.

## 4. Map the changes

- Per change: what and why, where — concrete file paths and modules to add or modify, following the repo's conventions. A change that carries a business criterion names its `Verify:` — the command that decides it, or an honest manual check; spec-review runs or inspects exactly that.
- Add short illustrative snippets where they pin down intent: a signature, a data shape, a reference to the existing pattern to imitate. When a behaviour is subtle (edge cases, ordering, error shapes), pin the change with a 2-3 row example table (input → expected outcome) — examples are the contract the implementer cannot misread.
- For UI changes, pin the visible surface as an elements table — element | type | visible when | label | behavior. Prose UI requirements cannot be verified element by element; the table is what spec-review walks and the implementer builds against.
- Note the tests this repo will need, in its conventions.
- Carry the system spec's Invariants this repo upholds (each restated with its
  repo-side check) and this repo's slice of its Review focus; a spec invariant no
  repo upholds is raised upstream, never dropped silently.
- Include the repo's own docs the change invalidates (README, architecture notes, guides) — updating them is part of the change and becomes ordinary plan tasks, not an afterthought.
- Note ordering: which other repos' changes this one waits for.

## 5. Ask the human

- Batch questions in one message, most critical first (the analyst question budget); ask only what would change the spec.
- Repo-level specifics (placement, conventions, edge cases) are fair game. 
- **Hard rule**: if reality in this repo contradicts the system spec — a contract does not fit, an existing behavior must change, a cross-repo decision looks wrong — stop and raise it. This skill never revises contracts or cross-repo decisions locally; the system spec is updated first.

## 6. Write the spec — only when everything forms one picture

- If a blocking question is unanswered, say exactly what is missing and stop.
- Save as `docs/chains/YYYY-MM-DD-<topic>/repos/<repo-name>.md` in the feature's chain folder; cross-link business, system, and repo specs.
- This skill ends with the approved repo spec. Task planning and coding are separate work.

## Spec format

The full template — frontmatter, the section skeleton, and the per-section rules
(elements tables, `Verify:` on criterion-bearing changes, the amendments log) — lives
in `references/spec-format.md`; read it at write time.

Run `node scripts/check-repo-spec.mjs <repo-spec-path>` before handoff (exit 0 clean, 1 findings naming the heading).

## Rules

- **One spec per repository**; a multi-repo topic is a set of specs, not one.
- **Snippets are anchors, not implementations**: signatures, shapes, references to existing code to imitate. If you can paste in a finished function, you have gone too far.
- **Stay inside the repo**: contracts, cross-repo behavior, and rollout belong to the system spec. Contradictions are raised, never resolved locally.
- **Traceability**: every change cites its source (`[system spec §N]`, `[found]`, `[answer #N]`).
- **Potential links stay informational**: a spec that shares a domain or contract without a real wait goes to `related` (ids) and the header's Related specs line, never to `depends-on` — potential connections never block the pipeline.
- **Metadata is two-way**: two edits — set `parent` (for a multi-page system spec, the
  package README's), append the id to the parent's `children`; walk.mjs names the desync
  a traceability defect.

## Next

Each repo spec moves to `implementation-plan` in its repository — a task plan an agent
executes. Multi-repo landing order follows the system spec's rollout; this skill only
cuts the per-repo slices.
