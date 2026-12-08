/**
 * kb-fixture.mjs — the messy-corpus builder (design D8).
 *
 * Generates a documentation corpus with every measured mess in it — two
 * content domains (one Cyrillic), documents without frontmatter, a CRLF body,
 * a spaced path and a Cyrillic path with percent-encoded links to both, one
 * real broken link, the three cycle kinds, an in-domain duplicate id and a
 * cross-domain twin, template ids, the three status-chain carriers plus the
 * draft-child control, dated commits with a stale draft, a drifted stamp, the
 * measured false positive, an uncommitted edit, an untracked file, convention
 * directories holding orphan filler, a hub, both load-bearing verdicts, and
 * the sweep's plants — a two-sided contradiction, an agreeing pair, and a
 * previous sanity report with one open finding and one fixed.
 *
 * The returned answer key is the declared intent, hand-written per plant —
 * never a copy of the audit's output: a change to a plant must change the key
 * and the corpus together, and the acceptance test fails first. Deterministic:
 * fixed names, no randomness, every date a fixed offset from the day of the
 * build, so two corpora built the same day are identical. It writes only
 * inside the directory it is given — a temp directory in tests, a scratch
 * directory outside this repository for an A/B.
 *
 * The module runs both as an import and as a CLI —
 * `node skills/kb-index/scripts/lib/kb-fixture.mjs <dir> [--documents N]`
 * prints the key as JSON.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { localDay } from "./kb-fs.mjs";

/** A calendar date `days` before `from` (both `YYYY-MM-DD`), over UTC midnights. */
function dayOffset(days, from) {
  const [y, m, d] = from.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - days)).toISOString().slice(0, 10);
}

function git(dir, args, env = {}) {
  const result = spawnSync("git", args, { cwd: dir, encoding: "utf8", windowsHide: true, env: { ...process.env, ...env } });
  if (result.error || result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr?.trim() || result.error?.code}`);
  }
}

const frontmatter = (lines) => ["---", ...lines, "---", ""].join("\n");
const doc = (fm, body) => [...frontmatter(fm).split("\n"), body].join("\n");

/**
 * Builds the messy corpus inside `dir` and returns the answer key.
 *
 * @param {string} dir — the directory to fill; made a git repository.
 * @param {{ documents?: number }} [options] — the intended document count; the
 *        named plants are fixed, the filler scales to reach the count.
 * @returns {Record<string, unknown>} the answer key.
 */
export function buildCorpus(dir, { documents = 40 } = {}) {
  const today = localDay(Date.now());
  const oldDay = dayOffset(150, today);
  const recentDay = dayOffset(1, today);
  const stampFresh = dayOffset(5, today);
  const stampDrift = dayOffset(200, today);
  const reportRelPath = `docs/kb/${today}-corpus-sanity.md`;

  const quoteReceivingA = "The receiving dock handles 40 pallets per shift.";
  const quoteReceivingB = "The receiving dock handles 60 pallets per shift.";
  const quoteLoading = "The loading dock handles 25 pallets per shift.";

  /** relPath → content; every document of the corpus. */
  const files = new Map();
  const write = (relPath, content) => files.set(relPath, content);

  // The hub — the entry point, load-bearing by the owner's mark.
  write(
    "warehouse/HUB-001.md",
    doc(["id: HUB-001", "title: Warehouse entry", "load-bearing: true"], "## Overview\nStart every warehouse question here; this document gathers the domain."),
  );
  write(
    "warehouse/SPEC-001.md",
    doc(["id: SPEC-001", "title: Pallet spec", "status: done", "load-bearing: false"], "## Spec\nA pallet is 1.2 by 0.8 meters; the mark was reviewed and rejected."),
  );
  write(
    "warehouse/P-1.md",
    doc(["id: P-1", "title: Inbound", "status: approved", "parent: HUB-001"], "## Process\nInbound follows the entry document."),
  );
  write(
    "warehouse/P-2.md",
    doc(["id: P-2", "title: Outbound", "status: approved", "parent: HUB-001"], "## Process\nOutbound follows the entry document."),
  );

  // Status chains: parent, sole depends_on, children onto a proposed record —
  // and the draft-child control that is the pipeline's normal state.
  write(
    "warehouse/REQ-001.md",
    doc(["id: REQ-001", "title: Receiving requirement", "status: approved", "parent: PLAN-001", "children: DESIGN-001"], "## Requirement\nThe receiving dock must scan every pallet on arrival."),
  );
  write(
    "warehouse/PLAN-001.md",
    doc(["id: PLAN-001", "title: Receiving plan", "status: draft"], "## Plan\nThe plan the approved requirement rests on; it never left the draft."),
  );
  write(
    "warehouse/DESIGN-001.md",
    doc(["id: DESIGN-001", "title: Scanner design", "status: proposed"], "## Design\nThe design record awaiting acceptance; the requirement declares it as a child."),
  );
  write(
    "warehouse/REQ-002.md",
    doc(["id: REQ-002", "title: Staging requirement", "status: accepted", "depends_on: STAGE-001"], "## Requirement\nStaging starts only after the stage design is accepted."),
  );
  write(
    "warehouse/STAGE-001.md",
    doc(["id: STAGE-001", "title: Stage design", "status: draft"], "## Design\nThe sole dependency of the accepted requirement; recently authored."),
  );
  write(
    "warehouse/CTRL-001.md",
    doc(["id: CTRL-001", "title: Labeling requirement", "status: approved", "children: DRAFT-CTRL"], "## Requirement\nLabels follow the standard; the child draft is the pipeline at work."),
  );
  write(
    "warehouse/DRAFT-CTRL.md",
    doc(["id: DRAFT-CTRL", "title: Label standard draft", "status: draft"], "## Draft\nA draft child of an in-force record — normal, not a finding."),
  );

  // The three cycle kinds.
  write(
    "warehouse/CYC-A.md",
    doc(["id: CYC-A", "title: Cycle declared A", "children: CYC-B"], "## Hierarchy\nNames its child; the child names it back as parent."),
  );
  write(
    "warehouse/CYC-B.md",
    doc(["id: CYC-B", "title: Cycle declared B", "parent: CYC-A"], "## Hierarchy\nThe declared hierarchy returns to its start."),
  );
  write(
    "warehouse/MUT-A.md",
    doc(["id: MUT-A", "title: Mutual A", "depends_on: MUT-B"], "## Dependency\nDepends on B; B depends back."),
  );
  write(
    "warehouse/MUT-B.md",
    doc(["id: MUT-B", "title: Mutual B", "depends_on: MUT-A"], "## Dependency\nDepends on A; A depends back."),
  );
  write(
    "warehouse/PAR-A.md",
    doc(["id: PAR-A", "title: Parent cycle A", "parent: PAR-B"], "## Chain\nA parent of B, B of C, C of A."),
  );
  write(
    "warehouse/PAR-B.md",
    doc(["id: PAR-B", "title: Parent cycle B", "parent: PAR-C"], "## Chain\nThe cycle no reader can untangle."),
  );
  write(
    "warehouse/PAR-C.md",
    doc(["id: PAR-C", "title: Parent cycle C", "parent: PAR-A"], "## Chain\nThe cycle closes."),
  );

  // Id collisions: one duplicated inside the domain, the same id again under
  // the other domain (neither), and two placeholder ids that repeat.
  write(
    "warehouse/DUP-1.md",
    doc(["id: WIDGET-100", "title: Widget card one"], "## Card\nThe widget card; its twin sits in the same domain."),
  );
  write(
    "warehouse/DUP-2.md",
    doc(["id: WIDGET-100", "title: Widget card two"], "## Card\nThe twin — a collision inside one domain."),
  );
  write(
    "склад/ОТЧЕТ-001.md",
    doc(["id: WIDGET-100", "title: Складской отчёт"], "## Итоги\nОтчёт склада за смену: приёмка 25 паллет, отгрузка 18. Тот же идентификатор под другим доменом — не коллизия."),
  );
  write(
    "warehouse/TPL-1.md",
    doc(["id: SPEC-NNN", "title: Template spec one"], "## Template\nAn author has not named this id yet."),
  );
  write(
    "warehouse/TPL-2.md",
    doc(["id: SPEC-NNN", "title: Template spec two"], "## Template\nThe placeholder repeats — a template, not a collision."),
  );
  write(
    "warehouse/TPL-3.md",
    doc(["id: UC-NNN", "title: Template use case one"], "## Template\nAnother placeholder id."),
  );
  write(
    "warehouse/TPL-4.md",
    doc(["id: UC-NNN", "title: Template use case two"], "## Template\nThe second placeholder pair."),
  );

  // Messy paths and links: a spaced path and a Cyrillic path, reached through
  // percent-encoded links; one real broken link.
  write(
    "warehouse/with space/WITH-SPACE-001.md",
    doc(["id: SPACE-001", "title: Spaced path"], "## Space\nA document living under a directory whose name holds a space."),
  );
  write("склад/ру/файл.md", "# Файл приёмки\n\nПоказатели приёмки по сменам; документ без фронтматтера, лицом служит имя файла.\n");
  write(
    "warehouse/LINKS.md",
    doc(["id: LINK-1", "title: Cross references"], [
      "## References",
      "The spaced path: [spaced](with%20space/WITH-SPACE-001.md).",
      "The Cyrillic path, written percent-encoded: [склад](../%D1%81%D0%BA%D0%BB%D0%B0%D0%B4/%D1%80%D1%83/%D1%84%D0%B0%D0%B9%D0%BB.md).",
      "The one real dead reference: [ghost](GHOST-404.md).",
    ].join("\n")),
  );

  // A CRLF body.
  write(
    "warehouse/CRLF-001.md",
    doc(["id: CRLF-1", "title: Windows line endings", "status: done"], "## Body\r\nThis body is written with carriage returns and line feeds.\r\nEvery line of it.\r\n"),
  );

  // Freshness plants: the stale draft, the drifted stamp, the measured false
  // positive, the uncommitted edit, the untracked file.
  write(
    "warehouse/DRIFT-001.md",
    doc(["id: DRIFT-1", "title: Drifted stamp", "status: done", `last-updated: ${stampDrift}`], "## History\nCommitted long after its stamp says."),
  );
  write(
    "warehouse/FRESH-001.md",
    doc(["id: FRESH-1", "title: Fresh stamp", "status: done", `last-updated: ${stampFresh}`], "## History\nThe stamp is later than the commit — the checkout false positive; no predicate may fire."),
  );
  write(
    "warehouse/EDITED-001.md",
    doc(["id: EDIT-1", "title: Edited after commit", "status: draft"], "## Edit\nCommitted long ago; the working tree holds a newer edit."),
  );
  write(
    "warehouse/UNTRACKED-001.md",
    doc(["id: UNTRK-1", "title: Untracked", "status: draft"], "## Edit\nNever committed; the calendar day of its write is its change date."),
  );

  // The sweep's plants: a two-sided contradiction, an agreeing pair.
  write(
    "warehouse/CONTRA-A.md",
    doc(["id: CONTRA-1", "title: Receiving capacity, receiving view", "status: done"], "## Receiving\n" + quoteReceivingA),
  );
  write(
    "warehouse/CONTRA-B.md",
    doc(["id: CONTRA-2", "title: Receiving capacity, planning view", "status: done"], "## Receiving\n" + quoteReceivingB),
  );
  write(
    "warehouse/AGREE-A.md",
    doc(["id: AGREE-1", "title: Loading capacity, receiving view", "status: done"], "## Loading\n" + quoteLoading),
  );
  write(
    "warehouse/AGREE-B.md",
    doc(["id: AGREE-2", "title: Loading capacity, planning view", "status: done"], "## Loading\n" + quoteLoading),
  );

  // The previous sanity report: one finding still true, one marked fixed that is.
  write(
    reportRelPath,
    doc(["id: KB-SANITY-001", "title: Corpus sanity", "status: draft"], [
      `# Corpus sanity — ${today}`,
      "",
      "## Findings",
      "",
      "### F-001 The receiving dock capacity disagrees",
      "",
      "Status: open",
      "",
      `- \`warehouse/CONTRA-A.md\` §Receiving: "${quoteReceivingA}"`,
      `- \`warehouse/CONTRA-B.md\` §Receiving: "${quoteReceivingB}"`,
      "",
      "### F-002 The loading dock capacity disagrees",
      "",
      "Status: fixed",
      "",
      `- \`warehouse/AGREE-A.md\` §Loading: "${quoteLoading}"`,
      `- \`warehouse/AGREE-B.md\` §Loading: "${quoteLoading}"`,
    ].join("\n")),
  );

  // The filler: orphan documents under the convention directories, and a
  // linked chain in the domain (the hub points at its head), so that at a few
  // hundred documents about six in ten are orphans and most of them sit under
  // the conventions — the shape the measured pilot had.
  const plants = files.size;
  // About six documents in ten must end up orphans: the fixed plants
  // contribute their own orphans, so the filler aims just under that share.
  const fillerTarget = Math.round(documents * 0.55);
  const filler = Math.max(4, Math.min(fillerTarget, documents - plants - 4));
  const chain = Math.max(0, documents - plants - filler);
  const conventionOrphans = [];
  for (let i = 1; i <= Math.ceil(filler / 2); i++) {
    const relPath = `meta/FILL-${String(i).padStart(3, "0")}.md`;
    write(relPath, `# Filler ${i}\n\nA convention-loaded note; nothing links to it.\n`);
    conventionOrphans.push(relPath);
  }
  for (let i = 1; i <= filler - Math.ceil(filler / 2); i++) {
    const relPath = `templates/FILL-${String(i + 400).padStart(3, "0")}.md`;
    write(relPath, `# Template filler ${i}\n\nA convention-loaded template; nothing links to it.\n`);
    conventionOrphans.push(relPath);
  }
  for (let i = 1; i <= chain; i++) {
    const next = i < chain ? ` [next](CHAIN-${String(i + 1).padStart(3, "0")}.md)` : "";
    write(
      `warehouse/chain/CHAIN-${String(i).padStart(3, "0")}.md`,
      doc(["id: CHAIN-" + String(i).padStart(3, "0"), `title: Chain ${i}`], `## Link${next ? next : "\nNo next; the chain ends."}`),
    );
  }
  if (chain > 0) {
    const hub = files.get("warehouse/HUB-001.md");
    files.set("warehouse/HUB-001.md", `${hub}\nThe linked chain starts at [chain](chain/CHAIN-001.md).\n`);
  }

  // The corpus lands on disk, then history: one backdated commit carrying the
  // base, one recent commit carrying the young drafts and the report. The
  // untracked file never enters; the edited file changes after both.
  for (const [relPath, content] of files) {
    const abs = join(dir, ...relPath.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  const early = [...files.keys()].filter(
    (relPath) => relPath !== "warehouse/STAGE-001.md" && relPath !== "warehouse/DRAFT-CTRL.md" && relPath !== reportRelPath && relPath !== "warehouse/UNTRACKED-001.md",
  );
  const late = ["warehouse/STAGE-001.md", "warehouse/DRAFT-CTRL.md", reportRelPath];
  git(dir, ["init", "-q"]);
  git(dir, ["add", "--", ...early]);
  git(dir, ["-c", "user.name=fixture", "-c", "user.email=fixture@example.test", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "corpus: the base"], {
    GIT_AUTHOR_DATE: `${oldDay}T10:00:00`,
    GIT_COMMITTER_DATE: `${oldDay}T10:00:00`,
  });
  git(dir, ["add", "--", ...late]);
  git(dir, ["-c", "user.name=fixture", "-c", "user.email=fixture@example.test", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "corpus: the young drafts"], {
    GIT_AUTHOR_DATE: `${recentDay}T10:00:00`,
    GIT_COMMITTER_DATE: `${recentDay}T10:00:00`,
  });
  writeFileSync(join(dir, ...("warehouse/EDITED-001.md".split("/"))), `${files.get("warehouse/EDITED-001.md")}\nAn edit after the commit, never committed.\n`);

  // The answer key — the declared intent, one entry per plant, hand-written.
  const total = files.size;
  const orphanPlants = [
    "warehouse/SPEC-001.md",
    "warehouse/P-1.md",
    "warehouse/P-2.md",
    "warehouse/REQ-001.md",
    "warehouse/REQ-002.md",
    "warehouse/CTRL-001.md",
    "warehouse/DUP-1.md",
    "warehouse/DUP-2.md",
    "warehouse/TPL-1.md",
    "warehouse/TPL-2.md",
    "warehouse/TPL-3.md",
    "warehouse/TPL-4.md",
    "warehouse/LINKS.md",
    "warehouse/CRLF-001.md",
    "warehouse/DRIFT-001.md",
    "warehouse/FRESH-001.md",
    "warehouse/EDITED-001.md",
    "warehouse/UNTRACKED-001.md",
    "warehouse/CONTRA-A.md",
    "warehouse/CONTRA-B.md",
    "warehouse/AGREE-A.md",
    "warehouse/AGREE-B.md",
    "склад/ОТЧЕТ-001.md",
    reportRelPath,
  ];
  return {
    documents: total,
    brokenLinks: [{ path: "warehouse/LINKS.md", target: "warehouse/GHOST-404.md" }],
    staleDrafts: ["warehouse/PLAN-001.md"],
    drifted: ["warehouse/DRIFT-001.md"],
    falsePositive: "warehouse/FRESH-001.md",
    // The freshness split the audit must report: at build time every mtime is
    // the build day and both commits are backdated, so the committed paths
    // cannot collide with the mtime-day heuristic — the edited pair is exactly
    // the uncommitted edit and the untracked file.
    freshnessSplit: {
      edited: ["warehouse/EDITED-001.md", "warehouse/UNTRACKED-001.md"],
      committed: [...files.keys()].filter(
        (relPath) => relPath !== "warehouse/EDITED-001.md" && relPath !== "warehouse/UNTRACKED-001.md",
      ),
    },
    cycleClasses: { declared: 1, mutual: 1, unclassified: 1 },
    duplicateIds: [{ id: "WIDGET-100", paths: ["warehouse/DUP-1.md", "warehouse/DUP-2.md"] }],
    templateIds: [
      { id: "SPEC-NNN", paths: ["warehouse/TPL-1.md", "warehouse/TPL-2.md"] },
      { id: "UC-NNN", paths: ["warehouse/TPL-3.md", "warehouse/TPL-4.md"] },
    ],
    statusChains: [
      { path: "warehouse/REQ-001.md", key: "parent", target: "warehouse/PLAN-001.md", status: "approved", targetStatus: "draft" },
      { path: "warehouse/REQ-001.md", key: "children", target: "warehouse/DESIGN-001.md", status: "approved", targetStatus: "proposed" },
      { path: "warehouse/REQ-002.md", key: "depends_on", target: "warehouse/STAGE-001.md", status: "accepted", targetStatus: "draft" },
    ],
    loadBearing: ["warehouse/HUB-001.md"],
    orphans: [...orphanPlants, ...conventionOrphans],
    conventionOrphans,
    contradiction: {
      a: { path: "warehouse/CONTRA-A.md", quote: quoteReceivingA },
      b: { path: "warehouse/CONTRA-B.md", quote: quoteReceivingB },
    },
    agreeing: {
      a: { path: "warehouse/AGREE-A.md", quote: quoteLoading },
      b: { path: "warehouse/AGREE-B.md", quote: quoteLoading },
    },
    previousReport: reportRelPath,
  };
}

// The module runs both as an import and as a CLI — the build only when executed.
if (process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("scripts/lib/kb-fixture.mjs")) {
  const [dirArg, ...rest] = process.argv.slice(2);
  let documents = 40;
  const flag = rest.indexOf("--documents");
  if (flag !== -1 && rest[flag + 1]) documents = Number(rest[flag + 1]);
  if (!dirArg || !Number.isFinite(documents) || documents < 1) {
    process.stdout.write(
      Buffer.from(
        "usage: node skills/kb-index/scripts/lib/kb-fixture.mjs <dir> [--documents N]\n" +
          "  builds the messy corpus inside <dir> and prints the answer key as JSON\n",
        "utf8",
      ),
    );
    process.exit(2);
  }
  process.stdout.write(Buffer.from(`${JSON.stringify(buildCorpus(dirArg, { documents }))}\n`, "utf8"));
}
