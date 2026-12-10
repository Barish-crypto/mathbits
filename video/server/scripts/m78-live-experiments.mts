/**
 * M7.8 Live Validation Experiments (Section 20 — 8 scientific topics + 4 real muxed MP4s).
 * Produces real TTS narration, licensed procedural music & disclosed SFX/sonification,
 * real FFmpeg EBU R128 mixed audio, FFprobe/loudness/peak/clipping/silence/sync checks,
 * SHA256 hashes, and 4 real audio+video MP4s.
 */

import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFmpegCommand } from "../src/utils/platform.js";
import { AdaptiveAudioEngine, type M78AudioRequest } from "../src/m78/index.js";

const execFileAsync = promisify(execFile);

interface ExperimentSpec {
  code: string;
  slug: string;
  renderMp4: boolean;
  visualColor: string;
  req: M78AudioRequest;
}

const EXPERIMENTS: ExperimentSpec[] = [
  {
    code: "A",
    slug: "fourier_series",
    renderMp4: true,
    visualColor: "#0f172a",
    req: {
      topic: "Fourier Series",
      domain: "mathematics",
      audience: "undergraduate_stem",
      language: "en",
      controls: {
        preferredProvider: "auto",
        narrationStyle: "mathematical_explanation",
        musicStyle: "scientific_technology",
        soundEffectsEnabled: true,
        audioQualityProfile: "technical_lecture",
      },
      scenes: [
        {
          sceneId: "sc1",
          label: "Periodic Decomposition",
          narration:
            "Fourier showed that periodic signals can be written as sums of sin(x) and cos(x) harmonics.",
          durationSec: 6.5,
          visualEvent: "fundamental_sine_wave",
        },
        {
          sceneId: "sc2",
          label: "Adding Harmonics",
          narration:
            "Each higher frequency component sharpens the square wave approximation as we add more terms.",
          durationSec: 6.5,
          simulationEvent: "harmonic_sum_n3",
        },
      ],
    },
  },
  {
    code: "B",
    slug: "spacetime_curvature",
    renderMp4: false,
    visualColor: "#090d1a",
    req: {
      topic: "Spacetime Curvature",
      domain: "physics",
      audience: "general_learners",
      language: "en",
      controls: {
        preferredProvider: "auto",
        narrationStyle: "scientific_documentary",
        musicStyle: "documentary",
        soundEffectsEnabled: true,
        audioQualityProfile: "documentary",
      },
      scenes: [
        {
          sceneId: "sc1",
          label: "Analogy Caution",
          narration:
            "The rubber sheet analogy visualizes gravity, yet true spacetime curvature bends both space and time in four dimensions.",
          durationSec: 7.5,
        },
        {
          sceneId: "sc2",
          label: "Geodesic Motion",
          narration:
            "Planets follow geodesic paths through curved spacetime, and no literal sound travels through cosmic vacuum.",
          durationSec: 7.0,
        },
      ],
    },
  },
  {
    code: "C",
    slug: "photosynthesis",
    renderMp4: true,
    visualColor: "#062c1b",
    req: {
      topic: "Photosynthesis",
      domain: "biology",
      audience: "high_school",
      language: "en",
      controls: {
        preferredProvider: "auto",
        narrationStyle: "neutral_educational",
        musicStyle: "minimal_ambient",
        soundEffectsEnabled: true,
        audioQualityProfile: "educational_standard",
      },
      scenes: [
        {
          sceneId: "sc1",
          label: "Light Reactions",
          narration:
            "In photosynthesis, chlorophyll absorbs sunlight to split H₂O, releasing O₂ and building ATP and NADPH.",
          durationSec: 7.0,
          visualEvent: "thylakoid_light_reaction",
        },
        {
          sceneId: "sc2",
          label: "Calvin Cycle",
          narration:
            "Next, the Calvin cycle fixes CO₂ into C₆H₁₂O₆, while nearby Mitochondria later release that stored energy.",
          durationSec: 7.0,
          visualEvent: "calvin_cycle_carbon_fixation",
        },
      ],
    },
  },
  {
    code: "D",
    slug: "neural_network_backpropagation",
    renderMp4: false,
    visualColor: "#1a1033",
    req: {
      topic: "Neural Network Backpropagation",
      domain: "ai_ml",
      audience: "cs_students",
      language: "en",
      controls: {
        preferredProvider: "auto",
        narrationStyle: "technical_lecture",
        musicStyle: "scientific_technology",
        soundEffectsEnabled: true,
        audioQualityProfile: "technical_lecture",
      },
      scenes: [
        {
          sceneId: "sc1",
          label: "Forward & Loss",
          narration:
            "During a forward pass, activations flow layer by layer to produce a prediction and compute the loss.",
          durationSec: 6.5,
          simulationEvent: "forward_pass",
        },
        {
          sceneId: "sc2",
          label: "Chain Rule Gradient",
          narration:
            "Backpropagation applies the chain rule to compute ∂L/∂w and adjust each weight toward lower error.",
          durationSec: 6.5,
          simulationEvent: "backward_gradient_update",
        },
      ],
    },
  },
  {
    code: "E",
    slug: "molecular_orbitals",
    renderMp4: false,
    visualColor: "#0c2238",
    req: {
      topic: "Molecular Orbitals",
      domain: "chemistry",
      audience: "undergraduate_stem",
      language: "en",
      controls: {
        preferredProvider: "auto",
        narrationStyle: "calm_instructional",
        musicStyle: "no_music", // Deliberate NO_MUSIC for terminology clarity!
        soundEffectsEnabled: false,
        audioQualityProfile: "voice_only",
      },
      scenes: [
        {
          sceneId: "sc1",
          label: "Wave Functions",
          narration:
            "From Schrödinger and LCAO theory, atomic orbitals combine into bonding and antibonding molecular orbitals.",
          durationSec: 7.0,
        },
        {
          sceneId: "sc2",
          label: "Model Limitations",
          narration:
            "Remember that orbitals are probability wave functions ψ obeying the Pauli principle, not solid planetary paths.",
          durationSec: 7.0,
        },
      ],
    },
  },
  {
    code: "F",
    slug: "electromagnetic_induction",
    renderMp4: true,
    visualColor: "#1f1638",
    req: {
      topic: "Electromagnetic Induction",
      domain: "physics",
      audience: "high_school",
      language: "en",
      controls: {
        preferredProvider: "auto",
        narrationStyle: "experimental_guide",
        musicStyle: "experimental",
        soundEffectsEnabled: true,
        audioQualityProfile: "educational_standard",
      },
      scenes: [
        {
          sceneId: "sc1",
          label: "Moving Magnet",
          narration:
            "Move a bar magnet through a copper coil: electromagnetic induction generates voltage proportional to dΦ/dt in Wb per second.",
          durationSec: 7.5,
          simulationEvent: "magnetic_flux_change_1",
        },
        {
          sceneId: "sc2",
          label: "Faraday and Lenz",
          narration:
            "Faraday and Lenz demonstrated that the induced current always opposes the flux change that created it.",
          durationSec: 6.5,
          simulationEvent: "magnetic_flux_change_2",
        },
      ],
    },
  },
  {
    code: "G",
    slug: "evolution",
    renderMp4: false,
    visualColor: "#1c2418",
    req: {
      topic: "Evolution by Natural Selection",
      domain: "biology",
      audience: "general_learners",
      language: "en",
      controls: {
        preferredProvider: "auto",
        narrationStyle: "scientific_documentary",
        musicStyle: "documentary",
        soundEffectsEnabled: true,
        audioQualityProfile: "documentary",
      },
      scenes: [
        {
          sceneId: "sc1",
          label: "Heritable Variation",
          narration:
            "Across thousands of generations, random genetic variation and differential survival shift trait frequencies in populations.",
          durationSec: 7.5,
        },
        {
          sceneId: "sc2",
          label: "Converging Evidence",
          narration:
            "Fossil stratigraphy, comparative anatomy, and genomic sequencing provide independent lines of evidence across deep geological time.",
          durationSec: 7.5,
        },
      ],
    },
  },
  {
    code: "H",
    slug: "merge_sort",
    renderMp4: true,
    visualColor: "#0c192c",
    req: {
      topic: "Merge Sort",
      domain: "algorithms",
      audience: "cs_students",
      language: "en",
      controls: {
        preferredProvider: "auto",
        narrationStyle: "technical_lecture",
        musicStyle: "scientific_technology",
        soundEffectsEnabled: true,
        audioQualityProfile: "educational_standard",
        audioDescriptionEnabled: true,
      },
      scenes: [
        {
          sceneId: "sc1",
          label: "Divide Step",
          narration:
            "Merge Sort recursively splits the unsorted array into halves until single-element sorted lists remain.",
          durationSec: 6.5,
          visualEvent: "array_split_tree",
          audioDescription: "An unsorted 8-element bar array splits symmetrically into two 4-element halves.",
        },
        {
          sceneId: "sc2",
          label: "Merge & Complexity",
          narration:
            "Then adjacent subarrays merge in linear passes, guaranteeing O(n log n) worst-case time complexity.",
          durationSec: 6.5,
          simulationEvent: "merge_sorted_subarray",
          audioDescription: "Two sorted subarrays interleave in ascending order into a unified sorted array.",
        },
      ],
    },
  },
];

async function renderEducationalVideoPlate(
  title: string,
  subtitle: string,
  bgHex: string,
  durationSec: number,
  outMp4: string
): Promise<string> {
  fs.mkdirSync(path.dirname(outMp4), { recursive: true });
  const safeTitle = title.replace(/[:'\\]/g, " ");
  const safeSub = subtitle.replace(/[:'\\]/g, " ");
  const fontEsc = "C\\:/Windows/Fonts/arial.ttf";
  const vf =
    `drawbox=x=60:y=60:w=1160:h=600:color=white@0.08:t=2,` +
    `drawtext=fontfile='${fontEsc}':text='${safeTitle}':fontcolor=white:fontsize=46:x=(w-text_w)/2:y=260,` +
    `drawtext=fontfile='${fontEsc}':text='${safeSub}':fontcolor=0x93c5fd:fontsize=24:x=(w-text_w)/2:y=340,` +
    `drawtext=fontfile='${fontEsc}':text='M7.8 Adaptive Audio Intelligence Live Validation':fontcolor=0x94a3b8:fontsize=20:x=(w-text_w)/2:y=620`;
  await execFileAsync(
    getFFmpegCommand(),
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=${bgHex}:s=1280x720:r=30:d=${durationSec}`,
      "-vf",
      vf,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-pix_fmt",
      "yuv420p",
      outMp4,
    ],
    { timeout: 45_000 }
  );
  return outMp4;
}

async function main() {
  const engine = new AdaptiveAudioEngine();
  const baseOut = path.resolve(process.cwd(), "data", "m78_live_experiments");
  fs.mkdirSync(baseOut, { recursive: true });

  const capabilities = await engine.getCapabilities(true);
  const results: any[] = [];

  for (const exp of EXPERIMENTS) {
    const expDir = path.join(baseOut, `${exp.code}_${exp.slug}`);
    fs.mkdirSync(expDir, { recursive: true });
    console.log(`[M7.8] Running Experiment ${exp.code}: ${exp.req.topic}...`);

    const plan = await engine.createPlan(exp.req);
    let videoInputPath: string | undefined;
    if (exp.renderMp4) {
      videoInputPath = await renderEducationalVideoPlate(
        exp.req.topic,
        `${plan.narrationStyle} | ${plan.mixingProfile.profileId}`,
        exp.visualColor,
        plan.durationSec,
        path.join(expDir, "visual_plate.mp4")
      );
    }

    const res = await engine.executePlan(plan, {
      outDir: expDir,
      videoInputPath,
      maxRefinementRetries: 2,
    });

    console.log(
      `  -> status=${res.status} provider=${res.plan.providerSelection.selectedProvider} ` +
        `voice=${res.plan.providerSelection.selectedVoice?.voiceId} ` +
        `dur=${res.mixedAudioMetrics?.durationSec}s LUFS=${res.mixedAudioMetrics?.integratedLufs} ` +
        `TP=${res.mixedAudioMetrics?.truePeakDbtp}dBTP clipped=${res.mixedAudioMetrics?.clipped} ` +
        `sync=${res.syncReport.overallStatus} mp4=${res.muxedMp4Metrics ? "YES" : "NO"}`
    );

    results.push({
      code: exp.code,
      slug: exp.slug,
      topic: exp.req.topic,
      status: res.status,
      planId: res.plan.id,
      deliveryProfile: res.plan.narrationStyle,
      musicProfile: res.plan.musicDirection.profile,
      deliberateNoMusic: res.plan.musicDirection.deliberateNoMusic,
      sonificationCues: res.plan.soundDesignDirection.sonificationCount,
      illustrativeCues: res.plan.soundDesignDirection.illustrativeCount,
      literalRecordingCues: res.plan.soundDesignDirection.literalRecordingCount,
      pronunciationTermsMatched: res.plan.pronunciationProfile.appliedEntries.map((e) => e.originalTerm),
      pronunciationReviewRequired: res.plan.pronunciationProfile.reviewRequired,
      providerUsed: res.plan.providerSelection.selectedProvider,
      voiceUsed: res.plan.providerSelection.selectedVoice?.voiceId || null,
      measuredLatencyMs: res.plan.providerSelection.selectedVoice?.measuredLatencyMs ?? null,
      fallbackEvents: res.plan.providerSelection.fallbackEvents,
      rawNarrationMetrics: res.rawNarrationMetrics,
      mixedAudioMetrics: res.mixedAudioMetrics,
      muxedMp4Metrics: res.muxedMp4Metrics,
      syncReport: res.syncReport,
      qualityReport: res.qualityReport,
      refinementHistory: res.refinementHistory,
      m64ArtifactIds: res.m64ArtifactIds,
      unavailableCapabilities: capabilities.unsupportedProviders,
    });
  }

  const evidencePath = path.resolve(process.cwd(), "data", "m78_live_experiments_evidence.json");
  const evidence = {
    generatedAt: new Date().toISOString(),
    capabilities,
    totalExperiments: results.length,
    completedCount: results.filter((r) => r.status === "COMPLETED").length,
    mp4ProducedCount: results.filter((r) => Boolean(r.muxedMp4Metrics)).length,
    results,
  };
  fs.writeFileSync(evidencePath, JSON.stringify(evidence, null, 2), "utf8");
  console.log(`\n[M7.8] Saved live experiment evidence to ${evidencePath}`);
  console.log(
    `[M7.8] Summary: ${evidence.completedCount}/${evidence.totalExperiments} COMPLETED, ${evidence.mp4ProducedCount} real MP4s produced.`
  );
}

main().catch((err) => {
  console.error("[M7.8] Live experiments failed:", err);
  process.exit(1);
});
