/**
 * weave-apply.mjs — the frontmatter applier (D1, D6).
 *
 * Merges accepted metadata into a document's frontmatter, preserving what is
 * already there: key order, quoting style, nested maps and every line ending of
 * the file — a CRLF document stays CRLF, and a document with mixed endings keeps
 * its body byte-identical, because the new lines are spliced into the original
 * text and take the frontmatter's own ending. The body is never touched. An
 * existing value is never overwritten — the same value is a no-op, a different one
 * is a finding for the owner. A document without frontmatter is refused, never
 * given one silently.
 *
 * The gate's own contract is untouchable (D6, hard rule): a document under
 * `docs/plans/**` or `docs/chains/**` is refused for every field — its `status`
 * is what spec-gate reads to decide whether its tasks are open. The refusal is
 * checked on the normalized path, so a non-canonical spelling (`./docs/plans/p.md`,
 * `docs\plans\p.md`) cannot walk around it, and a path that leaves the project is
 * refused outright.
 *
 * Pure: no file system, no git, no process access — the text goes in, the new
 * text, the added fields and the findings come out. The CLI prints the diff and
 * writes only under `--write` (dry-run is the default).
 */
import { FIELD_NAME } from "./weave-ledger.mjs";

/** Paths whose frontmatter is the gates' contract, never the applier's. */
const GATE_DOCUMENT = /^docs\/(?:plans|chains)\//;

/** The corpus path of a ledger entry, normalized: posix, no `./`, no doubled slash. */
export function normalizePath(path) {
  return String(path ?? "")
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/\/{2,}/g, "/")
    .replace(/\/$/, "");
}

/** Whether a path is safe to write: relative, inside the project, no `..` segment. */
export function isSafePath(path) {
  const normalized = normalizePath(path);
  if (!normalized || normalized.startsWith("/") || /^[A-Za-z]:/.test(normalized)) return false;
  return !normalized.split("/").some((segment) => segment === "..");
}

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

/** A scalar as the frontmatter holds it: quotes off, escapes resolved — so a value
 *  the applier wrote itself reads back as the value it wrote. */
function scalarOf(raw) {
  const text = String(raw ?? "").trim();
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed === "string") return parsed;
    } catch {
      /* not JSON — fall through to the plain strip */
    }
    return text.slice(1, -1);
  }
  if (text.length >= 2 && text.startsWith("'") && text.endsWith("'")) return text.slice(1, -1).replace(/''/g, "'");
  return text;
}

/** Whether a frontmatter block holds at least one field — the same rule
 *  `parseFrontmatter` in kb-core applies: a block that starts with a thematic
 *  `---` and holds no field is body, not metadata. */
function hasFrontmatterField(block) {
  return block.some((line) => {
    const text = line.replace(/\r$/, "");
    return text.trim() === text && /^[^:\s][^:]*:/.test(text);
  });
}

/** The frontmatter block's offsets: the end of the opening fence line and the
 *  start and end of the closing fence line, or null when there is no block. */
function frontmatterBounds(text) {
  const firstBreak = text.indexOf("\n");
  if (firstBreak === -1) return null;
  if (text.slice(0, firstBreak).replace(/\r$/, "") !== "---") return null;
  const openEnd = firstBreak + 1;
  let cursor = openEnd;
  for (;;) {
    const nextBreak = text.indexOf("\n", cursor);
    const lineEnd = nextBreak === -1 ? text.length : nextBreak;
    if (text.slice(cursor, lineEnd).replace(/\r$/, "") === "---") {
      const block = text.slice(openEnd, cursor).replace(/\n$/, "").split("\n");
      if (!hasFrontmatterField(block)) return null;
      return { openEnd, closeStart: cursor, closeEnd: lineEnd };
    }
    if (nextBreak === -1) return null;
    cursor = nextBreak + 1;
  }
}

/** The line ending the frontmatter itself uses — the new lines take it. */
function blockEol(text) {
  const firstBreak = text.indexOf("\n");
  return firstBreak > 0 && text[firstBreak - 1] === "\r" ? "\r\n" : "\n";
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
      data[key] = rest.slice(1, -1).split(",").map((item) => scalarOf(item)).filter(Boolean);
    } else {
      data[key] = scalarOf(rest);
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

  const normalized = normalizePath(path);
  if (!isSafePath(normalized)) {
    for (const field of fields) {
      findings.push({
        path,
        rule: "unsafe-path",
        field,
        detail: "the path is absolute or leaves the project — never written",
      });
    }
    return { content: text, changed: false, added, findings };
  }
  if (GATE_DOCUMENT.test(normalized)) {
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

  const bounds = frontmatterBounds(text);
  if (!bounds) {
    findings.push({
      path,
      rule: "no-frontmatter",
      field: "*",
      detail: "the document has no frontmatter — refused, not created silently",
    });
    return { content: text, changed: false, added, findings };
  }

  const existing = topLevelKeys(text.slice(bounds.openEnd, bounds.closeStart).split(/\r?\n/));
  const additions = [];
  for (const field of fields) {
    if (!FIELD_NAME.test(field)) {
      findings.push({
        path,
        rule: "field-name",
        field,
        detail: "a frontmatter field name is a plain identifier — this one is not written",
      });
      continue;
    }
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

  // Spliced by offsets: every byte outside the inserted lines — including the
  // body's own line endings — survives untouched.
  const eol = blockEol(text);
  const insert = additions.map((line) => `${line}${eol}`).join("");
  return {
    content: `${text.slice(0, bounds.closeStart)}${insert}${text.slice(bounds.closeStart)}`,
    changed: true,
    added,
    findings,
  };
}
