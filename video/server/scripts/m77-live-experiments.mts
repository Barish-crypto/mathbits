/**
 * M7.7 Section 18 — Live Validation Experiments Runner (8 Topics, 17 Variants, 4 Real MP4s)
 *
 * Executes all 8 required experiments:
 *  A. Fourier Series (3 variants + real MP4)
 *  B. Spacetime Curvature (2 variants + real MP4)
 *  C. Photosynthesis (2 variants)
 *  D. Neural Network Backpropagation (2 variants + real computed backprop + real MP4)
 *  E. Molecular Orbitals (2 variants)
 *  F. Evolution (2 variants)
 *  G. Electromagnetic Induction (2 variants + real RK4 ODE + real MP4)
 *  H. Merge Sort (2 variants + real execution trace)
 *
 * Saves structured evidence with FFprobe metadata & SHA256 to:
 *   C:/Project/video/server/data/m77_live_experiments_evidence.json
 */

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  getSharedM77Engine,
  type M77NarrativeStructureId,
  type M77StorytellingStyleId,
} from "../src/m77/index.js";

interface ExperimentSpec {
  key: string;
  slug: string;
  topic: string;
  renderMp4: boolean;
  variants: Array<{
    label: string;
    narrativeStyle: M77StorytellingStyleId;
    narrativeStructure: M77NarrativeStructureId;
    whyGenerated: string;
  }>;
}

const EXPERIMENTS: ExperimentSpec[] = [
  {
    key: "A",
    slug: "a_fourier_series",
    topic: "Fourier Series",
    renderMp4: true,
    variants: [
      {
        label: "Mathematical Discovery",
        narrativeStyle: "MATHEMATICAL_JOURNEY",
        narrativeStructure: "MATHEMATICAL_DERIVATION_NARRATIVE",
        whyGenerated: "Step-by-step orthogonal harmonic derivation with convergence bounds.",
      },
      {
        label: "Visual Mystery",
        narrativeStyle: "MYSTERY_AND_DISCOVERY",
        narrativeStructure: "MYSTERY_INVESTIGATION_DISCOVERY",
        whyGenerated: "Curiosity-led square-wave paradox resolved through progressive superposition.",
      },
      {
        label: "Scientific Documentary",
        narrativeStyle: "SCIENTIFIC_DOCUMENTARY",
        narrativeStructure: "DOCUMENTARY_EXPLANATION",
        whyGenerated: "Measured documentary narrative emphasizing Dirichlet conditions and Gibbs limits.",
      },
    ],
  },
  {
    key: "B",
    slug: "b_spacetime_curvature",
    topic: "Spacetime Curvature",
    renderMp4: true,
    variants: [
      {
        label: "Investigation & Analogy Limits",
        narrativeStyle: "INVESTIGATIVE",
        narrativeStructure: "MYTH_EVIDENCE_CORRECTION",
        whyGenerated: "Directly corrects the rubber-sheet misconception while preserving geometric intuition.",
      },
      {
        label: "Cinematic Science Documentary",
        narrativeStyle: "SCIENTIFIC_DOCUMENTARY",
        narrativeStructure: "MYSTERY_INVESTIGATION_DISCOVERY",
        whyGenerated: "Follows massless light deflection into 4D Lorentzian spacetime caveats.",
      },
    ],
  },
  {
    key: "C",
    slug: "c_photosynthesis",
    topic: "Photosynthesis",
    renderMp4: false,
    variants: [
      {
        label: "Journey Through the Chloroplast",
        narrativeStyle: "NARRATIVE_SCIENCE",
        narrativeStructure: "JOURNEY_THROUGH_SYSTEM",
        whyGenerated: "Follows photon energy sequentially from thylakoid to stroma.",
      },
      {
        label: "Mechanism-First Explainer",
        narrativeStyle: "EDUCATIONAL_EXPLAINER",
        narrativeStructure: "CAUSE_EFFECT_CONSEQUENCE",
        whyGenerated: "Links light reactions causally to ATP/NADPH and Calvin carbon fixation.",
      },
    ],
  },
  {
    key: "D",
    slug: "d_neural_backpropagation",
    topic: "Neural Network Backpropagation",
    renderMp4: true,
    variants: [
      {
        label: "Failure -> Debugging -> Learning",
        narrativeStyle: "ENGINEERING_CASE_STUDY",
        narrativeStructure: "FAILURE_DEBUGGING_UNDERSTANDING",
        whyGenerated: "Frames backprop as systematic credit-assignment debugging with real computed loss/FD check.",
      },
      {
        label: "Technical Deep Dive",
        narrativeStyle: "TECHNICAL_DEEP_DIVE",
        narrativeStructure: "PROBLEM_MECHANISM_SOLUTION",
        whyGenerated: "Focuses on chain-rule calculus and finite-difference gradient tolerance.",
      },
    ],
  },
  {
    key: "E",
    slug: "e_molecular_orbitals",
    topic: "Molecular Orbitals",
    renderMp4: false,
    variants: [
      {
        label: "Conceptual Quantum Mystery",
        narrativeStyle: "MYSTERY_AND_DISCOVERY",
        narrativeStructure: "MICRO_TO_MACRO_SCALE",
        whyGenerated: "Connects microscopic 1s wave interference to macroscopic H2 vs He2 stability.",
      },
      {
        label: "Bonding vs Antibonding Comparison",
        narrativeStyle: "CONCEPTUAL_VISUALIZATION",
        narrativeStructure: "COMPARISON_DIFFERENCE_INSIGHT",
        whyGenerated: "Contrasts sigma constructive overlap against sigma* nodal plane.",
      },
    ],
  },
  {
    key: "F",
    slug: "f_evolution",
    topic: "Evolution",
    renderMp4: false,
    variants: [
      {
        label: "Observation, Inference & Timescale",
        narrativeStyle: "INVESTIGATIVE",
        narrativeStructure: "OBSERVATION_HYPOTHESIS_EXPERIMENT_RESULT",
        whyGenerated: "Separates direct short-term selection experiments from phylogenetic deep-time inference.",
      },
      {
        label: "Myth vs Evidence Documentary",
        narrativeStyle: "SCIENTIFIC_DOCUMENTARY",
        narrativeStructure: "MYTH_EVIDENCE_CORRECTION",
        whyGenerated: "Corrects goal-directed individual myths and highlights genetic drift alongside selection.",
      },
    ],
  },
  {
    key: "G",
    slug: "g_electromagnetic_induction",
    topic: "Electromagnetic Induction",
    renderMp4: true,
    variants: [
      {
        label: "Prediction -> RK4 Simulation -> Verification",
        narrativeStyle: "EXPERIMENTAL",
        narrativeStructure: "PREDICTION_SIMULATION_VERIFICATION",
        whyGenerated: "Tests Faraday's law prediction against live RK4 ODE integration and Lenz's sign.",
      },
      {
        label: "Observation -> Law -> Consequence",
        narrativeStyle: "EDUCATIONAL_EXPLAINER",
        narrativeStructure: "OBSERVATION_HYPOTHESIS_EXPERIMENT_RESULT",
        whyGenerated: "Explains static vs moving magnet paradox cleanly for learners.",
      },
    ],
  },
  {
    key: "H",
    slug: "h_merge_sort",
    topic: "Merge Sort",
    renderMp4: false,
    variants: [
      {
        label: "Problem -> Mechanism -> Solution",
        narrativeStyle: "TECHNICAL_DEEP_DIVE",
        narrativeStructure: "PROBLEM_MECHANISM_SOLUTION",
        whyGenerated: "Solves O(n^2) scaling using divide-and-conquer invariants and deterministic trace.",
      },
      {
        label: "Simple to Complex Recursion",
        narrativeStyle: "EDUCATIONAL_EXPLAINER",
        narrativeStructure: "SIMPLE_TO_COMPLEX_SYSTEM",
        whyGenerated: "Builds from length-1 sorted leaves up to full O(n log n) merge.",
      },
    ],
  },
];

async function main() {
  const db = new DatabaseSync(":memory:");
  const eng = getSharedM77Engine({ db });
  const outRoot = path.resolve(process.cwd(), "outputs", "m77_experiments");
  fs.mkdirSync(outRoot, { recursive: true });

  const results: Array<Record<string, unknown>> = [];

  for (const exp of EXPERIMENTS) {
    console.log(`[M7.7] Running Experiment ${exp.key}: ${exp.topic}...`);
    const cmp = await eng.compareNarrativeVariants({
      topic: exp.topic,
      durationPreset: "60s",
      ownerId: "m77-live-validator",
      persist: true,
      variantSpecs: exp.variants,
    });

    const winnerIdx = Math.max(
      0,
      cmp.report.variants.findIndex((v) => v.variantId === cmp.report.selectedVariantId)
    );
    const winningPlan = cmp.plans[winnerIdx]!;

    let renderEvidence: Record<string, unknown> | null = null;
    if (exp.renderMp4) {
      const expDir = path.join(outRoot, exp.slug);
      fs.mkdirSync(expDir, { recursive: true });
      const rendered = await eng.renderNarrativePlanToMp4({
        plan: winningPlan,
        outDir: expDir,
        durationSec: 15,
      });
      renderEvidence = {
        mp4Path: rendered.mp4_path,
        mp4Sha256: rendered.mp4_sha256,
        mp4SizeBytes: rendered.mp4_size_bytes,
        ffprobe: rendered.ffprobe,
        framePngPaths: rendered.png_frame_paths,
        scientificMotionSyncOk: rendered.scientific_motion_sync.ok,
        m44QcVerdict: rendered.m44_qc_verdict,
        m64VideoArtifactId: rendered.m64_mp4_artifact_id,
        m44BuilderId: rendered.m44_builder_id,
        render3dClassification: rendered.render_3d_classification,
      };
      console.log(
        `  -> Rendered MP4: ${path.basename(rendered.mp4_path)} (${rendered.mp4_size_bytes} B, sha256=${rendered.mp4_sha256.slice(0, 16)}...)`
      );
    }

    results.push({
      key: exp.key,
      topic: exp.topic,
      variantCount: cmp.report.variants.length,
      selectedVariantId: cmp.report.selectedVariantId,
      selectionEvidence: cmp.report.selectionEvidence,
      variants: cmp.report.variants,
      winningPlanId: winningPlan.id,
      validationStatus: winningPlan.validationStatus,
      factualIntegrityPassed: winningPlan.factualIntegrity.passed,
      checkedStatements: winningPlan.factualIntegrity.checkedStatementCount,
      evaluationOverall: winningPlan.evaluation.overallStatus,
      evaluationPassCount: winningPlan.evaluation.passCount,
      m43ScriptSegments: winningPlan.adaptiveScript.m43Script.segments.length,
      m43StoryboardScenes: winningPlan.adaptiveScript.m43Storyboard.scenes.length,
      simulationMoments: winningPlan.simulationMoments,
      renderEvidence,
      limitations: winningPlan.limitations,
    });
  }

  const evidencePath = path.resolve(process.cwd(), "data", "m77_live_experiments_evidence.json");
  fs.writeFileSync(
    evidencePath,
    JSON.stringify(
      {
        schemaVersion: "m7.7.live-experiments.v1",
        executedAt: new Date().toISOString(),
        experimentCount: results.length,
        realMp4Count: results.filter((r) => r.renderEvidence !== null).length,
        experiments: results,
      },
      null,
      2
    ),
    "utf8"
  );
  console.log(`[M7.7] Saved live experiment evidence -> ${evidencePath}`);
}

main().catch((err) => {
  console.error("[M7.7] Live experiments failed:", err);
  process.exit(1);
});
