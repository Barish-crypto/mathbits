import fs from "node:fs";
import path from "node:path";
import {
  ALGO_MOTION_FPS,
  attachAlgorithmVisuals,
  readAlgorithmTimeline,
  renderAlgorithmClipMp4,
} from "../src/direction/algorithmViz.js";

const DURATION_SEC = 22;
const outDir = path.resolve("outputs/free/_improve_bubble_15s");
fs.mkdirSync(outDir, { recursive: true });

const attached = await attachAlgorithmVisuals(
  [
    {
      shotId: "shot-1",
      index: 0,
      startSec: 0,
      durationSec: DURATION_SEC,
      narrativePurpose: "explanation",
      shotType: "wide",
      cameraMovement: "static",
      subject: "bubble",
      subjectAction: "sort",
      environment: "board",
      composition: "centered",
      depthOfField: "medium",
      colorPalette: ["teal"],
      lighting: "day",
      transitionIn: "cut",
      visualAssets: [],
      continuityReferences: [],
      productionMode: "stock_composite",
      focalLengthMm: 35,
    },
  ] as never,
  outDir,
  { topic: "Bubble Sort hoạt động thế nào", brandId: "xam-nhung-co-tam", nicheId: "sorting" }
);

if (!attached) throw new Error("attachAlgorithmVisuals returned null");
const tlPath = String(attached.shots[0]!.visualAssets[0]!.attribution?.algorithmTimeline || "");
const tl = readAlgorithmTimeline(tlPath);
const mp4 = path.join(outDir, "final_improved.mp4");
const clip = await renderAlgorithmClipMp4(mp4, tl.steps, {
  durationSec: DURATION_SEC,
  motionFps: ALGO_MOTION_FPS,
  outFps: 30,
  width: 1080,
  height: 1920,
});
console.log(
  JSON.stringify(
    {
      ok: true,
      mp4: clip.mp4Path,
      durationSec: DURATION_SEC,
      frames: clip.frameCount,
      steps: tl.steps.length,
      poster: clip.posterPng,
    },
    null,
    2
  )
);
