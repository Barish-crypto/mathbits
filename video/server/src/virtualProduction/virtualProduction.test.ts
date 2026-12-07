/**
 * M15.6V Virtual Production — unit + integration tests.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  assertNoThirteenthAgent,
  VIRTUAL_PRODUCTION_AGENT_MAP,
  storyboardCameraPlanHints,
  toVideoGeneratorInput,
} from "./agentMapping.js";
import {
  assertCameraPlanValid,
  buildFallbackCameraPlan,
  clampDuration,
  clampFps,
  normalizeCameraPlan,
  normalizeShotCoverage,
} from "./cameraPlan.js";
import {
  clampFovDeg,
  evaluateCamera,
  fovToFocalLength,
  length,
  normalize,
  projectPoint,
} from "./cinemaCamera.js";
import { encodeFramesToMp4, ffprobeDurationSec } from "./framesToMp4.js";
import {
  evaluateSharedFfprobeGate,
  virtualStudioFfprobeGateOpts,
} from "../rendering/sharedFfprobeGate.js";
import { render25dFrame } from "./render25d.js";
import { renderTrue3dFrame } from "./renderTrue3d.js";
import { buildTimeline, frameCountFor, shotAtTime } from "./timeline.js";
import { buildDefaultWorld } from "./world.js";
import { writePpmFile } from "./ppm.js";
import { expectedAgentCount } from "../agents/agentRegistry.js";
import { VideoGeneratorAgent } from "../agents/videoGenerator.js";
import { VirtualStudioComposeError } from "./types.js";

describe("M15.6V CameraPlan schema (C)", () => {
  it("builds fallback with coverage", () => {
    const plan = buildFallbackCameraPlan({ topic: "test", durationSec: 9, mode: "2.5d" });
    assertCameraPlanValid(plan);
    assert.equal(plan.shots.length, 3);
    assert.equal(plan.shots[0].startSec, 0);
    assert.equal(plan.shots[plan.shots.length - 1].endSec, 9);
    assert.equal(plan.source, "fallback");
  });

  it("normalizes messy JSON", () => {
    const plan = normalizeCameraPlan({
      durationSec: 5,
      mode: "true3d",
      shots: [
        {
          id: "a",
          startSec: 0,
          endSec: 2,
          camera: { move: "orbit", position: { x: 0, y: 1, z: 3 }, lookAt: { x: 0, y: 1, z: 0 } },
        },
        {
          id: "b",
          startSec: 2,
          endSec: 5,
          camera: { move: "dolly_in", fovDeg: 40 },
        },
      ],
    });
    assert.equal(plan.mode, "true3d");
    assert.equal(plan.version, "1.0");
    assert.ok(plan.shots.length >= 2);
  });

  it("assertCameraPlanValid rejects non-finite durationSec", () => {
    const plan = buildFallbackCameraPlan({ topic: "t", durationSec: 4 });
    assert.throws(() => assertCameraPlanValid({ ...plan, durationSec: Number.NaN }));
    assert.throws(() => assertCameraPlanValid({ ...plan, durationSec: Number.POSITIVE_INFINITY }));
  });

  it("clamps NaN / non-finite duration to a safe fallback", () => {
    const fromNaN = buildFallbackCameraPlan({ topic: "nan", durationSec: Number.NaN });
    assert.ok(Number.isFinite(fromNaN.durationSec));
    assert.ok(fromNaN.durationSec >= 2 && fromNaN.durationSec <= 60);
    const coerced = normalizeCameraPlan({ durationSec: "nope", shots: [] });
    assert.ok(Number.isFinite(coerced.durationSec));
  });

  it("clampFps/clampDuration reject Infinity", () => {
    assert.equal(clampFps(Number.POSITIVE_INFINITY), 24);
    assert.equal(clampFps(Number.NaN), 24);
    assert.equal(clampFps(30), 30);
    assert.equal(clampDuration(Number.POSITIVE_INFINITY), 8);
    assert.equal(clampDuration(Number.NaN), 8);
  });

  it("normalizeShotCoverage rejects non-finite shot times / duration", () => {
    const out = normalizeShotCoverage(
      [
        {
          id: "bad",
          startSec: Number.NaN,
          endSec: Number.POSITIVE_INFINITY,
          camera: {
            position: { x: 0, y: 1, z: 4 },
            lookAt: { x: 0, y: 1, z: 0 },
            fovDeg: 45,
            move: "static",
          },
        },
      ],
      Number.NaN
    );
    assert.ok(out.length >= 1);
    for (const s of out) {
      assert.ok(Number.isFinite(s.startSec));
      assert.ok(Number.isFinite(s.endSec));
      assert.ok(s.endSec > s.startSec);
    }
    assert.ok(out[out.length - 1]!.endSec <= 8 + 1e-6);
  });
});

describe("M15.6V cinema camera (B)", () => {
  it("evaluates dolly_in toward lookAt", () => {
    const base = {
      position: { x: 0, y: 1, z: 4 },
      lookAt: { x: 0, y: 1, z: 0 },
      fovDeg: 45,
      move: "dolly_in" as const,
    };
    const end = evaluateCamera(base, 1);
    assert.ok(end.position.z < base.position.z);
  });

  it("projects a visible point", () => {
    const p = projectPoint(
      { x: 0, y: 1, z: 0 },
      {
        position: { x: 0, y: 1.2, z: 4 },
        lookAt: { x: 0, y: 1, z: 0 },
        fovDeg: 45,
        move: "static",
      },
      9 / 16
    );
    assert.equal(p.visible, true);
  });

  it("camera math rejects NaN t/fov/aspect", () => {
    assert.equal(clampFovDeg(Number.NaN), 45);
    assert.equal(clampFovDeg(Number.NaN, Number.POSITIVE_INFINITY), 45);
    assert.ok(Number.isFinite(fovToFocalLength(Number.NaN)));
    const base = {
      position: { x: 0, y: 1.2, z: 4 },
      lookAt: { x: 0, y: 1, z: 0 },
      fovDeg: Number.NaN,
      move: "dolly_in" as const,
    };
    const cam = evaluateCamera(base, Number.NaN);
    assert.ok(Number.isFinite(cam.position.z));
    const p = projectPoint({ x: 0, y: 1, z: 0 }, { ...base, fovDeg: Number.NaN }, Number.NaN);
    assert.equal(p.visible, true);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  });

  it("normalize/length reject non-finite vector components", () => {
    assert.equal(length({ x: Number.NaN, y: 0, z: 0 }), 0);
    const n = normalize({ x: Number.POSITIVE_INFINITY, y: 0, z: 0 });
    assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.z));
  });
});

describe("M15.6V world + renderers (A/E/F/G)", () => {
  it("builds world layers and meshes", () => {
    const w = buildDefaultWorld({ topic: "xam", mode: "true3d" });
    assert.ok(w.layers.length >= 3);
    assert.ok(w.meshes.length >= 2);
  });

  it("timeline frame count matches duration*fps", () => {
    const plan = buildFallbackCameraPlan({ topic: "t", durationSec: 4, fps: 24 });
    assert.equal(frameCountFor(plan), 96);
    const frames = buildTimeline(plan);
    assert.equal(frames.length, 96);
    assert.ok(frames[0].camera.position.z > 0);
  });

  it("timeline + fallback reject NaN duration/fps/geometry", () => {
    const broken = {
      ...buildFallbackCameraPlan({ topic: "nan" }),
      durationSec: Number.NaN,
      fps: Number.NaN,
    };
    assert.equal(frameCountFor(broken), 192); // 8s * 24fps fallback
    assert.equal(buildTimeline(broken).length, 192);

    const plan = buildFallbackCameraPlan({
      topic: "nan-geo",
      durationSec: Number.NaN,
      fps: Number.NaN,
      width: Number.NaN,
      height: Number.NaN,
    });
    assert.equal(plan.durationSec, 8);
    assert.equal(plan.fps, 24);
    assert.equal(plan.width, 540);
    assert.equal(plan.height, 960);
  });

  it("shotAtTime rejects non-finite time / shot bounds", () => {
    const plan = buildFallbackCameraPlan({ topic: "shot-t", durationSec: 6, fps: 24 });
    const ok = shotAtTime(plan, 1.5);
    assert.ok(ok?.id);
    const nanT = shotAtTime(plan, Number.NaN);
    assert.ok(nanT?.id);
    const messy = {
      ...plan,
      shots: [
        { ...plan.shots[0], startSec: Number.NaN, endSec: Number.POSITIVE_INFINITY },
        ...plan.shots.slice(1),
      ],
    };
    const fallback = shotAtTime(messy, 2);
    assert.ok(fallback?.id);
  });

  it("2.5D and true3D write RGB buffers", () => {
    const plan = buildFallbackCameraPlan({
      topic: "buf",
      durationSec: 2,
      mode: "2.5d",
      width: 64,
      height: 96,
      fps: 24,
    });
    const world = buildDefaultWorld({ topic: "buf" });
    const frame = buildTimeline(plan)[0];
    const a = render25dFrame(world, frame, 64, 96);
    assert.equal(a.length, 64 * 96 * 3);
    const b = renderTrue3dFrame(world, frame, 64, 96);
    assert.equal(b.length, 64 * 96 * 3);
  });
});

describe("M15.6V agent mapping (J) — no 13th agent", () => {
  it("catalog stays at 12 and mapping resolves", () => {
    assert.equal(expectedAgentCount(), 12);
    assertNoThirteenthAgent();
    assert.equal(VIRTUAL_PRODUCTION_AGENT_MAP.composeMp4, "VideoGeneratorAgent");
  });

  it("VideoGeneratorAgent accepts VP composedOutput", async () => {
    const plan = buildFallbackCameraPlan({ topic: "map", durationSec: 3 });
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vp-compose-"));
    const outputPath = path.join(tmp, "fake.mp4");
    fs.writeFileSync(outputPath, Buffer.alloc(128, 1));
    const fake = {
      jobId: "vp-test",
      plan,
      outputPath,
      frameCount: 10,
      mode: "2.5d" as const,
      durationSec: 3,
      providerHints: ["test"],
      workDir: tmp,
      gatePassed: true,
    };
    const input = toVideoGeneratorInput(fake);
    const hints = storyboardCameraPlanHints(plan);
    assert.equal(hints.shotCount, 3);
    const agent = new VideoGeneratorAgent();
    const out = await agent.execute(input, {
      jobId: "j",
      workflowId: "w",
      userId: "u",
      budgetCents: 0,
      spentCents: 0,
      logger: () => {},
    });
    assert.equal(out.success, true);
    assert.ok(out.data?.clips[0].clipUrl.includes("fake.mp4"));
    assert.equal(out.data?.clips[0].provider, "virtual_studio_ffmpeg");
  });

  it("VideoGeneratorAgent fails when composedOutput path is missing", async () => {
    const plan = buildFallbackCameraPlan({ topic: "miss", durationSec: 2 });
    const fake = {
      jobId: "vp-miss",
      plan,
      outputPath: path.join(os.tmpdir(), "vp-definitely-missing-compose.mp4"),
      frameCount: 1,
      mode: "2.5d" as const,
      durationSec: 2,
      providerHints: ["test"],
      workDir: os.tmpdir(),
    };
    const agent = new VideoGeneratorAgent();
    const out = await agent.execute(toVideoGeneratorInput(fake), {
      jobId: "j",
      workflowId: "w",
      userId: "u",
      budgetCents: 0,
      spentCents: 0,
      logger: () => {},
    });
    assert.equal(out.success, false);
    assert.ok(String(out.error || "").includes("composed_output_missing"));
  });
});

describe("M15.6V FFmpeg frames→MP4 (H)", () => {
  it("encodes a short PPM sequence and ffprobes", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vp-frames-"));
    const w = 64;
    const h = 96;
    const fps = 24;
    const n = 24; // 1s
    for (let i = 0; i < n; i++) {
      const buf = Buffer.alloc(w * h * 3);
      for (let p = 0; p < buf.length; p += 3) {
        buf[p] = (i * 10) % 255;
        buf[p + 1] = 80;
        buf[p + 2] = 160;
      }
      writePpmFile(path.join(dir, `frame_${String(i).padStart(6, "0")}.ppm`), w, h, buf);
    }
    const out = path.join(dir, "out.mp4");
    await encodeFramesToMp4({ framesDir: dir, outputPath: out, fps });
    assert.ok(fs.existsSync(out));
    const dur = await ffprobeDurationSec(out);
    assert.ok(dur != null && dur >= 0.8 && dur <= 1.4, `ffprobe=${dur}`);
    const gate = await evaluateSharedFfprobeGate(virtualStudioFfprobeGateOpts(out, 1));
    assert.equal(gate.passed, true, gate.failReasons.join(","));
  });
});

describe("P0 VS compose honesty", () => {
  it("VirtualStudioComposeError carries failed status + reasons", () => {
    const err = new VirtualStudioComposeError("vp_ffprobe_gate_failed:not_h264:mpeg4", {
      jobId: "vp-x",
      outputPath: "C:/tmp/x.mp4",
      failReasons: ["not_h264:mpeg4"],
    });
    assert.equal(err.status, "failed");
    assert.equal(err.jobId, "vp-x");
    assert.deepEqual(err.failReasons, ["not_h264:mpeg4"]);
  });
});

describe("VS video deep-link resolve", () => {
  it("rejects traversal and missing ids", async () => {
    const { resolveVirtualStudioVideoPath } = await import("./studio.js");
    assert.equal(resolveVirtualStudioVideoPath("../secret"), null);
    assert.equal(resolveVirtualStudioVideoPath(""), null);
    assert.equal(resolveVirtualStudioVideoPath("no-such-vp-job-zzz"), null);
  });

  it("resolves existing demo mp4 when present", async () => {
    const { resolveVirtualStudioVideoPath, listVirtualStudioOutputs } = await import("./studio.js");
    const first = listVirtualStudioOutputs()[0];
    if (!first) return; // demos optional in CI sandboxes
    const resolved = resolveVirtualStudioVideoPath(first.jobId);
    assert.ok(resolved);
    assert.ok(resolved!.toLowerCase().endsWith(".mp4"));
    assert.equal(path.resolve(resolved!), path.resolve(first.outputPath));
  });
});
