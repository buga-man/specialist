/**
 * weave-apply.mjs — the frontmatter applier (D1, D6).
 *
 * Merges accepted metadata into a document's frontmatter, preserving what is
 * already there: key order, quoting style, nested maps and the line ending of
 * the file (a CRLF document stays CRLF). The body is never touched. An existing
 * value is never overwritten — the same value is a no-op, a different one is a
 * finding for the owner. A document without frontmatter is refused, never given
 * one silently.
 *
 * The gate's own contract is untouchable (D6, hard rule): a document under
 * `docs/plans/**` or `docs/chains/**` is refused for every field — its
 * `status` is what spec-gate reads to decide whether its tasks are open.
 *
 * Pure: no file system, no git, no process access — the text goes in, the new
 * text, the added fields and the findings come out. The CLI prints the diff and
 * writes only under `--write` (dry-run is the default).
 */

/** Paths whose frontmatter is the gates' contract, never the applier's. */
const GATE_DOCUMENT = /^docs\/(?:plans|chains)\//;

/** A plain scalar needs no quotes; anything else is quoted. */
const PLAIN_SCALAR = /^[A-Za-z0-9][A-Za-z0-9 ._/-]*$/;

/** Renders one frontmatter value the way the corpus writes it. */
function renderValue(value) {
  if (Array.isArray(value)) {
    return `[${value.map((item) => renderScalar(item)).join(", ")}]`;
  }
  return renderScalar(value);
}

function renderScalar(value) {
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (text === "" || !PLAIN_SCALAR.test(text)) return JSON.stringify(text);
  return text;
}

/** The same comparison the frontmatter parser would make: scalars as strings. */
function sameValue(existing, wanted) {
  if (Array.isArray(wanted) || Array.isArray(existing)) {
    const left = Array.isArray(existing) ? existing.map(String) : existing === undefined ? [] : [String(existing)];
    const right = (Array.isArray(wanted) ? wanted : [wanted]).map(String);
    return left.length === right.length && left.every((item, i) => item === right[i]);
  }
  return String(existing) === String(wanted);
}

/** The closing fence index of the frontmatter block, or -1 when there is none. */
function frontmatterBounds(lines) {
  if (lines.length === 0 || lines[0].replace(/\r$/, "") !== "---") return -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].replace(/\r$/, "") === "---") return i;
  }
  return -1;
}

/** The top-level keys of the frontmatter block (a nested map's indented lines do not count). */
function topLevelKeys(block) {
  const data = {};
  let current = null;
  for (const raw of block) {
    const line = raw.replace(/\r$/, "");
    if (/^\s/.test(line) || !line.trim()) {
      if (current && /^\s+[^:]+:/.test(line)) {
        // a nested value — remember only that the key exists
        if (!(current in data)) data[current] = {};
      }
      continue;
    }
    const match = /^([^:#][^:]*):\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1].trim();
    current = key;
    const rest = match[2].trim();
    if (rest === "") {
      data[key] = {};
      continue;
    }
    if (rest.startsWith("[") && rest.endsWith("]")) {
      data[key] = rest.slice(1, -1).split(",").map((item) => item.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    } else {
      data[key] = rest.replace(/^["']|["']$/g, "");
    }
  }
  return data;
}

/**
 * Applies the metadata map to the document's frontmatter.
 *
 * @param {string} content — the whole document text.
 * @param {Record<string, unknown>} updates — field → value from the ledger.
 * @param {{ path: string }} meta — the document's corpus path.
 * @returns {{ content: string, changed: boolean, added: Record<string, unknown>,
 *   findings: Array<{ path: string, rule: string, field: string, detail: string }> }}
 */
export function applyMetadata(content, updates = {}, { path = "" } = {}) {
  const fields = Object.keys(updates ?? {}).sort();
  const findings = [];
  const added = {};
  const text = typeof content === "string" ? content : "";
  if (!fields.length) return { content: text, changed: false, added, findings };

  if (GATE_DOCUMENT.test(path)) {
    for (const field of fields) {
      findings.push({
        path,
        rule: "gate-document",
        field,
        detail: "a plan or chain document's frontmatter is the gate's contract — never written",
      });
    }
    return { content: text, changed: false, added, findings };
  }

  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const close = frontmatterBounds(lines);
  if (close === -1) {
    findings.push({
      path,
      rule: "no-frontmatter",
      field: "*",
      detail: "the document has no frontmatter — refused, not created silently",
    });
    return { content: text, changed: false, added, findings };
  }

  const block = lines.slice(1, close);
  const existing = topLevelKeys(block);
  const additions = [];
  for (const field of fields) {
    const wanted = updates[field];
    if (field in existing) {
      if (sameValue(existing[field], wanted)) continue; // already there — idempotent
      findings.push({
        path,
        rule: "conflict",
        field,
        detail: `existing ${JSON.stringify(existing[field])} differs from ${JSON.stringify(wanted)} — not overwritten`,
      });
      continue;
    }
    additions.push(`${field}: ${renderValue(wanted)}`);
    added[field] = wanted;
  }

  if (!additions.length) return { content: text, changed: false, added, findings };

  const outputLines = [...lines];
  outputLines.splice(close, 0, ...additions);
  return { content: outputLines.join(eol), changed: true, added, findings };
}
