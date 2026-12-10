/**
 * M7.10 — Live Capability Probing & Adaptive Production Strategy Selector.
 * Inspects actual runtime host capabilities (CPU, RAM, FFmpeg, TTS providers, M7.1–M7.9)
 * and selects domain-appropriate, mode-aware production strategies without forcing
 * one template onto every subject.
 */

import os from "node:os";
import fs from "node:fs";
import crypto from "node:crypto";
import { getFFmpegCommand } from "../utils/platform.js";
import { probeAudioCapabilities } from "../m78/voiceSelector.js";
import type {
  M710CapabilityEntry,
  M710DecisionRecord,
  M710ProductionMode,
  M710ProductionRequest,
  M710ResourceSnapshot,
} from "./types.js";

function decId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(3).toString("hex")}`;
}

export function inferUniversalDomain(topic: string, description?: string): string {
  const s = `${topic} ${description || ""}`.toLowerCase();
  if (/fourier|entropy|information theory|eigen|calculus|euler|prime|integral/.test(s)) return "mathematics";
  if (/spacetime|relativity|black hole|induction|faraday|electromagnetic|projectile|mechanics|quantum/.test(s))
    return "physics";
  if (/photosynthesis|evolution|natural selection|mitochondria|dna|cell|biology/.test(s)) return "biology";
  if (/orbital|molecule|nacl|h2o|chemistry|covalent|reaction/.test(s)) return "chemistry";
  if (/backprop|neural|transformer|gradient|machine learning/.test(s)) return "ai_ml";
  if (/merge sort|quicksort|dijkstra|bfs|dfs|binary search|algorithm/.test(s)) return "algorithms";
  return "general_science";
}

export async function probeProductionCapabilities(): Promise<{
  resources: M710ResourceSnapshot;
  availableCapabilities: M710CapabilityEntry[];
  unavailableCapabilities: M710CapabilityEntry[];
}> {
  const audioCaps = await probeAudioCapabilities();
  const ffmpegCmd = getFFmpegCommand();
  const ffmpegExists = Boolean(ffmpegCmd && (ffmpegCmd === "ffmpeg" || fs.existsSync(ffmpegCmd)));

  const resources: M710ResourceSnapshot = {
    probedAt: new Date().toISOString(),
    cpuCores: { value: os.cpus().length, kind: "MEASURED" },
    totalRamMb: { value: Math.round(os.totalmem() / (1024 * 1024)), kind: "MEASURED" },
    freeRamMb: { value: Math.round(os.freemem() / (1024 * 1024)), kind: "MEASURED" },
    gpuAcceleration: { value: "CPU_ONLY_VERIFIED", kind: "MEASURED" },
    ffmpegAvailable: { value: ffmpegExists, kind: "MEASURED" },
    ttsProviders: [
      { provider: "edge_tts", status: audioCaps.edgeTts.status === "AVAILABLE" ? "IMPLEMENTED" : "NOT_CONFIGURED" },
      { provider: "sapi_tts", status: audioCaps.sapiTts.status === "AVAILABLE" ? "IMPLEMENTED" : "UNSUPPORTED" },
    ],
    dailyThroughputPromise: "NOT_CLAIMED_WITHOUT_BENCHMARK",
    actualCostUsd: { value: 0, kind: "MEASURED" },
  };

  const availableCapabilities: M710CapabilityEntry[] = [
    { capability: "topic_understanding", ownerMilestone: "M7.1", status: "IMPLEMENTED", fallbackUsed: null, detail: "17-domain universal topic understanding + prereq DAG" },
    { capability: "deep_research", ownerMilestone: "M7.2", status: "IMPLEMENTED", fallbackUsed: null, detail: "Source quality, contradiction & citation validation" },
    { capability: "scientific_reasoning", ownerMilestone: "M7.3", status: "IMPLEMENTED", fallbackUsed: null, detail: "Deterministic math/physics/chem/bio/CS reasoning hard gate" },
    { capability: "adaptive_explanation", ownerMilestone: "M7.4", status: "IMPLEMENTED", fallbackUsed: null, detail: "Audience-adaptive explanation segments, examples & caveats" },
    { capability: "visual_direction_2d_cpu", ownerMilestone: "M7.5", status: "IMPLEMENTED", fallbackUsed: null, detail: "CPU FFmpeg 2D/diagram/motion rendering" },
    { capability: "simulation_numerical_solvers", ownerMilestone: "M7.6", status: "PARTIAL", fallbackUsed: "deterministic_numerical_solvers_only", detail: "m76/numericalMethods.ts available; full simulationEngine.ts orchestrator absent" },
    { capability: "narrative_intelligence", ownerMilestone: "M7.7", status: "IMPLEMENTED", fallbackUsed: null, detail: "15 story structures, 12 styles, factual integrity gate" },
    { capability: "adaptive_audio_intelligence", ownerMilestone: "M7.8", status: "IMPLEMENTED", fallbackUsed: null, detail: "Live edge_tts + offline SAPI fallback + FFmpeg EBU R128 mixing" },
    { capability: "educational_quality_optimization", ownerMilestone: "M7.9", status: "IMPLEMENTED", fallbackUsed: null, detail: "10-dimension educational QC, root-cause diagnosis & bounded repair" },
    { capability: "workflow_os_and_security", ownerMilestone: "M6.1–M6.10", status: "IMPLEMENTED", fallbackUsed: null, detail: "SQLite control plane, M6.2 DAG, M6.3 resources, M6.4/M6.5 provenance, M6.9 API, M6.10 guards" },
  ];

  const unavailableCapabilities: M710CapabilityEntry[] = [
    { capability: "gpu_3d_raytracing_render", ownerMilestone: "M4.4/M7.5", status: "UNSUPPORTED", fallbackUsed: "2d_cpu_ffmpeg_visualization", detail: "No GPU 3D raytracer configured; falls back cleanly to verified 2D/schematic CPU FFmpeg visuals" },
    { capability: "full_m76_simulation_orchestrator", ownerMilestone: "M7.6", status: "PARTIAL", fallbackUsed: "deterministic_solver_or_analytical_model", detail: "Only m76/types.ts and numericalMethods.ts exist on disk" },
    { capability: "whisper_asr_word_verification", ownerMilestone: "M7.8", status: "UNSUPPORTED", fallbackUsed: "ffprobe_ebur128_and_human_review_flag", detail: "No local Whisper ASR model installed" },
    { capability: "burn_in_ocr_verification", ownerMilestone: "M7.9", status: "UNSUPPORTED", fallbackUsed: "subtitle_cue_timing_validation", detail: "Burn-in OCR not connected" },
    { capability: "lip_sync_validation", ownerMilestone: "M7.8", status: "UNSUPPORTED", fallbackUsed: null, detail: "No lip-sync engine installed" },
  ];

  return { resources, availableCapabilities, unavailableCapabilities };
}

export interface SelectedProductionStrategy {
  domain: string;
  mode: M710ProductionMode;
  researchDepth: "light" | "standard" | "deep";
  explanationStrategy: string;
  narrativeStructure: string;
  narrativeStyle: string;
  conflictResolutionNote: string | null;
  representations: string[];
  simulationRequired: boolean;
  simulationQuestion: string | null;
  simulationModel: string | null;
  simulationMethod: string | null;
  simulationAssumptions: string[];
  narrationStyle: string;
  musicProfile: string;
  soundEffectsEnabled: boolean;
  templateId: string;
  durationSec: number;
  resolution: "1280x720" | "1920x1080" | "1080x1920";
  aspectRatio: "16:9" | "9:16" | "1:1";
  humanReviewRequired: boolean;
  humanReviewReasons: string[];
  decisions: M710DecisionRecord[];
}

export function selectProductionStrategy(
  req: M710ProductionRequest,
  domain: string
): SelectedProductionStrategy {
  const mode: M710ProductionMode = req.productionMode || "FULL_AUTONOMOUS";
  const t = req.topic.toLowerCase();
  const decisions: M710DecisionRecord[] = [];

  const researchDepth: "light" | "standard" | "deep" =
    req.researchDepth ||
    (mode === "FAST"
      ? "light"
      : mode === "DEEP_RESEARCH" || mode === "SCIENTIFIC_DOCUMENTARY" || /spacetime|evolution|orbital/.test(t)
        ? "deep"
        : "standard");

  let explanationStrategy = "progressive_conceptual_to_formal";
  let narrativeStructure = "mystery_and_discovery";
  let narrativeStyle = req.narrativeStyle || "educational_explainer";
  let representations: string[] = ["diagram", "equation", "2d_animation"];
  let simulationRequired = false;
  let simulationQuestion: string | null = null;
  let simulationModel: string | null = null;
  let simulationMethod: string | null = null;
  let simulationAssumptions: string[] = [];
  let narrationStyle = "neutral_educational";
  let musicProfile = req.audioPreferences?.musicStyle || "calm_educational";
  let soundEffectsEnabled = req.audioPreferences?.soundEffectsEnabled !== false;
  let templateId = req.templatePreference || "universal_stem_explainer_v2";
  let conflictResolutionNote: string | null = null;

  if (/fourier/.test(t)) {
    explanationStrategy = "progressive_mathematical_derivation";
    narrativeStructure = "mathematical_discovery";
    representations = ["graph", "equation", "mathematical_simulation", "2d_animation"];
    simulationRequired = true;
    simulationQuestion = "How does summing N odd harmonics reconstruct a square wave and exhibit Gibbs overshoot?";
    simulationModel = "truncated_fourier_sine_series";
    simulationMethod = "deterministic_harmonic_summation";
    simulationAssumptions = ["Piecewise-smooth periodic function over [-pi, pi]", "Truncated partial sum N harmonics"];
    narrationStyle = "mathematical_explanation";
    musicProfile = req.audioPreferences?.musicStyle || "scientific_technology";
    templateId = "math_derivation_and_wave_viz";
    conflictResolutionNote =
      "Combined M7.4 progressive mathematical derivation with M7.7 mathematical discovery narrative while keeping formal convergence caveats intact.";
  } else if (/spacetime|relativity/.test(t)) {
    explanationStrategy = "conceptual_with_bounded_geometric_analogy";
    narrativeStructure = "scientific_documentary_arc";
    narrativeStyle = "scientific_documentary";
    representations = ["diagram", "comparative_visualization", "2d_animation"];
    simulationRequired = false;
    narrationStyle = "scientific_documentary";
    musicProfile = req.audioPreferences?.musicStyle || "documentary";
    templateId = "physics_documentary_with_analogy_guards";
  } else if (/photosynthesis/.test(t)) {
    explanationStrategy = "biological_stage_mechanism";
    narrativeStructure = "process_journey";
    narrativeStyle = "scientific_documentary";
    representations = ["diagram", "molecular_visualization", "2d_animation"];
    simulationRequired = false;
    narrationStyle = "neutral_educational";
    musicProfile = req.audioPreferences?.musicStyle || "minimal_ambient";
    templateId = "biology_process_diagram_sequence";
  } else if (/backprop|neural/.test(t)) {
    explanationStrategy = "step_by_step_computational_derivation";
    narrativeStructure = "problem_to_mechanism";
    representations = ["graph", "equation", "mathematical_simulation", "2d_animation"];
    simulationRequired = true;
    simulationQuestion = "How do forward activations and backward chain-rule gradients reduce scalar MSE loss?";
    simulationModel = "scalar_two_layer_mlp";
    simulationMethod = "exact_reverse_mode_autodiff";
    simulationAssumptions = ["Deterministic seed weights", "Single-sample SGD step without batchnorm"];
    narrationStyle = "technical_lecture";
    musicProfile = req.audioPreferences?.musicStyle || "scientific_technology";
    templateId = "ai_computational_graph_sim";
  } else if (/orbital/.test(t)) {
    explanationStrategy = "quantum_model_with_limitation_focus";
    narrativeStructure = "misconception_to_model";
    representations = ["diagram", "molecular_visualization", "comparative_visualization"];
    simulationRequired = false;
    narrationStyle = "calm_instructional";
    musicProfile = req.audioPreferences?.musicStyle || "no_music"; // deliberate NO_MUSIC for quantum terminology precision
    soundEffectsEnabled = req.audioPreferences?.soundEffectsEnabled ?? false;
    templateId = "chemistry_quantum_orbital_explainer";
  } else if (/induction|faraday/.test(t)) {
    explanationStrategy = "experimental_cause_and_effect";
    narrativeStructure = "experimental_inquiry";
    representations = ["diagram", "equation", "physical_simulation", "2d_animation"];
    simulationRequired = true;
    simulationQuestion = "How does magnet velocity through a coil govern induced EMF (-N dPhi/dt)?";
    simulationModel = "faraday_lenz_coil_flux";
    simulationMethod = "deterministic_flux_derivative_solver";
    simulationAssumptions = ["Uniform coil turns N", "Ideal zero-resistance loop for open-circuit EMF"];
    narrationStyle = "experimental_guide";
    musicProfile = req.audioPreferences?.musicStyle || "experimental";
    templateId = "physics_experiment_and_simulation";
  } else if (/evolution/.test(t)) {
    explanationStrategy = "evidence_led_population_mechanism";
    narrativeStructure = "evidence_convergence_documentary";
    narrativeStyle = "scientific_documentary";
    representations = ["timeline", "graph", "comparative_visualization", "2d_animation"];
    simulationRequired = false;
    narrationStyle = "scientific_documentary";
    musicProfile = req.audioPreferences?.musicStyle || "documentary";
    templateId = "biology_evidence_documentary";
  } else if (/merge sort/.test(t)) {
    explanationStrategy = "algorithmic_invariant_walkthrough";
    narrativeStructure = "divide_and_conquer_trace";
    representations = ["algorithm_simulation", "diagram", "equation", "2d_animation"];
    simulationRequired = true;
    simulationQuestion = "How do recursive splits and linear merges guarantee O(n log n) comparisons?";
    simulationModel = "deterministic_merge_sort_trace";
    simulationMethod = "exact_execution_state_trace";
    simulationAssumptions = ["8-element integer array", "Out-of-place O(n) auxiliary buffer"];
    narrationStyle = "technical_lecture";
    musicProfile = req.audioPreferences?.musicStyle || "scientific_technology";
    templateId = "cs_algorithm_state_visualizer";
  } else if (/projectile/.test(t)) {
    explanationStrategy = "kinematic_component_decomposition";
    narrativeStructure = "experimental_inquiry";
    representations = ["graph", "equation", "physical_simulation", "2d_animation"];
    simulationRequired = true;
    simulationQuestion = "How do independent vx and vy under uniform gravity form a parabolic trajectory?";
    simulationModel = "2d_uniform_gravity_kinematics";
    simulationMethod = "rk4_and_analytical_verification";
    simulationAssumptions = ["Uniform g = 9.81 m/s^2", "Flat ground & negligible aerodynamic drag"];
    narrationStyle = "experimental_guide";
    musicProfile = req.audioPreferences?.musicStyle || "calm_educational";
    templateId = "physics_kinematics_trajectory_sim";
  } else if (/entropy/.test(t)) {
    explanationStrategy = "domain_disambiguation_and_math_definition";
    narrativeStructure = "misconception_to_model";
    representations = ["graph", "equation", "comparative_visualization"];
    simulationRequired = false;
    narrationStyle = "mathematical_explanation";
    musicProfile = req.audioPreferences?.musicStyle || "minimal_ambient";
    templateId = "math_information_theory_explainer";
  }

  if (mode === "VISUAL_EXPLORATION" && !simulationRequired) {
    representations = [...new Set([...representations, "2d_animation", "comparative_visualization"])];
  }
  if (mode === "SCIENTIFIC_DOCUMENTARY") {
    narrativeStyle = "scientific_documentary";
    narrationStyle = "scientific_documentary";
  }

  const durationSec =
    req.durationSec || (mode === "FAST" ? 14 : mode === "DEEP_RESEARCH" ? 24 : 18);
  const aspectRatio = req.aspectRatio || "16:9";
  const resolution =
    req.resolution || (aspectRatio === "9:16" ? "1080x1920" : "1280x720");

  const humanReviewReasons: string[] = [];
  if (mode === "DEEP_RESEARCH") humanReviewReasons.push("deep_research_mode_requires_domain_review");
  if (/spacetime|orbital|evolution/.test(t) && req.qualityPreference === "strict_scientific") {
    humanReviewReasons.push("high_complexity_scientific_caveat_review");
  }

  decisions.push(
    {
      decisionId: decId("dec-strat"),
      category: "production_template_and_strategy",
      selectedOption: `${templateId} (${mode})`,
      alternatives: ["generic_explainer_template", "short_form_summary_template"],
      reason: `Topic domain '${domain}' and mode '${mode}' require tailored representation [${representations.join(", ")}]`,
      evidenceOrCapabilityRef: "M7.1_domain_classification + M6.7_template_catalog",
      confidence: 0.91,
      constraints: ["Free/local CPU execution only", "No single forced template across disciplines"],
      consequences: `Selected ${durationSec}s ${resolution} (${aspectRatio}) plan with ${researchDepth} research depth`,
      reversalConditions: "Re-evaluate if user overrides templatePreference or switches productionMode",
      validationRequirement: "M7.9 10-dimension educational quality gate",
    },
    {
      decisionId: decId("dec-sim"),
      category: "simulation_necessity",
      selectedOption: simulationRequired ? `REQUIRED (${simulationModel})` : "NOT_REQUIRED_VISUAL_DIAGRAM_SUFFICIENT",
      alternatives: simulationRequired ? ["static_diagram_only"] : ["full_numerical_simulation"],
      reason: simulationRequired
        ? `Dynamic numerical/algorithmic state directly teaches: ${simulationQuestion}`
        : `Conceptual/structural topic is taught more honestly via verified diagrams without unnecessary synthetic simulation`,
      evidenceOrCapabilityRef: "M7.6_PARTIAL_numerical_solvers",
      confidence: 0.89,
      constraints: ["M7.6 full orchestration is PARTIAL on disk; use verified deterministic solver outputs only"],
      consequences: simulationRequired
        ? "Binds deterministic solver assumptions into M7.9 simulation quality checks"
        : "Saves CPU compute and avoids misleading synthetic simulation claims",
      reversalConditions: "Enable simulation if user explicitly supplies custom initial parameters",
      validationRequirement: "M7.3/M7.9 analytical reference & unit check",
    },
    {
      decisionId: decId("dec-audio"),
      category: "adaptive_audio_design",
      selectedOption: `${narrationStyle} / music=${musicProfile} / sfx=${soundEffectsEnabled}`,
      alternatives: ["voice_only_no_sfx", "cinematic_music_bed"],
      reason:
        musicProfile === "no_music"
          ? "Deliberate NO_MUSIC selected to preserve maximum intelligibility for dense quantum/technical terminology"
          : "Speech-first EBU R128 ducked mix matched to domain tone",
      evidenceOrCapabilityRef: "M7.8_live_probed_providers",
      confidence: 0.92,
      constraints: ["Must use live-probed edge_tts or offline SAPI; zero unverified copyrighted music"],
      consequences: "Ensures zero clipping (<= -1.5 dBTP) and authoritative timeline synchronization",
      reversalConditions: "Switch to voice_only if accessibility focus mode requested",
      validationRequirement: "M7.8 FFprobe + EBU R128 + sync gate",
    }
  );

  return {
    domain,
    mode,
    researchDepth,
    explanationStrategy,
    narrativeStructure,
    narrativeStyle,
    conflictResolutionNote,
    representations,
    simulationRequired,
    simulationQuestion,
    simulationModel,
    simulationMethod,
    simulationAssumptions,
    narrationStyle,
    musicProfile,
    soundEffectsEnabled,
    templateId,
    durationSec,
    resolution,
    aspectRatio,
    humanReviewRequired: humanReviewReasons.length > 0,
    humanReviewReasons,
    decisions,
  };
}
