/**
 * Deep analysis modules — read real job artifacts; no fake trends/sources.
 */
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { analyzeRetention } from "../content/retentionEngine.js";
import { extractClaimsFromScript } from "../content/factCheck.js";
import { evaluateFinalMp4Gate } from "../rendering/finalMp4Gate.js";
import {
  ANALYSIS_ENGINE_VERSION,
  ANALYSIS_PROMPT_VERSION,
  type ModuleResult,
  type Mp4Inspection,
  type Provenance,
  type ScoreKind,
} from "./types.js";

const execFileAsync = promisify(execFile);

function baseProv(partial: Partial<Provenance> & { status: Provenance["status"]; confidence: number; evidence: string[] }): Provenance {
  return {
    model: partial.model || "local-heuristic",
    promptVersion: ANALYSIS_PROMPT_VERSION,
    engineVersion: ANALYSIS_ENGINE_VERSION,
    provider: partial.provider || "local",
    confidence: partial.confidence,
    evidence: partial.evidence,
    status: partial.status,
    error: partial.error,
    durationMs: partial.durationMs,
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
    const score = typeof selected?.rankScore === "number" ? Math.round(selected.rankScore) : 60;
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
      score: typeof scores?.clarity === "number" ? scores.clarity : Math.max(0, Math.min(100, 50 + Math.min(30, words / 3))),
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
      typeof selected?.strengthScore === "number"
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
      ? (art.content!.claims as Array<{ text?: string; unsupported?: boolean; kind?: string; confidence?: number; note?: string; sources?: string[] }>)
      : null;
    const claims = fromReport || extractClaimsFromScript(script);
    const unsupported = claims.filter((c) => c.unsupported);
    const findings = [
      `claims=${claims.length}`,
      `unsupported=${unsupported.length}`,
      ...unsupported.slice(0, 5).map((c) => `unsupported:${(c.text || "").slice(0, 60)}`),
    ];
    // Never invent sources — only report what claim objects carry
    for (const c of claims.slice(0, 8)) {
      const srcs = Array.isArray(c.sources) ? c.sources : [];
      if (srcs.some((s) => /^https?:\/\//i.test(String(s)) && /example\.com|fake|placeholder/i.test(String(s)))) {
        findings.push("suspicious_placeholder_source");
      }
    }
    const accuracy = (art.content?.scores as { accuracy?: number } | undefined)?.accuracy;
    const score =
      typeof accuracy === "number"
        ? accuracy
        : Math.max(0, Math.min(100, 85 - unsupported.length * 12));
    const evidence = claims.slice(0, 5).map((c) => `${c.kind || "?"}:${(c.text || "").slice(0, 40)}`);
    return {
      module: "fact",
      status: "completed",
      kind: "FACT",
      score: Math.round(score),
      summary: `${claims.length} claims · ${unsupported.length} unsupported (no invented citations)`,
      findings,
      evidence: evidence.length ? evidence : ["no_claims"],
      provenance: baseProv({
        status: "completed",
        confidence: fromReport ? 0.9 : 0.75,
        evidence,
        durationMs: Date.now() - t0,
        model: fromReport ? "content_report" : "factCheck.extractClaimsFromScript",
      }),
      data: { claimCount: claims.length, unsupportedCount: unsupported.length, claims: claims.slice(0, 12) },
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
    const score = typeof art.visual?.visualScore === "number" ? (art.visual.visualScore as number) : null;
    const passed = art.visual?.visualPassed;
    const findings: string[] = [
      `frames_on_disk=${art.framePaths.length}`,
      typeof passed === "boolean" ? `visualPassed=${passed}` : "visualPassed=unknown",
    ];
    if (typeof art.visual?.stockCount === "number") findings.push(`stockCount=${art.visual.stockCount}`);
    if (typeof art.visual?.svgCount === "number") findings.push(`svgCount=${art.visual.svgCount}`);
    if (typeof art.visual?.solidFallbackCount === "number") {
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
    const score = typeof art.audio.audioScore === "number" ? (art.audio.audioScore as number) : undefined;
    const passed = art.audio.audioPassed;
    const findings = [
      typeof passed === "boolean" ? `audioPassed=${passed}` : "audioPassed=unknown",
      typeof art.audio.voiceDurationSec === "number" ? `voiceDurationSec=${art.audio.voiceDurationSec}` : "",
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
    if (!art.subsPath) return skipped("subtitle", "TECHNICAL", "No subs.srt");
    const text = fs.readFileSync(art.subsPath, "utf8");
    const cues = (text.match(/^\d+$/gm) || []).length;
    const hasVietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(text);
    const findings = [`cues≈${cues}`, `bytes=${Buffer.byteLength(text)}`, `viChars=${hasVietnamese}`];
    if (cues === 0) findings.push("empty_or_malformed_srt");
    const evidence = [art.subsPath, `cues=${cues}`];
    const score = cues === 0 ? 10 : hasVietnamese ? 85 : 70;
    return {
      module: "subtitle",
      status: "completed",
      kind: "TECHNICAL",
      score,
      summary: `SRT cues≈${cues}` + (hasVietnamese ? " · VN glyphs present" : ""),
      findings,
      evidence,
      provenance: baseProv({
        status: "completed",
        confidence: 0.85,
        evidence,
        durationMs: Date.now() - t0,
        model: "subs.srt",
      }),
      data: { cues, hasVietnamese, excerpt: text.slice(0, 200) },
    };
  } catch (e) {
    return failed("subtitle", "TECHNICAL", e instanceof Error ? e.message : String(e));
  }
}

export async function inspectMp4(mp4Path: string, outDir: string): Promise<Mp4Inspection> {
  const inspection: Mp4Inspection = {
    path: mp4Path,
    exists: fs.existsSync(mp4Path),
    bytes: 0,
    hasVideo: false,
    hasAudio: false,
    frameSamplePaths: [],
    failReasons: [],
  };
  if (!inspection.exists) {
    inspection.failReasons.push("missing_final_mp4");
    return inspection;
  }
  inspection.bytes = fs.statSync(mp4Path).size;
  try {
    const { stdout } = await execFileAsync(getFFprobeCommand(), [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type,width,height",
      "-show_entries",
      "format=duration,size",
      "-of",
      "json",
      mp4Path,
    ]);
    const data = JSON.parse(stdout) as {
      format?: { duration?: string };
      streams?: Array<{ codec_type?: string; width?: number; height?: number }>;
    };
    inspection.durationSec = Number(data.format?.duration || 0);
    const v = data.streams?.find((s) => s.codec_type === "video");
    inspection.width = v?.width;
    inspection.height = v?.height;
    inspection.hasVideo = !!v;
    inspection.hasAudio = !!data.streams?.some((s) => s.codec_type === "audio");
  } catch (e) {
    inspection.failReasons.push(`ffprobe_failed:${e instanceof Error ? e.message.slice(0, 80) : "err"}`);
  }

  const gate = await evaluateFinalMp4Gate({ videoPath: mp4Path, minDurationSec: 5, maxDurationSec: 120 });
  inspection.gatePassed = gate.passed;
  inspection.failReasons.push(...gate.failReasons.filter((r) => !inspection.failReasons.includes(r)));

  // Sample up to 2 real frames (not fake placeholders)
  fs.mkdirSync(outDir, { recursive: true });
  const stamps = [1, Math.max(2, Math.floor((inspection.durationSec || 6) / 2))];
  for (let i = 0; i < stamps.length; i++) {
    const out = path.join(outDir, `analysis_frame_${i + 1}.jpg`);
    try {
      await execFileAsync(
        getFFmpegCommand(),
        ["-y", "-ss", String(stamps[i]), "-i", mp4Path, "-frames:v", "1", "-q:v", "3", out],
        { timeout: 30_000 }
      );
      if (fs.existsSync(out) && fs.statSync(out).size > 1000) {
        inspection.frameSamplePaths.push(out);
      }
    } catch {
      /* frame sample optional */
    }
  }
  return inspection;
}

export async function analyzeMp4(art: JobArtifacts, sampleDir: string): Promise<ModuleResult> {
  const t0 = Date.now();
  try {
    if (!art.mp4Path) return skipped("mp4", "TECHNICAL", "No final.mp4");
    const insp = await inspectMp4(art.mp4Path, sampleDir);
    const findings = [
      `bytes=${insp.bytes}`,
      `durationSec=${insp.durationSec ?? "?"}`,
      `size=${insp.width || "?"}x${insp.height || "?"}`,
      `hasVideo=${insp.hasVideo}`,
      `hasAudio=${insp.hasAudio}`,
      `framesSampled=${insp.frameSamplePaths.length}`,
      `gatePassed=${insp.gatePassed}`,
      ...insp.failReasons.map((r) => `fail:${r}`),
    ];
    const evidence = [art.mp4Path, ...insp.frameSamplePaths];
    let score = insp.gatePassed ? 90 : 40;
    if (insp.bytes < 50_000) score = Math.min(score, 15);
    if (!insp.hasAudio) score = Math.min(score, 30);
    return {
      module: "mp4",
      status: "completed",
      kind: "TECHNICAL",
      score,
      summary: `MP4 ${insp.bytes} bytes · ${insp.durationSec?.toFixed?.(1) ?? "?"}s · gate ${insp.gatePassed ? "pass" : "fail"}`,
      findings,
      evidence,
      provenance: baseProv({
        status: "completed",
        confidence: 0.95,
        evidence,
        durationMs: Date.now() - t0,
        model: "ffprobe+ffmpeg+finalMp4Gate",
      }),
      data: insp as unknown as Record<string, unknown>,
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
    const retention = analyzeRetention({
      script,
      beats: beats as never,
      language: art.language,
    });
    const warn = retention.issues.filter((i) => i.severity === "warning").length;
    const score = Math.max(0, Math.min(100, 75 - warn * 12));
    const findings = retention.issues.slice(0, 10).map((i) => `${i.kind}:${i.detail.slice(0, 60)}`);
    const evidence = [`heuristic_warnings=${warn}`, "retentionEngine — NOT predicted watch time"];
    return {
      module: "feedback",
      status: "completed",
      kind: "HEURISTIC",
      score,
      summary: `Heuristic retention ${score} (${warn} warnings) — not real watch data`,
      findings,
      evidence,
      provenance: baseProv({
        status: "completed",
        confidence: 0.55,
        evidence,
        durationMs: Date.now() - t0,
        model: "retentionEngine",
      }),
      data: { issues: retention.issues, visualChangeCues: retention.visualChangeCues },
    };
  } catch (e) {
    return failed("feedback", "HEURISTIC", e instanceof Error ? e.message : String(e));
  }
}
