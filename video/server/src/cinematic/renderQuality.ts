/**
 * RenderQuality — integrate M20 cinematic inspector (honest SUBJECTIVE/HEURISTIC).
 */
import { runCinematicQualityInspector } from "../productionQa/cinematicQualityInspector.js";
import type { CinematicQualitySummary, RenderStrategyPlan } from "./types.js";

export class RenderQualityEngine {
  async assess(opts: {
    topic: string;
    strategy: RenderStrategyPlan;
    storyboardShots?: number;
    outputPath?: string;
  }): Promise<CinematicQualitySummary> {
    const shots = opts.storyboardShots ?? 1;
    const report = await runCinematicQualityInspector({
      expectedDurationSec: opts.strategy.preset.durationSec,
      storyboardJson: {
        shots: Array.from({ length: shots }, (_, i) => ({
          id: `shot-${i + 1}`,
          move: opts.strategy.camera.move,
          topic: opts.topic,
        })),
      },
      videoPath: opts.outputPath,
      virtualStudio:
        opts.strategy.method === "vp_true3d" ||
        opts.strategy.method === "vp_25d" ||
        opts.strategy.method === "hybrid",
    });

    return {
      m20Integrated: true,
      cinematicInspectorStatus: report.status,
      cinematicScore: report.score,
      confidence: report.confidence,
      honestyNote:
        "M20 cinematic inspector is SUBJECTIVE/HEURISTIC — not optical-flow cinema IQ; offline raster remains cpu_software",
    };
  }
}
