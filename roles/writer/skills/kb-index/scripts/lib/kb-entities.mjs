/**
 * kb-entities.mjs — the identifiers a corpus names its things by.
 *
 * Card ids (`Ф1-RB-09`, `Ф2-PL-06b`), merge requests (`!54`, `MR-7`), decision and
 * contract codes (`ADR-001`, `SPEC-CORE-005`, `К5`) and the frontmatter fields a project
 * declares as origins (`source`, `origin`) are what two documents share when they talk
 * about the same thing — a relation the lexical similarity of their prose never sees.
 *
 * The map is `entity → [{ path, line }]`: paths and lines only, never the text around
 * them. An identifier that appears in a single document is kept: the map answers "what is
 * this document about", not only "what does it share".
 *
 * Pure: no file system, no git, no process access.
 */

/** The identifier shapes, with the kind each one names. */
export const ENTITY_PATTERNS = [
  { kind: "card", pattern: /(?:^|[^\wА-Яа-яЁё])((?:[А-ЯA-Z]\d+-[A-ZА-Я]{1,4}-\d{1,4}[a-zа-я]?))/gu },
  { kind: "mr", pattern: /(?:^|[^\w])(!\d{1,6}|MR-\d{1,6})(?![\w])/gu },
  { kind: "code", pattern: /(?:^|[^\wА-Яа-яЁё])((?:ADR|SPEC|REQ|BR|UC|К)(?:[-_][A-Z0-9]+)*[-_]?\d{1,4})/gu },
];

/** The frontmatter fields read as origins when the configuration names them. */
export const DEFAULT_ENTITY_FIELDS = ["source", "origin"];

/**
 * The identifiers of one document's body, each with the line it first appears on.
 *
 * @param {string} body — the body of the document.
 * @param {number} [bodyStartLine] — the 1-based line the body starts at.
 * @param {Record<string, unknown>} [frontmatter] — the raw frontmatter map.
 * @param {string[]} [fields] — the frontmatter fields read as origins.
 * @returns {Array<{ entity: string, kind: string, line: number }>} sorted by entity.
 */
export function documentEntities(body, bodyStartLine = 1, frontmatter = {}, fields = DEFAULT_ENTITY_FIELDS) {
  const found = new Map();
  const lines = String(body ?? "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    for (const { kind, pattern } of ENTITY_PATTERNS) {
      pattern.lastIndex = 0;
      for (const match of lines[i].matchAll(pattern)) {
        const entity = match[1];
        if (entity && !found.has(entity)) found.set(entity, { entity, kind, line: bodyStartLine + i });
      }
    }
  }
  for (const field of Array.isArray(fields) ? fields : []) {
    const raw = frontmatter?.[field];
    const values = Array.isArray(raw) ? raw : raw === undefined || raw === null ? [] : [raw];
    for (const value of values) {
      const entity = String(value ?? "").trim();
      if (entity && !found.has(entity)) found.set(entity, { entity, kind: "origin", line: 1 });
    }
  }
  return [...found.values()].sort((a, b) => (a.entity < b.entity ? -1 : a.entity > b.entity ? 1 : 0));
}

/**
 * The corpus map: `entity → { kind, documents: [{ path, line }] }`, sorted by entity and
 * by path inside each entity.
 *
 * @param {Array<{ path: string, entities: Array<{ entity: string, kind: string, line: number }> }>} documents
 * @returns {Array<{ entity: string, kind: string, documents: Array<{ path: string, line: number }> }>}
 */
export function buildEntityMap(documents = []) {
  const map = new Map();
  for (const document of Array.isArray(documents) ? documents : []) {
    for (const item of Array.isArray(document?.entities) ? document.entities : []) {
      if (!item || typeof item.entity !== "string" || !item.entity) continue;
      if (!map.has(item.entity)) map.set(item.entity, { entity: item.entity, kind: String(item.kind ?? ""), documents: [] });
      const entry = map.get(item.entity);
      if (!entry.documents.some((doc) => doc.path === document.path)) {
        entry.documents.push({ path: String(document.path ?? ""), line: Number(item.line) || 1 });
      }
    }
  }
  return [...map.values()]
    .map((entry) => ({ ...entry, documents: entry.documents.slice().sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)) }))
    .sort((a, b) => (a.entity < b.entity ? -1 : a.entity > b.entity ? 1 : 0));
}
