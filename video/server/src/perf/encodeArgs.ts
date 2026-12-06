/**
 * M17 video encode arg builder — default libx264 (product quality path).
 * h264_nvenc only when plan.preferNvenc (env + probe). No silent quality downgrade.
 */
import type { AdaptiveConcurrencyPlan } from "./adaptiveConcurrency.js";

export type VideoEncodeProfile = {
  codec: "libx264" | "h264_nvenc";
  args: string[];
  claim: "cpu-libx264" | "host-nvenc-experimental";
};

/** Scene/intermediate clips — keep ultrafast libx264 (deterministic, cheap). */
export function sceneEncodeArgs(fps: number): string[] {
  return [
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-pix_fmt",
    "yuv420p",
    "-r",
    String(fps),
  ];
}

/**
 * Final mux encode. Default matches M16 product: libx264 fast CRF 23.
 * Optional NVENC when preferNvenc — still experimental until QA proves parity.
 */
export function finalVideoEncodeArgs(
  plan: Pick<AdaptiveConcurrencyPlan, "preferNvenc">,
  opts: { fps: number; width: number; height: number; crf?: number }
): VideoEncodeProfile {
  const crf = opts.crf ?? 23;
  if (plan.preferNvenc) {
    return {
      codec: "h264_nvenc",
      claim: "host-nvenc-experimental",
      args: [
        "-c:v",
        "h264_nvenc",
        "-preset",
        "p4",
        "-cq",
        String(crf),
        "-pix_fmt",
        "yuv420p",
        "-r",
        String(opts.fps),
        "-s",
        `${opts.width}x${opts.height}`,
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
      "fast",
      "-crf",
      String(crf),
      "-pix_fmt",
      "yuv420p",
      "-r",
      String(opts.fps),
      "-s",
      `${opts.width}x${opts.height}`,
    ],
  };
}
