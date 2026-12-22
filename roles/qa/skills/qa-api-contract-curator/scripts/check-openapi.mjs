#!/usr/bin/env node
/**
 * check-openapi.mjs — structural validator for OpenAPI 3.x contracts.
 * JSON is parsed with JSON.parse; YAML is scanned at column 0 for the top-level
 * keys openapi / info / paths, with the info block bounded by the next column-0
 * key so a nested `title:` under components: cannot satisfy the info check.
 * Checks structure only — never the correctness of the contract's content.
 * Usage: node check-openapi.mjs <openapi.yaml|.json>
 * Exit codes: 0 — clean, 1 — findings, 2 — usage/IO.
 */
import { main } from "../../code-review/scripts/report-core.mjs";

function unquoteYaml(value) {
  let v = String(value ?? "").trim().replace(/\s+#.*$/, "");
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1);
  }
  return v.trim();
}

function checkJsonDocument(doc) {
  const findings = [];
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
    return ["OpenAPI document must be a JSON object"];
  }
  const version = typeof doc.openapi === "string" ? doc.openapi.trim() : "";
  if (!/^3\.\d+\.\d+$/.test(version)) {
    findings.push(`missing or non-3.x openapi version: ${version || "(missing)"}`);
  }
  const info = doc.info;
  if (!info || typeof info !== "object" || Array.isArray(info)) {
    findings.push("missing required key: info");
  } else {
    if (typeof info.title !== "string" || !info.title.trim()) findings.push("missing info.title");
    if (typeof info.version !== "string" || !info.version.trim()) findings.push("missing info.version");
  }
  if (!Object.prototype.hasOwnProperty.call(doc, "paths")) findings.push("missing required key: paths");
  return findings;
}

export function checkOpenapi(text) {
  const raw = String(text ?? "");
  if (raw.trimStart().startsWith("{")) {
    let doc;
    try {
      doc = JSON.parse(raw);
    } catch (error) {
      return [`malformed JSON: ${error && error.message ? error.message : error}`];
    }
    return checkJsonDocument(doc);
  }

  const findings = [];
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const topKeys = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || /^\s/.test(line)) continue;
    const trimmed = line.trim();
    if (trimmed.startsWith("#") || /^(---|\.\.\.)$/.test(trimmed)) continue;
    const m = /^([A-Za-z0-9_.-]+):(?:\s*(.*))?$/.exec(line);
    if (m) topKeys.push({ key: m[1], index: i, value: (m[2] ?? "").trim() });
  }
  const first = (key) => topKeys.find((k) => k.key === key);

  const openapi = first("openapi");
  if (!openapi) {
    findings.push("missing required key: openapi");
  } else {
    const value = unquoteYaml(openapi.value);
    if (!/^3\.\d+\.\d+$/.test(value)) {
      findings.push(`openapi must be an OpenAPI 3.x version, got: ${value || "(empty)"}`);
    }
  }

  const info = first("info");
  if (!info) {
    findings.push("missing required key: info");
  } else {
    const next = topKeys.find((k) => k.index > info.index);
    const block = lines.slice(info.index + 1, next ? next.index : lines.length);
    const fieldValue = (name) => {
      for (const line of block) {
        const m = new RegExp(`^\\s+${name}:(?:\\s*(.*))?$`).exec(line);
        if (m) {
          const value = unquoteYaml(m[1] ?? "");
          if (value) return value;
        }
      }
      return null;
    };
    if (!fieldValue("title")) findings.push("missing info.title");
    if (!fieldValue("version")) findings.push("missing info.version");
  }

  if (!first("paths")) findings.push("missing required key: paths");
  return findings;
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("check-openapi.mjs");
if (isCli) process.exit(main(process.argv.slice(2), { label: "check-openapi", check: checkOpenapi }));
