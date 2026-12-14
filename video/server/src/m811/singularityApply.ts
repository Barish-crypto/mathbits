/**
 * Singularity Real — apply a wave plan and leave reviewable diffs.
 *
 * Plan-only loops are useless for review. This module:
 *  1. Maps targets → concrete bounded patches
 *  2. Applies only patches not yet in applied_patches.json
 *  3. Writes wave_diffs/<id>.patch + .md + latest_apply.json
 *  4. Skips when fingerprint matches last apply (no spam)
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { SingularityTargetId, WavePlan } from "./singularityEngine.js";
import { loadSingularityConfig, persistWavePlan, planNextWave } from "./singularityEngine.js";
import {
  loadRecursionState,
  recursiveProposedFiles,
  runRecursiveAgentImproveWaveAsync,
  type ModelAssistMeta,
} from "./recursiveAgentImprove.js";
import {
  currentBranch,
  loadBranchState,
  recordBranchWaveOutcome,
} from "./recursionBranches.js";
import { DEFAULT_CODER_MODEL, QUALITY_LLAMACPP_AGENT_MODEL } from "./hermesOllamaAssist.js";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const VIDEO_ROOT = path.resolve(MODULE_DIR, "../../..");
const DEFAULT_SINGULARITY_DIR = path.join(VIDEO_ROOT, ".evolution", "singularity");
const REPO_ROOT = path.resolve(VIDEO_ROOT, "..");

export interface WaveApplyResult {
  ts: string;
  planTs: string;
  status: "APPLIED" | "SKIPPED" | "DISARMED" | "IDLE";
  targets: SingularityTargetId[];
  patchIds: string[];
  filesChanged: string[];
  proposedFiles: string[];
  diffPath: string | null;
  reviewPath: string | null;
  latestApplyPath: string;
  summary: string;
  fingerprint: string;
  honestLabel: string;
  /** Hermes+Ollama model assist status (honest when unavailable). */
  modelAssist?: ModelAssistMeta;
  intelligenceMode?: "model" | "rails_fallback" | "none" | "catalog";
  /** Multi-branch recursion cursor advance receipt. */
  branch?: {
    id: number;
    previous: string;
    next: string;
    advanced: boolean;
    reason: string;
    advances: number;
  };
}

interface PatchDef {
  id: string;
  target: SingularityTargetId;
  files: string[]; // paths relative to video/
  description: string;
  /** Return true if a file was modified. */
  apply: (videoRoot: string) => boolean;
}

interface AppliedLedger {
  patchIds: string[];
  lastFingerprint?: string;
  updatedAt?: string;
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function writeJson(filePath: string, value: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function appendJsonl(filePath: string, row: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.appendFileSync(filePath, `${JSON.stringify(row)}\n`, "utf8");
}

function ensureContains(filePath: string, needle: string, insert: string): boolean {
  const raw = fs.readFileSync(filePath, "utf8");
  if (raw.includes(needle)) return false;
  fs.writeFileSync(filePath, `${raw.trimEnd()}\n${insert}\n`, "utf8");
  return true;
}

function normalizeNewlines(s: string): string {
  return s.replace(/\r\n/g, "\n");
}

function replaceOnce(filePath: string, find: string, replace: string): boolean {
  const raw = fs.readFileSync(filePath, "utf8");
  const norm = normalizeNewlines(raw);
  const findN = normalizeNewlines(find);
  const replaceN = normalizeNewlines(replace);
  if (!norm.includes(findN) || norm.includes(replaceN)) return false;
  const next = norm.replace(findN, replaceN);
  // Preserve CRLF if the file originally used it
  const out = raw.includes("\r\n") ? next.replace(/\n/g, "\r\n") : next;
  fs.writeFileSync(filePath, out, "utf8");
  return true;
}

/** Files each target may touch — shown on plan before apply. */
export const TARGET_PROPOSED_FILES: Record<SingularityTargetId, string[]> = {
  revenue_mode_1_plus_3: ["server/src/m811/revenueMode.ts", "server/src/m811/revenueMode.test.ts"],
  agent_suite_reliability: [
    "server/src/agents/selfImproveRails.ts",
    "server/src/m811/agentIntegration.ts",
    "server/src/agents/scriptwriter.ts",
    "server/src/agents/videoGenerator.ts",
  ],
  skill_15_docs_registry: [".evolution/singularity/README.md"],
  cost_control_grok_off: ["server/src/m811/grokVisionQa.ts"],
  viral_visual_atoms_engage: [
    "server/src/m89/viralVisualAtoms.py",
    "server/src/m89/viralMotionRenderer.py",
    "server/src/m89/viralMotionBridge.ts",
  ],
  tiktok_publish_reliability: [
    "server/src/m811/tiktokAutoPublisher.ts",
    "server/src/m811/tiktokAutoPublisher.test.ts",
    "server/src/m811/tiktokOauthCli.ts",
  ],
  viral_formats_myth_quiz_number: ["server/src/m87/curatedStemRegistry.ts"],
  free_local_qa_layout: ["server/src/m811/unifiedContentVerifier.ts"],
};

const PATCH_CATALOG: PatchDef[] = [
  {
    id: "rev-caption-review-hint-v1",
    target: "revenue_mode_1_plus_3",
    files: ["server/src/m811/revenueMode.ts"],
    description: "Add reviewHint on FunnelCaptionPack when product URL missing (honest funnel)",
    apply: (videoRoot) => {
      const fp = path.join(videoRoot, "server/src/m811/revenueMode.ts");
      const iface = replaceOnce(
        fp,
        `export interface FunnelCaptionPack {
  enabled: boolean;
  productConfigured: boolean;
  productName: string;
  productUrl: string;
  ctaLine: string;
  bioHint: string;
  trackingUrl: string | null;
  captionSuffix: string;
  hashtags: string[];
}`,
        `export interface FunnelCaptionPack {
  enabled: boolean;
  productConfigured: boolean;
  productName: string;
  productUrl: string;
  ctaLine: string;
  bioHint: string;
  trackingUrl: string | null;
  captionSuffix: string;
  hashtags: string[];
  /** Honest operator hint for review / Singularity apply waves */
  reviewHint?: string | null;
}`
      );
      const ret = replaceOnce(
        fp,
        `    return {
      enabled,
      productConfigured,
      productName: cfg.funnel.productName,
      productUrl,
      ctaLine,
      bioHint,
      trackingUrl,
      captionSuffix,
      hashtags,
    };`,
        `    const reviewHint = !enabled
      ? null
      : productConfigured
        ? null
        : "Product URL missing — set M811_FUNNEL_PRODUCT_URL (Singularity revenue wave)";
    return {
      enabled,
      productConfigured,
      productName: cfg.funnel.productName,
      productUrl,
      ctaLine,
      bioHint,
      trackingUrl,
      captionSuffix,
      hashtags,
      reviewHint,
    };`
      );
      return iface || ret;
    },
  },
  {
    id: "agent-suite-order-export-v1",
    target: "agent_suite_reliability",
    files: ["server/src/m811/agentIntegration.ts"],
    description: "Export CREATE_SUITE_AGENT_ORDER for recursive harden / review contract",
    apply: (videoRoot) => {
      const fp = path.join(videoRoot, "server/src/m811/agentIntegration.ts");
      if (fs.readFileSync(fp, "utf8").includes("CREATE_SUITE_AGENT_ORDER")) return false;
      return ensureContains(
        fp,
        "CREATE_SUITE_AGENT_ORDER",
        `
/** Canonical CREATE suite order — Singularity agent_suite_reliability contract */
export const CREATE_SUITE_AGENT_ORDER = [
  "ManagerAgent",
  "TrendHunterAgent",
  "ResearchAgent",
  "ScriptwriterAgent",
  "StoryboardAgent",
  "VisualGeneratorAgent",
  "QAInspectorAgent",
  "VideoGeneratorAgent",
  "GrowthOptimizerAgent",
] as const;
`
      );
    },
  },
  {
    id: "skill15-readme-apply-docs-v1",
    target: "skill_15_docs_registry",
    files: [".evolution/singularity/README.md"],
    description: "Document plan→apply + wave_diffs review path in singularity README",
    apply: (videoRoot) => {
      const fp = path.join(videoRoot, ".evolution/singularity/README.md");
      const raw = fs.readFileSync(fp, "utf8");
      if (raw.includes("wave_diffs/")) return false;
      const block = `

## Apply + review

- CLI: \`npx tsx src/m811/singularityCli.ts apply\` (or \`plan-apply\`)
- Loop runs **plan → apply** (not plan-only)
- Review artifacts: \`wave_diffs/<id>.md\` + \`.patch\`, \`latest_apply.json\`
- \`filesChanged\` lists every source file touched — use that for code review
`;
      fs.writeFileSync(fp, `${raw.trimEnd()}\n${block}\n`, "utf8");
      return true;
    },
  },
  {
    id: "cost-grok-off-marker-v1",
    target: "cost_control_grok_off",
    files: ["server/src/m811/grokVisionQa.ts"],
    description: "Add SINGULARITY_PAID_GROK_DEFAULT_OFF marker comment for cost rail audit",
    apply: (videoRoot) => {
      const fp = path.join(videoRoot, "server/src/m811/grokVisionQa.ts");
      const raw = fs.readFileSync(fp, "utf8");
      if (raw.includes("SINGULARITY_PAID_GROK_DEFAULT_OFF")) return false;
      const marker =
        "\n/** SINGULARITY_PAID_GROK_DEFAULT_OFF — paid Grok stays off unless M811_XAI_VISION_PAID=1 */\n";
      fs.writeFileSync(fp, `${marker}${raw}`, "utf8");
      return true;
    },
  },
  {
    id: "viral-atoms-wave-marker-v1",
    target: "viral_visual_atoms_engage",
    files: ["server/src/m89/viralVisualAtoms.py"],
    description: "Mark Viral Visual Atoms module for Singularity engage harden waves",
    apply: (videoRoot) => {
      const fp = path.join(videoRoot, "server/src/m89/viralVisualAtoms.py");
      const raw = fs.readFileSync(fp, "utf8");
      if (raw.includes("SINGULARITY_VIRAL_ATOMS_ENGAGE")) return false;
      fs.writeFileSync(
        fp,
        `${raw.trimEnd()}\n\n# SINGULARITY_VIRAL_ATOMS_ENGAGE — generate→slice→animate harden target\n`,
        "utf8"
      );
      return true;
    },
  },
  {
    id: "qa-layout-truncation-marker-v1",
    target: "free_local_qa_layout",
    files: ["server/src/m811/unifiedContentVerifier.ts"],
    description: "Mark local layout truncation path for free QA harden waves",
    apply: (videoRoot) => {
      const fp = path.join(videoRoot, "server/src/m811/unifiedContentVerifier.ts");
      const raw = fs.readFileSync(fp, "utf8");
      if (raw.includes("SINGULARITY_FREE_LOCAL_QA_LAYOUT")) return false;
      const needle = "Visual Frame QA: Render-time text truncation detected";
      if (!raw.includes(needle)) return false;
      return replaceOnce(
        fp,
        needle,
        "Visual Frame QA: Render-time text truncation detected /* SINGULARITY_FREE_LOCAL_QA_LAYOUT */"
      );
    },
  },
  {
    id: "viral-formats-registry-marker-v1",
    target: "viral_formats_myth_quiz_number",
    files: ["server/src/m87/curatedStemRegistry.ts"],
    description: "Mark curated STEM registry for myth/quiz/number balance waves",
    apply: (videoRoot) => {
      const fp = path.join(videoRoot, "server/src/m87/curatedStemRegistry.ts");
      if (!fs.existsSync(fp)) return false;
      const raw = fs.readFileSync(fp, "utf8");
      if (raw.includes("SINGULARITY_VIRAL_FORMATS")) return false;
      fs.writeFileSync(
        fp,
        `/** SINGULARITY_VIRAL_FORMATS — myth_vs_fact / quiz_reveal / surprising_number balance */\n${raw}`,
        "utf8"
      );
      return true;
    },
  },
];

export function proposedFilesForTargets(targets: SingularityTargetId[]): string[] {
  const out = new Set<string>();
  for (const t of targets) {
    if (t === "agent_suite_reliability") {
      // The reliability wave reviews the full Singularity code surface:
      // recursive agent files plus the viral-visual, TikTok-publish and
      // revenue surfaces those agents drive.
      for (const f of recursiveProposedFiles()) out.add(f);
      for (const extra of [
        "viral_visual_atoms_engage",
        "tiktok_publish_reliability",
        "revenue_mode_1_plus_3",
      ] as SingularityTargetId[]) {
        for (const f of TARGET_PROPOSED_FILES[extra] || []) out.add(f);
      }
      continue;
    }
    for (const f of TARGET_PROPOSED_FILES[t] || []) out.add(f);
  }
  return [...out];
}

export function planFingerprint(plan: WavePlan, singularityDir?: string): string {
  const recursion = loadRecursionState(singularityDir);
  const key = {
    targets: plan.selectedTargets,
    evidence: plan.evidence
      .filter((e) => plan.selectedTargets.includes(e.target))
      .map((e) => e.id)
      .sort(),
    proposedChange: plan.proposedChange,
    // Recursive baseline must advance every wave — include cursor/generation
    recursionCursor: recursion.cursor,
    recursionGeneration: recursion.generation,
    recursionWaves: recursion.waves,
  };
  return createHash("sha256").update(JSON.stringify(key)).digest("hex").slice(0, 16);
}

function loadLedger(singularityDir: string): AppliedLedger {
  return readJson<AppliedLedger>(path.join(singularityDir, "applied_patches.json"), { patchIds: [] });
}

function saveLedger(singularityDir: string, ledger: AppliedLedger): void {
  writeJson(path.join(singularityDir, "applied_patches.json"), ledger);
}

function gitDiffForFiles(relFiles: string[]): string {
  if (relFiles.length === 0) return "";
  const absArgs = relFiles.map((f) => path.join("video", f).replace(/\\/g, "/"));
  try {
    return execFileSync("git", ["diff", "--", ...absArgs], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      maxBuffer: 4 * 1024 * 1024,
    });
  } catch (err) {
    const e = err as { stdout?: string; message?: string };
    return e.stdout || `diff-error: ${e.message || String(err)}`;
  }
}

function writeReviewArtifacts(params: {
  singularityDir: string;
  id: string;
  result: Omit<WaveApplyResult, "diffPath" | "reviewPath" | "latestApplyPath">;
  diffText: string;
}): { diffPath: string; reviewPath: string; latestApplyPath: string } {
  const dir = path.join(params.singularityDir, "wave_diffs");
  fs.mkdirSync(dir, { recursive: true });
  const diffPath = path.join(dir, `${params.id}.patch`);
  const reviewPath = path.join(dir, `${params.id}.md`);
  const latestApplyPath = path.join(params.singularityDir, "latest_apply.json");

  fs.writeFileSync(diffPath, params.diffText || "(no textual diff — see filesChanged)\n", "utf8");

  const ma = params.result.modelAssist;
  const md = [
    `# Singularity wave apply \`${params.id}\``,
    "",
    `- **status:** ${params.result.status}`,
    `- **ts:** ${params.result.ts}`,
    `- **planTs:** ${params.result.planTs}`,
    `- **targets:** ${params.result.targets.join(", ") || "(none)"}`,
    `- **patchIds:** ${params.result.patchIds.join(", ") || "(none)"}`,
    `- **fingerprint:** ${params.result.fingerprint}`,
    `- **intelligenceMode:** ${params.result.intelligenceMode || "n/a"}`,
    ...(ma
      ? [
          `- **modelAssist.status:** ${ma.status}`,
          `- **modelAssist.model:** ${ma.model || "(none)"}`,
          `- **modelAssist.provider:** ${ma.provider || "(none)"}`,
          `- **modelAssist.patches:** ${ma.patchesApplied}/${ma.patchesProposed}`,
          `- **modelAssist.detail:** ${ma.detail}`,
          ...(ma.pullHint ? [`- **pullHint:** \`${ma.pullHint}\``] : []),
        ]
      : []),
    "",
    "## Summary",
    params.result.summary,
    "",
    "## Files changed (review these)",
    ...(params.result.filesChanged.length
      ? params.result.filesChanged.map((f) => `- \`video/${f}\``)
      : ["- (none)"]),
    "",
    "## Proposed files (plan)",
    ...(params.result.proposedFiles.length
      ? params.result.proposedFiles.map((f) => `- \`video/${f}\``)
      : ["- (none)"]),
    "",
    "## Diff",
    "See sibling `.patch` file.",
    "",
  ].join("\n");
  fs.writeFileSync(reviewPath, md, "utf8");

  const full: WaveApplyResult = {
    ...params.result,
    diffPath,
    reviewPath,
    latestApplyPath,
  };
  writeJson(latestApplyPath, full);
  fs.writeFileSync(path.join(dir, "LATEST_REVIEW.md"), md, "utf8");

  return { diffPath, reviewPath, latestApplyPath };
}

/**
 * Apply pending patches for the given plan. Skips when disarmed, idle, or duplicate fingerprint.
 */
export async function applyWavePlan(
  plan: WavePlan,
  params?: { singularityDir?: string; videoRoot?: string }
): Promise<WaveApplyResult> {
  const singularityDir = params?.singularityDir || DEFAULT_SINGULARITY_DIR;
  const videoRoot = params?.videoRoot || VIDEO_ROOT;
  const ts = new Date().toISOString();
  const fingerprint = planFingerprint(plan, singularityDir);
  const proposedFiles = proposedFilesForTargets(plan.selectedTargets);
  const cfg = loadSingularityConfig(singularityDir);
  const latestApplyPath = path.join(singularityDir, "latest_apply.json");
  const wantsRecursive = plan.selectedTargets.includes("agent_suite_reliability");

  const base = {
    ts,
    planTs: plan.ts,
    targets: plan.selectedTargets,
    patchIds: [] as string[],
    filesChanged: [] as string[],
    proposedFiles,
    fingerprint,
    honestLabel: plan.honestLabel || cfg.honestLabel,
  };

  if (!plan.armed || !cfg.armed) {
    const result = {
      ...base,
      status: "DISARMED" as const,
      summary: "Singularity disarmed — apply skipped (kill switch)",
      intelligenceMode: "none" as const,
    };
    const paths = writeReviewArtifacts({
      singularityDir,
      id: `disarmed-${ts.replace(/[:.]/g, "-")}`,
      result,
      diffText: "",
    });
    appendJsonl(path.join(singularityDir, "waves.jsonl"), {
      ts,
      status: "DISARMED",
      summary: result.summary,
      fingerprint,
    });
    return { ...result, ...paths };
  }

  if (!plan.selectedTarget || plan.selectedTargets.length === 0) {
    const result = {
      ...base,
      status: "IDLE" as const,
      summary: "No selected targets — idle apply",
      intelligenceMode: "none" as const,
    };
    const paths = writeReviewArtifacts({
      singularityDir,
      id: `idle-${ts.replace(/[:.]/g, "-")}`,
      result,
      diffText: "",
    });
    appendJsonl(path.join(singularityDir, "waves.jsonl"), {
      ts,
      status: "IDLE_APPLY",
      summary: result.summary,
      fingerprint,
    });
    return { ...result, ...paths };
  }

  const filesChanged = new Set<string>();
  const patchIds: string[] = [];
  const notes: string[] = [];
  let modelAssist: ModelAssistMeta | undefined;
  let intelligenceMode: WaveApplyResult["intelligenceMode"] = "catalog";

  // ── Baseline: Hermes+Ollama recursive agent self-improve ──
  if (wantsRecursive) {
    const hermesCfg = cfg.hermes || {};
    const rec = await runRecursiveAgentImproveWaveAsync({
      singularityDir,
      videoRoot,
      agentsPerWave: cfg.improvementsPerWave || 4,
      hermes: {
        model: hermesCfg.model || cfg.ollamaModel || DEFAULT_CODER_MODEL,
        fallbackModel: hermesCfg.fallbackModel,
        preferCli: hermesCfg.preferCli === true,
        home: hermesCfg.home,
      },
      allowRailsFallback: hermesCfg.allowRailsFallback !== false,
    });
    modelAssist = rec.modelAssist;
    intelligenceMode = rec.intelligenceMode;
    if (rec.status === "IMPROVED" || rec.status === "RAILS_FALLBACK") {
      patchIds.push(
        rec.intelligenceMode === "model"
          ? `recursive-model-gen-${rec.generation}`
          : `recursive-rails-gen-${rec.generation}`
      );
      notes.push(rec.summary);
      for (const f of rec.filesChanged) filesChanged.add(f);
      for (const rail of rec.promotedRails.slice(0, 6)) notes.push(rail);
    } else {
      notes.push(`recursive: ${rec.summary}`);
      // Still surface honest model status in review even when no files changed
      if (rec.modelAssist.status !== "SKIPPED") {
        patchIds.push(`recursive-${rec.modelAssist.status}`);
      }
    }
  }

  // Secondary: bounded catalog patches for non-agent targets (still reviewable)
  const ledger = loadLedger(singularityDir);
  const pending = PATCH_CATALOG.filter(
    (p) =>
      plan.selectedTargets.includes(p.target) &&
      p.target !== "agent_suite_reliability" &&
      !ledger.patchIds.includes(p.id)
  );

  for (const patch of pending) {
    try {
      const changed = patch.apply(videoRoot);
      ledger.patchIds.push(patch.id);
      if (changed) {
        patchIds.push(patch.id);
        notes.push(`${patch.id}: ${patch.description}`);
        for (const f of patch.files) filesChanged.add(f);
        if (intelligenceMode === "catalog" || !wantsRecursive) intelligenceMode = "catalog";
      } else {
        notes.push(`${patch.id}: already present`);
      }
    } catch (err) {
      notes.push(`${patch.id}: ERROR ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  ledger.lastFingerprint = fingerprint;
  ledger.updatedAt = ts;
  saveLedger(singularityDir, ledger);

  const finalFiles = [...filesChanged];
  const diffText = gitDiffForFiles(finalFiles);
  const id = `wave-${ts.replace(/[:.]/g, "-")}-${fingerprint}`;
  const status =
    finalFiles.length > 0 || patchIds.some((p) => p.startsWith("recursive-")) ? "APPLIED" : "SKIPPED";

  // Multi-branch recursion: success OR enough NOOPs → advance to next branch
  const branchBefore = currentBranch(loadBranchState(singularityDir));
  const branchAdvance = recordBranchWaveOutcome(
    {
      improved: status === "APPLIED" && finalFiles.length > 0,
      noop: status === "SKIPPED" || finalFiles.length === 0,
      detail: notes.slice(0, 3).join(" | "),
    },
    singularityDir
  );
  notes.push(
    branchAdvance.advanced
      ? `branch: ${branchAdvance.previous.id} → ${branchAdvance.next.id} (${branchAdvance.reason})`
      : `branch: stay ${branchBefore.id} (${branchAdvance.reason})`
  );

  const result = {
    ...base,
    fingerprint: planFingerprint(plan, singularityDir), // refresh after recursion advanced
    status: status as "APPLIED" | "SKIPPED",
    patchIds,
    filesChanged: finalFiles,
    summary:
      status === "APPLIED"
        ? notes.join(" | ")
        : `No code mutations this wave: ${notes.join(" | ") || "idle"}`,
    modelAssist,
    intelligenceMode,
    branch: {
      id: branchAdvance.state.branchCursor,
      previous: branchAdvance.previous.id,
      next: branchAdvance.next.id,
      advanced: branchAdvance.advanced,
      reason: branchAdvance.reason,
      advances: branchAdvance.state.advances,
    },
  };

  const paths = writeReviewArtifacts({
    singularityDir,
    id,
    result: { ...result, filesChanged: finalFiles },
    diffText,
  });
  appendJsonl(path.join(singularityDir, "waves.jsonl"), {
    ts,
    status: result.status,
    summary: result.summary,
    fingerprint: result.fingerprint,
    targets: plan.selectedTargets,
    patchIds,
    filesChanged: finalFiles,
    reviewPath: paths.reviewPath,
    diffPath: paths.diffPath,
    baseline: wantsRecursive ? "hermes-ollama-recursive" : "catalog",
    modelAssist: modelAssist || null,
    intelligenceMode,
    branch: result.branch,
    qualityNote: `Loop Ollama bridge may use qwen3.8:27b (user quality) or ${DEFAULT_CODER_MODEL}; Hermes UI llama.cpp ${QUALITY_LLAMACPP_AGENT_MODEL} is separate (:18434, auth-gated)`,
  });

  return { ...result, filesChanged: finalFiles, ...paths };
}

/** Plan then apply — used by CLI and loop. */
export async function planAndApply(params?: {
  singularityDir?: string;
  revenueDataDir?: string;
  videoRoot?: string;
}): Promise<{ plan: WavePlan; apply: WaveApplyResult }> {
  const singularityDir = params?.singularityDir || DEFAULT_SINGULARITY_DIR;
  const plan = planNextWave(params);
  // Attach proposed files into persisted plan for review-before-apply visibility
  const withFiles = {
    ...plan,
    proposedFiles: proposedFilesForTargets(plan.selectedTargets),
  } as WavePlan & { proposedFiles: string[] };
  persistWavePlan(withFiles, singularityDir);
  const apply = await applyWavePlan(withFiles, {
    singularityDir,
    videoRoot: params?.videoRoot,
  });
  return { plan: withFiles, apply };
}
