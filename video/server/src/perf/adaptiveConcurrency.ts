/**
 * M17 adaptive concurrency — derive limits from probed hardware + env overrides.
 * No dual-Xeon / 120GB assumptions; clamps are fail-closed via positiveIntOr.
 */
import { positiveIntOr } from "../utils/finiteNumber.js";
import { probeHardware, type HardwareProbe } from "./hardwareProbe.js";

export type AdaptiveConcurrencyPlan = {
  renderConcurrency: number;
  sceneConcurrency: number;
  produceConcurrency: number;
  /** Suggested free-render poll deadline ms (scales with scene work, not fake success). */
  renderPollDeadlineMs: number;
  /** Product default remains libx264 unless explicitly enabled + GPU probe ok. */
  preferNvenc: boolean;
  rationale: string[];
  hardware: HardwareProbe;
};

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/**
 * Compute concurrency from a probe snapshot.
 * Heuristics (documented, not hardcoded host SKUs):
 * - render jobs: ~1 FFmpeg encode per 6 logical CPUs, capped by free RAM (~1.5GB each)
 * - scene clips within a job: ~1 per 8 logical CPUs (ultrafast encodes)
 * - free-produce pipelines: slightly below render so queue drains
 * Env overrides: RENDER_CONCURRENCY, SCENE_CONCURRENCY, PRODUCE_CONCURRENCY, RENDER_POLL_DEADLINE_MS,
 * RENDER_VIDEO_ENCODER=h264_nvenc (requires probe.nvencLikely).
 */
export function planAdaptiveConcurrency(
  hw: HardwareProbe,
  env: NodeJS.ProcessEnv = process.env
): AdaptiveConcurrencyPlan {
  const rationale: string[] = [];
  const cores = positiveIntOr(hw.logicalCpus, 1);
  const freeGb = Number.isFinite(hw.freeMemGb) ? hw.freeMemGb : 1;

  const byCpu = Math.max(1, Math.floor(cores / 6));
  const byMem = Math.max(1, Math.floor(freeGb / 1.5));
  let renderConcurrency = clamp(Math.min(byCpu, byMem), 1, 8);
  rationale.push(
    `render: min(cores/6=${byCpu}, freeGb/1.5=${byMem}) → ${renderConcurrency} (cap 8)`
  );

  let sceneConcurrency = clamp(Math.floor(cores / 8), 1, 4);
  rationale.push(`scene: cores/8 → ${sceneConcurrency} (cap 4)`);

  let produceConcurrency = clamp(Math.max(1, renderConcurrency - 1), 1, 6);
  rationale.push(`produce: render-1 → ${produceConcurrency} (cap 6)`);

  // Env overrides (explicit operator control)
  if (env.RENDER_CONCURRENCY != null && String(env.RENDER_CONCURRENCY).trim() !== "") {
    renderConcurrency = clamp(positiveIntOr(env.RENDER_CONCURRENCY, renderConcurrency), 1, 16);
    rationale.push(`RENDER_CONCURRENCY override → ${renderConcurrency}`);
  }
  if (env.SCENE_CONCURRENCY != null && String(env.SCENE_CONCURRENCY).trim() !== "") {
    sceneConcurrency = clamp(positiveIntOr(env.SCENE_CONCURRENCY, sceneConcurrency), 1, 8);
    rationale.push(`SCENE_CONCURRENCY override → ${sceneConcurrency}`);
  }
  if (env.PRODUCE_CONCURRENCY != null && String(env.PRODUCE_CONCURRENCY).trim() !== "") {
    produceConcurrency = clamp(positiveIntOr(env.PRODUCE_CONCURRENCY, produceConcurrency), 1, 16);
    rationale.push(`PRODUCE_CONCURRENCY override → ${produceConcurrency}`);
  }

  const encoder = (env.RENDER_VIDEO_ENCODER || "libx264").trim().toLowerCase();
  const preferNvenc = encoder === "h264_nvenc" && hw.gpu.nvencLikely;
  if (encoder === "h264_nvenc" && !hw.gpu.nvencLikely) {
    rationale.push("RENDER_VIDEO_ENCODER=h264_nvenc ignored — GPU/NVENC probe failed");
  } else if (preferNvenc) {
    rationale.push("preferNvenc=true (env + nvidia-smi); quality still operator-owned");
    // GTX-class 6GB: keep concurrent NVENC encodes modest
    if (hw.gpu.memoryTotalMiB != null && hw.gpu.memoryTotalMiB <= 6144) {
      renderConcurrency = Math.min(renderConcurrency, 2);
      rationale.push("VRAM≤6GB → renderConcurrency capped at 2 for NVENC");
    }
  }

  let renderPollDeadlineMs = positiveIntOr(env.RENDER_POLL_DEADLINE_MS, 300_000);
  renderPollDeadlineMs = clamp(renderPollDeadlineMs, 60_000, 900_000);
  rationale.push(`renderPollDeadlineMs=${renderPollDeadlineMs}`);

  return {
    renderConcurrency,
    sceneConcurrency,
    produceConcurrency,
    renderPollDeadlineMs,
    preferNvenc,
    rationale,
    hardware: hw,
  };
}

let cached: { at: number; plan: AdaptiveConcurrencyPlan } | null = null;
const CACHE_MS = 15_000;

/** Cached plan (15s) so hot paths do not re-exec nvidia-smi every job. */
export function resolveAdaptiveConcurrency(
  env: NodeJS.ProcessEnv = process.env,
  now = Date.now()
): AdaptiveConcurrencyPlan {
  if (cached && now - cached.at < CACHE_MS) return cached.plan;
  const plan = planAdaptiveConcurrency(probeHardware(env), env);
  cached = { at: now, plan };
  return plan;
}

export function resetAdaptiveConcurrencyCacheForTests(): void {
  cached = null;
}
