/**
 * M5 Phase K — Independent Quality Intelligence Engine.
 *
 * Independently audits every artifact produced by the M5 autonomous workflow
 * across 6 dimensions:
 * 1. SCIENTIFIC (hard blocker)
 * 2. EDUCATIONAL
 * 3. VISUAL
 * 4. AUDIO
 * 5. TECHNICAL (hard blocker — independently re-hashes MP4 SHA256 on disk!)
 * 6. AUTONOMY (independent review receipts, self-approval=0, artifact integrity)
 *
 * Critical failures are NEVER masked by averaging; human-only judgments remain NOT_VERIFIED.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import type {
  M5AutonomousRunRecord,
  M5IndependentQaCheck,
  M5IndependentQaDimension,
  M5IndependentQaReport,
  M5QaVerdict,
} from "./types.js";

const HUMAN_ONLY_QA_ITEMS = [
  "Human pedagogical learning gain & conceptual comprehension (NOT_VERIFIED)",
  "Vietnamese voice naturalness, prosody & pronunciation nuance (NOT_VERIFIED)",
  "Visual aesthetic appeal & audience engagement/retention (NOT_VERIFIED)",
  "External domain peer review by human scientist/educator (NOT_VERIFIED)",
];

function computeSha256(fp: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(fp)).digest("hex");
}

export function runIndependentQualityAudit(
  run: M5AutonomousRunRecord,
  opts?: { requireRenderedMp4?: boolean }
): M5IndependentQaReport {
  const checks: M5IndependentQaCheck[] = [];
  let seq = 1;
  const add = (
    dimension: M5IndependentQaDimension,
    status: M5QaVerdict,
    hardBlocker: boolean,
    evidence: string
  ) => {
    checks.push({ checkId: `qa-${dimension}-${seq++}`, dimension, status, hardBlocker, evidence });
  };

  // ── 1. SCIENTIFIC ────────────────────────────────────────────────────────
  const res = run.research;
  const gaps = run.knowledgeGaps;
  if (!res) {
    add("scientific", "FAILED", true, "Missing M5ResearchPackage");
  } else {
    const hasConsulted = res.sources.some((s) => s.consulted);
    const verifiedCount = res.claims.filter((c) => c.verificationStatus === "VERIFIED" || c.verificationStatus === "PARTIALLY_VERIFIED").length;
    if (!hasConsulted || verifiedCount === 0) {
      add("scientific", "FAILED", true, `Zero verified claims (${verifiedCount}) or consulted sources (${res.sources.length})`);
    } else if (res.contradictions.length > 0) {
      add("scientific", "FAILED", true, `Unresolved scientific contradictions: ${res.contradictions.length}`);
    } else {
      add("scientific", "PASS", false, `${verifiedCount}/${res.claims.length} claims verified against ${res.sources.length} consulted local sources; 0 contradictions.`);
    }
  }
  if (gaps && gaps.blockingGapCount > 0) {
    add("scientific", "FAILED", true, `Knowledge Gap Detector reported ${gaps.blockingGapCount} blocking scientific gap(s).`);
  }

  // ── 2. EDUCATIONAL ───────────────────────────────────────────────────────
  if (!run.explanation) {
    add("educational", "FAILED", false, "Missing M5ExplanationPlan");
  } else if (!run.explanation.preservesScientificMeaning || run.explanation.steps.length === 0) {
    add("educational", "FAILED", true, "Explanation plan failed scientific meaning preservation or has 0 steps");
  } else {
    add(
      "educational",
      "PASS",
      false,
      `Strategy=${run.explanation.primaryStrategy}; ${run.explanation.steps.length} epistemic-labeled steps; ${run.explanation.commonMisconceptions.length} misconception(s) addressed.`
    );
  }

  // ── 3. VISUAL & 4. AUDIO ─────────────────────────────────────────────────
  const selectedVar = run.directorJob?.variants.find((v) => v.variantId === run.directorJob?.selectedVariantId) ?? run.directorJob?.variants[0] ?? null;
  if (!selectedVar) {
    add("visual", "NOT_VERIFIED", false, "No rendered or planned variant present");
    add("audio", "NOT_VERIFIED", false, "No audio metadata present");
  } else {
    const qc = selectedVar.qcReport;
    const freezeWarn = qc?.warnings.find((w) => w.includes("freeze"));
    if (selectedVar.evaluation?.hasHardBlocker) {
      add("visual", "FAILED", true, "Selected variant has hard evaluation blocker");
    } else if (freezeWarn) {
      add("visual", "PASS_WITH_WARNINGS", false, `Visual composition verified (${selectedVar.visualStrategy.primaryMethod}) with FFmpeg warning: ${freezeWarn}`);
    } else {
      add("visual", "PASS", false, `Visual method=${selectedVar.visualStrategy.primaryMethod} (3D=${selectedVar.visualStrategy.uses3D}); 0 visual failures.`);
    }

    if (selectedVar.finalVideo) {
      const okAudio = selectedVar.finalVideo.audioCodec === "aac" && selectedVar.finalVideo.audioSampleRate === 48000;
      add(
        "audio",
        okAudio ? "PASS" : "FAILED",
        !okAudio,
        `Audio codec=${selectedVar.finalVideo.audioCodec ?? "none"}, sampleRate=${selectedVar.finalVideo.audioSampleRate ?? 0}Hz`
      );
    } else {
      add("audio", "NOT_VERIFIED", false, "Plan-only run (no rendered MP4 audio stream)");
    }
  }

  // ── 5. TECHNICAL (Independent Disk SHA256 & Spec Verification) ───────────
  const requireMp4 = opts?.requireRenderedMp4 ?? Boolean(run.finalVideo);
  if (!run.finalVideo) {
    add(
      "technical",
      requireMp4 ? "FAILED" : "NOT_VERIFIED",
      requireMp4,
      requireMp4 ? "Expected rendered MP4 but finalVideo is null" : "No MP4 rendered (dry planning mode)"
    );
  } else {
    const exists = fs.existsSync(run.finalVideo.mp4Path);
    if (!exists) {
      add("technical", "FAILED", true, `Final MP4 missing on disk: ${run.finalVideo.mp4Path}`);
    } else {
      const actualHash = computeSha256(run.finalVideo.mp4Path);
      const hashMatch = actualHash === run.finalVideo.sha256;
      const specOk =
        run.finalVideo.width === 1080 &&
        run.finalVideo.height === 1920 &&
        run.finalVideo.fps === 30 &&
        run.finalVideo.durationSec >= 45 &&
        run.finalVideo.durationSec <= 65;

      add(
        "technical",
        hashMatch && specOk ? "PASS" : "FAILED",
        !(hashMatch && specOk),
        `Disk SHA256 match=${hashMatch} (${actualHash.slice(0, 12)}...), spec=${run.finalVideo.width}x${run.finalVideo.height}@${run.finalVideo.fps}fps, dur=${run.finalVideo.durationSec}s`
      );
    }
  }

  // ── 6. AUTONOMY (Receipts, No Self-Approval, Artifact Integrity) ─────────
  if (!run.agentRun) {
    add("autonomy", "FAILED", false, "Missing M5MultiAgentRunRecord");
  } else if (run.agentRun.selfApprovalViolations > 0) {
    add("autonomy", "FAILED", true, `Independent review violated: ${run.agentRun.selfApprovalViolations} self-approval violation(s)`);
  } else {
    const forgedReal = run.agentRun.receipts.some((r) => r.realHostSubagent && r.executionMode === "local_deterministic");
    if (forgedReal) {
      add("autonomy", "FAILED", true, "Forged realHostSubagent receipt detected in local_deterministic mode");
    } else {
      add(
        "autonomy",
        "PASS",
        false,
        `${run.agentRun.receipts.length} honest receipts (${run.agentRun.executionMode}), 0 self-approval violations, ${run.artifactManifest.length} SHA256-indexed artifact(s).`
      );
    }
  }

  const dims: M5IndependentQaDimension[] = ["scientific", "educational", "visual", "audio", "technical", "autonomy"];
  const dimensionVerdicts = {} as Record<M5IndependentQaDimension, M5QaVerdict>;
  for (const d of dims) {
    const dChecks = checks.filter((c) => c.dimension === d);
    if (dChecks.some((c) => c.status === "FAILED")) dimensionVerdicts[d] = "FAILED";
    else if (dChecks.some((c) => c.status === "PASS_WITH_WARNINGS")) dimensionVerdicts[d] = "PASS_WITH_WARNINGS";
    else if (dChecks.every((c) => c.status === "PASS") && dChecks.length > 0) dimensionVerdicts[d] = "PASS";
    else dimensionVerdicts[d] = "NOT_VERIFIED";
  }

  const hasHardBlocker = checks.some((c) => c.hardBlocker && c.status === "FAILED");
  const overallAutomatedVerdict: M5QaVerdict = hasHardBlocker || Object.values(dimensionVerdicts).includes("FAILED")
    ? "FAILED"
    : Object.values(dimensionVerdicts).includes("NOT_VERIFIED")
      ? "NOT_VERIFIED"
      : Object.values(dimensionVerdicts).includes("PASS_WITH_WARNINGS")
        ? "PASS_WITH_WARNINGS"
        : "PASS";

  return {
    version: "m5.0",
    qaId: `m5-qa-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    jobId: run.jobId,
    checks,
    dimensionVerdicts,
    hasHardBlocker,
    overallAutomatedVerdict,
    humanReviewStatus: "NOT_VERIFIED",
    humanOnlyItems: [...HUMAN_ONLY_QA_ITEMS],
    generatedAt: new Date().toISOString(),
  };
}
