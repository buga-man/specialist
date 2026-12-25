/**
 * Tests for weave-ledger.mjs — the decision ledger (accepted, rejected, why).
 * Run: node --test skills/kb-weave/scripts/lib/weave-ledger.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { REASON_MAX, WEAVE_LEDGER_SCHEMA, entriesOfWave, entryFindings, highestWave, isSafeEvidencePath, mergeDecisions, normalizeEntry, serializeLedger, parseLedger } from "./weave-ledger.mjs";

test("ledger: normalization keeps the declared fields, one-line reasons, sorted order and no prose", () => {
  const entry = normalizeEntry({
    path: "docs/a.md",
    accepted: [{ target: "docs/b.md", type: "related", reason: "pallet\n  dock shared" }],
    rejected: [{ target: "docs/c.md", reason: "unrelated" }],
    metadata: { status: "approved", docType: "spec" },
    bodyEdits: [{ kind: "related-block", summary: "added two links" }],
    proposals: [{ kind: "split", target: "docs/a.md", reason: "two unrelated sections" }],
    digests: { authored: true },
    prose: "this field must not survive",
  });
  assert.equal(entry.reason, undefined);
  assert.equal(entry.prose, undefined);
  assert.equal(entry.accepted[0].reason, "pallet dock shared"); // one line
  assert.deepEqual(entry.accepted[0], { target: "docs/b.md", type: "related", reason: "pallet dock shared" });
  assert.deepEqual(Object.keys(entry), [
    "path",
    "hash",
    "wave",
    "candidateDigest",
    "planBytes",
    "accepted",
    "rejected",
    "metadata",
    "bodyEdits",
    "proposals",
    "reciprocal",
    "digests",
  ]);
  assert.deepEqual(entry.digests, { authored: true });
  assert.deepEqual(entry.metadata, { "doc-type": "spec", status: "approved" }); // docType is written as doc-type
  assert.deepEqual(entry.proposals, [{ kind: "split", target: "docs/a.md", reason: "two unrelated sections" }]);
});

test("ledger: the findings name an edge type outside the closed list, a bad field name and a value outside the taxonomy", () => {
  const entry = normalizeEntry({
    path: "docs/a.md",
    accepted: [{ target: "B-1", type: "depends-on", reason: "hyphen", evidence: { path: "docs/a.md", line: 3 } }],
    metadata: { "doc-type": "invented", status: "approved", "evil\nstatus": "x", owner: "me" },
  });
  const unapproved = entryFindings(entry, {});
  assert.deepEqual(unapproved.map((f) => f.rule).sort(), ["edge-type", "field-name", "unapproved-taxonomy", "unapproved-taxonomy"]);
  const outside = entryFindings(entry, { docTypes: ["spec"], statuses: ["draft"] });
  assert.deepEqual(outside.map((f) => [f.rule, f.field]).sort(), [
    ["edge-type", "depends-on"],
    ["field-name", "evil\nstatus"],
    ["unknown-doc-type", "doc-type"],
    ["unknown-status", "status"],
  ]);
  assert.deepEqual(entryFindings(normalizeEntry({ path: "docs/a.md", accepted: [{ target: "B-1", type: "related", reason: "r", evidence: { path: "docs/a.md", line: 3 } }], metadata: { "doc-type": "spec" } }), { docTypes: ["spec"] }), []);
});

test("ledger: a decision at the current hash is kept, the hash always comes from the index", () => {
  const hashes = new Map([["docs/a.md", "h-now"]]);
  const merged = mergeDecisions({
    previous: [],
    incoming: [{ path: "docs/a.md", hash: "h-old", accepted: [{ target: "docs/b.md", type: "related", reason: "r" }] }],
    hashes,
  });
  assert.equal(merged.entries.length, 1);
  assert.equal(merged.entries[0].hash, "h-now"); // never the caller's hash
  assert.deepEqual(merged.skipped, []);
});

test("ledger: an unknown path is skipped and reported; a second record at the same hash is byte-identical", () => {
  const hashes = new Map([["docs/a.md", "h1"]]);
  const first = mergeDecisions({
    previous: [],
    incoming: [
      { path: "docs/a.md", rejected: [{ target: "docs/x.md", reason: "noise" }] },
      { path: "docs/gone.md", accepted: [] },
    ],
    hashes,
  });
  assert.deepEqual(first.skipped, ["docs/gone.md"]);
  const json = serializeLedger(first.entries);
  const parsed = parseLedger(json);
  assert.equal(parsed.corrupt, false);
  const second = mergeDecisions({
    previous: parsed.entries,
    incoming: [{ path: "docs/a.md", rejected: [{ target: "docs/x.md", reason: "noise" }] }],
    hashes,
  });
  assert.equal(serializeLedger(second.entries), json);
});

test("ledger: a wave is stamped, kept on a re-record at the same hash, and a v1 ledger reads with no wave", () => {
  const hashes = new Map([["docs/a.md", "h1"], ["docs/b.md", "h2"]]);
  const first = mergeDecisions({ previous: [], incoming: [{ path: "docs/a.md" }], hashes });
  assert.equal(first.wave, 1);
  assert.equal(first.entries[0].wave, 1);

  const explicit = mergeDecisions({ previous: first.entries, incoming: [{ path: "docs/b.md" }], hashes, wave: 7 });
  assert.equal(explicit.wave, 7);
  assert.equal(explicit.entries.find((entry) => entry.path === "docs/b.md").wave, 7);

  const opened = mergeDecisions({
    previous: explicit.entries,
    incoming: [{ path: "docs/c.md" }],
    hashes: new Map([["docs/c.md", "h3"]]),
  });
  assert.equal(opened.wave, 8); // the highest existing wave plus one

  // A re-record at the hash the entry already carries keeps its wave.
  const again = mergeDecisions({ previous: first.entries, incoming: [{ path: "docs/a.md" }], hashes });
  assert.equal(again.entries[0].wave, 1);
  assert.equal(serializeLedger(again.entries), serializeLedger(first.entries));

  // A ledger written before waves existed still reads; its entries carry no wave.
  const legacy = parseLedger(JSON.stringify({ schema: 1, entries: [{ path: "docs/a.md", hash: "h1" }] }));
  assert.equal(legacy.corrupt, false);
  assert.equal(legacy.entries[0].wave, null);
  assert.equal(highestWave(legacy.entries), 0);
  assert.equal(entriesOfWave(legacy.entries, 0).length, 1);
  assert.equal(entriesOfWave([{ path: "docs/a.md", wave: 2 }], 2).length, 1);
});

test("ledger: a reason is mandatory and one line — an empty or over-long reason is a finding", () => {
  const entry = normalizeEntry({
    path: "docs/a.md",
    accepted: [
      { target: "docs/b.md", type: "related", reason: "  ", evidence: { path: "docs/a.md", line: 3 } },
      { target: "docs/c.md", type: "related", reason: "x".repeat(REASON_MAX + 1), evidence: { path: "docs/a.md", line: 4 } },
      { target: "docs/d.md", type: "related", reason: "the one good edge", evidence: { path: "docs/a.md", line: 5 } },
    ],
    rejected: [{ target: "docs/e.md", reason: "" }],
  });
  assert.deepEqual(
    entryFindings(entry, {}).map((finding) => [finding.rule, finding.field]).sort(),
    [
      ["empty-reason", "docs/b.md"],
      ["empty-reason", "docs/e.md"],
      ["long-reason", "docs/c.md"],
    ],
  );
  const atTheLimit = normalizeEntry({ path: "docs/a.md", accepted: [{ target: "docs/b.md", type: "related", reason: "x".repeat(REASON_MAX), evidence: { path: "docs/a.md", line: 3 } }] });
  assert.deepEqual(entryFindings(atTheLimit, {}), []);
});

test("ledger: a rejection may carry a class; a class outside the list is a finding", () => {
  const entry = normalizeEntry({
    path: "docs/a.md",
    rejected: [
      { target: "docs/b.md", reason: "the index page mentions the host", class: "index-page" },
      { target: "docs/c.md", reason: "no class at all" },
      { target: "docs/d.md", reason: "an invented class", class: "because-i-said-so" },
    ],
  });
  assert.deepEqual(entry.rejected.map((item) => item.class), ["index-page", undefined, "because-i-said-so"]);
  const findings = entryFindings(entry, {});
  assert.deepEqual(findings.map((finding) => [finding.rule, finding.field]), [["unknown-rejection-class", "because-i-said-so"]]);
});

test("ledger: the reciprocal writes of a decision are kept, sorted and deduplicated", () => {
  const entry = normalizeEntry({
    path: "docs/a.md",
    reciprocal: [
      { to: "docs/b.md", type: "related", reason: "the other side" },
      { to: "docs/b.md", type: "related", reason: "a duplicate" },
      { to: "docs/c.md", type: "decisions", reason: "  spread\n  over lines " },
      { to: "", type: "related", reason: "no target" },
    ],
  });
  assert.deepEqual(entry.reciprocal, [
    { to: "docs/b.md", type: "related", reason: "the other side" },
    { to: "docs/c.md", type: "decisions", reason: "spread over lines" },
  ]);
  assert.deepEqual(normalizeEntry({ path: "docs/a.md" }).reciprocal, []);
});

test("ledger: the wider vocabulary, the provenance and the evidence reference", () => {
  const entry = normalizeEntry({
    path: "docs/a.md",
    accepted: [
      { target: "docs/b.md", type: "addresses", reason: "phase 0.4 answers the signal", provenance: "explicit", evidence: { path: "docs/a.md", line: 12 } },
      { target: "docs/c.md", type: "governs", reason: "the protocol the signals follow", provenance: "protocol", evidence: { path: "docs/a.md", line: 13 } },
    ],
  });
  assert.deepEqual(entry.accepted[0], {
    target: "docs/b.md",
    type: "addresses",
    reason: "phase 0.4 answers the signal",
    provenance: "explicit",
    evidence: { path: "docs/a.md", line: 12 },
  });
  assert.deepEqual(entryFindings(entry, {}), []); // both types are in the closed list now
  const invented = normalizeEntry({ path: "docs/a.md", accepted: [{ target: "docs/b.md", type: "related", reason: "r", provenance: "because", evidence: { path: "docs/a.md", line: 12 } }] });
  assert.deepEqual(entryFindings(invented, {}).map((finding) => finding.rule), ["unknown-provenance"]);
  // An edge without an evidence reference is a refusal — the judgement cannot be re-checked.
  assert.deepEqual(entryFindings(normalizeEntry({ path: "docs/a.md", accepted: [{ target: "docs/b.md", type: "related", reason: "r" }] }), {}).map((finding) => finding.rule), ["missing-evidence"]);
});

test("ledger: parse reads a missing/an empty/corrupt ledger safely", () => {
  assert.deepEqual(parseLedger("").corrupt, false);
  assert.deepEqual(parseLedger("").entries, []);
  assert.deepEqual(parseLedger("{not json").corrupt, true);
  assert.deepEqual(parseLedger("{not json").entries, []);
  assert.deepEqual(parseLedger(JSON.stringify({ schema: 99, entries: [] })).corrupt, true);
  const ok = parseLedger(JSON.stringify({ schema: WEAVE_LEDGER_SCHEMA, entries: [{ path: "docs/a.md", hash: "h", accepted: [], rejected: [], metadata: {}, bodyEdits: [], digests: {} }] }));
  assert.equal(ok.corrupt, false);
  assert.equal(ok.entries.length, 1);
});

test("ledger: serialization sorts entries and fields deterministically", () => {
  const entries = [
    normalizeEntry({ path: "docs/b.md", hash: "h2", rejected: [{ target: "docs/z.md", reason: "r" }] }),
    normalizeEntry({ path: "docs/a.md", hash: "h1", metadata: { z: "1", a: "2" } }),
  ];
  const text = serializeLedger(entries);
  assert.equal(text, serializeLedger([...entries].reverse()));
  const parsed = JSON.parse(text);
  assert.deepEqual(parsed.entries.map((e) => e.path), ["docs/a.md", "docs/b.md"]);
  assert.deepEqual(Object.keys(parsed.entries[0].metadata), ["a", "z"]);
});

test("ledger: candidateDigest and planBytes survive normalization; absent ones default empty/null", () => {
  const carried = normalizeEntry({ path: "docs/a.md", candidateDigest: "abc123", planBytes: 42 });
  assert.equal(carried.candidateDigest, "abc123");
  assert.equal(carried.planBytes, 42);
  const bare = normalizeEntry({ path: "docs/a.md" });
  assert.equal(bare.candidateDigest, "");
  assert.equal(bare.planBytes, null);
  assert.equal(normalizeEntry({ path: "docs/a.md", planBytes: -1 }).planBytes, null);
});

test("ledger: an anchor is stored trimmed and omitted when empty", () => {
  const entry = normalizeEntry({
    path: "docs/a.md",
    accepted: [
      { target: "docs/b.md", type: "addresses", reason: "anchored", anchor: " 04-phase " },
      { target: "docs/c.md", type: "related", reason: "plain", anchor: "  " },
    ],
  });
  const anchored = entry.accepted.find((edge) => edge.target === "docs/b.md");
  const plain = entry.accepted.find((edge) => edge.target === "docs/c.md");
  assert.equal(anchored.anchor, "04-phase");
  assert.equal("anchor" in plain, false);
});

test("ledger: an unsafe evidence path is a finding and is dropped while the edge stays", () => {
  for (const bad of ["../secret.md", "docs/../../x.md", "docs/a.md\n- injected", "C:/x.md", "/etc/passwd", "docs\\a.md"]) {
    assert.equal(isSafeEvidencePath(bad), false, bad);
    const raw = { path: "docs/a.md", accepted: [{ target: "docs/b.md", type: "related", reason: "r", evidence: { path: bad, line: 4 } }] };
    assert.deepEqual(entryFindings(raw, {}).map((f) => f.rule), ["unsafe-evidence"], bad);
    const entry = normalizeEntry(raw);
    assert.equal(entry.accepted.length, 1); // the edge survives
    assert.equal(entry.accepted[0].evidence, undefined); // the reference is dropped
    assert.deepEqual(entryFindings(entry, {}).map((f) => f.rule), ["unsafe-evidence"], bad);
  }
  assert.equal(isSafeEvidencePath("docs/a.md"), true);
});
