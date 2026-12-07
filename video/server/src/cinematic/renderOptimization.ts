/**
 * RenderOptimization — preset-aware encode args + CRF (CPU default).
 */
import type { CinematicPreset } from "./types.js";

export type CinematicEncodeProfile = {
  codec: "libx264" | "h264_nvenc";
  claim: "cpu-libx264" | "host-nvenc-experimental";
  args: string[];
};

export class RenderOptimizationEngine {
  buildEncodeArgs(
    preset: CinematicPreset,
    preferNvenc: boolean
  ): CinematicEncodeProfile {
    // PreferNvenc only when caller already verified env+probe; still experimental.
    if (preferNvenc && preset.preferNvenc) {
      return {
        codec: "h264_nvenc",
        claim: "host-nvenc-experimental",
        args: [
          "-c:v",
          "h264_nvenc",
          "-preset",
          "p4",
          "-cq",
          String(preset.crf),
          "-pix_fmt",
          "yuv420p",
          "-r",
          String(preset.fps),
          "-s",
          `${preset.width}x${preset.height}`,
          "-movflags",
          "+faststart",
        ],
      };
    }
    return {
      codec: "libx264",
      claim: "cpu-libx264",
      args: [
        "-c:v",
        "libx264",
        "-preset",
        preset.x264Preset,
        "-crf",
        String(preset.crf),
        "-pix_fmt",
        "yuv420p",
        "-r",
        String(preset.fps),
        "-s",
        `${preset.width}x${preset.height}`,
        "-movflags",
        "+faststart",
      ],
    };
  }
}
