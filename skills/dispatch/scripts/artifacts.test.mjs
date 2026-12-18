import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ARTIFACTS,
  CHAINS_ROOT,
  artifactPath,
  chainDir,
  chainSlugOf,
  classifyArtifact,
  fillTemplate,
  getArtifact,
  isChainPath,
  isPlanPath,
} from "./artifacts.mjs";

const SLUG = "2026-12-14-checkout";
const VARS = { slug: SLUG, repo: "api", date: "2026-12-14", topic: "checkout", process: "order", nnnn: "0007" };

test("chain paths live under docs/chains/<slug>/ with the registry templates", () => {
  assert.equal(chainDir(SLUG), "docs/chains/2026-12-14-checkout");
  assert.equal(artifactPath("business-spec", VARS), "docs/chains/2026-12-14-checkout/spec.md");
  assert.equal(artifactPath("system-spec", VARS), "docs/chains/2026-12-14-checkout/system.md");
  assert.equal(artifactPath("context-doc", VARS), "docs/chains/2026-12-14-checkout/context.md");
  assert.equal(artifactPath("repo-spec", VARS), "docs/chains/2026-12-14-checkout/repos/api.md");
  assert.equal(artifactPath("plan", VARS), "docs/chains/2026-12-14-checkout/plans/api.md");
  assert.equal(artifactPath("quick-plan", VARS), "docs/chains/2026-12-14-checkout/plans/quick.md");
  assert.equal(artifactPath("refactor-plan", VARS), "docs/chains/2026-12-14-checkout/plans/refactor.md");
  assert.equal(artifactPath("review-report", VARS), "docs/chains/2026-12-14-checkout/reports/api-review.md");
  assert.equal(artifactPath("quality-report", VARS), "docs/chains/2026-12-14-checkout/reports/api-quality.md");
  assert.equal(artifactPath("audit-report", VARS), "docs/chains/2026-12-14-checkout/reports/api-audit.md");
  assert.equal(artifactPath("arch-report", VARS), "docs/chains/2026-12-14-checkout/reports/api-arch.md");
  assert.equal(artifactPath("gaps-report", VARS), "docs/chains/2026-12-14-checkout/reports/gaps.md");
  assert.equal(artifactPath("triage-report", VARS), "docs/chains/2026-12-14-checkout/reports/triage.md");
  assert.equal(artifactPath("retro-report", VARS), "docs/chains/2026-12-14-checkout/reports/retro.md");
  assert.equal(artifactPath("cases", VARS), "docs/chains/2026-12-14-checkout/tests/cases-api.md");
});

test("global corpora keep their own roots", () => {
  assert.equal(artifactPath("adr", { nnnn: "0007", slug: "checkout" }), "docs/decisions/0007-checkout.md");
  assert.equal(artifactPath("trace-report", VARS), "docs/audits/2026-12-14-pipeline-trace.md");
  assert.equal(artifactPath("delivery-report", VARS), "docs/audits/2026-12-14-delivery-checkout.md");
  assert.equal(artifactPath("doc-sync-audit", VARS), "docs/audits/2026-12-14-doc-sync.md");
  assert.equal(artifactPath("corpus-sanity", VARS), "docs/kb/2026-12-14-corpus-sanity.md");
  assert.equal(artifactPath("process-map", VARS), "docs/product/processes/2026-12-14-order.md");
});

test("missing placeholders and unknown kinds throw a named error", () => {
  assert.throws(() => artifactPath("plan", { slug: SLUG }), /missing \{repo\}/);
  assert.throws(() => artifactPath("nope", VARS), /unknown kind/);
  assert.throws(() => chainDir("a/b"), /invalid \{slug\}/);
  assert.equal(fillTemplate("x/{a}", { a: "1" }), "x/1");
  assert.equal(getArtifact("plan").owner, "dev");
});

test("every chain kind round-trips through classifyArtifact", () => {
  for (const spec of ARTIFACTS.filter((a) => a.scope === "chain")) {
    const path = artifactPath(spec.kind, VARS);
    const hit = classifyArtifact(path);
    assert.ok(hit, spec.kind + " should classify");
    assert.equal(hit.kind, spec.kind);
    assert.equal(hit.format, "chain");
    assert.equal(hit.owner, spec.owner);
    assert.equal(hit.vars.slug, SLUG);
  }
});

test("legacy flat paths classify to the same kinds", () => {
  const cases = [
    ["docs/specs/2026-12-14-checkout.md", "business-spec"],
    ["docs/specs/2026-12-14-checkout-implementation.md", "system-spec"],
    ["docs/specs/2026-12-14-checkout-context.md", "context-doc"],
    ["docs/plans/2026-12-14-checkout-api.md", "plan"],
    ["docs/plans/2026-12-14-checkout-quick.md", "quick-plan"],
    ["docs/plans/2026-12-14-checkout-refactor.md", "refactor-plan"],
    ["docs/specs/2026-12-14-checkout-api-quality.md", "quality-report"],
    ["docs/specs/2026-12-14-checkout-api-audit.md", "audit-report"],
    ["docs/specs/2026-12-14-checkout-api-arch.md", "arch-report"],
    ["docs/specs/2026-12-14-checkout-api-review.md", "review-report"],
    ["docs/qa/2026-12-14-checkout-gaps.md", "gaps-report"],
    ["docs/qa/2026-12-14-checkout-triage.md", "triage-report"],
    ["docs/specs/2026-12-14-checkout-retro.md", "retro-report"],
    ["docs/tests/2026-12-14-checkout-api-cases.md", "cases"],
    ["docs/specs/2026-12-14-pipeline-trace.md", "trace-report"],
  ];
  for (const [path, kind] of cases) {
    const hit = classifyArtifact(path);
    assert.equal(hit?.kind, kind, path);
    assert.equal(hit?.format, "legacy", path);
  }
});

test("the flat legacy repo spec is ambiguous without a repo list and reads as the business spec", () => {
  // docs/specs/<date>-<topic>.md and docs/specs/<date>-<topic>-<repo>.md share the
  // bare .md suffix — only the chain folder makes the kind unambiguous.
  assert.equal(classifyArtifact("docs/specs/2026-12-14-checkout-api.md")?.kind, "business-spec");
  assert.equal(classifyArtifact("docs/chains/2026-12-14-checkout/repos/api.md")?.kind, "repo-spec");
});

test("plan paths are recognized under both layouts", () => {
  assert.equal(isPlanPath("docs/plans/2026-12-14-checkout-api.md"), true);
  assert.equal(isPlanPath("docs/chains/2026-12-14-checkout/plans/api.md"), true);
  assert.equal(isPlanPath("docs/chains/2026-12-14-checkout/plans/quick.md"), true);
  assert.equal(isPlanPath("docs\\chains\\2026-12-14-checkout\\plans\\api.md"), true);
  assert.equal(isPlanPath("docs/chains/2026-12-14-checkout/spec.md"), false);
  assert.equal(isPlanPath("docs/chains/2026-12-14-checkout/plans/nested/api.md"), false);
  assert.equal(isPlanPath("/proj/docs/plans/p.md"), true);
  assert.equal(isPlanPath("/proj/docs/chains/2026-12-14-checkout/plans/api.md"), true);
  assert.equal(isPlanPath("src/plans/x.md"), false);
});

test("chain paths resolve their slug; legacy paths do not", () => {
  assert.equal(chainSlugOf("docs/chains/2026-12-14-checkout/reports/api-review.md"), SLUG);
  assert.equal(isChainPath("docs/chains/2026-12-14-checkout/spec.md"), true);
  assert.equal(chainSlugOf("docs/specs/2026-12-14-checkout.md"), null);
  assert.equal(chainSlugOf("docs/chains"), null);
  assert.ok(CHAINS_ROOT.startsWith("docs/"));
});
