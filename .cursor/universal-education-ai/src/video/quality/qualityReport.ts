import fs from "node:fs";
import type { QualityReport, QcStatus } from "../types.js";

export function buildQualityReportFromProducerQc(
  qcPath: string
): QualityReport {
  if (!fs.existsSync(qcPath)) {
    return {
      job_id: "unknown",
      technical: "FAILED",
      visual: "FAILED",
      audio: "FAILED",
      scientific: "FAILED",
      output_path: null,
      ffprobe: null,
      frames: [],
      notes: [`QC file missing: ${qcPath}`],
      passed: false,
    };
  }
  const qc = JSON.parse(fs.readFileSync(qcPath, "utf8")) as {
    job_id?: string;
    output_path?: string;
    ffprobe?: Record<string, unknown>;
    frames_inspected?: string[];
    statuses?: Record<string, string>;
    black_frames_detected?: boolean;
  };

  const technical = (qc.statuses?.TECHNICAL as QcStatus) || "FAILED";
  const visual = (qc.statuses?.VISUAL as QcStatus) || "NEEDS_REVIEW";
  const audio = (qc.statuses?.AUDIO as QcStatus) || "FAILED";
  const scientific = (qc.statuses?.SCIENTIFIC as QcStatus) || "FAILED";
  const frames = qc.frames_inspected || [];
  const notes: string[] = [];
  if (qc.black_frames_detected) notes.push("blackdetect flagged segments");
  if (frames.length < 3) notes.push("fewer than 3 frames inspected");

  const passed =
    technical === "TECHNICAL_PASS" &&
    audio === "AUDIO_PASS" &&
    scientific === "SCIENTIFIC_PASS" &&
    (visual === "VISUAL_PASS" || visual === "NEEDS_REVIEW") &&
    !!qc.output_path &&
    fs.existsSync(qc.output_path);

  return {
    job_id: qc.job_id || "unknown",
    technical,
    visual,
    audio,
    scientific,
    output_path: qc.output_path || null,
    ffprobe: qc.ffprobe || null,
    frames,
    notes,
    passed,
  };
}

/** COMPLETED requires real MP4 + technical/audio/scientific pass. Visual may be NEEDS_REVIEW. */
export function canMarkCompleted(report: QualityReport): boolean {
  return (
    report.passed &&
    report.technical === "TECHNICAL_PASS" &&
    report.audio === "AUDIO_PASS" &&
    report.scientific === "SCIENTIFIC_PASS" &&
    !!report.output_path &&
    fs.existsSync(report.output_path) &&
    fs.statSync(report.output_path).size > 50_000
  );
}
