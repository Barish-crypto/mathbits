import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { promisify } from "node:util";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { renderTrue3dFrame } from "../virtualProduction/renderTrue3d.js";
import {
  DEFAULT_PALETTE,
  buildConceptScene,
  cameraForMovement,
  parsePalette,
  proceduralAvailable,
  renderProceduralShot,
  worldAt,
} from "./proceduralShot.js";
import type { CameraMovement } from "./types.js";

const execFileAsync = promisify(execFile);

describe("parsePalette", () => {
  it("parses hex and colour words, falls back to the default palette", () => {
    assert.deepEqual(parsePalette(["#ff8000", "warm amber"]), [
      [255, 128, 0],
      [255, 176, 0],
    ]);
    assert.deepEqual(parsePalette([]), [...DEFAULT_PALETTE]);
    assert.deepEqual(parsePalette(["unknownword"]), [...DEFAULT_PALETTE]);
    assert.equal(parsePalette(["teal"]).length, DEFAULT_PALETTE.length);
  });
});

describe("cameraForMovement", () => {
  const moving: CameraMovement[] = [
    "push_in", "pull_out", "pan_left", "pan_right", "tilt_up", "tilt_down", "dolly_in", "dolly_out",
    "truck_left", "truck_right", "orbit_left", "orbit_right", "crane_up", "crane_down", "tracking", "handheld_drift",
  ];
  for (const m of moving) {
    it(`${m}: camera state changes between u=0 and u=1`, () => {
      const a = cameraForMovement(m, 0);
      const b = cameraForMovement(m, 1);
      assert.notDeepEqual(a, b);
    });
  }
  it("static does not move; dolly_in moves toward the subject; orbit keeps distance", () => {
    assert.deepEqual(cameraForMovement("static", 0), cameraForMovement("static", 1));
    assert.ok(cameraForMovement("dolly_in", 1).position.z < cameraForMovement("dolly_in", 0).position.z);
    const d = (u: number) => {
      const c = cameraForMovement("orbit_right", u);
      return Math.hypot(c.position.x - c.lookAt.x, c.position.z - c.lookAt.z);
    };
    assert.ok(Math.abs(d(0) - d(1)) < 1e-9);
    assert.ok(cameraForMovement("orbit_left", 1).position.x !== cameraForMovement("orbit_left", 0).position.x);
  });
  it("eases: midpoint of a smoothstep dolly is the arithmetic midpoint, quarter is not linear", () => {
    const z = (u: number) => cameraForMovement("dolly_in", u).position.z;
    assert.ok(Math.abs(z(0.5) - (z(0) + z(1)) / 2) < 1e-9);
    assert.ok(Math.abs(z(0.25) - (z(0) + (z(1) - z(0)) * 0.25)) > 0.05);
  });
});

describe("buildConceptScene / worldAt", () => {
  it("is deterministic per label and differs across labels", () => {
    const p = parsePalette(["navy", "gold", "teal"]);
    assert.deepEqual(buildConceptScene(p, "a"), buildConceptScene(p, "a"));
    assert.notDeepEqual(buildConceptScene(p, "a").floaters, buildConceptScene(p, "b").floaters);
  });
  it("applies depth fog: far meshes are closer to the fog colour than near ones", () => {
    const scene = buildConceptScene(parsePalette(["navy", "gold", "teal"]), "fog");
    const cam = cameraForMovement("static", 0);
    const w = worldAt(scene, 0, cam);
    const dist = (c: number[]) => Math.hypot(c[0] - scene.fog[0], c[1] - scene.fog[1], c[2] - scene.fog[2]);
    const near = w.meshes.find((m) => m.id === "tile-0-4")!;
    const far = w.meshes.find((m) => m.id === "tile--12--34")!;
    assert.ok(dist(far.color) < dist(near.color));
  });
  it("M19 raster produces a different image when the camera moves", () => {
    const scene = buildConceptScene(parsePalette(["navy", "gold", "teal"]), "raster");
    const frame = (u: number) => {
      const camera = cameraForMovement("orbit_left", u);
      return renderTrue3dFrame(worldAt(scene, 0, camera), { index: 0, timeSec: 0, shotId: "s", shotLocalT: u, camera }, 54, 96);
    };
    assert.equal(frame(0).length, 54 * 96 * 3);
    assert.notDeepEqual(frame(0), frame(1));
  });
});

const ffOk = proceduralAvailable();

describe("renderProceduralShot — smoke (tiny)", { skip: ffOk ? false : "ffmpeg not found" }, () => {
  let dir = "";
  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "m30-proc-"));
  });
  after(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  async function frameRgb(file: string, index: number, w: number, h: number): Promise<Buffer> {
    const { stdout } = await execFileAsync(
      getFFmpegCommand(),
      ["-v", "error", "-i", file, "-vf", `select=eq(n\\,${index})`, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
      { windowsHide: true, encoding: "buffer", maxBuffer: 16 * 1024 * 1024 }
    );
    assert.equal(stdout.length, w * h * 3);
    return stdout;
  }

  it("renders true_3d frames with a moving camera (first ≠ last), upscaled to out size", async () => {
    const outPath = path.join(dir, "orbit.mp4");
    const r = await renderProceduralShot({
      durationSec: 0.5, fps: 12, outW: 96, outH: 160, movement: "orbit_left",
      palette: ["navy", "gold", "#3cc8dc"], outPath, label: "smoke", renderScale: 0.5,
    });
    assert.equal(r.motionClass, "true_3d");
    assert.equal(r.frames, 6);
    assert.equal(r.renderW, 48);
    assert.equal(r.renderH, 80);
    assert.ok(r.renderMs >= r.rasterMs && r.rasterMs >= 0);
    assert.ok(fs.existsSync(outPath));

    const { stdout } = await execFileAsync(
      getFFprobeCommand(),
      ["-v", "error", "-select_streams", "v:0", "-count_frames", "-show_entries", "stream=width,height,pix_fmt,nb_read_frames", "-of", "json", outPath],
      { windowsHide: true }
    );
    const s = (JSON.parse(stdout) as { streams: Array<{ width: number; height: number; pix_fmt: string; nb_read_frames: string }> }).streams[0];
    assert.equal(s.width, 96);
    assert.equal(s.height, 160);
    assert.equal(s.pix_fmt, "yuv420p");
    assert.equal(Number(s.nb_read_frames), 6);

    const first = await frameRgb(outPath, 0, 96, 160);
    const last = await frameRgb(outPath, 5, 96, 160);
    let diff = 0;
    for (let i = 0; i < first.length; i++) diff += Math.abs(first[i] - last[i]);
    const mad = diff / first.length;
    assert.ok(mad > 2, `mean abs diff first/last = ${mad.toFixed(2)}`);
  });
});
