/**
 * M19 Virtual Production engines — DoD proofs (scene I/O, camera, lighting, animation).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  VirtualAnimationEngine,
  VirtualCameraEngine,
  VirtualLightingEngine,
  VirtualRenderEngine,
  VirtualWorldEngine,
} from "./engines/index.js";
import { probeVpHardware, applyHardwareCapsToGeometry } from "./hardwareCaps.js";
import { saveVirtualScene, loadVirtualScene } from "./scene/store.js";
import { promptToWorld } from "./promptToWorld.js";
import { storyboardToScenes } from "./storyboardToScenes.js";
import { assertNoThirteenthAgent } from "./agentMapping.js";
import { expectedAgentCount } from "../agents/agentRegistry.js";

describe("M19 hardware caps", () => {
  it("probes host without assuming dual/120GB", () => {
    const h = probeVpHardware({ gpuName: "NVIDIA GeForce GTX 1660", gpuVramMiB: 6144 });
    assert.ok(h.totalMemGiB > 8 && h.totalMemGiB < 200);
    assert.equal(h.gpu.provenForOfflineRender, false);
    assert.equal(h.caps.gpuOffline, "unimplemented");
    assert.equal(h.caps.offlineRenderer, "cpu_software");
    const g = applyHardwareCapsToGeometry({ width: 4000, height: 4000, durationSec: 60, fps: 60 });
    assert.ok(g.width <= h.caps.maxOfflineWidth);
    assert.ok(g.height <= h.caps.maxOfflineHeight);
    assert.ok(g.durationSec <= h.caps.maxOfflineDurationSec);
  });
});

describe("M19 scene save/reopen", () => {
  it("round-trips structured scene JSON", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "m19-scene-"));
    const world = new VirtualWorldEngine();
    const scene = world.createDefaultScene({ topic: "save-test", mode: "true3d", durationSec: 3 });
    const fp = saveVirtualScene(scene, root);
    assert.ok(fs.existsSync(fp));
    const loaded = loadVirtualScene(scene.id, root);
    assert.equal(loaded.version, "m19.1");
    assert.equal(loaded.objects.length, scene.objects.length);
    assert.equal(loaded.cameras[0].state.fovDeg, scene.cameras[0].state.fovDeg);
  });
});

describe("M19 VirtualCameraEngine", () => {
  it("FOV changes perspective projection (not a zoom filter stub)", () => {
    const cam = new VirtualCameraEngine();
    const ok = cam.fovAffectsProjection(
      { x: 0.5, y: 1, z: 0 },
      {
        position: { x: 0, y: 1.2, z: 4 },
        lookAt: { x: 0, y: 1, z: 0 },
        fovDeg: 45,
        move: "static",
      },
      9 / 16
    );
    assert.equal(ok, true);
  });
});

describe("M19 VirtualLightingEngine + Render", () => {
  it("lighting intensity changes rendered luminance", () => {
    const world = new VirtualWorldEngine();
    let scene = world.createDefaultScene({ topic: "light-test", mode: "true3d" });
    const lights = new VirtualLightingEngine();
    const render = new VirtualRenderEngine();
    scene = lights.setIntensity(scene, "light-key", 0.2);
    const dark = render.renderFrameRgb(scene, 0, 160, 280);
    scene = lights.setIntensity(scene, "light-key", 2.5);
    const bright = render.renderFrameRgb(scene, 0, 160, 280);
    assert.ok(render.meanLuminance(bright) > render.meanLuminance(dark) + 2);
  });

  it("object transform changes frame bytes", () => {
    const world = new VirtualWorldEngine();
    let scene = world.createDefaultScene({ topic: "xform-test", mode: "true3d" });
    const render = new VirtualRenderEngine();
    const a = render.renderFrameRgb(scene, 0, 120, 200);
    scene = world.setObjectTransform(scene, "obj-subject", { position: { x: 1.5, y: 0.7, z: 0 } });
    const b = render.renderFrameRgb(scene, 0, 120, 200);
    assert.notDeepEqual(Buffer.from(a), Buffer.from(b));
  });

  it("camera FOV changes offline frame bytes", () => {
    const world = new VirtualWorldEngine();
    let scene = world.createDefaultScene({ topic: "fov-test", mode: "true3d" });
    const cam = new VirtualCameraEngine();
    const render = new VirtualRenderEngine();
    scene = cam.setActiveState(scene, { fovDeg: 25, move: "static" });
    const narrow = render.renderFrameRgb(scene, 0, 120, 200);
    scene = cam.setActiveState(scene, { fovDeg: 80, move: "static" });
    const wide = render.renderFrameRgb(scene, 0, 120, 200);
    assert.notDeepEqual(Buffer.from(narrow), Buffer.from(wide));
  });
});

describe("M19 VirtualAnimationEngine", () => {
  it("evaluates object keyframes over time", () => {
    const world = new VirtualWorldEngine();
    let scene = world.createDefaultScene({ topic: "anim-test", mode: "true3d", durationSec: 4 });
    const anim = new VirtualAnimationEngine();
    scene = anim.withSubjectDemoAnimation(scene);
    const t0 = anim.evaluateScene(scene, 0);
    const t1 = anim.evaluateScene(scene, 2);
    const p0 = t0.objects.find((o) => o.id === "obj-subject")!.transform.position;
    const p1 = t1.objects.find((o) => o.id === "obj-subject")!.transform.position;
    assert.ok(Math.abs(p0.y - p1.y) > 0.05 || Math.abs(p0.x - p1.x) > 0.05);
  });
});

describe("M19 prompt-to-world + storyboard", () => {
  it("promptToWorld builds a savable true3d scene via M17.1", async () => {
    const out = await promptToWorld({
      prompt: "cinematic product box orbit",
      mock: true,
      persist: false,
      durationSec: 3,
    });
    assert.equal(out.scene.version, "m19.1");
    assert.ok(out.scene.objects.length >= 3);
    assert.equal(out.spendCents, 0);
    assert.ok(out.sourceUsed.length >= 1);
  });

  it("storyboardToScenes materializes beats", () => {
    const out = storyboardToScenes({
      topic: "demo",
      persist: false,
      beats: [
        { title: "Hook", description: "dolly in", durationSec: 2 },
        { title: "CTA", description: "orbit", durationSec: 2 },
      ],
    });
    assert.equal(out.scenes.length, 2);
    assert.equal(out.mappedAgent, "StoryboardAgent");
    assert.equal(out.scenes[0].meta.source, "storyboard");
  });
});

describe("M19 agent count invariant", () => {
  it("still exactly 12 agents", () => {
    assert.equal(expectedAgentCount(), 12);
    assertNoThirteenthAgent();
  });
});
