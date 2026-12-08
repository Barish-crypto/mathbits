import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { promisify } from "node:util";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import {
  PRODUCTION_MODE_RULES,
  buildCompositionGraph,
  chooseProductionMode,
  explainProductionMode,
  parseAtmosphere,
} from "./sceneComposer.js";
import type { AlignmentResult, CompiledCamera, CompositionGraphInput, ShotAssetRef, ShotType } from "./types.js";

const execFileAsync = promisify(execFile);

function handCamera(outW: number, outH: number, fps: number, durationSec: number, motionClass: CompiledCamera["motionClass"] = "ken_burns"): CompiledCamera {
  const n = Math.round(durationSec * fps);
  const p = `clip(on/${n - 1},0,1)`;
  const s = `(${p})*(${p})*(3-2*(${p}))`;
  return {
    filter: `zoompan=z='1+0.15*${s}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=${outW}x${outH}:fps=${fps}`,
    workW: outW * 2,
    workH: outH * 2,
    motionClass,
    description: "hand-made eased push-in",
  };
}

function input(over: Partial<CompositionGraphInput> = {}): CompositionGraphInput {
  return {
    mode: "2d_composition",
    composition: "centered",
    camera: handCamera(1080, 1920, 30, 3),
    outW: 1080,
    outH: 1920,
    fps: 30,
    durationSec: 3,
    depthOfField: "medium",
    ...over,
  };
}

describe("buildCompositionGraph — graph strings", () => {
  const modes: CompositionGraphInput["mode"][] = ["2d_composition", "2_5d_layered", "stock_composite", "procedural_3d", "hybrid"];
  for (const mode of modes) {
    it(`${mode}: reads [0:v], ends in [vcomp], normalises duration/format`, () => {
      const g = buildCompositionGraph(input({ mode }));
      assert.equal(g.outputLabel, "[vcomp]");
      assert.ok(g.filterComplex.startsWith("[0:v]"), g.filterComplex.slice(0, 40));
      assert.ok(g.filterComplex.endsWith("[vcomp]"));
      assert.match(g.filterComplex, /trim=duration=3,setpts=PTS-STARTPTS,format=yuv420p\[vcomp\]$/);
      assert.match(g.filterComplex, /scale=1080:1920,setsar=1,fps=30,tpad=stop_mode=clone/);
      assert.ok(!/geq/.test(g.filterComplex), "no per-pixel geq");
    });
  }

  it("2d_composition uses the camera filter on a cover canvas of workW×workH", () => {
    const cam = handCamera(1080, 1920, 30, 3);
    const g = buildCompositionGraph(input({ camera: cam }));
    assert.ok(g.filterComplex.includes(cam.filter));
    assert.ok(g.filterComplex.includes(`scale=${cam.workW}:${cam.workH}`));
    assert.equal(g.layers, 1);
    assert.equal(g.motionClass, "ken_burns");
  });

  it("2d_composition never upgrades a still to 3D/2.5D labels", () => {
    const g = buildCompositionGraph(input({ camera: handCamera(1080, 1920, 30, 3, "true_3d") }));
    assert.equal(g.motionClass, "2d_transform");
  });

  it("2_5d_layered has two independent motion sources (bg crop drift + fg zoompan/overlay of t)", () => {
    const g = buildCompositionGraph(input({ mode: "2_5d_layered", composition: "inset_card" }));
    assert.equal(g.motionClass, "2_5d_parallax");
    assert.equal(g.layers, 2);
    const f = g.filterComplex;
    assert.match(f, /split=2\[bgsrc\]\[fgsrc\]/);
    assert.match(f, /gblur=sigma=9/);
    assert.match(f, /crop=1080:1920:x='[^']*t\/3/, "background moves with t");
    assert.match(f, /zoompan=z='1\+0\.05\*/, "foreground eased zoom");
    assert.match(f, /\[bgplane\]\[fglayer\]overlay=x='[^']*t\/3[^']*':y='[^']*t\/3/, "foreground moves with t");
    assert.match(f, /colorchannelmixer=rr=0:gg=0:bb=0:aa=0\.6/, "drop shadow");
    assert.match(f, /scale=950:1190:force_original_aspect_ratio=decrease/, "88% width card, aspect preserved");
    // opposite directions: bg uses (0.5-S), fg uses (S-0.5)
    assert.match(f, /\*\(0\.5-\(/);
    assert.match(f, /\*\(\(clip[^']*-0\.5\)/);
  });

  it("2_5d_layered uses backgroundCamera when given; shallow DoF blurs harder", () => {
    const bgCam: CompiledCamera = { filter: "scale=1080:1920,fps=30", workW: 1200, workH: 2134, motionClass: "2d_transform", description: "bg" };
    const g = buildCompositionGraph(input({ mode: "2_5d_layered", backgroundCamera: bgCam, depthOfField: "shallow" }));
    assert.ok(g.filterComplex.includes("scale=1200:2134:flags=bilinear,setsar=1,scale=1080:1920,fps=30"));
    assert.match(g.filterComplex, /gblur=sigma=14/);
  });

  it("split puts a cover-cropped photo in the top 60%", () => {
    const g = buildCompositionGraph(input({ mode: "2_5d_layered", composition: "split" }));
    assert.match(g.filterComplex, /scale=1080:1152:flags=bicubic/);
  });

  it("atmosphere: vignette adds no plane; haze/fog/light_leak add a gradients plane", () => {
    const v = buildCompositionGraph(input({ mode: "2_5d_layered", atmosphere: "vignette" }));
    assert.match(v.filterComplex, /vignette=angle=PI\/5/);
    assert.equal(v.layers, 2);
    const h = buildCompositionGraph(input({ mode: "2_5d_layered", atmosphere: "haze" }));
    assert.match(h.filterComplex, /gradients=s=270x480[^;]*type=linear/);
    assert.equal(h.layers, 3);
    const l = buildCompositionGraph(input({ atmosphere: "light-leak + vignette" }));
    assert.match(l.filterComplex, /gradients=[^;]*type=radial/);
    assert.match(l.filterComplex, /vignette/);
    assert.equal(l.layers, 2);
    assert.equal(buildCompositionGraph(input({ atmosphere: "none" })).filterComplex.includes("gradients"), false);
  });

  it("parseAtmosphere maps synonyms and orders planes before vignette", () => {
    assert.deepEqual(parseAtmosphere("vignette, misty"), ["fog", "vignette"]);
    assert.deepEqual(parseAtmosphere("haze fog"), ["fog"]);
    assert.deepEqual(parseAtmosphere("glow"), ["light_leak"]);
    assert.deepEqual(parseAtmosphere(undefined), []);
    assert.deepEqual(parseAtmosphere("none"), []);
  });

  it("procedural_3d is a passthrough labelled true_3d; stock_composite is a 2d_transform", () => {
    const p = buildCompositionGraph(input({ mode: "procedural_3d" }));
    assert.equal(p.motionClass, "true_3d");
    assert.match(p.filterComplex, /^\[0:v\]crop=[^;]*scale=1080:1920:flags=lanczos/);
    const s = buildCompositionGraph(input({ mode: "stock_composite" }));
    assert.equal(s.motionClass, "2d_transform");
    assert.match(s.filterComplex, /crop=1080:1920:x='[^']*t\/3/);
  });

  it("hybrid can take a procedural background from a second input", () => {
    const g = buildCompositionGraph({ ...input({ mode: "hybrid" }), backgroundInputLabel: "[1:v]" } as CompositionGraphInput);
    assert.match(g.filterComplex, /\[1:v\]crop=/);
    assert.ok(!g.filterComplex.includes("split=2[bgsrc]"));
    assert.equal(g.motionClass, "2_5d_parallax");
  });
});

// ───────────────────────── chooseProductionMode ─────────────────────────

function asset(kind: ShotAssetRef["kind"], w?: number, h?: number, localPath = "x.jpg"): ShotAssetRef {
  return { assetId: `t:${kind}`, localPath, provider: "test", kind, metadataText: "", width: w, height: h };
}

const RES = { hasStock: true, proceduralAvailable: true };
const NO_PROC = { hasStock: true, proceduralAvailable: false };
const uncertain: AlignmentResult = { score: 0.1, method: "lexical_metadata", matchedTerms: [], contradictions: ["seed"], confidence: "uncertain" };

describe("chooseProductionMode — rule table", () => {
  const cases: Array<[string, ShotType, ShotAssetRef[], typeof RES, string, AlignmentResult?]> = [
    ["video", "close_up", [asset("video", 1920, 1080, "a.mp4")], RES, "stock_composite"],
    ["landscape wide photo", "wide", [asset("photo", 1600, 1067)], RES, "2_5d_layered"],
    ["square establishing", "establishing", [asset("photo", 1000, 1000)], RES, "2_5d_layered"],
    ["landscape medium", "medium", [asset("ai_image", 1600, 900)], RES, "2_5d_layered"],
    ["landscape tracking", "tracking", [asset("photo", 1600, 900)], RES, "2_5d_layered"],
    ["landscape close_up → punch-in", "close_up", [asset("photo", 1600, 1067)], RES, "2d_composition"],
    ["landscape macro → punch-in", "macro", [asset("photo", 1600, 1067)], RES, "2d_composition"],
    ["landscape ECU → punch-in", "extreme_close_up", [asset("photo", 1600, 1067)], RES, "2d_composition"],
    ["portrait wide photo", "wide", [asset("photo", 1080, 1920)], RES, "2d_composition"],
    ["3:4 photo (w/h = 0.75, not > 0.75)", "wide", [asset("photo", 750, 1000)], RES, "2d_composition"],
    ["unknown dimensions", "wide", [asset("photo")], RES, "2d_composition"],
    ["landscape OTS (not in layered set)", "over_the_shoulder", [asset("photo", 1600, 1067)], RES, "2d_composition"],
    ["svg only + procedural", "wide", [asset("svg")], RES, "2d_composition"],
    ["solid fallback + procedural", "medium", [asset("solid_fallback")], RES, "procedural_3d"],
    ["no assets + procedural", "medium", [], RES, "procedural_3d"],
    ["no assets, no procedural", "medium", [], NO_PROC, "2d_composition"],
    ["empty localPath counts as missing", "wide", [asset("photo", 1600, 1067, "")], RES, "procedural_3d"],
    ["uncertain + contradictions + procedural", "wide", [asset("photo", 1600, 1067)], RES, "procedural_3d", uncertain],
    ["uncertain + contradictions, no procedural", "wide", [asset("photo", 1600, 1067)], NO_PROC, "2d_composition", uncertain],
    ["uncertain without contradictions keeps photo", "wide", [asset("photo", 1600, 1067)], RES, "2_5d_layered", { ...uncertain, contradictions: [] }],
    ["pre-rendered procedural clip", "wide", [asset("procedural", 1080, 1920, "p.mp4")], NO_PROC, "procedural_3d"],
  ];
  for (const [name, shotType, visualAssets, res, expected, alignment] of cases) {
    it(name, () => {
      const shot = { narrativePurpose: "context" as const, shotType, visualAssets, ...(alignment ? { alignment } : {}) };
      assert.equal(chooseProductionMode(shot, res), expected);
    });
  }

  it("is deterministic and every ruleId is in the exported table", () => {
    const ids = new Set(PRODUCTION_MODE_RULES.map((r) => r.id));
    for (const [, shotType, visualAssets, res, , alignment] of cases) {
      const shot = { narrativePurpose: "context" as const, shotType, visualAssets, alignment };
      const a = explainProductionMode(shot, res);
      assert.deepEqual(explainProductionMode(shot, res), a);
      assert.ok(ids.has(a.ruleId), a.ruleId);
    }
  });
});

// ───────────────────────── FFmpeg smoke ─────────────────────────

const ffmpeg = getFFmpegCommand();
const ffprobe = getFFprobeCommand();
let ffmpegOk = false;
try {
  ffmpegOk = !path.isAbsolute(ffmpeg) || fs.existsSync(ffmpeg);
  if (ffmpegOk) await execFileAsync(ffmpeg, ["-version"], { windowsHide: true });
} catch {
  ffmpegOk = false;
}

async function probe(file: string): Promise<{ width: number; height: number; pix: string; frames: number; duration: number }> {
  const { stdout } = await execFileAsync(
    ffprobe,
    ["-v", "error", "-select_streams", "v:0", "-count_frames", "-show_entries", "stream=width,height,pix_fmt,nb_read_frames:format=duration", "-of", "json", file],
    { windowsHide: true }
  );
  const j = JSON.parse(stdout) as { streams: Array<{ width: number; height: number; pix_fmt: string; nb_read_frames: string }>; format: { duration: string } };
  const s = j.streams[0];
  return { width: s.width, height: s.height, pix: s.pix_fmt, frames: Number(s.nb_read_frames), duration: Number(j.format.duration) };
}

describe("buildCompositionGraph — ffmpeg smoke (270×480, 1s)", { skip: ffmpegOk ? false : "ffmpeg not found" }, () => {
  const W = 270;
  const H = 480;
  const FPS = 30;
  const D = 1;
  let dir = "";
  let still = "";
  let clip = "";
  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "m30-composer-"));
    still = path.join(dir, "land.png");
    clip = path.join(dir, "clip.mp4");
    await execFileAsync(ffmpeg, ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=1600x1067", "-frames:v", "1", still], { windowsHide: true });
    await execFileAsync(ffmpeg, ["-y", "-v", "error", "-f", "lavfi", "-i", `testsrc2=s=640x360:r=${FPS}:d=0.7`, "-pix_fmt", "yuv420p", clip], { windowsHide: true });
  });
  after(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  const cases: Array<[string, Partial<CompositionGraphInput>, "still" | "clip", boolean?]> = [
    ["2d_composition", { mode: "2d_composition" }, "still"],
    ["2_5d_layered + vignette", { mode: "2_5d_layered", composition: "inset_card", atmosphere: "vignette" }, "still"],
    ["2_5d_layered split + haze", { mode: "2_5d_layered", composition: "split", atmosphere: "haze" }, "still"],
    ["2_5d_layered + fog + light_leak", { mode: "2_5d_layered", atmosphere: "fog light_leak", depthOfField: "shallow" }, "still"],
    ["stock_composite (0.7s clip padded to 1s)", { mode: "stock_composite" }, "clip"],
    ["procedural_3d passthrough", { mode: "procedural_3d", atmosphere: "vignette" }, "clip"],
    ["hybrid (blurred bg)", { mode: "hybrid" }, "still"],
    ["hybrid (procedural bg from [1:v])", { mode: "hybrid" }, "still", true],
  ];
  for (const [name, over, src, secondInput] of cases) {
    it(name, async () => {
      const g = buildCompositionGraph({
        ...input({ camera: handCamera(W, H, FPS, D), outW: W, outH: H, fps: FPS, durationSec: D, ...over }),
        ...(secondInput ? { backgroundInputLabel: "[1:v]" } : {}),
      } as CompositionGraphInput);
      const out = path.join(dir, `${name.replace(/[^a-z0-9]+/gi, "_")}.mp4`);
      const inArgs = src === "still" ? ["-loop", "1", "-framerate", String(FPS), "-t", String(D), "-i", still] : ["-i", clip];
      if (secondInput) inArgs.push("-i", clip);
      await execFileAsync(
        ffmpeg,
        ["-y", "-v", "error", ...inArgs, "-filter_complex", g.filterComplex, "-map", g.outputLabel, "-c:v", "libx264", "-preset", "ultrafast", out],
        { windowsHide: true }
      );
      const p = await probe(out);
      assert.equal(p.width, W);
      assert.equal(p.height, H);
      assert.equal(p.pix, "yuv420p");
      assert.equal(p.frames, FPS * D);
      assert.ok(Math.abs(p.duration - D) < 0.05, `duration ${p.duration}`);
    });
  }
});
