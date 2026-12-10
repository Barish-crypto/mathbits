/**
 * M7.5 Phase Q — Live 8-Experiment Real Visual Production Script.
 *
 * Produces ALL EIGHT required visual experiments end-to-end:
 *   A. Fourier Series (TRUE_3D_RENDER — rotating epicycles + harmonic wave stack)
 *   B. Spacetime Curvature (TRUE_3D_RENDER — embedding geometry + geodesic + rubber-sheet limits)
 *   C. Photosynthesis (TRUE_3D_RENDER — chloroplast grana + photolysis + ATP/NADPH + Calvin cycle)
 *   D. Neural Network Backpropagation (TRUE_3D_RENDER — forward/backward pulses + MSE loss)
 *   E. Molecular Orbitals (PURE_2D — LCAO wavefunction interference + sigma/sigma* nodal plane)
 *   F. Projectile Motion (TRUE_3D_RENDER — spatial arena + trajectory + velocity/gravity vectors)
 *   G. Merge Sort (PURE_2D — ALGORITHM_SIMULATION recursion tree + subarray merge state board)
 *   H. Electromagnetic Induction (TRUE_3D_RENDER — solenoid + oscillating magnet + Faraday/Lenz EMF)
 *
 * For every experiment:
 * - Generates a persisted M7.5 VisualDirectionPlan (M6.2 DAG + M6.4 artifact + M6.5 claim)
 * - Renders a REAL playable H.264 MP4 clip via existing M4.4 `renderM44SceneToMp4`
 * - Extracts 2 representative PNG frames via FFmpeg + 3 SVG keyframes
 * - Computes SHA256, runs FFprobe, checks scientific motion sync & M4.4 QC, logs resource metrics
 * - Writes full verifiable evidence to `server/data/m75_live_experiments_evidence.json`
 */
import fs from "node:fs";
import path from "node:path";
import { getSharedM75Engine, probeM75RuntimeCapabilities } from "../src/m75/index.js";

const EXPERIMENTS = [
  { key: "Q-A", name: "Fourier Series", topic: "Fourier Series harmonics, wave superposition, and Gibbs convergence limitations" },
  { key: "Q-B", name: "Spacetime Curvature", topic: "Spacetime curvature in General Relativity and limits of the rubber-sheet analogy" },
  { key: "Q-C", name: "Photosynthesis", topic: "Photosynthesis in chloroplasts: light reactions, ATP/NADPH, and Calvin cycle" },
  { key: "Q-D", name: "Neural Network Backpropagation", topic: "Neural network backpropagation, forward pass, loss, gradient flow, and weight updates" },
  { key: "Q-E", name: "Molecular Orbitals", topic: "Molecular orbitals LCAO bonding sigma and antibonding sigma* electron density" },
  { key: "Q-F", name: "Projectile Motion", topic: "Projectile motion trajectory, velocity vectors, gravity acceleration, and energy" },
  { key: "Q-G", name: "Merge Sort", topic: "Merge Sort recursive divide and conquer subarray splitting and merging" },
  { key: "Q-H", name: "Electromagnetic Induction", topic: "Electromagnetic induction: magnetic flux, Faraday law, and Lenz law" },
] as const;

async function main() {
  const outRoot = path.resolve("outputs/m75_experiments");
  fs.mkdirSync(outRoot, { recursive: true });

  const capabilities = await probeM75RuntimeCapabilities(true);
  const engine = getSharedM75Engine();

  const results: any[] = [];
  for (const exp of EXPERIMENTS) {
    const t0 = Date.now();
    console.log(`[M7.5] Running ${exp.key} — ${exp.name}...`);
    const { plan } = await engine.generateVisualDirectionPlan({
      topic: exp.topic,
      owner_id: "m75-live-experiments",
      config: {
        mode: "AUTO",
        aspect_ratio: "vertical_9x16",
        target_duration_sec: 15,
      },
    });

    const expDir = path.join(outRoot, `${exp.key.toLowerCase()}_${plan.concept_id}`);
    const rendered = await engine.executeRealVisualRender(plan, expDir, {
      durationSec: 15,
      motionFps: 12,
      renderScale: 0.5,
      ownerId: "m75-live-experiments",
    });

    const elapsedMs = Date.now() - t0;
    console.log(
      `  -> OK ${exp.key}: ${rendered.render_3d_classification} | ${rendered.m44_builder_id} | ${rendered.mp4_size_bytes} B | ${rendered.ffprobe.width}x${rendered.ffprobe.height} ${rendered.ffprobe.video_codec} ${rendered.ffprobe.duration_sec}s | sync=${rendered.scientific_motion_sync.ok} | qc=${rendered.m44_qc_verdict} (${elapsedMs}ms)`
    );

    results.push({
      experiment_key: exp.key,
      name: exp.name,
      topic: exp.topic,
      visual_plan_id: plan.visual_plan_id,
      explanation_id: plan.explanation_id,
      domain: plan.domain,
      concept_id: plan.concept_id,
      visual_style: plan.visual_style,
      primary_representation: plan.representation_decisions[0]?.selected_representation,
      fidelity_class: plan.representation_decisions[0]?.fidelity_class,
      render_3d_classification: rendered.render_3d_classification,
      m44_builder_id: rendered.m44_builder_id,
      quality_score: plan.quality_report.weighted_score_0_to_1,
      hard_gate_passed: plan.quality_report.scientific_visual_hard_gate_passed,
      m62_dag_valid: plan.m62_workflow.dag_valid,
      m64_plan_artifact_id: plan.persistence.m64_artifact_id,
      m64_mp4_artifact_id: rendered.m64_mp4_artifact_id,
      m65_claim_ids: plan.persistence.m65_claim_ids,
      mp4_path: rendered.mp4_path,
      mp4_size_bytes: rendered.mp4_size_bytes,
      mp4_sha256: rendered.mp4_sha256,
      svg_keyframe_paths: rendered.svg_keyframe_paths,
      png_frame_paths: rendered.png_frame_paths,
      ffprobe: rendered.ffprobe,
      scientific_motion_sync: rendered.scientific_motion_sync,
      m44_qc_verdict: rendered.m44_qc_verdict,
      render_metrics: rendered.render_metrics,
      limitations: plan.representation_decisions[0]?.known_limitations ?? [],
      total_elapsed_ms: elapsedMs,
    });
  }

  const evidence = {
    milestone: "M7.5",
    generated_at: new Date().toISOString(),
    runtime_capabilities: capabilities,
    total_experiments: results.length,
    passed_experiments: results.filter((r) => r.hard_gate_passed && r.mp4_size_bytes > 4096 && r.scientific_motion_sync.ok).length,
    distinct_representations: Array.from(new Set(results.map((r) => r.primary_representation))),
    distinct_3d_classifications: Array.from(new Set(results.map((r) => r.render_3d_classification))),
    experiments: results,
  };

  const evPath = path.resolve("data/m75_live_experiments_evidence.json");
  fs.mkdirSync(path.dirname(evPath), { recursive: true });
  fs.writeFileSync(evPath, JSON.stringify(evidence, null, 2), "utf8");
  console.log(`\n[M7.5] COMPLETE: ${evidence.passed_experiments}/${evidence.total_experiments} experiments rendered & verified -> ${evPath}`);
}

main().catch((err) => {
  console.error("[M7.5] Live experiments failed:", err);
  process.exit(1);
});
