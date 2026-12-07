/**
 * SubtitleQualityInspector — cue timing vs media (measured); OCR NOT_CONNECTED.
 */
import fs from "node:fs";
import path from "node:path";
import { analyzeSubtitlesCalibrated } from "../analysis/subtitleCalibrated.js";
import { evaluateSharedFfprobeGate } from "../rendering/sharedFfprobeGate.js";
import { PRODUCTION_QA_AGENT_MAP } from "./rubrics.js";
import { evidence, meanConfidence, newId, statusFromFindings } from "./helpers.js";
import type { InspectorReport, ProductionQaRunInput, QualityFinding } from "./types.js";

function findSubs(input: ProductionQaRunInput): string | undefined {
  if (input.subsPath && fs.existsSync(input.subsPath)) return input.subsPath;
  if (input.workDir) {
    for (const name of ["subs.srt", "subtitles.srt", "final.srt", "voice.srt"]) {
      const p = path.join(input.workDir, name);
      if (fs.existsSync(p)) return p;
    }
  }
  return undefined;
}

export async function runSubtitleQualityInspector(
  input: ProductionQaRunInput
): Promise<InspectorReport> {
  const t0 = Date.now();
  const owningAgent = PRODUCTION_QA_AGENT_MAP.subtitle_quality;
  const findings: QualityFinding[] = [];
  const limitations = [
    "Burn-in OCR NOT_CONNECTED — timing checks only",
    "Safe-zone geometry is heuristic when present in calibrated analyzer",
  ];

  const subsPath = findSubs(input);
  let mediaDurationSec: number | null = null;
  if (input.videoPath && fs.existsSync(input.videoPath)) {
    const gate = await evaluateSharedFfprobeGate({
      videoPath: input.videoPath,
      requireAudio: false,
      requireH264: false,
      minBytes: 64,
    });
    mediaDurationSec = gate.durationSec ?? null;
  }

  if (!subsPath) {
    if (input.virtualStudio) {
      return {
        inspectorId: "subtitle_quality",
        status: "SKIPPED",
        score: null,
        confidence: 0.8,
        findings: [
          {
            id: newId("f"),
            inspectorId: "subtitle_quality",
            code: "no_subs_vp",
            severity: "info",
            status: "SKIPPED",
            message: "No SRT on Virtual Studio path — skipped",
            evidence: [
              evidence({ kind: "unavailable", summary: "No subsPath", confidence: 0 }),
            ],
            confidence: 0.8,
          },
        ],
        evidence: [],
        limitations,
        warnings: [],
        durationMs: Date.now() - t0,
        owningAgent,
      };
    }
    return {
      inspectorId: "subtitle_quality",
      status: "INSUFFICIENT_EVIDENCE",
      score: null,
      confidence: 0.2,
      findings: [
        {
          id: newId("f"),
          inspectorId: "subtitle_quality",
          code: "no_subs_file",
          severity: "warning",
          status: "INSUFFICIENT_EVIDENCE",
          message: "No subtitle file found",
          evidence: [
            evidence({ kind: "unavailable", summary: "subs missing", confidence: 0 }),
          ],
          confidence: 0.2,
          correctionMode: "RECOMMEND",
          suggestedAction: "Provide SRT / words.json in workDir",
        },
      ],
      evidence: [],
      limitations,
      warnings: ["OCR unavailable — cannot verify burn-in"],
      durationMs: Date.now() - t0,
      owningAgent,
    };
  }

  const workDir = input.workDir || path.dirname(subsPath);
  const scored = analyzeSubtitlesCalibrated({
    subsPath,
    workDir,
    mediaDurationSec,
  });

  findings.push({
    id: newId("f"),
    inspectorId: "subtitle_quality",
    code: "ocr_not_connected",
    severity: "info",
    status: "NOT_CONNECTED",
    message: "Burn-in OCR not available on this host",
    evidence: [
      evidence({
        kind: "unavailable",
        summary: "tesseract/OCR not proven in environment",
        metric: "ocr",
        value: "NOT_CONNECTED",
        confidence: 0,
      }),
    ],
    confidence: 0,
  });

  const pastMedia = (scored.evidence || []).some((e) =>
    /cue_past_media|past_media|subtitle_past/i.test(e)
  );
  const issues = (scored as { issues?: Array<{ issue: string; severity?: string; timestamp?: number }> })
    .issues;

  if (Array.isArray(issues)) {
    for (const issue of issues) {
      const isPast = /past_media|beyond|overflow/i.test(issue.issue);
      findings.push({
        id: newId("f"),
        inspectorId: "subtitle_quality",
        code: isPast ? "cue_past_media_duration" : issue.issue,
        severity:
          issue.severity === "critical" || isPast
            ? "failure"
            : issue.severity === "warning"
              ? "warning"
              : "info",
        status: isPast || issue.severity === "critical" ? "FAILED" : "PASSED_WITH_WARNINGS",
        message: issue.issue,
        evidence: [
          evidence({
            kind: "measured",
            summary: issue.issue,
            timestampSec: issue.timestamp,
            metric: "subtitle_issue",
            value: issue.issue,
            path: subsPath,
          }),
        ],
        confidence: 0.92,
        correctionMode: isPast ? "AUTO_FIX_SAFE" : "RECOMMEND",
        suggestedAction: isPast
          ? "Clamp cue end times to media duration"
          : "Review subtitle timing",
      });
    }
  }

  if (scored.status === "FAILED" || pastMedia || scored.gateFailed) {
    if (!findings.some((f) => f.code === "cue_past_media_duration")) {
      findings.push({
        id: newId("f"),
        inspectorId: "subtitle_quality",
        code: "subtitle_timeline_failed",
        severity: "failure",
        status: "FAILED",
        message: `Calibrated subtitle status=${scored.status}`,
        evidence: [
          evidence({
            kind: "measured",
            summary: (scored.evidence || []).slice(0, 4).join("; ") || "subtitle calibrated failed",
            path: subsPath,
            metric: "mediaDurationSec",
            value: mediaDurationSec,
          }),
        ],
        confidence: 0.9,
        correctionMode: "AUTO_FIX_SAFE",
        suggestedAction: "Clamp SRT cues to media duration",
      });
    }
  } else if (!findings.some((f) => f.severity === "failure" || f.severity === "warning")) {
    findings.push({
      id: newId("f"),
      inspectorId: "subtitle_quality",
      code: "subtitle_timing_ok",
      severity: "info",
      status: "PASSED",
      message: "Subtitle timing within media (measured)",
      evidence: [
        evidence({
          kind: "measured",
          summary: `status=${scored.status} score=${scored.score}`,
          path: subsPath,
          metric: "subtitleScore",
          value: scored.score,
        }),
      ],
      confidence: 0.9,
    });
  }

  // overall: NOT_CONNECTED for OCR should not fail the inspector if timing passed
  const timingFindings = findings.filter((f) => f.code !== "ocr_not_connected");
  const status = statusFromFindings(timingFindings);
  const score =
    typeof scored.score === "number"
      ? scored.score
      : status === "FAILED"
        ? 20
        : status === "PASSED_WITH_WARNINGS"
          ? 55
          : 85;

  return {
    inspectorId: "subtitle_quality",
    status,
    score,
    confidence: meanConfidence(timingFindings.map((f) => f.confidence)),
    findings,
    evidence: findings.flatMap((f) => f.evidence),
    limitations,
    warnings: scored.warnings || [],
    durationMs: Date.now() - t0,
    owningAgent,
  };
}
