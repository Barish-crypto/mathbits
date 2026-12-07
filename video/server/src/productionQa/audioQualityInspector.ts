/**
 * AudioQualityInspector — stream presence, silence, clipping (measured via FFmpeg).
 */
import fs from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFprobeCommand } from "../utils/platform.js";
import { detectClipping, detectSilenceRatio, probeDurationSec } from "../audio/audioScore.js";
import { PRODUCTION_QA_AGENT_MAP } from "./rubrics.js";
import { evidence, meanConfidence, newId, statusFromFindings } from "./helpers.js";
import type { InspectorReport, ProductionQaRunInput, QualityFinding } from "./types.js";

const execFileAsync = promisify(execFile);

async function hasAudioStream(videoPath: string): Promise<{
  hasAudio: boolean;
  codec?: string;
  error?: string;
}> {
  try {
    const { stdout } = await execFileAsync(getFFprobeCommand(), [
      "-v",
      "error",
      "-select_streams",
      "a:0",
      "-show_entries",
      "stream=codec_name,codec_type",
      "-of",
      "json",
      videoPath,
    ]);
    const data = JSON.parse(stdout) as {
      streams?: Array<{ codec_type?: string; codec_name?: string }>;
    };
    const a = data.streams?.find((s) => s.codec_type === "audio");
    return { hasAudio: !!a, codec: a?.codec_name };
  } catch (e) {
    return { hasAudio: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function runAudioQualityInspector(
  input: ProductionQaRunInput
): Promise<InspectorReport> {
  const t0 = Date.now();
  const owningAgent = PRODUCTION_QA_AGENT_MAP.audio_quality;
  const findings: QualityFinding[] = [];
  const limitations: string[] = [
    "ASR / intelligibility scoring NOT_CONNECTED (no local whisper/ASR proven)",
  ];

  if (!input.videoPath || !fs.existsSync(input.videoPath)) {
    return {
      inspectorId: "audio_quality",
      status: "INSUFFICIENT_EVIDENCE",
      score: null,
      confidence: 0,
      findings: [],
      evidence: [
        evidence({ kind: "unavailable", summary: "Missing video for audio inspect", confidence: 0 }),
      ],
      limitations,
      warnings: [],
      durationMs: Date.now() - t0,
      owningAgent,
    };
  }

  // VP silent demos: audio optional — SKIPPED with honesty unless stream present
  if (input.virtualStudio === true) {
    const probe = await hasAudioStream(input.videoPath);
    if (!probe.hasAudio) {
      return {
        inspectorId: "audio_quality",
        status: "SKIPPED",
        score: null,
        confidence: 0.9,
        findings: [
          {
            id: newId("f"),
            inspectorId: "audio_quality",
            code: "vp_silent_ok",
            severity: "info",
            status: "SKIPPED",
            message: "Virtual Studio path may be silent by design (M19 honesty)",
            evidence: [
              evidence({
                kind: "measured",
                summary: "No audio stream on VP media",
                path: input.videoPath,
                metric: "hasAudio",
                value: false,
              }),
            ],
            confidence: 0.9,
          },
        ],
        evidence: [],
        limitations: [...limitations, "VP-native audio mux unimplemented in M19"],
        warnings: [],
        durationMs: Date.now() - t0,
        owningAgent,
      };
    }
  }

  const probe = await hasAudioStream(input.videoPath);
  if (!probe.hasAudio) {
    findings.push({
      id: newId("f"),
      inspectorId: "audio_quality",
      code: "missing_audio_stream",
      severity: "critical",
      status: "FAILED",
      message: probe.error
        ? `Audio probe failed / missing: ${probe.error}`
        : "No audio stream in container",
      evidence: [
        evidence({
          kind: "measured",
          summary: "ffprobe a:0 absent",
          path: input.videoPath,
          metric: "hasAudio",
          value: false,
        }),
      ],
      confidence: 0.95,
      correctionMode: "AUTO_FIX_SAFE",
      suggestedAction: "Attach voice track or flag corrupt audio",
    });
  } else {
    const dur = await probeDurationSec(input.videoPath);
    const sil = await detectSilenceRatio(input.videoPath, dur || 1);
    const clip = await detectClipping(input.videoPath);

    findings.push({
      id: newId("f"),
      inspectorId: "audio_quality",
      code: "audio_stream_ok",
      severity: "info",
      status: "PASSED",
      message: `Audio codec=${probe.codec || "unknown"}`,
      evidence: [
        evidence({
          kind: "measured",
          summary: `codec=${probe.codec}`,
          metric: "audioCodec",
          value: probe.codec || null,
        }),
      ],
      confidence: 0.95,
    });

    if (sil.ratio > 0.7) {
      findings.push({
        id: newId("f"),
        inspectorId: "audio_quality",
        code: "excessive_silence",
        severity: "failure",
        status: "FAILED",
        message: `Silence ratio ${sil.ratio.toFixed(2)}`,
        evidence: [
          evidence({
            kind: "measured",
            summary: "silencedetect",
            metric: "silenceRatio",
            value: sil.ratio,
          }),
        ],
        confidence: 0.85,
        correctionMode: "REQUIRES_APPROVAL",
      });
    } else if (sil.ratio > 0.45) {
      findings.push({
        id: newId("f"),
        inspectorId: "audio_quality",
        code: "elevated_silence",
        severity: "warning",
        status: "PASSED_WITH_WARNINGS",
        message: `Elevated silence ratio ${sil.ratio.toFixed(2)}`,
        evidence: [
          evidence({
            kind: "measured",
            summary: "silencedetect",
            metric: "silenceRatio",
            value: sil.ratio,
          }),
        ],
        confidence: 0.8,
        correctionMode: "RECOMMEND",
      });
    }

    if (clip.clipped) {
      findings.push({
        id: newId("f"),
        inspectorId: "audio_quality",
        code: "clipping",
        severity: "failure",
        status: "FAILED",
        message: `Clipping suspected max_volume=${clip.peak ?? "n/a"} dB`,
        evidence: [
          evidence({
            kind: "measured",
            summary: "volumedetect",
            metric: "max_volume_db",
            value: clip.peak ?? null,
          }),
        ],
        confidence: 0.85,
        correctionMode: "REQUIRES_APPROVAL",
      });
    }
  }

  if (input.audioPassed === false) {
    findings.push({
      id: newId("f"),
      inspectorId: "audio_quality",
      code: "pipeline_audio_failed",
      severity: "failure",
      status: "FAILED",
      message: "Upstream Audio Intelligence gate failed",
      evidence: [
        evidence({
          kind: "measured",
          summary: "audioPassed=false",
          metric: "audioPassed",
          value: false,
        }),
      ],
      confidence: 0.9,
      correctionMode: "REQUIRES_APPROVAL",
    });
  }

  const status = statusFromFindings(findings);
  const score = status === "FAILED" ? 15 : status === "PASSED_WITH_WARNINGS" ? 60 : 88;

  return {
    inspectorId: "audio_quality",
    status,
    score,
    confidence: meanConfidence(findings.map((f) => f.confidence)),
    findings,
    evidence: findings.flatMap((f) => f.evidence),
    limitations,
    warnings: [],
    durationMs: Date.now() - t0,
    owningAgent,
  };
}
