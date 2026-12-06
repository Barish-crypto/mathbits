/**
 * M19 local demos — scene save, prompt-to-world, offline CPU render, honesty labels.
 * Usage: npx tsx scripts/m19-virtual-production-demos.ts
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  VirtualAnimationEngine,
  VirtualCameraEngine,
  VirtualLightingEngine,
  VirtualWorldEngine,
} from "../src/virtualProduction/engines/index.js";
import { promptToWorld } from "../src/virtualProduction/promptToWorld.js";
import { storyboardToScenes } from "../src/virtualProduction/storyboardToScenes.js";
import { renderSceneJob } from "../src/virtualProduction/sceneStudio.js";
import { saveVirtualScene } from "../src/virtualProduction/scene/store.js";
import { probeVpHardware } from "../src/virtualProduction/hardwareCaps.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const demoRoot = path.resolve(__dirname, "../outputs/virtual_studio/demos/m19");

async function main() {
  fs.mkdirSync(demoRoot, { recursive: true });
  const hw = probeVpHardware({
    gpuName: process.env.VP_GPU_NAME || "NVIDIA GeForce GTX 1660",
    gpuVramMiB: Number(process.env.VP_GPU_VRAM_MIB) || 6144,
  });
  console.log("Hardware", {
    cpu: hw.cpuModel,
    memGiB: hw.totalMemGiB,
    gpu: hw.gpu.name,
    caps: hw.caps,
  });

  const world = new VirtualWorldEngine();
  let scene = world.createDefaultScene({
    topic: "M19 demo product set",
    mode: "true3d",
    durationSec: 3,
    width: 360,
    height: 640,
    fps: 24,
    name: "M19 demo true3d",
  });
  scene = new VirtualCameraEngine().setActiveState(scene, { move: "orbit", fovDeg: 42 });
  scene = new VirtualAnimationEngine().withSubjectDemoAnimation(scene);
  scene = new VirtualLightingEngine().setIntensity(scene, "light-key", 1.4);
  const scenePath = saveVirtualScene(scene);
  console.log("Saved scene", scenePath);

  const job = await renderSceneJob({ scene, jobId: "m19-demo-true3d" });
  console.log("Render", {
    jobId: job.jobId,
    outputPath: job.outputPath,
    frames: job.frameCount,
    gate: job.gatePassed,
    ffprobe: job.ffprobeDurationSec,
    renderer: job.renderer,
    gpuOffline: job.gpuOffline,
  });
  const demoMp4 = path.join(demoRoot, "m19-demo-true3d.mp4");
  fs.copyFileSync(job.outputPath, demoMp4);

  const p2w = await promptToWorld({
    prompt: "vertical cinematic box orbit studio",
    mock: true,
    durationSec: 3,
    persist: true,
  });
  console.log("Prompt-to-world", p2w.scene.id, p2w.sourceUsed);

  const sb = storyboardToScenes({
    topic: "M19 storyboard demo",
    persist: true,
    beats: [
      { title: "Hook", description: "dolly in", durationSec: 2 },
      { title: "CTA", description: "orbit", durationSec: 2 },
    ],
  });
  console.log("Storyboard scenes", sb.scenes.map((s) => s.id));

  const manifest = {
    createdAt: new Date().toISOString(),
    hardware: hw,
    demoMp4,
    scenePath,
    job,
    promptToWorldSceneId: p2w.scene.id,
    storyboardSceneIds: sb.scenes.map((s) => s.id),
    honesty: {
      offlineRenderer: "cpu_software",
      gpuOffline: "unimplemented",
      interactiveViewport: "real_projection",
      audioMux: "UNIMPLEMENTED in M19 VP path — use VoiceEditor/free-produce classic when needed",
    },
  };
  fs.writeFileSync(path.join(demoRoot, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log("Demo manifest", path.join(demoRoot, "manifest.json"));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
