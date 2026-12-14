/**
 * P1.3 visual regression harness.
 *
 * Extends the P1.2 experiment pattern with export-level verification evidence:
 * actual MP4s, ffprobe metadata, per-scene verification statuses, frame hashes,
 * RGB/luma stats, PSNR/SSIM against matched baselines, and contact sheets.
 *
 * Variants: camera push-in, warm lighting, algorithm accent, neutral camera,
 * neutral lighting, legacy non-P1, missing scene direction, unsupported camera.
 *
 * This script writes only under P1_3_artifacts/experiment. It does not publish,
 * commit, or start P2. PSNR/SSIM are engineering difference metrics, not quality
 * scores; no semantic/vision-model claims are made (vision credits unavailable).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { M810UniversalExperienceCreator } from "../../server/src/m810/index.js";
import { M811AutonomousCreatorService } from "../../server/src/m811/autonomousCreator.js";
import { renderExperienceToMp4, validateExportedMp4 } from "../../server/src/m89/videoExporter.js";
import { analyzeFrame, extractMp4FrameRaw } from "../../server/src/m89/p1FrameVerification.js";
import type { M87ComposedExperience } from "../../server/src/m87/types.js";
import type { P1SceneDirection, P1VisualMedium } from "../../server/src/p1/types.js";

const ROOT = path.resolve(process.cwd(), "P1_3_artifacts", "experiment");
fs.rmSync(ROOT, { recursive: true, force: true });
fs.mkdirSync(ROOT, { recursive: true });

const W = 540;
const H = 960;
const FPS = 30;

function makeDirection(
  sceneIndex: number,
  visualMedium: P1VisualMedium,
  camera: string,
  lightingColor: string
): P1SceneDirection {
  return {
    sceneIndex,
    objective: "P1.3 controlled experiment",
    visualMedium,
    visualMetaphor: "A controlled experiment metaphor that is not a scientific claim.",
    camera,
    lightingColor,
    transition: "Cut",
    pacing: "Even.",
    rationale: "Used only to isolate one creative dimension with measured output evidence.",
  };
}

async function createBaseExperience(): Promise<{
  experience: M87ComposedExperience;
  creative: M87ComposedExperience["creativeDirection"];
}> {
  const m810 = new M810UniversalExperienceCreator({ storeDir: path.join(ROOT, ".m810") });
  const service = new M811AutonomousCreatorService({ storeDir: path.join(ROOT, ".m811"), m810Creator: m810 });
  const res = await service.triggerAutonomousCreate({
    tenantId: "tenant-p13-experiment",
    ownerId: "tenant-p13-experiment",
    topic: "Merge Sort Algorithm",
    async: false,
    produceVideo: false,
    durationTargetSec: 8,
    sceneCount: 3,
    audioMode: "music_only",
  });
  const job = m810.getJob(res.job.m810JobId!, { id: "tenant-p13-experiment", role: "owner" });
  const experience = job!.experience!;
  return { experience, creative: res.job.p1CreativeDirection! };
}

function withDirections(
  experience: M87ComposedExperience,
  creative: M87ComposedExperience["creativeDirection"],
  setup: (index: number, medium: P1VisualMedium) => P1SceneDirection | undefined
): M87ComposedExperience {
  const cloned = structuredClone(experience);
  cloned.creativeDirection = creative;
  cloned.scenes = cloned.scenes.map((scene, index) => ({
    ...scene,
    creativeDirection: setup(index, scene.creativeDirection!.visualMedium),
  }));
  return cloned;
}

const OPTIONS = {
  width: W,
  height: H,
  fps: FPS,
  bitrateKbps: 1600,
  includeAudio: false,
  includeSubtitles: false,
  includeQualityReport: false,
  targetDurationSec: 4,
  acknowledgeWarnings: true,
  maxArtifactBytes: 200 * 1024 * 1024,
  timeoutMs: 180_000,
} as const;

interface VariantResult {
  id: string;
  title: string;
  dir: string;
  mp4: string;
  reportPath?: string;
  framePreviewPath?: string;
  verificationOverall?: string;
  statuses: Record<string, string>;
  ffprobe: unknown;
  frames: Array<{ timeSec: number; sha256: string; meanRgb: [number, number, number]; meanLuma: number }>;
  contactSheet: string;
  psnrSsim?: { psnrAvg: number | null; ssimAvg: number | null };
  error?: string;
}

function runMp4(args: string[]): { status: number; stdout: string; stderr: string } {
  const result = spawnSync("ffmpeg", args, { encoding: "utf8" });
  return { status: result.status ?? -1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

function probe(mp4: string): unknown {
  const result = spawnSync("ffprobe", ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", mp4], {
    encoding: "utf8",
  });
  if (result.status !== 0) throw new Error(`ffprobe failed: ${result.stderr}`);
  return JSON.parse(result.stdout);
}

function probeDuration(mp4: string): string {
  const result = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", mp4], {
    encoding: "utf8",
  });
  if (result.status !== 0) throw new Error(`ffprobe duration failed: ${result.stderr}`);
  return (result.stdout ?? "0").trim() || "0";
}

function frameEvidence(mp4: string, times: number[]): VariantResult["frames"] {
  return times.map((time) => {
    const buf = extractMp4FrameRaw(mp4, time, W, H);
    const stats = analyzeFrame(buf, W, H);
    return {
      timeSec: Number(time.toFixed(3)),
      sha256: stats.sha256,
      meanRgb: [Number(stats.meanR.toFixed(2)), Number(stats.meanG.toFixed(2)), Number(stats.meanB.toFixed(2))],
      meanLuma: Number(stats.meanLuma.toFixed(2)),
    };
  });
}

function contactSheet(mp4: string, outFile: string): string {
  const tmp = path.join(path.dirname(outFile), ".sheet_tmp");
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  const duration = Number(probeDuration(mp4));
  const times = [0.1, 0.35, 0.65, 0.9].map((f) => Number((duration * f).toFixed(2)));
  const frames: string[] = [];
  times.forEach((t, i) => {
    const file = path.join(tmp, `f${i}.jpg`);
    const r = runMp4(["-y", "-v", "error", "-ss", String(t), "-i", mp4, "-frames:v", "1", "-q:v", "3", file]);
    if (r.status !== 0) throw new Error(`contact sheet frame ${i} failed: ${r.stderr}`);
    frames.push(file);
  });
  const result = spawnSync(
    "ffmpeg",
    ["-y", "-v", "error", "-i", frames[0]!, "-i", frames[1]!, "-i", frames[2]!, "-i", frames[3]!, "-filter_complex", "tile=2x2", "-frames:v", "1", outFile],
    { encoding: "utf8" }
  );
  fs.rmSync(tmp, { recursive: true, force: true });
  if (result.status !== 0) throw new Error(`contact sheet failed: ${result.stderr}`);
  return outFile;
}

function psnrSsim(a: string, b: string): { psnrAvg: number | null; ssimAvg: number | null } {
  const psnr = spawnSync(
    "ffmpeg",
    ["-v", "info", "-i", a, "-i", b, "-filter_complex", "[0:v][1:v]psnr=stats_file=-", "-f", "null", "-"],
    { encoding: "utf8" }
  );
  const ssim = spawnSync(
    "ffmpeg",
    ["-v", "info", "-i", a, "-i", b, "-filter_complex", "[0:v][1:v]ssim=stats_file=-", "-f", "null", "-"],
    { encoding: "utf8" }
  );
  const psnrText = `${psnr.stdout}\n${psnr.stderr}`;
    const ssimText = `${ssim.stdout}\n${ssim.stderr}`;
    // Use the final summary's average, not per-frame lines or the max:inf field.
    const psnrAvg = /average:([\d.inf]+)/.exec(psnrText)?.[1] ?? null;
    const ssimVals = [...ssimText.matchAll(/All:([\d.]+)/g)].map((m) => Number(m[1]));
  const ssimAvg = ssimVals.length ? ssimVals.reduce((a, b) => a + b, 0) / ssimVals.length : null;
    const parse = (v: string | null) => (v === undefined || v === null || v === "inf" ? null : Number(v));
    return { psnrAvg: parse(psnrAvg), ssimAvg };
}

function statusMap(report: any): Record<string, string> {
  const map: Record<string, string> = {};
  // Prefer the P1.3 verification field statuses (PASS/FAIL/UNAVAILABLE), which
  // are the measured evidence; fall back to report execution statuses.
  for (const scene of report.verification?.scenes ?? []) {
    for (const field of scene.fields ?? []) {
      if (!(field.field in map)) map[field.field] = field.status;
    }
  }
  for (const scene of report.scenes ?? []) {
    for (const field of scene.fields ?? []) {
      if (!(field.field in map)) map[field.field] = field.status;
    }
  }
  return map;
}

async function renderVariant(
  id: string,
  title: string,
  experience: M87ComposedExperience,
  mode: "light" | "deep" = "deep"
): Promise<VariantResult> {
  const dir = path.join(ROOT, id);
  fs.mkdirSync(dir, { recursive: true });
  const base: VariantResult = {
    id,
    title,
    dir,
    mp4: path.join(dir, "experience.mp4"),
    reportPath: path.join(dir, "p1_execution_report.json"),
    ffprobe: {},
    frames: [],
    contactSheet: path.join(dir, "contact_sheet.jpg"),
    statuses: {},
  };
  try {
    const out = await renderExperienceToMp4({ experience, outputDir: dir, options: OPTIONS, p1VerificationMode: mode });
    base.mp4 = out.mp4Path;
    if (out.p1ExecutionReportPath) {
      base.reportPath = out.p1ExecutionReportPath;
      base.verificationOverall = out.p1VerificationSummary?.overallStatus;
      base.statuses = statusMap(JSON.parse(fs.readFileSync(out.p1ExecutionReportPath, "utf8")));
    } else {
      base.reportPath = undefined;
      base.framePreviewPath = out.framePreviewPath;
      base.verificationOverall = "NO_P1_SIDECAR";
      base.statuses = {};
    }
    base.ffprobe = probe(out.mp4Path);
    const duration = Number((base.ffprobe as any)?.format?.duration ?? 6);
    base.frames = frameEvidence(out.mp4Path, [duration * 0.15, duration * 0.5, duration * 0.85]);
    base.contactSheet = contactSheet(out.mp4Path, path.join(dir, "contact_sheet.jpg"));
  } catch (err) {
    base.error = err instanceof Error ? err.message : String(err);
  }
  return base;
}

function writeSummary(results: VariantResult[]): void {
  const lines: string[] = [
    "# P1.3 Visual Regression Experiment",
    "",
    "Actual MP4 exports, ffprobe metadata, export-level frame verification evidence, frame hashes,",
    "RGB/luma statistics, PSNR/SSIM vs matched baselines, and contact sheets.",
    "",
    "PSNR/SSIM are engineering difference metrics, not quality scores. No semantic/vision-model",
    "claims are made: vision credits are unavailable, so semantic visual QA is not performed.",
    "",
    "| Variant | Verification | Camera | Lighting | Medium accent | PSNR avg | SSIM avg |",
    "|---|---|---|---|---|---|---|",
  ];
  for (const r of results) {
    lines.push(
      `| ${r.id} — ${r.title} | ${r.verificationOverall ?? "NO_P1_SIDECAR"} | ${r.statuses.cameraMovement ?? "-"} | ${r.statuses.lighting ?? "-"} | ${r.statuses["medium.accent"] ?? "-"} | ${r.psnrSsim?.psnrAvg ?? "-"} | ${r.psnrSsim?.ssimAvg ?? "-"} |`
    );
  }
  lines.push("", "## Per-variant evidence", "");
  for (const r of results) {
    lines.push(`### ${r.id}`, "");
    if (r.error) lines.push(`Error: ${r.error}`);
    if (r.reportPath && fs.existsSync(r.reportPath)) {
      const report = JSON.parse(fs.readFileSync(r.reportPath, "utf8"));
            lines.push(`Verification overall: ${report.verification?.overallStatus ?? "n/a"} (mode: ${report.verification?.mode ?? "n/a"})`);
            // Report the measured verification scenes, not the execution-side statuses,
            // so missing/unsupported directions show NOT_APPLICABLE/UNSUPPORTED clearly.
            for (const scene of report.verification?.scenes ?? []) {
              lines.push(`- Scene ${scene.sceneIndex} (${scene.sceneId}): ${scene.status} / renderPath=${scene.renderPath ?? "primary"}`);
              for (const field of scene.fields ?? []) {
                if (["cameraMovement", "lighting", "medium.accent"].includes(field.field)) {
                  lines.push(`  - ${field.field}: ${field.status} — ${field.verification}`);
                }
              }
            }
    } else {
      lines.push("No P1 sidecar (legacy/non-P1 path), as expected.");
    }
    lines.push(`Frames: ${r.frames.map((f) => `${f.timeSec}s:${f.sha256.slice(0, 12)}`).join(" ")}`);
    lines.push("");
  }
  fs.writeFileSync(path.join(ROOT, "summary.md"), lines.join("\n"), "utf8");
}

async function main() {
  const { experience, creative } = await createBaseExperience();
  // Keep the experiment fast and focused: two scenes, 4s total.
  experience.scenes = experience.scenes.slice(0, 2);
  const results: VariantResult[] = [];

  const pushIn = "Slow macro push-in across the header fields.";
  const staticCam = "Static locked-off camera.";
  const warm = "Warm amber.";
  const neutral = "Neutral studio light.";
  const algo: P1VisualMedium = "algorithm_animation";
  const abstract: P1VisualMedium = "abstract_conceptual";

  const specs: Array<{
    id: string;
    title: string;
    build: () => M87ComposedExperience;
    mode?: "light" | "deep";
    baseline?: () => M87ComposedExperience;
  }> = [
    {
      id: "01_camera_push_in",
      title: "Camera push-in vs neutral camera",
      build: () => withDirections(experience, creative, () => makeDirection(0, algo, pushIn, warm)),
      baseline: () => withDirections(experience, creative, () => makeDirection(0, algo, staticCam, warm)),
    },
    {
      id: "02_lighting_warm",
      title: "Warm lighting vs neutral lighting",
      build: () => withDirections(experience, creative, () => makeDirection(0, algo, pushIn, warm)),
      baseline: () => withDirections(experience, creative, () => makeDirection(0, algo, pushIn, neutral)),
    },
    {
      id: "03_medium_algorithm_accent",
      title: "algorithm_animation accent vs abstract_conceptual accent",
      build: () => withDirections(experience, creative, () => makeDirection(0, algo, staticCam, neutral)),
      baseline: () => withDirections(experience, creative, () => makeDirection(0, abstract, staticCam, neutral)),
    },
    {
      id: "04_neutral_camera",
      title: "Supported static camera no-op",
      build: () => withDirections(experience, creative, () => makeDirection(0, algo, staticCam, warm)),
      mode: "light",
    },
    {
      id: "05_neutral_lighting",
      title: "Supported neutral lighting no-op",
      build: () => withDirections(experience, creative, () => makeDirection(0, algo, pushIn, neutral)),
      mode: "light",
    },
    {
      id: "06_legacy_non_p1",
      title: "Legacy non-P1 path (no creative direction)",
      build: () => {
        const cloned = structuredClone(experience);
        cloned.creativeDirection = undefined;
        cloned.scenes = cloned.scenes.map((scene) => ({ ...scene, creativeDirection: undefined }));
        return cloned;
      },
      mode: "light",
    },
    {
      id: "07_missing_direction",
      title: "Missing scene direction on one scene",
      build: () =>
        withDirections(experience, creative, (index) =>
          index === 1 ? undefined : makeDirection(index, algo, index === 0 ? pushIn : staticCam, index === 0 ? warm : neutral)
        ),
    },
    {
      id: "08_unsupported_instruction",
      title: "Unsupported camera instruction",
      build: () => withDirections(experience, creative, () => makeDirection(0, algo, "Handheld dolly through 3D space.", warm)),
      mode: "light",
    },
  ];

  for (const spec of specs) {
    const result = await renderVariant(spec.id, spec.title, spec.build(), spec.mode ?? "deep");
    if (spec.baseline && !result.error) {
      const baseline = await renderVariant(`${spec.id}_baseline`, `${spec.title} (baseline)`, spec.baseline(), "deep");
      if (!baseline.error) {
        result.psnrSsim = psnrSsim(result.mp4, baseline.mp4);
      }
    }
    results.push(result);
  }

  writeSummary(results);

  const byId = new Map(results.map((r) => [r.id, r]));
  const assertPass = (id: string, fields: string[]) => {
    const r = byId.get(id);
    if (!r) throw new Error(`missing variant ${id}`);
    if (r.error) throw new Error(`${id} export failed: ${r.error}`);
    if (r.verificationOverall !== "PASS") throw new Error(`${id} expected PASS, got ${r.verificationOverall}`);
    for (const field of fields) {
      if (r.statuses[field] !== "PASS") throw new Error(`${id} expected ${field} PASS, got ${r.statuses[field] ?? "missing"}`);
    }
  };

  assertPass("01_camera_push_in", ["cameraMovement", "lighting", "medium.accent"]);
  assertPass("02_lighting_warm", ["cameraMovement", "lighting", "medium.accent"]);
  assertPass("03_medium_algorithm_accent", ["medium.accent"]);
  assertPass("04_neutral_camera", ["lighting", "medium.accent"]);
  assertPass("05_neutral_lighting", ["cameraMovement", "medium.accent"]);

  const legacy = byId.get("06_legacy_non_p1")!;
  if (legacy.error) throw new Error(`06_legacy_non_p1 failed: ${legacy.error}`);
  if (legacy.reportPath && fs.existsSync(legacy.reportPath)) throw new Error("06_legacy_non_p1 should not write a P1 sidecar");
  const legacyValid = await validateExportedMp4({
    mp4Path: legacy.mp4,
    expectedWidth: W,
    expectedHeight: H,
    expectedDurationSec: Number(probeDuration(legacy.mp4)),
    expectAudio: false,
    framePreviewPath: legacy.framePreviewPath,
  });
  if (!legacyValid.valid) throw new Error(`06_legacy_non_p1 MP4 invalid: ${legacyValid.checksFailed.join("; ")}`);

  const missing = byId.get("07_missing_direction")!;
  if (missing.error) throw new Error(`07_missing_direction failed: ${missing.error}`);
  const missingReport = JSON.parse(fs.readFileSync(missing.reportPath!, "utf8"));
  // The execution report's scene fields can retain prior statuses; the measured
  // evidence is in verification.scenes. Require the scene without a direction to
  // have NOT_APPLICABLE verification for every P1 field.
  const verifScenes = missingReport.verification?.scenes ?? [];
  const notApplicableScene = verifScenes.find((s: any) =>
    ["cameraMovement", "lighting", "medium.accent"].every(
      (f) => s.fields?.some((x: any) => x.field === f && x.status === "NOT_APPLICABLE")
    )
  );
  if (!notApplicableScene) throw new Error("07_missing_direction has no NOT_APPLICABLE verification scene for the missing direction");
  if (missingReport.verification?.overallStatus !== "PASS") {
    throw new Error(`07_missing_direction expected PASS, got ${missingReport.verification?.overallStatus}`);
  }
  const passScene = verifScenes.find((s: any) => s.status === "PASS");
  if (!passScene) throw new Error("07_missing_direction has no PASS scene for the directed scenes");

  const unsupported = byId.get("08_unsupported_instruction")!;
  if (unsupported.error) throw new Error(`08_unsupported_instruction failed: ${unsupported.error}`);
  const unsupportedReport = JSON.parse(fs.readFileSync(unsupported.reportPath!, "utf8"));
  const unsupportedCamera = unsupportedReport.scenes[0].fields.find((f: any) => f.field === "cameraMovement");
  if (unsupportedCamera.status !== "UNSUPPORTED") throw new Error(`08_unsupported_instruction camera expected UNSUPPORTED, got ${unsupportedCamera.status}`);
  if (unsupportedCamera.status === "VERIFIED") throw new Error("unsupported camera must never be VERIFIED");

  const camPair = byId.get("01_camera_push_in")!;
  const lightPair = byId.get("02_lighting_warm")!;
  const medPair = byId.get("03_medium_algorithm_accent")!;
  if (camPair.psnrSsim?.psnrAvg === null || camPair.psnrSsim.psnrAvg >= 35) throw new Error("01 camera PSNR should differ clearly from baseline");
  if (lightPair.psnrSsim?.psnrAvg === null || lightPair.psnrSsim.psnrAvg >= 35) throw new Error("02 lighting PSNR should differ clearly from baseline");
  if (medPair.psnrSsim?.psnrAvg === null || medPair.psnrSsim.psnrAvg <= 20) throw new Error("03 medium accent should produce a measurable localized difference");

  console.log(
    JSON.stringify(
      {
        root: ROOT,
        variants: results.map((r) => ({
          id: r.id,
          verification: r.verificationOverall ?? "NO_P1_SIDECAR",
          statuses: r.statuses,
          psnrAvg: r.psnrSsim?.psnrAvg ?? null,
          ssimAvg: r.psnrSsim?.ssimAvg ?? null,
          error: r.error,
        })),
      },
      null,
      2
    )
  );
  console.log("P1.3 experiment complete. Summary:", path.join(ROOT, "summary.md"));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});