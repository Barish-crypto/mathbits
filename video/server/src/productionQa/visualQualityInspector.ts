/**
 * VisualQualityInspector — sampled black/freeze/dup via mp4DeepInspect (heuristic).
 */
import fs from "node:fs";
import path from "node:path";
import { deepInspectMp4 } from "../analysis/mp4DeepInspect.js";
import { PRODUCTION_QA_AGENT_MAP } from "./rubrics.js";
import { evidence, meanConfidence, newId, statusFromFindings } from "./helpers.js";
import { evidenceDir } from "./store.js";
import type { InspectorReport, ProductionQaRunInput, QualityFinding } from "./types.js";

export async function runVisualQualityInspector(
  input: ProductionQaRunInput,
  reportId: string
): Promise<InspectorReport> {
  const t0 = Date.now();
  const owningAgent = PRODUCTION_QA_AGENT_MAP.visual_quality;
  const findings: QualityFinding[] = [];

  if (!input.videoPath || !fs.existsSync(input.videoPath)) {
    return {
      inspectorId: "visual_quality",
      status: "INSUFFICIENT_EVIDENCE",
      score: null,
      confidence: 0,
      findings: [],
      evidence: [
        evidence({ kind: "unavailable", summary: "Missing video for visual inspect", confidence: 0 }),
      ],
      limitations: ["Visual inspect requires readable MP4"],
      warnings: [],
      durationMs: Date.now() - t0,
      owningAgent,
    };
  }

  const sampleDir = path.join(evidenceDir(reportId), "frames");
  fs.mkdirSync(sampleDir, { recursive: true });
  const deep = await deepInspectMp4(input.videoPath, sampleDir);

  const ev = [
    evidence({
      kind: "measured",
      summary: `deepInspect hasVideo=${deep.hasVideo} blackRatio=${deep.blackRatio ?? "n/a"} freezeEvents=${deep.freezeEvents}`,
      path: input.videoPath,
      metric: "blackRatio",
      value: deep.blackRatio ?? null,
      confidence: 0.9,
    }),
    evidence({
      kind: "heuristic",
      summary: "Freeze/dup/placeholder = byte+luma heuristic, not optical flow",
      metric: "freezeEvents",
      value: deep.freezeEvents,
      confidence: 0.55,
    }),
  ];

  const blackHard = deep.blackRatio != null && deep.blackRatio >= 0.85;
  const blackSoft = deep.blackRatio != null && deep.blackRatio > 0.35;
  const blackWarn = deep.blackRatio != null && deep.blackRatio > 0.08 && !blackSoft;

  if (blackHard || (blackSoft && deep.failReasons.some((r) => /black/i.test(r)))) {
    findings.push({
      id: newId("f"),
      inspectorId: "visual_quality",
      code: "excessive_black",
      severity: "failure",
      status: "FAILED",
      message: `Excessive black frames (measured/heuristic blackRatio=${deep.blackRatio})`,
      evidence: ev,
      confidence: 0.85,
      correctionMode: "REQUIRES_APPROVAL",
      suggestedAction: "Replace black segments / re-render scenes",
    });
  } else if (blackSoft || blackWarn) {
    findings.push({
      id: newId("f"),
      inspectorId: "visual_quality",
      code: "black_frames_warn",
      severity: blackSoft ? "failure" : "warning",
      status: blackSoft ? "FAILED" : "PASSED_WITH_WARNINGS",
      message: `Black ratio elevated: ${deep.blackRatio}`,
      evidence: ev,
      confidence: 0.7,
      correctionMode: blackSoft ? "REQUIRES_APPROVAL" : "RECOMMEND",
      suggestedAction: "Review blackdetect segments",
    });
  }

  // Solid-color encode fixtures often trip freeze/dup heuristics — label HEURISTIC, warn unless severe.
  if (deep.freezeEvents >= 2) {
    const severe = deep.freezeEvents >= 6 && (deep.blackRatio ?? 0) > 0.5;
    findings.push({
      id: newId("f"),
      inspectorId: "visual_quality",
      code: "frozen_frames",
      severity: severe ? "failure" : "warning",
      status: severe ? "FAILED" : "PASSED_WITH_WARNINGS",
      message: `Freeze events (heuristic): ${deep.freezeEvents}`,
      evidence: [
        evidence({
          kind: "heuristic",
          summary: "freezeEvents from luma/byte proximity",
          metric: "freezeEvents",
          value: deep.freezeEvents,
          confidence: 0.55,
        }),
      ],
      confidence: 0.55,
      correctionMode: "RECOMMEND",
      suggestedAction: "Check for stalled Ken Burns / stuck frames",
    });
  }

  if (
    deep.gateFailed &&
    !findings.some((f) => f.severity === "failure" || f.severity === "critical")
  ) {
    findings.push({
      id: newId("f"),
      inspectorId: "visual_quality",
      code: "deep_gate_soft",
      severity: "warning",
      status: "PASSED_WITH_WARNINGS",
      message: `Deep MP4 gate flagged without hard black fail: ${(deep.failReasons || []).join(",") || "see limitations"}`,
      evidence: [
        evidence({
          kind: "heuristic",
          summary: "mp4DeepInspect.gateFailed without blackRatio hard fail",
          metric: "gateFailed",
          value: true,
          confidence: 0.5,
        }),
      ],
      confidence: 0.5,
      correctionMode: "RECOMMEND",
    });
  }

  if (input.visualPassed === false) {
    findings.push({
      id: newId("f"),
      inspectorId: "visual_quality",
      code: "pipeline_visual_failed",
      severity: "failure",
      status: "FAILED",
      message: "Upstream Visual Intelligence gate failed",
      evidence: [
        evidence({
          kind: "measured",
          summary: "visualPassed=false from pipeline",
          metric: "visualPassed",
          value: false,
        }),
      ],
      confidence: 0.9,
      correctionMode: "REQUIRES_APPROVAL",
    });
  }

  if (!findings.length) {
    findings.push({
      id: newId("f"),
      inspectorId: "visual_quality",
      code: "visual_ok",
      severity: "info",
      status: "PASSED",
      message: "No hard visual defects from sampled inspect",
      evidence: ev,
      confidence: 0.7,
    });
  }

  const status = statusFromFindings(findings);
  const score =
    typeof deep.envelope.score === "number"
      ? deep.envelope.score
      : status === "FAILED"
        ? 25
        : status === "PASSED_WITH_WARNINGS"
          ? 65
          : 80;

  return {
    inspectorId: "visual_quality",
    status,
    score,
    confidence: meanConfidence(findings.map((f) => f.confidence)),
    findings,
    evidence: [...ev, ...findings.flatMap((f) => f.evidence)],
    limitations: deep.envelope.limitations || [
      "Freeze/dup are HEURISTIC",
      "OCR burn-in not performed",
    ],
    warnings: deep.envelope.warnings || [],
    durationMs: Date.now() - t0,
    owningAgent,
  };
}
