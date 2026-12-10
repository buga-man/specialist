/**
 * The code map text kernel — the utilities every language parser shares.
 * Pure functions over strings; no I/O, no dependencies (CODESTYLE §2).
 *
 * Contract:
 *   ID / ID_RE / isIdentifier(text) — unicode-class identifiers, never \b or \w
 *   lineStarts(source) / lineOf(starts, offset) — 1-based line math
 *   braceDepthAt(text) — per-offset {} depth
 *   dirOf(posixPath) / dottedSegments(dotted) — path and dotted-name helpers
 *
 * Identifiers follow unicode classes on purpose (plan D8 of
 * 2026-12-08-codemap-deterministic.md): ASCII-only \b/\w silently misses
 * Cyrillic and other non-Latin identifiers.
 */

export const ID_HEAD = "\\p{L}\\p{Nl}$_";
export const ID_BODY = "\\p{L}\\p{Nl}\\p{Mn}\\p{Mc}\\p{Nd}\\p{Pc}$_";
export const ID = "[" + ID_HEAD + "][" + ID_BODY + "]*";
export const ID_RE = new RegExp("^" + ID + "$", "u");

export function isIdentifier(text) {
  return ID_RE.test(text);
}

export function lineStarts(source) {
  const starts = [0];
  for (let i = 0; i < source.length; i++) if (source[i] === "\n") starts.push(i + 1);
  return starts;
}

export function lineOf(starts, offset) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

export function braceDepthAt(text) {
  const depth = new Array(text.length).fill(0);
  let d = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") d++;
    else if (ch === "}") d = Math.max(0, d - 1);
    depth[i] = d;
  }
  return depth;
}

/** The posix dirname of a module path ("a/b/c.py" → "a/b"; "a.py" → ""). */
export function dirOf(posixPath) {
  const at = posixPath.lastIndexOf("/");
  return at === -1 ? "" : posixPath.slice(0, at);
}

/** "a.b.c" → ["a", "b", "c"]; "".split would return [""] — guarded. */
export function dottedSegments(dotted) {
  return dotted === "" ? [] : dotted.split(".");
}

/** Body range of a braced declaration: its first "real" brace (params braces
 *  skipped — a `fn f(x: {…})`-shaped params list is rare but the follower
 *  check disambiguates). Shared by the brace languages (JS/TS, Rust). */
export function bodyRange(masked, from) {
  let i = from;
  const n = masked.length;
  while (i < n) {
    const ch = masked[i];
    if (ch === ";") return { end: i };
    if (ch === "{") {
      let depth = 0;
      let j = i;
      for (; j < n; j++) {
        if (masked[j] === "{") depth++;
        else if (masked[j] === "}") { depth--; if (depth === 0) break; }
      }
      const follower = masked[j + 1];
      if (follower === ")" || follower === "," || follower === "]") { i = j + 1; continue; }
      return { end: Math.min(j, n - 1) };
    }
    i++;
  }
  return { end: n - 1 };
}
