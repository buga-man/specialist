/**
 * Tests for skills/system-analysis/scripts/process-map.mjs (E8).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  parseProcessMap,
  validateProcessMap,
  checkProcessMap,
  sourceHash,
  findProjectRoot,
} from "./process-map.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "process-map.mjs");

const MAP = `---
id: 2026-12-14-order
status: draft
last-updated: 2026-12-14
---

# Order processing — process map

- Date: 2026-12-14
- Process: order

## 1. Process passport
| Field | Value |
|---|---|
| Purpose | Take and confirm a customer order |
| Actors | Customer, Warehouse, Support |
| Trigger | Customer submits an order |
| Inputs | Cart and delivery address |
| Outputs | Confirmed order |
| Boundaries | From submit to confirmation |
| Out of process | Delivery and billing |

## 2. Summary (BLUF)
The customer submits an order. The warehouse reserves stock and confirms it. The customer receives a confirmation while support gets the order summary.

## 3. Main scenario
1. **S1** — Customer places an order. [code: src/order.js:1]
2. **S2** — Warehouse reserves stock. [spec: docs/specs/2026-12-14-order.md §2]
3. **S3** — Warehouse confirms the order. [code: src/warehouse.js:3]
4. **S4** — Customer receives confirmation. [answer: PM, 2026-12-14]
5. **S5** — Support gets the order summary. [assumption: support queue observed in demo]

## 4. Branches, exceptions and errors
- If stock is missing — the order waits for restock, see S2. [code: src/warehouse.js:5]

## 5. As-is vs to-be divergences
- **D1** — Code rejects an out-of-stock order while the spec promises backorder. [code: src/warehouse.js:5] [spec: docs/specs/2026-12-14-order.md §2]

## 6. Diagrams

### Main flow

\`\`\`mermaid
flowchart LR
  subgraph customer["Customer"]
    S1["S1 Places an order"]
    S4["S4 Receives confirmation"]
  end
  subgraph warehouse["Warehouse"]
    S2["S2 Reserves stock"]
    S3["S3 Confirms the order"]
  end
  subgraph support["Support"]
    S5["S5 Gets the order summary"]
  end
  S1 --> S2
  S2 --> S3
  S3 --> S4
  S4 --> S5
\`\`\`

### Key scenario

\`\`\`mermaid
sequenceDiagram
  participant C as Customer
  participant W as Warehouse
  C->>W: S1 Places an order
  W-->>C: S2 Reserves stock
  W-->>C: S3 Confirms the order
\`\`\`

## 7. Step table
| Step | Diagram node | Actor | Action | Result | Evidence |
|---|---|---|---|---|---|
| S1 | S1 | Customer | Places an order | Order created | [code: src/order.js:1] |
| S2 | S2 | Warehouse | Reserves stock | Stock reserved | [spec: docs/specs/2026-12-14-order.md §2] |
| S3 | S3 | Warehouse | Confirms the order | Order confirmed | [code: src/warehouse.js:3] |
| S4 | S4 | Customer | Receives confirmation | Confirmation shown | [answer: PM, 2026-12-14] |
| S5 | S5 | Support | Gets the order summary | Summary queued | [assumption: support queue observed in demo] |

## 8. Developer notes
Order intake lives in src/order.js; reservation in src/warehouse.js.
`;

function makeFixture(map = MAP) {
  const root = mkdtempSync(join(tmpdir(), "process-map-"));
  mkdirSync(join(root, "docs", "specs"), { recursive: true });
  mkdirSync(join(root, "docs", "product", "processes"), { recursive: true });
  mkdirSync(join(root, "src"), { recursive: true });
  writeFileSync(join(root, "src", "order.js"), "export function submitOrder() {\n  return 'created';\n}\n");
  writeFileSync(join(root, "src", "warehouse.js"), "export function reserve() {\n  return 'reserved';\n}\nexport function confirm() {\n  return 'confirmed';\n}\n");
  writeFileSync(join(root, "docs", "specs", "2026-12-14-order.md"), "# Order — business spec\n\n## 2. Reserve stock\nThe warehouse reserves stock or starts a backorder.\n");
  const mdPath = join(root, "docs", "product", "processes", "2026-12-14-order.md");
  writeFileSync(mdPath, map);
  return { root, mdPath, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

test("clean fixture: 5 steps, 3 actors, divergence preserved, hypothesis marked, check exits 0", () => {
  const f = makeFixture();
  try {
    const result = checkProcessMap(f.mdPath);
    assert.deepEqual(result.violations, []);
    assert.equal(result.root.replace(/\\/g, "/"), f.root.replace(/\\/g, "/"));
    assert.equal(result.model.steps.rows.length, 5);
    assert.equal(result.model.flowchart.lanes.length, 3);
    assert.ok(result.model.divergences.items[0].includes("Code rejects an out-of-stock order"));
    assert.equal(result.model.steps.rows.find((r) => r.id === "S5").hypothesis, true);
    const cli = spawnSync(process.execPath, [SCRIPT, "check", f.mdPath, "--root", f.root], { encoding: "utf8" });
    assert.equal(cli.status, 0, cli.stdout + cli.stderr);
    assert.match(cli.stdout, /clean/);
    assert.equal(findProjectRoot(f.mdPath).replace(/\\/g, "/"), f.root.replace(/\\/g, "/"));
  } finally {
    f.cleanup();
  }
});

test("a substituted step in one representation fails check with exit 1", () => {
  const bad = MAP.replace("2. **S2** — Warehouse reserves stock.", "2. **S9** — Warehouse reserves stock.");
  const f = makeFixture(bad);
  try {
    const res = checkProcessMap(f.mdPath);
    const text = res.violations.join("\n");
    assert.match(text, /scenario step S9 is missing from the step table/);
    assert.match(text, /step S2 is missing from the main scenario/);
    const cli = spawnSync(process.execPath, [SCRIPT, "check", f.mdPath], { encoding: "utf8" });
    assert.equal(cli.status, 1);
    assert.ok(cli.stdout.includes("S9"));
  } finally {
    f.cleanup();
  }
});

test("a diagram node with no table row is an orphan; a table node column mismatch is reported", () => {
  const orphan = MAP.replace('    S5["S5 Gets the order summary"]', '    S5["S5 Gets the order summary"]\n    S9["S9 Extra step"]');
  const f1 = makeFixture(orphan);
  try {
    const text = checkProcessMap(f1.mdPath).violations.join("\n");
    assert.match(text, /diagram node S9 is not declared|orphan diagram node S9/);
  } finally {
    f1.cleanup();
  }
  const mismatch = MAP.replace("| S2 | S2 | Warehouse |", "| S2 | N2 | Warehouse |");
  const f2 = makeFixture(mismatch);
  try {
    const text = checkProcessMap(f2.mdPath).violations.join("\n");
    assert.match(text, /diagram node column says "N2"/);
  } finally {
    f2.cleanup();
  }
});

test("evidence citations are verified: missing code path, bad spec path and empty evidence fail", () => {
  const badCode = MAP.replace("| S1 | S1 | Customer | Places an order | Order created | [code: src/order.js:1] |", "| S1 | S1 | Customer | Places an order | Order created | [code: src/missing.js:1] |");
  const f = makeFixture(badCode);
  try {
    assert.ok(checkProcessMap(f.mdPath).violations.some((v) => /src\/missing\.js.*does not exist/.test(v)));
  } finally {
    f.cleanup();
  }
  const badSpec = MAP.replace("[spec: docs/specs/2026-12-14-order.md §2]", "[spec: docs/specs/missing.md §2]", 1);
  const f2 = makeFixture(badSpec);
  try {
    assert.ok(checkProcessMap(f2.mdPath).violations.some((v) => /spec citation path "docs\/specs\/missing\.md" does not exist/.test(v)));
  } finally {
    f2.cleanup();
  }
  const noEv = MAP.replace("| S4 | S4 | Customer | Receives confirmation | Confirmation shown | [answer: PM, 2026-12-14] |", "| S4 | S4 | Customer | Receives confirmation | Confirmation shown |  |");
  const f3 = makeFixture(noEv);
  try {
    assert.ok(checkProcessMap(f3.mdPath).violations.some((v) => /step S4 has no evidence/.test(v)));
  } finally {
    f3.cleanup();
  }
});

test("code identifiers in diagram labels are rejected", () => {
  const bad = MAP.replace('S2["S2 Reserves stock"]', 'S2["processStock()"]');
  const f = makeFixture(bad);
  try {
    const text = checkProcessMap(f.mdPath).violations.join("\n");
    assert.match(text, /diagram node S2 label contains a function-call name/);
  } finally {
    f.cleanup();
  }
  const snake = MAP.replace('S3["S3 Confirms the order"]', 'S3["confirm_order"]');
  const f2 = makeFixture(snake);
  try {
    assert.match(checkProcessMap(f2.mdPath).violations.join("\n"), /snake_case identifier/);
  } finally {
    f2.cleanup();
  }
});

test("--html builds one self-contained offline view with inline SVG and hash; check catches stale and external URLs", () => {
  const f = makeFixture();
  try {
    const res = spawnSync(process.execPath, [SCRIPT, "--html", f.mdPath, "--root", f.root], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const htmlPath = f.mdPath.replace(/\.md$/, ".html");
    const html = readFileSync(htmlPath, "utf8");
    assert.ok(html.includes("<svg"));
    assert.ok(html.includes('name="process-map-source-hash"'));
    assert.equal(html.includes(sourceHash(MAP)), true);
    assert.ok(!/https?:\/\//i.test(html), "no external URLs");
    assert.ok(!/<link\b/i.test(html), "no external link element");
    assert.ok(html.includes("data-view-btn"));
    assert.ok(html.includes("<details"));
    assert.ok(html.includes('id="zoom-in"'));
    assert.ok(html.includes("window.print()"));
    assert.ok(html.includes("data-step=\"S1\""));
    // still clean with a fresh HTML
    assert.deepEqual(checkProcessMap(f.mdPath).violations, []);
    // deterministic rebuild
    const first = html;
    const again = spawnSync(process.execPath, [SCRIPT, "--html", f.mdPath, "--root", f.root], { encoding: "utf8" });
    assert.equal(again.status, 0);
    assert.equal(readFileSync(htmlPath, "utf8"), first);
    // stale HTML is caught
    writeFileSync(f.mdPath, MAP + "\n- Note added to developer notes.\n");
    const stale = checkProcessMap(f.mdPath).violations.join("\n");
    assert.match(stale, /HTML view .* is stale/);
    // external URL injection is caught
    const rebuilt = spawnSync(process.execPath, [SCRIPT, "--html", f.mdPath, "--root", f.root], { encoding: "utf8" });
    assert.equal(rebuilt.status, 0);
    writeFileSync(htmlPath, readFileSync(htmlPath, "utf8").replace("</body>", '<img src="https://evil.example/x.png"></body>'));
    const ext = checkProcessMap(f.mdPath).violations.join("\n");
    assert.match(ext, /external URL|src\/href/);
  } finally {
    f.cleanup();
  }
});
