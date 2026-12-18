/**
 * M8.11 — Unified Content Verification Module
 *
 * Consolidates all content verification layers into a single deterministic interface:
 *  1. Scientific Fact Check (Skill 12 rules: physical impossibility, sign consistency, claims presence)
 *  2. Vietnamese Subtitle Localization QA (compound word boundary audit via videoLocalization)
 *  3. Visual Frame QA (opening black frame, scene diversity, intra-scene motion)
 *  4. Grok Vision QA (multimodal frame + subtitle findings)
 *
 * Any High severity issue across any layer produces status="BLOCKED" and sets
 * shouldAutoPublishToTikTok=false.
 */
import fs from "node:fs";
import { auditVietnameseSubtitleCues } from "../m89/videoLocalization.js";
import type { M811VisualFrameQaResult } from "./visualFrameQa.js";
import type { M811GrokVisionQaResult } from "./grokVisionQa.js";

export type UnifiedVerificationLayer =
  | "scientific_fact_check"
  | "subtitle_localization"
  | "visual_frame_qa"
  | "grok_vision_qa"
  | "audio_truthfulness"
  | "subtitle_timing"
  | "duration_match"
  | "artifact_presence"
  | "m88_quality_gate";

export type UnifiedVerificationSeverity = "High" | "Medium" | "Low";

export interface UnifiedVerificationIssue {
  layer: UnifiedVerificationLayer;
  severity: UnifiedVerificationSeverity;
  message: string;
  autoRepairable: boolean;
}

export interface UnifiedVerificationReport {
  status: "PASS" | "WARN" | "BLOCKED";
  shouldAutoPublishToTikTok: boolean;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  layersRun: string[];
  issues: UnifiedVerificationIssue[];
  summary: string;
  checkedAt: string;
}

export type StatPillInput = string | { label?: string; value: string };

export interface ScientificFactCheckInput {
  topic: string;
  domain?: string;
  narrationTexts?: ReadonlyArray<string>;
  statPills?: ReadonlyArray<StatPillInput>;
  claims?: ReadonlyArray<string>;
}

export interface UnifiedContentVerificationInput {
  topic: string;
  domain?: string;
  subtitleCues?: ReadonlyArray<{ text: string }>;
  narrationTexts?: ReadonlyArray<string>;
  statPills?: ReadonlyArray<StatPillInput>;
  claims?: ReadonlyArray<string>;
  visualFrameQa?: M811VisualFrameQaResult | null;
  mp4DeepInspect?: {
    freezeEvents?: number;
    duplicatePairs?: number;
    durationSec?: number;
    sampledFrameCount?: number;
    blackSeconds?: number[];
    freezeSegments?: Array<{ startSec: number; endSec: number; durationSec: number }>;
    longestFreezeSec?: number;
    frozenRatio?: number;
  } | null;
  grokVisionQa?: M811GrokVisionQaResult | null;
  /** Truthful audio-mode reporting from M8.9/M8.11. */
  audio?: {
    requestedAudioMode?: string;
    actualAudioMode?: string;
    voiceUsed?: boolean;
    voiceAvailable?: boolean;
    musicAvailable?: boolean;
    narrationTracks?: number;
    musicTracks?: number;
    fallbackReason?: string | null;
    audioStatus?: string;
  };
  /** Real SRT timing audit against the rendered MP4 duration. */
  subtitleTiming?: {
    cueCount: number;
    malformedCues: number;
    emptyCues: number;
    lastCueEndSec: number;
    expectedDurationSec: number;
    actualDurationSec: number;
    cuesPastDuration: boolean;
  };
  /** Duration of the rendered MP4, when known independently of expected duration. */
  durationSec?: number;
  expectedDurationSec?: number;
  /** Expected artifact paths; missing/empty files become blocking issues. */
  expectedArtifacts?: ReadonlyArray<{ path: string; required?: boolean }>;
  /** M8.8 report when available; its critical issues must also block M8.11 release. */
  m88QualityReport?: {
    criticalIssues?: ReadonlyArray<unknown>;
    warnings?: ReadonlyArray<unknown>;
    releaseGate?: { decision?: string };
  } | null;
}

function normalizeStatPillText(pill: StatPillInput): string {
  if (typeof pill === "string") return pill.trim();
  const label = pill.label?.trim();
  const value = pill.value.trim();
  return label ? `${label}: ${value}` : value;
}

/**
 * Returns true if the minus sign at `matchIndex` is actually a range separator
 * between two numbers (e.g. "10 - 20 K" or "100-200 °C").
 */
function isPrecededByNumericRange(text: string, matchIndex: number): boolean {
  const before = text.slice(0, matchIndex).trimEnd();
  return /\d$/.test(before);
}

function parseLocalizedNumber(raw: string): number {
  const cleaned = raw.replace(/\s+/g, "").replace(",", ".");
  return Number(cleaned);
}

interface ExtractedSignedNumber {
  sign: "+" | "-";
  magnitude: number;
  unitKey: string;
  raw: string;
}

function normalizeUnitKey(rawUnit: string): string {
  const u = rawUnit.trim().toLowerCase();
  if (!u) return "";
  if (/triệu|trieu|million/.test(u) && /c|độ|do/.test(u)) return "million_c";
  if (/triệu|trieu|million/.test(u) && /k/.test(u)) return "million_k";
  if (/triệu|trieu|million/.test(u)) return "million";
  if (/tỷ|ty|billion/.test(u)) return "billion";
  if (/°\s*c|độ\s*c|do\s*c/.test(u)) return "deg_c";
  if (/^k$|kelvin/.test(u)) return "kelvin";
  if (/mv|milivôn|milivon|millivolt/.test(u)) return "mv";
  if (/^%$|phần trăm|phan tram/.test(u)) return "pct";
  if (/km\/s|km mỗi giây/.test(u)) return "km_s";
  if (/m\/s\^?2/.test(u)) return "m_s2";
  if (/m\/s|mét mỗi giây/.test(u)) return "m_s";
  return u;
}

function extractSignedNumbers(text: string): ExtractedSignedNumber[] {
  const results: ExtractedSignedNumber[] = [];
  const unitPattern =
    "(?:(?:triệu|tỷ|ty|million|billion)\\s*(?:độ\\s*)?°?\\s*[CK]|(?:triệu|tỷ|ty|million|billion)|(?:độ\\s*)?°\\s*C|kelvin|K|mV|milivôn|millivolt|km\\/s|m\\/s\\^?2|m\\/s|%)";

  // Match signed/unsigned numbers with units, including Vietnamese verbal signs ("âm 70 milivôn", "dương 40 milivôn")
  const numericRe = new RegExp(
    `(?:(?<![\\p{L}\\p{N}])(âm|dương)\\s+|([+\\-−])\\s*)?(\\d+(?:[.,]\\d+)?)\\s*(${unitPattern})(?=$|[^\\p{L}\\p{N}])`,
    "giu"
  );
  for (const m of text.matchAll(numericRe)) {
    const idx = m.index ?? 0;
    const verbalSign = m[1]?.toLowerCase();
    const symbolSign = m[2];
    const numStr = m[3]!;
    const unitStr = m[4]!;
    if ((symbolSign === "-" || symbolSign === "−") && isPrecededByNumericRange(text, idx)) {
      continue;
    }
    const magnitude = parseLocalizedNumber(numStr);
    if (!Number.isFinite(magnitude) || magnitude === 0) continue;
    const sign: "+" | "-" =
      verbalSign === "âm" || symbolSign === "-" || symbolSign === "−" ? "-" : "+";
    results.push({
      sign,
      magnitude,
      unitKey: normalizeUnitKey(unitStr),
      raw: m[0].trim(),
    });
  }

  return results;
}

const PROBABILITY_OR_COMPOSITION_RE =
  /(?:xác\s*suất|xac\s*suat|probability|chiếm|chiem|thành\s*phần|thanh\s*phan|composition|hiệu\s*suất|hieu\s*suat|efficiency|chính\s*xác|chinh\s*xac|accuracy|tỷ\s*lệ|tỉ\s*lệ|ty\s*le|ti\s*le|nồng\s*độ|nong\s*do|độ\s*tinh\s*khiết|purity)/i;

const RELATIVE_GROWTH_RE =
  /(?:tăng|tang|gấp|gap|increase|growth|faster|nhanh\s*hơn|mạnh\s*hơn|cao\s*hơn|lớn\s*hơn|nhiều\s*hơn|vượt|speedup)/i;

const ELECTROLYSIS_CONTEXT_RE =
  /(?:điện\s*phân|dien\s*phan|electrolysis|tách\s*nước|tach\s*nuoc|water\s*splitting|catot|anot|cathode|anode|bán\s*phản\s*ứng|half[\s-]*reaction|(?<![\p{L}])\d*\s*e\s*[-−⁻](?![\p{L}\p{N}]))/iu;
const OH_ION_RE = /(?<![\p{L}\p{N}])(?:\d+\s*)?OH\s*[-−⁻](?![\p{L}\p{N}])/u;
const H_ION_RE = /(?<![\p{L}\p{N}])(?:\d+\s*)?H\s*[+⁺](?![\p{L}\p{N}])/u;
const NEUTRAL_WATER_BALANCE_RE =
  /(?:(?:\d*\s*)?H\s*[+⁺]\s*\+\s*(?:\d*\s*)?OH\s*[-−⁻]|(?:\d*\s*)?OH\s*[-−⁻]\s*\+\s*(?:\d*\s*)?H\s*[+⁺])\s*(?:->|→|⇌|=)\s*(?:\d*\s*)?H[2₂]O|neutral\s+water\s+balance|cân\s*bằng\s*nước\s*trung\s*tính|trung\s*hòa\s*(?:tạo\s*)?(?:nước|H[2₂]O)/iu;

/**
 * Skill 12 — Scientific Fact Check layer.
 * Checks physically impossible values, contradictory signs between statPills and narration,
 * and empty/missing scientific claims.
 */
export function runScientificFactCheck(
  input: ScientificFactCheckInput
): UnifiedVerificationIssue[] {
  const issues: UnifiedVerificationIssue[] = [];
  const seen = new Set<string>();

  const pushIssue = (
    severity: UnifiedVerificationSeverity,
    message: string,
    autoRepairable = false
  ): void => {
    const key = `${severity}::${message}`;
    if (seen.has(key)) return;
    seen.add(key);
    issues.push({
      layer: "scientific_fact_check",
      severity,
      message,
      autoRepairable,
    });
  };

  const pillTexts = (input.statPills ?? []).map(normalizeStatPillText).filter(Boolean);
  const narrationTexts = (input.narrationTexts ?? []).map((t) => String(t ?? "").trim()).filter(Boolean);
  const claimTexts = (input.claims ?? []).map((c) => String(c ?? "").trim()).filter(Boolean);

  // 1. Check empty / missing scientific claims
  if (claimTexts.length === 0) {
    pushIssue(
      "Medium",
      `Missing or empty scientific claims for topic "${input.topic || "unknown"}"`,
      false
    );
  }

  const allSegments: Array<{ source: string; text: string }> = [
    ...pillTexts.map((text, idx) => ({ source: `statPill[${idx}]`, text })),
    ...narrationTexts.map((text, idx) => ({ source: `narration[${idx}]`, text })),
    ...claimTexts.map((text, idx) => ({ source: `claim[${idx}]`, text })),
  ];

  // 2. Check physically impossible values across all text segments
  const negKelvinRe = /([-−]\s*\d+(?:[.,]\d+)?)\s*(?:K|kelvin)(?=$|[^\p{L}\p{N}])/giu;
  const negMillionTempRe =
    /([-−]\s*\d+(?:[.,]\d+)?)\s*(?:triệu|tỷ|ty|million|billion)\s*(?:độ\s*)?°?\s*[CK](?=$|[^\p{L}\p{N}])/giu;
  const negCelsiusRe = /([-−]\s*\d+(?:[.,]\d+)?)\s*(?:độ\s*)?°\s*C(?=$|[^\p{L}\p{N}])/giu;
  const pctRe = /(\d+(?:[.,]\d+)?)\s*%/g;

  for (const seg of allSegments) {
    // 2a. Negative Kelvin (below absolute zero 0 K)
    for (const m of seg.text.matchAll(negKelvinRe)) {
      const idx = m.index ?? 0;
      if (isPrecededByNumericRange(seg.text, idx)) continue;
      const val = Math.abs(parseLocalizedNumber(m[1]!.replace(/[-−]/g, "")));
      if (Number.isFinite(val) && val > 0) {
        pushIssue(
          "High",
          `Physically impossible negative Kelvin temperature "${m[0].trim()}" in ${seg.source}`,
          false
        );
      }
    }

    // 2b. Negative million/billion degree temperature (e.g. "-150 TRIỆU °C")
    for (const m of seg.text.matchAll(negMillionTempRe)) {
      const idx = m.index ?? 0;
      if (isPrecededByNumericRange(seg.text, idx)) continue;
      const val = Math.abs(parseLocalizedNumber(m[1]!.replace(/[-−]/g, "")));
      if (Number.isFinite(val) && val > 0) {
        pushIssue(
          "High",
          `Physically impossible negative extreme temperature "${m[0].trim()}" in ${seg.source}`,
          false
        );
      }
    }

    // 2c. Celsius temperature below absolute zero (-273.15 °C)
    for (const m of seg.text.matchAll(negCelsiusRe)) {
      const idx = m.index ?? 0;
      if (isPrecededByNumericRange(seg.text, idx)) continue;
      const val = Math.abs(parseLocalizedNumber(m[1]!.replace(/[-−]/g, "")));
      if (Number.isFinite(val) && val > 273.15) {
        pushIssue(
          "High",
          `Physically impossible Celsius temperature below absolute zero ("${m[0].trim()}") in ${seg.source}`,
          false
        );
      }
    }

    // 2d. Percentages > 100% for probability, composition, efficiency, or accuracy
    for (const m of seg.text.matchAll(pctRe)) {
      const pctVal = parseLocalizedNumber(m[1]!);
      if (!Number.isFinite(pctVal) || pctVal <= 100) continue;
      const idx = m.index ?? 0;
      const windowStart = Math.max(0, idx - 60);
      const windowEnd = Math.min(seg.text.length, idx + m[0].length + 40);
      const contextWindow = seg.text.slice(windowStart, windowEnd);
      if (
        PROBABILITY_OR_COMPOSITION_RE.test(contextWindow) &&
        !RELATIVE_GROWTH_RE.test(contextWindow)
      ) {
        pushIssue(
          "High",
          `Invalid percentage "${m[0]}" (> 100%) for probability/composition/efficiency in ${seg.source}`,
          false
        );
      }
    }
  }

  // 3. Contradictory signs between statPills and narrationTexts for the same number
  if (pillTexts.length > 0 && narrationTexts.length > 0) {
    const pillNums = pillTexts.flatMap(extractSignedNumbers);
    const narrationNums = narrationTexts.flatMap(extractSignedNumbers);

    for (const p of pillNums) {
      for (const n of narrationNums) {
        if (p.magnitude !== n.magnitude) continue;
        if (p.sign === n.sign) continue;
        const unitsCompatible =
          (p.unitKey !== "" && p.unitKey === n.unitKey) ||
          (p.unitKey === "million_c" && n.unitKey === "million") ||
          (p.unitKey === "million" && n.unitKey === "million_c") ||
          (p.unitKey === "" && n.unitKey !== "" && p.magnitude >= 10) ||
          (n.unitKey === "" && p.unitKey !== "" && p.magnitude >= 10);
        if (unitsCompatible) {
          pushIssue(
            "High",
            `Contradictory sign between statPill ("${p.raw}") and narration ("${n.raw}") for magnitude ${p.magnitude}`,
            false
          );
        }
      }
    }
  }

  // 4. Mixed alkaline (OH-) and acidic (H+) electrolysis half-reactions without neutral water balance
  const contentText = allSegments.map((s) => s.text).join("\n");
  const contextText = `${input.topic ?? ""}\n${contentText}`;
  if (
    ELECTROLYSIS_CONTEXT_RE.test(contextText) &&
    OH_ION_RE.test(contentText) &&
    H_ION_RE.test(contentText) &&
    !NEUTRAL_WATER_BALANCE_RE.test(contentText)
  ) {
    pushIssue(
      "High",
      "Mixed alkaline (OH-) and acidic (H+) electrolysis half-reactions detected without neutral water balance (H+ + OH- -> H2O)",
      false
    );
  }

  return issues;
}

/**
 * Runs all M8.11 content verification layers and returns a single unified report.
 * Sets status="BLOCKED" and shouldAutoPublishToTikTok=false if any High issue is found.
 */
export function runUnifiedContentVerification(
  input: UnifiedContentVerificationInput
): UnifiedVerificationReport {
  const checkedAt = new Date().toISOString();
  const layersRun: string[] = [];
  const issues: UnifiedVerificationIssue[] = [];

  // Layer 1: Scientific Fact Check (Skill 12)
  layersRun.push("scientific_fact_check");
  const factIssues = runScientificFactCheck({
    topic: input.topic,
    domain: input.domain,
    narrationTexts: input.narrationTexts,
    statPills: input.statPills,
    claims: input.claims,
  });
  issues.push(...factIssues);

  // Layer 2: Vietnamese Subtitle Localization QA
  if (input.subtitleCues !== undefined) {
    layersRun.push("subtitle_localization");
    const audit = auditVietnameseSubtitleCues(input.subtitleCues);
    for (const pair of audit.splitPairs) {
      issues.push({
        layer: "subtitle_localization",
        severity: "High",
        message: `Split Vietnamese compound across subtitle cues: "${pair}"`,
        autoRepairable: true,
      });
    }
  }

  // Layer 3: Visual Frame QA (and/or mp4DeepInspect freeze/duplicate check)
  if (input.visualFrameQa || input.mp4DeepInspect) {
    layersRun.push("visual_frame_qa");
    if (input.visualFrameQa) {
      const vqa = input.visualFrameQa;
      let recordedSpecific = false;
      if (vqa.openingNotBlack === false) {
        recordedSpecific = true;
        issues.push({
          layer: "visual_frame_qa",
          severity: "High",
          message: `Visual Frame QA: Opening frame at 0.0s is too dark/black (luma=${vqa.openingLuma})`,
          autoRepairable: false,
        });
      }
      if (vqa.scenesVisuallyDistinct === false) {
        recordedSpecific = true;
        issues.push({
          layer: "visual_frame_qa",
          severity: "High",
          message: `Visual Frame QA: Consecutive scenes look visually identical (avgSceneDelta=${vqa.avgSceneDelta})`,
          autoRepairable: false,
        });
      }
      if (vqa.motionDetected === false) {
        recordedSpecific = true;
        issues.push({
          layer: "visual_frame_qa",
          severity: "Medium",
          message: `Visual Frame QA: Low intra-scene motion detected (motionDelta=${vqa.motionDelta})`,
          autoRepairable: false,
        });
      }
      if (vqa.layoutQa && vqa.layoutQa.truncatedCount > 0) {
        recordedSpecific = true;
        const samples = (vqa.layoutQa.truncatedSamples ?? []).slice(0, 5).join(" | ");
        issues.push({
          layer: "visual_frame_qa",
          severity: "Medium",
          message: `Visual Frame QA: Render-time text truncation detected /* SINGULARITY_FREE_LOCAL_QA_LAYOUT */ (${vqa.layoutQa.truncatedCount}): ${samples || "(no samples)"}`,
          autoRepairable: false,
        });
      }
      if (!recordedSpecific && vqa.status === "WARN" && vqa.warnings.length > 0) {
        for (const w of vqa.warnings) {
          issues.push({
            layer: "visual_frame_qa",
            severity: "Medium",
            message: w,
            autoRepairable: false,
          });
        }
      }
    }
    if (input.mp4DeepInspect) {
      const di = input.mp4DeepInspect;
      const freezeEvents = di.freezeEvents ?? 0;
      const duplicatePairs = di.duplicatePairs ?? 0;
      const mediaDurationSec = di.durationSec ?? 0;
      // QA 1 frame/giây: chặn theo độ dài đoạn đứng hình + tỉ lệ đóng
      // băng + giây đen, không đếm cặp duplicate thô (video board tĩnh
      // có chuyển động nhỏ không fail oan). Report cũ thiếu field mới
      // thì fallback ngân sách đếm theo thời lượng như trước.
      const has1Fps = typeof di.sampledFrameCount === "number" && di.sampledFrameCount > 0;
      const longestFreeze = di.longestFreezeSec ?? 0;
      const frozenRatio = di.frozenRatio ?? 0;
      const blackMid = (di.blackSeconds ?? []).filter(
        (t) => t > 1 && t < Math.max(2, mediaDurationSec - 1));
      const freezeBlocking = has1Fps
        ? longestFreeze >= 5 || frozenRatio >= 0.25
        : freezeEvents >= Math.max(6, Math.ceil(mediaDurationSec / 7));
      const duplicateBlocking = has1Fps
        ? frozenRatio >= 0.25
        : duplicatePairs >= Math.max(7, Math.ceil(mediaDurationSec / 7));
      const blackBlocking = blackMid.length >= Math.max(3, Math.ceil(mediaDurationSec * 0.1));
      if (freezeEvents > 0 || duplicatePairs > 0 || blackMid.length > 0) {
        issues.push({
          layer: "visual_frame_qa",
          severity: freezeBlocking || duplicateBlocking || blackBlocking ? "High" : "Medium",
          message:
            `MP4 deep inspect 1 frame/giây: sampled=${di.sampledFrameCount ?? "?"} freezeEvents=${freezeEvents}, duplicatePairs=${duplicatePairs} ` +
            `longestFreeze=${longestFreeze}s frozenRatio=${frozenRatio} ` +
            `blackSeconds=${blackMid.join(",") || "0"}` +
            (freezeBlocking || duplicateBlocking || blackBlocking
              ? " (blocking release gate)"
              : " (below blocking threshold; repair/recommended)"),
          autoRepairable: false,
        });
      }
    }
  }

  // Layer 4: Grok Vision QA
  if (input.grokVisionQa) {
    layersRun.push("grok_vision_qa");
    const gqa = input.grokVisionQa;
    for (const f of gqa.findings) {
      const loc = f.location ? ` (${f.location})` : "";
      issues.push({
        layer: "grok_vision_qa",
        severity: f.severity,
        message: `[${f.category}]${loc} ${f.finding}`,
        autoRepairable: f.category === "subtitle" || f.category === "localization",
      });
    }
    if (gqa.status === "BLOCKED" && gqa.findings.every((f) => f.severity !== "High")) {
      issues.push({
        layer: "grok_vision_qa",
        severity: "High",
        message: gqa.reviewerSummary || "Grok Vision QA returned BLOCKED status",
        autoRepairable: false,
      });
    }
  }

  // Layer 5: Audio truthfulness, subtitle timing, duration/artifact presence, M8.8 critical gate
  if (input.audio || input.subtitleTiming || input.expectedArtifacts || input.m88QualityReport) {
    layersRun.push("media_release_gate");
  }

  if (input.audio) {
    const requested = input.audio.requestedAudioMode;
        const actual = input.audio.actualAudioMode;
    if (requested === "voice_only" && actual !== "voice_only") {
      issues.push({
        layer: "audio_truthfulness",
        severity: "High",
        message: `Audio mode mismatch: requested VOICE_ONLY but actual mode was ${actual ?? "unknown"} with voiceUsed=${Boolean(input.audio.voiceUsed)}`,
        autoRepairable: false,
      });
    }
    if (requested === "voice_and_music" && actual === "music_only" && input.audio.voiceUsed !== true) {
      issues.push({
        layer: "audio_truthfulness",
        severity: "Medium",
        message: `Voice-and-music requested but render fell back to music_only (${input.audio.fallbackReason ?? "no narration track"}); actual mode is music_only`,
        autoRepairable: false,
      });
    }
    if ((requested === "voice_only" || requested === "voice_and_music") && input.audio.narrationTracks === 0) {
          issues.push({
            layer: "audio_truthfulness",
            severity: requested === "voice_only" ? "High" : "Medium",
            message: `Missing narration: voice mode requested but narrationTracks=0 (${requested})${requested === "voice_and_music" && actual === "music_only" ? "; degraded to music_only" : ""}`,
            autoRepairable: false,
          });
        }
    if (requested === "music_only" && input.audio.musicAvailable === false) {
      issues.push({
        layer: "audio_truthfulness",
        severity: "High",
        message: "Missing music bed: music_only requested but musicAvailable=false",
        autoRepairable: false,
      });
    }
    if (input.audio.fallbackReason && requested === "voice_only") {
      issues.push({
        layer: "audio_truthfulness",
        severity: "High",
        message: `Audio mode degradation: VOICE_ONLY could not be satisfied (${input.audio.fallbackReason})`,
        autoRepairable: false,
      });
    }
  }

  if (input.subtitleTiming) {
    const st = input.subtitleTiming;
    if (st.malformedCues > 0 || st.emptyCues > 0 || st.cueCount === 0 || st.cuesPastDuration) {
      issues.push({
        layer: "subtitle_timing",
        severity: "High",
        message: `Invalid subtitle timing: cues=${st.cueCount}, malformed=${st.malformedCues}, empty=${st.emptyCues}, lastEnd=${st.lastCueEndSec}s, media=${st.actualDurationSec}s, pastDuration=${st.cuesPastDuration}`,
        autoRepairable: false,
      });
    }
  }

  const actualDuration = input.durationSec ?? input.subtitleTiming?.actualDurationSec;
  const expectedDuration = input.expectedDurationSec ?? input.subtitleTiming?.expectedDurationSec;
  if (
    expectedDuration !== undefined &&
    actualDuration !== undefined &&
    Number.isFinite(actualDuration) &&
    Math.abs(actualDuration - expectedDuration) > 1.5
  ) {
    issues.push({
      layer: "duration_match",
      severity: "High",
      message: `Duration mismatch: expected ${expectedDuration}s, rendered ${actualDuration}s`,
      autoRepairable: false,
    });
  }

  if (input.expectedArtifacts && input.expectedArtifacts.length > 0) {
    for (const artifact of input.expectedArtifacts) {
      if (artifact.required === false) continue;
      try {
        const stat = fs.existsSync(artifact.path) ? fs.statSync(artifact.path) : null;
        if (!stat || stat.size <= 0) {
          issues.push({
            layer: "artifact_presence",
            severity: "High",
            message: `Missing expected artifact: ${artifact.path}`,
            autoRepairable: false,
          });
        }
      } catch {
        issues.push({
          layer: "artifact_presence",
          severity: "High",
          message: `Unreadable expected artifact: ${artifact.path}`,
          autoRepairable: false,
        });
      }
    }
  }

  if (input.m88QualityReport) {
    const report = input.m88QualityReport;
    if (report.releaseGate?.decision === "BLOCKED" || (report.criticalIssues?.length ?? 0) > 0) {
      issues.push({
        layer: "m88_quality_gate",
        severity: "High",
        message: `M8.8 critical gate is not APPROVED (decision=${report.releaseGate?.decision ?? "unknown"}, criticalIssues=${report.criticalIssues?.length ?? 0})`,
        autoRepairable: false,
      });
    }
  }

  const highCount = issues.filter((i) => i.severity === "High").length;
  const mediumCount = issues.filter((i) => i.severity === "Medium").length;
  const lowCount = issues.filter((i) => i.severity === "Low").length;

  const status: UnifiedVerificationReport["status"] =
    highCount > 0 ? "BLOCKED" : mediumCount > 0 || lowCount > 0 ? "WARN" : "PASS";
  const shouldAutoPublishToTikTok = highCount === 0;

  const summary =
    status === "PASS"
      ? `Unified verification PASS (${layersRun.length} layers run, 0 issues). Auto-publish allowed.`
      : status === "WARN"
        ? `Unified verification WARN (${layersRun.length} layers run: 0 High, ${mediumCount} Medium, ${lowCount} Low). Auto-publish allowed with warnings.`
        : `Unified verification BLOCKED (${layersRun.length} layers run: ${highCount} High, ${mediumCount} Medium, ${lowCount} Low). TikTok auto-publish blocked.`;

  return {
    status,
    shouldAutoPublishToTikTok,
    highCount,
    mediumCount,
    lowCount,
    layersRun,
    issues,
    summary,
    checkedAt,
  };
}
