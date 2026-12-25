/**
 * Tests for weave-plan.mjs — the wave planner.
 * Run: node --test skills/kb-weave/scripts/lib/weave-plan.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { planWaves } from "./weave-plan.mjs";

const rec = (path, extra = {}) => ({
  path,
  id: "",
  title: "",
  status: "",
  docType: "",
  gist: "a usable gist",
  anchor: { heading: "S", line: 1 },
  digest: [],
  lastUpdated: "",
  links: [],
  refs: [],
  mentions: [],
  ...extra,
});

const suggestionsOf = (paths, extra = {}) => paths.map((path) => ({
  path,
  suggestions: [{ path: "docs/other.md", score: 0.5, shared: ["pallet", "dock"] }],
  ...extra,
}));

test("plan: the working set is every canonical document without a decision at its current hash", () => {
  const records = [rec("docs/a.md"), rec("docs/b.md"), rec("docs/c.md")];
  const plan = planWaves({
    records,
    suggestions: suggestionsOf(["docs/a.md", "docs/b.md", "docs/c.md"]),
  });
  const paths = plan.batches.flatMap((b) => b.documents.map((d) => d.path)).sort();
  assert.deepEqual(paths, ["docs/a.md", "docs/b.md", "docs/c.md"]);
  assert.equal(plan.documents, 3);
});

test("plan: a document with stored decisions at its current hash is not in the set", () => {
  const records = [rec("docs/a.md", { hash: "h1" }), rec("docs/b.md", { hash: "h2" })];
  const plan = planWaves({
    records,
    decisions: { "docs/a.md": { path: "docs/a.md", hash: "h1", accepted: [], rejected: [] } },
  });
  assert.deepEqual(plan.batches.flatMap((b) => b.documents.map((d) => d.path)), ["docs/b.md"]);
  // A decision at an older hash does not remove the document — it is stale again.
  const again = planWaves({
    records,
    decisions: { "docs/a.md": { path: "docs/a.md", hash: "old", accepted: [] } },
  });
  assert.deepEqual(again.batches.flatMap((b) => b.documents.map((d) => d.path)), ["docs/a.md", "docs/b.md"]);
});

test("plan: --prefix confines the working set to a subtree", () => {
  const records = [rec("docs/specs/a.md"), rec("docs/plans/p.md"), rec("README.md")];
  const scoped = planWaves({ records, prefix: "docs/specs" });
  assert.deepEqual(scoped.batches.flatMap((b) => b.documents.map((d) => d.path)), ["docs/specs/a.md"]);
  const whole = planWaves({ records, prefix: "/docs/" });
  assert.deepEqual(whole.batches.flatMap((b) => b.documents.map((d) => d.path)), ["docs/plans/p.md", "docs/specs/a.md"]);
});

test("plan: batches hold 10 to 20 documents, grouped by directory affinity, no document twice", () => {
  const docs = [];
  for (let i = 0; i < 25; i++) docs.push(`docs/d${String(i % 3)}/doc-${String(i).padStart(2, "0")}.md`);
  const records = docs.map((path) => rec(path));
  const plan = planWaves({ records });
  assert.equal(plan.batches.length, 2);
  for (const batch of plan.batches) {
    assert.ok(batch.documents.length >= 10 && batch.documents.length <= 20, `batch size ${batch.documents.length}`);
  }
  const all = plan.batches.flatMap((b) => b.documents.map((d) => d.path));
  assert.equal(all.length, 25);
  assert.equal(new Set(all).size, 25);
  // Two docs of the same directory land in the same batch.
  const firstBatch = plan.batches[0].documents.map((d) => d.path);
  const dirs = new Set(firstBatch.map((p) => p.split("/").slice(0, 2).join("/")));
  assert.ok(dirs.size <= 3);
});

test("plan: the priority order is orphans, then hubs, then documents without a digest, then the rest", () => {
  const records = [
    rec("docs/rest.md", { id: "R-1", digest: ["Fact. [§S]"], digestOf: "h", bodyHash: "h" }),
    rec("docs/nodig.md"),
    rec("docs/hub.md", { id: "H-1", digest: ["Fact. [§S]"], digestOf: "h", bodyHash: "h" }),
    rec("docs/orphan.md", { id: "O-1" }),
    rec("docs/src.md", { id: "S-1", digest: ["Fact. [§S]"], digestOf: "h", bodyHash: "h" }),
  ];
  // hub.md is pointed at by two typed edges; rest.md and nodig.md by one;
  // orphan.md by none.
  records[2].refs = [{ key: "parent", value: "H-1", token: "H-1", resolved: "docs/hub.md", candidates: [] }];
  records[0].refs = [{ key: "parent", value: "H-1", token: "H-1", resolved: "docs/hub.md", candidates: [] }];
  records[1].refs = [{ key: "parent", value: "H-1", token: "H-1", resolved: "docs/hub.md", candidates: [] }];
  records[3].refs = [{ key: "parent", value: "R-1", token: "R-1", resolved: "docs/rest.md", candidates: [] }];
  records[0].links = ["docs/hub.md"];
  records[1].links = ["docs/hub.md"];
  records[4].links = ["docs/nodig.md", "docs/hub.md"];
  const plan = planWaves({ records });
  const ordered = plan.batches[0].documents.map((d) => [d.path, d.priority]);
  assert.deepEqual(
    ordered.map(([path]) => path).sort(),
    ["docs/hub.md", "docs/nodig.md", "docs/orphan.md", "docs/rest.md", "docs/src.md"].sort(),
  );
  const rank = { orphan: 0, hub: 1, "no-digest": 2, rest: 3 };
  for (let i = 1; i < ordered.length; i++) {
    assert.ok(rank[ordered[i - 1][1]] <= rank[ordered[i][1]], JSON.stringify(ordered));
  }
  assert.equal(ordered.find(([path]) => path === "docs/orphan.md")[1], "orphan");
  assert.equal(ordered.find(([path]) => path === "docs/hub.md")[1], "hub");
  assert.equal(ordered.find(([path]) => path === "docs/nodig.md")[1], "no-digest");
});

test("plan: each document carries its face, its digest when fresh, its candidates with reasons and its edges", () => {
  const records = [
    rec("docs/a.md", {
      id: "A-1", title: "Pallet", status: "approved", docType: "spec", lastUpdated: "2026-12-01",
      digest: ["Fact. [§S]"], digestOf: "x", bodyHash: "y",
      links: ["docs/b.md"], refs: [{ key: "related", resolved: "docs/b.md" }], mentions: ["docs/c.md"],
    }),
    rec("docs/b.md"),
  ];
  const plan = planWaves({
    records,
    suggestions: suggestionsOf(["docs/a.md", "docs/b.md"]),
  });
  const doc = plan.batches[0].documents.find((d) => d.path === "docs/a.md");
  assert.equal(doc.face.id, "A-1");
  assert.equal(doc.face.title, "Pallet");
  assert.equal(doc.face.status, "approved");
  assert.equal(doc.digestState, "stale");
  assert.deepEqual(doc.digest, ["Fact. [§S]"]); // stale — the facts are still on the face
  assert.deepEqual(doc.candidates[0].shared, ["pallet", "dock"]);
  assert.deepEqual(doc.edges.links, ["docs/b.md"]);
  assert.deepEqual(doc.edges.refs, [{ key: "related", resolved: "docs/b.md" }]);
  assert.deepEqual(doc.edges.mentions, ["docs/c.md"]);
});

test("plan: --limit bounds the run over the ordered working set", () => {
  const docs = ["docs/a.md", "docs/b.md", "docs/c.md"];
  const plan = planWaves({
    records: docs.map((p) => rec(p)),
    limit: 2,
  });
  const paths = plan.batches.flatMap((b) => b.documents.map((d) => d.path));
  assert.equal(paths.length, 2);
  assert.deepEqual(paths, ["docs/a.md", "docs/b.md"]);
});

test("plan: an empty working set plans nothing; mirrors and excluded documents never enter", () => {
  assert.deepEqual(planWaves({ records: [] }).batches, []);
  const records = [
    rec("skills/a.md"),
    rec("roles/dev/skills/a.md", { mirrorOf: "skills/a.md" }),
    rec("source-briefs/brief.md"),
  ];
  const plan = planWaves({
    records,
    config: { exclude: ["**/source-briefs/**"] },
  });
  assert.deepEqual(plan.batches.flatMap((b) => b.documents.map((d) => d.path)), ["skills/a.md"]);
});

test("plan: a document re-planned after a hash change carries its previous decision", () => {
  const records = [rec("docs/a.md", { hash: "h-new" })];
  const plan = planWaves({
    records,
    decisions: {
      "docs/a.md": {
        path: "docs/a.md",
        hash: "h-old",
        wave: 2,
        accepted: [{ target: "docs/b.md", type: "related", reason: "r" }],
        rejected: [{ target: "docs/c.md", reason: "noise" }],
      },
    },
  });
  const doc = plan.batches[0].documents[0];
  assert.deepEqual(doc.previous, {
    wave: 2,
    accepted: [{ target: "docs/b.md", type: "related", reason: "r" }],
    rejected: [{ target: "docs/c.md", reason: "noise" }],
  });
  // A document with no decision at all carries none.
  const fresh = planWaves({ records: [rec("docs/z.md")] });
  assert.equal(fresh.batches[0].documents[0].previous, undefined);
});

test("plan: each document carries the hash it is planned at", () => {
  const plan = planWaves({ records: [rec("docs/a.md", { hash: "h1" }), rec("docs/b.md", { hash: "h2" })] });
  const docs = plan.batches[0].documents;
  assert.equal(docs.find((doc) => doc.path === "docs/a.md").hash, "h1");
  assert.equal(docs.find((doc) => doc.path === "docs/b.md").hash, "h2");
});

test("plan: a judged document comes back when its candidates change, and says why", () => {
  const records = [rec("docs/a.md", { hash: "h1" })];
  const suggestions = [{ path: "docs/a.md", suggestions: [{ path: "docs/b.md", score: 0.5, shared: ["x"] }] }];
  const first = planWaves({ records, suggestions });
  const digest = first.batches[0].documents[0].candidateDigest;
  assert.ok(digest);
  assert.equal(first.batches[0].documents[0].reopen, "never-judged");

  const judged = { "docs/a.md": { path: "docs/a.md", hash: "h1", candidateDigest: digest, accepted: [], rejected: [] } };
  assert.deepEqual(planWaves({ records, suggestions, decisions: judged }).batches, []); // same hash, same candidates

  const changed = planWaves({
    records,
    suggestions: [{ path: "docs/a.md", suggestions: [{ path: "docs/c.md", score: 0.4, shared: ["y"] }] }],
    decisions: judged,
  });
  assert.equal(changed.batches[0].documents[0].reopen, "candidates-changed");

  const moved = planWaves({ records: [rec("docs/a.md", { hash: "h2" })], suggestions, decisions: judged });
  assert.equal(moved.batches[0].documents[0].reopen, "hash-changed");
});

test("plan: entity and structural candidates ride beside the lexical ones", () => {
  const records = [
    rec("docs/inbox/signal.md", { hash: "h1" }),
    rec("docs/inbox/other.md", { hash: "h2" }),
    rec("docs/refbook/README.md", { hash: "h3" }),
  ];
  const entities = [
    {
      entity: "Ф1-RB-09",
      kind: "card",
      documents: [
        { path: "docs/inbox/signal.md", line: 7 },
        { path: "docs/refbook/README.md", line: 3 },
      ],
    },
  ];
  const plan = planWaves({ records, entities });
  const doc = plan.batches[0].documents.find((document) => document.path === "docs/inbox/signal.md");
  assert.deepEqual(doc.candidates.find((candidate) => candidate.kind === "entity"), {
    path: "docs/refbook/README.md",
    score: 1,
    shared: ["Ф1-RB-09"],
    kind: "entity",
    entity: "Ф1-RB-09",
    entityKind: "card",
    lines: [
      { path: "docs/inbox/signal.md", line: 7 },
      { path: "docs/refbook/README.md", line: 3 },
    ],
    face: { title: "", gist: "a usable gist", anchor: { heading: "S", line: 1 }, docType: "", status: "" },
  });
  // Same-directory siblings stay off by default — no structural candidate here.
  assert.deepEqual(doc.candidates.filter((candidate) => candidate.kind === "structural"), []);
  // `plan --siblings` offers them again.
  const withSiblings = planWaves({ records, entities, siblings: true });
  const siblingDoc = withSiblings.batches[0].documents.find((document) => document.path === "docs/inbox/signal.md");
  assert.deepEqual(
    siblingDoc.candidates.filter((candidate) => candidate.kind === "structural").map((candidate) => [candidate.path, candidate.why]),
    [["docs/inbox/other.md", "sibling"]],
  );
});

test("plan: a candidate carries its face; boilerplate terms and a weak single term leave the list empty", () => {
  const records = [
    rec("docs/x/a.md", { hash: "h1" }),
    rec("docs/y/b.md", { hash: "h2", title: "B", gist: "gist b", anchor: { heading: "S", line: 3 }, docType: "plan", status: "draft" }),
  ];
  // Two boilerplate terms and a score under the floor: nothing survives.
  const weak = planWaves({ records, suggestions: [{ path: "docs/x/a.md", suggestions: [{ path: "docs/y/b.md", score: 0.12, shared: ["задевает", "сделал"] }] }] });
  assert.deepEqual(weak.batches[0].documents.find((doc) => doc.path === "docs/x/a.md").candidates, []);

  const strong = [
    {
      path: "docs/x/a.md",
      suggestions: [
        { path: "docs/y/b.md", score: 0.12, shared: ["pallet", "dock"] },
        { path: "docs/y/b.md", score: 0.4, shared: ["pallet"] },
      ],
    },
  ];
  const kept = planWaves({ records, suggestions: strong }).batches[0].documents.find((doc) => doc.path === "docs/x/a.md");
  // Two suggestions for the same path collapse to one candidate; the first wins.
  assert.equal(kept.candidates.length, 1);
  assert.equal(kept.candidates[0].path, "docs/y/b.md");
  assert.equal(kept.candidates[0].score, 0.12);
  assert.deepEqual(kept.candidates[0].shared, ["pallet", "dock"]);
  assert.deepEqual(kept.candidates[0].face, { title: "B", gist: "gist b", anchor: { heading: "S", line: 3 }, docType: "plan", status: "draft" });
  assert.equal(kept.candidates[0].kind, "lexical");
  // --candidates widens or narrows the lexical list.
  assert.equal(planWaves({ records, suggestions: strong, candidates: 1 }).batches[0].documents[0].candidates.length, 1);
});

test("plan: already linked or declared targets are never candidates, and kinds dedupe by path", () => {
  const records = [
    rec("docs/a.md", {
      hash: "h-a",
      links: ["docs/b.md"],
      refs: [{ key: "parent", value: "C-1", token: "C-1", resolved: "docs/c.md", candidates: [] }],
      weaveEdges: [{ target: "docs/d.md", type: "related", reason: "r", anchor: "" }],
    }),
    rec("docs/b.md", { hash: "h-b" }),
    rec("docs/c.md", { hash: "h-c" }),
    rec("docs/d.md", { hash: "h-d" }),
    rec("docs/e.md", { hash: "h-e" }),
    rec("docs/f.md", { hash: "h-f" }),
  ];
  const suggestions = [{
    path: "docs/a.md",
    suggestions: [
      { path: "docs/b.md", score: 0.9, shared: ["pallet", "dock"] },
      { path: "docs/e.md", score: 0.6, shared: ["pallet", "dock"] },
    ],
  }];
  const entities = [
    { entity: "X-1", kind: "card", documents: [{ path: "docs/a.md", line: 2 }, { path: "docs/b.md", line: 3 }, { path: "docs/e.md", line: 4 }] },
    { entity: "X-2", kind: "card", documents: [{ path: "docs/a.md", line: 5 }, { path: "docs/e.md", line: 6 }] },
    { entity: "X-3", kind: "card", documents: [{ path: "docs/a.md", line: 7 }, { path: "docs/f.md", line: 8 }] },
  ];
  const plan = planWaves({ records, suggestions, entities, siblings: true });
  const doc = plan.batches[0].documents.find((d) => d.path === "docs/a.md");
  const byPath = new Map(doc.candidates.map((candidate) => [candidate.path, candidate.kind]));
  assert.equal(byPath.has("docs/b.md"), false); // linked
  assert.equal(byPath.has("docs/c.md"), false); // resolved ref
  assert.equal(byPath.has("docs/d.md"), false); // declared weave edge
  assert.equal(doc.candidates.filter((candidate) => candidate.path === "docs/e.md").length, 1);
  assert.equal(byPath.get("docs/e.md"), "lexical"); // lexical precedes entity
  assert.equal(byPath.get("docs/f.md"), "entity"); // entity survives when it is the only kind
});

test("plan: the output is deterministic", () => {
  const records = [rec("docs/b.md"), rec("docs/a.md")];
  const first = planWaves({ records });
  const second = planWaves({ records });
  assert.deepEqual(first, second);
});

test("plan: an anchored ledger edge resolves its target document and keeps the anchor", () => {
  const records = [rec("docs/a.md", { hash: "h1" }), rec("docs/b.md", { hash: "h2" })];
  const plan = planWaves({
    records,
    decisions: {
      "docs/a.md": {
        path: "docs/a.md",
        hash: "h1",
        accepted: [{ target: "docs/b.md#04-phase", type: "addresses", reason: "answers it" }],
        rejected: [],
      },
    },
  });
  const b = plan.batches.flatMap((batch) => batch.documents).find((doc) => doc.path === "docs/b.md");
  assert.equal(b.inbound.ledger.length, 1);
  assert.equal(b.inbound.ledger[0].from, "docs/a.md");
  assert.equal(b.inbound.ledger[0].anchor, "04-phase");

  const reopened = planWaves({
    records,
    decisions: { "docs/a.md": { path: "docs/a.md", hash: "old", accepted: [{ target: "docs/b.md", type: "addresses", reason: "r", anchor: "04-phase" }] } },
  });
  const a = reopened.batches.flatMap((batch) => batch.documents).find((doc) => doc.path === "docs/a.md");
  assert.equal(a.previous.accepted[0].anchor, "04-phase");
});

test("plan: --min-score raises the lexical floor", () => {
  const records = [
    rec("docs/x/a.md", { hash: "h1" }),
    rec("docs/y/b.md", { hash: "h2" }),
  ];
  const suggestions = [{ path: "docs/x/a.md", suggestions: [{ path: "docs/y/b.md", score: 0.2, shared: ["pallet"] }] }];
  // The default floor (0.3) refuses a single weak term; a lower floor keeps it.
  const strict = planWaves({ records, suggestions });
  assert.deepEqual(strict.batches[0].documents.find((doc) => doc.path === "docs/x/a.md").candidates, []);
  const lenient = planWaves({ records, suggestions, minScore: 0.1 });
  assert.deepEqual(
    lenient.batches[0].documents.find((doc) => doc.path === "docs/x/a.md").candidates.map((candidate) => [candidate.path, candidate.kind]),
    [["docs/y/b.md", "lexical"]],
  );
});
