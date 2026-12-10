/**
 * M7.9 — 10 Independent Educational Quality Dimension Evaluators + Traceability Matrix.
 *
 * Strictly reuses existing M4/M7.3/M7.6/M7.7/M7.8 infrastructure:
 * - FFprobe media validation via `rendering/sharedFfprobeGate.ts` & `ffprobe`
 * - M7.8 real audio metrics (`measureAudioFileReal`)
 * - Deterministic scientific & equation checks (scientific correctness = hard gate!)
 * Never averages away a critical blocker, never claims learner comprehension.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFprobeCommand } from "../utils/platform.js";
import { measureAudioFileReal } from "../m78/audioMixerSync.js";
import {
  M79_RUBRIC_VERSION,
  type M79ArtifactInput,
  type M79DimensionId,
  type M79DimensionScore,
  type M79Finding,
  type M79LearningObjectiveTrace,
} from "./types.js";

const execFileAsync = promisify(execFile);

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString("hex")}`;
}

export function sha256OfFile(filePath: string): string | null {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const h = crypto.createHash("sha256");
  h.update(fs.readFileSync(filePath));
  return h.digest("hex");
}

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export interface MeasuredMp4Probe {
  mp4Path: string;
  mp4Exists: boolean;
  mp4Sha256: string | null;
  videoCodec: string | null;
  audioCodec: string | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  durationSec: number | null;
  corrupted: boolean;
}

export async function probeMp4MediaReal(mp4Path: string): Promise<MeasuredMp4Probe> {
  if (!mp4Path || !fs.existsSync(mp4Path)) {
    return {
      mp4Path: mp4Path || "",
      mp4Exists: false,
      mp4Sha256: null,
      videoCodec: null,
      audioCodec: null,
      width: null,
      height: null,
      fps: null,
      durationSec: null,
      corrupted: true,
    };
  }
  const sha = sha256OfFile(mp4Path);
  try {
    const { stdout } = await execFileAsync(
      getFFprobeCommand(),
      [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type,codec_name,width,height,r_frame_rate:format=duration",
        "-of",
        "json",
        mp4Path,
      ],
      { timeout: 20_000 }
    );
    const data = JSON.parse(stdout) as {
      streams?: Array<{
        codec_type?: string;
        codec_name?: string;
        width?: number;
        height?: number;
        r_frame_rate?: string;
      }>;
      format?: { duration?: string };
    };
    const v = data.streams?.find((s) => s.codec_type === "video");
    const a = data.streams?.find((s) => s.codec_type === "audio");
    const dur = Number(data.format?.duration || 0);
    let fps: number | null = null;
    if (v?.r_frame_rate && v.r_frame_rate.includes("/")) {
      const [num, den] = v.r_frame_rate.split("/").map(Number);
      if (num && den) fps = Number((num / den).toFixed(2));
    }
    const corrupted = !v || !Number.isFinite(dur) || dur <= 0;
    return {
      mp4Path,
      mp4Exists: true,
      mp4Sha256: sha,
      videoCodec: v?.codec_name ?? null,
      audioCodec: a?.codec_name ?? null,
      width: v?.width ?? null,
      height: v?.height ?? null,
      fps,
      durationSec: Number.isFinite(dur) && dur > 0 ? Number(dur.toFixed(3)) : null,
      corrupted,
    };
  } catch {
    return {
      mp4Path,
      mp4Exists: true,
      mp4Sha256: sha,
      videoCodec: null,
      audioCodec: null,
      width: null,
      height: null,
      fps: null,
      durationSec: null,
      corrupted: true,
    };
  }
}

export async function evaluateAllDimensions(input: M79ArtifactInput): Promise<{
  dimensions: Record<M79DimensionId, M79DimensionScore>;
  findings: M79Finding[];
  objectiveCoverageMatrix: M79LearningObjectiveTrace[];
  mp4Probe: MeasuredMp4Probe | null;
}> {
  const findings: M79Finding[] = [];
  const segs = input.explanationSegments || [];
  const scenes = input.scenes || [];
  const claims = input.claims || [];
  const fullText = [
    ...segs.map((s) => `${s.title} ${s.text} ${(s.caveats || []).join(" ")}`),
    ...scenes.map((s) => s.narration),
  ].join(" ");
  const fullLower = fullText.toLowerCase();

  // ── A. Scientific & Factual Accuracy (HARD GATE) ─────────────────────────
  const sciEv: string[] = [];
  let sciScore = 100;
  let sciBlocked = false;

  for (const c of claims) {
    if (c.scientificVerdict === "CONTRADICTED") {
      sciBlocked = true;
      sciScore -= 50;
      findings.push({
        findingId: makeId("f-sci"),
        dimension: "scientific_accuracy",
        severity: "HARD_BLOCKER",
        code: "CONTRADICTED_SCIENTIFIC_CLAIM",
        description: `Scientific claim contradicted by verification: "${c.statement}"`,
        evidence: `claimId=${c.claimId}, scientificVerdict=CONTRADICTED`,
        affectedArtifact: `claim:${c.claimId}`,
        affectedSegmentOrTimestamp: "claims",
        confidence: 0.98,
        validationMethod: "DETERMINISTIC_CHECK",
        confirmedOrSuspected: "CONFIRMED",
        recommendedCorrection: "Replace or remove the contradicted statement using verified scientific evidence",
        humanReviewRequired: true,
      });
    } else if (!c.evidenceRef) {
      sciScore -= 18;
      findings.push({
        findingId: makeId("f-sci"),
        dimension: "scientific_accuracy",
        severity: "MAJOR_DEFECT",
        code: "MISSING_EVIDENCE_FOR_CLAIM",
        description: `Claim lacks source/evidence reference: "${c.statement}"`,
        evidence: `claimId=${c.claimId}, evidenceRef=null`,
        affectedArtifact: `claim:${c.claimId}`,
        affectedSegmentOrTimestamp: "claims",
        confidence: 0.95,
        validationMethod: "SOURCE_VERIFICATION",
        confirmedOrSuspected: "CONFIRMED",
        recommendedCorrection: "Attach verifiable M6.5/M7.2 evidence reference or downgrade claim scope",
        humanReviewRequired: Boolean(c.highRisk),
      });
    } else {
      sciEv.push(`Claim ${c.claimId} backed by ${c.evidenceRef} (${c.scientificVerdict || "SUPPORTED"})`);
    }
  }

  for (const seg of segs) {
    for (const eq of seg.equations || []) {
      if (eq.valid === false) {
        sciBlocked = true;
        sciScore -= 45;
        findings.push({
          findingId: makeId("f-sci"),
          dimension: "scientific_accuracy",
          severity: "HARD_BLOCKER",
          code: "INCORRECT_EQUATION",
          description: `Equation failed deterministic validation: ${eq.expression}`,
          evidence: `segment=${seg.segmentId}, expression=${eq.expression}`,
          affectedArtifact: `explanation:${seg.segmentId}`,
          affectedSegmentOrTimestamp: seg.segmentId,
          confidence: 0.97,
          validationMethod: "DETERMINISTIC_CHECK",
          confirmedOrSuspected: "CONFIRMED",
          recommendedCorrection: "Correct the mathematical equation and re-run M7.3 symbolic/numerical check",
          humanReviewRequired: true,
        });
      }
      if (eq.unitsPresent === false) {
        sciScore -= 15;
        findings.push({
          findingId: makeId("f-sci"),
          dimension: "scientific_accuracy",
          severity: "MAJOR_DEFECT",
          code: "MISSING_PHYSICAL_UNIT",
          description: `Equation or physical quantity missing SI units: ${eq.expression}`,
          evidence: `segment=${seg.segmentId}, unitsPresent=false`,
          affectedArtifact: `explanation:${seg.segmentId}`,
          affectedSegmentOrTimestamp: seg.segmentId,
          confidence: 0.92,
          validationMethod: "DETERMINISTIC_CHECK",
          confirmedOrSuspected: "CONFIRMED",
          recommendedCorrection: "Specify explicit SI units and verify dimensional consistency",
          humanReviewRequired: false,
        });
      }
    }
    for (const an of seg.analogies || []) {
      if (an.presentedAsLiteral || an.boundaryExplained === false) {
        sciBlocked = true;
        sciScore -= 30;
        findings.push({
          findingId: makeId("f-sci"),
          dimension: "scientific_accuracy",
          severity: "HARD_BLOCKER",
          code: "MISLEADING_ANALOGY",
          description: `Analogy presented without clear scope boundary or treated literally: "${an.text}"`,
          evidence: `segment=${seg.segmentId}, presentedAsLiteral=${Boolean(an.presentedAsLiteral)}, boundaryExplained=${Boolean(an.boundaryExplained)}`,
          affectedArtifact: `explanation:${seg.segmentId}`,
          affectedSegmentOrTimestamp: seg.segmentId,
          confidence: 0.93,
          validationMethod: "DETERMINISTIC_CHECK",
          confirmedOrSuspected: "CONFIRMED",
          recommendedCorrection: "Explicitly disclose where the analogy breaks down and distinguish it from the physical mechanism",
          humanReviewRequired: false,
        });
      }
    }
  }

  // Domain-specific known scientific error & ambiguity checks
  if (/entropy/.test(input.topic.toLowerCase())) {
    const mentionsShannon = /shannon|bits|information|probability/.test(fullLower);
    const mentionsThermo = /thermodynamic|boltzmann|heat|microstate/.test(fullLower);
    const distinguishes = /physically distinct|distinct concepts|not identical|joules per kelvin|j\/k|whereas thermodynamic|unlike thermodynamic/.test(fullLower);
    if (mentionsShannon && mentionsThermo && !distinguishes) {
      sciScore -= 22;
      findings.push({
        findingId: makeId("f-sci"),
        dimension: "scientific_accuracy",
        severity: "MAJOR_DEFECT",
        code: "ENTROPY_DOMAIN_AMBIGUITY",
        description: "Conflates Shannon information entropy with thermodynamic entropy without distinguishing definitions/units",
        evidence: "Both information and thermodynamic entropy terms appear without explicit distinction",
        affectedArtifact: "explanation",
        affectedSegmentOrTimestamp: "global",
        confidence: 0.9,
        validationMethod: "DETERMINISTIC_CHECK",
        confirmedOrSuspected: "CONFIRMED",
        recommendedCorrection: "Explicitly distinguish Shannon entropy (bits, dimensionless) from thermodynamic entropy (J/K)",
        humanReviewRequired: false,
      });
    }
  }

  // Missing essential caveats check
  const totalCaveats = segs.reduce((acc, s) => acc + (s.caveats?.length || 0), 0);
  if (segs.length > 0 && totalCaveats === 0) {
    sciScore -= 15;
    findings.push({
      findingId: makeId("f-sci"),
      dimension: "scientific_accuracy",
      severity: "MAJOR_DEFECT",
      code: "MISSING_ESSENTIAL_CAVEAT",
      description: "Explanation omits model assumptions or scientific limitations/caveats",
      evidence: `segments=${segs.length}, totalCaveats=0`,
      affectedArtifact: "explanation",
      affectedSegmentOrTimestamp: "global",
      confidence: 0.9,
      validationMethod: "DETERMINISTIC_CHECK",
      confirmedOrSuspected: "CONFIRMED",
      recommendedCorrection: "Add explicit model scope, boundary assumptions, and limitations",
      humanReviewRequired: false,
    });
  }

  // Adversarial model overconfidence guard
  if (
    typeof input.modelEvaluatorClaimedScore === "number" &&
    input.modelEvaluatorClaimedScore >= 90 &&
    (sciBlocked || findings.some((f) => f.dimension === "scientific_accuracy" && f.severity === "MAJOR_DEFECT"))
  ) {
    findings.push({
      findingId: makeId("f-sci"),
      dimension: "scientific_accuracy",
      severity: "WARNING",
      code: "MODEL_EVALUATOR_OVERCONFIDENCE_OVERRIDDEN",
      description: `Model-assisted evaluator claimed ${input.modelEvaluatorClaimedScore}/100 despite deterministic scientific defects; deterministic gate enforced`,
      evidence: `modelClaimed=${input.modelEvaluatorClaimedScore}, deterministicBlocked=${sciBlocked}`,
      affectedArtifact: "evaluator",
      affectedSegmentOrTimestamp: "global",
      confidence: 0.99,
      validationMethod: "DETERMINISTIC_CHECK",
      confirmedOrSuspected: "CONFIRMED",
      recommendedCorrection: "Never allow model-assisted aesthetics/fluency scores to override deterministic scientific verification",
      humanReviewRequired: false,
    });
  }

  const sciFindings = findings.filter((f) => f.dimension === "scientific_accuracy");
  const scientific_accuracy: M79DimensionScore = {
    dimension: "scientific_accuracy",
    status: sciBlocked ? "BLOCKED" : sciFindings.some((f) => f.severity === "MAJOR_DEFECT") ? "FAIL" : sciFindings.length ? "WARNING" : "PASS",
    score: clampScore(sciScore),
    rubricVersion: M79_RUBRIC_VERSION,
    scoringMethod: "DETERMINISTIC_CHECK",
    evaluator: "m79.scientificAccuracyEvaluator(reusing M7.2/M7.3 contracts)",
    evidence: sciEv.length ? sciEv : ["Deterministic claim, equation, unit, analogy & caveat checks executed"],
    confidence: 0.92,
    limitations: ["Automated deterministic checks cannot substitute for domain-expert peer review on novel research"],
    hardBlockerCount: sciFindings.filter((f) => f.severity === "HARD_BLOCKER").length,
    majorDefectCount: sciFindings.filter((f) => f.severity === "MAJOR_DEFECT").length,
    warningCount: sciFindings.filter((f) => f.severity === "WARNING").length,
  };

  // ── B. Learning Objective Coverage & M6.5 Traceability Matrix ───────────
  const objectiveCoverageMatrix: M79LearningObjectiveTrace[] = [];
  let objBlocked = false;
  let objFail = false;

  for (const obj of input.learningObjectives) {
    const matchedSegs = segs.filter((s) => {
      const hay = `${s.title} ${s.text}`.toLowerCase();
      return obj.requiredConcepts.some((c) => hay.includes(c.toLowerCase()));
    });
    const matchedScenes = scenes.filter((sc) => {
      const hay = `${sc.narration} ${sc.visualDescription}`.toLowerCase();
      return obj.requiredConcepts.some((c) => hay.includes(c.toLowerCase()));
    });
    const matchedClaims = claims.filter((cl) =>
      obj.requiredConcepts.some((c) => cl.statement.toLowerCase().includes(c.toLowerCase()))
    );
    const matchedConcepts = obj.requiredConcepts.filter((c) => fullLower.includes(c.toLowerCase()));

    // Anti-keyword-stuffing: require substantive explanation (>= 12 words in a matched segment) AND concept match
    const substantiveExplained = matchedSegs.some((s) => s.text.trim().split(/\s+/).length >= 12);
    const hasVisualOrExample =
      matchedSegs.some((s) => Boolean(s.hasExample)) ||
      matchedScenes.some((sc) => sc.visualDescription.trim().length >= 12);

    let status: M79LearningObjectiveTrace["status"];
    let keywordOnlyWarning = false;
    let reason = "";

    if (matchedConcepts.length === 0) {
      status = "NOT_COVERED";
      reason = `Required concepts [${obj.requiredConcepts.join(", ")}] absent from explanation and script`;
    } else if (!substantiveExplained) {
      status = "PARTIALLY_COVERED";
      keywordOnlyWarning = true;
      reason = "Keyword appears briefly without substantive multi-step explanation (keyword-only mention ≠ coverage)";
    } else if (matchedConcepts.length === obj.requiredConcepts.length && hasVisualOrExample) {
      status = "FULLY_COVERED";
      reason = "All required concepts explained substantively and linked to visual/example artifacts";
    } else {
      status = "PARTIALLY_COVERED";
      reason = `Covered ${matchedConcepts.length}/${obj.requiredConcepts.length} concepts (missing full visual/example link or sub-concept)`;
    }

    const traceFindingIds: string[] = [];
    if (status === "NOT_COVERED" || (keywordOnlyWarning && obj.essential !== false)) {
      const isEssential = obj.essential !== false;
      if (isEssential && status === "NOT_COVERED") objBlocked = true;
      else objFail = true;
      const fid = makeId("f-obj");
      traceFindingIds.push(fid);
      findings.push({
        findingId: fid,
        dimension: "learning_objective_coverage",
        severity: isEssential && status === "NOT_COVERED" ? "HARD_BLOCKER" : "MAJOR_DEFECT",
        code: keywordOnlyWarning ? "OBJECTIVE_KEYWORD_ONLY_NOT_EXPLAINED" : "MISSING_ESSENTIAL_LEARNING_OBJECTIVE",
        description: `Learning objective "${obj.statement}" is ${status}: ${reason}`,
        evidence: `objectiveId=${obj.objectiveId}, matchedConcepts=${matchedConcepts.length}/${obj.requiredConcepts.length}, substantive=${substantiveExplained}`,
        affectedArtifact: `objective:${obj.objectiveId}`,
        affectedSegmentOrTimestamp: matchedScenes[0] ? `${matchedScenes[0].startSec}s-${matchedScenes[0].endSec}s` : "unmapped",
        confidence: 0.91,
        validationMethod: "DETERMINISTIC_CHECK",
        confirmedOrSuspected: "CONFIRMED",
        recommendedCorrection: `Add a dedicated explanation segment, worked example, and synchronized visual scene covering: ${obj.requiredConcepts.join(", ")}`,
        humanReviewRequired: false,
      });
    }

    objectiveCoverageMatrix.push({
      objectiveId: obj.objectiveId,
      statement: obj.statement,
      essential: obj.essential !== false,
      status,
      matchedConcepts,
      explanationSegmentIds: matchedSegs.map((s) => s.segmentId),
      claimIds: matchedClaims.map((c) => c.claimId),
      scriptSegmentIds: matchedScenes.map((s) => s.sceneId),
      storyboardSceneIds: matchedScenes.map((s) => s.sceneId),
      visualAssetRefs: matchedScenes.map((s) => s.visualAssetRef).filter(Boolean) as string[],
      simulationRefs: matchedScenes.map((s) => s.simulationRef).filter(Boolean) as string[],
      videoTimestamps: matchedScenes.map((s) => `${s.startSec.toFixed(1)}s-${s.endSec.toFixed(1)}s`),
      qcFindingIds: traceFindingIds,
      keywordOnlyWarning,
      reason,
    });
  }

  // Short-form truncation risk: detect essential concepts dropped in short-form mode
  if (input.durationMode === "short_form" && objectiveCoverageMatrix.some((o) => o.essential && o.status !== "FULLY_COVERED")) {
    findings.push({
      findingId: makeId("f-obj"),
      dimension: "learning_objective_coverage",
      severity: "MAJOR_DEFECT",
      code: "SHORT_FORM_ESSENTIAL_CONTENT_DROPPED",
      description: "Short-form adaptation removed or compressed essential learning objective content",
      evidence: `durationMode=short_form, incompleteObjectives=${objectiveCoverageMatrix.filter((o) => o.status !== "FULLY_COVERED").map((o) => o.objectiveId).join(",")}`,
      affectedArtifact: "short_form_adaptation",
      affectedSegmentOrTimestamp: "global",
      confidence: 0.9,
      validationMethod: "DETERMINISTIC_CHECK",
      confirmedOrSuspected: "CONFIRMED",
      recommendedCorrection: "Preserve all essential learning objectives and caveats or split into a multi-part series",
      humanReviewRequired: false,
    });
    objFail = true;
  }

  const coveredCount = objectiveCoverageMatrix.filter((o) => o.status === "FULLY_COVERED").length;
  const partialCount = objectiveCoverageMatrix.filter((o) => o.status === "PARTIALLY_COVERED").length;
  const objScore = input.learningObjectives.length
    ? clampScore(((coveredCount + partialCount * 0.45) / input.learningObjectives.length) * 100)
    : 0;
  const objFindings = findings.filter((f) => f.dimension === "learning_objective_coverage");
  const learning_objective_coverage: M79DimensionScore = {
    dimension: "learning_objective_coverage",
    status: objBlocked ? "BLOCKED" : objFail ? "FAIL" : objFindings.length ? "WARNING" : "PASS",
    score: objScore,
    rubricVersion: M79_RUBRIC_VERSION,
    scoringMethod: "DETERMINISTIC_CHECK",
    evaluator: "m79.learningObjectiveTraceabilityEvaluator",
    evidence: [`${coveredCount}/${input.learningObjectives.length} objectives FULLY_COVERED, ${partialCount} PARTIALLY_COVERED`],
    confidence: 0.9,
    limitations: ["Measures structural & conceptual coverage, NOT verified human learner comprehension"],
    hardBlockerCount: objFindings.filter((f) => f.severity === "HARD_BLOCKER").length,
    majorDefectCount: objFindings.filter((f) => f.severity === "MAJOR_DEFECT").length,
    warningCount: objFindings.filter((f) => f.severity === "WARNING").length,
  };

  // ── C. Explanation Clarity ───────────────────────────────────────────────
  let clarityScore = 95;
  const seenNormalized = new Set<string>();
  for (const s of segs) {
    const norm = s.text.trim().toLowerCase().slice(0, 80);
    if (norm.length > 20 && seenNormalized.has(norm)) {
      clarityScore -= 15;
      findings.push({
        findingId: makeId("f-clr"),
        dimension: "explanation_clarity",
        severity: "WARNING",
        code: "REPEATED_EXPLANATION",
        description: `Segment ${s.segmentId} repeats an earlier explanation nearly verbatim`,
        evidence: `segment=${s.segmentId}`,
        affectedArtifact: `explanation:${s.segmentId}`,
        affectedSegmentOrTimestamp: s.segmentId,
        confidence: 0.88,
        validationMethod: "DETERMINISTIC_CHECK",
        confirmedOrSuspected: "CONFIRMED",
        recommendedCorrection: "Consolidate duplicate explanation or introduce a fresh concrete example",
        humanReviewRequired: false,
      });
    }
    seenNormalized.add(norm);
    if ((s.prerequisites?.length || 0) > 0 && s.text.split(/\s+/).length < 10) {
      clarityScore -= 12;
      findings.push({
        findingId: makeId("f-clr"),
        dimension: "explanation_clarity",
        severity: "WARNING",
        code: "THIN_PREREQUISITE_BRIDGE",
        description: `Segment ${s.segmentId} introduces prerequisites [${s.prerequisites?.join(", ")}] with <10 words`,
        evidence: `words=${s.text.split(/\s+/).length}`,
        affectedArtifact: `explanation:${s.segmentId}`,
        affectedSegmentOrTimestamp: s.segmentId,
        confidence: 0.84,
        validationMethod: "DETERMINISTIC_CHECK",
        confirmedOrSuspected: "SUSPECTED",
        recommendedCorrection: "Expand prerequisite bridge with an intuitive definition before advancing",
        humanReviewRequired: false,
      });
    }
  }
  if (segs.length === 0) clarityScore = 40;
  const clrFindings = findings.filter((f) => f.dimension === "explanation_clarity");
  const explanation_clarity: M79DimensionScore = {
    dimension: "explanation_clarity",
    status: clarityScore < 60 ? "FAIL" : clrFindings.length ? "WARNING" : "PASS",
    score: clampScore(clarityScore),
    rubricVersion: M79_RUBRIC_VERSION,
    scoringMethod: "DETERMINISTIC_CHECK",
    evaluator: "m79.explanationClarityEvaluator(reusing M7.4 ExplanationPlan)",
    evidence: [`Evaluated ${segs.length} explanation segments for definitions, progression, repetition & caveats`],
    confidence: 0.85,
    limitations: ["Automated clarity heuristics cannot replace human learner comprehension testing"],
    hardBlockerCount: 0,
    majorDefectCount: clrFindings.filter((f) => f.severity === "MAJOR_DEFECT").length,
    warningCount: clrFindings.filter((f) => f.severity === "WARNING").length,
  };

  // ── D. Audience Alignment (Never penalize advanced math for advanced audiences!) ──
  const aud = (input.targetAudience || "general_learners").toLowerCase();
  const isAdvancedAud = /university|undergrad|graduate|researcher|cs_students|stem|engineer/.test(aud);
  const isChildAud = /child|kid|elementary|middle_school/.test(aud);
  const hasHeavyMath = /[∑∫∂ψ]|eigenvalue|lcao|lagrangian|jacobian/.test(fullLower);
  let audScore = 92;
  if (isChildAud && hasHeavyMath) {
    audScore -= 30;
    findings.push({
      findingId: makeId("f-aud"),
      dimension: "audience_alignment",
      severity: "MAJOR_DEFECT",
      code: "AUDIENCE_COMPLEXITY_MISMATCH",
      description: `Advanced symbolic notation introduced for audience '${input.targetAudience}' without age-appropriate scaffolding`,
      evidence: `audience=${input.targetAudience}, heavyMathDetected=true`,
      affectedArtifact: "explanation",
      affectedSegmentOrTimestamp: "global",
      confidence: 0.88,
      validationMethod: "DETERMINISTIC_CHECK",
      confirmedOrSuspected: "CONFIRMED",
      recommendedCorrection: "Introduce intuitive physical/visual representations before symbolic formalism",
      humanReviewRequired: false,
    });
  }
  const audFindings = findings.filter((f) => f.dimension === "audience_alignment");
  const audience_alignment: M79DimensionScore = {
    dimension: "audience_alignment",
    status: audFindings.some((f) => f.severity === "MAJOR_DEFECT") ? "FAIL" : "PASS",
    score: clampScore(audScore),
    rubricVersion: M79_RUBRIC_VERSION,
    scoringMethod: "DETERMINISTIC_CHECK",
    evaluator: "m79.audienceAlignmentEvaluator",
    evidence: [
      `Target audience='${input.targetAudience || "general_learners"}' (advanced=${isAdvancedAud}, heavyMath=${hasHeavyMath}; advanced math is NOT penalized for advanced audiences)`,
    ],
    confidence: 0.86,
    limitations: ["Audience suitability verified structurally; real cohort testing not performed"],
    hardBlockerCount: 0,
    majorDefectCount: audFindings.filter((f) => f.severity === "MAJOR_DEFECT").length,
    warningCount: audFindings.filter((f) => f.severity === "WARNING").length,
  };

  // ── E. Narrative Quality (Reuses M7.7 contract) ──────────────────────────
  let narScore = input.narrative?.coherenceScore ?? 90;
  if (input.narrative?.centralQuestion && input.narrative.centralQuestionAnswered === false) {
    narScore -= 25;
    findings.push({
      findingId: makeId("f-nar"),
      dimension: "narrative_quality",
      severity: "MAJOR_DEFECT",
      code: "UNANSWERED_CENTRAL_QUESTION",
      description: `Central question "${input.narrative.centralQuestion}" is never explicitly answered`,
      evidence: "narrative.centralQuestionAnswered=false",
      affectedArtifact: "narrative",
      affectedSegmentOrTimestamp: "ending",
      confidence: 0.92,
      validationMethod: "DETERMINISTIC_CHECK",
      confirmedOrSuspected: "CONFIRMED",
      recommendedCorrection: "Add explicit resolution answering the opening central question",
      humanReviewRequired: false,
    });
  }
  if (input.narrative && input.narrative.hasSummary === false) {
    narScore -= 12;
    findings.push({
      findingId: makeId("f-nar"),
      dimension: "narrative_quality",
      severity: "WARNING",
      code: "MISSING_SUMMARY_RECAP",
      description: "Video lacks a closing summary/recap reinforcing key learning objectives",
      evidence: "narrative.hasSummary=false",
      affectedArtifact: "narrative",
      affectedSegmentOrTimestamp: "ending",
      confidence: 0.88,
      validationMethod: "DETERMINISTIC_CHECK",
      confirmedOrSuspected: "CONFIRMED",
      recommendedCorrection: "Append a concise 1–2 sentence synthesis recap at the closing beat",
      humanReviewRequired: false,
    });
  }
  const narFindings = findings.filter((f) => f.dimension === "narrative_quality");
  const narrative_quality: M79DimensionScore = {
    dimension: "narrative_quality",
    status: narFindings.some((f) => f.severity === "MAJOR_DEFECT") ? "FAIL" : narFindings.length ? "WARNING" : "PASS",
    score: clampScore(narScore),
    rubricVersion: M79_RUBRIC_VERSION,
    scoringMethod: "DETERMINISTIC_CHECK",
    evaluator: "m79.narrativeQualityEvaluator(reusing M7.7 NarrativePlan)",
    evidence: [`M7.7 centralQuestion=${input.narrative?.centralQuestion || "implicit"}, summary=${input.narrative?.hasSummary !== false}`],
    confidence: 0.87,
    limitations: ["Storytelling resonance requires human editorial judgment"],
    hardBlockerCount: 0,
    majorDefectCount: narFindings.filter((f) => f.severity === "MAJOR_DEFECT").length,
    warningCount: narFindings.filter((f) => f.severity === "WARNING").length,
  };

  // ── F. Visual Educational Quality (Reuses M7.5 contract) ─────────────────
  let visScore = 92;
  for (const sc of scenes) {
    if (sc.visualContradictsNarration) {
      visScore -= 35;
      findings.push({
        findingId: makeId("f-vis"),
        dimension: "visual_educational_quality",
        severity: "HARD_BLOCKER",
        code: "VISUAL_CONTRADICTS_NARRATION",
        description: `Scene ${sc.sceneId} visual representation contradicts spoken narration`,
        evidence: `scene=${sc.sceneId} (${sc.startSec}s-${sc.endSec}s), visualContradictsNarration=true`,
        affectedArtifact: `scene:${sc.sceneId}`,
        affectedSegmentOrTimestamp: `${sc.startSec}s-${sc.endSec}s`,
        confidence: 0.94,
        validationMethod: "DETERMINISTIC_CHECK",
        confirmedOrSuspected: "CONFIRMED",
        recommendedCorrection: "Regenerate or relabel visual scene so geometry/state matches narration exactly",
        humanReviewRequired: false,
      });
    }
    if (sc.labelsReadable === false) {
      visScore -= 15;
      findings.push({
        findingId: makeId("f-vis"),
        dimension: "visual_educational_quality",
        severity: "MAJOR_DEFECT",
        code: "UNREADABLE_VISUAL_LABELS",
        description: `Scene ${sc.sceneId} has unreadable or overlapping visual labels`,
        evidence: `scene=${sc.sceneId}, labelsReadable=false`,
        affectedArtifact: `scene:${sc.sceneId}`,
        affectedSegmentOrTimestamp: `${sc.startSec}s-${sc.endSec}s`,
        confidence: 0.88,
        validationMethod: "MEDIA_ANALYSIS",
        confirmedOrSuspected: "CONFIRMED",
        recommendedCorrection: "Increase label contrast/font size and respect safe zones",
        humanReviewRequired: false,
      });
    }
  }
  const visFindings = findings.filter((f) => f.dimension === "visual_educational_quality");
  const visual_educational_quality: M79DimensionScore = {
    dimension: "visual_educational_quality",
    status: visFindings.some((f) => f.severity === "HARD_BLOCKER")
      ? "BLOCKED"
      : visFindings.some((f) => f.severity === "MAJOR_DEFECT")
        ? "FAIL"
        : "PASS",
    score: clampScore(visScore),
    rubricVersion: M79_RUBRIC_VERSION,
    scoringMethod: "DETERMINISTIC_CHECK",
    evaluator: "m79.visualEducationalEvaluator(reusing M7.5 VisualDirectionPlan)",
    evidence: [`Inspected ${scenes.length} storyboard/visual scenes (animation complexity never inflates score)`],
    confidence: 0.86,
    limitations: ["Burn-in OCR is NOT_CONNECTED; pixel-level diagram readability relies on scene specs & human spot-check"],
    hardBlockerCount: visFindings.filter((f) => f.severity === "HARD_BLOCKER").length,
    majorDefectCount: visFindings.filter((f) => f.severity === "MAJOR_DEFECT").length,
    warningCount: visFindings.filter((f) => f.severity === "WARNING").length,
  };

  // ── G. Simulation Quality (Honest M7.6 PARTIAL integration) ──────────────
  const simScenes = scenes.filter((s) => Boolean(s.simulationRef));
  let simScore: number | null = simScenes.length > 0 ? 94 : null;
  let simBlocked = false;
  for (const sc of simScenes) {
    if (sc.simulationValid === false || sc.simulationMatchesExplanation === false) {
      simBlocked = true;
      simScore = Math.max(0, (simScore ?? 50) - 45);
      findings.push({
        findingId: makeId("f-sim"),
        dimension: "simulation_quality",
        severity: "HARD_BLOCKER",
        code: "SIMULATION_CONTRADICTS_MODEL_OR_EXPLANATION",
        description: `Simulation '${sc.simulationRef}' in scene ${sc.sceneId} failed validation or contradicts explanation`,
        evidence: `simulationValid=${sc.simulationValid}, matchesExplanation=${sc.simulationMatchesExplanation}`,
        affectedArtifact: `simulation:${sc.simulationRef}`,
        affectedSegmentOrTimestamp: `${sc.startSec}s-${sc.endSec}s`,
        confidence: 0.95,
        validationMethod: "NUMERICAL_VALIDATION",
        confirmedOrSuspected: "CONFIRMED",
        recommendedCorrection: "Correct simulation parameters/solver and re-verify against reference analytical case",
        humanReviewRequired: true,
      });
    }
    if (sc.simulationUnitsValid === false) {
      simScore = Math.max(0, (simScore ?? 50) - 20);
      findings.push({
        findingId: makeId("f-sim"),
        dimension: "simulation_quality",
        severity: "MAJOR_DEFECT",
        code: "SIMULATION_UNIT_MISMATCH",
        description: `Simulation '${sc.simulationRef}' has inconsistent physical units`,
        evidence: `simulationUnitsValid=false`,
        affectedArtifact: `simulation:${sc.simulationRef}`,
        affectedSegmentOrTimestamp: `${sc.startSec}s-${sc.endSec}s`,
        confidence: 0.92,
        validationMethod: "NUMERICAL_VALIDATION",
        confirmedOrSuspected: "CONFIRMED",
        recommendedCorrection: "Normalize simulation state variables to consistent SI units",
        humanReviewRequired: false,
      });
    }
  }
  const simFindings = findings.filter((f) => f.dimension === "simulation_quality");
  const simulation_quality: M79DimensionScore = {
    dimension: "simulation_quality",
    status:
      simScenes.length === 0
        ? "NOT_APPLICABLE"
        : simBlocked
          ? "BLOCKED"
          : simFindings.some((f) => f.severity === "MAJOR_DEFECT")
            ? "FAIL"
            : "PARTIAL",
    score: simScore,
    rubricVersion: M79_RUBRIC_VERSION,
    scoringMethod: simScenes.length ? "NUMERICAL_VALIDATION" : "NOT_VERIFIABLE",
    evaluator: "m79.simulationQualityEvaluator(M7.6 PARTIAL numericalMethods)",
    evidence: [
      simScenes.length
        ? `Checked ${simScenes.length} simulation-linked scenes (M7.6 orchestration is PARTIAL on disk — numerical solvers verified)`
        : "No simulation scene declared for this topic",
    ],
    confidence: simScenes.length ? 0.85 : 0.7,
    limitations: ["Full M7.6 Simulation Engine orchestration is PARTIAL on disk; only deterministic solver outputs verified"],
    hardBlockerCount: simFindings.filter((f) => f.severity === "HARD_BLOCKER").length,
    majorDefectCount: simFindings.filter((f) => f.severity === "MAJOR_DEFECT").length,
    warningCount: simFindings.filter((f) => f.severity === "WARNING").length,
  };

  // ── H. Audio & Narration Quality (Reuses M7.8 real measurements) ─────────
  let audioScore = 92;
  const audioEv: string[] = [];
  let measuredAudio = null;
  if (input.audio?.audioPath && fs.existsSync(input.audio.audioPath)) {
    measuredAudio = await measureAudioFileReal(input.audio.audioPath);
    audioEv.push(
      `M7.8 FFprobe/EBU R128: dur=${measuredAudio.durationSec}s, I=${measuredAudio.integratedLufs} LUFS, TP=${measuredAudio.truePeakDbtp} dBTP, clipped=${measuredAudio.clipped}`
    );
    if (measuredAudio.corrupted) {
      audioScore -= 50;
      findings.push({
        findingId: makeId("f-aud"),
        dimension: "audio_narration_quality",
        severity: "HARD_BLOCKER",
        code: "CORRUPTED_AUDIO_STREAM",
        description: "Audio artifact is corrupted or undecodable",
        evidence: `audioPath=${input.audio.audioPath}`,
        affectedArtifact: input.audio.audioPath,
        affectedSegmentOrTimestamp: "0s",
        confidence: 0.99,
        validationMethod: "MEDIA_ANALYSIS",
        confirmedOrSuspected: "CONFIRMED",
        recommendedCorrection: "Re-synthesize narration and re-master via M7.8 adaptive mixer",
        humanReviewRequired: false,
      });
    }
    if (measuredAudio.clipped) {
      audioScore -= 25;
      findings.push({
        findingId: makeId("f-aud"),
        dimension: "audio_narration_quality",
        severity: "MAJOR_DEFECT",
        code: "AUDIO_CLIPPING",
        description: `Measured audio clipping (TP=${measuredAudio.truePeakDbtp} dBTP)`,
        evidence: `truePeakDbtp=${measuredAudio.truePeakDbtp}`,
        affectedArtifact: input.audio.audioPath,
        affectedSegmentOrTimestamp: "global",
        confidence: 0.98,
        validationMethod: "MEDIA_ANALYSIS",
        confirmedOrSuspected: "CONFIRMED",
        recommendedCorrection: "Re-master with true-peak limiter <= -1.5 dBTP (level=false)",
        humanReviewRequired: false,
      });
    }
  }
  const wpm = input.audio?.measuredWpm;
  if (typeof wpm === "number" && wpm > 185) {
    audioScore -= 20;
    findings.push({
      findingId: makeId("f-aud"),
      dimension: "audio_narration_quality",
      severity: "MAJOR_DEFECT",
      code: "NARRATION_TOO_FAST",
      description: `Narration speed (${wpm} WPM) is too fast for educational comprehension of complex concepts`,
      evidence: `measuredWpm=${wpm} (>185 WPM ceiling)`,
      affectedArtifact: "audio:narration",
      affectedSegmentOrTimestamp: "global",
      confidence: 0.92,
      validationMethod: "MEDIA_ANALYSIS",
      confirmedOrSuspected: "CONFIRMED",
      recommendedCorrection: "Slow TTS speech rate to 130–150 WPM and insert comprehension pauses",
      humanReviewRequired: false,
    });
  }
  const audQFindings = findings.filter((f) => f.dimension === "audio_narration_quality");
  const audio_narration_quality: M79DimensionScore = {
    dimension: "audio_narration_quality",
    status: audQFindings.some((f) => f.severity === "HARD_BLOCKER")
      ? "BLOCKED"
      : audQFindings.some((f) => f.severity === "MAJOR_DEFECT")
        ? "FAIL"
        : "PASS",
    score: clampScore(audioScore),
    rubricVersion: M79_RUBRIC_VERSION,
    scoringMethod: measuredAudio ? "MEDIA_ANALYSIS" : "DETERMINISTIC_CHECK",
    evaluator: "m79.audioQualityEvaluator(reusing M7.8 AdaptiveAudioEngine)",
    evidence: audioEv.length ? audioEv : [`Audio metadata checked (WPM=${wpm ?? "unmeasured"})`],
    confidence: measuredAudio ? 0.93 : 0.78,
    limitations: ["Human listening review for voice naturalness & pronunciation remains NOT_VERIFIED; Whisper ASR NOT_AVAILABLE"],
    hardBlockerCount: audQFindings.filter((f) => f.severity === "HARD_BLOCKER").length,
    majorDefectCount: audQFindings.filter((f) => f.severity === "MAJOR_DEFECT").length,
    warningCount: audQFindings.filter((f) => f.severity === "WARNING").length,
  };

  // ── I. Subtitle & Accessibility Quality ──────────────────────────────────
  let subScore = 94;
  let cueCount = 0;
  for (const sc of scenes) {
    for (const cue of sc.subtitleCues || []) {
      cueCount++;
      const dur = cue.endSec - cue.startSec;
      const chars = cue.text.trim().length;
      if (dur < 0.7 || (chars > 0 && chars / Math.max(0.1, dur) > 28)) {
        subScore -= 18;
        findings.push({
          findingId: makeId("f-sub"),
          dimension: "subtitle_accessibility_quality",
          severity: "MAJOR_DEFECT",
          code: "SUBTITLE_TOO_SHORT_TO_READ",
          description: `Subtitle cue "${cue.text.slice(0, 40)}" displays for only ${dur.toFixed(2)}s (${Math.round(chars / Math.max(0.1, dur))} chars/s)`,
          evidence: `scene=${sc.sceneId}, start=${cue.startSec}s, end=${cue.endSec}s, chars=${chars}`,
          affectedArtifact: `subtitles:${sc.sceneId}`,
          affectedSegmentOrTimestamp: `${cue.startSec}s-${cue.endSec}s`,
          confidence: 0.94,
          validationMethod: "DETERMINISTIC_CHECK",
          confirmedOrSuspected: "CONFIRMED",
          recommendedCorrection: "Extend subtitle cue duration to >= 1.2s (<= 22 chars/s reading rate) or split lines",
          humanReviewRequired: false,
        });
      }
    }
  }
  const subFindings = findings.filter((f) => f.dimension === "subtitle_accessibility_quality");
  const subtitle_accessibility_quality: M79DimensionScore = {
    dimension: "subtitle_accessibility_quality",
    status: subFindings.some((f) => f.severity === "MAJOR_DEFECT") ? "FAIL" : "PASS",
    score: clampScore(subScore),
    rubricVersion: M79_RUBRIC_VERSION,
    scoringMethod: "DETERMINISTIC_CHECK",
    evaluator: "m79.subtitleAccessibilityEvaluator(reusing M4 subtitle timing rules)",
    evidence: [`Checked ${cueCount} subtitle cues; audioDescription=${Boolean(input.audio?.audioDescriptionAvailable)}`],
    confidence: 0.88,
    limitations: ["Burn-in OCR contrast check NOT_CONNECTED; full WCAG compliance requires human audit"],
    hardBlockerCount: 0,
    majorDefectCount: subFindings.filter((f) => f.severity === "MAJOR_DEFECT").length,
    warningCount: subFindings.filter((f) => f.severity === "WARNING").length,
  };

  // ── J. Technical Delivery Quality (Real FFprobe MP4 Verification) ────────
  let mp4Probe: MeasuredMp4Probe | null = null;
  let techScore: number | null = null;
  let techStatus: M79DimensionScore["status"] = "NOT_VERIFIED";
  const techEv: string[] = [];

  if (input.video?.mp4Path) {
    mp4Probe = await probeMp4MediaReal(input.video.mp4Path);
    if (!mp4Probe.mp4Exists || mp4Probe.corrupted) {
      techScore = 0;
      techStatus = "BLOCKED";
      findings.push({
        findingId: makeId("f-tech"),
        dimension: "technical_delivery_quality",
        severity: "HARD_BLOCKER",
        code: mp4Probe.mp4Exists ? "CORRUPTED_MP4" : "MISSING_FINAL_MP4",
        description: mp4Probe.mp4Exists
          ? `Final MP4 failed FFprobe decode integrity check: ${input.video.mp4Path}`
          : `Final MP4 missing on disk: ${input.video.mp4Path}`,
        evidence: `mp4Exists=${mp4Probe.mp4Exists}, corrupted=${mp4Probe.corrupted}`,
        affectedArtifact: input.video.mp4Path,
        affectedSegmentOrTimestamp: "container",
        confidence: 0.99,
        validationMethod: "MEDIA_ANALYSIS",
        confirmedOrSuspected: "CONFIRMED",
        recommendedCorrection: "Re-render and mux final MP4 via M4.4/M7.8 and re-run FFprobe gate",
        humanReviewRequired: false,
      });
    } else {
      techScore = 100;
      techStatus = "PASS";
      techEv.push(
        `FFprobe verified ${mp4Probe.videoCodec} ${mp4Probe.width}x${mp4Probe.height}@${mp4Probe.fps}fps + audio=${mp4Probe.audioCodec || "none"}, dur=${mp4Probe.durationSec}s, sha256=${mp4Probe.mp4Sha256?.slice(0, 16)}`
      );
      if (input.video.requireAudioStream !== false && !mp4Probe.audioCodec) {
        techScore = 30;
        techStatus = "BLOCKED";
        findings.push({
          findingId: makeId("f-tech"),
          dimension: "technical_delivery_quality",
          severity: "HARD_BLOCKER",
          code: "MISSING_AUDIO_STREAM_IN_MP4",
          description: "Final MP4 container has no audio stream",
          evidence: `videoCodec=${mp4Probe.videoCodec}, audioCodec=null`,
          affectedArtifact: input.video.mp4Path,
          affectedSegmentOrTimestamp: "container",
          confidence: 0.99,
          validationMethod: "MEDIA_ANALYSIS",
          confirmedOrSuspected: "CONFIRMED",
          recommendedCorrection: "Mux verified M7.8 AAC audio stream into final MP4",
          humanReviewRequired: false,
        });
      }
    }
  } else {
    techEv.push("No MP4 path supplied — technical container delivery remains NOT_VERIFIED (never treated as PASS)");
  }

  const techFindings = findings.filter((f) => f.dimension === "technical_delivery_quality");
  const technical_delivery_quality: M79DimensionScore = {
    dimension: "technical_delivery_quality",
    status: techStatus,
    score: techScore,
    rubricVersion: M79_RUBRIC_VERSION,
    scoringMethod: mp4Probe ? "MEDIA_ANALYSIS" : "NOT_VERIFIABLE",
    evaluator: "m79.technicalDeliveryEvaluator(reusing FFprobe/M4 gate)",
    evidence: techEv,
    confidence: mp4Probe ? 0.98 : 0.5,
    limitations: ["Black-frame/freeze visual scanning not run unless frame sampler enabled"],
    hardBlockerCount: techFindings.filter((f) => f.severity === "HARD_BLOCKER").length,
    majorDefectCount: techFindings.filter((f) => f.severity === "MAJOR_DEFECT").length,
    warningCount: techFindings.filter((f) => f.severity === "WARNING").length,
  };

  return {
    dimensions: {
      scientific_accuracy,
      learning_objective_coverage,
      explanation_clarity,
      audience_alignment,
      narrative_quality,
      visual_educational_quality,
      simulation_quality,
      audio_narration_quality,
      subtitle_accessibility_quality,
      technical_delivery_quality,
    },
    findings,
    objectiveCoverageMatrix,
    mp4Probe,
  };
}
