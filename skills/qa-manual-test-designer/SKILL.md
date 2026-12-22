---
name: qa-manual-test-designer
description: Design manual test cases and exploratory charters from specs (decision tables, state transitions, scenarios, risk prioritization, personas), derive UI cases from screenshots, mockups, or Figma exports via vision analysis, and explore a live web app through the Playwright MCP to collect page structure, form fields, validation rules, API endpoints, and user flows as input for cases. Use when manual cases, charters, UI-artifact cases, or live-app exploration are wanted; executable automated case design is test-design; test code is qa-test-writer.
---

# Manual and UI test-case designer

Design manual test cases and exploratory testing charters from a written specification,
or derive UI test cases from screenshots, mockups, and Figma exports. Automated test
code belongs to `qa-test-writer`, `qa-nfr-analyst`, and
`qa-test-writer`; the TEST-ID'd automated cases artifact belongs to
`test-design`; exploring a live app belongs to `qa-manual-test-designer`.

## Source modes

| Source | When | Method |
|---|---|---|
| Written spec, requirements, feature description | the usual manual design | Mode A — specification-based models |
| UI artifacts — screenshots (PNG, JPG, WebP), Figma exports (PNG, SVG, PDF), mockups, wireframes | UI artifacts are the only source | Mode B — vision analysis |

## Mode A — manual cases from a spec

Use these models to derive structured manual cases per ISO/IEC/IEEE 29119-4:

| Model | When to use | Output |
|---|---|---|
| Decision tables | multiple conditions affect the outcome (validation, business rules) | one case per rule column |
| State transitions | workflows, lifecycle states, session management | cases for valid and invalid transitions |
| Scenario models | user journeys, use-case flows | main, alternate, and exception flows |
| Classification trees | complex input spaces (user type × action × data state) | pairwise or coverage-based combinations |

Technique details — `references/test-design-techniques.md`.

**Risk-based prioritization** when time is limited — rank by business impact, change
frequency, complexity, and user exposure; output a P1/P2/P3 list with rationale and run
P1 first.

**Persona-based scenarios** — novice, power user, attacker, admin, mobile user; use
`references/personas.md` for concrete behaviors and goals.

**Exploratory charters** — mission statement, test areas, time-box (25/45/90 min),
notes template, debrief structure (what worked, what did not, risks, follow-ups);
templates by scenario in `references/exploratory-charters.md`.

Workflow: input → choose models → derive cases with preconditions, steps, expected
results → prioritize → optional charters and persona scenarios → output the case set,
charters, and session report template.

## Mode B — UI cases from visual artifacts

1. **Accept image paths** — the user provides explicit paths; never invent missing
   behavior.
2. **Identify UI elements** — fields, buttons, tables, modals, forms, navigation,
   links, icons.
3. **Semantic mapping** — infer possible user actions from labels, layout, and
   conventions; flag ambiguous elements for review.
4. **Generate scenarios** — cover form interactions, navigation flows, modal/dialog
   interactions, table/list operations, responsive layout, error states, loading
   states, accessibility (focus order, labels, contrast).

Patterns — `references/ui-element-patterns.md`; heuristics —
`references/visual-analysis-guide.md`.

The test cases are Record-class documents in the report contract v2
(`code-review`, `references/report-contract.md`): identity (the meta block) →
Summary (the case title line) → body (steps, expected) → status. Include visual
references for traceability:

```markdown
## TC-UI-001: Login form submission
**Visual ref:** Login form, center of screen (~50%, 40%)
**Elements:** Email input, Password input, "Sign In" button

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Enter valid email in Email field | Value accepted |
| 2 | Enter valid password | Value masked |
| 3 | Click "Sign In" | Redirect to dashboard |
```

Rules: prefer semantic element descriptions over coordinates; make no assumptions about
backend or dynamic behavior that the image does not show; note a design-vs-implementation
gap as design intent; do not modify source images; use the live app collector
(`qa-manual-test-designer`) when the running app must be explored.

## Outputs

| Output | Format | Use |
|---|---|---|
| Manual test case set | ID, title, steps, expected results, priority | structured execution |
| Exploratory charter | mission, areas, time-box, notes template | session planning |
| Session report | findings, bugs, risks, follow-ups | post-session debrief |
| UI test case set | meta block, title, steps, expected, visual refs | cases from UI artifacts |

Run `node scripts/check-case.mjs <case-or-charter-path>` before handoff (exit 0 clean, 1 findings naming the heading or field).

Run `node scripts/check-case.mjs <case-or-charter-path>` before handoff (exit 0 clean, 1 findings naming the heading or field).

## Live-app collection mode

When a live app must be explored before cases can be written, apply
`references/live-app-collection.md` through the Playwright MCP: collect structure,
fields, validation rules, endpoints, and flows into a UI spec feeding the case designers
and writers. Data-collection checklist — `references/data-collection-checklist.md`;
MCP patterns — `references/playwright-mcp-patterns.md`. Formalizing captured API
traffic is `qa-api-contract-curator`; running tests or mutating data is out of scope.

## Boundaries

Can do autonomously: design cases from specs or UI artifacts, create charters, apply
risk prioritization, derive persona scenarios, produce session report templates.

Requires confirmation: changing scope or priority set by stakeholders, overriding
organizational test policy or risk thresholds, assigning testers or scheduling sessions.

Will not do: write test automation code, execute tests or run exploratory sessions,
modify production code or environments, approve releases or sign-offs.

## References

| Topic | File |
|---|---|
| Test design techniques | `references/test-design-techniques.md` |
| Exploratory charter templates | `references/exploratory-charters.md` |
| Persona details and scenarios | `references/personas.md` |
| UI element patterns | `references/ui-element-patterns.md` |
| Visual analysis guide | `references/visual-analysis-guide.md` |
| Case and charter templates | `templates/test-case-template.md`, `templates/exploratory-charter-template.md` |
