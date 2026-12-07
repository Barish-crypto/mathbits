import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { CameraMovement, CameraPath, ShotSpec } from "./types.js";
import {
  CAMERA_MOVEMENTS,
  MAX_SPEED_FRAME_WIDTHS_PER_SEC,
  PUNCHY_SPEED_FRAME_WIDTHS_PER_SEC,
  baseZoomForFocal,
  STILL_MAX_BASE_ZOOM,
  cameraPathForShot,
  compileCameraFor2D,
  compileCameraWithStrategy,
  describeCamera,
  evaluateCamera,
  interpolateCamera,
  motionClassForMovement,
  peakApparentSpeed,
  prepareCanvasFilter,
  windowHalfExtents,
} from "./virtualCamera.js";
import { kenBurnsZoompan } from "../rendering/ffmpegRenderer.js";
import { getFFmpegCommand } from "../utils/platform.js";

type ShotIn = Parameters<typeof cameraPathForShot>[0];

function shot(over: Partial<ShotIn> = {}): ShotIn {
  return {
    shotType: "medium",
    cameraMovement: "push_in",
    composition: "centered",
    durationSec: 4,
    narrativePurpose: "explanation",
    productionMode: "2d_composition",
    focalLengthMm: 24,
    ...over,
  };
}

const COMPOSITIONS: ShotSpec["composition"][] = ["centered", "rule_of_thirds_left", "rule_of_thirds_right", "negative_space_top", "symmetrical"];
const EPS = 1e-5;

function assertWindowInside(k: { cx: number; cy: number; zoom: number; rotationDeg?: number }, label: string): void {
  assert.ok(k.zoom >= 1 - EPS, `${label}: zoom ${k.zoom}`);
  const { hx, hy } = windowHalfExtents(k.zoom, k.rotationDeg ?? 0);
  assert.ok(k.cx - hx >= -EPS && k.cx + hx <= 1 + EPS, `${label}: cx ${k.cx} hx ${hx}`);
  assert.ok(k.cy - hy >= -EPS && k.cy + hy <= 1 + EPS, `${label}: cy ${k.cy} hy ${hy}`);
}

function samples(p: CameraPath, n = 21): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const k = evaluateCamera(p, i / (n - 1));
    out.push(k.cx, k.cy, Math.log(k.zoom), (k.rotationDeg ?? 0) / 100);
  }
  return out;
}

function travel(p: CameraPath): number {
  let sum = 0;
  let prev = evaluateCamera(p, 0);
  for (let i = 1; i <= 100; i++) {
    const k = evaluateCamera(p, i / 100);
    sum += Math.abs(k.cx - prev.cx) + Math.abs(k.cy - prev.cy) + Math.abs(Math.log(k.zoom / prev.zoom)) + Math.abs((k.rotationDeg ?? 0) - (prev.rotationDeg ?? 0)) / 100;
    prev = k;
  }
  return sum;
}

describe("virtualCamera: paths", () => {
  it("keyframes are valid for every movement × composition × duration × focal", () => {
    for (const m of CAMERA_MOVEMENTS) {
      for (const composition of COMPOSITIONS) {
        for (const durationSec of [0.8, 2, 4, 9]) {
          for (const focalLengthMm of [16, 24, 50, 85, 120]) {
            for (const narrativePurpose of ["hook", "explanation"] as const) {
              const p = cameraPathForShot(shot({ cameraMovement: m, composition, durationSec, focalLengthMm, narrativePurpose }));
              const label = `${m}/${composition}/${durationSec}s/${focalLengthMm}mm/${narrativePurpose}`;
              assert.equal(p.movement, m);
              assert.ok(p.keyframes.length >= 2, label);
              assert.equal(p.keyframes[0].t, 0, label);
              assert.equal(p.keyframes[p.keyframes.length - 1].t, 1, label);
              for (let i = 0; i < p.keyframes.length; i++) {
                const k = p.keyframes[i];
                if (i > 0) assert.ok(k.t > p.keyframes[i - 1].t, `${label}: t ascending`);
                for (const v of [k.t, k.cx, k.cy, k.zoom]) assert.ok(Number.isFinite(v), label);
                assert.ok(Math.abs(k.rotationDeg ?? 0) <= 1.5 + EPS, label);
                assertWindowInside(k, `${label} kf${i}`);
              }
              // The unclamped interpolation (what FFmpeg computes) must stay valid too.
              for (let i = 0; i <= 50; i++) assertWindowInside(interpolateCamera(p, i / 50), `${label} t${i}`);
              assert.notEqual(p.motionClass, "true_3d");
            }
          }
        }
      }
    }
  });

  it("base zoom follows focal length (24mm = cover, clamped to 3.2)", () => {
    assert.equal(baseZoomForFocal(24), 1);
    assert.equal(baseZoomForFocal(12), 1);
    assert.equal(baseZoomForFocal(48), 2);
    assert.equal(baseZoomForFocal(200), 3.2);
    assert.ok(baseZoomForFocal(Number.NaN, "close_up") > baseZoomForFocal(Number.NaN, "wide"));
    const p = cameraPathForShot(shot({ cameraMovement: "static", focalLengthMm: 30 }));
    assert.ok(Math.abs(p.keyframes[0].zoom - 30 / 24) < 1e-5);
    assert.ok(Math.abs((p.keyframes[0].focalLengthMm ?? 0) - 30) < 1e-3);
  });

  it("never crops a still tighter than STILL_MAX_BASE_ZOOM, whatever the focal length", () => {
    for (const focalLengthMm of [50, 85, 200]) {
      const p = cameraPathForShot(shot({ cameraMovement: "static", focalLengthMm }));
      assert.ok(Math.abs(p.keyframes[0].zoom - STILL_MAX_BASE_ZOOM) < 1e-5, `${focalLengthMm}mm → ${p.keyframes[0].zoom}`);
    }
    const macro = cameraPathForShot(shot({ cameraMovement: "static", shotType: "macro", focalLengthMm: undefined }));
    assert.ok(macro.keyframes[0].zoom <= STILL_MAX_BASE_ZOOM + 1e-9);
  });

  it("every movement produces distinct motion", () => {
    const sig = new Map<CameraMovement, number[]>();
    for (const m of CAMERA_MOVEMENTS) sig.set(m, samples(cameraPathForShot(shot({ cameraMovement: m, durationSec: 5 }))));
    for (const a of CAMERA_MOVEMENTS) {
      for (const b of CAMERA_MOVEMENTS) {
        if (a >= b) continue;
        const sa = sig.get(a)!;
        const sb = sig.get(b)!;
        const diff = Math.max(...sa.map((v, i) => Math.abs(v - sb[i])));
        assert.ok(diff > 2e-3, `${a} vs ${b}: ${diff}`);
      }
    }
  });

  it("movement directions are correct", () => {
    const at = (m: CameraMovement, t: number) => evaluateCamera(cameraPathForShot(shot({ cameraMovement: m })), t);
    assert.ok(at("push_in", 1).zoom > at("push_in", 0).zoom * 1.1);
    assert.ok(at("pull_out", 1).zoom < at("pull_out", 0).zoom / 1.1);
    assert.ok(at("dolly_in", 1).zoom > at("dolly_in", 0).zoom && at("dolly_in", 1).cy !== at("dolly_in", 0).cy);
    assert.ok(at("pan_left", 1).cx < at("pan_left", 0).cx);
    assert.ok(at("pan_right", 1).cx > at("pan_right", 0).cx);
    assert.ok(at("truck_left", 1).cx < at("truck_left", 0).cx);
    assert.ok(at("tilt_up", 1).cy < at("tilt_up", 0).cy);
    assert.ok(at("tilt_down", 1).cy > at("tilt_down", 0).cy);
    assert.ok(at("crane_up", 1).cy < at("crane_up", 0).cy && at("crane_up", 1).zoom < at("crane_up", 0).zoom);
    assert.ok(at("crane_down", 1).cy > at("crane_down", 0).cy && at("crane_down", 1).zoom > at("crane_down", 0).zoom);
    assert.ok(at("orbit_left", 1).cx < at("orbit_left", 0).cx && Math.abs(at("orbit_left", 1).rotationDeg ?? 0) > 0.5);
    assert.ok((at("orbit_left", 1).rotationDeg ?? 0) * (at("orbit_right", 1).rotationDeg ?? 0) < 0);
    assert.ok(at("tracking", 1).cx > at("tracking", 0).cx);
    // push_in total zoom ×1.15–1.25 at full amplitude
    const r = at("push_in", 1).zoom / at("push_in", 0).zoom;
    assert.ok(r >= 1.15 && r <= 1.25, `push ratio ${r}`);
  });

  it("static is static and labelled static; others are 2d_transform", () => {
    const p = cameraPathForShot(shot({ cameraMovement: "static", composition: "rule_of_thirds_left", focalLengthMm: 50 }));
    assert.equal(p.motionClass, "static");
    const a = evaluateCamera(p, 0);
    for (const t of [0.25, 0.5, 1]) assert.deepEqual({ ...evaluateCamera(p, t), t: 0, easing: undefined }, { ...a, t: 0, easing: undefined });
    assert.equal(motionClassForMovement("static"), "static");
    for (const m of CAMERA_MOVEMENTS) if (m !== "static") assert.equal(motionClassForMovement(m), "2d_transform");
    const c = compileCameraFor2D(p, { durationSec: 2, fps: 30, outW: 1080, outH: 1920 });
    assert.equal(c.motionClass, "static");
    assert.ok(!/perspective|zoompan/.test(c.filter));
    assert.match(describeCamera(p), /static/);
  });

  it("composition shifts framing centre", () => {
    const cx = (composition: ShotSpec["composition"]) => evaluateCamera(cameraPathForShot(shot({ cameraMovement: "static", composition, focalLengthMm: 50 })), 0);
    assert.ok(Math.abs(cx("rule_of_thirds_left").cx - 0.4) < 1e-6);
    assert.ok(Math.abs(cx("rule_of_thirds_right").cx - 0.6) < 1e-6);
    assert.ok(cx("negative_space_top").cy > 0.5);
    assert.equal(cx("centered").cx, 0.5);
  });

  it("amplitude shrinks with duration and hook/emphasis is punchier", () => {
    for (const m of CAMERA_MOVEMENTS) {
      if (m === "static") continue;
      const short = travel(cameraPathForShot(shot({ cameraMovement: m, durationSec: 1.2 })));
      const long = travel(cameraPathForShot(shot({ cameraMovement: m, durationSec: 5 })));
      assert.ok(short < long, `${m}: ${short} !< ${long}`);
    }
    const calm = travel(cameraPathForShot(shot({ cameraMovement: "push_in", durationSec: 6 })));
    const hook = travel(cameraPathForShot(shot({ cameraMovement: "push_in", durationSec: 6, narrativePurpose: "hook" })));
    assert.ok(hook > calm);
  });

  it("apparent speed stays under the cap (8% frame width/s; 10% for hook/emphasis)", () => {
    for (const m of CAMERA_MOVEMENTS) {
      for (const durationSec of [0.8, 1.5, 3, 6, 10]) {
        for (const narrativePurpose of ["explanation", "hook"] as const) {
          for (const focalLengthMm of [24, 70]) {
            const p = cameraPathForShot(shot({ cameraMovement: m, durationSec, narrativePurpose, focalLengthMm }));
            const cap = narrativePurpose === "hook" ? PUNCHY_SPEED_FRAME_WIDTHS_PER_SEC : MAX_SPEED_FRAME_WIDTHS_PER_SEC;
            const v = peakApparentSpeed(p, durationSec);
            assert.ok(v <= cap * 1.02, `${m} ${durationSec}s ${narrativePurpose} ${focalLengthMm}mm: ${v.toFixed(4)}`);
          }
        }
      }
    }
  });

  it("evaluateCamera interpolates, clamps t, and hits keyframes", () => {
    const p = cameraPathForShot(shot({ cameraMovement: "tracking" }));
    for (const k of p.keyframes) {
      const e = evaluateCamera(p, k.t);
      assert.ok(Math.abs(e.cx - k.cx) < 1e-6 && Math.abs(e.zoom - k.zoom) < 1e-6);
    }
    assert.deepEqual(evaluateCamera(p, -1).cx, evaluateCamera(p, 0).cx);
    assert.deepEqual(evaluateCamera(p, 2).cx, evaluateCamera(p, 1).cx);
    // Out-of-range manual path is clamped into a valid window.
    const bad: CameraPath = { movement: "pan_left", motionClass: "2d_transform", keyframes: [{ t: 0, cx: -1, cy: 2, zoom: 0.5 }, { t: 1, cx: 3, cy: 0.5, zoom: 1.5 }] };
    for (let i = 0; i <= 10; i++) assertWindowInside(evaluateCamera(bad, i / 10), `bad ${i}`);
    // Tracking: velocity continuous across ease_in → linear join.
    const v = (t: number) => (evaluateCamera(p, t + 1e-4).cx - evaluateCamera(p, t - 1e-4).cx) / 2e-4;
    assert.ok(Math.abs(v(0.15) - v(0.5)) / Math.abs(v(0.5)) < 0.02);
  });

  it("2.5D production mode adds only a parallax hint; class stays 2d_transform", () => {
    const p = cameraPathForShot(shot({ cameraMovement: "push_in", productionMode: "2_5d_layered" }));
    assert.equal(p.motionClass, "2d_transform");
    assert.ok((p.parallaxStrength ?? 0) > 0);
  });

  it("describeCamera is honest about 2D and orbit approximation", () => {
    const d = describeCamera(cameraPathForShot(shot({ cameraMovement: "orbit_left" })));
    assert.match(d, /2d_transform/);
    assert.match(d, /orbit approximated in 2D/);
    assert.match(d, /roll/);
    assert.ok(!/true_3d/.test(d));
  });
});

describe("virtualCamera: compile", () => {
  it("produces the canvas contract and frame-exact filter", () => {
    const p = cameraPathForShot(shot({ cameraMovement: "pan_left", durationSec: 3 }));
    const c = compileCameraFor2D(p, { durationSec: 3, fps: 30, outW: 1080, outH: 1920 });
    assert.equal(c.workW, 2160);
    assert.equal(c.workH, 3840);
    assert.equal(c.motionClass, "2d_transform");
    assert.match(c.filter, /perspective=.*eval=frame/);
    assert.match(c.filter, /loop=loop=89:size=1/);
    assert.match(c.filter, /trim=end_frame=90$/);
    assert.match(c.filter, /scale=1080:1920/);
    assert.equal((c.filter.match(/'/g) ?? []).length % 2, 0);
    assert.equal(
      prepareCanvasFilter(2160, 3840),
      "trim=end_frame=1,setpts=PTS-STARTPTS,scale=2160:3840:force_original_aspect_ratio=increase:flags=lanczos,crop=2160:3840"
    );
    assert.ok(c.description.includes("pan_left"));
  });
});

function ffmpegAvailable(): boolean {
  try {
    execFileSync(getFFmpegCommand(), ["-hide_banner", "-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const HAS_FFMPEG = ffmpegAvailable();
const FF = getFFmpegCommand();

describe("virtualCamera: ffmpeg renders", { skip: HAS_FFMPEG ? false : "ffmpeg not available" }, () => {
  let dir = "";
  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "vcam-test-"));
    // Detailed still: mandelbrot edges + testsrc2 bars/text.
    execFileSync(FF, [
      "-y", "-hide_banner", "-loglevel", "error",
      "-f", "lavfi", "-i", "mandelbrot=s=1600x1200:start_scale=0.6:end_scale=0.6",
      "-f", "lavfi", "-i", "testsrc2=s=1600x1200",
      "-filter_complex", "[0][1]blend=all_mode=average,format=rgb24",
      "-frames:v", "1", "still.png",
    ], { cwd: dir });
  });
  after(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  /** Renders exactly like renderScene: -loop 1 image, -t duration, -r fps, x264 ultrafast. */
  function render(name: string, vf: string, durationSec: number, fps: number): number {
    const t0 = performance.now();
    execFileSync(FF, [
      "-y", "-hide_banner", "-loglevel", "error", "-loop", "1", "-i", "still.png",
      "-t", String(durationSec), "-vf", vf, "-r", String(fps),
      "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", `${name}.mp4`,
    ], { cwd: dir, maxBuffer: 1 << 26 });
    return (performance.now() - t0) / 1000;
  }

  function ydif(name: string): number[] {
    execFileSync(FF, [
      "-y", "-hide_banner", "-loglevel", "error", "-i", `${name}.mp4`,
      "-vf", `signalstats,metadata=print:key=lavfi.signalstats.YDIF:file=${name}.ydif.txt`, "-f", "null", "-",
    ], { cwd: dir });
    return fs.readFileSync(path.join(dir, `${name}.ydif.txt`), "utf8")
      .split(/\r?\n/).filter((l) => l.includes("YDIF=")).map((l) => Number(l.split("=")[1]));
  }

  function psnrPair(a: string, b: string): number {
    const r = spawnSync(FF, ["-hide_banner", "-i", a, "-i", b, "-lavfi", "psnr", "-f", "null", "-"], { cwd: dir, encoding: "utf8" });
    const m = /average:([0-9.]+|inf)/.exec(r.stderr ?? "");
    return m ? (m[1] === "inf" ? 100 : Number(m[1])) : Number.NaN;
  }

  it("every movement's compiled filter parses and yields exactly fps×duration frames (1s @ 180x320)", () => {
    for (const m of CAMERA_MOVEMENTS) {
      const p = cameraPathForShot(shot({ cameraMovement: m, durationSec: 1 }));
      const c = compileCameraFor2D(p, { durationSec: 1, fps: 30, outW: 180, outH: 320 });
      render(`parse_${m}`, `${prepareCanvasFilter(c.workW, c.workH)},${c.filter},format=yuv420p`, 1, 30);
      const frames = ydif(`parse_${m}`).length;
      assert.equal(frames, 30, `${m}: ${frames} frames`);
    }
  });

  it("rendered first/mid/last frames match evaluateCamera framing", () => {
    const outW = 270;
    const outH = 480;
    const p = cameraPathForShot(shot({ cameraMovement: "truck_right", durationSec: 2, focalLengthMm: 35 }));
    const c = compileCameraFor2D(p, { durationSec: 2, fps: 30, outW, outH });
    render("geom", `${prepareCanvasFilter(c.workW, c.workH)},${c.filter},format=yuv420p`, 2, 30);
    const frameAt = (i: number, name: string) =>
      execFileSync(FF, ["-y", "-hide_banner", "-loglevel", "error", "-i", "geom.mp4", "-vf", `select=eq(n\\,${i})`, "-frames:v", "1", name], { cwd: dir });
    const refAt = (t: number, name: string) => {
      const k = evaluateCamera(p, t);
      const w = c.workW / k.zoom;
      const h = c.workH / k.zoom;
      const x = k.cx * c.workW - w / 2;
      const y = k.cy * c.workH - h / 2;
      execFileSync(FF, ["-y", "-hide_banner", "-loglevel", "error", "-i", "still.png", "-vf",
        `${prepareCanvasFilter(c.workW, c.workH)},crop=${Math.round(w)}:${Math.round(h)}:${Math.round(x)}:${Math.round(y)},scale=${outW}:${outH}:flags=bicubic`,
        "-frames:v", "1", name], { cwd: dir });
    };
    for (const [i, t, wrongT] of [[0, 0, 1], [30, 30 / 59, 0], [59, 1, 0]] as const) {
      frameAt(i, `f${i}.png`);
      refAt(t, `r${i}.png`);
      refAt(wrongT, `w${i}.png`);
      const good = psnrPair(`f${i}.png`, `r${i}.png`);
      const bad = psnrPair(`f${i}.png`, `w${i}.png`);
      assert.ok(good > bad + 3, `frame ${i}: matched ${good.toFixed(1)} dB vs wrong ${bad.toFixed(1)} dB`);
      assert.ok(good > 24, `frame ${i}: ${good.toFixed(1)} dB`);
    }
  });

  it("smoother than legacy zoompan: fewer stall frames and lower roughness (3s 1080x1920)", (t) => {
    const W = 1080, H = 1920, FPS = 30, DUR = 3;
    const stats = (v: number[]) => {
      const d = v.slice(2); // skip frame 0 and legacy's first-frame init jump
      const med = [...d].sort((a, b) => a - b)[Math.floor(d.length / 2)];
      const stalls = d.filter((x) => x < 0.15 * med).length / d.length;
      const mean = d.reduce((a, b) => a + b, 0) / d.length;
      const cv = Math.sqrt(d.reduce((a, b) => a + (b - mean) ** 2, 0) / d.length) / mean;
      let rough = 0;
      for (let i = 1; i < d.length - 1; i++) rough += Math.abs(d[i] - (d[i - 1] + d[i + 1]) / 2);
      rough /= (d.length - 2) * mean;
      return { stalls, cv, rough };
    };
    const legacyVf = `scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase,crop=${W * 2}:${H * 2},${kenBurnsZoompan("pan_left", DUR, FPS, W, H)},format=yuv420p`;
    const legacySec = render("legacy_pan_left", legacyVf, DUR, FPS);
    const legacy = stats(ydif("legacy_pan_left"));
    t.diagnostic(`legacy pan_left: ${legacySec.toFixed(2)}s stalls=${legacy.stalls.toFixed(3)} cv=${legacy.cv.toFixed(3)} rough=${legacy.rough.toFixed(3)}`);
    for (const m of ["push_in", "pan_left", "truck_left"] as const) {
      const p = cameraPathForShot(shot({ cameraMovement: m, durationSec: DUR }));
      const c = compileCameraFor2D(p, { durationSec: DUR, fps: FPS, outW: W, outH: H });
      const sec = render(`vc_${m}`, `${prepareCanvasFilter(c.workW, c.workH)},${c.filter},format=yuv420p`, DUR, FPS);
      const v = ydif(`vc_${m}`);
      assert.equal(v.length, DUR * FPS);
      const s = stats(v);
      t.diagnostic(`virtualCamera ${m}: ${sec.toFixed(2)}s stalls=${s.stalls.toFixed(3)} cv=${s.cv.toFixed(3)} rough=${s.rough.toFixed(3)}`);
      assert.ok(s.stalls < legacy.stalls, `${m} stalls ${s.stalls} !< legacy ${legacy.stalls}`);
      assert.ok(s.rough < legacy.rough / 5, `${m} roughness ${s.rough} vs legacy ${legacy.rough}`);
      assert.ok(sec < 20, `${m} render ${sec}s`);
    }
    // Alternative measured strategy (supersampled zoompan) stays smoother than legacy but rougher than perspective.
    const p = cameraPathForShot(shot({ cameraMovement: "pan_left", durationSec: DUR }));
    const z = compileCameraWithStrategy(p, { durationSec: DUR, fps: FPS, outW: W, outH: H, strategy: "zoompan", supersample: 4 });
    const zsec = render("zp4_pan_left", `${prepareCanvasFilter(z.workW, z.workH)},${z.filter},format=yuv420p`, DUR, FPS);
    const zs = stats(ydif("zp4_pan_left"));
    t.diagnostic(`zoompan@4x pan_left: ${zsec.toFixed(2)}s stalls=${zs.stalls.toFixed(3)} cv=${zs.cv.toFixed(3)} rough=${zs.rough.toFixed(3)}`);
    assert.ok(zs.rough < legacy.rough);
  });
});
