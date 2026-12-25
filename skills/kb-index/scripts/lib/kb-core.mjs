/**
 * kb-core.mjs — shared logic of the kb-index skill.
 *
 * Pure functions over strings and arrays: no file system, no git, no process
 * access. The file/git layer lives in kb-fs.mjs; the CLI
 * (skills/kb-index/scripts/kb.mjs) and the Claude Code Stop hook
 * (kb-gate.mjs) call both.
 *
 * Contract highlights:
 *   - parseFrontmatter(text) -> { data, body, bodyStartLine }
 *       data — top-level keys; a value is a string, a string[] or a nested map.
 *       body — the text after the closing "---" line and after its newline.
 *       bodyStartLine — 1-based line in the original text where body starts.
 *   - A line inside the body is bodyStartLine + (bodyLine - 1) in the file.
 *     For a document without frontmatter bodyStartLine is 1 and the body is
 *     the whole text, so the same formula holds.
 *
 * Fail-safe: a malformed frontmatter yields an empty data map and the whole
 * text as body — a document is never lost, only its metadata.
 */
import { createHash } from "node:crypto";
import { posix } from "node:path";
import { extractMentions } from "./kb-mentions.mjs";

/** Strips a trailing CR so CRLF files compare equal to LF files. */
function stripCr(line) {
  return line.endsWith("\r") ? line.slice(0, -1) : line;
}

/** Removes one pair of surrounding quotes. */
function unquote(value) {
  const v = value.trim();
  const first = v[0];
  const last = v[v.length - 1];
  if (v.length >= 2 && (first === '"' || first === "'") && first === last) return v.slice(1, -1);
  return v;
}

/** Number of leading spaces of a line. */
function indentOf(line) {
  return line.length - line.trimStart().length;
}

/**
 * Collects the lines that belong to a key without a value: either a list
 * ("- item") or a nested map ("key: value"). Returns kind "none" when the
 * key has no children.
 */
function collectChildren(lines, start, indent) {
  let j = start;
  while (j < lines.length && stripCr(lines[j]).trim() === "") j++;
  if (j >= lines.length) return { kind: "none", next: start };

  const first = stripCr(lines[j]);
  if (indentOf(first) <= indent) return { kind: "none", next: start };

  const trimmed = first.trim();
  if (trimmed === "-" || trimmed.startsWith("- ")) {
    const items = [];
    let k = j;
    while (k < lines.length) {
      const line = stripCr(lines[k]);
      if (line.trim() === "") {
        k++;
        continue;
      }
      if (indentOf(line) <= indent) break;
      const t = line.trim();
      if (t !== "-" && !t.startsWith("- ")) break;
      items.push(unquote(t.replace(/^-\s*/, "")));
      k++;
    }
    return { kind: "list", items, next: k };
  }

  const nested = parseMap(lines, j, indentOf(first));
  return { kind: "map", map: nested.map, next: nested.next };
}

/**
 * Parses a block of YAML-ish lines into a map. Keys at the given indent are
 * read; deeper lines belong to the key that precedes them.
 */
function parseMap(lines, start, indent) {
  const map = {};
  let i = start;

  while (i < lines.length) {
    const line = stripCr(lines[i]);
    if (line.trim() === "" || line.trim().startsWith("#")) {
      i++;
      continue;
    }
    const currentIndent = indentOf(line);
    if (currentIndent < indent) break;
    if (currentIndent > indent) {
      i++;
      continue;
    }
    const trimmed = line.trim();
    if (trimmed.startsWith("- ")) {
      i++;
      continue;
    }
    const match = /^([^:]+):(.*)$/.exec(trimmed);
    if (!match) {
      i++;
      continue;
    }
    const key = match[1].trim();
    const rest = match[2].trim();
    i++;

    if (/^[>|][-+]?$/.test(rest)) {
      const literal = rest[0] === "|";
      const strip = rest.endsWith("-");
      const parts = [];
      while (i < lines.length) {
        const child = stripCr(lines[i]);
        if (child.trim() === "") {
          parts.push("");
          i++;
          continue;
        }
        if (indentOf(child) <= indent) break;
        parts.push(child.trim());
        i++;
      }
      let text = literal ? parts.join("\n") : parts.join(" ");
      if (strip) text = text.replace(/\n+$/, "");
      map[key] = text;
      continue;
    }

    if (rest === "") {
      const children = collectChildren(lines, i, indent);
      i = children.next;
      if (children.kind === "list") map[key] = children.items;
      else if (children.kind === "map") map[key] = children.map;
      else map[key] = "";
      continue;
    }

    if (rest.startsWith("[") && rest.endsWith("]")) {
      map[key] = rest
        .slice(1, -1)
        .split(",")
        .map((item) => unquote(item))
        .filter((item) => item !== "");
      continue;
    }

    map[key] = unquote(rest);
  }

  return { map, next: i };
}

/**
 * Splits a document into its frontmatter and its body.
 *
 * @param {string} text — the whole document.
 * @returns {{ data: Record<string, unknown>, body: string, bodyStartLine: number }}
 */
export function parseFrontmatter(text) {
  const whole = { data: {}, body: typeof text === "string" ? text : "", bodyStartLine: 1 };
  if (typeof text !== "string") return whole;

  const lines = text.split("\n");
  if (stripCr(lines[0]) !== "---") return whole;

  let close = -1;
  for (let i = 1; i < lines.length; i++) {
    if (stripCr(lines[i]) === "---") {
      close = i;
      break;
    }
  }
  if (close === -1) return whole;

  const block = lines.slice(1, close);
  // A document that starts with "---" but holds no fields is not frontmatter:
  // the thematic break belongs to the body.
  const hasField = block.some((line) => {
    const text = stripCr(line);
    return text.trim() === text && /^[^:\s][^:]*:/.test(text);
  });
  if (!hasField) return whole;

  const data = parseMap(block, 0, 0).map;
  return {
    data,
    body: lines.slice(close + 1).join("\n"),
    bodyStartLine: close + 2,
  };
}

/** A list item: "- item", "* item", "1. item". */
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+/;

/** A horizontal rule: three or more of "-", "*" or "_". */
const RULE = /^[-*_](?:\s*[-*_]){2,}$/;

/**
 * Marks every line that belongs to a fenced code block, fence markers
 * included. A "# comment" inside a shell snippet is not a heading, and a
 * code line is not prose. Exported for kb-mentions.mjs, which must agree with
 * the core about what a code line is.
 */
export function fencedLines(lines) {
  const inside = new Array(lines.length).fill(false);
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const marker = /^(`{3,}|~{3,})/.exec(lines[i].trim());
    if (fence === null) {
      if (marker) {
        fence = marker[1][0];
        inside[i] = true;
      }
      continue;
    }
    inside[i] = true;
    if (marker && marker[1][0] === fence) fence = null;
  }
  return inside;
}

/** A paragraph is prose when it is not a heading, quote, table, rule or a
 *  list of three or more items (a table of contents). */
function isProseParagraph(lines) {
  const first = lines[0].trim();
  if (!first) return false;
  if (/^[#>|]/.test(first)) return false;
  if (first.startsWith("```") || first.startsWith("~~~")) return false;
  if (RULE.test(first)) return false;
  const items = lines.filter((line) => LIST_ITEM.test(line));
  if (items.length >= 3 && items.length === lines.length) return false;
  return true;
}

/**
 * The essence of a document: its frontmatter description, else its summary,
 * else the first prose paragraph of the body.
 *
 * @param {string} body — the body of the document.
 * @param {Record<string, unknown>} data — its frontmatter.
 * @returns {string} the gist, or "" when the document has none.
 */
export function extractGist(body, data) {
  const meta = data && typeof data === "object" ? data : {};
  for (const key of ["description", "summary"]) {
    const value = meta[key];
    if (typeof value === "string" && value.trim() !== "") return value;
  }

  const lines = String(body ?? "").split("\n");
  const inside = fencedLines(lines);
  let gist = "";
  let paragraph = [];

  const take = () => {
    if (!gist && paragraph.length && isProseParagraph(paragraph)) {
      gist = paragraph
        .map((line) => line.trim())
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    }
    paragraph = [];
  };

  for (let i = 0; i < lines.length; i++) {
    if (inside[i]) {
      take();
      continue;
    }
    const trimmed = lines[i].trim();
    if (trimmed === "" || /^#{1,6}\s/.test(trimmed)) {
      take();
      continue;
    }
    paragraph.push(lines[i]);
  }
  take();

  return gist;
}

/**
 * The anchor of a document: the "##" or "###" section with the most own text.
 * The own text of a heading is what sits between it and the next heading of
 * any level. Returns null when the document has no "##" or "###" section.
 *
 * @param {string} body — the body of the document.
 * @returns {{ heading: string, line: number, chars: number } | null}
 */
export function extractAnchor(body) {
  const lines = String(body ?? "").split("\n");
  const inside = fencedLines(lines);
  const headings = [];

  for (let i = 0; i < lines.length; i++) {
    if (inside[i]) continue;
    const match = /^(#{1,6})\s+(.*)$/.exec(stripCr(lines[i]));
    if (match) headings.push({ level: match[1].length, text: match[2].trim(), line: i + 1 });
  }

  let best = null;
  for (let h = 0; h < headings.length; h++) {
    const current = headings[h];
    if (current.level !== 2 && current.level !== 3) continue;
    const next = headings[h + 1];
    const end = next ? next.line - 1 : lines.length;
    let chars = 0;
    for (let i = current.line; i < end; i++) chars += lines[i].length;
    if (!best || chars > best.chars) best = { heading: current.text, line: current.line, chars };
  }

  return best;
}

/** sha1 of a text, hex — the fingerprint of a document. Line endings are normalized
 *  before hashing: git autocrlf rewrites LF to CRLF on checkout on Windows, and a
 *  fingerprint that moves with the checkout marks the whole corpus stale after every
 *  branch switch. The content is the contract, not its line endings. */
export function computeHash(content) {
  return createHash("sha1")
    .update(String(content ?? "").replace(/\r\n?/g, "\n"), "utf8")
    .digest("hex");
}

// ---- the digest: the middle layer between the face and the body ----

/** The limits of a digest. Constants, not configuration: the contract must not
 *  move with a project's config. minFacts is authoring guidance — the contract
 *  holds a document to the cap and the length only. */
export const DIGEST_LIMITS = { minFacts: 3, maxFacts: 8, factMaxChars: 240 };

/**
 * The digest facts of a frontmatter map. `digest` is a list of facts; a single
 * string counts as one fact; non-string and empty items are dropped.
 *
 * @param {Record<string, unknown>} data — the frontmatter of a document.
 * @returns {string[]} the facts, each trimmed.
 */
export function parseDigest(data) {
  const raw = data && typeof data === "object" ? data.digest : undefined;
  if (typeof raw === "string") return raw.trim() ? [raw.trim()] : [];
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => typeof item === "string" && item.trim() !== "")
    .map((item) => item.trim());
}

/** The ATX headings of a body, outside fenced code: the exact texts an anchor
 *  may name (D4 — anchors are headings, never line numbers). */
function bodyHeadings(body) {
  const lines = String(body ?? "").split("\n");
  const inside = fencedLines(lines);
  const headings = new Set();
  for (let i = 0; i < lines.length; i++) {
    if (inside[i]) continue;
    const match = /^(#{1,6})\s+(.*)$/.exec(stripCr(lines[i]));
    if (match) headings.add(match[2].trim());
  }
  return headings;
}

/**
 * The contract issues of a digest over a body: a fact with no anchor at its
 * end, an anchor whose heading the body does not carry, a fact over the
 * length limit, more facts than the cap.
 *
 * @param {string[]} digest — the facts.
 * @param {string} body — the body of the document.
 * @returns {string[]} one line per issue, empty when the digest holds.
 */
export function digestIssues(digest, body) {
  const facts = Array.isArray(digest) ? digest : [];
  const issues = [];
  const headings = bodyHeadings(body);
  for (let i = 0; i < facts.length; i++) {
    const fact = String(facts[i] ?? "");
    const n = i + 1;
    if (!/\[§[^\]]+\]\s*$/.test(fact)) {
      issues.push(`fact ${n}: no [§heading] anchor at the end`);
      continue;
    }
    for (const match of fact.matchAll(/\[§([^\]]+)\]/g)) {
      const heading = match[1].trim();
      if (!headings.has(heading)) {
        issues.push(`fact ${n}: anchor §${heading} is not a heading of the body`);
      }
    }
    if (fact.length > DIGEST_LIMITS.factMaxChars) {
      issues.push(`fact ${n}: ${fact.length} characters, over the ${DIGEST_LIMITS.factMaxChars} limit`);
    }
  }
  if (facts.length > DIGEST_LIMITS.maxFacts) {
    issues.push(`digest holds ${facts.length} facts, over the cap of ${DIGEST_LIMITS.maxFacts}`);
  }
  return issues;
}

/**
 * The verdict over one document's digest: none — no digest, unverified — a
 * digest without a stamp, stale — the stamp differs from the body hash,
 * fresh — equal.
 *
 * @param {{ digest: unknown, digestOf: unknown, bodyHash: unknown }} input
 * @returns {"none" | "unverified" | "stale" | "fresh"}
 */
export function digestState({ digest, digestOf, bodyHash }) {
  if (!Array.isArray(digest) || digest.length === 0) return "none";
  if (typeof digestOf !== "string" || digestOf === "") return "unverified";
  return digestOf === bodyHash ? "fresh" : "stale";
}

/** The directory of a posix path; "" for a file in the project root. */
function dirOf(p) {
  const dir = posix.dirname(p);
  return dir === "." ? "" : dir;
}

/** The slug of a path: its file name without the extension. */
function slugOf(p) {
  return posix.basename(p, posix.extname(p));
}

/**
 * The markdown links of a document that point at other known documents.
 *
 * A link is taken as "[text](path.md)"; the fragment is dropped, an external
 * URL is ignored, and the path is resolved against the directory of the
 * document. A link whose target is not a known path is dropped.
 *
 * @param {string} body — the body of the document.
 * @param {string} fromPath — the path of the document, relative to the root.
 * @param {Set<string>} knownPaths — every path of the corpus.
 * @returns {string[]} sorted paths, without duplicates.
 */
/**
 * Decodes percent escapes of a path the way a markdown renderer does:
 * consecutive `%XX` escapes become one UTF-8 byte sequence, everything else
 * stays as written. A malformed escape (a lone `%`, non-hex digits) or a byte
 * run that is not valid UTF-8 stays as written — the decode never throws.
 *
 * @param {string} path — the path as written.
 * @returns {string} the decoded path when the escapes name a UTF-8 string, the input otherwise.
 */
export function decodePath(path) {
  const text = String(path ?? "");
  if (!text.includes("%")) return text;
  return text.replace(/(?:%[0-9a-fA-F]{2})+/g, (run) => {
    const bytes = [];
    for (let i = 0; i < run.length; i += 3) bytes.push(parseInt(run.slice(i + 1, i + 3), 16));
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes));
    } catch {
      return run;
    }
  });
}

/** Collect the markdown-style link targets of a body: the ones resolving inside the
 *  corpus and the ones pointing outside it (dead cross-references). A target is
 *  resolved by its raw joined path first — a file whose name literally holds `%20`
 *  still resolves as written — then by the percent-decoded one, so an escaped link
 *  names the document a renderer would open; a decoded match is recorded as the
 *  corpus path it names, a miss is reported as written. */
function linkTargets(body, fromPath, knownPaths) {
  const dir = dirOf(fromPath);
  const resolved = new Set();
  const broken = new Set();
  // Code is not prose: a fenced block or an inline code span holding a template
  // example (`[<label>](docs/product/roadmap.md)`, `[text](path.md)`) is neither
  // a link nor a broken one — the same rule the mention extractor follows.
  const lines = String(body ?? "").split("\n");
  const inside = fencedLines(lines);
  // A destination wrapped in `<>` (a path holding a space or a bracket) is one
  // destination; the angle brackets are stripped below.
  const pattern = /\[[^\]]*\]\((?:<([^>]*)>|([^)]*))\)/g;

  for (let i = 0; i < lines.length; i++) {
    if (inside[i]) continue;
    const text = lines[i].replace(/(`+)[^`]*?\1/g, " ");
    pattern.lastIndex = 0;
    let match = pattern.exec(text);
    while (match !== null) {
      let target = (match[1] !== undefined ? match[1] : match[2]).trim();
      if (target.startsWith("<") && target.endsWith(">")) target = target.slice(1, -1).trim();
      target = target.split("#")[0].trim();
      if (target && !/^[a-z][a-z0-9+.-]*:/i.test(target)) {
        const path = posix.join(dir, target.startsWith("/") ? target.slice(1) : target);
        if (knownPaths && knownPaths.has(path)) resolved.add(path);
        else {
          const decoded = decodePath(path);
          if (knownPaths && knownPaths.has(decoded)) resolved.add(decoded);
          else broken.add(path);
        }
      }
      match = pattern.exec(text);
    }
  }

  return { resolved: [...resolved].sort(), broken: [...broken].sort() };
}

export function extractLinks(body, fromPath, knownPaths) {
  return linkTargets(body, fromPath, knownPaths).resolved;
}

/** The markers of the region kb-weave writes its typed edges into. */
export const WEAVE_REGION_START = "<!-- kb-weave:related -->";
export const WEAVE_REGION_END = "<!-- /kb-weave:related -->";

/**
 * The typed edges of a document's marked `## Related` region — one line per
 * edge, `- <type>: [<token>](<href>) — <reason>`. Only the marked region is
 * read: a hand-written `## Related` is prose, not an edge, and a marker named
 * inside a fence or without a region of its own yields nothing.
 *
 * @param {string} body — the body of the document.
 * @param {string} fromPath — the path of the document, relative to the root.
 * @param {Set<string>} [knownPaths] — every path of the corpus; an edge to an
 *   unknown target is dropped, the way an unknown link is.
 * @returns {Array<{ target: string, type: string, reason: string, anchor: string, evidence?: { path: string, line: number } }>} in document order.
 */
export function parseWeaveRegion(body, fromPath, knownPaths) {
  const lines = String(body ?? "").split("\n");
  const inside = fencedLines(lines);
  const dir = dirOf(fromPath);
  const edges = [];
  let region = false;
  for (let i = 0; i < lines.length; i++) {
    if (inside[i]) continue;
    const line = lines[i].replace(/\r$/, "").trim();
    if (line === WEAVE_REGION_START) {
      region = true;
      continue;
    }
    if (line === WEAVE_REGION_END) {
      region = false;
      continue;
    }
    if (!region) continue;
    // A destination wrapped in `<>` (a path holding a space or a bracket) is one
    // destination; the angle brackets are not part of the path.
    const match = /^- ([a-z_]+): \[[^\]]*\]\((?:<([^>]*)>|([^)]*))\)(?:\s+\u2014\s+(.*))?$/.exec(line);
    if (!match) continue;
    const [rawPath, fragment = ""] = (match[2] !== undefined ? match[2] : match[3]).trim().split("#");
    const target = posix.join(dir, rawPath.trim());
    if (knownPaths && !knownPaths.has(target)) continue;
    // The evidence reference the renderer put under the edge, when it carries one:
    // a ledger rebuilt from the committed block keeps it, so a later apply can
    // re-check the judgement instead of refusing the edge for want of one.
    let evidence;
    const next = i + 1 < lines.length && !inside[i + 1] ? lines[i + 1].replace(/\r$/, "").trim() : "";
    const evidenceMatch = /^- evidence:\s*(.+):(\d+)$/.exec(next);
    if (evidenceMatch) evidence = { path: evidenceMatch[1].trim(), line: Number(evidenceMatch[2]) };
    edges.push({ target, type: match[1], reason: (match[4] || "").trim(), anchor: fragment.trim(), ...(evidence ? { evidence } : {}) });
  }
  return edges;
}

/** The link targets of a body that resolve to no known document — dead cross-references,
 *  the corpus-health signal the build and audit reports surface. */
export function brokenLinks(body, fromPath, knownPaths) {
  return linkTargets(body, fromPath, knownPaths).broken;
}

/** The freshness threshold: a draft whose last change is more than this many
 *  calendar days before today is stale. */
export const DRAFT_STALE_DAYS = 30;

/**
 * The freshness predicates — pure functions of records, change dates and today.
 *
 * A change date is what the document's history says (`gitChangeDates` of kb-fs):
 * the git author date of the last commit that touched it, or the local calendar
 * day of an uncommitted edit. The days are counted between the UTC midnights of
 * the two `YYYY-MM-DD` strings, so the arithmetic does not depend on the
 * machine's clock zone.
 *
 * @param {Array<{ path: string, status?: string, lastUpdated?: string }>} records
 * @param {Map<string, string>} changeDates — path → `YYYY-MM-DD`; a record without one is silent.
 * @param {string} today — `YYYY-MM-DD`.
 * @returns {{ staleDrafts: string[], drifted: string[] }}
 */
export function freshnessFindings(records, changeDates, today) {
  const staleDrafts = [];
  const drifted = [];
  for (const record of records) {
    const changed = changeDates.get(record.path);
    if (!changed) continue;
    if (record.status === "draft" && daysBetween(changed, today) > DRAFT_STALE_DAYS) staleDrafts.push(record.path);
    if (record.lastUpdated && !Number.isNaN(new Date(record.lastUpdated).getTime()) && changed > record.lastUpdated) {
      drifted.push(record.path);
    }
  }
  return { staleDrafts, drifted };
}

/**
 * The drifted documents with the date that would be the correct `last-updated`:
 * a document whose last change is later than the frontmatter's stamp carries
 * its git change date — the tool prints stamps, a human or an agent pastes them.
 *
 * @param {Array<{ path: string, lastUpdated?: string }>} records
 * @param {Map<string, string>} changeDates — path → `YYYY-MM-DD`.
 * @returns {Array<{ path: string, stamp: string }>} sorted by path.
 */
export function driftStamps(records, changeDates) {
  const out = [];
  const dates = changeDates instanceof Map ? changeDates : new Map(Object.entries(changeDates || {}));
  for (const record of records) {
    const changed = dates.get(record.path);
    if (!changed) continue;
    if (!record.lastUpdated || Number.isNaN(new Date(record.lastUpdated).getTime())) continue;
    if (changed > record.lastUpdated) out.push({ path: record.path, stamp: changed });
  }
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** A task's scope line in a plan: `- Files:` / `- Файлы:` (and wrapped lines). */
const PLAN_FILES_BULLET = /^[-*+]\s*(?:files?|файл[а-яё]*)\s*:/i;
/** The header form some older plans use: `**Files:**` followed by `- Create:` bullets. */
const PLAN_FILES_HEADER = /^(?:files?|файл[а-яё]*)\s*:\s*$/i;
const PLAN_DONE_LINE = /^\s*[-*+]\s*\**\s*(?:done|сделано|готово)\s*\**\s*:/i;

/** Strips markdown emphasis so `**Files:**` reads as `Files:`. */
const undecorate = (line) => line.replace(/\*\*|__|\*/g, "").trim();

/** The backticked paths of a plan's `- Files:` lines — the inline bullet and the
 *  older header form with bullets beneath it; a wrapped continuation line
 *  belongs to the scope line above it. */
export function planCitedPaths(body) {
  const lines = String(body ?? "").split("\n");
  const paths = new Set();
  const collect = (line) => {
    for (const match of line.matchAll(/`([^`\n]+)`/g)) {
      const value = match[1].trim().replace(/\\/g, "/");
      if (value) paths.add(value);
    }
  };
  for (let i = 0; i < lines.length; i++) {
    const plain = undecorate(lines[i]);
    if (PLAN_FILES_BULLET.test(plain)) {
      collect(lines[i]);
      let j = i + 1;
      while (
        j < lines.length &&
        lines[j].trim() &&
        !/^\s*[-*+]\s/.test(lines[j]) &&
        !/^\s*#/.test(lines[j])
      ) {
        collect(lines[j]);
        j++;
      }
      continue;
    }
    if (PLAN_FILES_HEADER.test(plain)) {
      let j = i + 1;
      while (j < lines.length && lines[j].trim() && /^\s*[-*+]\s/.test(lines[j])) {
        collect(lines[j]);
        j++;
      }
    }
  }
  return [...paths];
}

/**
 * The plan-closure candidates (D9): a document that declares `- Files:` lines
 * and carries no `- Done:` line, whose cited paths were changed after the
 * document's `last-updated`. The criterion is mechanical — the output says
 * "candidate", never "closed".
 *
 * @param {Array<{ path: string, lastUpdated?: string }>} records
 * @param {Record<string, string>} bodies — path → body of the document.
 * @param {Map<string, string>} changeDates — path → `YYYY-MM-DD`.
 * @returns {Array<{ path: string, cited: number, moved: number }>} sorted by path.
 */
export function planClosureFindings(records, bodies = {}, changeDates) {
  const dates = changeDates instanceof Map ? changeDates : new Map(Object.entries(changeDates || {}));
  if (dates.size === 0) return [];
  const out = [];
  for (const record of records) {
    const body = bodies[record.path];
    if (typeof body !== "string") continue;
    const lines = body.split("\n");
    if (lines.some((line) => PLAN_DONE_LINE.test(line))) continue;
    const cited = planCitedPaths(body);
    if (!cited.length) continue;
    if (!record.lastUpdated || Number.isNaN(new Date(record.lastUpdated).getTime())) continue;
    const moved = cited.filter((path) => {
      const changed = dates.get(path);
      return changed && changed > record.lastUpdated;
    }).length;
    if (moved > 0) out.push({ path: record.path, cited: cited.length, moved });
  }
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** Whole calendar days from `a` to `b`, both `YYYY-MM-DD`, over UTC midnights. */
function daysBetween(a, b) {
  const from = Date.parse(`${a}T00:00:00Z`);
  const to = Date.parse(`${b}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.round((to - from) / 864e5);
}

/** The frontmatter fields that hold relations between documents. */
export const RELATION_FIELDS = [
  "parent",
  "depends_on",
  "children",
  "br",
  "us",
  "supersedes",
  "related",
  "decisions",
];

/**
 * The relation fields written with a hyphen. The shipped spec templates teach
 * `depends-on:` while the resolver reads `depends_on`, so the alias is read and
 * resolved under the **canonical key** — `statusChainFindings` and
 * `classifyCycle` compare `entry.key === "depends_on"`, and an alias that
 * emitted its own key would drop those documents out of both checks. The raw
 * field stays on the record; the audit names the spelling as a finding.
 */
export const RELATION_ALIASES = { "depends-on": "depends_on" };

/**
 * The relation fields that are symmetric by nature: two documents naming each
 * other through `related` is not a cycle, and an in-force document pointing at a
 * draft through `related` or `decisions` is not a broken chain. They resolve into
 * the graph like any relation and stay out of the two hierarchy checks.
 */
export const SYMMETRIC_RELATION_FIELDS = ["related", "decisions"];

/** The canonical relation field → the hyphenated spellings that alias it. */
const ALIASES_OF = Object.entries(RELATION_ALIASES).reduce((map, [alias, canonical]) => {
  if (!map[canonical]) map[canonical] = [];
  map[canonical].push(alias);
  return map;
}, {});

/**
 * Builds the index record of a document.
 *
 * The relation fields are kept as they are: the resolver reads them from the
 * record, and other hooks may want them as well.
 *
 * An excluded document keeps its metadata but gives up its body: no gist, no
 * anchor, no links — nothing of the text is copied into the index.
 *
 * @param {{ path: string, content: string, knownPaths: Set<string>, mtime: number, excluded?: boolean }} input
 * @returns {Record<string, unknown>} the record.
 */
/**
 * The leading `key: value` block of a body without frontmatter — the inbox signal
 * format (`тип` / `карточка` / `кто` / `факт`). Two fields or more make a block; a
 * single line is prose.
 *
 * @param {string} body
 * @returns {{ fields: Record<string, string>, line: number } | null}
 */
export function parseLeadingBlock(body) {
  const lines = String(body ?? "").split("\n");
  const fields = {};
  let line = 0;
  for (let i = 0; i < Math.min(lines.length, 20); i++) {
    const raw = lines[i].replace(/\r$/, "").trim();
    if (!raw) {
      if (Object.keys(fields).length) break;
      continue;
    }
    const match = /^([^:]{1,20}):\s*(.+)$/.exec(raw);
    if (!match) break;
    if (!line) line = i + 1;
    fields[match[1].trim().toLowerCase()] = match[2].trim();
  }
  return Object.keys(fields).length >= 2 ? { fields, line } : null;
}

/**
 * The anchor of a document without a `##`/`###` section: the first heading of any
 * level, else the leading `key: value` block. Null when the body has neither.
 *
 * @param {string} body
 * @returns {{ heading: string, line: number, chars: number } | null}
 */
export function fallbackAnchor(body) {
  const lines = String(body ?? "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const match = /^#{1,6}\s+(.*)$/.exec(lines[i].replace(/\r$/, "").trim());
    if (match) return { heading: match[1].trim(), line: i + 1, chars: 0 };
  }
  const block = parseLeadingBlock(body);
  if (block) return { heading: Object.values(block.fields)[0] || "block", line: block.line, chars: 0 };
  return null;
}

/** The title a body carries when the frontmatter does not: its first heading, else the
 *  first value of the leading `key: value` block. */
export function leadingTitle(body) {
  const lines = String(body ?? "").split("\n");
  for (const raw of lines) {
    const match = /^#{1,6}\s+(.*)$/.exec(raw.replace(/\r$/, "").trim());
    if (match) return match[1].trim();
  }
  const block = parseLeadingBlock(body);
  return block ? Object.values(block.fields)[0] || "" : "";
}

export function buildRecord({ path, content, knownPaths, mtime, excluded }) {
  const { data, body, bodyStartLine } = parseFrontmatter(content);
  const str = (value) => (typeof value === "string" ? value : "");
  const anchor = excluded ? null : extractAnchor(body) || fallbackAnchor(body);
  // Aliases — the search words of the task, not of the document. A manual,
  // frontmatter-defined synonym: "пропускной пункт" on REQ-015 is found without
  // any vector magic. An excluded document gives them up with the rest of its text.
  const rawAliases = data.aliases;
  const aliases = Array.isArray(rawAliases)
    ? rawAliases.map((item) => String(item).trim()).filter(Boolean)
    : typeof rawAliases === "string" && rawAliases.trim()
      ? [rawAliases.trim()]
      : [];

  const record = {
    path,
    id: str(data.id),
    title: str(data.title) || (excluded ? "" : leadingTitle(body)),
    status: str(data.status),
    owner: str(data.owner),
    service: str(data.service),
    docType: str(data["doc-type"]) || str(data.type),
    aliases: excluded ? [] : aliases,
    created: str(data.created),
    lastUpdated: str(data["last-updated"]),
    // The significance verdict — the sweep proposes the mark, the owner
    // confirms it. The parser returns strings and `Boolean("false")` is true,
    // so the verdict reads true only from the trimmed, lower-cased word "true";
    // an excluded document keeps the field with the rest of its metadata.
    loadBearing: String(data["load-bearing"] ?? "").trim().toLowerCase() === "true",
    gist: excluded ? "" : extractGist(body, data),
    anchor: anchor
      ? { heading: anchor.heading, line: bodyStartLine + anchor.line - 1, chars: anchor.chars }
      : null,
    // The digest — what the document knows (the middle layer). An excluded
    // document gives it up with the rest of its body, but keeps the body hash:
    // the stamp is provenance, not content.
    digest: excluded ? [] : parseDigest(data),
    digestOf: excluded ? "" : str(data["digest-of"]),
    bodyHash: computeHash(body),
    digestIssues: excluded ? [] : digestIssues(parseDigest(data), body),
    links: excluded ? [] : extractLinks(body, path, knownPaths),
    // The implicit edges: the `.md` paths named in backticks. A weaker statement
    // than a link, so its own kind in the graph and in every report (kb-mentions.mjs).
    mentions: excluded ? [] : extractMentions(body, path, knownPaths),
    // The typed edges of the marked `## Related` region kb-weave writes (shape 10).
    weaveEdges: excluded ? [] : parseWeaveRegion(body, path, knownPaths),
    refs: [],
    hash: computeHash(content),
    bytes: Buffer.byteLength(String(content ?? ""), "utf8"),
    mtime,
  };

  for (const field of RELATION_FIELDS) {
    if (data[field] !== undefined) record[field] = data[field];
  }
  // A hyphenated spelling is kept as written; the resolver reads it under the
  // canonical key (RELATION_ALIASES).
  for (const alias of Object.keys(RELATION_ALIASES)) {
    if (data[alias] !== undefined) record[alias] = data[alias];
  }

  return record;
}

/**
 * Turns a glob into a regular expression. "**" crosses directories, "*" and
 * "?" do not.
 */
function globToRegExp(pattern) {
  let out = "";
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];
    if (char === "*") {
      if (pattern[i + 1] === "*") {
        out += ".*";
        i++;
        if (pattern[i + 1] === "/") i++;
      } else {
        out += "[^/]*";
      }
      continue;
    }
    if (char === "?") {
      out += "[^/]";
      continue;
    }
    out += char.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out}$`);
}

/**
 * Whether a path matches a glob. A pattern without a slash matches at any
 * level, like in .gitignore.
 */
export function matchesPattern(pattern, path) {
  const text = String(pattern);
  const anchored = text.includes("/") ? text : `**/${text}`;
  return globToRegExp(anchored).test(path);
}

/**
 * The paths the index covers: the roots and the include patterns of the
 * configuration, when they are set.
 *
 * @param {string[]} paths — every path of the corpus.
 * @param {{ roots?: string[], include?: string[] }} config
 * @returns {string[]}
 */
export function selectPaths(paths, config) {
  const roots = config.roots || [];
  const include = config.include || [];
  return paths.filter((path) => {
    if (roots.length && !roots.some((root) => path === root || path.startsWith(`${root}/`))) return false;
    if (include.length && !include.some((pattern) => matchesPattern(pattern, path))) return false;
    return true;
  });
}

/**
 * Whether the body of a path must stay out of the index.
 *
 * @param {string} path
 * @param {{ exclude?: string[] }} config
 * @returns {boolean}
 */
export function isExcluded(path, config) {
  const exclude = config.exclude || [];
  return exclude.some((pattern) => matchesPattern(pattern, path));
}

/**
 * The two inputs of an index-vs-disk comparison with the excluded paths dropped
 * from both sides. Build keeps a stub record for every excluded file (the link
 * targets, the digest contradiction report), so hiding them on one side only
 * makes every stub read as missing or every excluded edit as changed — the
 * staleness verdict and `status` compare this view, never the raw inputs.
 *
 * @param {Record<string, unknown>[]} index — the records of the index.
 * @param {string[]} paths — the corpus paths (a selectPaths output).
 * @param {{ exclude?: string[] }} config
 * @returns {{ index: Record<string, unknown>[], corpus: string[] }}
 */
export function comparableState(index, paths, config) {
  return {
    index: index.filter((record) => !isExcluded(record.path, config)),
    corpus: paths.filter((path) => !isExcluded(path, config)),
  };
}

/**
 * Resolves the relation fields of the records against the corpus.
 *
 * A token of a relation field is a link only when it matches an existing id
 * or slug. It resolves to a path in the same directory when there is exactly
 * one, otherwise to the single match in the corpus; several matches stay
 * ambiguous — they are never guessed. A token that matches nothing is free
 * text and is not a link at all.
 *
 * @param {Record<string, unknown>[]} records — every record of the corpus.
 * @param {string[]} keys — the relation fields to read.
 * @returns {{ resolved: number, ambiguous: number, freeText: number,
 *   refs: Record<string, Array<{ key: string, value: string, token: string, resolved: string | null, candidates: string[] }>> }}
 */
export function resolveRefs(records, keys) {
  const byId = new Map();
  const bySlug = new Map();
  const add = (map, key, value) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(value);
  };

  for (const record of records) {
    // A mirror repeats its canonical document's id and slug — counting it here
    // would make every token that names the source ambiguous (the canonical
    // view, D4). A token resolves to the canonical document only.
    if (record.mirrorOf) continue;
    const id = typeof record.id === "string" ? record.id : "";
    if (id) add(byId, id, record.path);
    add(bySlug, slugOf(record.path), record.path);
  }

  const refs = {};
  let resolved = 0;
  let ambiguous = 0;
  let freeText = 0;

  for (const record of records) {
    for (const key of keys) {
      // The canonical field first, then its hyphenated spellings: an alias names
      // the same relation and must not resolve a token twice.
      const seen = new Set();
      const sources = [record[key], ...(ALIASES_OF[key] ?? []).map((alias) => record[alias])];

      for (const raw of sources) {
        if (raw === undefined || raw === null) continue;
        const values = Array.isArray(raw) ? raw : [raw];

        for (const value of values) {
          if (typeof value !== "string") continue;
          if (!refs[record.path]) refs[record.path] = [];
          const tokens = value.match(/[A-Za-z0-9][A-Za-z0-9._-]*/g) || [];

          for (const token of tokens) {
            // Free-text noise is not a slug: bare numbers ("72") and very short tokens
            // ("us", "br") resolve by accident into real documents and pollute the graph.
            if (/^\d+$/.test(token) || token.length < 3) continue;
            if (seen.has(token)) continue;
            seen.add(token);
            const hits = new Set([...(byId.get(token) || []), ...(bySlug.get(token) || [])]);
            const candidates = [...hits];
            if (candidates.length === 0) {
              freeText++;
              continue;
            }
            const dir = dirOf(record.path);
            const here = candidates.filter((candidate) => dirOf(candidate) === dir);
            // Domain scoping (2026-12-01): two product domains (okk-documentation,
            // r&d-documentation) number their BR/UC/SPEC ids independently, so a
            // bare "BR-014" yields one candidate per domain. Prefer the candidate
            // from the referrer's own top-level domain before falling back to the
            // global single-candidate case.
            const domain = record.path.split(/[\\/]/)[0];
            const sameDomain = candidates.filter((candidate) => candidate.split(/[\\/]/)[0] === domain);
            let pool = here.length > 0 ? here : candidates;
            if (pool.length > 1 && sameDomain.length === 1) pool = sameDomain;
            const winner = pool.length === 1 ? pool[0] : null;

            if (winner) {
              resolved++;
              if (!refs[record.path]) refs[record.path] = [];
              refs[record.path].push({ key, value, token, resolved: winner, candidates: [] });
            } else {
              ambiguous++;
              if (!refs[record.path]) refs[record.path] = [];
              refs[record.path].push({
                key,
                value,
                token,
                resolved: null,
                candidates: pool.sort(),
              });
            }
          }
        }
      }
    }
  }

  return { resolved, ambiguous, freeText, refs };
}

/** An id-shaped relation token: an identifier, not a sentence word. */
const ID_SHAPED = /^[A-Za-z][A-Za-z0-9]*-[A-Za-z0-9-]+$/;

/**
 * The id-shaped tokens of the relation fields that name no document at all.
 *
 * `resolveRefs` drops such a token as free text and keeps no `refs` entry for
 * it, so a report that reads only `record.refs` sees ambiguous tokens only.
 * This helper tokenizes the relation fields the way `resolveRefs` does —
 * canonical key plus its hyphenated aliases, one token once per key — and
 * returns the zero-candidate tokens that still look like identifiers. The
 * index shape is untouched.
 *
 * @param {Record<string, unknown>[]} records — the resolution corpus (ids and
 *   slugs; mirrors are skipped the way the resolver skips them).
 * @param {string[]} [keys] — the relation fields to read.
 * @param {Record<string, unknown>[]} [targets] — the records to inspect;
 *   defaults to `records`, so a scoped lint can resolve against the whole corpus.
 * @returns {Record<string, string[]>} path → sorted id-shaped tokens that match
 *   no id or slug.
 */
export function unresolvedRelationTokens(records, keys = RELATION_FIELDS, targets = records) {
  const byId = new Map();
  const bySlug = new Map();
  const add = (map, key, value) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(value);
  };
  for (const record of Array.isArray(records) ? records : []) {
    if (record.mirrorOf) continue;
    const id = typeof record.id === "string" ? record.id : "";
    if (id) add(byId, id, record.path);
    add(bySlug, slugOf(record.path), record.path);
  }
  const out = {};
  for (const record of Array.isArray(targets) ? targets : []) {
    if (record.mirrorOf) continue;
    for (const key of Array.isArray(keys) ? keys : []) {
      const seen = new Set();
      const sources = [record[key], ...(ALIASES_OF[key] ?? []).map((alias) => record[alias])];
      for (const raw of sources) {
        if (raw === undefined || raw === null) continue;
        const values = Array.isArray(raw) ? raw : [raw];
        for (const value of values) {
          if (typeof value !== "string") continue;
          const tokens = value.match(/[A-Za-z0-9][A-Za-z0-9._-]*/g) || [];
          for (const token of tokens) {
            if (/^\d+$/.test(token) || token.length < 3) continue;
            if (seen.has(token)) continue;
            seen.add(token);
            const hits = (byId.get(token) || []).length + (bySlug.get(token) || []).length;
            if (hits > 0) continue;
            if (!ID_SHAPED.test(token)) continue;
            if (!out[record.path]) out[record.path] = [];
            if (!out[record.path].includes(token)) out[record.path].push(token);
          }
        }
      }
    }
  }
  for (const path of Object.keys(out)) out[path].sort();
  return out;
}

/**
 * The frontmatter keys `buildRecord` reads as the face of a document — never a
 * relation field, so never a candidate.
 */
const FACE_FIELDS = new Set([
  "id",
  "title",
  "status",
  "owner",
  "service",
  "doc-type",
  "type",
  "aliases",
  "created",
  "last-updated",
  "load-bearing",
  "description",
  "summary",
  "digest",
  "digest-of",
  "tags",
  "keywords",
]);

/**
 * The two relation-field findings the audit prints, both report-only.
 *
 * A **spelling** is a frontmatter key the resolver reads only under another name
 * (`depends-on` for `depends_on`) — the edge works, the spelling is still worth
 * naming. A **candidate** is a key the resolver does not read at all whose value
 * is a string or a list holding, as a whole item, an existing id or corpus path
 * (an `<id>#<section>` item counts); it is printed as a candidate, never as a
 * defect. A bare slug is not a candidate — it collides with ordinary prose words.
 *
 * @param {Record<string, unknown>[]} records — every record of the corpus.
 * @param {Record<string, Record<string, unknown>>} frontmatter — the raw
 *   frontmatter map per path, as `parseFrontmatter` returns it.
 * @returns {{ spellings: Array<{ path: string, field: string, canonical: string }>,
 *   candidates: Array<{ path: string, field: string, token: string }> }}
 */
export function relationFieldFindings(records, frontmatter = {}) {
  // Only ids and paths are candidate tokens — a bare slug ("reviewer", "write")
  // collides with ordinary frontmatter words and would drown the finding.
  const known = new Set();
  for (const record of records) {
    if (typeof record.id === "string" && record.id) known.add(record.id);
    known.add(record.path);
  }

  const spellings = [];
  const candidates = [];
  const paths = records.map((record) => record.path).sort();

  for (const path of paths) {
    const data = frontmatter[path];
    if (!data || typeof data !== "object") continue;
    for (const field of Object.keys(data).sort()) {
      if (RELATION_FIELDS.includes(field)) continue;
      const canonical = field.replace(/-/g, "_");
      if (canonical !== field && RELATION_FIELDS.includes(canonical)) {
        spellings.push({ path, field, canonical });
        continue;
      }
      if (FACE_FIELDS.has(field)) continue;
      const values = Array.isArray(data[field]) ? data[field] : [data[field]];
      for (const value of values) {
        if (typeof value !== "string") continue;
        const token = value.trim().split("#")[0].trim();
        if (token && known.has(token)) {
          candidates.push({ path, field, token });
          break;
        }
      }
    }
  }

  return { spellings, candidates };
}

/**
 * The chain contract over the `supersedes` edges, both ways (D8): a token that
 * resolves to no document or to several, and a resolved target whose `status`
 * does not start with `superseded`. An unresolved token of `supersedes` is a
 * finding, where the same token in any other relation field is free text that
 * `resolveRefs` discards — so the tokens the resolver dropped are taken from
 * the raw records, and the ones it kept are judged through its refs.
 *
 * @param {Record<string, unknown>[]} records — every record of the corpus.
 * @param {{ refs: Record<string, Array<{ key: string, value: string, token: string, resolved: string | null, candidates: string[] }>> }} refs —
 *   the resolveRefs output computed over the same records.
 * @returns {string[]} one line per finding, naming the record, the token and the target.
 */
export function chainFindings(records, refs) {
  const byPath = new Map(records.map((record) => [record.path, record]));
  const findings = [];
  const judged = new Set(); // "path\u0000value\u0000token" — already carried by a ref entry

  for (const [path, list] of Object.entries(refs?.refs ?? {})) {
    for (const ref of list) {
      if (ref.key !== "supersedes") continue;
      judged.add(`${path}\u0000${ref.value}\u0000${ref.token}`);
      if (ref.resolved === null) {
        findings.push(`${path} — supersedes "${ref.token}" matches several documents: ${ref.candidates.join(", ")}`);
        continue;
      }
      const target = byPath.get(ref.resolved);
      const status = target && typeof target.status === "string" ? target.status : "";
      if (!status.startsWith("superseded")) {
        findings.push(
          `${path} — supersedes "${ref.token}" → ${ref.resolved} whose status is "${status || "none"}", not superseded`,
        );
      }
    }
  }

  // The tokens resolveRefs dropped as free text. For a supersedes edge a token
  // must name a real document — the dropped ones come back as findings.
  for (const record of records) {
    const raw = record.supersedes;
    if (raw === undefined || raw === null) continue;
    const values = Array.isArray(raw) ? raw : [raw];
    for (const value of values) {
      if (typeof value !== "string") continue;
      for (const token of value.match(/[A-Za-z0-9][A-Za-z0-9._-]*/g) || []) {
        if (/^\d+$/.test(token) || token.length < 3) continue;
        if (judged.has(`${record.path}\u0000${value}\u0000${token}`)) continue;
        findings.push(`${record.path} — supersedes "${token}" resolves to no document`);
      }
    }
  }

  return findings;
}

/** Escapes the pipes of a markdown table cell. */
function cell(text) {
  return String(text ?? "").replace(/\|/g, "\\|");
}

/** Cuts a gist to 120 characters at a word boundary, without an ellipsis. */
export function cut(text, limit) {
  const value = String(text ?? "");
  if (value.length <= limit) return value;
  const cut = value.slice(0, limit);
  const space = cut.lastIndexOf(" ");
  return space > 0 ? cut.slice(0, space) : cut;
}

/**
 * Renders the map of a directory: the table of its documents and the list of
 * its subdirectories.
 *
 * @param {string} dir — the directory, relative to the project root; "" is the root.
 * @param {Record<string, unknown>[]} records — the documents of the directory.
 * @param {{ dir: string, count: number, map?: boolean }[]} children — the subdirectories.
 * @param {number} gistMaxChars — how long the gist of a row may be.
 * @returns {string} the markdown of the map.
 */
export function renderMap(dir, records, children, gistMaxChars = 120, changeDates = null) {
  const rows = [...records].sort((a, b) => {
    const keyA = a.id || a.path;
    const keyB = b.id || b.path;
    if (keyA !== keyB) return keyA < keyB ? -1 : 1;
    return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
  });

  const lines = [
    `# ${dir === "" ? "." : dir}`,
    "",
    `${rows.length} documents.`,
    "",
    changeDates && changeDates.size
      ? "| ID | Title | Gist | Anchor | File | Changed |"
      : "| ID | Title | Gist | Anchor | File |",
    changeDates && changeDates.size ? "|---|---|---|---|---|---|" : "|---|---|---|---|---|",
  ];

  for (const record of rows) {
    const anchor = record.anchor && record.anchor.heading ? `§${record.anchor.heading}` : "";
    const changed = changeDates && changeDates.size ? ` ${cell(changeDates.get(record.path) ?? "")} |` : "";
    lines.push(
      `| ${cell(record.id)} | ${cell(record.title)} | ${cell(cut(record.gist, gistMaxChars))} | ${cell(anchor)} | ${cell(record.path)} |${changed}`,
    );
  }

  if (children && children.length) {
    lines.push("");
    for (const child of children) {
      const name = posix.basename(child.dir);
      if (child.map === false) {
        lines.push(`- ${child.dir} — ${child.count} documents (no map: a single document)`);
        continue;
      }
      lines.push(`- [${child.dir}](${name}/INDEX.md) — ${child.count} documents`);
    }
  }

  return `${lines.join("\n")}\n`;
}

/**
 * Builds the maps of the corpus: one map per directory that holds documents.
 *
 * A directory with a single document gets no map of its own — the row moves
 * to the map of its nearest ancestor, but the directory stays visible in the
 * child list of that ancestor. The root map lists the top level.
 *
 * @param {Record<string, unknown>[]} records — every record of the corpus.
 * @param {number} gistMaxChars — how long the gist of a row may be.
 * @returns {Map<string, string>} directory path -> markdown of its map.
 */
export function buildMaps(records, gistMaxChars = 120, changeDates = null) {
  const own = new Map();
  const counts = new Map();
  for (const record of records) {
    const dir = dirOf(record.path);
    if (!own.has(dir)) own.set(dir, []);
    own.get(dir).push(record);
    counts.set(dir, (counts.get(dir) || 0) + 1);
  }

  // Deepest directories first: a lonely row moves up until its directory
  // holds at least two documents.
  const rows = new Map(own);
  let moved = true;
  while (moved) {
    moved = false;
    const dirs = [...rows.keys()].sort((a, b) => b.split("/").length - a.split("/").length);
    for (const dir of dirs) {
      if (dir === "") continue;
      const list = rows.get(dir);
      if (!list || list.length !== 1) continue;
      const parent = dirOf(dir);
      if (!rows.has(parent)) rows.set(parent, []);
      rows.get(parent).push(...list);
      rows.set(dir, []);
      moved = true;
    }
  }

  const maps = new Map();
  for (const [dir, list] of rows) {
    if (list.length === 0 && dir !== "") continue;
    const children = [];
    for (const other of rows.keys()) {
      if (other === dir || other === "") continue;
      if (dirOf(other) !== dir) continue;
      const count = counts.get(other) || 0;
      children.push({ dir: other, count, map: (rows.get(other) || []).length > 0 });
    }
    children.sort((a, b) => (a.dir < b.dir ? -1 : a.dir > b.dir ? 1 : 0));
    maps.set(dir, renderMap(dir, list, children, gistMaxChars, changeDates));
  }

  return maps;
}

/** The fields of a record that the search reads, with their weights. */
const SEARCH_FIELDS = [
  ["id", 5],
  ["title", 4],
  ["gist", 3],
  ["aliases", 3],
  ["heading", 2],
  ["path", 1],
];

/** The text of a searchable field of a record. */
function fieldText(record, field) {
  if (field === "heading") {
    return record.anchor && typeof record.anchor.heading === "string" ? record.anchor.heading : "";
  }
  const value = record[field];
  if (Array.isArray(value)) return value.map(String).join(" ");
  return typeof value === "string" ? value : "";
}

/** The words of a query, split by intent: a word with a leading `-` must not
 *  appear (on the face or in the sections), every other word must be found.
 *  A lone `-` is not a word. */
export function parseQuery(query) {
  const include = [];
  const exclude = [];
  for (const raw of String(query ?? "").split(/\s+/)) {
    if (!raw || raw === "-") continue; // a lone dash is not a word
    if (raw.length > 1 && raw.startsWith("-")) exclude.push(raw.slice(1).toLowerCase());
    else include.push(raw.toLowerCase());
  }
  return { include, exclude };
}

/** The words of a text; hyphens stay inside a word, so "REQ-018" is one word. */
function wordsOf(text) {
  return String(text)
    .toLowerCase()
    .split(/[^\p{L}\p{N}_-]+/u)
    .filter(Boolean);
}

/** The weight of a query word in a record, 0 when the word is not there. */
function wordWeight(record, word) {
  const target = word.toLowerCase();
  for (const [field, weight] of SEARCH_FIELDS) {
    const text = fieldText(record, field);
    if (text && wordsOf(text).includes(target)) return weight;
  }
  if (target.length >= 4) {
    const stem = target.slice(0, -1);
    for (const [field, weight] of SEARCH_FIELDS) {
      const text = fieldText(record, field);
      if (text && wordsOf(text).some((w) => w.startsWith(stem))) return weight;
    }
  }
  return 0;
}

/**
 * Searches the corpus by the face of its documents: id, title, gist, anchor
 * and path. Every word of the query must be found.
 *
 * @param {Record<string, unknown>[]} records — every record of the corpus.
 * @param {string} query — the query.
 * @returns {Array<{ path: string, id: string, title: string, gist: string, anchor: unknown, score: number }>}
 */
/** Bumped whenever the shape of a record or of the section statistics changes
 *  (a new field such as `aliases`, the stop-word filter, splitting, limits):
 *  the CLI folds it into the config fingerprint, so an incremental rebuild
 *  never reuses artifacts produced by an older shape.
 *  2 — the `aliases` field and the stop-word filter.
 *  3 — the digest fields (`digest`, `digestOf`, `bodyHash`, `digestIssues`);
 *      the ref entries carry their token.
 *  4 — link targets decode before they resolve; the `links` of a corpus with
 *      percent-escaped links change.
 *  5 — the record carries the load-bearing verdict (`loadBearing`).
 *  6 — the record carries the mention edges (`mentions`).
 *  7 — the record carries every relation field the corpus uses (`related`,
 *      `decisions`) and the hyphenated spelling (`depends-on`): a record
 *      without them would resolve no edge of those fields, and an incremental
 *      rebuild must not reuse it.
 *  8 — the record carries the mirror mark (`mirrorOf`).
 *  9 — links are extracted outside fenced code and inline code spans only; the
 *      `links` and the broken targets of a document with a template example
 *      change.
 *  10 — the record carries the typed edges of the marked `## Related` region
 *      (`weaveEdges`): a document the region was written into after the build
 *      must not be reused. */
export const INDEX_SHAPE_VERSION = 10;

export function searchIndex(records, query) {
  const { include: terms, exclude } = parseQuery(query);
  const hits = [];

  for (const record of records) {
    let score = 0;
    let matched = true;
    for (const term of terms) {
      const weight = wordWeight(record, term);
      if (weight === 0) {
        matched = false;
        break;
      }
      score += weight;
    }
    if (!matched) continue;
    // An excluded word anywhere on the face strikes the document — negatives
    // apply to both tiers, or they would not narrow anything.
    if (exclude.some((term) => wordWeight(record, term) > 0)) continue;
    hits.push({
      path: record.path,
      id: record.id,
      title: record.title,
      status: record.status,
      docType: record.docType,
      gist: record.gist,
      anchor: record.anchor,
      score,
    });
  }

  hits.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    if (a.path.length !== b.path.length) return a.path.length - b.path.length;
    return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
  });

  return hits;
}

/**
 * The sections of a body: every ATX heading of any level starts one, the text
 * before the first heading is a section with an empty heading. Lines inside
 * fenced code blocks do not start sections, but belong to the section text —
 * a code identifier is a legitimate search term.
 *
 * The line of a section is absolute: the line of its heading in the file.
 *
 * @param {string} body — the body of a document.
 * @param {number} bodyStartLine — the 1-based line of the body in the file.
 * @returns {Array<{ heading: string, line: number, text: string }>}
 */
export function extractSections(body, bodyStartLine = 1) {
  const lines = String(body ?? "").split("\n");
  const inside = fencedLines(lines);
  const sections = [];
  let current = { heading: "", line: 0, text: [] };

  const flush = () => {
    const text = current.text.join("\n").trim();
    if (text) sections.push({ heading: current.heading, line: current.line, text });
  };

  for (let i = 0; i < lines.length; i++) {
    const match = inside[i] ? null : /^(#{1,6})\s+(.*)$/.exec(stripCr(lines[i]));
    if (match) {
      flush();
      current = { heading: match[2].trim(), line: bodyStartLine + i, text: [] };
    } else {
      current.text.push(lines[i]);
    }
  }
  flush();

  return sections;
}

/** Closed-class service words of both corpus languages: they carry no
 *  retrieval signal — IDF suppressed them anyway — and only occupied the
 *  sections artifact. Not counted, not stored, not searched. */
const STOP_WORDS = new Set([
  "и", "в", "во", "не", "что", "он", "на", "я", "с", "со", "как", "а", "то",
  "все", "она", "так", "его", "но", "да", "ты", "к", "у", "же", "вы", "за",
  "бы", "по", "только", "её", "мне", "было", "вот", "от", "меня", "ещё",
  "этот", "эта", "эти", "из", "у", "для",
  "the", "a", "an", "of", "to", "in", "on", "and", "or", "is", "are", "was",
  "were", "be", "been", "for", "with", "as", "by", "at", "from", "that",
  "this", "it", "its", "not",
]);

/**
 * The term frequencies of a text: the words of `wordsOf` that are two
 * characters or longer and are not stop words. The rare words rank themselves
 * through IDF; the stop-word filter only stops them from being stored.
 *
 * @param {string} text
 * @returns {Record<string, number>}
 */
export function sectionTerms(text) {
  // Null-prototype: text words like "constructor" collide with the keys of
  // Object.prototype — (terms[word] || 0) would pick up the inherited function,
  // len would become NaN, and BM25 scoring would silently empty the whole
  // body search (reproduces on any section where the word "constructor" occurs).
  const terms = Object.create(null);
  for (const word of wordsOf(text)) {
    if (word.length < 2 || STOP_WORDS.has(word)) continue;
    terms[word] = (terms[word] || 0) + 1;
  }
  return terms;
}

/** A section longer than this gives its first words only: the terms of an
 *  appendix-sized section flood the artifact without adding recall. */
const SECTION_TEXT_LIMIT = 6000;

/** Cuts a text at a word boundary, never inside a word. */
function clampSectionText(text) {
  if (text.length <= SECTION_TEXT_LIMIT) return text;
  const cut = text.slice(0, SECTION_TEXT_LIMIT);
  const space = cut.lastIndexOf(" ");
  return space > 0 ? cut.slice(0, space) : cut;
}

/**
 * The section statistics of one document — the derived artifact of the body
 * search. The body itself is never copied: only per-section term counts,
 * a heading and a line.
 *
 * @param {string} path — the path of the document, relative to the root.
 * @param {string} content — the whole document.
 * @returns {{ path: string, sections: Array<{ h: string, line: number, terms: Record<string, number> }> } | null}
 *   null when the document holds no indexable section.
 */
export function buildSections(path, content) {
  const { body, bodyStartLine } = parseFrontmatter(content);
  const sections = extractSections(body, bodyStartLine)
    .map((section) => ({
      h: section.heading,
      line: section.line,
      terms: sectionTerms(`${section.heading}\n${clampSectionText(section.text)}`),
    }))
    .filter((section) => Object.keys(section.terms).length > 0);
  if (!sections.length) return null;
  return { path, sections };
}

/** The total number of tokens a term-frequency map holds. */
function termsLength(terms) {
  let total = 0;
  for (const key in terms) total += terms[key];
  return total;
}

/**
 * The count of a query term in a section: the exact word, or — as in the face
 * search — any word that starts with the query term without its last
 * character. The first word that matches gives the count.
 */
function sectionTf(terms, term, stem) {
  if (terms[term]) return terms[term];
  if (!stem) return 0;
  for (const word in terms) {
    if (word.startsWith(stem)) return terms[word];
  }
  return 0;
}

/** The fields of a record that the body search reads for the face presence. */
const BM25_K1 = 1.5;
const BM25_B = 0.75;

/**
 * The two-tier search: the face hits first (searchIndex, unchanged), then the
 * documents that hold every query word somewhere in their body sections but
 * not on their face. The body hits are ranked by BM25 over the sections of a
 * document; the anchor of a body hit is its best section.
 *
 * Every query word must be found: in the body sections of the document or on
 * its face. A word found only on the face ranks the document through its
 * sections alone — a document without a matching section does not appear.
 *
 * @param {Record<string, unknown>[]} records — every record of the corpus.
 * @param {{ docs: Array<{ path: string, sections: Array<{ h: string, line: number, terms: Record<string, number> }> }> } | null} stats
 *   the section statistics; null turns the body tier off.
 * @param {string} query — the query.
 * @returns {{ face: Array<object>, body: Array<object> }}
 */
export function searchWithBody(records, stats, query) {
  const face = searchIndex(records, query);

  const { include, exclude } = parseQuery(query);
  const terms = [...new Set(include)];
  if (!stats || !Array.isArray(stats.docs) || !stats.docs.length || !terms.length) {
    return { face, body: [] };
  }
  const queryTerms = terms.map((term) => ({
    term,
    stem: term.length >= 4 ? term.slice(0, -1) : "",
  }));
  const excludeTerms = exclude.map((term) => ({
    term,
    stem: term.length >= 4 ? term.slice(0, -1) : "",
  }));

  const byPath = new Map(records.map((record) => [record.path, record]));
  const faceSet = new Set(face.map((hit) => hit.path));

  // First pass: the section lengths, the document-level presence of every
  // query term and the document frequency of each term.
  let totalLength = 0;
  let sectionCount = 0;
  const df = new Map(queryTerms.map(({ term }) => [term, 0]));
  const docs = [];

  for (const entry of stats.docs) {
    const record = byPath.get(entry.path);
    if (!record) continue;
    const sections = (entry.sections || []).map((section) => ({
      h: String(section.h ?? ""),
      line: Number(section.line) || 0,
      terms: section.terms && typeof section.terms === "object" ? section.terms : {},
      len: termsLength(section.terms || {}),
    }));
    if (!sections.length) continue;

    const present = new Set();
    for (const section of sections) {
      for (const { term, stem } of queryTerms) {
        if (!present.has(term) && sectionTf(section.terms, term, stem)) present.add(term);
      }
    }
    for (const term of present) df.set(term, df.get(term) + 1);

    totalLength += sections.reduce((sum, section) => sum + section.len, 0);
    sectionCount += sections.length;
    docs.push({ record, sections, present });
  }

  const body = [];
  if (!docs.length || !sectionCount) return { face, body };
  const avgLength = totalLength / sectionCount;
  const idfOf = (term) => Math.log((docs.length - df.get(term) + 0.5) / (df.get(term) + 0.5) + 1);

  // Second pass: the documents that the face search missed but whose body
  // holds every query word. Ranked by the best section score.
  for (const doc of docs) {
    if (faceSet.has(doc.record.path)) continue;

    // An excluded word in the sections or on the face strikes the document.
    const struck = excludeTerms.some(({ term, stem }) => {
      if (wordWeight(doc.record, term) > 0) return true;
      return doc.sections.some((section) => sectionTf(section.terms, term, stem) > 0);
    });
    if (struck) continue;

    let allFound = true;
    for (const { term } of queryTerms) {
      if (doc.present.has(term)) continue;
      if (wordWeight(doc.record, term) > 0) continue;
      allFound = false;
      break;
    }
    if (!allFound) continue;

    let best = null;
    for (const section of doc.sections) {
      let score = 0;
      for (const { term, stem } of queryTerms) {
        const tf = sectionTf(section.terms, term, stem);
        if (!tf) continue;
        score += idfOf(term) * ((tf * (BM25_K1 + 1)) / (tf + BM25_K1 * (1 - BM25_B + BM25_B * (section.len / avgLength))));
      }
      if (score > 0 && (!best || score > best.score)) {
        best = { heading: section.h, line: section.line, score };
      }
    }
    if (!best) continue;

    body.push({
      path: doc.record.path,
      id: doc.record.id,
      title: doc.record.title,
      status: doc.record.status,
      docType: doc.record.docType,
      gist: doc.record.gist,
      anchor: { heading: best.heading, line: best.line },
      score: best.score,
    });
  }

  body.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    if (a.path.length !== b.path.length) return a.path.length - b.path.length;
    return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
  });

  return { face, body };
}

/**
 * The canonical document of a path: itself, or the document it mirrors. A
 * record without `mirrorOf` is canonical by definition.
 *
 * @param {string} path — the path as written.
 * @param {Map<string, Record<string, unknown>>} byPath — the records by path.
 * @returns {string} the canonical path.
 */
export function canonicalPath(path, byPath) {
  const mirrorOf = byPath?.get?.(path)?.mirrorOf;
  return typeof mirrorOf === "string" && mirrorOf ? mirrorOf : path;
}

/** The directed edges of the corpus: markdown links, resolved relations and
 *  mentions. A mention is its own kind — a report that counts edges says which
 *  kind it counted, and a mention never stands in for a link.
 *
 *  With `canonical` every endpoint that names a mirror is remapped to its
 *  canonical document, so a copy's edges collapse into the source's and no
 *  in-degree is lost to a derived tree; an edge that would close on itself
 *  after the remap is dropped. Without it the edges stay exactly as written. */
export function buildGraph(records, { canonical = false } = {}) {
  const byPath = new Map(records.map((record) => [record.path, record]));
  const resolve = canonical ? (path) => canonicalPath(path, byPath) : (path) => path;
  const edges = [];
  const seen = new Set();
  const push = (from, to, kind, key) => {
    const source = resolve(from);
    const target = resolve(to);
    if (canonical && source === target) return; // a copy pointing at its own source
    const mark = `${source}\u0000${target}\u0000${kind}\u0000${key}`;
    if (seen.has(mark)) return;
    seen.add(mark);
    edges.push({ from: source, to: target, kind, key });
  };
  for (const record of records) {
    for (const target of record.links || []) push(record.path, target, "link", "link");
    for (const ref of record.refs || []) {
      if (ref.resolved) push(record.path, ref.resolved, "ref", ref.key);
    }
    for (const target of record.mentions || []) push(record.path, target, "mention", "mention");
    for (const edge of record.weaveEdges || []) push(record.path, edge.target, "weave", edge.type);
  }
  return { records, byPath, edges };
}

/**
 * The neighbours of a document in the graph: every document it points at and
 * every document that points at it, with the relations that connect them.
 * Mutual neighbours come first, then those with the most relations.
 *
 * @param {string} path — the path of the document.
 * @param {{ records: object[], byPath: Map<string, object>, edges: Array<{ from: string, to: string, kind: string, key: string }> }} graph
 * @returns {Array<{ path: string, relations: Array<{ dir: string, kind: string, key: string }>, mutual: boolean }>}
 */
export function relatedOf(path, graph) {
  const neighbors = new Map();
  const add = (other, dir, kind, key) => {
    if (other === path) return;
    if (!neighbors.has(other)) neighbors.set(other, { path: other, relations: [], mutual: false });
    neighbors.get(other).relations.push({ dir, kind, key });
  };

  for (const edge of graph.edges) {
    if (edge.from === path) add(edge.to, "out", edge.kind, edge.key);
    if (edge.to === path) add(edge.from, "in", edge.kind, edge.key);
  }

  const list = [...neighbors.values()];
  for (const neighbor of list) {
    const out = neighbor.relations.some((relation) => relation.dir === "out");
    const in_ = neighbor.relations.some((relation) => relation.dir === "in");
    neighbor.mutual = out && in_;
    neighbor.relations.sort((a, b) =>
      a.dir === b.dir ? (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) : a.dir === "out" ? -1 : 1,
    );
  }
  list.sort((a, b) => {
    if (a.mutual !== b.mutual) return a.mutual ? -1 : 1;
    if (a.relations.length !== b.relations.length) return b.relations.length - a.relations.length;
    return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
  });
  return list;
}

/**
 * Resolves an argument of the CLI to a document: the exact path, the path
 * without the extension, a unique `id`, or a unique file slug. An ambiguous
 * `id` or slug is never guessed — the candidates come back.
 *
 * Canonical by construction: a path that names a mirror resolves to the document
 * it mirrors, and ids and slugs are matched over the records without `mirrorOf` —
 * a mirror repeats its source's id and would make every such token ambiguous.
 *
 * @param {Record<string, unknown>[]} records — every record of the corpus.
 * @param {string} arg — the argument of the command.
 * @returns {{ path: string } | { error: string, value: string, candidates: string[] }}
 */
export function resolveTarget(records, arg) {
  const target = String(arg ?? "").replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+$/, "");
  const byPath = new Map(records.map((record) => [record.path, record]));
  if (byPath.has(target)) return { path: canonicalPath(target, byPath) };
  if (byPath.has(`${target}.md`)) return { path: canonicalPath(`${target}.md`, byPath) };

  const canonical = records.filter((record) => !record.mirrorOf);
  const byId = canonical.filter((record) => record.id === target);
  if (byId.length === 1) return { path: byId[0].path };
  if (byId.length > 1) {
    return { error: "ambiguous", value: target, candidates: byId.map((record) => record.path).sort() };
  }

  const slug = posix.basename(target, posix.extname(target));
  const bySlug = canonical.filter((record) => slugOf(record.path) === slug);
  if (bySlug.length === 1) return { path: bySlug[0].path };
  if (bySlug.length > 1) {
    return { error: "ambiguous", value: target, candidates: bySlug.map((record) => record.path).sort() };
  }

  return { error: "unknown", value: target, candidates: [] };
}

/** The adjacency of the graph: every node with its neighbours, sorted.
 *  The edges the node authored come first, so a traversal shows the relation
 *  in the direction it was written in. */
function adjacencyOf(graph) {
  const adj = new Map();
  const add = (node, entry) => {
    if (!adj.has(node)) adj.set(node, []);
    adj.get(node).push(entry);
  };
  for (const edge of graph.edges) {
    add(edge.from, { neighbor: edge.to, edge, own: true });
    add(edge.to, { neighbor: edge.from, edge, own: false });
  }
  for (const [node, list] of adj) {
    list.sort((a, b) => {
      if (a.own !== b.own) return a.own ? -1 : 1;
      return a.neighbor < b.neighbor ? -1 : a.neighbor > b.neighbor ? 1 : 0;
    });
  }
  return adj;
}

/**
 * The cheapest chain of documents between two nodes of the graph, Dijkstra
 * over the undirected edges. An edge costs 1 for a resolved relation — a real
 * dependency — and 2 for a markdown link, a weaker tie: a chain through real
 * dependencies wins over a shorter chain through incidental links. Each step
 * keeps the edge it used, so the caller can show the relation and its
 * direction.
 *
 * @param {string} fromPath
 * @param {string} toPath
 * @param {{ records: object[], byPath: Map<string, object>, edges: Array<{ from: string, to: string, kind: string, key: string }> }} graph
 * @returns {Array<{ from: string, to: string, edge: { from: string, to: string, kind: string, key: string } }> | null}
 *   null when the graph holds no chain between the two documents.
 */
export function shortestPath(fromPath, toPath, graph) {
  if (fromPath === toPath) return [];
  const adj = adjacencyOf(graph);
  const dist = new Map([[fromPath, 0]]);
  const prev = new Map();
  const settled = new Set();
  const weight = (edge) => (edge.kind === "ref" || edge.kind === "weave" ? 1 : 2);

  for (;;) {
    // The nearest unsettled node; the graphs here are small, a linear scan
    // beats a priority queue on clarity.
    let node = null;
    for (const candidate of dist.keys()) {
      if (settled.has(candidate)) continue;
      if (node === null || dist.get(candidate) < dist.get(node)) node = candidate;
    }
    if (node === null || node === toPath) break; // reached the target at its best cost
    settled.add(node);
    for (const { neighbor, edge } of adj.get(node) || []) {
      const cost = dist.get(node) + weight(edge);
      if (!dist.has(neighbor) || cost < dist.get(neighbor)) {
        dist.set(neighbor, cost);
        prev.set(neighbor, { from: node, edge });
      }
    }
  }

  if (!prev.has(toPath)) return null;
  const steps = [];
  let node = toPath;
  while (prev.get(node)) {
    const step = prev.get(node);
    steps.unshift({ from: step.from, to: node, edge: step.edge });
    node = step.from;
  }
  return steps;
}

/** The edit distance of two words, with an early exit: anything above `max`
 *  already returns max + 1 — the caller only asks "is it within reach", never
 *  for the exact distance beyond the threshold. */
function levenshteinWithin(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  if (a === b) return 0;

  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      current.push(value);
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > max) return max + 1; // no path through this row stays in reach
    previous = current;
  }
  return previous[b.length];
}

/**
 * What an empty search result probably meant: for every query word, the closest
 * `id` or file slug of the corpus within a small edit distance — a transposed
 * digit pair in an identifier ("REQ-081" for "REQ-018") is otherwise an
 * unsuspicious "no such document".
 *
 * A word of three or four characters tolerates one edit, a longer one two;
 * shorter words are skipped — everything is within reach of them.
 *
 * @param {Record<string, unknown>[]} records — every record of the corpus.
 * @param {string} query — the query that returned nothing.
 * @returns {Array<{ term: string, suggestion: string, distance: number, path: string }>}
 *   at most three suggestions, closest first; a suggestion matching several
 *   documents carries a null path (the caller shows the list, it never guesses).
 */
export function didYouMean(records, query) {
  const terms = parseQuery(query).include;
  if (!terms.length) return [];

  // A candidate key is lowercase (the query is too); the display keeps the
  // corpus spelling — "REQ-018", not "req-018".
  const candidates = new Map();
  const add = (display, path) => {
    const key = display.toLowerCase();
    const known = candidates.get(key);
    if (known === undefined) candidates.set(key, { display, path });
    else if (known.path !== path) known.path = null; // ambiguous — no path
  };
  for (const record of records) {
    if (typeof record.id === "string" && record.id) add(record.id, record.path);
    add(slugOf(record.path), record.path);
  }

  const suggestions = [];
  const suggestedFor = new Set();
  for (const term of terms) {
    if (term.length < 3) continue;
    const max = term.length >= 5 ? 2 : 1;
    // All candidates within reach, not just the closest: two identifiers that
    // sit one transposition apart ("REQ-018" and "REQ-008") are equally what
    // the query probably meant.
    for (const [key, candidate] of candidates) {
      if (key === term) continue; // an exact match would have been a hit
      const distance = levenshteinWithin(term, key, max);
      if (distance > max) continue;
      suggestions.push({ term, suggestion: candidate.display, distance, path: candidate.path });
      suggestedFor.add(term);
    }
    // Nothing within edit reach — maybe the word was typed in the other
    // keyboard layout: "ghbdtn" is one layout flip away from a real id.
    const flipped = switchLayout(term);
    if (suggestedFor.has(term) || flipped === term) continue;
    for (const [key, candidate] of candidates) {
      const distance = levenshteinWithin(flipped, key, max);
      if (distance > max) continue;
      suggestions.push({ term, suggestion: candidate.display, distance, path: candidate.path });
    }
  }

  suggestions.sort((a, b) => {
    if (a.distance !== b.distance) return a.distance - b.distance;
    if (a.term !== b.term) return a.term < b.term ? -1 : 1;
    return a.suggestion < b.suggestion ? -1 : a.suggestion > b.suggestion ? 1 : 0;
  });
  return suggestions.slice(0, 3);
}

/** Whether a word of a line matches a query term: the exact word, or — as in
 *  the search — a word starting with the term without its last character. */
function wordMatches(word, term, stem) {
  return word === term || (stem !== "" && word.startsWith(stem));
}

/** The Russian letter sharing a physical key with each Latin one (йцукен on
 *  qwerty); punctuation positions included, digits and the hyphen are common. */
const LAYOUT_EN_TO_RU = {
  q: "й", w: "ц", e: "у", r: "к", t: "е", y: "н", u: "г", i: "ш", o: "щ", p: "з",
  "[": "х", "]": "ъ", a: "ф", s: "ы", d: "в", f: "а", g: "п", h: "р", j: "о",
  k: "л", l: "д", ";": "ж", "'": "э", z: "я", x: "ч", c: "с", v: "м", b: "и",
  n: "т", m: "ь", ",": "б", ".": "ю",
};
const LAYOUT_RU_TO_EN = Object.fromEntries(
  Object.entries(LAYOUT_EN_TO_RU).map(([latin, russian]) => [russian, latin]),
);

/** The word retyped in the other keyboard layout — "ghbdtn" becomes "привет",
 *  the classic mixed-layout typo of a Russian-English corpus. A word that
 *  mixes alphabets (or holds neither) comes back unchanged. */
export function switchLayout(word) {
  const lower = String(word ?? "").toLowerCase();
  const hasLatin = /[a-z]/.test(lower);
  const hasCyrillic = /[\u0430-\u044f]/.test(lower);
  if (hasLatin === hasCyrillic) return lower; // mixed, or nothing to remap
  const map = hasLatin ? LAYOUT_EN_TO_RU : LAYOUT_RU_TO_EN;
  let out = "";
  for (const char of lower) out += map[char] ?? char; // digits, hyphens pass through
  return out;
}

/**
 * The line of a section that answers the query: the first line from the anchor
 * down to the next heading that holds a query word. A body hit shows this
 * instead of making the agent open the document to see why it matched.
 *
 * A line longer than the limit is cut to a window around the first matching
 * term, so the answer stays visible without opening the file.
 *
 * @param {string} content — the whole document.
 * @param {number} anchorLine — the 1-based line of the section heading.
 * @param {string} query — the query.
 * @param {number} limit — how long the returned text may be.
 * @returns {{ line: number, text: string } | null} null when no line of the section matches.
 */
export function snippetOf(content, anchorLine, query, limit = 160) {
  const lines = String(content ?? "").split("\n");
  const start = Math.max(1, Number(anchorLine) || 1);
  const terms = parseQuery(query)
    .include.map((term) => ({ term, stem: term.length >= 4 ? term.slice(0, -1) : "" }));
  if (!terms.length) return null;
  // The same fence map extractSections uses: a "# comment" inside a fenced block
  // is section text (and can be the answering line), never a section boundary —
  // the two passes must agree about what a section contains.
  const inside = fencedLines(lines);

  for (let i = start - 1; i < lines.length; i++) {
    const line = stripCr(lines[i]);
    if (i > start - 1 && !inside[i] && /^#{1,6}\s/.test(line.trim())) break; // the next section begins
    const trimmed = line.trim();
    if (!trimmed) continue;

    const words = wordsOf(trimmed);
    const matched = terms.some(({ term, stem }) => words.some((word) => wordMatches(word, term, stem)));
    if (!matched) continue;

    if (trimmed.length <= limit) return { line: i + 1, text: trimmed };
    // A window around the first matching term: a third of the budget before it,
    // the rest after — the context reads better in front of the term.
    let at = -1;
    for (const { term } of terms) {
      at = trimmed.toLowerCase().indexOf(term);
      if (at !== -1) break;
    }
    if (at === -1) at = 0;
    const from = Math.max(0, at - Math.floor(limit / 3));
    const window = trimmed.slice(from, from + limit);
    const prefix = from > 0 ? "…" : "";
    const suffix = from + limit < trimmed.length ? "…" : "";
    return { line: i + 1, text: `${prefix}${window}${suffix}` };
  }
  return null;
}

/** The statuses a document must carry before the pipeline may build on it. */
const STATUS_IN_FORCE = new Set(["approved", "accepted", "active", "final"]);
/** The statuses that mean "not yet in force" — the ones a resting-on relation flags. */
const STATUS_NOT_IN_FORCE = new Set(["draft", "proposed"]);

/**
 * The status-chain findings: an in-force record resting on a not-yet-in-force
 * one. Three carriers — its `parent`; its `depends_on` when the field declares
 * exactly one token; and a `children` entry whose target is `proposed` (a
 * decision record awaiting acceptance — the shape the measured pilot caught:
 * the approved requirement declared its unaccepted design record in
 * `children`). A `draft` child of an in-force record is the pipeline's normal
 * state, not a finding. Unresolved targets are silent (broken links and
 * ambiguous refs own them); statuses outside both lists are silent on both
 * sides — a value with a trailing comment is such an unknown, and silence is
 * the honest answer.
 *
 * Pure over the records; audit reports it beside the cycles.
 *
 * @param {Array<{ path: string, status?: string, refs?: Array<{ key: string, resolved?: string | null }> }>} records
 * @returns {Array<{ path: string, key: string, target: string, status: string, targetStatus: string }>}
 */
export function statusChainFindings(records) {
  const byPath = new Map(records.map((record) => [record.path, record]));
  const statusOf = (path) => byPath.get(path)?.status ?? "";
  const findings = [];
  for (const record of records) {
    if (!STATUS_IN_FORCE.has(record.status)) continue;
    const refs = record.refs ?? [];
    const byKey = new Map();
    for (const entry of refs) {
      if (!byKey.has(entry.key)) byKey.set(entry.key, []);
      byKey.get(entry.key).push(entry);
    }
    for (const [key, list] of byKey) {
      // A symmetric relation is not a hierarchy: `related` and `decisions` never
      // raise a status chain (SYMMETRIC_RELATION_FIELDS).
      if (SYMMETRIC_RELATION_FIELDS.includes(key)) continue;
      // `depends_on` carries a finding only when the field names one token.
      if (key === "depends_on" && list.length !== 1) continue;
      for (const entry of list) {
        if (!entry.resolved) continue;
        const targetStatus = statusOf(entry.resolved);
        if (!STATUS_NOT_IN_FORCE.has(targetStatus)) continue;
        if (key === "children" && targetStatus !== "proposed") continue;
        findings.push({ path: record.path, key, target: entry.resolved, status: record.status, targetStatus });
      }
    }
  }
  return findings;
}

/** The shape of a placeholder id an author has not named yet (`SPEC-NNN`) —
 *  a template, never a collision. */
const TEMPLATE_ID = /^[A-Za-z]+-NNN$/;

/**
 * Id collisions within one domain. Records are grouped by id inside a
 * top-level path segment — the resolver's own domain rule — so ids local to a
 * domain stop reading as one global collision. A group of two or more is a
 * duplicate; an id of the placeholder shape `*-NNN` is a template wherever it
 * repeats and never a duplicate; the same id under two top-level directories
 * is neither.
 *
 * @param {Array<{ path: string, id?: string }>} records — every record of the corpus.
 * @returns {{ duplicates: Array<{ id: string, paths: string[] }>, templates: Array<{ id: string, paths: string[] }> }}
 */
export function duplicateIds(records) {
  const groups = new Map(); // `${domain}\x00${id}` → paths
  for (const record of records) {
    if (!record.id) continue;
    const domain = record.path.split(/[\/]/)[0];
    const key = `${domain}\x00${record.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(record.path);
  }
  const duplicates = [];
  const templates = [];
  for (const [key, paths] of groups) {
    if (paths.length < 2) continue;
    const entry = { id: key.split("\x00")[1], paths: [...paths].sort() };
    if (TEMPLATE_ID.test(entry.id)) templates.push(entry);
    else duplicates.push(entry);
  }
  const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  duplicates.sort(byId);
  templates.sort(byId);
  return { duplicates, templates };
}

/**
 * The cycles of the directed relation graph: A → B → C → A over the resolved
 * relations (`parent`, `depends_on`, …). Markdown links are not followed — a
 * link is a reference, not a dependency. Each cycle is reported once, rotated
 * to its lexicographically smallest node; a human almost never finds these by
 * hand, and a spec pipeline built on `depends_on` deadlocks on them.
 *
 * @param {Record<string, unknown>[]} records — every record of the corpus.
 * @returns {string[][]} the cycles as arrays of paths, shortest first.
 */
export function dependencyCycles(records) {
  const graph = buildGraph(records);
  const adjacency = new Map();
  for (const edge of graph.edges) {
    if (edge.kind !== "ref") continue;
    // A mutual `related` pair is not a cycle (SYMMETRIC_RELATION_FIELDS).
    if (SYMMETRIC_RELATION_FIELDS.includes(edge.key)) continue;
    if (!adjacency.has(edge.from)) adjacency.set(edge.from, new Set());
    adjacency.get(edge.from).add(edge.to);
  }
  for (const [from, list] of adjacency) adjacency.set(from, [...list].sort());

  const color = new Map(); // undefined — white, 1 — gray (on the stack), 2 — black
  const stack = [];
  const seen = new Set();
  const cycles = [];

  const visit = (node) => {
    color.set(node, 1);
    stack.push(node);
    for (const next of adjacency.get(node) || []) {
      const state = color.get(next);
      if (state === undefined) {
        visit(next);
      } else if (state === 1) {
        const at = stack.lastIndexOf(next);
        const cycle = stack.slice(at);
        const smallest = cycle.indexOf([...cycle].sort()[0]);
        const canonical = [...cycle.slice(smallest), ...cycle.slice(0, smallest)];
        const key = canonical.join("\u0000");
        if (!seen.has(key)) {
          seen.add(key);
          cycles.push(canonical);
        }
      }
    }
    stack.pop();
    color.set(node, 2);
  };

  for (const node of adjacency.keys()) if (color.get(node) === undefined) visit(node);

  cycles.sort((a, b) => a.length - b.length || (a.join("\u0000") < b.join("\u0000") ? -1 : 1));
  return cycles;
}

/**
 * The kind of one dependency cycle: `declared` — exactly two records, one names
 * the other in `children` and the other names it back in `parent` (a declared
 * hierarchy; the shape every measured corpus cycle had); `mutual` — exactly two
 * records, each the other's `depends_on`; `unclassified` — everything else,
 * including three or more records, a pair both naming the other as `parent`,
 * and a pair whose keys mix.
 *
 * @param {Array<{ path: string, refs?: Array<{ key: string, resolved?: string | null }> }>} records
 * @param {string[]} cycle — the cycle as `dependencyCycles` returned it.
 * @returns {"declared" | "mutual" | "unclassified"}
 */
export function classifyCycle(records, cycle) {
  if (cycle.length !== 2) return "unclassified";
  const byPath = new Map(records.map((record) => [record.path, record]));
  const keysOf = (from, to) => {
    const keys = new Set();
    for (const entry of byPath.get(from)?.refs ?? []) if (entry.resolved === to) keys.add(entry.key);
    return keys;
  };
  const ab = keysOf(cycle[0], cycle[1]);
  const ba = keysOf(cycle[1], cycle[0]);
  const only = (keys, key) => keys.size === 1 && keys.has(key);
  const declared =
    (only(ab, "children") && only(ba, "parent")) || (only(ab, "parent") && only(ba, "children"));
  if (declared) return "declared";
  if (only(ab, "depends_on") && only(ba, "depends_on")) return "mutual";
  return "unclassified";
}

/**
 * The documents most pointed at — the entry points of the corpus. A new agent
 * (or a human) starts from the hubs, not from the orphans.
 *
 * The in-degree is split by kind, and only the typed edges rank a document: a
 * mention is shown beside them but never makes a hub, because "the file most
 * often named in a plan's scope line" is not an entry point.
 *
 * @param {Record<string, unknown>[]} records — every record of the corpus.
 * @param {number} limit — how many hubs to return.
 * @returns {Array<{ path: string, links: number, refs: number, weave: number, mentions: number }>}
 *   by typed in-degree (markdown links, resolved relations and weave edges), ties alphabetical.
 */
export function hubDocuments(records, limit = 10, { canonical = false } = {}) {
  const graph = buildGraph(records, { canonical });
  const counts = new Map();
  for (const edge of graph.edges) {
    const entry = counts.get(edge.to) ?? { links: 0, refs: 0, weave: 0, mentions: 0 };
    if (edge.kind === "link") entry.links += 1;
    else if (edge.kind === "ref") entry.refs += 1;
    else if (edge.kind === "weave") entry.weave += 1;
    else entry.mentions += 1;
    counts.set(edge.to, entry);
  }
  return [...counts.entries()]
    .filter(([path, entry]) => entry.links + entry.refs + entry.weave > 0 && !(canonical && graph.byPath.get(path)?.mirrorOf))
    .sort(
      (a, b) =>
        b[1].links + b[1].refs + b[1].weave - (a[1].links + a[1].refs + a[1].weave) ||
        (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0),
    )
    .slice(0, limit)
    .map(([path, entry]) => ({ path, ...entry }));
}

/**
 * Compares the index with the disk: what changed, what was added, what is
 * missing from the disk.
 *
 * @param {Record<string, unknown>[]} index — the records of the index.
 * @param {{ path: string, hash: string }[]} disk — the documents on the disk.
 * @returns {{ changed: string[], added: string[], missing: string[] }}
 */
export function compareIndex(index, disk) {
  const diskHashes = new Map(disk.map((entry) => [entry.path, entry.hash]));
  const indexed = new Set(index.map((record) => record.path));
  const changed = [];
  const missing = [];

  for (const record of index) {
    const hash = diskHashes.get(record.path);
    if (hash === undefined) missing.push(record.path);
    else if (hash !== record.hash) changed.push(record.path);
  }

  const added = disk.filter((entry) => !indexed.has(entry.path)).map((entry) => entry.path);

  return { changed: changed.sort(), added: added.sort(), missing: missing.sort() };
}
