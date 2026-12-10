/**
 * M8.3 — Real 2D/3D Visual Output Renderer for All 4 Required Demonstrations
 * Generates inspectable PNG (3D Z-buffered) and SVG (2D / fallback) files in data/m83_demos/.
 */
import fs from "node:fs";
import path from "node:path";
import { M83UniversalExperienceEngine } from "../src/m83/index.js";

const outDir = path.resolve(process.cwd(), "data", "m83_demos");
fs.mkdirSync(outDir, { recursive: true });

const engine = new M83UniversalExperienceEngine();

// A. Bitcoin Mining (2D default + 3D spatial chain after real SHA-256 step)
const btc = engine.createExperience({ topic: "Thuật toán Bitcoin", prefer3D: false, width: 800, height: 450 });
engine.controlExperience(btc.experienceId, { action: "sync_simulation_step", simSteps: 20 });
const btcSvg = engine.renderArtifact(btc.experienceId, "svg");
fs.writeFileSync(path.join(outDir, "demo_a_bitcoin_2d.svg"), btcSvg.svg!, "utf-8");

engine.controlExperience(btc.experienceId, { action: "set_renderer", renderer: "3d" });
engine.controlExperience(btc.experienceId, { action: "apply_preset", presetId: "chain_iso" });
const btcPng = engine.renderArtifact(btc.experienceId, "png");
fs.writeFileSync(path.join(outDir, "demo_a_bitcoin_3d.png"), Buffer.from(btcPng.pngBase64!, "base64"));

// B. Neural Network (3D layered + weight adjustment)
const nn = engine.createExperience({ topic: "Mạng nơ-ron nhân tạo", prefer3D: true, width: 800, height: 450 });
engine.controlExperience(nn.experienceId, { action: "update_simulation_param", simParameters: { w11: 1.8 } });
const nnPng = engine.renderArtifact(nn.experienceId, "png");
fs.writeFileSync(path.join(outDir, "demo_b_neural_3d.png"), Buffer.from(nnPng.pngBase64!, "base64"));

// C. DNA Structure (3D Double Helix + WebGL 2D Fallback)
const dna = engine.createExperience({ topic: "DNA Structure Double Helix", prefer3D: true, width: 800, height: 450 });
const dnaPng = engine.renderArtifact(dna.experienceId, "png");
fs.writeFileSync(path.join(outDir, "demo_c_dna_3d.png"), Buffer.from(dnaPng.pngBase64!, "base64"));

engine.controlExperience(dna.experienceId, { action: "trigger_2d_fallback" });
const dnaFallbackSvg = engine.renderArtifact(dna.experienceId, "svg");
fs.writeFileSync(path.join(outDir, "demo_c_dna_2d_fallback.svg"), dnaFallbackSvg.svg!, "utf-8");

// D. Solar System (3D Orbital after motion step)
const solar = engine.createExperience({ topic: "Solar System Planetary Orbits", prefer3D: true, width: 800, height: 450 });
engine.controlExperience(solar.experienceId, { action: "step", stepMs: 1200 });
const solarPng = engine.renderArtifact(solar.experienceId, "png");
fs.writeFileSync(path.join(outDir, "demo_d_solar_3d.png"), Buffer.from(solarPng.pngBase64!, "base64"));

const statsBeforeDispose = engine.getResourceStats();
engine.disposeExperience(btc.experienceId);
engine.disposeExperience(nn.experienceId);
engine.disposeExperience(dna.experienceId);
engine.disposeExperience(solar.experienceId);
const statsAfterDispose = engine.getResourceStats();

const report = {
  demos: {
    bitcoin2dSvg: { file: "data/m83_demos/demo_a_bitcoin_2d.svg", durationMs: btcSvg.durationMs },
    bitcoin3dPng: { file: "data/m83_demos/demo_a_bitcoin_3d.png", bytes: btcPng.pngBytes, triangles: btcPng.trianglesRasterized, durationMs: btcPng.durationMs },
    neural3dPng: { file: "data/m83_demos/demo_b_neural_3d.png", bytes: nnPng.pngBytes, triangles: nnPng.trianglesRasterized, durationMs: nnPng.durationMs },
    dna3dPng: { file: "data/m83_demos/demo_c_dna_3d.png", bytes: dnaPng.pngBytes, triangles: dnaPng.trianglesRasterized, durationMs: dnaPng.durationMs },
    dnaFallbackSvg: { file: "data/m83_demos/demo_c_dna_2d_fallback.svg", durationMs: dnaFallbackSvg.durationMs },
    solar3dPng: { file: "data/m83_demos/demo_d_solar_3d.png", bytes: solarPng.pngBytes, triangles: solarPng.trianglesRasterized, durationMs: solarPng.durationMs },
  },
  memoryStats: { beforeDispose: statsBeforeDispose, afterDispose: statsAfterDispose },
};

fs.writeFileSync(path.join(outDir, "m83_demo_summary.json"), JSON.stringify(report, null, 2), "utf-8");
console.log(JSON.stringify(report, null, 2));
