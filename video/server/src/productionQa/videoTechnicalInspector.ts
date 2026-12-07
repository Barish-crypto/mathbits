/**
 * VideoTechnicalInspector — FFprobe structural + duration integrity (measured).
 */
import fs from "node:fs";
import { evaluateSharedFfprobeGate } from "../rendering/sharedFfprobeGate.js";
import {
  DURATION_MATCH_TOLERANCE_SEC,
  durationWithinTolerance,
} from "../pipeline/durationIntegrity.js";
import { PRODUCTION_QA_AGENT_MAP } from "./rubrics.js";
import {
  evidence,
  meanConfidence,
  newId,
  statusFromFindings,
} from "./helpers.js";
import type { InspectorReport, QualityFinding, ProductionQaRunInput } from "./types.js";

export async function runVideoTechnicalInspector(
  input: ProductionQaRunInput
): Promise<InspectorReport> {
  const t0 = Date.now();
  const owningAgent = PRODUCTION_QA_AGENT_MAP.video_technical;
  const findings: QualityFinding[] = [];
  const ev = [];

  if (!input.videoPath) {
    return {
      inspectorId: "video_technical",
      status: "INSUFFICIENT_EVIDENCE",
      score: null,
      confidence: 0,
      findings: [],
      evidence: [
        evidence({
          kind: "unavailable",
          summary: "No videoPath provided",
          confidence: 0,
        }),
      ],
      limitations: ["Cannot run technical inspect without a media path"],
      warnings: [],
      durationMs: Date.now() - t0,
      owningAgent,
    };
  }

  if (!fs.existsSync(input.videoPath)) {
    findings.push({
      id: newId("f"),
      inspectorId: "video_technical",
      code: "missing_file",
      severity: "critical",
      status: "FAILED",
      message: `Video file missing: ${input.videoPath}`,
      evidence: [
        evidence({
          kind: "measured",
          summary: "fs.existsSync=false",
          path: input.videoPath,
          metric: "exists",
          value: false,
        }),
      ],
      confidence: 1,
      correctionMode: "REQUIRES_APPROVAL",
      suggestedAction: "Re-run compose / verify output path",
    });
    return {
      inspectorId: "video_technical",
      status: "FAILED",
      score: 0,
      confidence: 1,
      findings,
      evidence: findings.flatMap((f) => f.evidence),
      limitations: [],
      warnings: [],
      durationMs: Date.now() - t0,
      owningAgent,
    };
  }

  const requireAudio = input.virtualStudio !== true;
  const gate = await evaluateSharedFfprobeGate({
    videoPath: input.videoPath,
    requireAudio,
    requireH264: true,
    minBytes: 2048,
    targetDurationSec: input.expectedDurationSec,
    durationToleranceSec: DURATION_MATCH_TOLERANCE_SEC,
  });

  ev.push(
    evidence({
      kind: "measured",
      summary: `ffprobe duration=${gate.durationSec ?? "n/a"} ${gate.width ?? "?"}x${gate.height ?? "?"} codec=${gate.videoCodec ?? "n/a"} audio=${gate.hasAudio}`,
      path: input.videoPath,
      metric: "ffprobe_gate",
      value: gate.passed,
      confidence: 0.95,
    })
  );

  if (!gate.passed) {
    for (const reason of gate.failReasons) {
      findings.push({
        id: newId("f"),
        inspectorId: "video_technical",
        code: reason,
        severity: "failure",
        status: "FAILED",
        message: `Technical gate failed: ${reason}`,
        evidence: [
          evidence({
            kind: "measured",
            summary: reason,
            path: input.videoPath,
            metric: reason,
            value: false,
          }),
        ],
        confidence: 0.95,
        correctionMode: reason.includes("audio") ? "AUTO_FIX_SAFE" : "REQUIRES_APPROVAL",
        suggestedAction: reason.includes("audio")
          ? "Mux or regenerate audio track"
          : "Re-encode / inspect container",
      });
    }
  } else {
    findings.push({
      id: newId("f"),
      inspectorId: "video_technical",
      code: "ffprobe_ok",
      severity: "info",
      status: "PASSED",
      message: "Shared ffprobe gate passed",
      evidence: [...ev],
      confidence: 0.95,
    });
  }

  if (
    input.expectedDurationSec != null &&
    gate.durationSec != null &&
    !durationWithinTolerance(gate.durationSec, input.expectedDurationSec, DURATION_MATCH_TOLERANCE_SEC)
  ) {
    findings.push({
      id: newId("f"),
      inspectorId: "video_technical",
      code: "duration_target_mismatch",
      severity: "failure",
      status: "FAILED",
      message: `Duration ${gate.durationSec}s ≠ target ${input.expectedDurationSec}s ±${DURATION_MATCH_TOLERANCE_SEC}s`,
      evidence: [
        evidence({
          kind: "measured",
          summary: "duration vs target",
          metric: "durationSec",
          value: gate.durationSec,
          confidence: 0.95,
        }),
      ],
      confidence: 0.95,
      correctionMode: "REQUIRES_APPROVAL",
      suggestedAction: "Trim/pad encode to requested duration",
    });
  }

  const hardFail = findings.some((f) => f.severity === "failure" || f.severity === "critical");
  const score = hardFail ? 20 : 92;
  const status = statusFromFindings(findings);

  return {
    inspectorId: "video_technical",
    status,
    score,
    confidence: meanConfidence(findings.map((f) => f.confidence).concat(ev.map((e) => e.confidence))),
    findings,
    evidence: [...ev, ...findings.flatMap((f) => f.evidence)],
    limitations: [
      "Does not inspect perceptual quality — Visual/Cinematic inspectors cover that",
      requireAudio ? "Audio required for free_2d path" : "VP silent demos may omit audio by design",
    ],
    warnings: [],
    durationMs: Date.now() - t0,
    owningAgent,
  };
}
