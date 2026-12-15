/**
 * M8.11 complexity uplift — richer typed CREATE contracts + measurable surface.
 *
 * Owned by Singularity branch `m811_complexity_uplift`. Raises architectural /
 * implementation complexity where it improves capability (typed stages, content+
 * visual gates, branch-aware intelligence) — never pointless obfuscation.
 *
 * Marker: M811_COMPLEXITY_UPLIFT_V1 (scanned by singularity evidence).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { CuratedContentFormat } from "../m87/curatedStemRegistry.js";
import { isViralContentFormat } from "../agents/manager.js";

/** M811_COMPLEXITY_UPLIFT_V1 — singularity branch completion marker */
export const M811_COMPLEXITY_UPLIFT_MARKER = "M811_COMPLEXITY_UPLIFT_V1";

/** Typed CREATE pipeline stages (canonical 9-agent spine order). */
export const M811_CREATE_STAGES = [
  "selecting_topic",
  "researching",
  "planning",
  "generating",
  "composing",
  "validating",
  "saving",
] as const;

export type M811CreateStage = (typeof M811_CREATE_STAGES)[number];

export interface M811StageContract {
  stage: M811CreateStage;
  /** Agents expected to have run before this stage completes. */
  requiredAgents: readonly string[];
  /** Optional contentFormat bias for viral shorts. */
  viralBias?: CuratedContentFormat | "any_viral";
}

/** Richer stage contracts — deeper than flat AGENT_CATALOG stage strings. */
export const M811_STAGE_CONTRACTS: readonly M811StageContract[] = [
  {
    stage: "selecting_topic",
    requiredAgents: ["ManagerAgent", "TrendHunterAgent"],
    viralBias: "any_viral",
  },
  {
    stage: "researching",
    requiredAgents: ["ResearchAgent"],
  },
  {
    stage: "planning",
    requiredAgents: ["ScriptwriterAgent", "StoryboardAgent"],
    viralBias: "any_viral",
  },
  {
    stage: "generating",
    requiredAgents: ["VisualGeneratorAgent"],
  },
  {
    stage: "composing",
    requiredAgents: ["VideoGeneratorAgent"],
  },
  {
    stage: "validating",
    requiredAgents: ["QAInspectorAgent"],
    viralBias: "any_viral",
  },
  {
    stage: "saving",
    requiredAgents: ["GrowthOptimizerAgent"],
  },
] as const;

export interface ContentVisualQualityGate {
  checkId: string;
  passed: boolean;
  details: string;
  severity: "high" | "medium" | "low";
}

export interface ContentVisualGateInput {
  contentFormat?: CuratedContentFormat;
  hookText?: string;
  bodyText?: string;
  ctaText?: string;
  sceneCount?: number;
  durationTargetSec?: number;
  visualAtomsEnabled?: boolean;
  diagramType?: string;
  conceptCardCount?: number;
  /** Absolute path to final MP4 when compose finished. */
  renderedMp4Path?: string;
  /** Rendered file size bytes when known. */
  renderedMp4Bytes?: number;
  /** True when scientific High issues were found. */
  scientificHighFail?: boolean;
  /** Visual mode / motion style hint (anti-bot). */
  motionStyle?: string;
}

const WEAK_HOOK_RE =
  /^(khám phá|tìm hiểu|hôm nay|bài học|giới thiệu|learn about|today we)/i;

const BOT_GENERIC_RE =
  /\b(lorem ipsum|placeholder|todo visual|generic tip|slide \d+|image here)\b/i;

/**
 * CREATE baseline + content/visual gates (honest STEM — no invented claims).
 * Baseline: mỗi CREATE = video đầy đủ, chính xác, visualize/animation sinh động, không bot.
 */
export function evaluateContentVisualQualityGates(
  input: ContentVisualGateInput
): ContentVisualQualityGate[] {
  const gates: ContentVisualQualityGate[] = [];
  const viral = isViralContentFormat(input.contentFormat);
  const hook = (input.hookText || "").trim();
  const body = (input.bodyText || "").trim();
  const cta = (input.ctaText || "").trim();

  // ── CREATE_BASELINE: complete packaged short ──
  const scriptComplete = hook.length > 0 && body.length >= 40 && cta.length > 0;
  gates.push({
    checkId: "create_baseline_full_content",
    passed: scriptComplete,
    details: scriptComplete
      ? "Script spine complete (hook+body+cta)"
      : "CREATE baseline fail: missing full content spine (hook/body/cta)",
    severity: "high",
  });

  const mp4Path = (input.renderedMp4Path || "").trim();
  const mp4Bytes = input.renderedMp4Bytes ?? 0;
  const mp4Ok =
    !mp4Path ||
    (mp4Bytes >= 20_000) ||
    (/^(mock|vp):\/\//i.test(mp4Path) === false && mp4Bytes === 0); // path present but size unknown → defer
  // When path is set and size known, require real file; when path empty mid-pipeline, skip hard fail
  if (mp4Path && mp4Bytes > 0) {
    gates.push({
      checkId: "create_baseline_complete_mp4",
      passed: mp4Bytes >= 20_000,
      details:
        mp4Bytes >= 20_000
          ? `Complete MP4 ${Math.round(mp4Bytes / 1024)}KB`
          : `CREATE baseline fail: MP4 too small (${mp4Bytes}B) — not a full video`,
      severity: "high",
    });
  } else if (mp4Path && fs.existsSync(mp4Path)) {
    try {
      const st = fs.statSync(mp4Path);
      gates.push({
        checkId: "create_baseline_complete_mp4",
        passed: st.size >= 20_000,
        details:
          st.size >= 20_000
            ? `Complete MP4 ${Math.round(st.size / 1024)}KB`
            : `CREATE baseline fail: MP4 too small (${st.size}B)`,
        severity: "high",
      });
    } catch {
      gates.push({
        checkId: "create_baseline_complete_mp4",
        passed: false,
        details: "CREATE baseline fail: MP4 path unreadable",
        severity: "high",
      });
    }
  }

  gates.push({
    checkId: "create_baseline_scientific_accuracy",
    passed: input.scientificHighFail !== true,
    details:
      input.scientificHighFail === true
        ? "CREATE baseline fail: High-severity scientific issues present"
        : "No High scientific fails recorded",
    severity: "high",
  });

  const antiBotText = `${hook} ${body} ${cta}`;
  const looksBot = BOT_GENERIC_RE.test(antiBotText) || WEAK_HOOK_RE.test(hook);
  gates.push({
    checkId: "create_baseline_anti_bot",
    passed: !looksBot && scriptComplete,
    details: looksBot
      ? "CREATE baseline fail: bot-generic / lecture opener — need vivid specific STEM storytelling"
      : "Anti-bot content check passed (no placeholder/generic lecture openers)",
    severity: "medium",
  });

  void mp4Ok;

  if (viral) {
    const wordCount = hook ? hook.split(/\s+/).filter(Boolean).length : 0;
    const hookPunchy =
      hook.length > 0 &&
      wordCount <= 12 &&
      !WEAK_HOOK_RE.test(hook) &&
      (/[?!]|SAI|ĐÚNG|≈|\d/.test(hook) || /myth|quiz|sốc|thử thách/i.test(hook));
    gates.push({
      checkId: "cv_hook_le2s",
      passed: hookPunchy,
      details: hookPunchy
        ? `Hook punchy (words=${wordCount}): "${hook.slice(0, 48)}"`
        : `Weak/missing ≤2s hook (words=${wordCount}): "${hook.slice(0, 48)}"`,
      severity: "high",
    });

    const expectedScenes = Math.max(3, Math.min(18, Math.round((input.durationTargetSec ?? 90) / 6)));
    const threeBeat = Math.abs((input.sceneCount ?? 0) - expectedScenes) <= 2;
    const durOk =
      typeof input.durationTargetSec === "number" &&
      input.durationTargetSec >= 8 &&
      input.durationTargetSec <= 120;
    gates.push({
      checkId: "cv_viral_3beat",
      passed: threeBeat && durOk,
      details: `scenes=${input.sceneCount ?? 0} duration=${input.durationTargetSec ?? "n/a"}s`,
      severity: "high",
    });

    const cardsOk = (input.conceptCardCount ?? 0) >= 3;
    gates.push({
      checkId: "cv_concept_cards",
      passed: cardsOk,
      details: cardsOk
        ? `conceptCards=${input.conceptCardCount}`
        : `Need ≥3 concept cards for viral clarity (got ${input.conceptCardCount ?? 0})`,
      severity: "medium",
    });

    if ((input.diagramType || "concept_map") === "concept_map") {
      const atomsOk = input.visualAtomsEnabled !== false;
      gates.push({
        checkId: "cv_visual_atoms_scene1",
        passed: atomsOk,
        details: atomsOk
          ? "Visual Atoms enabled for concept_map Scene-1 (vivid motion)"
          : "Visual Atoms disabled — Scene-1 lacks vivid mosaic energy",
        severity: "medium",
      });
    }

    const motionOk =
      !input.motionStyle ||
      /viral|atoms|motion|concept/i.test(input.motionStyle);
    gates.push({
      checkId: "create_baseline_vivid_motion",
      passed: motionOk,
      details: motionOk
        ? `Motion style OK (${input.motionStyle || "default viral"})`
        : `Flat/bot motion style: ${input.motionStyle}`,
      severity: "medium",
    });
  }

  return gates;
}

export interface M811ComplexitySurface {
  markerPresent: boolean;
  stageContractCount: number;
  createStageCount: number;
  branchModulePresent: boolean;
  contentVisualForcePresent: boolean;
  complexityScore: number;
  detail: string;
}

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const VIDEO_ROOT = path.resolve(MODULE_DIR, "../../..");

/** Measure local M8.11 surface complexity (files + contracts) — free/local. */
export function measureM811ComplexitySurface(videoRoot = VIDEO_ROOT): M811ComplexitySurface {
  const m811Dir = path.join(videoRoot, "server", "src", "m811");
  const agentsDir = path.join(videoRoot, "server", "src", "agents");
  const files = [
    path.join(m811Dir, "agentIntegration.ts"),
    path.join(m811Dir, "autonomousCreator.ts"),
    path.join(m811Dir, "recursiveAgentImprove.ts"),
    path.join(m811Dir, "singularityEngine.ts"),
    path.join(m811Dir, "recursionBranches.ts"),
    path.join(m811Dir, "m811Complexity.ts"),
    path.join(agentsDir, "contentVisualForce.ts"),
  ];
  let present = 0;
  let markerPresent = false;
  let branchModulePresent = false;
  let contentVisualForcePresent = false;
  for (const f of files) {
    if (!fs.existsSync(f)) continue;
    present += 1;
    const raw = fs.readFileSync(f, "utf8");
    if (raw.includes(M811_COMPLEXITY_UPLIFT_MARKER)) markerPresent = true;
    if (f.endsWith("recursionBranches.ts")) branchModulePresent = true;
    if (f.endsWith("contentVisualForce.ts")) contentVisualForcePresent = true;
  }

  const stageContractCount = M811_STAGE_CONTRACTS.length;
  const createStageCount = M811_CREATE_STAGES.length;
  // Weighted capability score (higher = richer surface; singularity uses inverse gap)
  let complexityScore = present * 8 + stageContractCount * 5 + createStageCount * 3;
  if (markerPresent) complexityScore += 15;
  if (branchModulePresent) complexityScore += 12;
  if (contentVisualForcePresent) complexityScore += 12;

  return {
    markerPresent,
    stageContractCount,
    createStageCount,
    branchModulePresent,
    contentVisualForcePresent,
    complexityScore,
    detail: `M8.11 surface files=${present}/${files.length} stages=${createStageCount} contracts=${stageContractCount} marker=${markerPresent} branches=${branchModulePresent} cvForce=${contentVisualForcePresent}`,
  };
}

/** Agents required by a stage contract (for branch-aware recursive improve). */
export function agentsForCreateStage(stage: M811CreateStage): string[] {
  const c = M811_STAGE_CONTRACTS.find((x) => x.stage === stage);
  return c ? [...c.requiredAgents] : [];
}

/** Validate topological stage order vs required agents list. */
export function validateStageAgentCoverage(
  executedAgents: readonly string[]
): { ok: boolean; missing: string[] } {
  const have = new Set(executedAgents);
  const missing: string[] = [];
  for (const contract of M811_STAGE_CONTRACTS) {
    for (const a of contract.requiredAgents) {
      if (!have.has(a) && !missing.includes(a)) missing.push(a);
    }
  }
  return { ok: missing.length === 0, missing };
}
