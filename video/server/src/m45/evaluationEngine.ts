/**
 * M4.5 Phase H — Evidence-Based AI Video Evaluation Engine.
 *
 * Evaluates a rendered or planned variant across 6 dimensions at scene-level
 * and video-level using ONLY measurable, verifiable evidence (M4.2 scientific
 * checks, narrative validation, composition timeline integrity, M4.4 metrics,
 * and M4.3 FFprobe/FFmpeg technical QC).
 *
 * NEVER invents viewer retention, engagement, watch time, or human approval.
 * All human-only criteria remain explicitly `NOT_VERIFIED`.
 */
import type { M43QualityReport, M43QualityVerdict } from "../m43/types.js";
import type { M44RenderMetrics } from "../m44/types.js";
import { validateCompositionIntegrity } from "./adaptiveComposer.js";
import { validateCinematicPlan } from "./cinematicEngine.js";
import { validateNarrativePlan } from "./narrativeEngine.js";
import type {
  M45AdaptiveComposition,
  M45CinematicPlan,
  M45DimensionScore,
  M45EvaluationFinding,
  M45EvaluationReport,
  M45NarrativePlan,
  M45VisualStrategyPlan,
} from "./types.js";

export const HUMAN_ONLY_NOT_VERIFIED_ITEMS = [
  "Viewer retention / watch time (NOT_VERIFIED — no audience telemetry)",
  "Audience engagement / satisfaction (NOT_VERIFIED — no human study)",
  "Pedagogical learning gain & conceptual clarity for human students (NOT_VERIFIED — requires human educator review)",
  "Voice naturalness & emotional prosody (NOT_VERIFIED — requires human listening)",
  "Aesthetic taste & cinematic beauty (NOT_VERIFIED — subjective human review)",
];

export function evaluateVariant(opts: {
  evaluationId: string;
  variantId: string;
  narrative: M45NarrativePlan;
  visualStrategy: M45VisualStrategyPlan;
  cinematic: M45CinematicPlan;
  composition: M45AdaptiveComposition;
  validClaimIds: Set<string>;
  scientificConsistencyIssues?: string[];
  qcReport?: M43QualityReport | null;
  renderMetrics?: M44RenderMetrics | null;
  targetDurationRangeSec?: [number, number];
}): M45EvaluationReport {
  const findings: M45EvaluationFinding[] = [];
  let seq = 1;
  const nextId = () => `f-${opts.variantId}-${seq++}`;

  // ── DIMENSION 1: SCIENTIFIC ACCURACY (Hard blocker on critical errors) ───
  const sciIssues = opts.scientificConsistencyIssues ?? [];
  const sciQcCritical =
    opts.qcReport?.checks.filter(
      (c) => (c.category === "scientific" || c.id.includes("scientific") || c.id.includes("claim")) && c.status === "FAILED"
    ) ?? [];

  for (const msg of sciIssues) {
    findings.push({
      findingId: nextId(),
      dimension: "scientific_accuracy",
      severity: "critical",
      sceneId: "global",
      timeRangeSec: [0, opts.composition.totalDurationSec],
      evidence: `Domain model scientific consistency validator reported: ${msg}`,
      explanation: "Underlying scientific model failed domain consistency invariant.",
      recommendedCorrection: "Fix domain equation/state generator and re-run M4.2 validation.",
      autoFixable: false,
      verificationMethod: "M4.2 DomainPlugin.validateScientificConsistency",
    });
  }
  for (const qc of sciQcCritical) {
    findings.push({
      findingId: nextId(),
      dimension: "scientific_accuracy",
      severity: "critical",
      sceneId: "global",
      timeRangeSec: [0, opts.composition.totalDurationSec],
      evidence: `${qc.id}: ${qc.detail}`,
      explanation: "M4.3 scientific/claim verification gate failed.",
      recommendedCorrection: "Resolve unverified/refuted scientific claims before delivery.",
      autoFixable: false,
      verificationMethod: "M4.3 QualityGate scientific_claim_check",
    });
  }
  if (opts.visualStrategy.decisions.some((d) => d.capabilityStatus === "UNSUPPORTED")) {
    findings.push({
      findingId: nextId(),
      dimension: "scientific_accuracy",
      severity: "critical",
      sceneId: "global",
      timeRangeSec: null,
      evidence: `Visual strategy for ${opts.visualStrategy.domainId} is UNSUPPORTED`,
      explanation: "No verified scientific model exists for this domain.",
      recommendedCorrection: "Add verified M4.2 domain plugin before generating video.",
      autoFixable: false,
      verificationMethod: "M4.5 VisualPlanner capabilityStatus check",
    });
  }
  const sciCriticalCount = findings.filter((f) => f.dimension === "scientific_accuracy" && f.severity === "critical").length;
  const sciScore = sciCriticalCount > 0 ? 0 : 96;

  // ── DIMENSION 2: EDUCATIONAL CLARITY ─────────────────────────────────────
  const narVal = validateNarrativePlan(opts.narrative, opts.validClaimIds);
  for (const err of narVal.errors) {
    findings.push({
      findingId: nextId(),
      dimension: "educational_clarity",
      severity: "critical",
      sceneId: "global",
      timeRangeSec: [0, opts.composition.totalDurationSec],
      evidence: err,
      explanation: "Narrative structure violated core pedagogical clarity rule.",
      recommendedCorrection: "Rebalance scene wording or claim bindings.",
      autoFixable: true,
      verificationMethod: "M4.5 validateNarrativePlan",
    });
  }
  for (const sc of opts.composition.scenes) {
    if (sc.wordsPerSec > 3.5) {
      findings.push({
        findingId: nextId(),
        dimension: "educational_clarity",
        severity: "warning",
        sceneId: sc.sceneId,
        timeRangeSec: [sc.startSec, sc.endSec],
        evidence: `Scene ${sc.sceneId} narration rate = ${sc.wordsPerSec} words/sec (> 3.5 wps threshold)`,
        explanation: "High speech density reduces conceptual absorption time.",
        recommendedCorrection: "Split scene or allocate longer duration + simplify visual clutter.",
        autoFixable: true,
        verificationMethod: "M4.5 AdaptiveComposition wordsPerSec measurement",
      });
    }
  }
  const eduCrit = findings.filter((f) => f.dimension === "educational_clarity" && f.severity === "critical").length;
  const eduWarn = findings.filter((f) => f.dimension === "educational_clarity" && f.severity === "warning").length;
  const eduScore = Math.max(0, 94 - eduCrit * 40 - eduWarn * 7);

  // ── DIMENSION 3: VISUAL QUALITY ──────────────────────────────────────────
  const cinVal = validateCinematicPlan(opts.cinematic);
  for (const err of cinVal.errors) {
    findings.push({
      findingId: nextId(),
      dimension: "visual_quality",
      severity: "critical",
      sceneId: "global",
      timeRangeSec: null,
      evidence: err,
      explanation: "Camera framing or zoom risks clipping scientific labels.",
      recommendedCorrection: "Constrain camera zoom range within [0.9, 1.25].",
      autoFixable: true,
      verificationMethod: "M4.5 validateCinematicPlan",
    });
  }
  const freezeCheck = opts.qcReport?.checks.find((c) => c.id.includes("freeze"));
  const freezeCount = freezeCheck ? Number(freezeCheck.detail.match(/(\d+)/)?.[1] ?? "0") : 0;
  if (freezeCheck && freezeCheck.status !== "PASS") {
    findings.push({
      findingId: nextId(),
      dimension: "visual_quality",
      severity: freezeCheck.status === "FAILED" ? "critical" : "warning",
      sceneId: opts.composition.scenes[opts.composition.scenes.length - 1]?.sceneId ?? "global",
      timeRangeSec: [0, opts.composition.totalDurationSec],
      evidence: `FFmpeg freezedetect: ${freezeCheck.detail}`,
      explanation: "Static or overly slow motion segments detected in rendered video.",
      recommendedCorrection: "Boost continuous motion cadence and camera micro-tracking.",
      autoFixable: true,
      verificationMethod: "FFmpeg freezedetect",
    });
  }
  const visCrit = findings.filter((f) => f.dimension === "visual_quality" && f.severity === "critical").length;
  const visWarn = findings.filter((f) => f.dimension === "visual_quality" && f.severity === "warning").length;
  const visScore = Math.max(0, 95 - visCrit * 35 - visWarn * 10 - Math.min(12, freezeCount * 4));

  // ── DIMENSION 4: NARRATIVE QUALITY ───────────────────────────────────────
  for (const w of narVal.warnings) {
    findings.push({
      findingId: nextId(),
      dimension: "narrative_quality",
      severity: "warning",
      sceneId: "global",
      timeRangeSec: [0, opts.composition.totalDurationSec],
      evidence: w,
      explanation: "Minor narrative phrasing repetition or dense beat.",
      recommendedCorrection: "Adjust pacing multiplier or refine transition wording.",
      autoFixable: true,
      verificationMethod: "M4.5 validateNarrativePlan",
    });
  }
  const narScore = Math.max(0, Math.round(94 - narVal.repetitionScore * 50 - narVal.warnings.length * 5));

  // ── DIMENSION 5: AUDIOVISUAL SYNCHRONIZATION ─────────────────────────────
  const compVal = validateCompositionIntegrity(opts.composition);
  for (const err of compVal.errors) {
    findings.push({
      findingId: nextId(),
      dimension: "audiovisual_sync",
      severity: "critical",
      sceneId: "global",
      timeRangeSec: [0, opts.composition.totalDurationSec],
      evidence: err,
      explanation: "Timeline or subtitle cue out of sync with scene bounds.",
      recommendedCorrection: "Re-compose authoritative timeline and re-chunk subtitles.",
      autoFixable: true,
      verificationMethod: "M4.5 validateCompositionIntegrity",
    });
  }
  const avDiffCheck = opts.qcReport?.checks.find((c) => c.id.includes("sync") || c.id.includes("av_duration"));
  if (avDiffCheck && avDiffCheck.status !== "PASS") {
    findings.push({
      findingId: nextId(),
      dimension: "audiovisual_sync",
      severity: avDiffCheck.status === "FAILED" ? "critical" : "warning",
      sceneId: "global",
      timeRangeSec: [0, opts.composition.totalDurationSec],
      evidence: `A/V sync check: ${avDiffCheck.detail}`,
      explanation: "Audio and video durations drifted beyond tight sync threshold.",
      recommendedCorrection: "Realign scene durations to audio speech length.",
      autoFixable: true,
      verificationMethod: "M4.3 FFprobe A/V duration comparison",
    });
  }
  const syncCrit = findings.filter((f) => f.dimension === "audiovisual_sync" && f.severity === "critical").length;
  const syncWarn = findings.filter((f) => f.dimension === "audiovisual_sync" && f.severity === "warning").length;
  const syncScore = Math.max(0, 96 - syncCrit * 40 - syncWarn * 10);

  // ── DIMENSION 6: TECHNICAL QUALITY (Hard blocker on critical errors) ─────
  let techScore: number | null = null;
  let techStatus: M43QualityVerdict = "NOT_VERIFIED";
  let techBlocker = false;
  let techEvidence = "No rendered MP4 QC report provided yet (planning-only mode).";

  if (opts.qcReport) {
    const techChecks = opts.qcReport.checks.filter((c) => c.automated && c.category !== "human");
    const failedTech = techChecks.filter((c) => c.status === "FAILED");
    const warnTech = techChecks.filter((c) => c.status === "WARNING");
    for (const fc of failedTech) {
      findings.push({
        findingId: nextId(),
        dimension: "technical_quality",
        severity: "critical",
        sceneId: "global",
        timeRangeSec: [0, opts.composition.totalDurationSec],
        evidence: `${fc.id}: ${fc.detail}`,
        explanation: "Rendered MP4 failed technical broadcast specification.",
        recommendedCorrection: "Re-render MP4 via M4.3+M4.4 canonical FFmpeg encoder profile.",
        autoFixable: true,
        verificationMethod: `M4.3 QC (${fc.id})`,
      });
    }
    const [minDur, maxDur] = opts.targetDurationRangeSec ?? [45, 65];
    const durCheck = opts.qcReport.checks.find((c) => c.id.includes("duration"));
    const parsedDur = durCheck ? Number(durCheck.detail.match(/([0-9.]+)s/)?.[1] ?? "0") : 0;
    if (parsedDur > 0 && (parsedDur < minDur || parsedDur > maxDur)) {
      findings.push({
        findingId: nextId(),
        dimension: "technical_quality",
        severity: "warning",
        sceneId: "global",
        timeRangeSec: [0, parsedDur],
        evidence: `Duration ${parsedDur}s outside target [${minDur}..${maxDur}]s`,
        explanation: "Video duration slightly outside target window.",
        recommendedCorrection: "Adjust targetDurationSec within [45..65]s.",
        autoFixable: true,
        verificationMethod: "FFprobe duration check",
      });
    }
    techBlocker = failedTech.length > 0;
    techScore = techBlocker ? 0 : Math.max(70, 98 - warnTech.length * 6);
    techStatus = techBlocker ? "FAILED" : warnTech.length > 0 ? "WARNING" : "PASS";
    techEvidence = `${techChecks.filter((c) => c.status === "PASS").length}/${techChecks.length} automated FFprobe/FFmpeg checks PASS (automatedVerdict=${opts.qcReport.automatedVerdict})`;
  }

  const dimensions: M45DimensionScore[] = [
    {
      dimension: "scientific_accuracy",
      score: sciScore,
      status: sciCriticalCount > 0 ? "FAILED" : "PASS",
      hardBlocker: sciCriticalCount > 0,
      evidenceSummary:
        sciCriticalCount > 0
          ? `${sciCriticalCount} critical scientific accuracy blocker(s) detected`
          : `Verified against M4.2 model (${opts.visualStrategy.domainId}/${opts.visualStrategy.conceptId}) + ${opts.composition.preservedClaimIds.length} grounded claim(s)`,
    },
    {
      dimension: "educational_clarity",
      score: eduScore,
      status: eduCrit > 0 ? "FAILED" : eduWarn > 0 ? "WARNING" : "PASS",
      hardBlocker: eduCrit > 0,
      evidenceSummary: `Narrative structure=${opts.narrative.structureId}; max speech rate=${narVal.maxWordsPerSec} wps`,
    },
    {
      dimension: "visual_quality",
      score: visScore,
      status: visCrit > 0 ? "FAILED" : visWarn > 0 ? "WARNING" : "PASS",
      hardBlocker: visCrit > 0,
      evidenceSummary: `Method=${opts.visualStrategy.primaryMethod} (3D=${opts.visualStrategy.uses3D}); freezeSegments=${freezeCount}`,
    },
    {
      dimension: "narrative_quality",
      score: narScore,
      status: narVal.warnings.length > 0 ? "WARNING" : "PASS",
      hardBlocker: false,
      evidenceSummary: `${opts.narrative.scenes.length} scenes; bigram repetition=${narVal.repetitionScore}`,
    },
    {
      dimension: "audiovisual_sync",
      score: syncScore,
      status: syncCrit > 0 ? "FAILED" : syncWarn > 0 ? "WARNING" : "PASS",
      hardBlocker: syncCrit > 0,
      evidenceSummary: `Single authoritative timeline (${opts.composition.totalDurationSec}s); subtitle cues verified`,
    },
    {
      dimension: "technical_quality",
      score: techScore,
      status: techStatus,
      hardBlocker: techBlocker,
      evidenceSummary: techEvidence,
    },
  ];

  const hasHardBlocker = dimensions.some((d) => d.hardBlocker);
  const weakSceneIds = Array.from(
    new Set(
      findings
        .filter((f) => f.severity !== "info" && f.sceneId !== "global")
        .map((f) => f.sceneId)
    )
  );
  if (weakSceneIds.length === 0 && findings.some((f) => f.severity === "warning" && f.autoFixable)) {
    const densest = [...opts.composition.scenes].sort((a, b) => b.wordsPerSec - a.wordsPerSec)[0];
    if (densest) weakSceneIds.push(densest.sceneId);
  }

  // Never mask a hard blocker by averaging!
  const numericScores = dimensions.map((d) => d.score).filter((s): s is number => s !== null);
  const avg = numericScores.length ? Math.round(numericScores.reduce((a, b) => a + b, 0) / numericScores.length) : 0;
  const automatedScore = hasHardBlocker ? Math.min(35, avg) : avg;
  const automatedVerdict: M43QualityVerdict = hasHardBlocker
    ? "FAILED"
    : dimensions.some((d) => d.status === "NOT_VERIFIED")
      ? "NOT_VERIFIED"
      : findings.some((f) => f.severity === "warning")
        ? "WARNING"
        : "PASS";

  return {
    version: "m4.5",
    evaluationId: opts.evaluationId,
    variantId: opts.variantId,
    dimensions,
    findings,
    weakSceneIds,
    hasHardBlocker,
    automatedScore,
    automatedVerdict,
    humanReviewStatus: "NOT_VERIFIED",
    humanNotVerifiedItems: [...HUMAN_ONLY_NOT_VERIFIED_ITEMS],
    generatedAt: new Date().toISOString(),
  };
}
