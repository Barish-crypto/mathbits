/**
 * Deep analysis modules — read real job artifacts; no fake trends/sources.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { evaluateFinalMp4Gate } from "../rendering/finalMp4Gate.js";
import { getFFprobeCommand } from "../utils/platform.js";
import { parsePositiveDurationSec } from "../utils/finiteNumber.js";
import { calibrateClaims, scoreFacts } from "./factCalibrated.js";
import { analyzeSubtitlesCalibrated } from "./subtitleCalibrated.js";
import { retentionBreakdown } from "./retentionBreakdown.js";
import { deepInspectMp4 } from "./mp4DeepInspect.js";
import { ANALYZER_VERSION, RUBRIC_VERSION, type CalibratedStatus } from "./calibration.js";
import {
  ANALYSIS_ENGINE_VERSION,
  ANALYSIS_PROMPT_VERSION,
  type ModuleResult,
  type ModuleStatus,
  type Mp4Inspection,
  type Provenance,
  type ScoreKind,
} from "./types.js";

/** Sync ffprobe duration for subtitle timeline integrity (no regenerate). */
export function probeMediaDurationSec(mp4Path?: string): number | null {
  if (!mp4Path || !fs.existsSync(mp4Path)) return null;
  try {
    const stdout = execFileSync(
      getFFprobeCommand(),
      ["-v", "error", "-show_entries", "format=duration", "-of", "json", mp4Path],
      { encoding: "utf8", timeout: 20_000 }
    );
    const data = JSON.parse(stdout) as { format?: { duration?: string } };
    const n = parsePositiveDurationSec(data.format?.duration);
    return n > 0 ? n : null;
  } catch {
    return null;
  }
}

function mapStatus(s: CalibratedStatus): ModuleStatus {
  switch (s) {
    case "COMPLETED":
      return "completed";
    case "PARTIAL":
      return "partial";
    case "FAILED":
      return "failed";
    case "SKIPPED":
      return "skipped";
    case "NOT_CONNECTED":
      return "not_connected";
    case "INSUFFICIENT_EVIDENCE":
      return "insufficient_evidence";
    default:
      return "failed";
  }
}

function baseProv(partial: Partial<Provenance> & { status: Provenance["status"]; confidence: number; evidence: string[] }): Provenance {
  return {
    model: partial.model || "local-heuristic",
    promptVersion: ANALYSIS_PROMPT_VERSION,
    engineVersion: ANALYSIS_ENGINE_VERSION,
    provider: partial.provider || "local",
    confidence:
      typeof partial.confidence === "number" && Number.isFinite(partial.confidence)
        ? partial.confidence
        : 0,
    evidence: partial.evidence,
    status: partial.status,
    error: partial.error,
    durationMs:
      typeof partial.durationMs === "number" && Number.isFinite(partial.durationMs)
        ? partial.durationMs
        : undefined,
  };
}

function skipped(module: ModuleResult["module"], kind: ScoreKind, reason: string): ModuleResult {
  return {
    module,
    status: "skipped",
    kind,
    summary: reason,
    findings: [],
    evidence: [],
    provenance: baseProv({ status: "skipped", confidence: 0, evidence: [reason] }),
  };
}

function failed(module: ModuleResult["module"], kind: ScoreKind, err: string): ModuleResult {
  return {
    module,
    status: "failed",
    kind,
    summary: err,
    findings: [err],
    evidence: [],
    provenance: baseProv({ status: "failed", confidence: 0, evidence: [], error: err }),
  };
}

export interface JobArtifacts {
  workDir: string;
  manifest?: Record<string, unknown>;
  content?: Record<string, unknown>;
  visual?: Record<string, unknown>;
  audio?: Record<string, unknown>;
  script?: string;
  topic?: string;
  language?: string;
  subsPath?: string;
  mp4Path?: string;
  framePaths: string[];
}

export function resolveFreeJobDir(videoJobId: string): string | null {
  const root = path.resolve(process.cwd(), "outputs", "free", videoJobId);
  if (fs.existsSync(root)) return root;
  return null;
}

export function loadJobArtifacts(workDir: string): JobArtifacts {
  const readJson = (name: string): Record<string, unknown> | undefined => {
    const p = path.join(workDir, name);
    if (!fs.existsSync(p)) return undefined;
    try {
      return JSON.parse(fs.readFileSync(p, "utf8")) as Record<string, unknown>;
    } catch {
      return undefined;
    }
  };
  const manifest = readJson("manifest.json");
  const content = readJson("content_report.json");
  const visual = readJson("visual_report.json");
  const audio = readJson("audio_report.json");
  const mp4Path = path.join(workDir, "final.mp4");
  const subsPath = path.join(workDir, "subs.srt");
  const framePaths = fs
    .readdirSync(workDir)
    .filter((f) => /^scene_\d+\.(jpg|png|webp)$/i.test(f))
    .map((f) => path.join(workDir, f))
    .sort();
  const script =
    (typeof manifest?.script === "string" && manifest.script) ||
    (typeof content?.optimizedScript === "string" && (content.optimizedScript as string)) ||
    undefined;
  const topic =
    (typeof manifest?.topic === "string" && manifest.topic) ||
    (typeof (content?.selectedTopic as { title?: string } | undefined)?.title === "string"
      ? (content!.selectedTopic as { title: string }).title
      : undefined);
  const language = typeof manifest?.language === "string" ? manifest.language : "vi";
  return {
    workDir,
    manifest,
    content,
    visual,
    audio,
    script,
    topic,
    language,
    subsPath: fs.existsSync(subsPath) ? subsPath : undefined,
    mp4Path: fs.existsSync(mp4Path) ? mp4Path : undefined,
    framePaths,
  };
}

export function analyzeTopic(art: JobArtifacts): ModuleResult {
  const t0 = Date.now();
  try {
    const topic = art.topic || art.content?.seedTopic;
    if (!topic || typeof topic !== "string") {
      return skipped("topic", "EDITORIAL", "No topic in manifest/content_report");
    }
    const selected = art.content?.selectedTopic as
      | { title?: string; niche?: string; rationale?: string; rankScore?: number; source?: string }
      | undefined;
    const ideas = Array.isArray(art.content?.topicIdeas) ? (art.content!.topicIdeas as unknown[]) : [];
    const findings: string[] = [
      `topic="${topic}"`,
      selected?.niche ? `niche=${selected.niche}` : "niche=unknown",
      `topicIdeas=${ideas.length}`,
    ];
    if (selected?.source) findings.push(`source=${selected.source}`);
    const evidence = [
      art.content ? path.join(art.workDir, "content_report.json") : art.workDir,
      `title=${selected?.title || topic}`,
    ];
    const score = typeof selected?.rankScore === "number" && Number.isFinite(selected.rankScore) ? Math.round(selected.rankScore) : 60;
    return {
      module: "topic",
      status: "completed",
      kind: "EDITORIAL",
      score,
      summary: selected?.rationale || `Topic present: ${topic}`,
      findings,
      evidence,
      provenance: baseProv({
        status: "completed",
        confidence: art.content ? 0.85 : 0.55,
        evidence,
        durationMs: Date.now() - t0,
        model: "content_report|manifest",
      }),
      data: { topic, selected, ideaCount: ideas.length },
    };
  } catch (e) {
    return failed("topic", "EDITORIAL", e instanceof Error ? e.message : String(e));
  }
}

export function analyzeScript(art: JobArtifacts): ModuleResult {
  const t0 = Date.now();
  try {
    const script = art.script;
    if (!script) return skipped("script", "EDITORIAL", "No script text available");
    const words = script.trim().split(/\s+/).filter(Boolean).length;
    const selected = art.content?.selectedScript as { style?: string; hook?: string } | undefined;
    const scores = art.content?.scores as { clarity?: number; overall?: number; explain?: Record<string, string> } | undefined;
    const findings = [
      `words=${words}`,
      selected?.style ? `style=${selected.style}` : "style=unknown",
      `chars=${script.length}`,
    ];
    if (words < 40) findings.push("script_short");
    if (words > 220) findings.push("script_long_for_shortform");
    const evidence = [art.content ? "content_report.json" : "manifest.script", `words=${words}`];
    return {
      module: "script",
      status: "completed",
      kind: "EDITORIAL",
      score: typeof scores?.clarity === "number" && Number.isFinite(scores.clarity) ? scores.clarity : Math.max(0, Math.min(100, 50 + Math.min(30, words / 3))),
      summary: `Script ${words} words` + (selected?.style ? ` · style ${selected.style}` : ""),
      findings,
      evidence,
      provenance: baseProv({
        status: "completed",
        confidence: 0.8,
        evidence,
        durationMs: Date.now() - t0,
        model: "content_report|local",
      }),
      data: { words, style: selected?.style, excerpt: script.slice(0, 240) },
    };
  } catch (e) {
    return failed("script", "EDITORIAL", e instanceof Error ? e.message : String(e));
  }
}

export function analyzeHook(art: JobArtifacts): ModuleResult {
  const t0 = Date.now();
  try {
    const hooks = Array.isArray(art.content?.hooks) ? (art.content!.hooks as Array<{ text?: string; strengthScore?: number; misleadingRisk?: number }>) : [];
    const selected = art.content?.selectedHook as { text?: string; strengthScore?: number } | undefined;
    const hookText =
      selected?.text ||
      (art.content?.selectedScript as { hook?: string } | undefined)?.hook ||
      (art.script || "").split(/(?<=[.!?…])\s+/)[0];
    if (!hookText) return skipped("hook", "EDITORIAL", "No hook text");
    const wordCount = hookText.split(/\s+/).filter(Boolean).length;
    const findings = [`hookWords=${wordCount}`, `candidates=${hooks.length}`];
    if (wordCount > 22) findings.push("hook_verbose");
    if (/\d+\s*%|\d+\s*x|view|trend/i.test(hookText) && /guaranteed|chắc chắn|100%/i.test(hookText)) {
      findings.push("hook_overclaim_risk");
    }
    const score =
      typeof selected?.strengthScore === "number" && Number.isFinite(selected.strengthScore)
        ? selected.strengthScore
        : Math.max(20, Math.min(90, 80 - Math.max(0, wordCount - 14) * 3));
    const evidence = [`hook="${hookText.slice(0, 80)}"`, art.content ? "content_report.json" : "script_first_sentence"];
    return {
      module: "hook",
      status: "completed",
      kind: "EDITORIAL",
      score: Math.round(score),
      summary: hookText.slice(0, 120),
      findings,
      evidence,
      provenance: baseProv({
        status: "completed",
        confidence: hooks.length ? 0.85 : 0.6,
        evidence,
        durationMs: Date.now() - t0,
      }),
      data: { hookText, candidates: hooks.length, strengthScore: selected?.strengthScore },
    };
  } catch (e) {
    return failed("hook", "EDITORIAL", e instanceof Error ? e.message : String(e));
  }
}

export function analyzeFact(art: JobArtifacts): ModuleResult {
  const t0 = Date.now();
  try {
    const script = art.script || "";
    if (!script) return skipped("fact", "FACT", "No script for claim extraction");
    const fromReport = Array.isArray(art.content?.claims)
      ? (art.content!.claims as Array<{
          text?: string;
          unsupported?: boolean;
          kind?: string;
          confidence?: number;
          note?: string;
          sources?: string[];
        }>)
      : undefined;
    const calibrated = calibrateClaims(script, fromReport);
    const scored = scoreFacts(calibrated);
    const findings = [
      `claims=${calibrated.length}`,
      `verified=${calibrated.filter((c) => c.verificationStatus === "VERIFIED").length}`,
      `unverified=${calibrated.filter((c) => c.verificationStatus === "UNVERIFIED").length}`,
      `factAccuracy=${scored.factAccuracy ?? "null"}`,
      ...scored.warnings,
    ];
    const status = mapStatus(scored.status);
    return {
      module: "fact",
      status,
      kind: "FACT",
      score: scored.score,
      summary:
        scored.score == null
          ? `Fact INSUFFICIENT_EVIDENCE — ${calibrated.length} claims, 0 VERIFIED (no live sources)`
          : `Fact score ${scored.score}`,
      findings,
      evidence: scored.evidence,
      warnings: scored.warnings,
      limitations: scored.limitations,
      breakdown: scored.breakdown,
      calibratedStatus: scored.status,
      analyzerVersion: ANALYZER_VERSION,
      rubricVersion: RUBRIC_VERSION,
      analyzedAt: scored.analyzedAt,
      qualityPassed: scored.status === "COMPLETED" ? true : scored.status === "FAILED" ? false : null,
      provenance: baseProv({
        status,
        confidence: scored.confidence,
        evidence: scored.evidence,
        durationMs: Date.now() - t0,
        model: "factCalibrated/rubric-fact-v1.1",
      }),
      data: {
        claims: calibrated,
        factAccuracy: scored.factAccuracy,
        sourceCoverage: scored.sourceCoverage,
        unsupportedRate: scored.unsupportedRate,
      },
    };
  } catch (e) {
    return failed("fact", "FACT", e instanceof Error ? e.message : String(e));
  }
}

export function analyzeVisual(art: JobArtifacts): ModuleResult {
  const t0 = Date.now();
  try {
    if (!art.visual && !art.framePaths.length) {
      return skipped("visual", "TECHNICAL", "No visual_report.json or scene frames");
    }
    const score = typeof art.visual?.visualScore === "number" && Number.isFinite(art.visual.visualScore) ? (art.visual.visualScore as number) : null;
    const passed = art.visual?.visualPassed;
    const findings: string[] = [
      `frames_on_disk=${art.framePaths.length}`,
      typeof passed === "boolean" ? `visualPassed=${passed}` : "visualPassed=unknown",
    ];
    if (typeof art.visual?.stockCount === "number" && Number.isFinite(art.visual.stockCount)) findings.push(`stockCount=${art.visual.stockCount}`);
    if (typeof art.visual?.svgCount === "number" && Number.isFinite(art.visual.svgCount)) findings.push(`svgCount=${art.visual.svgCount}`);
    if (typeof art.visual?.solidFallbackCount === "number" && Number.isFinite(art.visual.solidFallbackCount)) {
      findings.push(`solidFallbackCount=${art.visual.solidFallbackCount}`);
    }
    const failReasons = Array.isArray(art.visual?.failReasons) ? (art.visual!.failReasons as string[]) : [];
    findings.push(...failReasons.slice(0, 8).map((r) => `fail:${r}`));
    for (const fp of art.framePaths.slice(0, 6)) {
      const st = fs.statSync(fp);
      findings.push(`frame:${path.basename(fp)}:${st.size}b`);
    }
    const evidence = [
      ...(art.visual ? [path.join(art.workDir, "visual_report.json")] : []),
      ...art.framePaths.slice(0, 4),
    ];
    return {
      module: "visual",
      status: "completed",
      kind: "TECHNICAL",
      score: score ?? (art.framePaths.length ? 50 : undefined),
      summary:
        score != null
          ? `Visual score ${score}` + (passed === false ? " · FAILED gate" : passed ? " · passed" : "")
          : `${art.framePaths.length} frames on disk (no visual_report)`,
      findings,
      evidence,
      provenance: baseProv({
        status: "completed",
        confidence: art.visual ? 0.9 : 0.5,
        evidence,
        durationMs: Date.now() - t0,
        model: "visual_report|frames",
      }),
      data: {
        visualScore: score,
        visualPassed: passed,
        frames: art.framePaths.map((p) => path.basename(p)),
      },
    };
  } catch (e) {
    return failed("visual", "TECHNICAL", e instanceof Error ? e.message : String(e));
  }
}

export function analyzeAudio(art: JobArtifacts): ModuleResult {
  const t0 = Date.now();
  try {
    if (!art.audio) {
      const voice = path.join(art.workDir, "voice.mp3");
      if (!fs.existsSync(voice)) return skipped("audio", "TECHNICAL", "No audio_report.json or voice.mp3");
      return {
        module: "audio",
        status: "completed",
        kind: "TECHNICAL",
        score: 50,
        summary: "voice.mp3 present without audio_report",
        findings: [`voiceBytes=${fs.statSync(voice).size}`],
        evidence: [voice],
        provenance: baseProv({ status: "completed", confidence: 0.4, evidence: [voice], durationMs: Date.now() - t0 }),
      };
    }
    const score = typeof art.audio.audioScore === "number" && Number.isFinite(art.audio.audioScore) ? (art.audio.audioScore as number) : undefined;
    const passed = art.audio.audioPassed;
    const findings = [
      typeof passed === "boolean" ? `audioPassed=${passed}` : "audioPassed=unknown",
      typeof art.audio.voiceDurationSec === "number" && Number.isFinite(art.audio.voiceDurationSec) ? `voiceDurationSec=${art.audio.voiceDurationSec}` : "",
    ].filter(Boolean);
    const failReasons = Array.isArray(art.audio.failReasons) ? (art.audio.failReasons as string[]) : [];
    findings.push(...failReasons.slice(0, 8).map((r) => `fail:${r}`));
    const evidence = [path.join(art.workDir, "audio_report.json")];
    return {
      module: "audio",
      status: "completed",
      kind: "TECHNICAL",
      score,
      summary: score != null ? `Audio score ${score}` : "Audio report present",
      findings,
      evidence,
      provenance: baseProv({
        status: "completed",
        confidence: 0.9,
        evidence,
        durationMs: Date.now() - t0,
        model: "audio_report",
      }),
      data: { audioScore: score, audioPassed: passed },
    };
  } catch (e) {
    return failed("audio", "TECHNICAL", e instanceof Error ? e.message : String(e));
  }
}

export function analyzeSubtitle(art: JobArtifacts): ModuleResult {
  const t0 = Date.now();
  try {
    const mediaDurationSec = probeMediaDurationSec(art.mp4Path);
    const scored = analyzeSubtitlesCalibrated({
      subsPath: art.subsPath,
      workDir: art.workDir,
      mediaDurationSec,
    });
    const status = mapStatus(scored.status);
    const past = scored.issues.filter((i) => i.issue === "cue_past_media_duration");
    return {
      module: "subtitle",
      status,
      kind: "TECHNICAL",
      score: scored.score,
      summary:
        scored.score == null
          ? `Subtitle ${scored.status}`
          : past.length
            ? `Subtitle score ${scored.score} · TIMELINE FAIL cuesPastMedia=${past.length} maxOverrun=${scored.maxOverrunSec?.toFixed?.(2) ?? "?"}`
            : `Subtitle score ${scored.score} · cues=${scored.cues}`,
      findings: [
        `cues=${scored.cues}`,
        `vi=${scored.hasVietnamese}`,
        `mediaDurationSec=${mediaDurationSec ?? "FILE_NOT_FOUND_OR_UNAVAILABLE"}`,
        `lastCueEnd=${scored.lastCueEnd ?? "?"}`,
        // Prefer critical timeline issues in the head (e.g. cue_past @33.774)
        ...[...scored.issues]
          .sort((a, b) => {
            const rank = (s: string) => (s === "critical" ? 0 : s === "warning" ? 1 : 2);
            return rank(a.severity) - rank(b.severity);
          })
          .slice(0, 14)
          .map((i) => `t=${i.timestamp}:${i.issue}`),
      ],
      evidence: scored.evidence,
      warnings: scored.warnings,
      limitations: scored.limitations,
      breakdown: scored.breakdown,
      calibratedStatus: scored.status,
      analyzerVersion: ANALYZER_VERSION,
      rubricVersion: RUBRIC_VERSION,
      analyzedAt: scored.analyzedAt,
      qualityPassed: scored.status === "FAILED" ? false : scored.status === "COMPLETED" ? true : null,
      provenance: baseProv({
        status,
        confidence: scored.confidence,
        evidence: scored.evidence,
        durationMs: Date.now() - t0,
        model: "subtitleCalibrated/rubric-sub-v1.2",
      }),
      data: {
        cues: scored.cues,
        issues: scored.issues,
        hasVietnamese: scored.hasVietnamese,
        mediaDurationSec,
        lastCueEnd: scored.lastCueEnd,
        maxOverrunSec: scored.maxOverrunSec,
      },
    };
  } catch (e) {
    return failed("subtitle", "TECHNICAL", e instanceof Error ? e.message : String(e));
  }
}

async function inspectMp4FromDeep(
  deep: Awaited<ReturnType<typeof deepInspectMp4>>
): Promise<Mp4Inspection> {
  let legacyPass: boolean | undefined;
  try {
    if (deep.exists) {
      const gate = await evaluateFinalMp4Gate({
        videoPath: deep.path,
        minDurationSec: 5,
        maxDurationSec: 120,
      });
      legacyPass = gate.passed && !deep.gateFailed;
    }
  } catch {
    legacyPass = !deep.gateFailed;
  }
  return {
    path: deep.path,
    exists: deep.exists,
    bytes: deep.bytes,
    durationSec: deep.durationSec,
    width: deep.width,
    height: deep.height,
    fps: deep.fps,
    videoCodec: deep.videoCodec,
    audioCodec: deep.audioCodec,
    hasVideo: deep.hasVideo,
    hasAudio: deep.hasAudio,
    frameSamplePaths: deep.frames.map((f) => f.framePath),
    frameFindings: deep.frames.map((f) => ({
      timestamp: f.timestamp,
      framePath: f.framePath,
      visualFinding: f.visualFinding,
      severity: f.severity,
      evidence: f.evidence,
    })),
    gatePassed: legacyPass ?? !deep.gateFailed,
    failReasons: deep.failReasons,
    blackRatio: deep.blackRatio,
    silenceRatio: deep.silenceRatio,
  };
}

export async function inspectMp4(mp4Path: string, outDir: string): Promise<Mp4Inspection> {
  const deep = await deepInspectMp4(mp4Path, outDir);
  return inspectMp4FromDeep(deep);
}

export async function analyzeMp4(art: JobArtifacts, sampleDir: string): Promise<ModuleResult> {
  const t0 = Date.now();
  try {
    if (!art.mp4Path) return skipped("mp4", "TECHNICAL", "No final.mp4");
    const deep = await deepInspectMp4(art.mp4Path, sampleDir);
    const insp = await inspectMp4FromDeep(deep);
    const status = mapStatus(deep.envelope.status);
    const findings = [
      `bytes=${deep.bytes}`,
      `durationSec=${deep.durationSec ?? "?"}`,
      `codec=${deep.videoCodec}/${deep.audioCodec}`,
      `fps=${deep.fps ?? "?"}`,
      `frames=${deep.frames.length}`,
      `sampleCoverage=${deep.frames.length >= 4 ? "ok" : "low"}`,
      `blackRatio=${
        typeof deep.blackRatio === "number" && Number.isFinite(deep.blackRatio)
          ? deep.blackRatio.toFixed(2)
          : "?"
      }`,
      `gateFailed=${deep.gateFailed}`,
      `HEURISTIC:freezeEvents=${
        typeof deep.freezeEvents === "number" && Number.isFinite(deep.freezeEvents)
          ? deep.freezeEvents
          : "?"
      }`,
      `HEURISTIC:duplicatePairs=${
        typeof deep.duplicatePairs === "number" && Number.isFinite(deep.duplicatePairs)
          ? deep.duplicatePairs
          : "?"
      }`,
      `HEURISTIC:placeholderSuspects=${
        typeof deep.placeholderSuspects === "number" && Number.isFinite(deep.placeholderSuspects)
          ? deep.placeholderSuspects
          : "?"
      }`,
      ...deep.failReasons.map((r) => `fail:${r}`),
      ...deep.frames.slice(0, 10).map((f) => `t=${f.timestamp}:${f.visualFinding}`),
    ];
    return {
      module: "mp4",
      status,
      kind: "TECHNICAL",
      score: deep.envelope.score,
      summary:
        deep.envelope.score == null
          ? `MP4 ${deep.envelope.status} — no vanity default`
          : `MP4 score ${deep.envelope.score} · samples=${deep.frames.length} · gateFailed=${deep.gateFailed}`,
      findings,
      evidence: deep.envelope.evidence,
      warnings: deep.envelope.warnings,
      limitations: deep.envelope.limitations,
      breakdown: deep.envelope.breakdown,
      calibratedStatus: deep.envelope.status,
      analyzerVersion: ANALYZER_VERSION,
      rubricVersion: RUBRIC_VERSION,
      analyzedAt: deep.envelope.analyzedAt,
      qualityPassed: deep.gateFailed ? false : deep.envelope.status === "COMPLETED" ? true : null,
      provenance: baseProv({
        status,
        confidence: deep.envelope.confidence,
        evidence: deep.envelope.evidence,
        durationMs: Date.now() - t0,
        model: "mp4DeepInspect/rubric-mp4-v1.2",
      }),
      data: {
        ...insp,
        deepFailReasons: deep.failReasons,
        freezeEvents: deep.freezeEvents,
        duplicatePairs: deep.duplicatePairs,
        placeholderSuspects: deep.placeholderSuspects,
        heuristicVisualFlags: {
          freeze: "HEURISTIC",
          duplicate: "HEURISTIC",
          placeholder: "HEURISTIC",
        },
      } as unknown as Record<string, unknown>,
    };
  } catch (e) {
    return failed("mp4", "TECHNICAL", e instanceof Error ? e.message : String(e));
  }
}

export function analyzeHeuristicRetention(art: JobArtifacts): ModuleResult {
  const t0 = Date.now();
  try {
    const script = art.script || "";
    if (!script) return skipped("feedback", "HEURISTIC", "No script for retention heuristic");
    const beats = Array.isArray(art.content?.story)
      ? (art.content!.story as Array<{ role: string; text: string }>)
      : undefined;
    const sceneCount = Array.isArray((art.visual as { scenes?: unknown[] } | undefined)?.scenes)
      ? ((art.visual as { scenes: unknown[] }).scenes.length)
      : art.framePaths.length || undefined;
    const scored = retentionBreakdown({
      script,
      beats,
      language: art.language,
      sceneCount,
    });
    const status = mapStatus(scored.status);
    return {
      module: "feedback",
      status,
      kind: "HEURISTIC",
      score: scored.score,
      summary: `Heuristic retention ${scored.score ?? "null"} — NOT real watch time`,
      findings: scored.dragFactors.slice(0, 12),
      evidence: scored.evidence,
      warnings: scored.warnings,
      limitations: scored.limitations,
      breakdown: scored.breakdown,
      calibratedStatus: scored.status,
      analyzerVersion: ANALYZER_VERSION,
      rubricVersion: RUBRIC_VERSION,
      analyzedAt: scored.analyzedAt,
      qualityPassed: null,
      provenance: baseProv({
        status,
        confidence: scored.confidence,
        evidence: scored.evidence,
        durationMs: Date.now() - t0,
        model: "retentionBreakdown/rubric-ret-v1.2",
      }),
      data: {
        issues: scored.issues,
        dragFactors: scored.dragFactors,
        breakdown: scored.breakdown,
        kind: "HEURISTIC",
        notRealWatchTime: true,
      },
    };
  } catch (e) {
    return failed("feedback", "HEURISTIC", e instanceof Error ? e.message : String(e));
  }
}
