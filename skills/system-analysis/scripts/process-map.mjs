#!/usr/bin/env node
/**
 * process-map.mjs — validates a canonical process map and generates its derived
 * self-contained offline HTML view (E8). No runtime dependencies.
 *
 * Canonical source: docs/product/processes/YYYY-MM-DD-<process>.md
 * Commands:
 *   node process-map.mjs check <map.md> [--root <project-root>]
 *   node process-map.mjs --html <map.md> [--root <project-root>]
 *
 * check validates the map and, when the derived .html exists, reports a stale
 * HTML (source hash mismatch) or external URLs. --html rebuilds the HTML from
 * the same model. Exit codes: 0 clean, 1 violations, 2 usage/IO trouble.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";

const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));
const note = (text) => process.stderr.write(Buffer.from(text, "utf8"));

export function normalizeText(text) {
  return String(text ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

export function sourceHash(text) {
  return createHash("sha256").update(normalizeText(text), "utf8").digest("hex");
}

const SECTION = {
  passport: /^#{1,6}\s*(?:\d+[.)]?\s*)?(?:process\s+passport|паспорт\s+процесса)/i,
  summary: /^#{1,6}\s*(?:\d+[.)]?\s*)?(?:summary|bluf|краткое\s+описание|резюме)/i,
  scenario: /^#{1,6}\s*(?:\d+[.)]?\s*)?(?:main\s+scenario|основной\s+сценарий)/i,
  branches: /^#{1,6}\s*(?:\d+[.)]?\s*)?(?:branches|ветвлени|исключени)/i,
  divergences: /^#{1,6}\s*(?:\d+[.)]?\s*)?(?:as-is\s+vs\s+to-be|divergences|расхождени)/i,
  steps: /^#{1,6}\s*(?:\d+[.)]?\s*)?(?:step\s+table|таблица\s+шагов)/i,
  dev: /^#{1,6}\s*(?:\d+[.)]?\s*)?(?:developer|техническ)/i,
};

function sectionLines(lines, headingRe) {
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = /^(#{1,6})\s/.exec(lines[i]);
    if (m && headingRe.test(lines[i])) {
      start = i + 1;
      level = m[1].length;
      break;
    }
  }
  if (start === -1) return null;
  let end = lines.length;
  for (let i = start; i < lines.length; i++) {
    const m = /^(#{1,6})\s/.exec(lines[i]);
    if (m && m[1].length <= level) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end);
}

function stripBold(s) {
  return String(s ?? "").replace(/^\*+|\*+$/g, "").trim();
}

function parseTables(lines) {
  const tables = [];
  let cur = null;
  for (const line of lines) {
    if (line.trim().startsWith("|")) {
      const cells = line.split("|").slice(1, -1).map((c) => c.trim());
      if (!cells.length) continue;
      const sep = cells.every((c) => /^:?-{2,}:?$/.test(c));
      if (!cur) cur = { rows: [] };
      if (!sep) cur.rows.push(cells);
    } else if (cur) {
      if (cur.rows.length) tables.push(cur);
      cur = null;
    }
  }
  if (cur && cur.rows.length) tables.push(cur);
  return tables;
}

function nonEmpty(lines) {
  return (lines || []).map((l) => l.trim()).filter((l) => l && !/^[-*_]{3,}$/.test(l));
}

export function parseEvidence(raw) {
  const list = [];
  const re = /\[(code|spec|answer|assumption)\s*:\s*([^\]]*)\]/gi;
  let m;
  while ((m = re.exec(String(raw ?? ""))) !== null) {
    list.push({ type: m[1].toLowerCase(), value: m[2].trim(), raw: m[0] });
  }
  const hypothesis = list.length > 0 && list.every((e) => e.type === "assumption");
  return { list, hypothesis };
}

function extractMermaidBlocks(text) {
  const lines = normalizeText(text).split("\n");
  const blocks = [];
  let cur = null;
  for (const line of lines) {
    if (/^\s*```mermaid\s*$/i.test(line)) {
      cur = [];
      continue;
    }
    if (cur !== null) {
      if (/^\s*```\s*$/.test(line)) {
        blocks.push(cur.join("\n"));
        cur = null;
      } else {
        cur.push(line);
      }
    }
  }
  return blocks;
}

function parseFlowchart(block) {
  const lines = normalizeText(block).split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("%%"));
  const lanes = [];
  const laneStack = [];
  const nodeMap = new Map();
  const duplicateNodes = [];
  const edges = [];
  let direction = "LR";

  const ensureNode = (id, label, lane, implicit) => {
    const existing = nodeMap.get(id);
    if (existing) {
      if (!existing.implicit && !implicit) {
        if (!existing.defined) {
          existing.defined = true;
          existing.implicit = false;
          existing.label = label || existing.label;
          if (lane) {
            existing.laneId = lane.id;
            existing.laneLabel = lane.label;
          }
        } else if (!implicit) {
          duplicateNodes.push(id);
        }
      }
      return;
    }
    nodeMap.set(id, {
      id,
      label: label || "",
      laneId: lane ? lane.id : null,
      laneLabel: lane ? lane.label : null,
      implicit: Boolean(implicit),
      defined: !implicit,
    });
  };

  const edgeRe1 = /^([A-Za-z0-9_]+)\s*-->(?:\|([^|]*)\|)?\s*([A-Za-z0-9_]+)$/;
  const edgeRe2 = /^([A-Za-z0-9_]+)\s*(---|-\.->|==>)\s*([A-Za-z0-9_]+)$/;
  const edgeRe3 = /^([A-Za-z0-9_]+)\s*--\s*([^->]+?)\s*-->\s*([A-Za-z0-9_]+)$/;

  for (const line of lines) {
    let m = /^(?:flowchart|graph)\s+(LR|RL|TD|TB|BT)\b/i.exec(line);
    if (m) {
      direction = m[1].toUpperCase();
      continue;
    }
    if (/^subgraph\b/.test(line)) {
      let rest = line.replace(/^subgraph\s+/, "").trim();
      let id = "lane" + (lanes.length + 1);
      let label = rest;
      let sm = /^([A-Za-z0-9_-]+)\s*\[\s*"?([^"\]]*)"?\s*\]/.exec(rest);
      if (sm) {
        id = sm[1];
        label = sm[2].trim();
      } else if (/^".*"$/.test(rest)) {
        label = rest.slice(1, -1).trim();
      } else {
        sm = /^([A-Za-z0-9_-]+)\s+(.+)$/.exec(rest);
        if (sm) {
          id = sm[1];
          label = sm[2].replace(/^"|"$/g, "").trim();
        }
      }
      const lane = { id, label };
      lanes.push(lane);
      laneStack.push(lane);
      continue;
    }
    if (/^end\s*$/.test(line)) {
      laneStack.pop();
      continue;
    }
    const lane = laneStack.length ? laneStack[laneStack.length - 1] : null;
    const currentLane = lane;
    let em = edgeRe1.exec(line);
    if (em) {
      edges.push({ from: em[1], to: em[3], label: (em[2] || "").trim(), raw: line });
      ensureNode(em[1], "", currentLane, true);
      ensureNode(em[3], "", currentLane, true);
      continue;
    }
    em = edgeRe2.exec(line) || edgeRe3.exec(line);
    if (em) {
      const label = em.length === 4 && em[2] && !/^(?:---|-\.->|==>)$/.test(em[2]) ? em[2].trim() : "";
      const to = em.length === 4 && !/^(?:---|-\.->|==>)$/.test(em[2]) ? em[3] : em[2];
      const from = em[1];
      const finalTo = /^(?:---|-\.->|==>)$/.test(em[2]) ? em[3] : to;
      edges.push({ from, to: finalTo, label, raw: line });
      ensureNode(from, "", currentLane, true);
      ensureNode(finalTo, "", currentLane, true);
      continue;
    }
    const nm =
      /^([A-Za-z0-9_]+)\s*(?:\[\s*"?([^"\]]*)"?\s*\]|\(\s*"?([^")]*)"?\s*\)|\{\s*"?([^"}]*)"?\s*\})/.exec(line);
    if (nm) {
      const id = nm[1];
      const label = (nm[2] ?? nm[3] ?? nm[4] ?? "").trim();
      ensureNode(id, label, currentLane, false);
      continue;
    }
    if (/^[A-Za-z0-9_]+$/.test(line)) {
      ensureNode(line, "", currentLane, false);
    }
  }
  // An implicit node created by an edge stays implicit unless defined later; a
  // node defined after its edge is handled by ensureNode marking defined.
  const nodes = [...nodeMap.values()];
  return { direction, lanes, nodes, edges, duplicateNodes, raw: block };
}

function parseSequence(block) {
  const lines = normalizeText(block).split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("%%"));
  const participants = [];
  const messages = [];
  for (const line of lines) {
    let m = /^participant\s+(\S+)(?:\s+as\s+(.+))?$/i.exec(line);
    if (m) {
      participants.push({ id: m[1], label: (m[2] || m[1]).trim() });
      continue;
    }
    m = /^([A-Za-z0-9_]+)\s*(?:->>|-->>|->|-->|-x|--x)\s*([A-Za-z0-9_]+)\s*:\s*(.*)$/.exec(line);
    if (m) {
      messages.push({ from: m[1], to: m[2], text: m[3].trim(), raw: line });
    }
  }
  return { participants, messages, raw: block };
}

function parseSteps(lines) {
  if (!lines) return { present: false, rows: [], missingColumns: [], header: [] };
  const tables = parseTables(lines);
  if (!tables.length) return { present: false, rows: [], missingColumns: [], header: [] };
  const rowsRaw = tables[0].rows;
  const header = rowsRaw[0].map(stripBold);
  const cols = {
    step: header.findIndex((h) => /^(?:step|шаг|id)$/i.test(h)),
    node: header.findIndex((h) => /(?:diagram\s+node|узел\s+диаграммы|^node$)/i.test(h)),
    actor: header.findIndex((h) => /^(?:actor|актор|роль)$/i.test(h)),
    action: header.findIndex((h) => /^(?:action|действие)$/i.test(h)),
    result: header.findIndex((h) => /^(?:result|результат)$/i.test(h)),
    evidence: header.findIndex((h) => /^(?:evidence|доказательство)$/i.test(h)),
  };
  const missingColumns = Object.entries(cols).filter(([, idx]) => idx === -1).map(([name]) => name);
  const rows = [];
  for (let r = 1; r < rowsRaw.length; r++) {
    const cells = rowsRaw[r];
    const rawEvidence = cols.evidence !== -1 ? (cells[cols.evidence] ?? "") : "";
    const ev = parseEvidence(rawEvidence);
    rows.push({
      id: cols.step !== -1 ? stripBold(cells[cols.step] ?? "") : "",
      node: cols.node !== -1 ? stripBold(cells[cols.node] ?? "") : "",
      actor: cols.actor !== -1 ? stripBold(cells[cols.actor] ?? "") : "",
      action: cols.action !== -1 ? (cells[cols.action] ?? "").trim() : "",
      result: cols.result !== -1 ? (cells[cols.result] ?? "").trim() : "",
      evidenceRaw: rawEvidence,
      evidence: ev.list,
      hypothesis: ev.hypothesis,
    });
  }
  return { present: true, header, rows, missingColumns };
}

export function parseProcessMap(text) {
  const normalized = normalizeText(text);
  const lines = normalized.split("\n");
  const titleLine = lines.find((l) => /^#\s+/.test(l)) || "";
  const title = titleLine.replace(/^#\s+/, "").trim();

  const passportLines = sectionLines(lines, SECTION.passport);
  let passport = null;
  if (passportLines !== null) {
    const fields = [];
    const tables = parseTables(passportLines);
    if (tables.length) {
      const rows = tables[0].rows;
      const start = rows.length && /^(?:field|поле)/i.test(stripBold(rows[0][0] ?? "")) ? 1 : 0;
      for (let i = start; i < rows.length; i++) {
        fields.push({ field: stripBold(rows[i][0] ?? ""), value: (rows[i].slice(1).join(" | ") ?? "").trim() });
      }
    }
    passport = { present: true, fields, rawLines: nonEmpty(passportLines) };
  }

  const summaryLines = sectionLines(lines, SECTION.summary);
  const summary = summaryLines === null ? null : nonEmpty(summaryLines).join("\n");

  const scenarioLines = sectionLines(lines, SECTION.scenario);
  const scenarioItems = [];
  if (scenarioLines !== null) {
    for (const line of scenarioLines) {
      const m = /^\s*(?:\d+[.)]|[-*])\s+(.*)$/.exec(line);
      if (m) {
        const itemText = m[1].trim();
        const idm = /\bS\d+\b/.exec(itemText);
        scenarioItems.push({ id: idm ? idm[0] : null, text: itemText });
      } else if (scenarioItems.length && line.trim()) {
        scenarioItems[scenarioItems.length - 1].text += " " + line.trim();
      }
    }
  }

  const branchLines = sectionLines(lines, SECTION.branches);
  const branches = branchLines === null ? null : nonEmpty(branchLines).join("\n");

  const divergenceLines = sectionLines(lines, SECTION.divergences);
  const divergenceItems = [];
  if (divergenceLines !== null) {
    for (const line of divergenceLines) {
      const item = line.replace(/^\s*(?:[-*]|\d+[.)])\s+/, "").trim();
      if (!item) continue;
      if (/^(?:none\s+found|no\s+divergences|no\s+differences|расхождений\s+нет|не\s+выявлено|нет)\b/i.test(item)) continue;
      divergenceItems.push(item);
    }
  }
  const divergences = divergenceLines === null
    ? null
    : { present: true, raw: nonEmpty(divergenceLines).join("\n"), items: divergenceItems };

  const mermaidBlocks = extractMermaidBlocks(normalized);
  let flowchart = null;
  let sequence = null;
  for (const block of mermaidBlocks) {
    const first = normalizeText(block).split("\n").map((l) => l.trim()).find(Boolean) || "";
    if (!flowchart && /^(?:flowchart|graph)\b/i.test(first)) flowchart = parseFlowchart(block);
    else if (!sequence && /^sequenceDiagram\b/i.test(first)) sequence = parseSequence(block);
  }

  const steps = parseSteps(sectionLines(lines, SECTION.steps));
  const devLines = sectionLines(lines, SECTION.dev);
  const devNotes = devLines === null ? null : nonEmpty(devLines).join("\n");

  return {
    title,
    text: normalized,
    passport,
    summary,
    scenario: {
      present: scenarioLines !== null,
      items: scenarioItems,
      raw: scenarioLines === null ? null : nonEmpty(scenarioLines).join("\n"),
    },
    branches,
    divergences,
    mermaidBlocks,
    flowchart,
    sequence,
    steps,
    devNotes,
  };
}

const PASSPORT_REQUIRED = [
  ["purpose", /^(?:purpose|цель)$/i],
  ["actors", /^(?:actors?(?:\s*\/\s*roles?)?|актор[а-яё]*|роли)$/i],
  ["trigger", /^(?:trigger|триггер)/i],
  ["inputs", /^(?:inputs?|вход[а-яё]*)/i],
  ["outputs", /^(?:outputs?|выход[а-яё]*)/i],
  ["boundaries", /^(?:boundar(?:y|ies)|границ[а-яё]*)/i],
  ["out of process", /^(?:out\s+of\s+process|вне\s+процесса)/i],
];

function businessLabelIssue(label) {
  const s = String(label ?? "");
  if (/[A-Za-z0-9_]+\([^)]*\)/.test(s)) return "contains a function-call name";
  if (/::/.test(s)) return "contains a class or namespace identifier (::)";
  if (/\b[a-z][a-z0-9]*_[a-z0-9_]+\b/.test(s)) return "contains a snake_case identifier";
  if (/\b(?:class|function|method|def)\s+[A-Za-z_]/.test(s)) return "contains a code declaration";
  return null;
}

function isFile(p) {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}

function citationFindings(row, root) {
  const findings = [];
  const label = row.id || "?";
  if (!row.evidenceRaw || !row.evidenceRaw.trim()) {
    findings.push("step " + label + " has no evidence — every node and edge needs a step-table row with a citation");
    return findings;
  }
  if (!row.evidence.length) {
    findings.push(
      "step " + label + " has no recognizable evidence citation — use [code: path:line], [spec: docs/chains/... or docs/specs/... §N], [answer: who/date] or [assumption: why]",
    );
    return findings;
  }
  for (const ev of row.evidence) {
    if (ev.type === "code") {
      const m = /^(.*):(\d+)(?:-(\d+))?$/.exec(ev.value);
      if (!m) {
        findings.push("step " + label + ": code evidence \"" + ev.value + "\" must be path:line");
        continue;
      }
      const relPath = m[1].trim();
      const lineNo = Number(m[2]);
      if (!relPath || isAbsolute(relPath) || /^[A-Za-z]:[\\/]/.test(relPath) || relPath.startsWith("/")) {
        findings.push("step " + label + ": code citation path \"" + relPath + "\" must be project-relative");
        continue;
      }
      const abs = resolve(root, relPath);
      const rel = relative(root, abs);
      if (rel.startsWith("..") || isAbsolute(rel) || !isFile(abs)) {
        findings.push("step " + label + ": code citation path \"" + relPath + "\" does not exist");
        continue;
      }
      const count = normalizeText(readFileSync(abs, "utf8")).split("\n").length;
      if (lineNo < 1 || lineNo > count) {
        findings.push("step " + label + ": code citation " + relPath + ":" + lineNo + " is beyond the end of the file (" + count + " lines)");
      }
    } else if (ev.type === "spec") {
      let pathVal = ev.value;
      const secIdx = pathVal.indexOf("§");
      if (secIdx !== -1) pathVal = pathVal.slice(0, secIdx);
      pathVal = pathVal.trim().split(/\s+/)[0];
      if (!pathVal) {
        findings.push("step " + label + ": spec evidence names no path");
        continue;
      }
      if (isAbsolute(pathVal) || /^[A-Za-z]:[\\/]/.test(pathVal) || pathVal.startsWith("/")) {
        findings.push("step " + label + ": spec citation path \"" + pathVal + "\" must be project-relative");
        continue;
      }
      const abs = resolve(root, pathVal);
      const rel = relative(root, abs);
      if (rel.startsWith("..") || isAbsolute(rel) || !isFile(abs)) {
        findings.push("step " + label + ": spec citation path \"" + pathVal + "\" does not exist");
      }
    } else if (ev.type === "answer" || ev.type === "assumption") {
      if (!ev.value) findings.push("step " + label + ": empty [" + ev.type + ": ...] evidence");
    }
  }
  return findings;
}

export function validateProcessMap(model, { root, mdPath } = {}) {
  const findings = [];
  const projectRoot = resolve(root || (mdPath ? findProjectRoot(mdPath) : process.cwd()));

  // 1. Passport
  if (!model.passport) {
    findings.push("missing section 1 Process passport");
  } else {
    const fields = model.passport.fields;
    for (const [name, re] of PASSPORT_REQUIRED) {
      const hit = fields.find((f) => re.test(f.field));
      if (!hit) findings.push("passport field \"" + name + "\" is missing");
      else if (!hit.value || !hit.value.trim()) findings.push("passport field \"" + name + "\" is empty");
    }
  }

  // 2. BLUF
  if (model.summary === null) findings.push("missing section 2 Summary (BLUF)");
  else if (!model.summary.trim()) findings.push("section 2 Summary (BLUF) is empty");

  // 3. Main scenario
  if (!model.scenario.present) findings.push("missing section 3 Main scenario");
  else if (!model.scenario.items.length) findings.push("main scenario has no numbered steps");
  for (let i = 0; i < model.scenario.items.length; i++) {
    const item = model.scenario.items[i];
    if (!item.id) findings.push("main scenario item " + (i + 1) + " has no step ID (S1, S2, ...)");
  }

  // 4. Branches
  if (model.branches === null) findings.push("missing section 4 Branches, exceptions and errors");
  else if (!model.branches.trim()) findings.push("section 4 Branches, exceptions and errors is empty");

  // 5. Divergences
  if (!model.divergences) findings.push("missing section 5 As-is vs to-be divergences");
  else if (!model.divergences.raw.trim()) findings.push("section 5 As-is vs to-be divergences is empty (write None found with the reason)");

  // 7. Step table
  if (!model.steps.present) {
    findings.push("missing section 7 Step table");
  } else {
    for (const col of model.steps.missingColumns) {
      findings.push("step table is missing the \"" + col + "\" column");
    }
    if (!model.steps.rows.length) findings.push("step table has no rows");
  }

  // 8. Developer notes
  if (model.devNotes === null) findings.push("missing section 8 Developer notes");
  else if (!model.devNotes.trim()) findings.push("section 8 Developer notes is empty");

  // Step rows
  const tableIds = [];
  for (const row of model.steps.rows) {
    const label = row.id || "(no id)";
    if (!/^S\d+$/.test(row.id)) {
      findings.push("step table row has invalid step ID \"" + row.id + "\" — expected S1, S2, ...");
    }
    if (tableIds.includes(row.id)) findings.push("step table has duplicate step ID " + label);
    tableIds.push(row.id);
    if (!row.node) findings.push("step " + label + ": missing diagram node");
    else if (row.node !== row.id) {
      findings.push("step " + label + ": diagram node column says \"" + row.node + "\" — one step ID must match in text, diagram and table");
    }
    if (!row.actor) findings.push("step " + label + ": missing actor");
    if (!row.action) findings.push("step " + label + ": missing action");
    if (!row.result) findings.push("step " + label + ": missing result");
    findings.push(...citationFindings(row, projectRoot));
  }
  const tableSet = new Set(tableIds);

  // Evidence citations anywhere in the narrative sections are verified too:
  // a dead path in the scenario or a divergence is as misleading as one in the
  // step table. Free text without bracketed citations is not an error.
  const freeCitationFindings = (label, raw) => {
    const ev = parseEvidence(raw);
    if (!ev.list.length) return [];
    return citationFindings({ id: label, evidenceRaw: raw, evidence: ev.list }, projectRoot);
  };
  model.scenario.items.forEach((item, idx) => {
    findings.push(...freeCitationFindings(item.id || "scenario item " + (idx + 1), item.text));
  });
  for (const line of String(model.branches || "").split("\n")) {
    if (line.trim()) findings.push(...freeCitationFindings("branch", line));
  }
  for (const div of model.divergences?.items || []) {
    findings.push(...freeCitationFindings("divergence", div));
  }

  // Scenario IDs vs table
  const scenarioIds = [];
  for (const item of model.scenario.items) {
    if (!item.id) continue;
    if (scenarioIds.includes(item.id)) findings.push("main scenario has duplicate step ID " + item.id);
    scenarioIds.push(item.id);
  }
  for (const id of scenarioIds) {
    if (!tableSet.has(id)) findings.push("scenario step " + id + " is missing from the step table");
  }
  for (const id of tableSet) {
    if (!scenarioIds.includes(id)) findings.push("step " + id + " is missing from the main scenario");
  }

  // Diagrams
  if (!model.flowchart) {
    findings.push("missing Mermaid flowchart in section 6 Diagrams");
  } else {
    const nodes = model.flowchart.nodes;
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    if (nodes.length > 25) {
      findings.push("Mermaid flowchart has " + nodes.length + " nodes — the limit is about 25; split into subprocesses");
    }
    for (const dup of model.flowchart.duplicateNodes || []) {
      findings.push("Mermaid flowchart declares node " + dup + " more than once");
    }
    const rowById = new Map(model.steps.rows.map((r) => [r.id, r]));
    for (const node of nodes) {
      if (node.implicit || !node.label) {
        findings.push("diagram node " + node.id + " is not declared with a label");
      }
      if (!node.laneLabel && !node.implicit) {
        findings.push("diagram node " + node.id + " is not inside an actor subgraph");
      }
      const labelIssue = businessLabelIssue(node.label);
      if (labelIssue) findings.push("diagram node " + node.id + " label " + labelIssue + " — use business language");
      if (!tableSet.has(node.id)) {
        findings.push("orphan diagram node " + node.id + " has no row in the step table");
      } else {
        const row = rowById.get(node.id);
        if (row && node.laneLabel && row.actor && node.laneLabel.trim().toLowerCase() !== row.actor.trim().toLowerCase()) {
          findings.push("step " + node.id + " actor \"" + row.actor + "\" does not match diagram lane \"" + node.laneLabel + "\"");
        }
      }
    }
    for (const id of tableSet) {
      if (!nodeMap.has(id)) findings.push("step " + id + " has no node in the Mermaid flowchart");
    }
    const degree = new Map(nodes.map((n) => [n.id, 0]));
    for (const edge of model.flowchart.edges) {
      if (!nodeMap.has(edge.from)) findings.push("diagram edge " + edge.from + " --> " + edge.to + " references node " + edge.from + " that is not declared");
      if (!nodeMap.has(edge.to)) findings.push("diagram edge " + edge.from + " --> " + edge.to + " references node " + edge.to + " that is not declared");
      if (!tableSet.has(edge.from) || !tableSet.has(edge.to)) {
        findings.push("diagram edge " + edge.from + " --> " + edge.to + " has no step-table row with evidence for an endpoint");
      }
      if (degree.has(edge.from)) degree.set(edge.from, degree.get(edge.from) + 1);
      if (degree.has(edge.to)) degree.set(edge.to, degree.get(edge.to) + 1);
    }
    if (nodes.length > 1) {
      for (const [id, deg] of degree) {
        if (deg === 0) findings.push("diagram node " + id + " is isolated — connect it with an edge");
      }
    }
  }

  if (!model.sequence) {
    findings.push("missing Mermaid sequenceDiagram in section 6 Diagrams");
  } else {
    if (!model.sequence.messages.length) findings.push("sequenceDiagram has no messages");
    for (const msg of model.sequence.messages) {
      for (const m of msg.text.matchAll(/\bS\d+\b/g)) {
        if (!tableSet.has(m[0])) findings.push("sequence diagram references unknown step ID " + m[0]);
      }
      const labelIssue = businessLabelIssue(msg.text);
      if (labelIssue) findings.push("sequence diagram message \"" + msg.text + "\" " + labelIssue + " — use business language");
    }
  }

  return findings;
}

export function findProjectRoot(mdPath) {
  let dir = dirname(resolve(mdPath));
  for (;;) {
    if (
      existsSync(join(dir, ".product", "product.json")) ||
      existsSync(join(dir, ".git")) ||
      existsSync(join(dir, "docs"))
    ) {
      return dir;
    }
    const parent = dirname(dir);
    if (parent === dir) return process.cwd();
    dir = parent;
  }
}

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripUrls(s) {
  return String(s ?? "").replace(/https?:\/\/[^\s)]+/gi, "[external link omitted]");
}

function renderEvidenceText(raw) {
  const s = String(raw ?? "");
  const re = /\[(code|spec|answer|assumption)\s*:\s*[^\]]*\]/gi;
  let outHtml = "";
  let last = 0;
  let m;
  while ((m = re.exec(s)) !== null) {
    outHtml += escapeHtml(stripUrls(s.slice(last, m.index)));
    const cls = m[1].toLowerCase() === "code" ? "ev-code" : m[1].toLowerCase() === "spec" ? "ev-spec" : "ev-neutral";
    outHtml += '<span class="ev ' + cls + '">' + escapeHtml(stripUrls(m[0])) + "</span>";
    last = m.index + m[0].length;
  }
  outHtml += escapeHtml(stripUrls(s.slice(last)));
  return outHtml;
}

function truncateWords(text, maxChars) {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= maxChars) cur += " " + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function renderSvg(model) {
  const steps = model.steps.rows;
  const stepIds = steps.map((r) => r.id);
  const laneLabels = (model.flowchart?.lanes || []).map((l) => l.label);
  const actors = [];
  for (const label of laneLabels) if (label && !actors.includes(label)) actors.push(label);
  for (const row of steps) if (row.actor && !actors.includes(row.actor)) actors.push(row.actor);
  if (!actors.length) actors.push("Actor");

  const laneLabelW = 130;
  const colW = 190;
  const laneH = 108;
  const topH = 40;
  const nodeW = 150;
  const nodeH = 58;
  const padBottom = 20;
  const width = laneLabelW + Math.max(1, stepIds.length) * colW + 20;
  const height = topH + actors.length * laneH + padBottom;

  const pos = new Map();
  const stepHeader = [];
  steps.forEach((row, idx) => {
    const actorIdx = Math.max(0, actors.indexOf(row.actor));
    const x = laneLabelW + idx * colW + (colW - nodeW) / 2;
    const y = topH + actorIdx * laneH + (laneH - nodeH) / 2;
    pos.set(row.id, { x, y, actor: row.actor });
    stepHeader.push('<text class="col-header" x="' + (x + nodeW / 2) + '" y="24" text-anchor="middle">' + escapeHtml(row.id) + "</text>");
  });
  const nodeLabels = new Map((model.flowchart?.nodes || []).map((n) => [n.id, n.label]));

  const parts = [];
  parts.push('<svg id="process-svg" viewBox="0 0 ' + width + " " + height + '" width="' + width + '" height="' + height + '" role="img" aria-label="Process diagram">');
  parts.push('<defs><marker id="arrow" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" class="arrowhead"></polygon></marker></defs>');
  parts.push('<rect class="canvas-bg" x="0" y="0" width="' + width + '" height="' + height + '"></rect>');
  actors.forEach((actor, i) => {
    const y = topH + i * laneH;
    parts.push('<rect class="lane-bg' + (i % 2 ? " lane-alt" : "") + '" x="0" y="' + y + '" width="' + width + '" height="' + laneH + '"></rect>');
    parts.push('<text class="lane-label" x="12" y="' + (y + laneH / 2 + 4) + '">' + escapeHtml(actor) + "</text>");
  });
  parts.push('<rect class="header-bg" x="0" y="0" width="' + width + '" height="' + topH + '"></rect>');
  parts.push(stepHeader.join(""));

  for (const edge of model.flowchart?.edges || []) {
    const a = pos.get(edge.from);
    const b = pos.get(edge.to);
    if (!a || !b) continue;
    const x1 = a.x + nodeW;
    const y1 = a.y + nodeH / 2;
    const x2 = b.x;
    const y2 = b.y + nodeH / 2;
    let d;
    if (x2 >= x1) {
      const dx = Math.max(30, (x2 - x1) / 2);
      d = "M " + x1 + " " + y1 + " C " + (x1 + dx) + " " + y1 + ", " + (x2 - dx) + " " + y2 + ", " + x2 + " " + y2;
    } else {
      const sx = a.x + nodeW / 2;
      const sy = a.y + nodeH;
      const ex = b.x + nodeW / 2;
      const ey = b.y;
      const my = (sy + ey) / 2;
      d = "M " + sx + " " + sy + " C " + sx + " " + my + ", " + ex + " " + my + ", " + ex + " " + ey;
    }
    parts.push('<path class="edge" data-edge="' + escapeHtml(edge.from + "-->" + edge.to) + '" d="' + d + '" marker-end="url(#arrow)"></path>');
    if (edge.label) {
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2 - 6;
      parts.push('<text class="edge-label" x="' + mx + '" y="' + my + '" text-anchor="middle">' + escapeHtml(edge.label) + "</text>");
    }
  }

  for (let idx = 0; idx < steps.length; idx++) {
    const row = steps[idx];
    const p = pos.get(row.id);
    const fullLabel = nodeLabels.get(row.id) || row.action || row.id;
    const textLines = truncateWords(fullLabel, 22).slice(0, 2);
    parts.push('<g class="step-node" data-step="' + escapeHtml(row.id) + '" tabindex="0" role="button" aria-label="' + escapeHtml(row.id + " " + fullLabel) + '">');
    parts.push('<title>' + escapeHtml(stripUrls(row.id + " — " + fullLabel)) + "</title>");
    parts.push('<rect x="' + p.x + '" y="' + p.y + '" width="' + nodeW + '" height="' + nodeH + '" rx="8"></rect>');
    parts.push('<text class="step-id" x="' + (p.x + 8) + '" y="' + (p.y + 16) + '">' + escapeHtml(row.id) + "</text>");
    textLines.forEach((line, i) => {
      parts.push('<text class="step-label" x="' + (p.x + 8) + '" y="' + (p.y + 32 + i * 14) + '">' + escapeHtml(line) + "</text>");
    });
    if (row.hypothesis) {
      parts.push('<text class="hypothesis-mark" x="' + (p.x + nodeW - 8) + '" y="' + (p.y + 16) + '" text-anchor="end">hypothesis</text>');
    }
    parts.push("</g>");
  }
  parts.push("</svg>");
  return parts.join("\n");
}

export function renderHtml(model, sourceText, { htmlPath } = {}) {
  const hash = sourceHash(sourceText);
  const styles = [
    "body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;padding:24px;color:#0f172a;background:#fff;line-height:1.5}",
    "main{max-width:1180px;margin:0 auto}",
    "h1{font-size:1.7rem;margin:0 0 8px}h2{font-size:1.25rem;margin-top:28px;border-bottom:1px solid #e2e8f0;padding-bottom:4px}",
    ".toolbar{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 0;background:#fff;border-bottom:1px solid #e2e8f0;margin-bottom:16px}",
    ".toolbar button,.toolbar select{font:inherit;padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;cursor:pointer}",
    ".toolbar button.active{background:#0f172a;color:#fff;border-color:#0f172a}",
    ".ev{padding:1px 4px;border-radius:3px;font-size:.9em;white-space:normal}",
    ".ev-code{background:#e0e7ff}.ev-spec{background:#dcfce7}.ev-neutral{background:#fef3c7}",
    'body[data-view="asis"] .ev-spec{display:none}body[data-view="tobe"] .ev-code{display:none}',
    ".passport{table-layout:fixed}.passport th,.passport td{padding:6px 8px;border:1px solid #e2e8f0;vertical-align:top;text-align:left}.passport th:first-child{width:170px;background:#f8fafc}",
    ".diagram-wrap{overflow:auto;border:1px solid #e2e8f0;border-radius:8px;background:#fff;padding:8px}",
    "#diagram-inner{transform-origin:0 0;display:inline-block}",
    "#process-svg{display:block;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}",
    ".canvas-bg{fill:#fff}.header-bg{fill:#f1f5f9}.lane-bg{fill:#fff}.lane-alt{fill:#f8fafc}",
    ".lane-label{font-size:13px;font-weight:600;fill:#334155}",
    ".col-header{font-size:12px;font-weight:600;fill:#475569}",
    ".step-node{cursor:pointer}.step-node rect{fill:#fff;stroke:#64748b;stroke-width:1.5}",
    ".step-node:hover rect,.step-node:focus rect{stroke:#2563eb;stroke-width:2}",
    ".step-node.active rect{fill:#dbeafe;stroke:#1d4ed8;stroke-width:2.5}",
    ".step-id{font-size:12px;font-weight:700;fill:#1d4ed8}.step-label{font-size:11px;fill:#0f172a}",
    ".hypothesis-mark{font-size:9px;font-weight:700;fill:#b45309}",
    ".edge{fill:none;stroke:#64748b;stroke-width:1.5}.arrowhead{fill:#64748b}.edge-label{font-size:10px;fill:#475569}",
    ".steps{border-collapse:collapse;width:100%;font-size:.93rem}.steps th,.steps td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left;vertical-align:top}",
    ".steps th{background:#f8fafc}.steps tr{cursor:pointer}.steps tr.active{background:#dbeafe}",
    ".scenario li[data-step],.sequence-list li[data-step]{cursor:pointer}.scenario li.active,.sequence-list li.active{background:#dbeafe}",
    ".tech{margin-top:24px;border:1px solid #e2e8f0;border-radius:8px;padding:8px 12px;background:#f8fafc}",
    ".tech summary{cursor:pointer;font-weight:600}",
    ".muted{color:#64748b;font-size:.9rem}",
    "@media print{.toolbar{display:none}body{padding:0;max-width:none}.diagram-wrap{overflow:visible;border:none}#diagram-inner{transform:none!important}.steps tr{page-break-inside:avoid}}",
  ].join("\n");

  const js = [
    "(function(){",
    "  var nodes=document.querySelectorAll('[data-step]');",
    "  function clearActive(){document.querySelectorAll('.active').forEach(function(el){el.classList.remove('active');});}",
    "  function highlight(id){clearActive();document.querySelectorAll('[data-step='+id+']').forEach(function(el){el.classList.add('active');});var row=document.querySelector('tr[data-step='+id+']');if(row&&row.scrollIntoView){row.scrollIntoView({block:'nearest'});}}",
    "  nodes.forEach(function(el){el.addEventListener('click',function(){highlight(el.getAttribute('data-step'));});el.addEventListener('keydown',function(ev){if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();highlight(el.getAttribute('data-step'));}});});",
    "  document.querySelectorAll('[data-view-btn]').forEach(function(btn){btn.addEventListener('click',function(){var v=btn.getAttribute('data-view-btn');document.body.setAttribute('data-view',v);document.querySelectorAll('[data-view-btn]').forEach(function(b){b.classList.toggle('active',b===btn);});});});",
    "  var scale=1;var inner=document.getElementById('diagram-inner');",
    "  function applyScale(){if(inner){inner.style.transform='scale('+scale+')';}}",
    "  var zoomIn=document.getElementById('zoom-in');var zoomOut=document.getElementById('zoom-out');var zoomReset=document.getElementById('zoom-reset');",
    "  if(zoomIn){zoomIn.addEventListener('click',function(){scale=Math.min(3,scale+0.15);applyScale();});}",
    "  if(zoomOut){zoomOut.addEventListener('click',function(){scale=Math.max(0.4,scale-0.15);applyScale();});}",
    "  if(zoomReset){zoomReset.addEventListener('click',function(){scale=1;applyScale();});}",
    "  var printBtn=document.getElementById('print-btn');if(printBtn){printBtn.addEventListener('click',function(){window.print();});}",
    "  window.addEventListener('beforeprint',function(){document.querySelectorAll('details').forEach(function(d){d.setAttribute('open','');});});",
    "})();",
  ].join("\n");

  const passportRows = (model.passport?.fields || []).map((f) => {
    return "<tr><th>" + escapeHtml(f.field) + "</th><td>" + renderEvidenceText(f.value) + "</td></tr>";
  }).join("\n");

  const scenarioItems = model.scenario.items.map((it) => {
    const stepAttr = it.id ? ' data-step="' + escapeHtml(it.id) + '"' : "";
    return "<li" + stepAttr + "><strong>" + escapeHtml(it.id || "") + "</strong> " + renderEvidenceText(it.text.replace(/^\*\*S\d+\*\*\s*[—-]?\s*/, "")) + "</li>";
  }).join("\n");

  const branchItems = (model.branches || "").split("\n").filter((l) => l.trim()).map((l) => {
    const item = l.replace(/^\s*(?:[-*]|\d+[.)])\s+/, "").trim();
    return "<li>" + renderEvidenceText(item) + "</li>";
  }).join("\n");

  const divergenceHtml = model.divergences.items.length
    ? "<ul>" + model.divergences.items.map((d) => "<li>" + renderEvidenceText(d) + "</li>").join("\n") + "</ul>"
    : "<p>" + renderEvidenceText(model.divergences.raw) + "</p>";

  const stepRows = model.steps.rows.map((row) => {
    const hyp = row.hypothesis ? ' <span class="ev ev-neutral">hypothesis</span>' : "";
    return (
      '<tr data-step="' + escapeHtml(row.id) + '"><td>' + escapeHtml(row.id) + "</td><td>" +
      escapeHtml(row.node) + "</td><td>" + escapeHtml(row.actor) + "</td><td>" +
      escapeHtml(row.action) + hyp + "</td><td>" + escapeHtml(row.result) + "</td><td>" +
      renderEvidenceText(row.evidenceRaw) + "</td></tr>"
    );
  }).join("\n");

  const sequenceHtml = (model.sequence?.messages || []).map((m) => {
    const idMatch = /\bS\d+\b/.exec(m.text);
    const stepAttr = idMatch ? ' data-step="' + escapeHtml(idMatch[0]) + '"' : "";
    return "<li" + stepAttr + ">" + escapeHtml(m.from) + " → " + escapeHtml(m.to) + ": " + renderEvidenceText(m.text) + "</li>";
  }).join("\n");

  const devHtml = (model.devNotes || "").split("\n").filter((l) => l.trim()).map((l) => "<p>" + renderEvidenceText(l) + "</p>").join("\n");
  const svg = renderSvg(model);
  const title = model.title || "Process map";

  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="process-map-source-hash" content="' + hash + '">',
    "<title>" + escapeHtml(title) + "</title>",
    "<style>",
    styles,
    "</style>",
    "</head>",
    '<body data-view="all">',
    '<main id="' + escapeHtml(htmlPath ? (htmlPath.split(/[\\/]/).pop().replace(/\.html$/i, "")) : "process-map") + '">',
    "<h1>" + escapeHtml(title) + "</h1>",
    '<div class="toolbar">',
    '<button type="button" data-view-btn="all" class="active">All evidence</button>',
    '<button type="button" data-view-btn="asis">As-is (code)</button>',
    '<button type="button" data-view-btn="tobe">To-be (spec)</button>',
    '<button type="button" id="zoom-out">−</button>',
    '<button type="button" id="zoom-reset">100%</button>',
    '<button type="button" id="zoom-in">+</button>',
    '<button type="button" id="print-btn">Print / PDF</button>',
    "</div>",
    '<section id="passport"><h2>Process passport</h2><table class="passport">' + passportRows + "</table></section>",
    '<section id="summary"><h2>Summary (BLUF)</h2><p>' + renderEvidenceText(model.summary) + "</p></section>",
    '<section id="scenario"><h2>Main scenario</h2><ol class="scenario">' + scenarioItems + "</ol></section>",
    '<section id="branches"><h2>Branches, exceptions and errors</h2><ul>' + branchItems + "</ul></section>",
    '<section id="divergences"><h2>As-is vs to-be divergences</h2>' + divergenceHtml + "</section>",
    '<section id="diagram"><h2>Main flow</h2><div class="diagram-wrap"><div id="diagram-inner">' + svg + "</div></div>",
    '<h2>Key scenario</h2><ol class="sequence-list">' + sequenceHtml + "</ol></section>",
    '<section id="steps"><h2>Step table</h2><table class="steps"><thead><tr><th>Step</th><th>Diagram node</th><th>Actor</th><th>Action</th><th>Result</th><th>Evidence</th></tr></thead><tbody>' + stepRows + "</tbody></table></section>",
    '<details class="tech"><summary>Developer notes</summary>' + devHtml + "</details>",
    '<p class="muted">Derived view — do not edit by hand; rebuild with process-map.mjs --html. Source hash: ' + hash + "</p>",
    "</main>",
    "<script>",
    js,
    "</script>",
    "</body>",
    "</html>",
    "",
  ].join("\n");
}

function htmlFindings(htmlPath, expectedHash, root) {
  const findings = [];
  let html;
  try {
    html = readFileSync(htmlPath, "utf8");
  } catch {
    return findings;
  }
  const rel = relative(root, htmlPath).split("\\").join("/");
  const meta = /<meta\s+name="process-map-source-hash"\s+content="([a-f0-9]+)"\s*\/?>/i.exec(html);
  if (!meta) {
    findings.push("HTML view " + rel + " carries no source hash — rebuild with --html");
  } else if (meta[1] !== expectedHash) {
    findings.push("HTML view " + rel + " is stale — its source hash " + meta[1].slice(0, 12) + " does not match the map; rebuild with --html");
  }
  const externalChecks = [
    [/https?:\/\//i, "an external URL"],
    [/\b(?:src|href)\s*=\s*["']/i, "a src/href attribute"],
    [/<link\b/i, "a link element"],
    [/@import\s/i, "an @import"],
    [/url\(\s*['"]?(?!#)/i, "a css url() reference"],
    [/<script[^>]*\bsrc\s*=/i, "an external script"],
  ];
  for (const [re, what] of externalChecks) {
    if (re.test(html)) findings.push("HTML view " + rel + " contains " + what + " — the view must be self-contained and offline");
  }
  return findings;
}

export function checkProcessMap(mdPath, { root } = {}) {
  const absMd = resolve(mdPath);
  const text = readFileSync(absMd, "utf8");
  const model = parseProcessMap(text);
  const projectRoot = resolve(root || findProjectRoot(absMd));
  const violations = validateProcessMap(model, { root: projectRoot, mdPath: absMd });
  const htmlPath = absMd.replace(/\.md$/i, ".html");
  if (existsSync(htmlPath)) {
    violations.push(...htmlFindings(htmlPath, sourceHash(text), projectRoot));
  }
  return { model, violations, htmlPath, root: projectRoot };
}

function parseArgs(argv) {
  let html = false;
  let check = false;
  let root = null;
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--html") html = true;
    else if (a === "check") check = true;
    else if (a === "--root") {
      root = argv[++i] || null;
    } else if (a.startsWith("--root=")) root = a.slice("--root=".length);
    else positional.push(a);
  }
  return { html, check, root, mdPath: positional[0] || null };
}

function main(argv) {
  const args = parseArgs(argv);
  if (!args.mdPath || (!args.html && !args.check)) {
    note("process-map: usage: node process-map.mjs check <map.md> [--root <dir>] | --html <map.md> [--root <dir>]\n");
    process.exit(2);
  }
  const absMd = resolve(args.mdPath);
  if (!existsSync(absMd)) {
    note("process-map: cannot read " + args.mdPath + "\n");
    process.exit(2);
  }
  const text = readFileSync(absMd, "utf8");
  const root = resolve(args.root || findProjectRoot(absMd));
  if (args.html) {
    const model = parseProcessMap(text);
    const violations = validateProcessMap(model, { root, mdPath: absMd });
    if (violations.length) {
      out("process-map: " + args.mdPath + " — " + violations.length + " violation(s)\n");
      for (const v of violations) out("  - " + v + "\n");
      process.exit(1);
    }
    const htmlPath = absMd.replace(/\.md$/i, ".html");
    const html = renderHtml(model, text, { htmlPath });
    writeFileSync(htmlPath, html, "utf8");
    out("process-map: wrote " + htmlPath + " (source hash " + sourceHash(text).slice(0, 12) + ")\n");
    process.exit(0);
  }
  let result;
  try {
    result = checkProcessMap(absMd, { root });
  } catch (error) {
    note("process-map: " + (error && error.message ? error.message : error) + "\n");
    process.exit(2);
  }
  if (!result.violations.length) {
    out("process-map: " + args.mdPath + " — clean\n");
    process.exit(0);
  }
  out("process-map: " + args.mdPath + " — " + result.violations.length + " violation(s)\n");
  for (const v of result.violations) out("  - " + v + "\n");
  process.exit(1);
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("process-map.mjs");
if (isCli) main(process.argv.slice(2));
