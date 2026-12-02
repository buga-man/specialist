import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { auditCorpus, specDecisionIds, specLineToken } from "./check-corpus.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "check-corpus.mjs");

const adr = (no, slug, status, specLine) =>
  `# ADR-${no}: ${slug}\n\n- Date: 2026-12-01\n- Status: ${status}\n- Deciders: the user\n- Spec: ${specLine}\n\n## Context\n\nShort.\n\n## Decision\n\nWe will X.\n\n## Alternatives considered\n\n**Y** — pros / cons / why it lost.\n\n## Consequences\n\n- Positive: easier.\n- Negative: costs.\n`;

const INDEX = `# Decision index

| ADR | Title | Status | Date |
|---|---|---|---|
| ADR-0001 | The outbox is public | accepted | 2026-12-01 |
| ADR-0002 | Topic naming frozen | accepted | 2026-12-02 |
`;

const SPEC = `---
id: outbox-topic
parent: parent-topic
decisions: [ADR-0001, ADR-0002]
status: approved
---

# Outbox — implementation specification

## 3. Contracts
- The outbox table: public shape
`;

const CLEAN = {
  decisions: [
    { name: "0001-outbox-public.md", text: adr("0001", "The outbox is public", "accepted", "outbox-topic") },
    { name: "0002-topic-naming.md", text: adr("0002", "Topic naming frozen", "accepted", "outbox-topic") },
  ],
  index: { name: "README.md", text: INDEX },
  specs: [{ name: "2026-12-01-outbox-topic-implementation.md", text: SPEC }],
};

test("corpus: a consistent corpus passes", () => {
  assert.deepEqual(auditCorpus(CLEAN), []);
});

test("corpus: index ↔ file desyncs are named both ways", () => {
  const { findings } = { findings: auditCorpus({ ...CLEAN, index: { name: "README.md", text: INDEX.replace(/\n\| ADR-0002.*\n/, "\n") } }) };
  assert.match(findings.join("\n"), /0002-topic-naming\.md: no index row/);
  const ghost = auditCorpus({ ...CLEAN, decisions: [CLEAN.decisions[0]] });
  assert.match(ghost.join("\n"), /ADR-0002, which resolves to no file/);
});

test("corpus: a status outside the vocabulary is a finding", () => {
  const bad = { ...CLEAN, decisions: [CLEAN.decisions[0], { name: "0002-topic-naming.md", text: adr("0002", "T", "rejected", "outbox-topic") }] };
  assert.match(auditCorpus(bad).join(" "), /outside the lifecycle vocabulary/);
});

test("corpus: supersession checks target existence and forward order", () => {
  const sup = { ...CLEAN, decisions: [...CLEAN.decisions, { name: "0003-new-choice.md", text: adr("0003", "New choice", "superseded by ADR-0001", "outbox-topic") }] };
  const f1 = auditCorpus(sup).join("\n");
  assert.match(f1, /supersession points forward/);
  const missing = { ...CLEAN, decisions: [CLEAN.decisions[0], { name: "0002-topic-naming.md", text: adr("0002", "T", "superseded by ADR-0009", "outbox-topic") }] };
  const f2 = auditCorpus(missing).join("\n");
  assert.match(f2, /which the corpus does not carry/);
});

test("corpus: a Spec line resolving to nothing is a finding", () => {
  const orphan = { ...CLEAN, decisions: [CLEAN.decisions[0], { name: "0002-topic-naming.md", text: adr("0002", "T", "accepted", "no-such-spec#3") }] };
  assert.match(auditCorpus(orphan).join(" "), /resolves to no artifact/);
});

test("corpus: a one-way spec link (ADR names the spec, the spec does not carry it back) is a finding", () => {
  const oneway = {
    ...CLEAN,
    decisions: [CLEAN.decisions[0], { name: "0002-topic-naming.md", text: adr("0002", "T", "accepted", "outbox-topic") }],
    specs: [{ name: "2026-12-01-outbox-topic-implementation.md", text: SPEC.replace("decisions: [ADR-0001, ADR-0002]", "decisions: [ADR-0001]") }],
  };
  assert.match(auditCorpus(oneway).join(" "), /the link is one-way/);
});

test("corpus: a spec listing an ADR the corpus does not carry is a finding", () => {
  const ghost = {
    ...CLEAN,
    specs: [{ name: "2026-12-01-outbox-topic-implementation.md", text: SPEC.replace("decisions: [ADR-0001, ADR-0002]", "decisions: [ADR-0001, ADR-0099]") }],
  };
  assert.match(auditCorpus(ghost).join(" "), /which the corpus does not carry/);
});

test("corpus: no corpus is nothing to check, decided by the caller", () => {
  assert.deepEqual(auditCorpus({ decisions: [], index: null, specs: [] }).length, 0);
});

test("helpers: decisions frontmatter parses inline and list forms; spec tokens cut at the first stop", () => {
  assert.deepEqual(specDecisionIds("---\ndecisions: [ADR-0001, ADR-0002]\n---\n"), ["ADR-0001", "ADR-0002"]);
  assert.deepEqual(specDecisionIds("---\ndecisions:\n  - ADR-0001\n  - ADR-0002\n---\n"), ["ADR-0001", "ADR-0002"]);
  assert.deepEqual(specDecisionIds("---\nstatus: approved\n---\n"), []);
  assert.equal(specLineToken("# ADR\n\n- Spec: outbox-topic#3, graduated\n"), "outbox-topic");
});

test("CLI: findings exit 1, clean exits 0, an empty corpus dir is nothing to check", () => {
  const root = mkdtempSync(join(tmpdir(), "check-corpus-"));
  try {
    mkdirSync(join(root, "docs", "decisions"), { recursive: true });
    mkdirSync(join(root, "docs", "specs"), { recursive: true });
    writeFileSync(join(root, "docs", "decisions", "README.md"), INDEX, "utf8");
    writeFileSync(join(root, "docs", "decisions", "0001-outbox-public.md"), adr("0001", "The outbox is public", "accepted", "outbox-topic"), "utf8");
    writeFileSync(join(root, "docs", "decisions", "0002-topic-naming.md"), adr("0002", "T", "accepted", "outbox-topic"), "utf8");
    writeFileSync(join(root, "docs", "specs", "2026-12-01-outbox-topic-implementation.md"), SPEC, "utf8");

    const good = spawnSync(process.execPath, [SCRIPT, join(root, "docs", "decisions"), join(root, "docs", "specs")], { encoding: "utf8" });
    assert.equal(good.status, 0);
    assert.match(good.stdout, /consistent/);

    // a ghost index row makes the corpus dirty
    writeFileSync(
      join(root, "docs", "decisions", "README.md"),
      INDEX + "| ADR-0003 | ghost row | accepted | 2026-12-03 |\n",
      "utf8",
    );
    const bad = spawnSync(process.execPath, [SCRIPT, join(root, "docs", "decisions"), join(root, "docs", "specs")], { encoding: "utf8" });
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /resolves to no file/);

    const empty = mkdtempSync(join(tmpdir(), "check-corpus-empty-"));
    try {
      const nothing = spawnSync(process.execPath, [SCRIPT, join(empty, "docs", "decisions")], { encoding: "utf8" });
      assert.equal(nothing.status, 0);
      assert.match(nothing.stdout, /nothing to check/);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
