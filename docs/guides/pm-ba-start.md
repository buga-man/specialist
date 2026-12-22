# Starting without code — a guide for a PM or BA

You do not need to know the framework's role names or write a task. Start with
the idea in your own words; the agent routes it through `dispatch` into
`discovery` (brief mode), then `discovery` (initiatives mode), then `brainstorm` once an initiative
is chosen.

## What you need installed

- A supported host (Claude Code, ZCode, pi, oh-my-pi, Codex CLI, or OpenCode) —
  see [installation](../installation.md).
- Node.js 18 or newer and git.
- The `specialist` bundle, or the `specialist-analyst` role plugin if you only
  need the business side.

The workspace can be a plain folder with no code and no repository yet.

## Your first request

Write what you want in plain language, for example:

> We want to cut the time a customer spends on checkout. I have a description
> of the current process and a few meeting notes. Where do we start?

Or:

> Here is an idea for a supplier portal. We have no repository yet. Help me
> shape it and decide whether it is worth doing.

`dispatch` recognizes a project or idea from scratch and routes it to
`discovery` (brief mode). The agent asks at most 10 numbered questions per round, each
with a recommendation; unknowns are written as `TBD — needs validation via
<how>`, never invented.

## The path

1. **`discovery` (brief mode)** — turns the idea into `docs/product/brief.md`. In a
   folder without a repository it sets up a docs-only workspace (`docs/product/`
   and a minimal `.kbindex.json`); `git init` happens only if you agree, with
   no commit.
2. **`discovery` (initiatives mode)** — turns the goal into up to 7 ranked initiatives.
   Each one is `docs/product/YYYY-MM-DD-<initiative>.md` and opens with a
   one-pager you can paste into Confluence, Notion, or a slide: the problem and
   its recipient, the one-line value hypothesis, the cost of inaction,
   alternatives (including do nothing), the estimate marked as an estimate, and
   what the business must decide or provide. Then you pick one initiative.
3. **`brainstorm`** — the chosen initiative becomes a business spec in
   `docs/chains/<slug>/spec.md`. This is the first artifact with acceptance criteria; the
   initiative itself never contains criteria, file paths, or an API.
4. **Delivery** (if there is a development team) — the spec goes through the
   architect, developer, and QA roles as usual.
5. **`value-review`** — after release, bring the actual metric data and the
   report tells whether each metric was achieved, not achieved, or unmeasurable.

Between these stages the analyst role has focused tools, all optional:

- **`intake` (requirements mode)** — requirements arriving as documents, tickets, or
  correspondence become a traced matrix in `docs/product/requirements/` with a
  source and status per requirement.
- **`intake` (research mode)** — interview notes and analytics become an
  evidence-backed synthesis and journey map in `docs/product/research/`.
- **`readiness-check`** — a read-only gate that names missing fields before a
  brief, initiative, or spec moves on.
- **`decision-record` (product mode)** and **`product-glossary`** — decisions and assumptions in
  `docs/product/decisions/` and `docs/product/assumptions.md`; one meaning per
  term in `docs/product/glossary.md`.
- **`business-reports` (case mode)** — from numbers you supply with sources it computes payback,
  NPV, ROI, and ±20% sensitivity into `docs/product/business-cases/`.
- **`business-reports` (launch mode)** — after delivery: audience, enablement, rollout, measurement
  rows from spec §6, risks, and the value-review date in `docs/product/launches/`.
- **`readiness-check`** — the UAT checklist in `docs/product/signoff/` tied to
  spec §4; you (the sign-off owner) record the verdicts and evidence.
- **`value-review`** — the periodic review in `docs/product/reviews/` and the
  generated `docs/product/measurement-calendar.md`.
- **`business-reports` (update mode)** — a dated status update in `docs/product/updates/`.

Step-by-step guides for these tools: [the analyst's toolkit](analyst-toolkit.md),
[from delivery to value](launch-and-portfolio.md), and
[money and acceptance](business-case-and-signoff.md). The full reference is
[the business layer](../business-layer.md).

For a process picture reconstructed from code and specs, ask in plain language
("visualize the business process", "how the process really runs", "a process
diagram from the code and specs"): `system-analysis` writes a Markdown map with
evidence and an offline HTML view under `docs/product/processes/`.

## Where everything lives

| Artifact | Path |
|---|---|
| Project brief | `docs/product/brief.md` |
| Initiative one-pager | `docs/product/YYYY-MM-DD-<initiative>.md` |
| Portfolio roadmap | `docs/product/roadmap.md` |
| Value review | `docs/product/YYYY-MM-DD-<topic>-value.md` |
| Opportunity scan | `docs/product/YYYY-MM-DD-opportunity-scan.md` |
| Process map | `docs/product/processes/YYYY-MM-DD-<process>.md` (+ `.html`) |
| Requirement matrix | `docs/product/requirements/YYYY-MM-DD-<source>.md` |
| Research synthesis and journey | `docs/product/research/YYYY-MM-DD-<topic>.md`, `...-journey.md` |
| Decisions and assumptions | `docs/product/decisions/YYYY-MM-DD-<topic>.md`, `docs/product/assumptions.md` |
| Glossary | `docs/product/glossary.md` |
| Portfolio review | `docs/product/reviews/YYYY-MM-DD-portfolio-review.md` |
| Measurement calendar | `docs/product/measurement-calendar.md` |
| Launch plan | `docs/product/launches/YYYY-MM-DD-<initiative>-launch.md` |
| Business case | `docs/product/business-cases/YYYY-MM-DD-<topic>-business-case.md` |
| Business sign-off | `docs/product/signoff/YYYY-MM-DD-<feature>-signoff.md` |
| Stakeholder update | `docs/product/updates/YYYY-MM-DD-status.md` |
| Business spec (feature level) | `docs/chains/YYYY-MM-DD-<topic>/spec.md` |

All product artifacts live in `docs/product/` at the product root: the folder
holding `.product/product.json`, or the single repository root, or the docs-only
workspace folder.

## Reading the roadmap

`docs/product/roadmap.md` opens with a 5–7 line executive summary (what we do
now, what is next, what we consciously do not do, which decision is needed).
Below it every row carries only the initiative ID, a link to its file, the
priority by one model (`impact × confidence ÷ effort`) with a one-line
rationale, the horizon (`Now / Next / Later`), and dependencies. The last
section, **Consciously not doing**, lists what we decided against and why.
The agent updates it with `discovery` (initiatives mode) and checks it with
`roadmap-check.mjs`.

## Bringing metrics after release

`value-review` only uses numbers you bring. For each metric from the spec's §6,
provide: metric name, value (as the source states it), period, measurement
date, source (dashboard, export, CRM, survey, file link), and who provided it.
The full contract is in `skills/value-review/references/metrics-input.md`. A
missing field or missing data makes the metric `unmeasurable` and names exactly
what the spec should have defined — no numbers are ever invented.

## Sample initiative

```markdown
# Shorten checkout

## One-pager — the decision requested
- **Problem and whose it is:** customers abandon the 4-step checkout at the address form.
- **Value hypothesis:** if we shorten checkout to two steps, then conversion grows by 10%, because the address form is the main drop-off.
- **Cost of inaction:** about 500 abandoned orders a month stay lost while the competitor ships first.
- **Alternatives:** shorten the existing form; buy a checkout widget; do nothing — keep the current drop-off.
- **Estimate:** impact 4 × confidence 0.75 ÷ effort 1 = 3.0 — an estimate, source: [answer #2]
- **What we ask from the business:** approve the redesign budget and give access to the conversion dashboard.
```

## Sample roadmap row

```markdown
## Executive summary
- We do now: shorten checkout.
- Next: one-click reorder.
- We consciously do not do: a loyalty program.
- Decision needed: approve the checkout redesign budget.

## Roadmap
| ID | Initiative | Priority (impact × confidence ÷ effort) | Rationale | Horizon | Depends on |
|---|---|---|---|---|---|
| I-1 | [Shorten checkout](2026-12-14-shorten-checkout.md) | 3.0 | impact 4 × confidence 0.75 ÷ effort 1 | Now | — |

## Consciously not doing
| Initiative | Link | Reason |
|---|---|---|
| Loyalty program | — | no retention evidence yet |
```

More complete examples: [sample initiative](../examples/pm-ba-sample-initiative.md)
and [sample roadmap](../examples/pm-ba-sample-roadmap.md).
