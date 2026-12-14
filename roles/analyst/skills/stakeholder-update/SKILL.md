---
name: stakeholder-update
description: Prepare a factual product status update for stakeholders from existing artifacts — the roadmap, delivery reports, value reviews, decisions, and open questions — with sections for done, next, blocked, and decisions needed, each claim linked to its source and no invented progress percentages. Use when the user asks for a status update, a steering-committee brief, or a regular stakeholder summary. Reads and summarizes evidence; changes no product artifact.
---

# stakeholder-update — a factual status update from existing artifacts

Stakeholders ask "where are we?" and the PM or BA rebuilds the answer from
chat memory — inventing percentages and plans that no artifact supports. This
skill assembles the answer from files that already exist: roadmap, initiatives,
specs, value reviews, decisions, assumptions, delivery reports, and process
maps. Every claim links its source; nothing is estimated.

## Input

- The product root: walk up for `.product/product.json`, else the git
  repository root, else the docs-only workspace folder from `project-brief`.
- Product artifacts: `docs/product/roadmap.md`, initiative files, value
  reviews, `docs/product/decisions/`, `docs/product/assumptions.md`,
  `docs/product/processes/`.
- Repo artifacts when present: `docs/specs/` business specs; delivery reports
  and audits under `docs/audits/` (written by the writer role — read them as
  data when they exist; do not require that role's skills). In a
  multi-repository product use `product-index` or `kb-index` to find them.
- The reporting period and the audience.

## Flow

1. **Fix the frame** — the date, the period, and the audience. Ask only if the
   user did not say; default to today and the existing audience.
2. **Collect facts only.** Read the artifacts and record what they state:
   - **Done** — what shipped, was approved, or was decided in the period;
     cite the delivery report, value review, spec, or decision path.
   - **Next** — the `Now` and `Next` roadmap items and open initiative
     actions; cite `roadmap.md` or the initiative path.
   - **Blocked** — blockers named in open questions, assumptions, decisions,
     or delivery reports; cite the artifact.
   - **Decisions needed** — what the business must decide, from the roadmap
     executive summary, decisions `proposed`, or initiatives' "what we ask
     from the business"; every item names its owner.
   Missing evidence is written as "no data in the artifacts" — never as
   "on track" or a guessed percentage.
3. **Compute nothing.** No progress percentages, no velocity, no averages. A
   number appears only as it exists in an artifact, with its source and date.
4. **Write** `<product-root>/docs/product/updates/YYYY-MM-DD-status.md`, format
   in `references/update-format.md`, in the team's working language and short
   enough to paste into an email or a slide.
5. **Validate mechanically:**

```bash
node "<skill-dir>/scripts/update-check.mjs" "<update.md>"
```

The script checks the header fields and sections, requires a source path
(relative to the product root, or a URL) on every Done and Next bullet,
rejects a percentage without a source in Done, Next, or Blocked, requires an
owner on every Decisions needed bullet, checks that source paths exist, and
flags a bare `TBD`. Exit 0 on a clean update; exit 1 with a finding list.

## Hard boundaries

- **Read-only summary.** The skill writes only the dated update file; it never
  edits the roadmap, specs, value reviews, or decisions.
- **No invented progress or status.** "50% done", "on track", and "mostly
  complete" are not facts; if no artifact states it, do not write it.
- **Every Done and Next claim has a source** — a file path relative to the
  product root or a URL. A broken link fails the check.
- **Decisions name their owner**; an ownerless request is not a decision
  request.
- **No automatic integrations** — the update is markdown to copy into
  Confluence, Notion, an email, or a slide; sending is the user's action.

## Handoff

The update is a relay from the product artifacts to stakeholders. If the user
asks for follow-up actions or new priorities, send them to
`product-discovery`; if a decision is taken, record it with `decision-log`.
