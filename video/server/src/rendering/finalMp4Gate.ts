/**
 * Final MP4 quality gate (M15.1) — file existence alone is never success.
 * Structural checks shared via evaluateSharedFfprobeGate; then visual/stock signals.
 */
import { evaluateSharedFfprobeGate } from "./sharedFfprobeGate.js";

export interface FinalMp4GateInput {
  videoPath: string;
  visualScore?: number;
  visualPassed?: boolean;
  stockCount?: number;
  svgCount?: number;
  solidFallbackCount?: number;
  sceneCount?: number;
  failReasons?: string[];
  minDurationSec?: number;
  maxDurationSec?: number;
  /** User-requested duration (M15.4). When set, |actual − target| must be ≤ toleranceSec. */
  targetDurationSec?: number;
  durationToleranceSec?: number;
}

export interface FinalMp4GateResult {
  passed: boolean;
  failReasons: string[];
  durationSec?: number;
  width?: number;
  height?: number;
  hasAudio?: boolean;
}

function finiteCount(raw: unknown, fallback = 0): number {
  const fb = typeof fallback === "number" && Number.isFinite(fallback) && fallback >= 0 ? fallback : 0;
  return typeof raw === "number" && Number.isFinite(raw) && raw >= 0 ? raw : fb;
}

export async function evaluateFinalMp4Gate(input: FinalMp4GateInput): Promise<FinalMp4GateResult> {
  const minDur =
    typeof input.minDurationSec === "number" && Number.isFinite(input.minDurationSec) && input.minDurationSec > 0
      ? input.minDurationSec
      : 8;
  const maxDur =
    typeof input.maxDurationSec === "number" && Number.isFinite(input.maxDurationSec) && input.maxDurationSec > 0
      ? input.maxDurationSec
      : 90;

  const structural = await evaluateSharedFfprobeGate({
    videoPath: input.videoPath,
    minBytes: 50_000,
    minDurationSec: minDur,
    maxDurationSec: maxDur,
    targetDurationSec: input.targetDurationSec,
    durationToleranceSec: input.durationToleranceSec,
    requireAudio: true,
    requireH264: true,
    minWidth: 720,
    minHeight: 1280,
  });

  const failReasons = [...structural.failReasons];
  // Map shared resolution reason to classic label used by existing tests/callers
  for (let i = 0; i < failReasons.length; i++) {
    if (failReasons[i] === "resolution_below_720x1280") {
      failReasons[i] = "resolution_below_720x1280";
    }
  }

  if (input.visualPassed === false) failReasons.push("visual_gate_failed");
  const solid = finiteCount(input.solidFallbackCount);
  const stock = finiteCount(input.stockCount);
  const svg = finiteCount(input.svgCount);
  if (solid > 0 && stock === 0) {
    failReasons.push("solid_without_stock");
  }
  const scenes = Math.max(1, finiteCount(input.sceneCount, 1) || 1);
  const svgRatio = svg / scenes;
  if (svgRatio >= 1) failReasons.push("final_all_svg_scenes");
  // VP-42: SVG/stripe majority without stock must not ship as production primary
  if (svgRatio > 0.5 && stock === 0) {
    failReasons.push("final_svg_majority_without_stock");
  }
  if (stock === 0 && svgRatio > 0) {
    failReasons.push("final_no_stock_photos");
  }
  for (const r of input.failReasons || []) {
    if (
      /all_scenes_svg|near_identical|low_complexity|stock_configured_but_unused|all_scenes_solid|placeholder_primary|majority_svg/.test(
        r
      )
    ) {
      failReasons.push(r);
    }
  }

  return {
    passed: failReasons.length === 0,
    failReasons: [...new Set(failReasons)],
    durationSec: structural.durationSec,
    width: structural.width,
    height: structural.height,
    hasAudio: structural.hasAudio,
  };
}
