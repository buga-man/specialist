/**
 * weave-report.mjs — the wave report, rendered under the report core (D10, D11).
 *
 * Summary, Findings, Verdict, Next actions: edges by type, metadata written,
 * digests authored, body edits with before/after quotes of at most two lines
 * each — taken from the wave's `git diff`, because the ledger keeps one-line
 * summaries and never the prose — rejections with their reasons, the split/
 * merge/rename/move proposals awaiting a human, and the records the wave
 * skipped (mirrors, excluded documents).
 *
 * The verdict never hides a failing half: `pass` requires coverage `pass` and
 * no broken edge; an unknown coverage verdict stays `unknown`, never `pass`.
 *
 * Pure: no file system, no git, no process access — the command outputs, the
 * ledger, the diff text and the skipped counts are handed in.
 */
import { RELATED_END, RELATED_START } from "./weave-related.mjs";

/** The accepted edges grouped by their type, sorted by count then name. */
function edgeCounts(entries) {
  const counts = new Map();
  for (const entry of entries) {
    for (const accepted of entry.accepted || []) {
      counts.set(accepted.type, (counts.get(accepted.type) || 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

/** The first two removed and first two added lines of a file in a unified diff. For a
 *  `related-block` edit the added lines are read inside the marked region, so the quote
 *  names the block the tool wrote instead of the last body line it re-terminated. */
function quotesOf(diff, path, kind = "") {
  const lines = String(diff ?? "").split("\n");
  let active = false;
  let inBlock = false;
  const before = [];
  const after = [];
  const block = [];
  for (const line of lines) {
    if (line.startsWith("diff --git ")) {
      active = line.includes(` b/${path}`);
      inBlock = false;
      continue;
    }
    if (!active) continue;
    if (line.startsWith("---") || line.startsWith("+++") || line.startsWith("@@")) continue;
    if (line.startsWith("-") && before.length < 2) before.push(line.slice(1).trim());
    else if (line.startsWith("+")) {
      const text = line.slice(1).trim();
      if (after.length < 2) after.push(text);
      if (text === RELATED_START) inBlock = true;
      if (inBlock && block.length < 2) block.push(text);
      if (text === RELATED_END) inBlock = false;
    }
  }
  return { before, after: kind === "related-block" && block.length ? block : after };
}

/**
 * The wave verdict: `pass` only when coverage passes and no broken edge exists;
 * `unknown` when coverage answered unknown — never `pass`; `fail` names the
 * failing half in its reason.
 *
 * @param {{ coverage?: object, audit?: object, lint?: object, waveBrokenLinks?: object[] | null }} input
 *   `waveBrokenLinks` are the wave's own broken edges; without them every broken
 *   link of the audit counts, the way it did before the baseline was separated.
 * @returns {{ verdict: "pass" | "fail" | "unknown", reason: string }}
 */
export function waveVerdict({ coverage = {}, audit = {}, lint = {}, waveBrokenLinks = null } = {}) {
  const coverageVerdict = coverage.verdict || "unknown";
  const brokenLinks = Array.isArray(waveBrokenLinks)
    ? waveBrokenLinks
    : Array.isArray(audit.brokenLinks) ? audit.brokenLinks : [];
  const lintFindings = Array.isArray(lint.findings) ? lint.findings : [];
  if (coverageVerdict === "unknown") {
    return { verdict: "unknown", reason: "coverage answered unknown — the index lags the files until it is rebuilt" };
  }
  if (coverageVerdict !== "pass") {
    return {
      verdict: "fail",
      reason: `coverage is ${coverageVerdict} (${coverage.unprocessed ?? 0} unprocessed, ${coverage.stale ?? 0} stale)`,
    };
  }
  if (brokenLinks.length) {
    return {
      verdict: "fail",
      reason: `broken link${brokenLinks.length === 1 ? "" : "s"}: ${brokenLinks
        .slice(0, 5)
        .map((entry) => `${entry.path} → ${entry.target}`)
        .join(", ")}`,
    };
  }
  return {
    verdict: "pass",
    reason: `coverage pass, no broken edge${lintFindings.length ? `, ${lintFindings.length} lint finding(s) reported` : ""}`,
  };
}

/**
 * Renders the wave report.
 *
 * @param {{ ledgerEntries?: object[], audit?: object, coverage?: object, lint?: object,
 *   diff?: string, diffAvailable?: boolean, skipped?: { mirrors?: number, excluded?: number },
 *   wave?: { current: number, total: number, waves: number } }} input
 *   `diffAvailable` false — no git, everything committed, nothing changed — makes the
 *   report say that the quotes are omitted instead of printing none in silence.
 *   `wave` names the wave the report covers and the ledger's history behind it;
 *   without it the report speaks of "the wave" as before.
 * @returns {string} the markdown report.
 */
export function renderWeaveReport({
  ledgerEntries = [],
  audit = {},
  coverage = {},
  lint = {},
  diff = "",
  diffAvailable = true,
  skipped = {},
  wave = null,
  waveBrokenLinks = null,
  baselineBrokenLinks = null,
  network = null,
  measurement = null,
  thin = [],
  evidence = [],
  reciprocalDocuments = [],
  verifyFindings = [],
} = {}) {
  const entries = Array.isArray(ledgerEntries) ? ledgerEntries : [];
  const accepted = entries.flatMap((entry) => entry.accepted || []);
  const rejected = entries.flatMap((entry) => (entry.rejected || []).map((item) => ({ path: entry.path, ...item })));
  const bodyEdits = entries.flatMap((entry) => (entry.bodyEdits || []).map((item) => ({ path: entry.path, ...item })));
  const proposals = entries.flatMap((entry) => (entry.proposals || []).map((item) => ({ path: entry.path, ...item })));
  const metadataDocs = entries.filter((entry) => entry.metadata && Object.keys(entry.metadata).length > 0);
  const metadataFields = metadataDocs.reduce((total, entry) => total + Object.keys(entry.metadata).length, 0);
  const digestsAuthored = entries.filter((entry) => entry.digests && entry.digests.authored).length;
  const brokenLinks = Array.isArray(audit.brokenLinks) ? audit.brokenLinks : [];
  const lintFindings = Array.isArray(lint.findings) ? lint.findings : [];
  const coverageVerdict = coverage.verdict || "unknown";
  const edges = edgeCounts(entries);

  const { verdict, reason: verdictReason } = waveVerdict({ coverage, audit, lint, waveBrokenLinks });

  const lines = [];
  lines.push("## Summary");
  lines.push("");
  lines.push(
    `${wave ? `Wave ${wave.current}` : "Wave"} over ${entries.length} judged document(s): ${accepted.length} accepted edge(s), ${metadataFields} metadata field(s) written to ${metadataDocs.length} document(s), ${digestsAuthored} digest(s) authored, ${bodyEdits.length} body edit(s), ${rejected.length} rejection(s), ${proposals.length} proposal(s) awaiting a human.`,
  );
  lines.push("");

  lines.push("## Findings");
  lines.push("");
  lines.push(
    edges.length
      ? `- edges by type: ${edges.map(([type, count]) => `${type} ${count}`).join(", ")}`
      : "- edges by type: none",
  );
  if (wave) {
    lines.push(
      `- ledger: ${wave.total} judged document(s) in ${wave.waves} wave(s); this report covers wave ${wave.current}`,
    );
    if (entries.length === 0) {
      lines.push(
        `- no decisions recorded for wave ${wave.current} — run \`record\`, then \`verify\` again`,
      );
    }
  }
  for (const entry of entries) {
    for (const edge of entry.accepted || []) {
      lines.push(`  - ${entry.path} → ${edge.target} (${edge.type}) — ${edge.reason}`);
    }
  }
  lines.push(`- metadata written: ${metadataFields} field(s) in ${metadataDocs.length} document(s)`);
  for (const entry of metadataDocs) {
    lines.push(`  - ${entry.path}: ${Object.keys(entry.metadata).sort().join(", ")}`);
  }
  lines.push(`- digests authored: ${digestsAuthored}`);
  lines.push(`- body edits: ${bodyEdits.length}${diffAvailable ? "" : " (no diff available — quotes omitted)"}`);
  for (const edit of bodyEdits) {
    lines.push(`  - ${edit.path} — ${edit.kind}: ${edit.summary}`);
    const quote = quotesOf(diff, edit.path, edit.kind);
    if (quote.before.length) lines.push(`    before: ${quote.before.join(" / ")}`);
    if (quote.after.length) lines.push(`    after: ${quote.after.join(" / ")}`);
  }
  const reciprocalPaths = Array.isArray(reciprocalDocuments) ? reciprocalDocuments : [];
  lines.push(`- reciprocal documents (written outside the batch): ${reciprocalPaths.length}`);
  for (const reciprocalPath of reciprocalPaths) {
    lines.push(`  - ${reciprocalPath}`);
    const quote = quotesOf(diff, reciprocalPath, "related-block");
    if (quote.before.length) lines.push(`    before: ${quote.before.join(" / ")}`);
    if (quote.after.length) lines.push(`    after: ${quote.after.join(" / ")}`);
  }
  lines.push(`- rejections: ${rejected.length}`);
  for (const rejection of rejected) lines.push(`  - ${rejection.path} → ${rejection.target} — ${rejection.reason}`);
  lines.push(`- proposals awaiting a human: ${proposals.length}`);
  for (const proposal of proposals) {
    lines.push(`  - ${proposal.kind} — ${proposal.target}: ${proposal.reason}`);
  }
  lines.push(
    `- skipped: ${skipped.mirrors ?? Math.max(0, (audit.documents ?? 0) - (audit.canonicalDocuments ?? audit.documents ?? 0))} mirror(s), ${skipped.excluded ?? 0} excluded document(s)`,
  );
  lines.push(`- coverage: unprocessed ${coverage.unprocessed ?? 0}, stale ${coverage.stale ?? 0}, pending ${coverage.pending ?? 0}, linked ${coverage.linked ?? 0}, mentioned ${coverage.mentioned ?? 0}, no-suggestions ${coverage.noSuggestions ?? 0}`);
  if (network) {
    const types =
      Object.entries(network.edgesByType)
        .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
        .map(([type, count]) => `${type} ${count}`)
        .join(", ") || "none";
    lines.push(
      `- network: judged ${network.judged} of ${network.canonical} canonical, ${network.documentsWithEdges} document(s) with a typed edge, edges ${types}, reciprocal ${network.reciprocal} of ${network.symmetric} symmetric, orphans ${network.orphans}, components ${network.components}`,
    );
  }
  if (measurement) {
    const rate = measurement.candidates ? Math.round((measurement.accepted / measurement.candidates) * 100) : 0;
    const classes =
      Object.entries(measurement.classes)
        .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
        .map(([name, count]) => `${name} ${count}`)
        .join(", ") || "none";
    lines.push(
      `- precision@5: ${measurement.accepted} accepted of ${measurement.candidates} candidate(s) (${rate}%) — rejections by class: ${classes}`,
    );
    lines.push(
      `- cost: plan ${measurement.planBytes === null ? "n/a" : `${measurement.planBytes} byte(s)`}, candidates ${measurement.candidates}, rejections ${measurement.rejected}`,
    );
  }
  if (network && network.hubs && network.hubs.length) {
    lines.push(
      `- hubs (explicit + identifier in-degree): ${network.hubs.map((hub) => `${hub.path} ${hub.count}`).join(", ")}`,
    );
  }
  if (evidence.length) {
    lines.push(`- evidence: ${evidence.length} reference(s)`);
    for (const item of evidence) {
      lines.push(`  - ${item.path} → ${item.target} (${item.type}) — ${item.reference}: ${item.quote}`);
    }
  }
  if (thin.length) {
    lines.push(`- edges without provenance or evidence: ${thin.length}`);
    for (const item of thin) lines.push(`  - ${item.path} → ${item.target} (${item.type}) — missing ${item.missing}`);
  }
  const checks = Array.isArray(verifyFindings) ? verifyFindings : [];
  if (checks.length) {
    lines.push(`- verify findings: ${checks.length}`);
    for (const item of checks) lines.push(`  - ${item.path} — ${item.rule}: ${item.detail}`);
  }
  if (waveBrokenLinks) {
    lines.push(`- wave edges: ${waveBrokenLinks.length} broken (a link this wave wrote that no longer resolves)`);
    lines.push(
      `- baseline: ${(baselineBrokenLinks || []).length} pre-existing broken link(s) outside the wave — a finding, not the wave's verdict`,
    );
  }
  lines.push(`- audit: broken links ${brokenLinks.length}, strict orphans ${(audit.orphans || []).length}, closure candidates ${(audit.closureCandidates || []).length}`);
  lines.push(`- lint findings: ${lintFindings.length}`);
  lines.push("");

  lines.push("## Verdict");
  lines.push("");
  lines.push(`${verdict} — ${verdictReason}`);
  lines.push("");

  lines.push("## Next actions");
  lines.push("");
  if (verdict === "pass") {
    lines.push("- Commit the wave as one commit; the diff is the review surface.");
  } else if (verdict === "unknown") {
    lines.push("- Rebuild the index (`kb.mjs build`), rerun `pass`, then `verify` again.");
  } else {
    lines.push(`- Resolve the failing half (${verdictReason.split(":")[0]}), then rerun \`verify\`.`);
  }
  if (proposals.length) lines.push("- The owner decides the proposals above; nothing was split, merged, moved or renamed.");
  if (lintFindings.length) lines.push("- Read the lint findings (`kb.mjs lint`); they are a report, not a gate.");
  lines.push("- Record the decisions at the post-apply hash, then stop.");

  return `${lines.join("\n")}\n`;
}
