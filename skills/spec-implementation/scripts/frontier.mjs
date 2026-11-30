#!/usr/bin/env node
/**
 * frontier.mjs — the plan's scheduling arithmetic for spec-implementation's
 * execution profiles. Parses a plan file's own markers (`### Task`, `- Files:`,
 * `- Blocked by:`, `- Done:`), then:
 *   frontier <plan.md>       open tasks, the runnable frontier, same-file conflicts
 *   scope <plan.md> <N>      task N's `- Files:` set, one path per line (the merge check)
 *
 * Exit codes: 0 — report printed, no conflicts; 1 — report printed, conflicts or
 * plan defects found (the parallel pre-flight blocks on this); 2 — usage/IO trouble.
 *
 * This parser is deliberately local. hooks/lib/spec-core.mjs parses the same
 * markers for the spec-gate's scope enforcement, but skill scripts never import
 * from hooks/ (skills stay self-contained; the kb-fs precedent runs hooks → skill
 * lib only). The two parsers serve different masters — the gate wants edit scope,
 * this wants scheduling — and they drift on purpose: change both only when the
 * plan format itself changes, and say so in both files.
 */
import { readFileSync } from "node:fs";

const TASK_OPEN_RE = /^#{2,4}\s+task\s+(\d+)\s*[:—-]?\s*(.*)$/i;
const HEADING_RE = /^#{1,4}\s+/;
const FILES_RE = /^-\s*files\s*:\s*(.*)$/i;
const DONE_RE = /^-\s*\[x\]\s*done\s*[:—]\s*(.+)$|^-\s*done\s*[:—]\s*(.+)$/i;
const BLOCKED_BY_RE = /^-\s*blocked by:\s*(.+)$/i;
const FENCE_RE = /^\s*(```|~~~)/;
const BULLET_RE = /^-\s/;
const BACKTICK_RE = /`([^`]+)`/g;
const TASK_REF_RE = /task\s+(\d+)/gi;

/** Parse a plan file's text into ordered tasks. Mirrors the spec-gate's line
 *  grammar (fence-aware headings, wrapped Files lines) minus the glob matching. */
export function parsePlan(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  const tasks = [];
  const defects = [];
  let current = null;
  let inFence = false;
  let inFiles = false;
  for (const [i, raw] of lines.entries()) {
    const line = raw.trimEnd();
    if (FENCE_RE.test(line)) {
      inFence = !inFence;
      if (!inFence) inFiles = false;
      continue;
    }
    if (inFence) continue;
    const open = line.match(TASK_OPEN_RE);
    if (open) {
      const n = Number(open[1]);
      if (tasks.some((t) => t.n === n)) defects.push(`duplicate task number: ${n}`);
      current = { n, title: open[2].trim(), files: [], filesSeen: false, blockedBy: [], done: false, doneHash: "" };
      tasks.push(current);
      inFiles = false;
      continue;
    }
    if (HEADING_RE.test(line)) {
      current = null;
      inFiles = false;
      continue;
    }
    if (!current) continue;
    if (inFiles && !line.trim()) {
      inFiles = false;
      continue;
    }
    if (inFiles && !BULLET_RE.test(line)) {
      // a wrapped `- Files:` list continues until a blank line or the next bullet
      for (const m of line.matchAll(BACKTICK_RE)) current.files.push(m[1]);
      continue;
    }
    inFiles = false;
    const done = line.match(DONE_RE);
    if (done) {
      current.done = true;
      current.doneHash = (done[1] || done[2] || "").trim();
      continue;
    }
    const files = line.match(FILES_RE);
    if (files) {
      current.filesSeen = true;
      for (const m of files[1].matchAll(BACKTICK_RE)) current.files.push(m[1]);
      inFiles = true;
      continue;
    }
    const blocked = line.match(BLOCKED_BY_RE);
    if (blocked) {
      for (const m of blocked[1].matchAll(TASK_REF_RE)) current.blockedBy.push(Number(m[1]));
    }
  }
  const numbers = new Set(tasks.map((t) => t.n));
  for (const t of tasks) {
    if (t.filesSeen && !t.files.length) defects.push(`task ${t.n}: Files line without backticked paths`);
    for (const b of t.blockedBy) {
      if (!numbers.has(b)) defects.push(`task ${t.n}: blocked by missing task ${b}`);
    }
  }
  return { tasks, defects };
}

/** Open tasks whose blockers are all closed — the frontier. Also returns the
 *  same-file conflicts among frontier tasks (no `- Blocked by:` edge between
 *  them): the parallel profile refuses to spawn those together. */
export function frontier(tasks) {
  const byNumber = new Map(tasks.map((t) => [t.n, t]));
  const isDone = (n) => byNumber.get(n)?.done ?? false;
  const open = tasks.filter((t) => !t.done);
  const run = open.filter((t) => t.blockedBy.every((b) => isDone(b) && byNumber.has(b)));
  const conflicts = [];
  for (let i = 0; i < run.length; i++) {
    for (let j = i + 1; j < run.length; j++) {
      const a = run[i];
      const b = run[j];
      const shared = a.files.filter((f) => b.files.includes(f));
      if (shared.length) {
        const edged = b.blockedBy.includes(a.n) || a.blockedBy.includes(b.n);
        if (!edged) conflicts.push({ a: a.n, b: b.n, files: shared });
      }
    }
  }
  return { open, frontier: run, conflicts };
}

/** Task N's Files set — the mechanical merge check (diff files ⊆ this set). */
export function scopeFiles(tasks, n) {
  const t = tasks.find((x) => x.n === n);
  return t ? [...new Set(t.files)] : null;
}

function usage() {
  process.stderr.write(
    Buffer.from(
      "Usage: node frontier.mjs frontier <plan.md>\n" +
        "       node frontier.mjs scope <plan.md> <task-number>\n" +
        "Exit codes: 0 — report, no conflicts; 1 — conflicts/defects; 2 — usage/IO\n",
      "utf8",
    ),
  );
}

export function main(argv) {
  const [command, planPath, taskArg] = argv;
  if (!command || !planPath || (command !== "frontier" && command !== "scope")) {
    usage();
    process.exit(2);
  }
  let text;
  try {
    text = readFileSync(planPath, "utf8");
  } catch {
    process.stderr.write(Buffer.from(`frontier: cannot read ${planPath}\n`, "utf8"));
    process.exit(2);
  }
  const { tasks, defects } = parsePlan(text);
  if (!tasks.length) {
    process.stderr.write(Buffer.from(`frontier: no tasks in ${planPath}\n`, "utf8"));
    process.exit(2);
  }
  if (command === "scope") {
    const n = Number(taskArg);
    if (!Number.isInteger(n)) {
      usage();
      process.exit(2);
    }
    const files = scopeFiles(tasks, n);
    if (!files) {
      process.stderr.write(Buffer.from(`frontier: no task ${n} in ${planPath}\n`, "utf8"));
      process.exit(2);
    }
    process.stdout.write(Buffer.from(files.map((f) => `\`${f}\``).join("\n") + (files.length ? "\n" : ""), "utf8"));
    process.exit(0);
  }
  const { frontier: run, conflicts } = frontier(tasks);
  const out = [];
  out.push(`open: ${tasks.filter((t) => !t.done).map((t) => t.n).join(", ") || "—"}`);
  out.push(`frontier: ${run.map((t) => t.n).join(", ") || "—"}`);
  for (const d of defects) out.push(`defect: ${d}`);
  for (const c of conflicts) out.push(`conflict: task ${c.a} × task ${c.b} share ${c.files.map((f) => `\`${f}\``).join(", ")}`);
  process.stdout.write(Buffer.from(out.join("\n") + "\n", "utf8"));
  process.exit(conflicts.length || defects.length ? 1 : 0);
}

const isCli = process.argv[1] && process.argv[1].endsWith("frontier.mjs");
if (isCli) main(process.argv.slice(2));
