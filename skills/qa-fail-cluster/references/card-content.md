## The human-layer rules

0. **The first line of "Summary" is always the context — `Where:` the screen/form the
   way the UI labels it (or the section/the source scenario of the requirement), and
   `Role:` the business role the user works under.** This narrows what the reader has
   to recall before the point. If the cluster spans several screens/roles — list the
   main ones, the rest as "and others". No UI (API, environment) — `Where:` names the
   service/surface. The same rule for the "Short, to forward" block of a question
   (`qa-requirement-questions`).
1. **The point first (BLUF).** The first sentence of "Summary" (after the Where/Role
   line) answers "what broke and how badly". Context, history, and caveats come after.
2. **No paths, no code, no HTTP codes, no test names, no DB fields.** Screens are
   named the way the UI labels them; roles — by their business names. Only cluster
   and question references are allowed.
3. **The forwardability test:** the "Summary" paragraph and the "Contradiction"
   section can be pasted into a chat with the PM without edits. If the rest of the
   file is needed to understand — rewrite.
4. **Length.** "Summary" — 3–5 sentences. "Contradiction" — at most one screen:
   2–5 topics, 2–5 risks.
5. **Terms — through the glossary below.** If a term cannot be avoided — explain it
   at first use.
6. **Non-judgmental.** "The product accepts a negative quantity", not "the devs
   forgot validation".

The substitution glossary for the human layer:

| Technical | Human |
|---|---|
| test failed, fail | the check did not pass |
| seed | the test data of the environment, recreating the test data |
| missing feature | the function (screen, button) is not implemented yet |
| open question | a decision is needed from the owner |
| locator, selector | the way the test finds an element on the screen |
| flaky | the test passes and fails with no product change |
| prototype | a temporary implementation, not accepted as final |
| canon, spec-based test | the expected behavior per the requirements |

## Sections — what goes where

- **Frontmatter** — only values from the enums (`status`, `type`, `impact`, `grade`,
  `authority`). Free text about the state goes into "Summary", not into `status:`.
  `n_fail`/`n_skip` — from the original run, recomputed at every analysis.
- **The type line under "Summary"** — do not mix the axes: the proof grade (how many
  independent sources), the decision (a QA hypothesis / an owner decision), the
  priority, and the **goal impact** (`impact`: `blocking` / `deferral-candidate` /
  `deferred-accepted` / `deferral-rejected` / `not-applicable` — the rules of
  `qa-failure-triage`). While
  the triage is not done — instead of the type line, a "⚠ Triage not done" block,
  `status: untriaged`, `type: undetermined`, `impact: undetermined`.
- **"The user-facing contradiction"** — only when there is a requirements-vs-product
  or requirements-vs-test divergence (the canon, the scope, a missing feature against
  the source, a defect against an explicit AC). For purely technical clusters
  (automation, seed, environment) — no such section, and "Summary" carries the phrase
  "No contradiction with the requirements — the product works as designed; the
  <test | data | environment> is wrong". Composition: "What the contradiction is"
  (topics as a list) → "What it threatens the business with" (a numbered list, bold
  leads) → "What is needed and from whom" (the role + the options + the question
  links). Several topics in one cluster — only if it is honestly one root; otherwise
  split.
- **Evidence E1..En** — mandatory for any cluster after the triage. Three parts
  each: *In plain words* (1–2 sentences, by the human-layer rules), *Technically*
  (the source, the fact, file:line, the request/response, the date), *Proves* (which
  hypothesis it supports or refutes). A list by default; a table — at more than 5
  evidence items or for an umbrella cluster. Never reuse an ID; a refuted evidence
  item is not deleted — it is marked.
- **The grade** — the evidence grading of `qa-analyze-test-run` (independent
  sources: 1 — suspicion, 2 — unconfirmed, ≥3 — confirmed). Under the
  evidence list — one line with the grade and the list of sources.
- **Hypotheses** — refuted ones stay in the table with "refuted <date>" and their
  evidence. This protects against re-checking the same version.
- **Risks** — only technical ones (testing, development, data) in "Risks and
  conclusions". Business risks — in the "Contradiction" section, without repetition.
- **Forecast** — all three parts: how it closes (who, what, when, how it will be
  confirmed), what happens if it is not solved (N fail, blocked features and demos,
  lost coverage), the likely outcome (the expected answer and its consequences for
  the tests / automation / seed).
- **Result** — until closure, one line "Not closed"; at closure — filled per the
  template.
- **History** — one line per event (created, status changed, a hypothesis refuted, a
  decision received, closed), newest first. The header and the sections are
  **rewritten** to the current state at the same time: no dated banners ("Appendix
  …", "Moved …") inside the body.
