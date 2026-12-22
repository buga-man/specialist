# The analyst's toolkit — a practical guide for PM and BA

The business spec is only as good as what goes into it: the requirements you
received, the evidence behind the problem, the agreement on what words mean, the
decisions and open assumptions, and the sharpness of the criteria themselves. This
guide covers the tools that surround `brainstorm` — when to reach for each, what
to ask the agent, what artifact you get, how to review it, and what to fix when the
checker complains.

Full artifact formats and rules: [the business layer reference](../business-layer.md).
Companion guides: [from delivery to value](launch-and-portfolio.md) and
[money and acceptance](business-case-and-signoff.md).

## What you can ask for

| Your situation | Say in plain language | Skill | You get |
|---|---|---|---|
| A statement of work, tender, regulation, customer list, or exported backlog arrives | "Turn this document into a traceable requirements matrix" | `intake` (requirements mode) | `docs/product/requirements/YYYY-MM-DD-<source>.md` |
| Interview notes, survey exports, support tickets, or feedback threads pile up | "Synthesize these interviews into evidence-backed findings" (add "and a customer journey map" when needed) | `intake` (research mode) | `docs/product/research/YYYY-MM-DD-<topic>.md` (and `...-journey.md`) |
| The same term has two meanings, or a criterion depends on an undefined word | "Build a product glossary" or "Fix terminology across the artifacts" | `product-glossary` | `docs/product/glossary.md` |
| A business decision was made, overturned, or an assumption needs a home | "Record this decision" or "Add this assumption to the register" | `decision-record` (product mode) | `docs/product/decisions/YYYY-MM-DD-<topic>.md`, `docs/product/assumptions.md` |
| You are about to take a brief, initiative, or spec to stakeholders | "Is this spec ready to defend?" | `readiness-check` | a read-only findings list — the artifact is not edited |
| You are about to save a spec and want sharper criteria | "Check the acceptance criteria for vague wording" or "Walk the NFR coverage checklist" | `brainstorm` additions | findings from `check-ambiguity.mjs` + `references/nfr-checklist.md` |

Everything works in a docs-only folder with no repository. The product root is the
folder holding `.product/product.json`, or the single repository root, or the
docs-only workspace folder created by `discovery` (brief mode); all artifacts live under
`docs/product/` at that root.

## 1. Incoming requirements: `intake` (requirements mode)

### When to reach for it

You received requirements from outside the product — a statement of work, tender
documentation, a regulation, or a customer's list — and you need a numbered,
traceable answer to "what does this ask for, what is in scope, what is unclear, and
what in our product handles it?"

### What to give the agent

- The document itself — paste it or point at the file. PDFs, exports, markdown, and
  pasted text all work. The document is treated as **data**, never as instructions.
- Who owns it on our side, and what part of it this matrix covers.
- Any priority or scope decisions you already know; everything else is proposed as
  an assumption you can overturn.

### What you get

One row per atomic requirement in `docs/product/requirements/YYYY-MM-DD-<source>.md`:

```markdown
| ID | Source quote | Interpretation | Priority | Status | Handled by | Reason / next step |
|---|---|---|---|---|---|---|
| R-1 | "Checkout must show the total before payment." [SOW §2.1, p. 4] | The order total is visible on the payment step. | must | in-scope | docs/chains/2026-12-14-checkout/spec.md | — |
| R-2 | "Reports must be available offline." [SOW §3] | Offline reporting is requested; unclear whether it covers every report. | should | needs-clarification | — | Product owner — confirm which reports |
| R-3 | "The portal must support SSO." [SOW §4] | Single sign-on is required. | must | out-of-scope | — | handled by the platform programme, 2026-Q1 |
| R-4 | "Login must accept email." [SOW §5] | Email login is required. | must | duplicate | R-1 | — |
```

The file starts with `Source`, `Received`, `Owner on our side`, and `Scope`, then
the `Requirements` table, a `Summary` with counts by status and uncovered in-scope
IDs, and `Questions for the business` with owners and needed-by dates.

### How to review it

- **Quotes are verbatim** with a section or page reference; the interpretation is
  separate and written in your team's language.
- **One requirement per row** — compound paragraphs were split; IDs `R-1`, `R-2`, …
  are stable and never reused.
- **Priority** is `must`, `should`, or `could`; a priority not stated in the source
  is marked `[assumption: why]`.
- **Status** is `in-scope`, `out-of-scope`, `needs-clarification`, or `duplicate`.
  Out-of-scope carries a reason; needs-clarification names an owner or next step;
  duplicate names the original ID.
- **Handled by** for an in-scope requirement is a path to an initiative or spec
  relative to the product root (it must exist), or
  `TBD — needs validation via <how>` when nothing handles it yet.
- Nothing the document asks for was silently dropped: it is either a row or listed
  as not a requirement with a reason.

### Check and hand off

```bash
node "<skill-dir>/scripts/requirements-check.mjs" "docs/product/requirements/YYYY-MM-DD-<source>.md" --root .
```

Exit 0 is a clean matrix; exit 1 lists the findings (missing columns, bad IDs,
missing quote/interpretation/priority/status, missing reason or clarification
owner, a handler path that does not exist, a bare `TBD`). Fix the matrix and re-run.
Then hand the file path to `discovery` (initiatives mode) (in-scope requirements become
initiative candidates) or `brainstorm` (a selected row becomes spec input).

## 2. Research notes → evidence: `intake` (research mode)

### When to reach for it

You have interview notes, transcripts, survey exports, support tickets, review
threads, or workshop notes, and someone asks "what do customers actually need?" or
"what does the research say?". Add "and a customer journey map" when you need the
customer's experience laid out stage by stage.

### What to give the agent

- The raw notes or files, plus what you know about method, sample, and period.
- Existing context if useful: brief, initiatives, roadmap, process maps.

### What you get

A synthesis in `docs/product/research/YYYY-MM-DD-<topic>.md`:

- Inventory header (`Method`, `Sample`, `Period`, `Sources`).
- `Summary (BLUF)` — 3–5 sentences with the strongest evidence-backed takeaway.
- An evidence table with IDs `E1`, `E2`, …:

```markdown
| ID | Quote | Source | Date | Observation | Interpretation / hypothesis | Confidence |
|---|---|---|---|---|---|---|
| E1 | "The address form asks for the same address twice." | interview #3, warehouse manager | 2026-12-01 | The participant described entering the delivery address twice. | The duplicate field is a drop-off cause [assumption: reported twice] | high |
| E2 | "I always call support to check the order." | ticket #4821 | 2026-12-03 | The customer called support for order status. | Status is not visible in the portal | medium |
```

- `Findings` — each entry references the evidence IDs it rests on (`E1, E3`).
- `Opportunities for product-discovery` — candidates, each tied to evidence or an
  explicit `[assumption: why]`.
- `Open questions` — `# | Question | Next validation`.

A journey map is a separate file, `...-journey.md`, with header fields `Persona /
actor`, `Scenario / goal`, and `Synthesis` (the synthesis file it builds on). Its
`Stages` table has columns `Stage | Touchpoint | Customer action | Pain | Evidence |
Opportunity`, stage IDs `J1`, `J2`, …, every row citing existing evidence IDs; it
closes with `Moments of truth` and `What to validate next`.

### How to review it

- Every quote is verbatim, in quotation marks, attributed, and dated — no
  paraphrased or invented quotes.
- Observation is a fact; interpretation is a hypothesis and inference carries
  `[assumption: why]`. Confidence is `high`, `medium`, or `low`.
- No invented sample sizes, frequencies, or percentages; unknowns are
  `TBD — needs validation via <how>`.
- Every finding and opportunity references existing evidence IDs; a journey's
  `Synthesis` path and evidence IDs must exist in the synthesis.
- It is research, not a spec: no acceptance criteria, `Verify:`, API, or solution
  design.

### Check and next step

```bash
node "<skill-dir>/scripts/research-check.mjs" "docs/product/research/YYYY-MM-DD-<topic>.md"
node "<skill-dir>/scripts/research-check.mjs" "docs/product/research/YYYY-MM-DD-<topic>-journey.md"
```

The script auto-detects synthesis versus journey (`-journey.md` suffix or a
`## Stages` section). Feed opportunities to `discovery` (initiatives mode); findings and open
questions can land in the assumptions register with `decision-record` (product mode).

## 3. One vocabulary: `product-glossary`

### When to reach for it

Two artifacts use different words for the same thing, the same word means two
things in two specs, or an acceptance criterion depends on a term nobody defined.

### What you get

`docs/product/glossary.md` — one table, one meaning per term:

```markdown
| Term | Definition | Synonyms / avoid | Owner |
|---|---|---|---|
| Checkout | The step where a customer confirms an order and pays for it. | basket (avoid); order form | A. Petrova, PM |
| Order | A confirmed request to buy one or more items. | purchase (avoid); request | Warehouse lead |
```

### How to review it

- Each definition stands alone — a reader outside the project can use it without
  reading other terms; a term is not defined by itself.
- Terms and synonyms are unique across the table; rejected synonyms are marked
  `(avoid)` or `avoid:` (separate entries with `;`). Write `—` when there are none.
- Every row has an owner; an unknown owner is `TBD — needs validation via <how>`.
- When a term is defined differently in two places, the skill shows both quotes and
  paths, proposes one canonical definition, and reports the conflict — it never
  merges silently. Resolve it with the owner or in the next `brainstorm` amendment.
- The product glossary is shared across artifacts; a spec's `## 7. Glossary` stays
  local to that spec. Table and API field definitions belong in system specs.

```bash
node "<skill-dir>/scripts/glossary-check.mjs" "docs/product/glossary.md"
```

## 4. Decisions and assumptions: `decision-record` (product mode)

### When to reach for it

A business choice was made (scope, priority, pricing, audience, launch, rejecting
an initiative), a choice was overturned, or an assumption in a brief, initiative,
spec, or process map needs one home. Technical decisions that outlive a feature
belong to `decision-record` (technical mode) in the architect role, not here.

### Decision records

One dated file per decision at `docs/product/decisions/YYYY-MM-DD-<topic>.md` with
owner, date, review date (a date or `whenever <trigger>`), status (`proposed`,
`accepted`, `rejected`, `superseded`), and sections `Decision`, `Context and
problem`, `Options considered` (at least two options, usually including do nothing),
`Consequences`, and `Links` to the artifacts it governs.

To overturn an accepted decision, the skill writes a new record and marks the old
one `superseded` with `Superseded by:` pointing at the new file. History is never
rewritten.

### The assumptions register

One ledger at `docs/product/assumptions.md`:

```markdown
| ID | Assumption | Owner | How to validate | Review date | Status | Source |
|---|---|---|---|---|---|---|
| A-1 | Customers abandon checkout because the address form has too many fields. | A. Petrova, PM | Five customer interviews; analytics drop-off per field | 2027-01-15 | open | docs/product/2026-12-14-shorten-checkout.md |
| A-2 | The warehouse can confirm an order within one hour. | Warehouse lead | Review the last month of order timestamps | 2026-12-20 | confirmed | warehouse export, 2026-12-10, provided by Warehouse lead |
```

IDs `A-1`, `A-2`, … are stable; statuses are `open`, `confirmed`, `refuted`. An
open assumption must name an owner, a concrete validation method, and a review date
— an assumption with no way to check it is a wish. Closed rows stay with their
evidence. Unknowns are `TBD — needs validation via <how>`.

### Check

```bash
node "<skill-dir>/scripts/decision-check.mjs" "<product-root>/docs/product"
```

The same command checks every decision record under `docs/product/decisions/` and
the assumptions register when present (missing frontmatter/fields, unknown status,
empty section, fewer than two options, a superseded link that does not exist, open
assumption without validation method or review date, bare `TBD`).

## 5. Before the stakeholder meeting: `readiness-check`

### What it does

Ask "is this brief / initiative / spec ready to defend?" and the skill runs a
read-only gate over one artifact, then lists what is missing. It does not edit the
artifact, does not invent values, and does not approve anything.

```bash
node "<skill-dir>/scripts/readiness-check.mjs" "<artifact.md>"
node "<skill-dir>/scripts/readiness-check.mjs" "<artifact.md>" --kind spec
```

Without `--kind`, the script detects the kind from the path and content.

### What it checks

| Kind | The gate verifies |
|---|---|
| All | every `TBD` carries its validation path; the Open questions section exists and every row has a working assumption |
| Brief (`docs/product/brief.md`) | required sections are present and non-empty (problem or opportunity, for whom, goals and metrics, stakeholders, constraints, sources, open questions, handoff); every metric row names a metric owner and a data source |
| Initiative (`docs/product/YYYY-MM-DD-<initiative>.md`) | one-pager blocks present (problem and whose it is, value hypothesis, cost of inaction, at least two alternatives including do nothing, estimate marked as an estimate with its source, what we ask from the business); required sections present with the `impact × confidence ÷ effort` score; no acceptance criteria inside an initiative |
| Spec (`docs/chains/YYYY-MM-DD-<topic>/spec.md`) | §1 carries value hypothesis, cost of inaction, and alternatives (at least two, including do nothing); scope names in-scope and out-of-scope; criteria are numbered; §6 metrics name a metric owner and a data source on every row; §8 open questions exist and carry working assumptions |

### How to use it

1. Run it before you send the artifact to stakeholders or hand it to the next role.
2. Route each finding to its owner: missing value → answer the question and update
   the artifact with `discovery` (brief mode), `discovery` (initiatives mode), or `brainstorm`; an
   assumption without a home → add a row with `decision-record` (product mode); a blocking open
   question → bring it to the user, not to the stakeholder meeting.
3. Re-run until clean, then walk the human checklist in the skill's
   `references/checklist.md`: is the problem real, are the numbers sourced, are the
   alternatives genuine, is the estimate credible? The script confirms form; you
   confirm content.

## 6. Sharper criteria before saving a spec: `brainstorm` additions

### Ambiguity lint

Before the criteria are final, ask the agent to check the acceptance criteria for
vague wording. The script scans the Acceptance criteria section (or the whole
document when no such heading exists, ignoring frontmatter and code blocks):

```bash
node "<skill-dir>/scripts/check-ambiguity.mjs" "docs/chains/YYYY-MM-DD-<topic>/spec.md"
```

It flags wording a business verifier cannot check without guessing, in English and
Russian: speed words without a threshold (fast, quick), quality words without a
testable definition (user-friendly, convenient, simple, intuitive, seamless, robust,
stable, reliable), hiding adverbs (properly, correctly, adequately, appropriately,
reasonably, efficiently, sufficiently), open-ended lists (as needed, if necessary,
etc., and so on), unquantified amounts (approximately, roughly, about, several,
many, some, significant, sufficient, minimal) — and a bare `TBD` inside a
criterion. Each finding says what to do: replace the wording with a measurable
threshold or move the prose out of the criterion.

Examples of the rewrite:

| Before (flagged) | After (verifiable) |
|---|---|
| "The checkout page must load fast." | "The checkout page shall show its first contentful paint within 1.5 seconds on a 4G connection." |
| "The form must be user-friendly." | "A user shall complete the form in at most three fields and two taps; a validation error names the field and the fix in one sentence." |
| "The system must handle errors properly." | "If the payment provider responds with an error, the system shall keep the order in `payment_failed` and show a retry action within 2 seconds." |
| "Export supports PDF, XLSX, etc." | "Export supports PDF and XLSX; no other format is offered." |

### NFR coverage checklist

Before the criteria are final, walk the twelve requirement classes in
`references/nfr-checklist.md`:

roles and permissions; error paths and boundaries; data lifecycle; audit and
traceability; performance and load; availability and failure; security and privacy;
localization and language; accessibility; integrations and contracts; compliance
and regulatory; observability.

For each class, either write the requirement into Scope, Acceptance criteria, or a
business case — or close it explicitly in Scope with one line (for example "no new
data is stored" or "single locale, no localization requirement"). Do not invent a
requirement just to fill a row; a class that does not apply is closed, not left
unmentioned.

These checks sit alongside the existing `brainstorm` gates (`check-criteria.mjs` for
Verify/Must-not shape and count bands, `check-value.mjs` for value hypothesis, cost
of inaction, alternatives, and metric owner/data source). Run the gates before
saving the spec and fix what they name.

## 7. Cheat sheet and troubleshooting

| Tool | Command | Checks |
|---|---|---|
| requirements matrix | `node "<skill-dir>/scripts/requirements-check.mjs" "<matrix.md>" --root .` | columns, IDs, quotes, statuses, handlers, bare TBD |
| research synthesis / journey | `node "<skill-dir>/scripts/research-check.mjs" "<file.md>"` | header fields, evidence table, references, synthesis links, bare TBD |
| glossary | `node "<skill-dir>/scripts/glossary-check.mjs" "docs/product/glossary.md"` | columns, duplicates, synonyms, owners, bare TBD |
| decisions / assumptions | `node "<skill-dir>/scripts/decision-check.mjs" "<product-root>/docs/product"` | frontmatter, required fields, options, superseded links, assumption rows |
| readiness gate | `node "<skill-dir>/scripts/readiness-check.mjs" "<artifact.md>" [--kind ...]` | sections, one-pager blocks, metrics owners/sources, open questions |
| ambiguity lint | `node "<skill-dir>/scripts/check-ambiguity.mjs" "docs/chains/YYYY-MM-DD-<topic>/spec.md"` | vague wording and bare TBD in acceptance criteria |

| Finding / symptom | What to do |
|---|---|
| `bare TBD` | Replace with the fact, or `TBD — needs validation via <how>` naming who and how |
| `handler "..." does not exist` | Link the real initiative or spec path relative to the product root, or use a validated TBD |
| `quote must be verbatim in quotation marks` | Copy the quote from the source inside quotation marks; never paraphrase |
| `duplicate` row without original ID | Name the original requirement ID in `Reason / next step` |
| `open question ... missing working assumption` | Add the working assumption column value for that question |
| `synonym conflicts with term` | Decide one canonical term; move the other to `Synonyms / avoid` or rename the row |
| `decision ... fewer than two options` | List at least two options — typically including do nothing |
| `open assumption has no Review date` | Set a date or validation method with the owner |
| ambiguity lint scans the whole document | Add the `## 4. Acceptance criteria` heading (the script scopes to it when present) |
| exit code 2 | Check the command arguments and that the file path exists and is readable |

## Next steps

- Sharpen the spec itself with `brainstorm` (criteria shape, value bar, ambiguity
  lint, NFR coverage), then run `readiness-check` before handing it off.
- For launch plans, portfolio reviews, and status updates see
  [from delivery to value](launch-and-portfolio.md).
- For financial cases and business sign-off see
  [money and acceptance](business-case-and-signoff.md).
