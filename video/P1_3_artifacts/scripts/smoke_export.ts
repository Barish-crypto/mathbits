import fs from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { M810UniversalExperienceCreator } from "../../server/src/m810/index.js";
import { M811AutonomousCreatorService } from "../../server/src/m811/autonomousCreator.js";
import { renderExperienceToMp4 } from "../../server/src/m89/videoExporter.js";
import { buildSceneMotionGraphics } from "../../server/src/m89/motionGraphics.js";
import { compareFrames, extractMp4FrameRaw, renderReferenceRaw } from "../../server/src/m89/p1FrameVerification.js";
import type { P1SceneDirection, P1VisualMedium } from "../../server/src/p1/types.js";

function makeDirection(
  sceneIndex: number,
  visualMedium: P1VisualMedium,
  camera: string,
  lightingColor: string
): P1SceneDirection {
  return {
    sceneIndex,
    objective: "P1.3 export smoke test",
    visualMedium,
    visualMetaphor: "A controlled test metaphor that is not a scientific claim.",
    camera,
    lightingColor,
    transition: "Cut",
    pacing: "Even.",
    rationale: "Used only to exercise export-level verification.",
  };
}

async function main() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "p13-export-"));
const m810 = new M810UniversalExperienceCreator({ storeDir: path.join(root, "m810") });
const service = new M811AutonomousCreatorService({ storeDir: path.join(root, "m811"), m810Creator: m810 });
const res = await service.triggerAutonomousCreate({
  tenantId: "tenant-p13-smoke",
  ownerId: "tenant-p13-smoke",
  topic: "Merge Sort Algorithm",
  async: false,
  produceVideo: false,
  durationTargetSec: 8,
  sceneCount: 2,
  audioMode: "music_only",
});
const job = m810.getJob(res.job.m810JobId!, { id: "tenant-p13-smoke", role: "owner" });
const exp = job!.experience!;
const creative = res.job.p1CreativeDirection!;
exp.creativeDirection = creative;
exp.scenes = exp.scenes.map((scene, index) => ({
  ...scene,
  creativeDirection: makeDirection(
    index,
    scene.creativeDirection!.visualMedium,
    index === 0 ? "Slow macro push-in across the header fields." : "Static locked-off camera.",
    index === 0 ? "Warm amber." : "Neutral studio light."
  ),
}));

const debugScene = exp.scenes[0]!;
  const debugBase = {
    experience: exp,
    scene: debugScene,
    sceneIndex: 0,
    totalScenes: exp.scenes.length,
    sceneDurationSec: 8 / exp.scenes.length,
    sceneStartOffsetSec: 0,
    totalDurationSec: 8,
    width: 540,
    height: 960,
    fps: 30,
    metrics: [["LEVEL", "INTERMEDIATE"], ["SCENES", String(exp.scenes.length)]] as Array<[string, string]>,
    locale: "vi" as const,
    textfileDir: path.join(root, "dbg_dt"),
  };
  const fullGraph = buildSceneMotionGraphics(debugBase);
  const noLightGraph = buildSceneMotionGraphics({ ...debugBase, p1Channels: { lighting: false } });
  console.log("FULL_VF", fullGraph.vf);
    console.log("NOLIGHT_VF", noLightGraph.vf);

    const segPath = path.join(root, "full_segment.mp4");
    const segRender = spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", fullGraph.lavfiSource, "-vf", fullGraph.vf, "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-b:v", "1800k", segPath], { encoding: "utf8" });
    if (segRender.status !== 0) console.log("SEG_RENDER_ERROR", segRender.stderr);
    const segFrame = extractMp4FrameRaw(segPath, 1.335, 540, 960);
    const rawFull = renderReferenceRaw({ lavfiSource: fullGraph.lavfiSource, vf: fullGraph.vf, localTimeSec: 1.335, width: 540, height: 960 });
    const segVsRaw = compareFrames(segFrame, rawFull, 540, 960);
    console.log("SEG_VS_RAW", { meanAbsDiff: segVsRaw.meanAbsDiff, maxAbsDiff: segVsRaw.maxAbsDiff });

    const options = {
  width: 540,
  height: 960,
  fps: 30,
  bitrateKbps: 1800,
  includeAudio: false,
  includeSubtitles: false,
  includeQualityReport: false,
  targetDurationSec: 8,
  acknowledgeWarnings: true,
  maxArtifactBytes: 100 * 1024 * 1024,
  timeoutMs: 120_000,
} as const;

const out = await renderExperienceToMp4({
  experience: exp,
  outputDir: path.join(root, "out"),
  options,
  p1VerificationMode: "deep",
});

  const finalFrame = extractMp4FrameRaw(out.mp4Path, 1.335, 540, 960);
  const rawFullFrame = renderReferenceRaw({ lavfiSource: fullGraph.lavfiSource, vf: fullGraph.vf, localTimeSec: 1.335, width: 540, height: 960 });
  const rawNoLightFrame = renderReferenceRaw({ lavfiSource: noLightGraph.lavfiSource, vf: noLightGraph.vf, localTimeSec: 1.335, width: 540, height: 960 });
  console.log("FINAL_VS_RAWFULL", compareFrames(finalFrame, rawFullFrame, 540, 960).meanAbsDiff);
  console.log("FINAL_VS_RANOLIGHT", compareFrames(finalFrame, rawNoLightFrame, 540, 960).meanAbsDiff);
  console.log("RAWFULL_VS_RANOLIGHT", compareFrames(rawFullFrame, rawNoLightFrame, 540, 960).meanAbsDiff);

  let bestAlign = { finalTime: -1, referenceTime: -1, diff: Infinity };
  for (let ft = 0.2; ft <= 3.0; ft += 0.2) {
    const ff = extractMp4FrameRaw(out.mp4Path, ft, 540, 960);
    for (let rt = 0.2; rt <= 2.6; rt += 0.2) {
      const rf = renderReferenceRaw({ lavfiSource: fullGraph.lavfiSource, vf: fullGraph.vf, localTimeSec: rt, width: 540, height: 960 });
      const d = compareFrames(ff, rf, 540, 960).meanAbsDiff;
      if (d < bestAlign.diff) bestAlign = { finalTime: Number(ft.toFixed(2)), referenceTime: Number(rt.toFixed(2)), diff: Number(d.toFixed(3)) };
    }
  }
  console.log("BEST_ALIGN", bestAlign);
console.log(
  JSON.stringify(
    {
      mp4: out.mp4Path,
      reportPath: out.p1ExecutionReportPath,
      verificationMode: out.p1VerificationMode,
      overall: out.p1VerificationSummary?.overallStatus,
      counts: {
        passed: out.p1VerificationSummary?.passedFields,
        failed: out.p1VerificationSummary?.failedFields,
        unavailable: out.p1VerificationSummary?.unavailableFields,
        notApplicable: out.p1VerificationSummary?.notApplicableFields,
      },
      scenes: out.p1VerificationSummary?.scenes.map((s) => ({
        sceneIndex: s.sceneIndex,
        status: s.status,
        renderPath: s.renderPath,
        fields: s.fields.map((f) => ({
          field: f.field,
          status: f.status,
          stage: f.failureStage ?? null,
          reason: f.failureReason ?? null,
          evidence: f.evidence,
        })),
      })),
    },
    null,
    2
  )
);
if (out.p1ExecutionReportPath && fs.existsSync(out.p1ExecutionReportPath)) {
  const report = JSON.parse(fs.readFileSync(out.p1ExecutionReportPath, "utf8"));
  console.log("sidecar scenes:", report.scenes.length, "verification:", report.verification?.overallStatus);
}
fs.rmSync(root, { recursive: true, force: true });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});