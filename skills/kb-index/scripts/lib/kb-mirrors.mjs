/**
 * kb-mirrors.mjs — the canonical document per content hash.
 *
 * A derived tree (`roles/**` mirroring `skills/**`, a generated copy under any
 * other name) makes one document exist several times in the index. This pass
 * names the copies instead of deleting them: inside a hash group the record
 * that matches no `derived` glob is the canonical document and every other
 * member gains `mirrorOf: <canonical path>`. A group with no canonical member,
 * or several, yields no `mirrorOf` at all and one finding — a wrong pick would
 * hide the live document behind a stale copy, so nothing is guessed.
 *
 * Pure: no file system, no git, no process access — it mutates the records it
 * is given (the field is part of the record shape) and returns what the build
 * and the audit print. The glob matcher is kb-core's, so a `derived` pattern
 * means here exactly what `exclude` and `conventions` mean there.
 *
 * Fail-safe: an empty `derived` list marks nothing; a record without a hash is
 * never a mirror; a `mirrorOf` left by an earlier pass is cleared first, so a
 * configuration change can never leave a stale mark behind.
 */
import { matchesPattern } from "./kb-core.mjs";

/**
 * Marks the derived copies of every content-hash group.
 *
 * @param {Record<string, unknown>[]} records — every record of the corpus, mutated in place.
 * @param {string[]} [derived] — the glob list naming the derived trees; empty marks nothing.
 * @returns {{ groups: Array<{ hash: string, canonical: string, members: string[] }>,
 *   findings: Array<{ kind: "no-canonical" | "ambiguous-canonical", hash: string, members: string[] }> }}
 *   the groups that carry a canonical document, and the groups that carry none;
 *   both sorted by their first member path.
 */
export function markMirrors(records, derived = []) {
  const globs = Array.isArray(derived) ? derived.map((pattern) => String(pattern)) : [];
  const byHash = new Map();

  for (const record of records) {
    delete record.mirrorOf; // an earlier pass must not survive a configuration change
    const hash = typeof record.hash === "string" && record.hash ? record.hash : null;
    if (!hash) continue;
    if (!byHash.has(hash)) byHash.set(hash, []);
    byHash.get(hash).push(record);
  }

  const groups = [];
  const findings = [];

  if (globs.length) {
    for (const [hash, members] of byHash) {
      if (members.length < 2) continue; // a hash of one is not a mirror group
      const paths = members.map((member) => member.path).sort();
      const outside = members.filter((member) => !globs.some((glob) => matchesPattern(glob, member.path)));

      if (outside.length === 1) {
        const canonical = outside[0];
        for (const member of members) if (member !== canonical) member.mirrorOf = canonical.path;
        groups.push({ hash, canonical: canonical.path, members: paths });
      } else if (outside.length === 0) {
        findings.push({ kind: "no-canonical", hash, members: paths });
      } else {
        findings.push({ kind: "ambiguous-canonical", hash, members: paths });
      }
    }
  }

  const byFirstMember = (a, b) => (a.members[0] < b.members[0] ? -1 : a.members[0] > b.members[0] ? 1 : 0);
  return { groups: groups.sort(byFirstMember), findings: findings.sort(byFirstMember) };
}
