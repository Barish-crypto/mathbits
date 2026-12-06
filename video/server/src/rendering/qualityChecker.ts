import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import { VideoInspector } from "./videoInspector.js";
import { parseFraction } from "../utils/parseFraction.js";
import { getFFprobeCommand } from "../utils/platform.js";
import { parsePositiveDurationSec } from "../utils/finiteNumber.js";

const execFileAsync = promisify(execFile);

export interface QualityCheckResult {
  checkId: string;
  checkType: string; // technical, content, safety
  category: string;
  passed: boolean;
  severity: "info" | "warning" | "failure" | "rejected";
  severity_score: number;
  details: string;
  evidence: string[];
  suggested_action: string | null;
}

export interface QualityReport {
  totalChecks: number;
  passedChecks: number;
  failedChecks: number;
  warnings: number;
  overallScore: number;
  results: QualityCheckResult[];
  visualScore?: number;
  visualPassed?: boolean;
  /** True only when technical + visual gates pass — file existence alone is not success. */
  productionSuccess: boolean;
}

export interface VisualGateInput {
  visualScore: number;
  visualPassed: boolean;
  solidFallbackCount?: number;
  stockCount?: number;
  svgCount?: number;
  sceneCount?: number;
  failReasons?: string[];
  audioScore?: number;
  audioPassed?: boolean;
  audioFailReasons?: string[];
  contentScore?: number;
  contentPassed?: boolean;
  contentFailReasons?: string[];
  /** When false, final MP4 gate failed (M15.1). */
  finalMp4Passed?: boolean;
  finalMp4FailReasons?: string[];
}

export class QualityChecker {
  constructor(private inspector?: VideoInspector) {}

  async check(videoPath: string, visualGate?: VisualGateInput): Promise<QualityReport> {
    const results: QualityCheckResult[] = [];

    if (!fs.existsSync(videoPath)) {
      results.push({
        checkId: "missing_file",
        checkType: "technical",
        category: "file_integrity",
        passed: false,
        severity: "failure",
        severity_score: 100,
        details: "Video file not found at specified path",
        evidence: [],
        suggested_action: "Verify file path and availability",
      });
      return this.aggregate(results, visualGate);
    }

    // 1. Technical FFprobe checks
    const techCheck = await this.technicalCheck(videoPath);
    results.push(...techCheck);

    // 2. Video Inspector (black frames, etc.)
    if (this.inspector) {
      const insp = await this.inspector.inspect(videoPath);
      results.push({
        checkId: "black_frames",
        checkType: "technical",
        category: "visual",
        passed: insp.blackFrames === 0,
        severity: insp.blackFrames > 5 ? "failure" : "warning",
        severity_score: (() => {
          const n =
            typeof insp.blackFrames === "number" && Number.isFinite(insp.blackFrames)
              ? Math.max(0, insp.blackFrames)
              : 0;
          return Math.min(n * 10, 50);
        })(),
        details: `Black frames detected: ${
          typeof insp.blackFrames === "number" && Number.isFinite(insp.blackFrames)
            ? insp.blackFrames
            : 0
        }`,
        evidence: [
          `${
            typeof insp.blackFrames === "number" && Number.isFinite(insp.blackFrames)
              ? insp.blackFrames
              : 0
          } black frames`,
        ],
        suggested_action:
          typeof insp.blackFrames === "number" &&
          Number.isFinite(insp.blackFrames) &&
          insp.blackFrames > 0
            ? "Review video content for visual artifacts"
            : null,
      });
    }

    // 3. Audio clipping — only fail when inspector measured clipping; never treat
    // "not measured" as a hard fail (that previously zeroed overallScore when paired
    // with a bare `ffprobe` PATH miss on Windows).
    const audioClipResult = results.find((r) => r.checkId === "audio_clipping");
    if (!audioClipResult) {
      results.push({
        checkId: "audio_clipping",
        checkType: "technical",
        category: "audio",
        passed: true,
        severity: "info",
        severity_score: 0,
        details: "Audio clipping not measured (no inspector sample)",
        evidence: [],
        suggested_action: null,
      });
    }

    // 4. Visual intelligence gate — low score = not production success
    if (visualGate) {
      const visualScoreLabel =
        typeof visualGate.visualScore === "number" && Number.isFinite(visualGate.visualScore)
          ? String(visualGate.visualScore)
          : "n/a";
      const solidLabel =
        typeof visualGate.solidFallbackCount === "number" &&
        Number.isFinite(visualGate.solidFallbackCount)
          ? String(visualGate.solidFallbackCount)
          : "?";
      results.push({
        checkId: "visual_score_gate",
        checkType: "content",
        category: "visual",
        passed: visualGate.visualPassed,
        severity: visualGate.visualPassed ? "info" : "failure",
        severity_score: visualGate.visualPassed ? 0 : 80,
        details: `Visual score ${visualScoreLabel}/100; solidFallbacks=${solidLabel}; ${(visualGate.failReasons || []).join(",") || "ok"}`,
        evidence: visualGate.failReasons || [],
        suggested_action: visualGate.visualPassed
          ? null
          : "Improve stock/SVG/AI assets; avoid solid-color full scenes",
      });
    }

    // 5. Audio intelligence gate
    if (visualGate && typeof visualGate.audioScore === "number") {
      const audioOk = visualGate.audioPassed === true;
      const audioScoreLabel = Number.isFinite(visualGate.audioScore)
        ? String(visualGate.audioScore)
        : "n/a";
      results.push({
        checkId: "audio_score_gate",
        checkType: "content",
        category: "audio",
        passed: audioOk,
        severity: audioOk ? "info" : "failure",
        severity_score: audioOk ? 0 : 80,
        details: `Audio score ${audioScoreLabel}/100; ${(visualGate.audioFailReasons || []).join(",") || "ok"}`,
        evidence: visualGate.audioFailReasons || [],
        suggested_action: audioOk
          ? null
          : "Fix voice presence, clipping, silence, or subtitle sync",
      });
    }

    // 6. Content intelligence gate
    if (visualGate && typeof visualGate.contentScore === "number") {
      const contentOk = visualGate.contentPassed === true;
      const contentScoreLabel = Number.isFinite(visualGate.contentScore)
        ? String(visualGate.contentScore)
        : "n/a";
      results.push({
        checkId: "content_score_gate",
        checkType: "content",
        category: "script",
        passed: contentOk,
        severity: contentOk ? "info" : "failure",
        severity_score: contentOk ? 0 : 80,
        details: `Content score ${contentScoreLabel}/100; ${(visualGate.contentFailReasons || []).join(",") || "ok"}`,
        evidence: visualGate.contentFailReasons || [],
        suggested_action: contentOk
          ? null
          : "Improve hook, structure, facts, or regenerate weaker script styles",
      });
    }

    // 7. Final MP4 quality gate (M15.1)
    if (visualGate && typeof visualGate.finalMp4Passed === "boolean") {
      const ok = visualGate.finalMp4Passed === true;
      results.push({
        checkId: "final_mp4_quality_gate",
        checkType: "technical",
        category: "final_render",
        passed: ok,
        severity: ok ? "info" : "failure",
        severity_score: ok ? 0 : 90,
        details: ok
          ? "Final MP4 streams/duration/diversity OK"
          : `Final MP4 gate failed: ${(visualGate.finalMp4FailReasons || []).join(",") || "unknown"}`,
        evidence: visualGate.finalMp4FailReasons || [],
        suggested_action: ok
          ? null
          : "Fix stock photos, avoid SVG-only bands, check duration/audio, re-render",
      });
    }

    return this.aggregate(results, visualGate);
  }

  private async technicalCheck(videoPath: string): Promise<QualityCheckResult[]> {
    const results: QualityCheckResult[] = [];

    try {
      const { stdout } = await execFileAsync(getFFprobeCommand(), [
        "-v", "error",
        "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate",
        "-show_entries", "format=duration",
        "-of", "json",
        videoPath,
      ]);

      const data = JSON.parse(stdout);
      const vStream = data.streams?.find((s: any) => s.codec_type === "video");

      if (!vStream) {
        results.push({
          checkId: "no_video_stream",
          checkType: "technical",
          category: "codec",
          passed: false,
          severity: "failure",
          severity_score: 100,
          details: "No video stream found",
          evidence: [],
          suggested_action: "Verify video encoding",
        });
        return results;
      }

      const width =
        typeof vStream.width === "number" && Number.isFinite(vStream.width)
          ? Math.floor(vStream.width)
          : 0;
      const height =
        typeof vStream.height === "number" && Number.isFinite(vStream.height)
          ? Math.floor(vStream.height)
          : 0;
      results.push({
        checkId: "resolution_check",
        checkType: "technical",
        category: "codec",
        passed: width === 1080 && height === 1920,
        severity: width !== 1080 || height !== 1920 ? "failure" : "info",
        severity_score: width !== 1080 || height !== 1920 ? 90 : 0,
        details: `Resolution: ${width}x${height}`,
        evidence: [`${width}x${height}`],
        suggested_action: null,
      });

      const fpsRaw = vStream.r_frame_rate ? parseFraction(vStream.r_frame_rate) : 0;
      const fpsActual = Number.isFinite(fpsRaw) ? fpsRaw : 0;

      results.push({
        checkId: "fps_check",
        checkType: "technical",
        category: "codec",
        passed: fpsActual === 30,
        severity: fpsActual !== 30 ? "warning" : "info",
        severity_score: fpsActual !== 30 ? 30 : 0,
        details: `FPS: ${fpsActual}`,
        evidence: [`${fpsActual}`],
        suggested_action: null,
      });

      const durationSec = parsePositiveDurationSec(data.format?.duration);
      results.push({
        checkId: "duration_check",
        checkType: "technical",
        category: "codec",
        passed: durationSec > 0,
        severity: durationSec <= 0 ? "failure" : "info",
        severity_score: durationSec <= 0 ? 50 : 0,
        details: `Duration: ${durationSec > 0 ? durationSec : "unknown"}s`,
        evidence: [durationSec > 0 ? String(durationSec) : "non-finite-or-missing"],
        suggested_action: null,
      });

    } catch (e) {
      results.push({
        checkId: "ffprobe_error",
        checkType: "technical",
        category: "codec",
        passed: false,
        severity: "failure",
        severity_score: 80,
        details: `FFprobe failed: ${e instanceof Error ? e.message : String(e)}`,
        evidence: [],
        suggested_action: "Review video integrity",
      });
    }

    return results;
  }

  private aggregate(results: QualityCheckResult[], visualGate?: VisualGateInput): QualityReport {
    const passedChecks = results.filter((r) => r.passed).length;
    const failedChecks = results.filter((r) => !r.passed).length;
    const warnings = results.filter((r) => r.severity === "warning").length;
    const total = results.length;
    const overallScoreRaw = total > 0 ? Math.round((passedChecks / total) * 100) : 100;
    const overallScore = Number.isFinite(overallScoreRaw)
      ? Math.min(100, Math.max(0, overallScoreRaw))
      : 0;
    const hardFails = results.filter(
      (r) => !r.passed && (r.severity === "failure" || r.severity === "rejected")
    );
    const visualPassed = visualGate ? visualGate.visualPassed : true;
    const audioPassed =
      visualGate && typeof visualGate.audioPassed === "boolean" ? visualGate.audioPassed : true;
    const contentPassed =
      visualGate && typeof visualGate.contentPassed === "boolean" ? visualGate.contentPassed : true;
    const finalMp4Passed =
      visualGate && typeof visualGate.finalMp4Passed === "boolean" ? visualGate.finalMp4Passed : true;
    const productionSuccess =
      hardFails.length === 0 &&
      visualPassed &&
      audioPassed &&
      contentPassed &&
      finalMp4Passed &&
      overallScore >= 50;

    return {
      totalChecks: total,
      passedChecks,
      failedChecks,
      warnings,
      overallScore,
      results,
      visualScore: visualGate?.visualScore,
      visualPassed,
      productionSuccess,
    };
  }
}
