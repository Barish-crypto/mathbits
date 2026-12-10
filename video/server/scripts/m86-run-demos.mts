/**
 * M8.6 — Real Demonstrations & Performance Benchmark Runner
 *
 * Executes real end-to-end demonstrations for:
 *  1. Bitcoin Proof of Work (SHA-256)
 *  2. Neural Network (Weights & Biases)
 *  3. Physics Simulation (RK4 Projectile Motion: Earth vs Moon vs Mars)
 *  4. A* Pathfinding (Clear Grid vs Obstacle Wall)
 *
 * Also runs a 150-update rapid-slider benchmark and renders a real multi-run comparison overlay SVG.
 */
import fs from "node:fs";
import path from "node:path";
import { M86ExperimentController, compareM86Configurations } from "../src/m86/index.js";

const outDir = path.resolve(process.cwd(), "data", "m86_demos");
fs.mkdirSync(outDir, { recursive: true });

const ctl = new M86ExperimentController();
const demos: Array<Record<string, unknown>> = [];

// 1. Bitcoin Proof of Work
{
  const s0 = ctl.createSession({ modelId: "sim_bitcoin_pow", initialParameters: { nonce: 0, difficultyZeros: 1, miningAttemptLimit: 100 } });
  const initialHash = s0.outputs.doubleSha256;
  const s1 = ctl.updateParameters(s0.sessionId, { nonce: 42, difficultyZeros: 2, miningAttemptLimit: 500 });
  const sRun = ctl.control(s1.sessionId, { action: "start", steps: 3 });
  demos.push({
    demo: "1. Bitcoin Proof of Work (SHA-256)",
    modelId: s0.modelId,
    initialParameters: s0.currentValues,
    initialOutput: { doubleSha256: initialHash, meetsTarget: s0.outputs.meetsTarget },
    modifiedParameters: s1.currentValues,
    finalOutput: sRun.outputs,
    visualizationSynced: Boolean(sRun.visualization),
    outputChanged: initialHash !== sRun.outputs.doubleSha256,
    durationMs: sRun.lastComputeDurationMs,
    limitations: sRun.limitations,
  });
}

// 2. Neural Network
{
  const s0 = ctl.createSession({ modelId: "sim_neural_network_ff", initialParameters: { x0: 1.0, x1: 0.5, w11: 0.4, w22: -0.3, b1: 0.0 } });
  const initY = s0.outputs.yHat;
  const s1 = ctl.updateParameters(s0.sessionId, { w11: 1.9, b1: 0.8 });
  demos.push({
    demo: "2. Neural Network (Weights & Biases)",
    modelId: s0.modelId,
    initialParameters: s0.currentValues,
    initialOutput: { yHat: initY, zOut: s0.outputs.zOut, a1_0: s0.outputs.a1_0, mseLoss: s0.outputs.mseLoss },
    modifiedParameters: s1.currentValues,
    finalOutput: { yHat: s1.outputs.yHat, zOut: s1.outputs.zOut, a1_0: s1.outputs.a1_0, mseLoss: s1.outputs.mseLoss },
    visualizationSynced: Boolean(s1.visualization),
    outputChanged: initY !== s1.outputs.yHat,
    durationMs: s1.lastComputeDurationMs,
    limitations: s1.limitations,
  });
}

// 3. Physics Simulation (Projectile Motion + Multi-Run Comparison Overlay SVG)
{
  const cmp = compareM86Configurations({
    modelId: "phys_projectile_motion",
    configurations: [
      { label: "Earth (g=9.81)", parameters: { v0: 25, angleDeg: 45, g: 9.81, mass: 2, dragCoeff: 0 } },
      { label: "Mars (g=3.71)", parameters: { v0: 25, angleDeg: 45, g: 3.71, mass: 2, dragCoeff: 0 } },
      { label: "Earth + Drag (c=0.4)", parameters: { v0: 25, angleDeg: 45, g: 9.81, mass: 2, dragCoeff: 0.4 } },
    ],
  });

  // Render real multi-run overlay SVG
  const allPts = cmp.overlaySeries.flatMap((s) => s.points);
  const maxX = Math.max(...allPts.map((p) => p.x), 1);
  const maxY = Math.max(...allPts.map((p) => p.y), 1);
  const colors = ["#38bdf8", "#f97316", "#a855f7"];
  const polylines = cmp.overlaySeries
    .map((s, idx) => {
      const pts = s.points
        .map((p) => `${(60 + (p.x / maxX) * 680).toFixed(1)},${(340 - (p.y / maxY) * 260).toFixed(1)}`)
        .join(" ");
      return `<polyline fill="none" stroke="${colors[idx % colors.length]}" stroke-width="3" points="${pts}" />`;
    })
    .join("\n  ");

  const legend = cmp.overlaySeries
    .map((s, idx) => `<text x="${70 + idx * 230}" y="48" fill="${colors[idx % colors.length]}" font-size="13" font-family="sans-serif" font-weight="bold">■ ${s.label}</text>`)
    .join("\n  ");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400" width="800" height="400">
  <rect width="800" height="400" fill="#0b1120" />
  <text x="400" y="26" text-anchor="middle" fill="#f8fafc" font-size="16" font-family="sans-serif" font-weight="bold">M8.6 Multi-Run Comparison Overlay — Projectile Motion (v₀=25 m/s, θ=45°)</text>
  ${legend}
  <line x1="60" y1="340" x2="740" y2="340" stroke="#475569" stroke-width="1.5" />
  <line x1="60" y1="70" x2="60" y2="340" stroke="#475569" stroke-width="1.5" />
  ${polylines}
  <text x="400" y="378" text-anchor="middle" fill="#94a3b8" font-size="12" font-family="sans-serif">Horizontal Range x (m) [max ${maxX.toFixed(1)} m] vs Height y (m) [max ${maxY.toFixed(1)} m]</text>
</svg>`;
  const svgPath = path.join(outDir, "physics_comparison_overlay.svg");
  fs.writeFileSync(svgPath, svg, "utf8");

  demos.push({
    demo: "3. Physics Simulation (Projectile Motion RK4 Multi-Run)",
    modelId: cmp.modelId,
    runs: cmp.runs.map((r) => ({ label: r.label, g: r.parameters.g, dragCoeff: r.parameters.dragCoeff, range: r.outputs.range, maxHeight: r.outputs.maxHeight, durationMs: r.durationMs })),
    provenanceVerified: cmp.provenanceVerified,
    overlaySvgPath: svgPath,
    outputChanged: cmp.runs[0]!.outputs.range !== cmp.runs[1]!.outputs.range,
  });
}

// 4. A* Pathfinding
{
  const s0 = ctl.createSession({ modelId: "sim_astar_pathfinding", initialParameters: { startX: 0, startY: 0, goalX: 6, goalY: 5, obstacles: "", heuristic: "manhattan" } });
  const r0 = ctl.control(s0.sessionId, { action: "start", steps: 25 });
  const s1 = ctl.updateParameters(s0.sessionId, { obstacles: "2:0,2:1,2:2,2:3,2:4,4:2,4:3,4:4,4:5" });
  const r1 = ctl.control(s1.sessionId, { action: "stop" });
  const r1Run = ctl.control(r1.sessionId, { action: "start", steps: 40 });
  demos.push({
    demo: "4. A* Pathfinding (Obstacle Layout Change)",
    modelId: s0.modelId,
    initialOutput: r0.outputs,
    modifiedObstacles: s1.currentValues.obstacles,
    finalOutput: r1Run.outputs,
    visualizationSynced: Boolean(r1Run.visualization),
    outputChanged: JSON.stringify(r0.outputs) !== JSON.stringify(r1Run.outputs),
    durationMs: r1Run.lastComputeDurationMs,
  });
}

// Rapid-slider stress benchmark (150 updates)
const benchSess = ctl.createSession({ modelId: "phys_ideal_gas" });
const t0 = performance.now();
let finalBench = benchSess;
for (let i = 1; i <= 150; i++) {
  finalBench = ctl.updateParameters(benchSess.sessionId, { temperatureK: 200 + i * 5 });
}
const benchTotalMs = Number((performance.now() - t0).toFixed(2));
const benchmark = {
  updates: 150,
  totalMs: benchTotalMs,
  avgMsPerUpdate: Number((benchTotalMs / 150).toFixed(3)),
  finalRevision: finalBench.activeRevision,
  boundedTimelineLength: finalBench.timeline.length,
  maxTimelineCap: 200,
};

const manifest = {
  generatedAt: new Date().toISOString(),
  demos,
  benchmark,
};
const manifestPath = path.join(outDir, "m86_demos_manifest.json");
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
console.log(JSON.stringify(manifest, null, 2));
