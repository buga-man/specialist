/**
 * Tests for weave-report.mjs — the wave report under the report core.
 * Run: node --test skills/kb-weave/scripts/lib/weave-report.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderWeaveReport } from "./weave-report.mjs";

const ledger = () => [
  {
    path: "docs/a.md",
    hash: "h1",
    accepted: [
      { target: "docs/b.md", type: "related", reason: "shared pallet terms" },
      { target: "B-1", type: "depends_on", reason: "waits for the spec" },
    ],
    rejected: [{ target: "docs/c.md", reason: "only lexical overlap" }],
    metadata: { "doc-type": "spec", status: "approved" },
    bodyEdits: [{ kind: "related-block", summary: "added the Related block" }],
    proposals: [{ kind: "split", target: "docs/a.md", reason: "two unrelated sections" }],
    digests: { authored: true },
  },
];

const diff = "diff --git a/docs/a.md b/docs/a.md\n@@ -1,1 +1,3 @@\n+<!-- kb-weave:related -->\n+## Related\n+x\n-y\n";

const audit = () => ({
  documents: 10,
  canonicalDocuments: 8,
  brokenLinks: [],
  orphans: ["docs/a.md"],
  closureCandidates: [],
});

const coverage = () => ({ documents: 8, unprocessed: 0, stale: 0, pending: 1, linked: 2, mentioned: 1, noSuggestions: 4, verdict: "pass" });

const lint = () => ({ findings: [{ path: "docs/a.md", rule: "no-id", detail: "x" }] });

test("report: rendered under the report core with edges by type, metadata, digests, body edits, rejections, proposals", () => {
  const md = renderWeaveReport({
    ledgerEntries: ledger(),
    audit: audit(),
    coverage: coverage(),
    lint: lint(),
    diff,
    skipped: { mirrors: 1, excluded: 1 },
  });
  assert.match(md, /^## Summary/m);
  assert.match(md, /^## Findings/m);
  assert.match(md, /^## Verdict/m);
  assert.match(md, /^## Next actions/m);
  assert.match(md, /edges by type: depends_on 1, related 1/); // count desc, ties by type name
  assert.match(md, /metadata written: 2 field\(s\) in 1 document\(s\)/);
  assert.match(md, /digests authored: 1/);
  assert.match(md, /body edits: 1/);
  assert.match(md, /related-block: added the Related block/);
  assert.match(md, /rejections: 1/);
  assert.match(md, /docs\/c\.md — only lexical overlap/);
  assert.match(md, /proposals awaiting a human: 1/);
  assert.match(md, /split — docs\/a\.md: two unrelated sections/);
  assert.match(md, /skipped: 1 mirror\(s\), 1 excluded document\(s\)/);
});

test("report: a body edit quotes at most two removed and two added lines from the diff", () => {
  const long = [
    "diff --git a/docs/a.md b/docs/a.md",
    "@@ -1,1 +1,5 @@",
    "-old one",
    "-old two",
    "-old three",
    "+new one",
    "+new two",
    "+new three",
  ].join("\n");
  const md = renderWeaveReport({
    ledgerEntries: ledger(),
    audit: audit(),
    coverage: coverage(),
    lint: lint(),
    diff: long,
    skipped: { mirrors: 0, excluded: 0 },
  });
  assert.match(md, /before: old one \/ old two/);
  assert.match(md, /after: new one \/ new two/);
  assert.ok(!md.includes("old three"));
  assert.ok(!md.includes("new three"));
});

test("report: verdict is pass only when coverage passes and no broken edge exists", () => {
  const pass = renderWeaveReport({ ledgerEntries: ledger(), audit: audit(), coverage: coverage(), lint: lint(), diff, skipped: { mirrors: 0, excluded: 0 } });
  assert.match(pass, /^## Verdict\n\npass —/m);

  const broken = { ...audit(), brokenLinks: [{ path: "docs/a.md", target: "docs/gone.md" }] };
  const failed = renderWeaveReport({ ledgerEntries: ledger(), audit: broken, coverage: coverage(), lint: lint(), diff, skipped: { mirrors: 0, excluded: 0 } });
  assert.match(failed, /^## Verdict\n\nfail —/m);
  assert.match(failed, /broken link/);

  const badCoverage = { ...coverage(), verdict: "fail", stale: 1 };
  const failed2 = renderWeaveReport({ ledgerEntries: ledger(), audit: audit(), coverage: badCoverage, lint: lint(), diff, skipped: { mirrors: 0, excluded: 0 } });
  assert.match(failed2, /^## Verdict\n\nfail —/m);
  assert.match(failed2, /coverage/);
});

test("report: an unknown coverage verdict is reported as unknown, never as pass", () => {
  const md = renderWeaveReport({
    ledgerEntries: ledger(),
    audit: audit(),
    coverage: { ...coverage(), verdict: "unknown" },
    lint: lint(),
    diff,
    skipped: { mirrors: 0, excluded: 0 },
  });
  assert.match(md, /^## Verdict\n\nunknown —/m);
  assert.doesNotMatch(md, /^## Verdict\n\npass/m);
});

test("report: the summary names the wave and the ledger's history", () => {
  const md = renderWeaveReport({
    ledgerEntries: ledger(),
    audit: audit(),
    coverage: coverage(),
    lint: lint(),
    diff,
    skipped: { mirrors: 0, excluded: 0 },
    wave: { current: 3, total: 20, waves: 3 },
  });
  assert.match(md, /^Wave 3 over 1 judged document\(s\):/m);
  assert.match(md, /- ledger: 20 judged document\(s\) in 3 wave\(s\); this report covers wave 3/);
});

test("report: with no diff available the body edits say so", () => {
  const md = renderWeaveReport({
    ledgerEntries: ledger(),
    audit: audit(),
    coverage: coverage(),
    lint: lint(),
    diff: "",
    diffAvailable: false,
    skipped: { mirrors: 0, excluded: 0 },
  });
  assert.match(md, /body edits: 1 \(no diff available — quotes omitted\)/);
});

test("report: a broken link the wave wrote fails the verdict, a baseline one does not", () => {
  const broken = [{ path: "docs/a.md", target: "docs/gone.md" }];
  const waveBroken = renderWeaveReport({
    ledgerEntries: ledger(),
    audit: { ...audit(), brokenLinks: broken },
    coverage: coverage(),
    lint: lint(),
    diff,
    skipped: { mirrors: 0, excluded: 0 },
    waveBrokenLinks: broken,
    baselineBrokenLinks: [],
  });
  assert.match(waveBroken, /^## Verdict\n\nfail/m);
  assert.match(waveBroken, /- wave edges: 1 broken/);

  const baseline = renderWeaveReport({
    ledgerEntries: ledger(),
    audit: { ...audit(), brokenLinks: broken },
    coverage: coverage(),
    lint: lint(),
    diff,
    skipped: { mirrors: 0, excluded: 0 },
    waveBrokenLinks: [],
    baselineBrokenLinks: broken,
  });
  assert.match(baseline, /^## Verdict\n\npass/m);
  assert.match(baseline, /- baseline: 1 pre-existing broken link\(s\) outside the wave/);
});

test("report: the network, the precision and the cost lines", () => {
  const md = renderWeaveReport({
    ledgerEntries: ledger(),
    audit: audit(),
    coverage: coverage(),
    lint: lint(),
    diff,
    skipped: { mirrors: 0, excluded: 0 },
    network: {
      judged: 3,
      canonical: 10,
      documentsWithEdges: 2,
      edgesByType: { related: 2, depends_on: 1 },
      symmetric: 2,
      reciprocal: 1,
      orphans: 4,
      components: 2,
    },
    measurement: { accepted: 2, rejected: 3, candidates: 5, classes: { "not-the-object": 2, other: 1 }, planBytes: 1234 },
  });
  assert.match(md, /- network: judged 3 of 10 canonical, 2 document\(s\) with a typed edge, edges related 2, depends_on 1, reciprocal 1 of 2 symmetric, orphans 4, components 2/);
  assert.match(md, /- precision@5: 2 accepted of 5 candidate\(s\) \(40%\) — rejections by class: not-the-object 2, other 1/);
  assert.match(md, /- cost: plan 1234 byte\(s\), candidates 5, rejections 3/);
});

test("report: an empty wave still renders the core and says so", () => {
  const md = renderWeaveReport({ ledgerEntries: [], audit: audit(), coverage: coverage(), lint: lint(), diff: "", skipped: { mirrors: 0, excluded: 0 } });
  assert.match(md, /edges by type: none/);
  assert.match(md, /^## Verdict\n\npass/m);
});

test("report: reciprocal documents outside the batch are named with their quotes, and verify findings are listed", () => {
  const reciprocalDiff = [
    "diff --git a/docs/b.md b/docs/b.md",
    "@@ -1,1 +1,3 @@",
    "+<!-- kb-weave:related -->",
    "+- related: [A-1](a.md) — shared pallet terms",
  ].join("\n");
  const md = renderWeaveReport({
    ledgerEntries: ledger(),
    audit: audit(),
    coverage: coverage(),
    lint: lint(),
    diff: reciprocalDiff,
    skipped: { mirrors: 0, excluded: 0 },
    reciprocalDocuments: ["docs/b.md"],
    verifyFindings: [{ path: "docs/a.md", rule: "unsafe-evidence", field: "docs/z.md", detail: "not read" }],
  });
  assert.match(md, /- reciprocal documents \(written outside the batch\): 1/);
  assert.match(md, /  - docs\/b\.md/);
  assert.match(md, /after: <!-- kb-weave:related --> \/ - related: \[A-1\]\(a\.md\) — shared pallet terms/);
  assert.match(md, /- verify findings: 1/);
  assert.match(md, /docs\/a\.md — unsafe-evidence: not read/);
});
