import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { promisify } from "node:util";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import {
  backgroundCameraPath,
  brandWatermarkFilter,
  DEFAULT_BRAND_WATERMARK,
  exposureGammaFor,
  frameCountFor,
  gradeIntensityFor,
  intermediateEncodeArgs,
  isAlgorithmVizPrimary,
  lastProceduralRasterMode,
  renderShotClip,
  resolveIntermediateEncoder,
  resetNvencProbeForTests,
  safeZoneBoxes,
  stillMeanLuma,
} from "./shotRenderer.js";
import { cameraPathForShot, peakApparentSpeed } from "./virtualCamera.js";
import { getStyleProfile } from "./styleProfiles.js";
import { renderProceduralShot } from "./proceduralShot.js";
import type { ShotAssetRef, ShotSpec } from "./types.js";

const execFileAsync = promisify(execFile);
const W = 270;
const H = 480;
const FPS = 30;

function makeShot(over: Partial<ShotSpec> & { shotId: string }): ShotSpec {
  return {
    sceneId: "scene-1",
    segmentId: "seg-1",
    index: 0,
    narrativePurpose: "context",
    subject: "desk",
    composition: "centered",
    shotType: "medium",
    cameraMovement: "push_in",
    focalLengthMm: 35,
    depthOfField: "medium",
    lighting: "natural_daylight",
    colorPalette: [],
    durationSec: 1,
    startSec: 0,
    transitionIn: "hard_cut",
    transitionOut: "hard_cut",
    narrationSegment: "seg-1",
    visualAssets: [],
    continuityReferences: [],
    productionMode: "2d_composition",
    ...over,
  };
}

function photoAsset(localPath: string, w: number, h: number, kind: ShotAssetRef["kind"] = "photo"): ShotAssetRef {
  return { assetId: path.basename(localPath), localPath, provider: "test", kind, metadataText: "test", width: w, height: h };
}

async function probeFrames(file: string): Promise<{ frames: number; width: number; height: number; codec: string }> {
  const { stdout } = await execFileAsync(getFFprobeCommand(), [
    "-v", "error", "-count_frames", "-select_streams", "v:0",
    "-show_entries", "stream=nb_read_frames,width,height,codec_name", "-of", "json", file,
  ]);
  const s = JSON.parse(stdout).streams[0];
  return { frames: Number(s.nb_read_frames), width: Number(s.width), height: Number(s.height), codec: String(s.codec_name) };
}

let ffmpegOk = false;
try {
  await execFileAsync(getFFmpegCommand(), ["-version"], { windowsHide: true });
  ffmpegOk = true;
} catch {
  ffmpegOk = false;
}

describe("shotRenderer — pure helpers", () => {
  it("frameCountFor rounds to whole frames", () => {
    assert.equal(frameCountFor(1, 30), 30);
    assert.equal(frameCountFor(1.3, 30), 39);
    assert.equal(frameCountFor(Number.NaN, 30), 60);
  });

  it("gradeIntensityFor honours grade_intensity in renderingInstructions", () => {
    assert.equal(gradeIntensityFor({ narrativePurpose: "hook", visualAssets: [] }), 1);
    assert.equal(gradeIntensityFor({ narrativePurpose: "context", visualAssets: [] }), 0.85);
    assert.equal(gradeIntensityFor({ narrativePurpose: "hook", visualAssets: [], renderingInstructions: ["grade_intensity:0.4"] }), 0.4);
    assert.equal(gradeIntensityFor({ narrativePurpose: "hook", visualAssets: [], renderingInstructions: ["grade_intensity=3"] }), 1);
  });

  it("brandWatermarkFilter centers @xnct.official in the bottom margin and respects off", () => {
    assert.equal(DEFAULT_BRAND_WATERMARK, "@xnct.official");
    const f = brandWatermarkFilter(1920);
    assert.ok(f);
    assert.match(f!, /text='@xnct\.official'/);
    assert.match(f!, /fontsize=30/);
    assert.match(f!, /x=\(w-text_w\)\/2/);
    assert.match(f!, /y=1814/);
    assert.equal(brandWatermarkFilter(1920, "off"), null);
  });

  it("algorithm_viz primary forces grade intensity 0 (preserve final_improved look)", () => {
    const shot = makeShot({
      shotId: "algo-grade",
      narrativePurpose: "hook",
      visualAssets: [
        {
          assetId: "algorithm_viz:gradient",
          localPath: "x.png",
          provider: "algorithm_viz",
          kind: "ai_image",
          metadataText: "gd",
        },
      ],
    });
    assert.equal(isAlgorithmVizPrimary(shot), true);
    assert.equal(gradeIntensityFor(shot), 0);
  });

  it("intermediate encode args: libx264 crf 18 or nvenc cq", () => {
    assert.deepEqual(intermediateEncodeArgs("libx264", 30).slice(0, 6), ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18"]);
    assert.ok(intermediateEncodeArgs("h264_nvenc", 30).includes("h264_nvenc"));
  });

  it("safe zone boxes match the legacy drawbox layout", () => {
    const b = safeZoneBoxes(1080, 1920, { topPct: 0.12, bottomPct: 0.22, sidePct: 0.06 });
    assert.equal(b[0], "drawbox=x=0:y=0:w=1080:h=230:color=black@0.18:t=fill");
    assert.equal(b[1], "drawbox=x=0:y=1498:w=1080:h=422:color=black@0.22:t=fill");
  });

  it("backgroundCameraPath moves slower than the foreground path", () => {
    const fg = cameraPathForShot({ shotType: "wide", cameraMovement: "pan_right", composition: "centered", durationSec: 3, narrativePurpose: "context", productionMode: "2_5d_layered", focalLengthMm: 24 });
    const bg = backgroundCameraPath(fg);
    assert.ok(peakApparentSpeed(bg, 3) < peakApparentSpeed(fg, 3) * 0.6);
    assert.equal(bg.keyframes.length, fg.keyframes.length);
  });

  it("resolveIntermediateEncoder: env libx264 wins; nvenc only when the probe passes", async () => {
    assert.equal(await resolveIntermediateEncoder({ DIRECTED_INTERMEDIATE_ENCODER: "libx264" }), "libx264");
    resetNvencProbeForTests(false);
    assert.equal(await resolveIntermediateEncoder({ DIRECTED_INTERMEDIATE_ENCODER: "h264_nvenc" }), "libx264");
    resetNvencProbeForTests(true);
    assert.equal(await resolveIntermediateEncoder({}), "h264_nvenc");
    resetNvencProbeForTests();
  });
});

describe("renderShotClip — ffmpeg (270×480)", { skip: ffmpegOk ? false : "ffmpeg not found" }, () => {
  let dir = "";
  let landscape = "";
  let portrait = "";
  let corrupt = "";
  let video = "";
  const style = getStyleProfile("golden_hour");

  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "m30-shot-"));
    landscape = path.join(dir, "land.png");
    portrait = path.join(dir, "port.jpg");
    corrupt = path.join(dir, "corrupt.jpg");
    video = path.join(dir, "clip.mp4");
    const ff = getFFmpegCommand();
    await execFileAsync(ff, ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=1600x1067", "-frames:v", "1", landscape]);
    await execFileAsync(ff, ["-y", "-v", "error", "-f", "lavfi", "-i", "smptehdbars=s=720x1280", "-frames:v", "1", portrait]);
    fs.writeFileSync(corrupt, Buffer.from("this is not a jpeg at all".repeat(40)));
    await execFileAsync(ff, ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=0.5", "-pix_fmt", "yuv420p", video]);
  });

  after(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  it("2d_composition: exact frames, 2d_transform, then a cache hit", async () => {
    const shot = makeShot({ shotId: "s2d", visualAssets: [photoAsset(portrait, 720, 1280)], cameraMovement: "push_in" });
    const opts = { outW: W, outH: H, fps: FPS, durationSec: 1.1, workDir: dir, safeZone: { topPct: 0.12, bottomPct: 0.22, sidePct: 0.06 } };
    const r = await renderShotClip(shot, style, opts);
    assert.equal(r.motionClass, "2d_transform");
    assert.equal(r.productionMode, "2d_composition");
    assert.equal(r.cacheHit, false);
    assert.equal(r.encoder, "libx264");
    assert.match(path.basename(r.clipPath), new RegExp(`^s2d_${r.filterHash}\\.mp4$`));
    const p = await probeFrames(r.clipPath);
    assert.deepEqual([p.frames, p.width, p.height], [33, W, H]);

    const again = await renderShotClip(shot, style, opts);
    assert.equal(again.cacheHit, true);
    assert.equal(again.clipPath, r.clipPath);
    assert.equal(again.motionClass, "2d_transform");

    const changed = await renderShotClip({ ...shot, cameraMovement: "pan_left" }, style, opts);
    assert.equal(changed.cacheHit, false, "camera change → new hash");
    assert.notEqual(changed.filterHash, r.filterHash);

    const forced = await renderShotClip(shot, style, { ...opts, force: true });
    assert.equal(forced.cacheHit, false);
    assert.equal(forced.filterHash, r.filterHash);
  });

  it("static camera is labelled static", async () => {
    const shot = makeShot({ shotId: "sstatic", visualAssets: [photoAsset(portrait, 720, 1280)], cameraMovement: "static" });
    const r = await renderShotClip(shot, style, { outW: W, outH: H, fps: FPS, durationSec: 0.5, workDir: dir });
    assert.equal(r.motionClass, "static");
    assert.equal((await probeFrames(r.clipPath)).frames, 15);
  });

  it("2_5d_layered: exact frames, 2_5d_parallax", async () => {
    const shot = makeShot({ shotId: "s25", shotType: "wide", productionMode: "2_5d_layered", visualAssets: [photoAsset(landscape, 1600, 1067)], cameraMovement: "pan_right" });
    const r = await renderShotClip(shot, style, { outW: W, outH: H, fps: FPS, durationSec: 1.2, workDir: dir });
    assert.equal(r.motionClass, "2_5d_parallax");
    assert.equal(r.productionMode, "2_5d_layered");
    assert.equal((await probeFrames(r.clipPath)).frames, 36);
  });

  it("procedural_3d: exact frames, true_3d", async () => {
    const shot = makeShot({ shotId: "sproc", productionMode: "procedural_3d", cameraMovement: "dolly_in", colorPalette: ["amber", "teal"] });
    const r = await renderShotClip(shot, style, { outW: W, outH: H, fps: FPS, durationSec: 0.8, workDir: dir });
    assert.equal(r.motionClass, "true_3d");
    assert.equal(r.productionMode, "procedural_3d");
    assert.equal(lastProceduralRasterMode, "worker", "raster runs off the event loop");
    assert.equal((await probeFrames(r.clipPath)).frames, 24);

    // The split worker raster must match proceduralShot's own single-thread render frame for frame.
    const plate = fs.readdirSync(path.join(dir, "shot_clips")).find((f) => /^sproc_plate_[0-9a-f]+\.mp4$/.test(f));
    assert.ok(plate, "procedural plate cached");
    const ref = path.join(dir, "proc_ref.mp4");
    await renderProceduralShot({ durationSec: 0.8, fps: FPS, outW: W, outH: H, movement: "dolly_in", palette: ["amber", "teal"], outPath: ref, label: "sproc" });
    const md5 = async (f: string) => (await execFileAsync(getFFmpegCommand(), ["-v", "error", "-i", f, "-map", "0:v", "-f", "md5", "-"])).stdout.trim();
    assert.equal(await md5(path.join(dir, "shot_clips", plate!)), await md5(ref));
  });

  it("video asset: stock_composite loops a short clip to the exact length", async () => {
    const shot = makeShot({ shotId: "svid", productionMode: "stock_composite", visualAssets: [{ ...photoAsset(video, 640, 360), kind: "video" }] });
    const r = await renderShotClip(shot, style, { outW: W, outH: H, fps: FPS, durationSec: 1, workDir: dir });
    assert.equal(r.productionMode, "stock_composite");
    assert.equal(r.motionClass, "2d_transform");
    assert.equal((await probeFrames(r.clipPath)).frames, 30);
  });

  it("corrupt asset falls back and reports static, not the planned class", async () => {
    const shot = makeShot({ shotId: "sbad", shotType: "wide", productionMode: "2_5d_layered", visualAssets: [photoAsset(corrupt, 1600, 1067)], cameraMovement: "pan_left" });
    const r = await renderShotClip(shot, style, { outW: W, outH: H, fps: FPS, durationSec: 0.6, workDir: dir });
    assert.equal(r.motionClass, "static");
    assert.notEqual(r.productionMode, "2_5d_layered");
    assert.ok(r.attempts.some((a) => /^2_5d_layered: skipped \(asset not decodable/.test(a)), r.attempts.join("\n"));
    assert.ok(r.attempts.some((a) => /^2d_composition: skipped/.test(a)));
    assert.match(r.attempts[r.attempts.length - 1]!, /^color_plane/);
    assert.match(r.attempts[r.attempts.length - 1]!, /: ok$/);
    assert.equal((await probeFrames(r.clipPath)).frames, 18);
  });

  it("drawtext overlay renders or retries without text — never changes the motion class", async () => {
    const shot = makeShot({ shotId: "stext", visualAssets: [photoAsset(portrait, 720, 1280)], cameraMovement: "tilt_up" });
    const r = await renderShotClip(shot, style, { outW: W, outH: H, fps: FPS, durationSec: 0.5, workDir: dir, overlay: { text: "Hello: world", style: "title" } });
    assert.equal(r.motionClass, "2d_transform");
    assert.equal((await probeFrames(r.clipPath)).frames, 15);
  });

  it("exposure: a bright still is pulled toward mid-grey before the grade, a mid one is untouched", async () => {
    const ff = getFFmpegCommand();
    const bright = path.join(dir, "bright.png");
    const mid = path.join(dir, "mid.png");
    await execFileAsync(ff, ["-y", "-v", "error", "-f", "lavfi", "-i", "color=c=0xd8d8d8:s=720x1280", "-frames:v", "1", bright]);
    await execFileAsync(ff, ["-y", "-v", "error", "-f", "lavfi", "-i", "color=c=0x808080:s=720x1280", "-frames:v", "1", mid]);
    const b = (await stillMeanLuma(bright))!;
    assert.ok(Math.abs(b - 0xd8 / 255) < 0.03, `bright luma ${b}`);
    assert.ok(exposureGammaFor(b)! < 1);
    assert.equal(exposureGammaFor((await stillMeanLuma(mid))!), null);
    assert.equal(await stillMeanLuma(path.join(dir, "missing.png")), null);

    const meanOf = async (clip: string) => {
      const { stdout } = await execFileAsync(ff, ["-v", "error", "-i", clip, "-frames:v", "1", "-vf", "format=gray,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-f", "null", "-"]);
      return Number(/YAVG=([0-9.]+)/.exec(stdout)![1]);
    };
    const neutral = getStyleProfile("documentary");
    const shot = makeShot({ shotId: "sexp", visualAssets: [photoAsset(bright, 720, 1280)], cameraMovement: "static" });
    const r = await renderShotClip(shot, neutral, { outW: W, outH: H, fps: FPS, durationSec: 0.5, workDir: dir });
    const ref = await renderShotClip({ ...shot, shotId: "sexpmid", visualAssets: [photoAsset(mid, 720, 1280)] }, neutral, { outW: W, outH: H, fps: FPS, durationSec: 0.5, workDir: dir });
    assert.ok((await meanOf(r.clipPath)) < 0xd8 - 15, "bright still darkened");
    assert.ok(Math.abs((await meanOf(ref.clipPath)) - 0x80) < 20, "mid still keeps its exposure");
  });

  it("exposureGammaFor: deadband, direction and clamps", () => {
    assert.equal(exposureGammaFor(0.55), null);
    assert.ok(exposureGammaFor(0.2)! > 1 && exposureGammaFor(0.2)! <= 1.35);
    assert.equal(exposureGammaFor(0.9), 0.75);
    assert.equal(exposureGammaFor(Number.NaN), null);
  });

  it("h264_nvenc request records the encoder actually used", async () => {
    const shot = makeShot({ shotId: "snv", visualAssets: [photoAsset(portrait, 720, 1280)], cameraMovement: "push_in" });
    const r = await renderShotClip(shot, style, { outW: W, outH: H, fps: FPS, durationSec: 0.5, workDir: dir, encoder: "h264_nvenc" });
    assert.ok(r.encoder === "h264_nvenc" || r.encoder === "libx264");
    const ok = r.attempts[r.attempts.length - 1]!;
    assert.ok(ok.endsWith(`@${r.encoder}: ok`), ok);
    assert.equal((await probeFrames(r.clipPath)).frames, 15);
  });

  it("REGRESSION: algorithm_viz_realtime prepares plate before decode (no asset-missing skip)", async () => {
    const { attachAlgorithmVisuals } = await import("./algorithmViz.js");
    const algoDir = path.join(dir, "algo_realtime");
    fs.mkdirSync(algoDir, { recursive: true });
    const attached = await attachAlgorithmVisuals(
      [
        makeShot({
          shotId: "algo1",
          durationSec: 0.6,
          cameraMovement: "static",
          productionMode: "stock_composite",
        }),
      ],
      algoDir,
      { topic: "Bubble Sort hoạt động thế nào", brandId: "xam-nhung-co-tam", nicheId: "sorting" }
    );
    assert.ok(attached);
    const shot = attached!.shots[0]!;
    const r = await renderShotClip(shot, style, {
      outW: 540,
      outH: 960,
      fps: 24,
      durationSec: 0.6,
      workDir: dir,
    });
    assert.ok(
      r.attempts.some((a) => a.startsWith("algorithm_viz_realtime") && a.includes(": ok")),
      r.attempts.join("\n")
    );
    assert.ok(
      !r.attempts.some((a) => /algorithm_viz_realtime: skipped \(asset not decodable: asset missing\)/.test(a)),
      r.attempts.join("\n")
    );
    const frames = (await probeFrames(r.clipPath)).frames;
    assert.ok(frames >= 12 && frames <= 16, `frames=${frames}`);
  });

  it("REGRESSION: Gradient Descent through rim_light grade stays ungraded (final_improved parity)", async () => {
    const { attachAlgorithmVisuals } = await import("./algorithmViz.js");
    const algoDir = path.join(dir, "algo_gd_grade");
    fs.mkdirSync(algoDir, { recursive: true });
    const attached = await attachAlgorithmVisuals(
      [
        makeShot({
          shotId: "gd1",
          durationSec: 1.2,
          cameraMovement: "static",
          productionMode: "stock_composite",
        }),
      ],
      algoDir,
      { topic: "Gradient Descent là gì", brandId: "xam-nhung-co-tam", nicheId: "graphs-ml" }
    );
    assert.ok(attached);
    const shot = attached!.shots[0]!;
    assert.equal(gradeIntensityFor(shot), 0);
    assert.match(String(shot.renderingInstructions || []), /grade_intensity:0/);
    const rim = getStyleProfile("rim_light");
    const r = await renderShotClip(shot, rim, {
      outW: 540,
      outH: 960,
      fps: 30,
      durationSec: 1.2,
      workDir: dir,
      force: true,
      safeZone: { topPct: 0.12, bottomPct: 0.22, sidePct: 0.06 },
    });
    assert.ok(
      r.attempts.some((a) => a.startsWith("algorithm_viz_realtime") && a.includes(": ok")),
      r.attempts.join("\n")
    );
    // Cache key / finishing must not bake vignette/noise from rim_light onto the board.
    const meta = JSON.parse(fs.readFileSync(`${r.clipPath}.json`, "utf8")) as { attempts?: string[] };
    const joined = `${r.attempts.join("|")}|${JSON.stringify(meta)}`;
    assert.doesNotMatch(joined, /vignette=|noise=alls/);
  });
});
