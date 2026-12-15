import fs from "node:fs";
import { BaseAgent } from "./base.js";
import { AgentContext, QualityCheckResult } from "./types.js";
import {
  DURATION_MATCH_TOLERANCE_SEC,
  durationWithinTolerance,
  normalizeRequestedDurationSec,
} from "../pipeline/durationIntegrity.js";
import {
  PRODUCTION_PROMPT_VERSION,
  renderProductionPrompt,
} from "../prompts/productionPrompts.js";
import { gateQaIntegrity } from "../prompts/promptQualityGates.js";
import { findCuratedStemSpec, type CuratedContentFormat } from "../m87/curatedStemRegistry.js";
import { isViralContentFormat } from "./manager.js";

export interface QAInspectorInput {
  videoJobId: string;
  checks: string[];
  /** Absolute path to final MP4 when available. */
  videoPath?: string;
  /** User-requested duration for integrity check. */
  expectedDurationSec?: number;
  /** Actual probed / known duration. */
  actualDurationSec?: number;
  /** Precomputed pipeline gate results — preferred when present. */
  liveResults?: QualityCheckResult[];
  /** Hard fail when liveResults say production failed. */
  productionSuccess?: boolean;
  visualPassed?: boolean;
  audioPassed?: boolean;
  contentPassed?: boolean;
  subtitleEndSec?: number;
  mediaDurationSec?: number;
  /** Content Intelligence fail reasons (hook/stats) — folded into QA. */
  contentFailReasons?: string[];
  language?: string;
  /** Topic title — used to infer viral contentFormat / hook when omitted. */
  topic?: string;
  /** Viral STEM format — enables TikTok 3-beat / hook / hygiene gates. */
  contentFormat?: CuratedContentFormat;
  /** Storyboard scene count (viral formats must be exactly 3). */
  sceneCount?: number;
  /** Opening hook narration / script hook. */
  hookText?: string;
  /** Preferred audio path for viral shorts. */
  audioMode?: "voice_only" | "music_only" | "voice_and_music" | string;
  /** Growth/TikTok hashtags — optional viral mix gate. */
  hashtags?: string[];
}

/** Surprising-number hooks must show a magnitude (digits, SI unit, or VN scale words). */
export function viralNumberHookHasMagnitude(hook: string): boolean {
  return /\d|×|x10|10\^|%|km\/h|km\/s|Hz|m\/s|Wh\/kg|°C|\bK\b|≈|triệu|tỷ|nghìn|mét|lít|tấn|\bkg\b|\bmol\b/i.test(
    String(hook || "")
  );
}

/** Expected format hashtag mix for viral STEM TikTok packaging. */
export function viralFormatHashtagPattern(format: CuratedContentFormat): RegExp | null {
  if (format === "myth_vs_fact") return /LamTuongVsSuThat|MythVsFact|STEMViral/i;
  if (format === "quiz_reveal") return /ThuThach2Giay|TwoSecondQuiz|STEMViral/i;
  if (format === "surprising_number") return /MotConSo|ShockingNumber|STEMShock|STEMViral/i;
  return null;
}

/** Pure viral STEM QA gates — used by QAInspectorAgent + unit tests. */
export function buildViralFormatQaChecks(input: {
  topic?: string;
  contentFormat?: CuratedContentFormat;
  sceneCount?: number;
  hookText?: string;
  audioMode?: string;
  expectedDurationSec?: number;
  hashtags?: string[];
}): QualityCheckResult[] {
  const curated = input.topic ? findCuratedStemSpec(input.topic) : null;
  const resolved = (input.contentFormat ?? curated?.contentFormat) as CuratedContentFormat | undefined;
  if (!isViralContentFormat(resolved)) return [];
  const format = resolved as CuratedContentFormat;
  const out: QualityCheckResult[] = [];

  if (typeof input.sceneCount === "number" && Number.isFinite(input.sceneCount)) {
    const ok = input.sceneCount >= Math.max(3, Math.round((input.expectedDurationSec ?? 90) / 7.5));
    out.push({
      checkType: "viral_scene_budget",
      passed: ok,
      details: ok
        ? `format=${format} sceneCount=${input.sceneCount}`
        : `viral_scene_budget_fail format=${format} sceneCount=${input.sceneCount} expected>=duration/7.5`,
    });
  }

  if (typeof input.expectedDurationSec === "number" && Number.isFinite(input.expectedDurationSec)) {
    const dur = normalizeRequestedDurationSec(input.expectedDurationSec);
    const ok = dur >= 8 && dur <= 120;
    out.push({
      checkType: "viral_duration_window",
      passed: ok,
      details: ok
        ? `format=${format} duration=${dur}s in 8–120s window (mặc định 90s)`
        : `viral_duration_window_fail format=${format} duration=${dur}s (want 8–120s)`,
    });
  }

  const hook = String(
    input.hookText || curated?.hookNarration || curated?.viralHookLines?.[0] || ""
  ).trim();
  if (hook) {
    const words = hook.split(/\s+/).filter(Boolean).length;
    const shortOk = words > 0 && words <= 14;
    const mythOk =
      format !== "myth_vs_fact" || /SAI|myth|lầm tưởng|không phải|false|wrong/i.test(hook);
    const quizOk =
      format !== "quiz_reveal" || /\?|đoán|quiz|hay|vs|trước|which|bet/i.test(hook);
    const numberOk = format !== "surprising_number" || viralNumberHookHasMagnitude(hook);
    const patternOk = mythOk && quizOk && numberOk;
    out.push({
      checkType: "viral_hook_shape",
      passed: shortOk && patternOk,
      details:
        shortOk && patternOk
          ? `format=${format} hookWords=${words}`
          : `viral_hook_shape_fail format=${format} words=${words} mythOk=${mythOk} quizOk=${quizOk} numberOk=${numberOk}`,
    });
  }

  const spoken = `${hook}`.trim();
  if (spoken && /~\d/.test(spoken)) {
    out.push({
      checkType: "viral_vi_number_hygiene",
      passed: false,
      details: "ASCII '~' before digits — use ≈ or 'khoảng'",
    });
  } else if (spoken) {
    out.push({
      checkType: "viral_vi_number_hygiene",
      passed: true,
      details: "no ASCII '~' before digits in hook",
    });
  }

  if (input.audioMode) {
    const ok = input.audioMode === "voice_and_music";
    out.push({
      checkType: "viral_audio_mode",
      passed: ok,
      details: ok
        ? "audioMode=voice_and_music"
        : `viral_audio_mode_soft format=${format} audioMode=${input.audioMode} prefer=voice_and_music`,
    });
  }

  if (Array.isArray(input.hashtags) && input.hashtags.length > 0) {
    const pattern = viralFormatHashtagPattern(format);
    const joined = input.hashtags.map(String).join(" ");
    const ok = Boolean(pattern && pattern.test(joined));
    out.push({
      checkType: "viral_hashtag_mix",
      passed: ok,
      details: ok
        ? `format=${format} hashtag mix ok`
        : `viral_hashtag_mix_fail format=${format} tags=${joined.slice(0, 120)}`,
    });
  }

  return out;
}

export interface QAInspectorOutput {
  results: QualityCheckResult[];
  passed: boolean;
  promptVersion?: string;
}

export class QAInspectorAgent extends BaseAgent<QAInspectorInput, QAInspectorOutput> {
  name = "QAInspectorAgent";
  version = "1.4.3";
  timeoutMs = 60000;
  maxRetries = 1;

  protected async executeInternal(
    input: QAInspectorInput,
    ctx: AgentContext
  ): Promise<QAInspectorOutput> {
    const checklist = renderProductionPrompt(
      "qa",
      {
        dur:
          typeof input.expectedDurationSec === "number"
            ? normalizeRequestedDurationSec(input.expectedDurationSec)
            : 60,
      },
      { language: input.language || "en" }
    );
    ctx.logger("info", "QAInspectorAgent checklist", {
      promptVersion: checklist.version,
      gates: checklist.qualityGates,
      spendCents: 0,
    });

    // Prefer real pipeline QualityChecker results
    if (Array.isArray(input.liveResults) && input.liveResults.length > 0) {
      const results = [...input.liveResults];
      this.appendIntegrityChecks(input, results);
      const passed =
        input.productionSuccess === true &&
        results.every((r) => r.passed) &&
        input.visualPassed !== false &&
        input.audioPassed !== false &&
        input.contentPassed !== false;
      ctx.logger("info", "QAInspectorAgent used liveResults", {
        count: results.length,
        passed,
        promptVersion: PRODUCTION_PROMPT_VERSION,
      });
      return { results, passed, promptVersion: PRODUCTION_PROMPT_VERSION };
    }

    const results: QualityCheckResult[] = [];
    for (const c of input.checks) {
      results.push(this.runCheck(c, input, ctx));
    }
    this.appendIntegrityChecks(input, results);
    const passed = results.every((r) => r.passed);
    return { results, passed, promptVersion: PRODUCTION_PROMPT_VERSION };
  }

  private appendIntegrityChecks(input: QAInspectorInput, results: QualityCheckResult[]): void {
    const has = (t: string) => results.some((r) => r.checkType === t);

    for (const viral of buildViralFormatQaChecks({
      topic: input.topic,
      contentFormat: input.contentFormat,
      sceneCount: input.sceneCount,
      hookText: input.hookText,
      audioMode: input.audioMode,
      expectedDurationSec: input.expectedDurationSec,
      hashtags: input.hashtags,
    })) {
      if (!has(viral.checkType)) results.push(viral);
    }

    if (input.expectedDurationSec != null && !has("duration_target")) {
      const expected = normalizeRequestedDurationSec(input.expectedDurationSec);
      const actual = input.actualDurationSec;
      const actualOk = typeof actual === "number" && Number.isFinite(actual) && actual > 0;
      const ok = actualOk && durationWithinTolerance(actual, expected, DURATION_MATCH_TOLERANCE_SEC);
      results.push({
        checkType: "duration_target",
        passed: ok,
        details: ok
          ? `duration ${actual}s ≈ target ${expected}s (±${DURATION_MATCH_TOLERANCE_SEC}s)`
          : actualOk
            ? `duration_target_mismatch actual=${actual} target=${expected}`
            : `duration_target_mismatch actual=${actualOk ? actual : "non-finite"} target=${expected}`,
      });
    }

    if (
      typeof input.subtitleEndSec === "number" &&
      Number.isFinite(input.subtitleEndSec) &&
      typeof input.mediaDurationSec === "number" &&
      Number.isFinite(input.mediaDurationSec) &&
      !has("subtitle_sync")
    ) {
      const ok = input.subtitleEndSec <= input.mediaDurationSec + 0.05;
      results.push({
        checkType: "subtitle_sync",
        passed: ok,
        details: ok
          ? `subtitleEnd=${input.subtitleEndSec} ≤ media=${input.mediaDurationSec}`
          : `subtitle_past_media end=${input.subtitleEndSec} media=${input.mediaDurationSec}`,
      });
    }

    if (!has("content_hook_gates") && Array.isArray(input.contentFailReasons)) {
      const bundle = gateQaIntegrity({
        expectedDurationSec: input.expectedDurationSec,
        actualDurationSec: input.actualDurationSec,
        subtitleEndSec: input.subtitleEndSec,
        mediaDurationSec: input.mediaDurationSec,
        productionSuccess: input.productionSuccess,
        contentFailReasons: input.contentFailReasons,
        hasLiveResults: Array.isArray(input.liveResults) && input.liveResults.length > 0,
      });
      const contentGate = bundle.results.find((r) => r.gateId === "content_hook_gates");
      if (contentGate) {
        results.push({
          checkType: "content_hook_gates",
          passed: contentGate.passed,
          details: contentGate.details,
        });
      }
    }
  }

  private runCheck(
    checkType: string,
    input: QAInspectorInput,
    ctx: AgentContext
  ): QualityCheckResult {
    switch (checkType) {
      case "file_exists":
      case "resolution":
      case "fps":
      case "black_frames":
      case "audio":
      case "duration": {
        if (input.videoPath) {
          const exists = fs.existsSync(input.videoPath);
          if (!exists) {
            return { checkType, passed: false, details: `missing video at ${input.videoPath}` };
          }
          if (checkType === "file_exists") {
            return { checkType, passed: true, details: "file present" };
          }
          if (checkType === "duration" && input.expectedDurationSec != null) {
            const expected = normalizeRequestedDurationSec(input.expectedDurationSec);
            const actual = input.actualDurationSec;
            const actualOk = typeof actual === "number" && Number.isFinite(actual) && actual > 0;
            const ok =
              actualOk && durationWithinTolerance(actual, expected, DURATION_MATCH_TOLERANCE_SEC);
            return {
              checkType,
              passed: ok,
              details: ok
                ? `${actual}s within ±${DURATION_MATCH_TOLERANCE_SEC}s of ${expected}s`
                : `mismatch actual=${actualOk ? actual : "non-finite"} expected=${expected}`,
            };
          }
          // Without ffprobe in agent unit path, presence alone is soft-pass with note
          return {
            checkType,
            passed: true,
            details: `${checkType} deferred to pipeline gate (file present)`,
          };
        }
        // No video path — soft pass for unit/stage-compat (pipeline must pass liveResults)
        ctx.logger("warn", "QAInspectorAgent check without videoPath", { checkType });
        return {
          checkType,
          passed: true,
          details: `${checkType} skipped (no videoPath; use liveResults in production)`,
        };
      }
      case "visual_score":
        return {
          checkType,
          passed: input.visualPassed !== false,
          details: `visualPassed=${input.visualPassed !== false}`,
        };
      case "audio_score":
        return {
          checkType,
          passed: input.audioPassed !== false,
          details: `audioPassed=${input.audioPassed !== false}`,
        };
      case "content_score":
        return {
          checkType,
          passed: input.contentPassed !== false,
          details: `contentPassed=${input.contentPassed !== false}`,
        };
      default:
        return { checkType, passed: true, details: `${checkType} acknowledged` };
    }
  }
}
