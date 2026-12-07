/**
 * Adaptive cinematic scheduler — hardware-aware frame/encode parallelism.
 * Never assumes dual Xeon / 120GB.
 */
import { probeHardware } from "../perf/hardwareProbe.js";
import type { AdaptiveSchedulerPlan, CinematicPreset } from "./types.js";

export class AdaptiveCinematicScheduler {
  plan(preset: CinematicPreset, preferNvencEnv = false): AdaptiveSchedulerPlan {
    const hw = probeHardware();
    const logical = Math.max(1, hw.logicalCpus);
    const memGb = hw.totalMemGb;
    // Conservative: leave headroom for OS + Node + FFmpeg
    let maxParallel = Math.min(
      preset.maxParallelFrames,
      Math.max(1, Math.floor(logical / 6)),
      memGb >= 48 ? 6 : memGb >= 24 ? 4 : 2
    );
    if (preset.id === "PREVIEW") maxParallel = Math.min(maxParallel, 2);
    if (preset.id === "MAXIMUM") maxParallel = Math.min(maxParallel + 1, 8);

    const encodeSlots = Math.min(2, Math.max(1, Math.floor(logical / 14)));
    const preferNvenc =
      preferNvencEnv &&
      hw.gpu.nvencLikely === true &&
      preset.preferNvenc === true;

    return {
      maxParallelFrames: maxParallel,
      encodeSlots,
      preferNvenc,
      basedOnProbe: true,
      reason: `probed ${logical} logical CPUs, ${memGb.toFixed(1)}GB RAM, gpu=${hw.gpu.name || "none"}; preset=${preset.id}`,
    };
  }
}
