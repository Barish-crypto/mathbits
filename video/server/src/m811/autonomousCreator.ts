/**
 * M8.11 — Zero-Configuration One-Click CREATE Service
 *
 * Orchestrates the entire zero-input workflow on top of existing:
 *   - Autonomous topic selector & domain fact verifier (`topicAndResearch.ts`)
 *   - M8.10 Universal Experience Creator (`M810UniversalExperienceCreator`)
 *   - M7.9/M7.10 canonical semantics & all 17 canonical Skills
 *   - M8.1–M8.7 visualization, simulation, science/math labs, controller & composer
 *   - M8.8 mandatory quality gate & bounded self-repair loop
 *   - M8.9 real FFmpeg 9:16 video rendering & offline experience packaging (with FFprobe + frame decode)
 *
 * Guarantees:
 *   - 15-state validated persistent CREATE job lifecycle (`IDLE` -> ... -> `COMPLETED` | `FAILED` | `CANCELLED`)
 *   - Atomic per-tenant CREATE lock & rapid duplicate-click protection + `Idempotency-Key` replay
 *   - Backend restart crash recovery (stuck in-flight CREATE jobs transitioned honestly to `FAILED`)
 *   - Multi-tenant isolation, SHA-256 verified immutable artifacts, zero silent paid API switching
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import {
  getSharedM810Creator,
  M810UniversalExperienceCreator,
} from "../m810/index.js";
import { buildM810SemanticTruth } from "../m810/skillRouter.js";
import {
  buildP1CreativeDirection,
  buildP1SemanticUnderstanding,
} from "../p1/index.js";
import {
  validateP1CreativeDirection,
  validateP1SemanticUnderstanding,
} from "../p1/validation.js";
import { getSharedM89ExportManager, type M89UniversalExperienceExporter } from "../m89/index.js";
import { assertTenantOwnership } from "../m89/security.js";
import { auditVietnameseSubtitleCues, localizeTopicTitle, repairVietnameseCueBoundaries } from "../m89/videoLocalization.js";
import {
  AUTONOMOUS_CURATED_CATALOG,
  VIRAL_CURATED_TOPICS,
  auditViralCuratedTopicRegistry,
  countViralRemainingByFormat,
  conductAutonomousResearch,
  resolveM811AudioMode,
  resolveM811PreferViral,
  selectAutonomousTopic,
  viralSceneCountMismatchWarning,
} from "./topicAndResearch.js";
import { deepInspectMp4, type DeepMp4Report } from "../analysis/mp4DeepInspect.js";
import { runM31TikTokIntegration } from "./tiktokIntegration.js";
import {
  generateTikTokCoverImage,
  resolveCoverAccentColor,
  resolveViralCoverTitle,
  runVisualFrameQa,
  type M811VisualFrameQaResult,
} from "./visualFrameQa.js";
import {
  buildViralFallbackDescription,
  resolveViralGrowthTitle,
  viralFormatHashtags,
  type GrowthContentFormat,
} from "../agents/growthOptimizer.js";
import { findCuratedStemSpec } from "../m87/curatedStemRegistry.js";
import { isViralContentFormat } from "../agents/manager.js";
import { isGrokVisionQaEnabled, runGrokVisionQa, type M811GrokVisionQaResult } from "./grokVisionQa.js";
import {
  runUnifiedContentVerification,
  type UnifiedVerificationReport,
} from "./unifiedContentVerifier.js";
import { learnFromGrokVisionQa } from "./dynamicQaLearner.js";
import { loadAppliedFormatWeights } from "./formatMetrics.js";
import {
  autoPublishToTikTok,
  isTikTokAutoPublishEnabled,
  resolveTikTokPrivacyLevel,
  type M811TikTokAutoPublishResult,
} from "./tiktokAutoPublisher.js";
import { M811AgentSession } from "./agentIntegration.js";
import { normalizeM811CreateOptions, type M811AudioMode, type M811Language } from "./createOptions.js";
import { buildTopicBrief, detectTopicTrapDowngrade, validateTopicBrief } from "./topicBrief.js";
import {
  adaptGhiPackageToTopicBrief,
  ghiPackageFingerprint,
  parseGhiTopicPackage,
} from "./ghiTopicAdapter.js";
import { localizeSourcedClaims } from "./claimLocalization.js";
import {
  conductGeneralResearch,
  type GeneralResearchOptions,
} from "./generalResearch.js";
import { buildDesignPlan, downgradeDesignPlanToMusicOnly, validateDesignPlan } from "./designPlan.js";
import {
  buildCoverRenderPayload,
  buildPostPackage,
  toCoverHeroPictograms,
  validateCoverRenderPayload,
  type PostPackage,
  type PostPackageInput,
} from "./postPackage.js";
import {
  buildQaReport,
  runQaRepairLoop,
  type QAReport,
  type RepairAction,
} from "./qaReport.js";
import { analyzeSubtitleTiming } from "./subtitleTiming.js";
import { summarizeVisualAssets } from "./visualAssetProvenance.js";
import {
  applyVoicePreflightGate,
  buildDesignPlanRenderBinding,
  designPlanExportOptions,
  resolveDesignPlanPackaging,
  type DesignPlanRenderBinding,
} from "./designPlanRender.js";
import { runOcrEvidence, type OcrEvidenceResult } from "./ocrEvidence.js";
import { buildVideoScorecard, type VideoScorecard } from "./videoQualityScorecard.js";
import type { P1VerificationSummary } from "../m89/p1FrameVerification.js";
import {
  getSharedRevenueMode,
  type FunnelCaptionPack,
} from "./revenueMode.js";
import {
  loadLearningDomainStats,
  loadProducedTopicsFromKnowledgeGraph,
  pruneStaleTempExportsAsync,
  recordJobToKnowledgeAndLearning,
} from "./knowledgeAndLearningBridge.js";
import {
  assertValidM811Transition,
  M811_ACTIVE_STATES,
  M811_TERMINAL_STATES,
  M811_SCHEMA_VERSION,
  type M811ArtifactRecord,
  type M811AutonomousJob,
  type M811JobState,
  type M811MusicAttribution,
  type M811TopicSelectionRecord,
  type M811TriggerOptions,
  type M811TriggerResult,
} from "./types.js";

export function formatTikTokHashtagsLine(hashtags?: string[] | null): string {
  if (!hashtags?.length) return "#MathBits";
  const cleaned = hashtags
    .map((h) => String(h).trim())
    .filter(Boolean)
    .map((h) => (h.startsWith("#") ? h : `#${h}`));
  return cleaned.length > 0 ? cleaned.join(" ") : "#MathBits";
}

/**
 * Tiền-làm-sạch tối thiểu trước buildPostPackage (làn 10): buildPostPackage
 * đã xử cover/caption/hashtag 3..5/số vi-VN/placeholder/credit, nhưng
 * caption legacy còn hai mảnh nó chưa biết: CTA funnel "Muốn học sâu
 * hơn? Link trong bio" và tiêu đề đầy đủ lặp sau hook (ca Vacuum
 * m811_job_1797642402883_5c2c94). Chỉ bỏ hai mảnh đó ở đây, phần đóng
 * gói còn lại giao hết cho buildPostPackage — không viết lại trùng.
 */
function stripFunnelCtaAndTitleRepeat(
  caption: string,
  titles: Array<string | null | undefined>
): string {
  // Cắt CTA funnel dạng cụm trước: payoff có thể dính cùng mệnh đề
  // với CTA ("...triệt tiêu!) Muốn học sâu hơn? Link trong bio"),
  // lọc theo câu sẽ drop cả payoff.
  let text = String(caption || "")
    .replace(/\s+/g, " ")
    .replace(/\((?:chưa gắn link|product url missing)[^)]*\)/gi, " ")
    .replace(/muốn học sâu hơn\?/gi, " ")
    .replace(/want the full pack\?/gi, " ")
    .replace(/link trong bio\s*👇?/gi, " ")
    .replace(/link in bio\s*👇?/gi, " ")
    .trim();
  for (const title of titles) {
    const base = (title || "").replace(/\s+/g, " ").trim();
    if (base.length < 8) continue;
    const variants = [
      base,
      base.replace(/\s*[—–-]\s*MathBits\s*$/i, "").trim(),
    ].filter((v, i, arr) => v.length >= 8 && arr.indexOf(v) === i);
    for (const variant of variants) {
      const escaped = variant.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      let keptOpening = false;
      text = text.replace(new RegExp(escaped, "gi"), (match, offset: number) => {
        // Hook mở đầu trùng tiêu đề một lần thì giữ; lặp sau hook thì bỏ.
        if (!keptOpening && text.slice(0, offset).trim().length === 0) {
          keptOpening = true;
          return match;
        }
        return " ";
      });
    }
  }
  return text
    .split(/(?<=[.!?…])\s+/)
    .filter(
      (clause) =>
        clause.trim() &&
        !/link trong bio|link in bio|muốn học sâu hơn|want the full pack/i.test(clause)
    )
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/([?.!])\s*[—–-]\s+/g, "$1 ")
    .trim();
}

export interface AutonomousPostReadyParams extends Omit<PostPackageInput, "caption"> {
  caption?: string | null;
  /** Tiêu đề legacy đầy đủ có thể bị lặp trong caption (bỏ trước khi đóng gói). */
  legacyTitles?: Array<string | null | undefined>;
}

/**
 * Một điểm nối post_ready qua buildPostPackage (làn 10): cover hero
 * pictogram, caption sạch số vi-VN, hashtag 3..5, không placeholder/
 * lặp tiêu đề trong khối copy; funnel/SaaS/files qua internalLines.
 */
export function buildAutonomousPostReadyPackage(
  params: AutonomousPostReadyParams
): PostPackage {
  const { legacyTitles, caption, ...rest } = params;
  return buildPostPackage({
    ...rest,
    caption: stripFunnelCtaAndTitleRepeat(caption ?? "", legacyTitles ?? []),
  });
}

/**
 * Options vẽ cover hero thật cho generateTikTokCoverImage: payload
 * cover-render.v1 từ buildPostPackage (làn 10) + rendererDir src/m89
 * để Python import pictogram. Payload lỗi validate thì chỉ còn
 * rendererDir — bespoke Vacuum/goldfish vẫn vẽ, generic rơi text-only
 * thay vì vẽ sai spec.
 */
export function buildCoverRenderOptions(
  designPlan: unknown,
  topic?: string | null,
  domain?: string | null
): { coverRender: unknown; rendererDir: string } {
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  // Chạy tsx từ src/m811 thì renderer ở ../m89; chạy node từ
  // dist/m811 thì file Python vẫn ở ../../src/m89 (tsc không copy .py).
  const rendererDir =
    [
      path.resolve(moduleDir, "../m89"),
      path.resolve(moduleDir, "../../src/m89"),
      path.resolve(process.cwd(), "src/m89"),
      path.resolve(process.cwd(), "video/server/src/m89"),
    ].find(
      (dir) =>
        fs.existsSync(path.join(dir, "scene_graph_renderer.py")) &&
        fs.existsSync(path.join(dir, "pictogram_library.py"))
    ) ?? path.resolve(moduleDir, "../m89");
  try {
    const plan = (designPlan ?? {}) as {
      hook?: { text?: string };
      payoff?: { text?: string };
      loopOrCommentPrompt?: string;
      cover?: { title?: string; subtitle?: string | null; hero?: { pictograms?: Array<{ element?: string }> } };
      captionPost?: { text?: string; hashtags?: string[] };
    };
    const elements = [
      ...(plan.cover?.hero?.pictograms ?? []).map((p) => p.element ?? ""),
      ...summarizeVisualAssets(designPlan).flatMap((v) => v.mechanismElements),
      // Hero Birthday gói đăng thêm bánh sinh nhật; khai element để
      // validate coverRender không mismatch rồi rơi text-only.
      ...(/sinh nhật/i.test(plan.hook?.text ?? "") ? ["bánh sinh nhật"] : []),
    ].filter(Boolean);
    // rawTopic Anh chứa đáp án ("Birthday Paradox 23 People Quiz")
    // không được làm topic sinh cover khi hook tiếng Việt: postPackage
    // từng thay placeholder "Vì sao 1?" bằng rawTopic lộ 23. Dùng hook
    // Việt làm topic; existingCoverTitle sạch của plan vẫn thắng.
    const hookText = plan.hook?.text ?? "";
    const topicIsForeignAnswer =
      Boolean(topic) && /\d/.test(topic ?? "") &&
      !/[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i
        .test(topic ?? "") &&
      /[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i
        .test(hookText);
    const pkg = buildAutonomousPostReadyPackage({
      hook: plan.hook?.text,
      topic: topicIsForeignAnswer ? hookText : topic ?? undefined,
      domain: domain ?? undefined,
      payoff: plan.payoff?.text,
      commentPrompt: plan.loopOrCommentPrompt,
      elements,
      caption: plan.captionPost?.text,
      // Plan cũ Birthday title placeholder: cấp title/subtitle Việt
      // cố định không lộ đáp án thay vì để gói sinh từ hook cụt.
      existingCoverTitle:
        topicIsForeignAnswer && /sinh nhật/i.test(hookText)
          ? "Người Trùng Sinh Nhật"
          : plan.cover?.title,
      existingCoverSubtitle:
        topicIsForeignAnswer && /sinh nhật/i.test(hookText)
          ? "Đoán trước khi xem đáp án"
          : plan.cover?.subtitle,
      existingHashtags: plan.captionPost?.hashtags,
    });
    const coverRender = buildCoverRenderPayload(pkg.cover, {
      accentColor: resolveCoverAccentColor(domain ?? undefined),
    });
    const errors = validateCoverRenderPayload(coverRender, {
      elements,
      hook: plan.hook?.text,
    }).filter((i) => i.severity === "error");
    return { coverRender: errors.length === 0 ? coverRender : null, rendererDir };
  } catch {
    return { coverRender: null, rendererDir };
  }
}

/** Title + caption for post_ready.txt — prefers curated viral hooks/tags/descriptions. */
export function buildViralPostReadyCopy(params: {
  topic: string;
  fallbackTitle?: string;
  tiktokTitle?: string | null;
  tiktokDescription?: string | null;
  tiktokHashtags?: string[] | null;
  language?: string;
  /** When omitted, loads shared Revenue Mode funnel pack (path 1). */
  includeFunnelCta?: boolean;
}): {
  title: string;
  description: string;
  hashtagLine: string;
  captionBody: string;
  funnel?: FunnelCaptionPack;
} {
  const vi = (params.language || "vi").toLowerCase().startsWith("vi");
  const format = findCuratedStemSpec(params.topic)?.contentFormat;
  const growthFormat = (format ?? "explainer") as GrowthContentFormat;
  const coverFallback = resolveViralCoverTitle(params.topic, params.fallbackTitle);
  // Viral: reject soft Growth/LLM titles that drift off the curated ≤2s hook.
  const title = isViralContentFormat(format)
    ? resolveViralGrowthTitle(
        params.topic,
        growthFormat,
        vi,
        params.tiktokTitle || coverFallback
      ) || coverFallback
    : (params.tiktokTitle && params.tiktokTitle.trim()) || coverFallback;
  const viralTags = isViralContentFormat(format)
    ? viralFormatHashtags(format, vi)
    : [];
  const tags =
    params.tiktokHashtags && params.tiktokHashtags.length > 0
      ? params.tiktokHashtags
      : [...viralTags, "#MathBits", vi ? "#hocnhanh" : "#learnontiktok"];
  const hashtagLine = formatTikTokHashtagsLine(tags);
  const viralDescription = buildViralFallbackDescription(
    params.topic,
    growthFormat,
    vi,
    params.tiktokDescription || undefined
  );
  const llmDescription = (params.tiktokDescription || "").trim();
  const hook = (findCuratedStemSpec(params.topic)?.hookNarration || "").trim();
  // Prefer hook-led caption when Growth/LLM description drifts off the curated hook.
  // Description LLM đã mở bằng hook thì giữ nó (chứa payoff/công thức,
  // vd Vacuum F=m·g...9.81) — bản viral hook+punch sẽ làm mất payoff;
  // buildPostPackage ở SAVING bỏ tiêu đề lặp/funnel và chuẩn số vi-VN.
  const llmLedByHook =
    hook.length > 0 &&
    llmDescription.toLowerCase().includes(hook.toLowerCase().slice(0, 16));
  const description = llmLedByHook
    ? llmDescription
    : viralDescription || llmDescription || title;
  const captionBody = `${description}\n${hashtagLine}`;

  // Funnel pack chỉ để ghi mục nội bộ post_ready — placeholder/env
  // var/"Link trong bio" không còn được merge vào caption copy đăng.
  let funnel: FunnelCaptionPack | undefined;
  if (params.includeFunnelCta !== false) {
    funnel = getSharedRevenueMode().buildFunnelCaptionPack(params.language || "vi");
  }
  return { title, description, hashtagLine, captionBody, funnel };
}

export function buildMusicAttribution(input: {
  title?: string | null;
  provider?: string | null;
  author?: string | null;
  license?: string | null;
  licenseUrl?: string | null;
  sourceUrl?: string | null;
}): M811MusicAttribution | null {
  const title = (input.title ?? "").trim();
  const provider = (input.provider ?? "").trim().toLowerCase();
  if (!title && !provider) return null;

  const resolvedTitle = title || "Unknown Track";
  const resolvedProvider = provider || "local_music";
  const explicitLicense = (input.license ?? "").trim();
  const defaultLicenseByProvider: Record<string, string> = {
    incompetech: "CC BY 4.0",
    pixabay: "Pixabay Content License",
    freepd: "CC0 1.0 Public Domain",
    ffmpeg_local: "Generated locally (FFmpeg lavfi) — project-owned, free commercial use",
  };
  const license = explicitLicense || defaultLicenseByProvider[resolvedProvider] || "Royalty-free / local track";

  const creditLine =
    resolvedProvider === "incompetech"
      ? `Music: ${resolvedTitle} by Kevin MacLeod (incompetech.com) — CC BY 4.0`
      : null;

  const out: M811MusicAttribution = {
    title: resolvedTitle,
    provider: resolvedProvider,
    license,
    creditLine,
  };
  if (input.author?.trim()) out.author = input.author.trim();
  if (input.licenseUrl?.trim()) out.licenseUrl = input.licenseUrl.trim();
  if (input.sourceUrl?.trim()) out.sourceUrl = input.sourceUrl.trim();
  return out;
}

function sha256File(filePath: string): string {
  // Đọc theo chunk: MP4 vài chục MB đọc nguyên file vào RAM mỗi lần
  // recover/persist là lãng phí và chặn event loop lâu hơn cần thiết.
  const hash = crypto.createHash("sha256");
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(1024 * 1024);
    let read = 0;
    while ((read = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(buf.subarray(0, read));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest("hex");
}

/**
 * Kiểm tra hộp ftyp ở đầu file: MP4 thật luôn có "ftyp" tại offset 4.
 * File .mp4 cụt/rác (render chết giữa chừng) không được gắn nhãn VALID
 * cho dashboard stream/tải.
 */
export function hasMp4FtypHeader(filePath: string): boolean {
  try {
    const fd = fs.openSync(filePath, "r");
    try {
      const head = Buffer.alloc(12);
      const read = fs.readSync(fd, head, 0, 12, 0);
      return read >= 8 && head.toString("ascii", 4, 8) === "ftyp";
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return false;
  }
}

function atomicWriteJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, filePath);
}

/**
 * Render fps for exports. Production default stays 60; operators/tests
 * on slow runners may set M811_RENDER_FPS (24..60) — the TikTok readiness
 * gate accepts >=30fps, so 30 halves frame count without lowering the gate.
 */
export function resolveM811RenderFps(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.M811_RENDER_FPS);
  if (!Number.isFinite(raw) || raw <= 0) return 60;
  return Math.min(60, Math.max(24, Math.round(raw)));
}

/**
 * Lock CREATE + idempotency là SINGLE-INSTANCE: Map trong process + file
 * jobs trên đĩa của một server. Chạy nhiều instance cùng storeDir thì
 * không có khoá phân tán — phải đặt sau một instance duy nhất (mô hình
 * deploy hiện tại: server local của Abigail). Ghi rõ thay vì giả vờ
 * bền đa-instance.
 */
export const M811_LOCK_SCOPE = "single_instance" as const;

export function resolveIdempotencyTtlMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.M811_IDEMPOTENCY_TTL_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : 24 * 60 * 60 * 1000;
}
export function resolveJobTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.M811_JOB_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : 45 * 60 * 1000;
}
/**
 * Ngân sách timeout theo stage (vòng 4): một mức 20 phút cho mọi stage
 * là sai cả hai phía — RENDERING ôm render + frame QA + repair re-render
 * nên cần dài hơn, còn SAVING chỉ là ghi artifact + bước phụ nên phải
 * ngắn để lỗi lộ sớm thay vì treo 20 phút rồi FAILED mất video đã QA.
 * Override: M811_STAGE_TIMEOUT_<STATE>_MS thắng M811_STAGE_TIMEOUT_MS
 * (mức chung, giữ tương thích cũ), cả hai thắng mặc định theo stage.
 */
export const M811_STAGE_TIMEOUT_DEFAULTS_MS: Record<string, number> = {
  RENDERING: 30 * 60 * 1000,
  EXPORTING: 10 * 60 * 1000,
  SAVING: 6 * 60 * 1000,
};
export function resolveStageTimeoutMs(
  state?: string | NodeJS.ProcessEnv,
  env: NodeJS.ProcessEnv = process.env
): number {
  // Tương thích chữ ký cũ resolveStageTimeoutMs(env).
  const stage = typeof state === "string" ? state : undefined;
  const source = typeof state === "object" && state !== null ? state : env;
  if (stage) {
    const perStage = Number(source[`M811_STAGE_TIMEOUT_${stage}_MS`]);
    if (Number.isFinite(perStage) && perStage > 0) return perStage;
  }
  const raw = Number(source.M811_STAGE_TIMEOUT_MS);
  if (Number.isFinite(raw) && raw > 0) return raw;
  return (stage && M811_STAGE_TIMEOUT_DEFAULTS_MS[stage]) || 20 * 60 * 1000;
}

/**
 * Bước phụ quanh đường tới hạn (SAVING + OCR/frame QA): mỗi bước có ngân
 * sách riêng, quá ngân sách hoặc lỗi thì ghi warning và đi tiếp — video
 * đã render + QA xong không bao giờ FAILED vì knowledge/OCR/learning/
 * growth/cover/publish phụ. Tổng ngân sách SAVING (~3,5 phút) nằm dưới
 * stage timeout SAVING (6 phút) để stage timer chỉ còn là lưới cuối.
 */
export type M811SavingAuxStep =
  | "growth_optimizer"
  | "tiktok_integration"
  | "cover"
  | "knowledge_learning"
  | "auto_publish"
  | "ocr"
  | "visual_frame_qa"
  | "deep_inspect"
  | "scorecard"
  | "offline_export";

export const M811_SAVING_AUX_BUDGETS_MS: Record<M811SavingAuxStep, number> = {
  growth_optimizer: 20_000,
  tiktok_integration: 90_000,
  cover: 30_000,
  knowledge_learning: 15_000,
  auto_publish: 60_000,
  ocr: 60_000,
  visual_frame_qa: 240_000,
  deep_inspect: 180_000,
  scorecard: 120_000,
  offline_export: 120_000,
};

export function resolveSavingAuxBudgetMs(
  step: M811SavingAuxStep,
  env: NodeJS.ProcessEnv = process.env
): number {
  const perStep = Number(env[`M811_AUX_BUDGET_${step.toUpperCase()}_MS`]);
  if (Number.isFinite(perStep) && perStep > 0) return perStep;
  const shared = Number(env.M811_SAVING_AUX_BUDGET_MS);
  if (Number.isFinite(shared) && shared > 0) return shared;
  return M811_SAVING_AUX_BUDGETS_MS[step];
}

/**
 * Chạy một bước phụ với ngân sách cứng. Timeout/lỗi → warning
 * SAVING_AUX_TIMEOUT/SAVING_AUX_FAILED + trả null, không throw. Bước
 * chạy nền sau timeout bị nuốt rejection muộn để không unhandled; các
 * bước đồng bộ nặng (knowledge prune) phải tự tách khỏi đường tới hạn
 * vì race không ngắt được code sync đang chặn event loop.
 */
export async function runSavingAuxStep<T>(
  step: M811SavingAuxStep,
  budgetMs: number,
  fn: () => Promise<T> | T,
  warnings: string[]
): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined;
  try {
    const work = Promise.resolve().then(fn);
    // Rejection đến sau khi đã timeout không được thành unhandled.
    work.catch(() => undefined);
    return await Promise.race([
      work,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(Object.assign(new Error(`${step} exceeded ${budgetMs}ms budget`), { code: "SAVING_AUX_TIMEOUT" })),
          budgetMs
        );
        timer.unref?.();
      }),
    ]);
  } catch (err) {
    const e = err as Error & { code?: string };
    warnings.push(
      e.code === "SAVING_AUX_TIMEOUT"
        ? `SAVING_AUX_TIMEOUT: bước phụ ${step} quá ngân sách ${budgetMs}ms — bỏ qua, video+QA đã xong vẫn giữ`
        : `SAVING_AUX_FAILED: bước phụ ${step} lỗi (${e.message ?? String(err)}) — bỏ qua, video+QA đã xong vẫn giữ`
    );
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Khóa so khớp pinnedTopic: bỏ dấu tiếng Việt, hạ hoa, dấu câu thành
 * khoảng trắng, gộp khoảng trắng thừa. "goldfish  memory 3-seconds myth?"
 * và "Goldfish Memory 3 Seconds Myth" cho cùng một khóa.
 */
export function normalizePinnedTopicKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export interface ResolvedPinnedTopic {
  /** Tên canonical trong catalog — topicSelection.selectedTopic sẽ đúng chuỗi này. */
  canonicalTopic: string;
  domain: string;
  /** Chuỗi gốc caller gửi (đã trim). */
  requestedTopic: string;
}

/**
 * Khớp pinnedTopic về đúng một topic canonical trong pool CREATE
 * (VIRAL_CURATED_TOPICS + AUTONOMOUS_CURATED_CATALOG), theo tên hoặc
 * normalizedTopic. Không khớp / khớp mơ hồ thì THROW trước khi tạo job:
 * vòng sửa ghim topic mà âm thầm xoay sang topic khác là đúng lỗi cần
 * tránh, nên tuyệt đối không fallback rotation ở đây. Muốn topic tự do
 * ngoài catalog thì dùng `topic` như cũ.
 */
export function resolvePinnedTopic(pinnedTopic: string): ResolvedPinnedTopic {
  const requestedTopic = pinnedTopic.trim();
  const key = normalizePinnedTopicKey(requestedTopic);
  const matches = new Map<string, { canonicalTopic: string; domain: string }>();
  if (key) {
    for (const entry of [...VIRAL_CURATED_TOPICS, ...AUTONOMOUS_CURATED_CATALOG]) {
      const entryKeys = [
        normalizePinnedTopicKey(entry.topic),
        normalizePinnedTopicKey(buildM810SemanticTruth(entry.topic).normalizedTopic),
      ];
      if (entryKeys.includes(key)) {
        matches.set(entry.topic, { canonicalTopic: entry.topic, domain: entry.domain });
      }
    }
  }
  if (matches.size === 0) {
    throw new Error(
      `M811_PINNED_TOPIC_NOT_FOUND: pinnedTopic "${requestedTopic}" không khớp topic nào trong catalog CREATE ` +
        `(ví dụ "Vacuum Fall Feather vs Hammer Quiz", "Goldfish Memory 3 Seconds Myth"). ` +
        `Không fallback xoay topic; sửa tên ghim hoặc bỏ pinnedTopic để dùng rotation, ` +
        `hoặc dùng "topic" cho chủ đề tự do ngoài catalog.`
    );
  }
  if (matches.size > 1) {
    throw new Error(
      `M811_PINNED_TOPIC_AMBIGUOUS: pinnedTopic "${requestedTopic}" khớp nhiều topic canonical ` +
        `(${[...matches.keys()].map((t) => `"${t}"`).join(", ")}); gửi tên đầy đủ để ghim đúng một topic.`
    );
  }
  const [only] = [...matches.values()];
  return { ...only!, requestedTopic };
}

/** Ghi dấu pinned lên selection: rationale rõ ràng, rotationUsed=false. */
export function applyPinnedTopicSelection(
  selection: M811TopicSelectionRecord,
  pinned: ResolvedPinnedTopic
): M811TopicSelectionRecord {
  selection.pinned = true;
  selection.pinnedTopicRequest = pinned.requestedTopic;
  selection.rotationUsed = false;
  selection.rationale =
    `PINNED: CREATE ghim topic "${pinned.requestedTopic}" -> canonical "${pinned.canonicalTopic}" ` +
    `(${selection.domain}); bỏ qua rotation/dedupe để vòng sửa không xoay chủ đề.`;
  return selection;
}

/** Fingerprint topic+options cho idempotency: cùng key khác request là xung đột. */
export function idempotencyFingerprint(opts: M811TriggerOptions): string {
  const stable = {
    topic: (opts.topic ?? "").trim().toLowerCase(),
    pinnedTopic: opts.pinnedTopic ? normalizePinnedTopicKey(opts.pinnedTopic) : null,
    audioMode: opts.audioMode ?? null,
    durationTargetSec: opts.durationTargetSec ?? null,
    sceneCount: opts.sceneCount ?? null,
    language: opts.language ?? null,
    preferViralFormats: opts.preferViralFormats ?? null,
    allowTopicRepeat: opts.allowTopicRepeat ?? null,
    produceVideo: opts.produceVideo ?? null,
    textOverlay: opts.textOverlay ?? null,
    // Gói GHI khác nội dung = request khác, dù topic/options giống hệt.
    ghiPackage: opts.ghiPackage !== undefined ? ghiPackageFingerprint(opts.ghiPackage) : null,
  };
  return crypto.createHash("sha256").update(JSON.stringify(stable)).digest("hex");
}

/** Outcome hiển thị: QA không publishable + có MP4 = qa_failed (vẫn xem được). */
export function resolveJobOutcome(
  qaDecision: string | null | undefined,
  hasMp4: boolean
): "publishable" | "qa_failed" {
  return qaDecision && qaDecision !== "publishable" && hasMp4 ? "qa_failed" : "publishable";
}

export class M811AutonomousCreatorService {
  private readonly storeDir: string;
  private readonly jobsPath: string;
  private readonly queuePath: string;
  private readonly artifactsRoot: string;
  private readonly m810: M810UniversalExperienceCreator;
  private readonly exporter: M89UniversalExperienceExporter;
  private readonly jobs = new Map<string, M811AutonomousJob>();
  private readonly activeJobByTenant = new Map<string, string>();
  private readonly idempotencyIndex = new Map<string, string>();
  private readonly cancelFlags = new Set<string>();
  private readonly abortControllers = new Map<string, AbortController>();
  private readonly abortReasons = new Map<string, "cancel" | "job_timeout" | "stage_timeout">();
  private readonly runningPromises = new Map<string, Promise<M811AutonomousJob>>();
  /** Cache âm recover: dashboard poll listJobs/getJob liên tục, job không
   * có MP4 trên đĩa không cần readdir lại mỗi poll. TTL 30s. */
  private readonly recoverMissCache = new Map<string, number>();
  private readonly generalResearchOptions?: GeneralResearchOptions;
  private readonly savingAuxOptions?: {
    budgetsMs?: Partial<Record<M811SavingAuxStep, number>>;
    overrides?: Partial<Record<M811SavingAuxStep, () => Promise<unknown> | unknown>>;
  };

  constructor(opts?: {
    storeDir?: string;
    m810Creator?: M810UniversalExperienceCreator;
    exporter?: M89UniversalExperienceExporter;
    /** Inject general-research fetchers/LLM (test fixture, không mạng thật). */
    generalResearch?: GeneralResearchOptions;
    /**
     * Ngân sách/override bước phụ SAVING (test mock bước phụ chậm/lỗi;
     * production để trống, dùng mặc định theo bước + env).
     */
    savingAux?: {
      budgetsMs?: Partial<Record<M811SavingAuxStep, number>>;
      overrides?: Partial<Record<M811SavingAuxStep, () => Promise<unknown> | unknown>>;
    };
  }) {
    this.generalResearchOptions = opts?.generalResearch;
    this.savingAuxOptions = opts?.savingAux;
    this.storeDir = path.resolve(opts?.storeDir ?? path.resolve(process.cwd(), "data", "m811_autonomous"));
    fs.mkdirSync(this.storeDir, { recursive: true });
    this.jobsPath = path.join(this.storeDir, "m811_jobs.json");
    this.queuePath = path.join(this.storeDir, "m811_topic_queue.json");
    this.artifactsRoot = path.join(this.storeDir, "artifacts");
    fs.mkdirSync(this.artifactsRoot, { recursive: true });
    this.exporter = opts?.exporter ?? getSharedM89ExportManager();
    this.m810 = opts?.m810Creator ?? getSharedM810Creator();
    this.loadAndRecoverStore();
  }

  /**
   * Loads persisted jobs and performs honest backend-restart crash recovery:
   * Any job left in an active state from a crashed/restarted server is transitioned
   * cleanly to FAILED with `RECOVERY_BACKEND_RESTART` so no zombie lock blocks future clicks.
   */
  private loadAndRecoverStore(): void {
    try {
      if (!fs.existsSync(this.jobsPath)) return;
      const raw = JSON.parse(fs.readFileSync(this.jobsPath, "utf8")) as M811AutonomousJob[];
      if (!Array.isArray(raw)) return;
      let recoveredAny = false;
      const now = new Date().toISOString();

      for (const job of raw) {
        if (!job?.jobId) continue;
        if (M811_ACTIVE_STATES.has(job.state)) {
          const prev = job.state;
          job.state = "FAILED";
          job.stateHistory = Array.isArray(job.stateHistory) ? job.stateHistory : [];
          job.stateHistory.push({
            from: prev,
            to: "FAILED",
            at: now,
            durationMs: 0,
            detail:
              "Recovered after backend restart while the CREATE job was in-flight.",
          });
          job.error = {
            code: "RECOVERY_BACKEND_RESTART",
            message: `Interrupted during stage ${prev} by backend restart; press CREATE for a fresh job or retry this job via API.`,
            stage: prev,
            recoverable: true,
          };
          job.updatedAt = now;
          job.completedAt = now;
          recoveredAny = true;
        }
        this.jobs.set(job.jobId, job);
        // Job chờ clarification sống qua restart: khôi phục lock tenant để
        // CREATE mới dedup về đúng job này thay vì chạy song song trong
        // khi dashboard vẫn khóa nút vì job đang chờ trả lời.
        if (
          job.state === "AWAITING_CLARIFICATION" &&
          job.tenantId &&
          !this.activeJobByTenant.has(job.tenantId)
        ) {
          this.activeJobByTenant.set(job.tenantId, job.jobId);
        }
        if (job.idempotencyKey) {
          const expired =
            job.idempotencyExpiresAt && Date.parse(job.idempotencyExpiresAt) <= Date.now();
          if (!expired) {
            this.idempotencyIndex.set(`${job.tenantId}::${job.idempotencyKey}`, job.jobId);
          }
        }
      }
      // Job cũ FAILED sau render: gắn lại video trên đĩa vào artifacts
      // để dashboard hiện kèm warning thay vì giấu mất.
      let recoveredArtifacts = false;
      for (const job of this.jobs.values()) {
        if (this.recoverRenderedArtifacts(job, false)) recoveredArtifacts = true;
      }
      if (recoveredAny || recoveredArtifacts) {
        this.persistStore();
      }
    } catch (err) {
      // Store hỏng không được nuốt im lặng: lịch sử job biến mất mà
      // không ai biết. Giữ file gốc làm bằng chứng, log rõ, chạy tiếp
      // với store rỗng để nút CREATE vẫn dùng được.
      console.error(
        `[m811] job store unreadable (${this.jobsPath}); starting with empty history:`,
        err instanceof Error ? err.message : String(err)
      );
      try {
        if (fs.existsSync(this.jobsPath)) {
          fs.renameSync(this.jobsPath, `${this.jobsPath}.corrupt-${Date.now()}`);
        }
      } catch {
        /* rename best-effort; log ở trên là tín hiệu chính */
      }
    }
  }

  private persistStore(): void {
    const all = [...this.jobs.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 150);
    atomicWriteJson(this.jobsPath, all);
  }

  /**
   * Job cũ FAILED sau render (vd SAVING timeout vòng 4): MP4 đã validate
   * nằm trong artifacts/<jobId>/ nhưng job.artifacts rỗng nên dashboard
   * giấu mất video. Quét đĩa gắn lại artifact video/cover kèm warning;
   * chỉ file MP4 không ẩn, không phải backup .qa_best_*, mới được lộ.
   */
  private recoverRenderedArtifacts(job: M811AutonomousJob, persist = true): boolean {
    job.artifacts = Array.isArray(job.artifacts) ? job.artifacts : [];
    if (job.artifacts.some((a) => a.kind === "video_mp4" && fs.existsSync(a.filePath))) {
      return false;
    }
    const missAt = this.recoverMissCache.get(job.jobId);
    if (missAt && Date.now() - missAt < 30_000) return false;
    const dir = path.join(this.artifactsRoot, job.jobId);
    let entries: string[] = [];
    try {
      entries = fs.readdirSync(dir);
    } catch {
      return false;
    }
    const mp4s = entries
      .filter((f) => f.toLowerCase().endsWith(".mp4") && !f.startsWith("."))
      .map((f) => path.join(dir, f))
      .filter((f) => {
        try { return fs.statSync(f).size > 0 && hasMp4FtypHeader(f); } catch { return false; }
      })
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    if (mp4s.length === 0) {
      this.recoverMissCache.set(job.jobId, Date.now());
      return false;
    }
    this.recoverMissCache.delete(job.jobId);
    const mp4Path = mp4s[0]!;
    const added: M811ArtifactRecord[] = [
      {
        artifactId: `${job.jobId}_video_mp4`,
        jobId: job.jobId,
        kind: "video_mp4",
        fileName: path.basename(mp4Path),
        filePath: mp4Path,
        mimeType: "video/mp4",
        bytes: fs.statSync(mp4Path).size,
        sha256: sha256File(mp4Path),
        validationStatus: "VALID",
        validationChecks: ["RECOVERED_FROM_JOB_ARTIFACT_DIR", "SHA256_COMPUTED"],
        createdAt: new Date(fs.statSync(mp4Path).mtimeMs).toISOString(),
      },
    ];
    const coverPath = path.join(dir, "cover.png");
    if (
      fs.existsSync(coverPath) &&
      fs.statSync(coverPath).size > 0 &&
      !job.artifacts.some((a) => a.kind === "cover_image")
    ) {
      added.push({
        artifactId: `${job.jobId}_cover_png`,
        jobId: job.jobId,
        kind: "cover_image",
        fileName: "cover.png",
        filePath: coverPath,
        mimeType: "image/png",
        bytes: fs.statSync(coverPath).size,
        sha256: sha256File(coverPath),
        validationStatus: "VALID",
        validationChecks: ["RECOVERED_FROM_JOB_ARTIFACT_DIR", "SHA256_COMPUTED"],
        createdAt: new Date(fs.statSync(coverPath).mtimeMs).toISOString(),
      });
    }
    job.artifacts = [
      ...job.artifacts.filter((a) => !added.some((r) => r.kind === a.kind)),
      ...added,
    ];
    job.warnings = Array.isArray(job.warnings) ? job.warnings : [];
    job.warnings.push(
      `RECOVERED_RENDERED_VIDEO: job ${job.state} nhưng video đã render (${path.basename(mp4Path)}) được gắn lại artifact để xem/tải kèm cảnh báo này`
    );
    if (persist) {
      try { this.persistStore(); } catch { /* artifact trong bộ nhớ vẫn lộ ra dashboard */ }
    }
    return true;
  }

  private transition(job: M811AutonomousJob, next: M811JobState, startedMs: number, detail?: string): void {
    assertValidM811Transition(job.state, next);
    const now = new Date().toISOString();
    const durationMs = Number(Math.max(0, performance.now() - startedMs).toFixed(2));
    job.stateHistory.push({
      from: job.state,
      to: next,
      at: now,
      durationMs,
      detail,
    });
    job.state = next;
    job.updatedAt = now;
    if (next === "COMPLETED" || next === "FAILED" || next === "CANCELLED") {
      job.completedAt = now;
    }
    this.persistStore();
  }

  private checkCancelled(job: M811AutonomousJob, stageStartedMs: number): boolean {
    const reason = this.abortReasons.get(job.jobId);
    if (reason === "job_timeout" || reason === "stage_timeout") {
      throw Object.assign(
        new Error(
          reason === "job_timeout"
            ? `CREATE job timeout after ${resolveJobTimeoutMs()}ms`
            : `CREATE stage timeout after ${resolveStageTimeoutMs(job.state)}ms at ${job.state}`
        ),
        { code: reason === "job_timeout" ? "JOB_TIMEOUT" : "STAGE_TIMEOUT", stage: job.state, recoverable: true }
      );
    }
    if (!this.cancelFlags.has(job.jobId) && !this.abortControllers.get(job.jobId)?.signal.aborted) return false;
    if (job.state !== "CANCELLED" && job.state !== "COMPLETED" && job.state !== "FAILED") {
      this.transition(job, "CANCELLED", stageStartedMs, "Cancelled by request");
    }
    this.cancelFlags.delete(job.jobId);
    try {
      getSharedRevenueMode().refundRenderCredit({ tenantId: job.tenantId, jobId: job.jobId });
    } catch { /* best-effort */ }
    return true;
  }

  /**
   * Minimal informational status + active job + history for a tenant.
   */
  getStatus(tenantId: string) {
    const history = this.listJobs(tenantId);
    const activeJobId = this.activeJobByTenant.get(tenantId) ?? null;
    const activeJob =
      (activeJobId ? this.jobs.get(activeJobId) ?? null : null) ??
      history.find((j) => j.state === "AWAITING_CLARIFICATION") ??
      null;
    const producedSet = new Set<string>();
    for (const j of history) {
      if (j.state === "COMPLETED" && j.topicSelection) {
        producedSet.add(j.topicSelection.selectedTopic.toLowerCase());
        producedSet.add(j.topicSelection.normalizedTopic.toLowerCase());
      }
    }
    for (const kg of loadProducedTopicsFromKnowledgeGraph(this.storeDir)) {
      producedSet.add(kg.topic.toLowerCase());
      producedSet.add(kg.normalizedTopic.toLowerCase());
    }
    const catalogTotalCount = AUTONOMOUS_CURATED_CATALOG.length;
    const remainingTopicsCount = AUTONOMOUS_CURATED_CATALOG.filter(
      (e) => !producedSet.has(e.topic.toLowerCase())
    ).length;
    const preferViralFormats = resolveM811PreferViral({
      explicit: null,
      envPreferViral: process.env.M811_PREFER_VIRAL,
    });
    const defaultAudioMode = resolveM811AudioMode({
      explicit: null,
      envAudioMode: process.env.M811_AUDIO_MODE,
      preferViralFormats,
    });
    const viralTopicsCount = VIRAL_CURATED_TOPICS.length;
    const viralRemainingTopicsCount = VIRAL_CURATED_TOPICS.filter(
      (e) => !producedSet.has(e.topic.toLowerCase())
    ).length;
    const viralFormatCounts = auditViralCuratedTopicRegistry().counts;
    const viralRemainingFormatCounts = countViralRemainingByFormat(producedSet);
    const skillsAvailableCount = this.m810
      .listCanonicalSkills()
      .filter((s) => s.skillFileExists).length;

    return {
      schemaVersion: M811_SCHEMA_VERSION,
      systemState: activeJob && M811_ACTIVE_STATES.has(activeJob.state) ? "RUNNING" : "IDLE",
      activeJob,
      totalCompleted: history.filter((j) => j.state === "COMPLETED" && j.outcome !== "qa_failed").length,
      totalQaFailed: history.filter((j) => j.outcome === "qa_failed").length,
      lockScope: M811_LOCK_SCOPE,
      totalFailed: history.filter((j) => j.state === "FAILED").length,
      totalCancelled: history.filter((j) => j.state === "CANCELLED").length,
      totalJobs: history.length,
      catalogTotalCount,
      remainingTopicsCount,
      providerPolicy: "LOCAL_FREE_PREFERRED_NO_PAID_SWITCH" as const,
      skillsAvailableCount,
      recentHistory: history.slice(0, 20),
      /** Honest Create defaults for / and /create idle strip (zero forms). */
      createDefaults: {
        preferViralFormats,
        defaultAudioMode,
        viralTopicsCount,
        viralRemainingTopicsCount,
        viralFormatCounts,
        viralRemainingFormatCounts,
        /** CREATE stays in curated pool and rotates when remaining hits 0. */
        viralPoolMode: preferViralFormats ? ("curated_rotate" as const) : ("catalog_exhaust" as const),
        /** Echo skills readiness so /create clients refresh without a second status call. */
        skillsAvailableCount,
      },
    };
  }

  listJobs(tenantId: string): M811AutonomousJob[] {
    for (const job of this.jobs.values()) {
      if (job.tenantId === tenantId) this.recoverRenderedArtifacts(job);
    }
    return [...this.jobs.values()]
      .filter((j) => j.tenantId === tenantId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getJob(jobId: string, tenantId: string): M811AutonomousJob {
    const job = this.jobs.get(jobId);
    if (!job) throw new Error(`M811_JOB_NOT_FOUND: CREATE job ${jobId} was not found`);
    assertTenantOwnership({ id: tenantId, role: "owner" }, job.tenantId, "autonomous-job");
    this.recoverRenderedArtifacts(job);
    return job;
  }

  getJobArtifactFile(jobId: string, artifactId: string, tenantId: string): M811ArtifactRecord {
    const job = this.getJob(jobId, tenantId);
    const art = job.artifacts.find((a) => a.artifactId === artifactId);
    if (!art) {
      throw new Error(
        `M811_ARTIFACT_NOT_FOUND: artifact ${artifactId} was not found on this job`
      );
    }
    if (art.validationStatus !== "VALID" || !fs.existsSync(art.filePath)) {
      throw new Error(
        `M811_ARTIFACT_INVALID_OR_MISSING: artifact ${artifactId} is invalid or missing (download blocked)`
      );
    }
    return art;
  }

  getJobVideoArtifact(jobId: string, tenantId: string): M811ArtifactRecord {
    const job = this.getJob(jobId, tenantId);
    const mp4 = job.artifacts.find((a) => a.kind === "video_mp4" && a.validationStatus === "VALID");
    if (!mp4 || !fs.existsSync(mp4.filePath)) {
      throw new Error(
        `M811_VIDEO_NOT_AVAILABLE: CREATE job ${jobId} has no valid MP4 for preview/download`
      );
    }
    return mp4;
  }

  cancelJob(jobId: string, tenantId: string): M811AutonomousJob {
    const job = this.getJob(jobId, tenantId);
    if (job.state === "AWAITING_CLARIFICATION") {
      this.transition(job, "CANCELLED", performance.now(), "Clarification cancelled by request");
      this.releaseTenantLock(tenantId, jobId);
      return job;
    }
    if (M811_ACTIVE_STATES.has(job.state)) {
      this.cancelFlags.add(jobId);
      if (!this.abortReasons.has(jobId)) this.abortReasons.set(jobId, "cancel");
      this.abortControllers.get(jobId)?.abort();
      if (job.m810JobId) {
        try {
          this.m810.cancelJob(job.m810JobId, { id: tenantId, role: "owner" });
        } catch {
          /* ignore if m810 already finished */
        }
      }
      if (job.state === "QUEUED") {
        this.transition(
          job,
          "CANCELLED",
          performance.now(),
          "Cancelled while queued"
        );
        this.releaseTenantLock(tenantId, jobId);
      }
    }
    return job;
  }

  /**
   * Trả lời câu hỏi làm rõ và chạy tiếp CÙNG job (không tạo job mới mất dấu).
   * Topic đã làm rõ được gắn vào requestOptions; lifecycle chạy lại từ
   * SELECTING_TOPIC/RESEARCHING với topic rõ nghĩa, lịch sử job giữ nguyên.
   */
  async answerClarification(
    jobId: string,
    tenantId: string,
    answer: string,
    opts?: { async?: boolean }
  ): Promise<M811AutonomousJob> {
    const job = this.getJob(jobId, tenantId);
    if (job.state !== "AWAITING_CLARIFICATION" || job.clarification?.status !== "pending") {
      throw new Error(
        `M811_CLARIFICATION_NOT_PENDING: Job ${jobId} đang ở trạng thái ${job.state}, không chờ clarification`
      );
    }
    const cleanAnswer = (answer ?? "").trim().slice(0, 300);
    if (!cleanAnswer) {
      throw new Error("M811_CLARIFICATION_ANSWER_EMPTY: Câu trả lời làm rõ không được trống");
    }
    const activeId = this.activeJobByTenant.get(tenantId);
    if (activeId && activeId !== jobId) {
      const activeJob = this.jobs.get(activeId);
      if (activeJob && M811_ACTIVE_STATES.has(activeJob.state)) {
        throw new Error(
          `M811_TENANT_LOCK_BUSY: Another CREATE job (${activeId}) is currently active`
        );
      }
      this.activeJobByTenant.delete(tenantId);
    }
    const originalTopic = job.clarification.originalTopic;
    const clarifiedTopic = `${originalTopic} — ${cleanAnswer}`;
    job.clarification = {
      ...job.clarification,
      status: "answered",
      answer: cleanAnswer,
      answeredAt: new Date().toISOString(),
      clarifiedTopic,
      resumeCount: job.clarification.resumeCount + 1,
    };
    job.error = null;
    job.completedAt = null;
    job.requestOptions = {
      ...(job.requestOptions ?? { tenantId, ownerId: job.ownerId }),
      topic: clarifiedTopic,
      clarificationAnswer: cleanAnswer,
      allowTopicRepeat: true,
    };
    this.activeJobByTenant.set(tenantId, jobId);
    this.transition(
      job,
      "QUEUED",
      performance.now(),
      `Clarification answered: "${cleanAnswer}" — resuming same job`
    );
    const runPromise = this.runLifecycleGuarded(
      job,
      { ...job.requestOptions, async: opts?.async ?? job.requestOptions.async ?? true },
      { skipRenderCredit: true }
    ).finally(() => {
      this.releaseTenantLock(tenantId, jobId);
      this.runningPromises.delete(jobId);
    });
    this.runningPromises.set(jobId, runPromise);
    return opts?.async === false ? runPromise : job;
  }

  /**
   * Wait helper for tests / async callers needing completion of an in-flight job.
   */
  async waitForJob(jobId: string): Promise<M811AutonomousJob> {
    const p = this.runningPromises.get(jobId);
    if (p) return p;
    const job = this.jobs.get(jobId);
    if (!job) throw new Error(`M811_JOB_NOT_FOUND: CREATE job ${jobId} was not found`);
    return job;
  }

  private releaseTenantLock(tenantId: string, jobId: string): void {
    // Awaiting clarification keeps the tenant lock: CREATE stays deduped to
    // this job until answered/cancelled instead of burying the question.
    if (this.jobs.get(jobId)?.state === "AWAITING_CLARIFICATION") return;
    if (this.activeJobByTenant.get(tenantId) === jobId) {
      this.activeJobByTenant.delete(tenantId);
    }
  }

  /**
   * Single-click ZERO-CONFIGURATION entry point.
   * Acquires an atomic per-tenant CREATE lock, enforces idempotency and duplicate-click protection,
   * and executes the entire 15-state pipeline.
   */
  async triggerAutonomousCreate(optsIn: M811TriggerOptions): Promise<M811TriggerResult> {
    const tenantId = optsIn.tenantId;
    const ownerId = optsIn.ownerId;
    const idempKey = optsIn.idempotencyKey?.trim() || null;
    // pinnedTopic validate TRƯỚC mọi thứ (job/lock/credit/idempotency
    // replay): ghim sai tên là lỗi rõ ràng, không tạo job, không xoay
    // sang topic khác. Ghim đúng thì topic canonical thắng rotation/dedupe.
    let pinned: ResolvedPinnedTopic | null = null;
    if (optsIn.pinnedTopic !== undefined) {
      if (typeof optsIn.pinnedTopic !== "string") {
        throw new Error(
          `M811_INVALID_PINNED_TOPIC: pinnedTopic phải là chuỗi tên topic, got ${typeof optsIn.pinnedTopic}`
        );
      }
      if (optsIn.pinnedTopic.trim()) {
        pinned = resolvePinnedTopic(optsIn.pinnedTopic);
        const explicitTopic = optsIn.topic?.trim();
        if (
          explicitTopic &&
          normalizePinnedTopicKey(explicitTopic) !== normalizePinnedTopicKey(pinned.canonicalTopic)
        ) {
          throw new Error(
            `M811_PINNED_TOPIC_CONFLICT: topic "${explicitTopic}" khác pinnedTopic "${pinned.canonicalTopic}"; ` +
              `chỉ gửi một trong hai, hoặc gửi topic trùng topic ghim.`
          );
        }
      }
    }
    // Gói GHI validate TRƯỚC khi tạo job/trừ credit/idempotency replay:
    // gói sai dừng ngay với GHI_PACKAGE_INVALID. Topic trống lấy từ gói;
    // topic tường minh khác topic của gói là bait-switch bằng chứng, chặn.
    let opts = optsIn;
    if (optsIn.ghiPackage !== undefined) {
      const ghiPkg = parseGhiTopicPackage(optsIn.ghiPackage);
      const explicitTopic = optsIn.topic?.trim();
      if (explicitTopic && explicitTopic !== ghiPkg.topic) {
        throw new Error(
          `GHI_PACKAGE_INVALID: topic tường minh "${explicitTopic}" khác topic trong gói GHI "${ghiPkg.topic}"; bỏ topic để dùng topic của gói`
        );
      }
      if (
        pinned &&
        normalizePinnedTopicKey(ghiPkg.topic) !== normalizePinnedTopicKey(pinned.canonicalTopic)
      ) {
        throw new Error(
          `M811_PINNED_TOPIC_CONFLICT: topic trong gói GHI "${ghiPkg.topic}" khác pinnedTopic "${pinned.canonicalTopic}"; ` +
            `bỏ pinnedTopic hoặc dùng gói đúng topic ghim.`
        );
      }
      opts = { ...optsIn, topic: explicitTopic || ghiPkg.topic };
    }
    if (pinned) {
      // requestOptions giữ cả pinnedTopic gốc lẫn topic canonical để
      // retry/restart vẫn ghim đúng topic này.
      opts = { ...opts, topic: pinned.canonicalTopic, pinnedTopic: pinned.requestedTopic };
    }

    // 1. Idempotency replay (tenant-scoped): cùng key + cùng fingerprint
    // trong TTL -> replay; cùng key khác topic/options -> xung đột rõ
    // ràng; quá TTL -> key tái dùng cho job mới.
    const fingerprint = idempKey ? idempotencyFingerprint(opts) : null;
    if (idempKey) {
      const existingId = this.idempotencyIndex.get(`${tenantId}::${idempKey}`);
      if (existingId) {
        const existing = this.jobs.get(existingId);
        const expired =
          existing?.idempotencyExpiresAt &&
          Date.parse(existing.idempotencyExpiresAt) <= Date.now();
        if (existing && expired) {
          this.idempotencyIndex.delete(`${tenantId}::${idempKey}`);
        } else if (existing) {
          if (
            existing.idempotencyFingerprint &&
            fingerprint &&
            existing.idempotencyFingerprint !== fingerprint
          ) {
            throw Object.assign(
              new Error(
                "IDEMPOTENCY_CONFLICT: Idempotency-Key đã dùng cho topic/options khác; dùng key mới cho request mới"
              ),
              { code: "IDEMPOTENCY_CONFLICT", recoverable: true }
            );
          }
          return { job: existing, deduplicated: true, reason: "IDEMPOTENCY_REPLAY", lockScope: M811_LOCK_SCOPE };
        }
      }
    }

    // 2. Atomic per-tenant creation lock — rapid repeated CREATE clicks never spawn duplicate jobs
    const activeId = this.activeJobByTenant.get(tenantId);
    if (activeId) {
      const activeJob = this.jobs.get(activeId);
      if (
        activeJob &&
        (M811_ACTIVE_STATES.has(activeJob.state) || activeJob.state === "AWAITING_CLARIFICATION")
      ) {
        return { job: activeJob, deduplicated: true, reason: "ACTIVE_LOCK_DEDUP", lockScope: M811_LOCK_SCOPE };
      }
      this.activeJobByTenant.delete(tenantId);
    }

    const now = new Date().toISOString();
    const jobId = `m811_job_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const normalizedCreateOptions = normalizeM811CreateOptions(opts);
    const ghiPkg = normalizedCreateOptions.ghiPackage;
        // Seed Create audio before topic select so viral-first UI never flashes "Music Only".
        const preferViralFormatsSeed =
          normalizedCreateOptions.preferViralFormats ??
          resolveM811PreferViral({
            explicit: null,
            envPreferViral: process.env.M811_PREFER_VIRAL,
          });
        const seededAudioMode = resolveM811AudioMode({
          explicit: normalizedCreateOptions.audioMode,
          envAudioMode: process.env.M811_AUDIO_MODE,
          preferViralFormats: preferViralFormatsSeed,
        });
    const job: M811AutonomousJob = {
      schemaVersion: M811_SCHEMA_VERSION,
      jobId,
      tenantId,
      ownerId,
      idempotencyKey: idempKey,
      idempotencyFingerprint: fingerprint,
      idempotencyExpiresAt: idempKey
        ? new Date(Date.now() + resolveIdempotencyTtlMs()).toISOString()
        : null,
      state: "IDLE",
      outcome: null,
      stateHistory: [],
      warnings: [
        ...(ghiPkg
          ? [`GHI_PACKAGE: ${ghiPkg.packageId} schema=${ghiPkg.schemaVersion} vintage=${ghiPkg.dataVintage} claims=${ghiPkg.claims.length} sources=${ghiPkg.sources.length} falsifiers=${ghiPkg.falsifiers.length}`]
          : []),
        ...(pinned
          ? [`PINNED_TOPIC: ghim "${pinned.requestedTopic}" -> "${pinned.canonicalTopic}"; bỏ qua rotation/dedupe`]
          : []),
      ],
      ghiPackageSummary: ghiPkg
        ? {
            packageId: ghiPkg.packageId,
            schemaVersion: ghiPkg.schemaVersion,
            dataVintage: ghiPkg.dataVintage,
            claimCount: ghiPkg.claims.length,
            sourceCount: ghiPkg.sources.length,
            falsifierCount: ghiPkg.falsifiers.length,
          }
        : null,
      topicSelection: null,
      research: null,
      topicBrief: null,
      topicBriefValidation: null,
      generalResearch: null,
      clarification: null,
      designPlan: null,
      designPlanValidation: null,
      m810JobId: null,
      experienceId: null,
      versionId: null,
            semanticTruth: null,
            p1SemanticUnderstanding: null,
            p1CreativeDirection: null,
            p1SemanticValid: false,
            p1CreativeValid: false,
            p1CoverageMode: "legacy_m810",
            skillRouting: [],
      modelsExecuted: [],
      sceneCount: 0,
      audioSubtitleStatus: {
        audioMode: seededAudioMode,
        requestedAudioMode: seededAudioMode,
        voiceUsed: false,
        musicTrackTitle: null,
        musicProvider: null,
        narrationTracks: 0,
        subtitleCues: 0,
        status: "NOT_GENERATED",
      },
      quality: null,
      tiktokIntegration: null,
      grokVisionQa: null,
      unifiedVerification: null,
      qaReports: [],
      repairActions: [],
      tiktokAutoPublish: null,
      musicAttribution: null,
      artifacts: [],
      performance: null,
      error: null,
            requestOptions: opts,
            createdAt: now,
      updatedAt: now,
      completedAt: null,
    };

    // Acquire atomic lock synchronously BEFORE any await!
    this.jobs.set(jobId, job);
    this.activeJobByTenant.set(tenantId, jobId);
    if (idempKey) {
      this.idempotencyIndex.set(`${tenantId}::${idempKey}`, jobId);
    }
    this.transition(
      job,
      "QUEUED",
      performance.now(),
      "CREATE lock acquired; job queued"
    );

    const runPromise = this.runLifecycleGuarded(job, opts).finally(() => {
      this.releaseTenantLock(tenantId, jobId);
      this.runningPromises.delete(jobId);
    });
    this.runningPromises.set(jobId, runPromise);

    if (opts.async === false) {
      const finished = await runPromise;
      return { job: finished, deduplicated: false, reason: "CREATED", lockScope: M811_LOCK_SCOPE };
    }
    return { job, deduplicated: false, reason: "CREATED", lockScope: M811_LOCK_SCOPE };
  }

  /**
   * Internal/admin safe retry for a FAILED job (bounded to max 2 retries).
   */
  async retryJob(jobId: string, tenantId: string, opts?: { async?: boolean; produceVideo?: boolean }): Promise<M811AutonomousJob> {
    const job = this.getJob(jobId, tenantId);
    if (job.state !== "FAILED") {
      throw new Error(
        `M811_RETRY_NOT_ALLOWED: CREATE job ${jobId} is in state ${job.state}, expected FAILED — press CREATE for a fresh job`
      );
    }
    const priorRetries = job.stateHistory.filter((h) => h.from === "FAILED" && h.to === "QUEUED").length;
    if (priorRetries >= 2) {
      throw new Error(
        `M811_RETRY_LIMIT_EXCEEDED: CREATE job ${jobId} already retried ${priorRetries} times — press CREATE for a fresh job`
      );
    }
    const activeId = this.activeJobByTenant.get(tenantId);
    if (activeId && activeId !== jobId) {
      throw new Error(
        `M811_TENANT_LOCK_BUSY: Another CREATE job (${activeId}) is currently active`
      );
    }

    this.activeJobByTenant.set(tenantId, jobId);
    job.error = null;
    job.completedAt = null;
    this.transition(
      job,
      "QUEUED",
      performance.now(),
      `Safe retry attempt #${priorRetries + 1}`
    );

    const retryOpts: M811TriggerOptions = {
          // Giữ nguyên requestOptions gốc (gồm ghiPackage) để retry không
          // rơi mất gói GHI/options sản xuất.
          ...(job.requestOptions ?? {}),
          tenantId,
          ownerId: job.ownerId,
          async: opts?.async ?? job.requestOptions?.async ?? false,
          produceVideo: opts?.produceVideo ?? job.requestOptions?.produceVideo ?? true,
          _testForceTopic: job.topicSelection?.selectedTopic ?? job.requestOptions?.topic,
        };

    const runPromise = this.runLifecycleGuarded(job, retryOpts, { skipRenderCredit: true }).finally(() => {
      this.releaseTenantLock(tenantId, jobId);
      this.runningPromises.delete(jobId);
    });
    this.runningPromises.set(jobId, runPromise);
    return opts?.async ? job : runPromise;
  }

  /**
   * Lưới an toàn cuối cho mọi đường chạy job (create/retry/clarification):
   * executeJobLifecycle tự bắt lỗi stage, nhưng lỗi trong chính handler
   * (persistStore đĩa đầy, transition không hợp lệ) từng làm promise
   * reject không ai nghe — job kẹt ở trạng thái active trên dashboard,
   * nút CREATE khóa mãi dù lock server đã thả. Guard này ép job về
   * FAILED kèm error hiển thị được và không bao giờ reject.
   */
  private async runLifecycleGuarded(
    job: M811AutonomousJob,
    opts: M811TriggerOptions,
    internal?: { skipRenderCredit?: boolean }
  ): Promise<M811AutonomousJob> {
    try {
      return await this.executeJobLifecycle(job, opts, internal);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[m811] lifecycle guard forced FAILED for ${job.jobId}:`, message);
      if (!M811_TERMINAL_STATES.has(job.state)) {
        const prev = job.state;
        const now = new Date().toISOString();
        job.error = job.error ?? {
          code: "LIFECYCLE_UNHANDLED",
          message: `Failed unexpectedly at ${prev}: ${message} — press CREATE for a fresh job.`,
          stage: prev,
          recoverable: true,
        };
        job.outcome = "failed";
        job.stateHistory = Array.isArray(job.stateHistory) ? job.stateHistory : [];
        job.stateHistory.push({
          from: prev,
          to: "FAILED",
          at: now,
          durationMs: 0,
          detail: job.error.message,
        });
        job.state = "FAILED";
        job.updatedAt = now;
        job.completedAt = now;
        try {
          this.persistStore();
        } catch {
          /* đĩa lỗi là nguyên nhân gốc có thể có; trạng thái trong bộ nhớ vẫn đúng cho dashboard */
        }
      }
      return job;
    }
  }

  private async executeJobLifecycle(
      job: M811AutonomousJob,
      triggerOpts: M811TriggerOptions,
      internal?: { skipRenderCredit?: boolean }
    ): Promise<M811AutonomousJob> {
      const overallStart = performance.now();
      const stageDurations: Record<string, number> = {};
      const opts: M811TriggerOptions = job.requestOptions
        ? { ...job.requestOptions, ...triggerOpts }
        : triggerOpts;
      const produceVideo = opts.produceVideo !== false;
          const normalizedCreateOptions = normalizeM811CreateOptions(opts);
        const agentLanguage: M811Language = normalizedCreateOptions.language;
        let durationTargetSec = normalizedCreateOptions.durationTargetSec;
        let requestedSceneCount = normalizedCreateOptions.sceneCount;
        const preferViralFormats =
          normalizedCreateOptions.preferViralFormats ??
          resolveM811PreferViral({
            explicit: null,
            envPreferViral: process.env.M811_PREFER_VIRAL,
          });
        const agentSession = new M811AgentSession({
      jobId: job.jobId,
      userId: job.ownerId,
      warnings: job.warnings,
      lessonStorePath: process.env.M811_LESSON_STORE_PATH || undefined,
    });

    const recordStageDur = (name: string, startMs: number) => {
      stageDurations[name] = Number((performance.now() - startMs).toFixed(2));
    };

    const abortController = new AbortController();
    this.abortControllers.set(job.jobId, abortController);
    const jobSignal = abortController.signal;
    const jobTimer = setTimeout(() => {
      if (!this.abortReasons.has(job.jobId)) this.abortReasons.set(job.jobId, "job_timeout");
      abortController.abort();
    }, resolveJobTimeoutMs());
    jobTimer.unref?.();
    let stageTimer: NodeJS.Timeout | undefined;
    let stageTimerState: string | undefined;
    const armStageTimer = () => {
      if (stageTimer) clearTimeout(stageTimer);
      stageTimerState = job.state;
      stageTimer = setTimeout(() => {
        if (!this.abortReasons.has(job.jobId)) this.abortReasons.set(job.jobId, "stage_timeout");
        abortController.abort();
      }, resolveStageTimeoutMs(job.state));
      stageTimer.unref?.();
    };
    armStageTimer();
    const stageTimerInterval = setInterval(() => {
      if (job.state !== stageTimerState) armStageTimer();
    }, 1000);
    stageTimerInterval.unref?.();
    const clearAbortTimers = () => {
      clearTimeout(jobTimer);
      if (stageTimer) clearTimeout(stageTimer);
      clearInterval(stageTimerInterval);
      this.abortControllers.delete(job.jobId);
      this.abortReasons.delete(job.jobId);
    };

    // Bước phụ có ngân sách riêng; override chỉ dùng cho test mock.
    const runAux = async <T>(
      step: M811SavingAuxStep,
      fn: () => Promise<T> | T
    ): Promise<T | null> => {
      const budgetMs =
        this.savingAuxOptions?.budgetsMs?.[step] ?? resolveSavingAuxBudgetMs(step);
      const override = this.savingAuxOptions?.overrides?.[step];
      return runSavingAuxStep(
        step,
        budgetMs,
        override ? (override as () => Promise<T>) : fn,
        job.warnings
      );
    };
    // Ảnh chụp cứu hộ: QA xong là job không còn được FAILED vì
    // EXPORTING/SAVING phụ (timeout/lỗi ghi) — catch dùng snapshot này
    // để COMPLETED kèm warning thay vì mất video đã render+QA.
    let salvageAfterQa: {
      artifacts: M811ArtifactRecord[];
      qaDecision: string | null;
      qaScore: number | null;
    } | null = null;

    try {
      // Yield one macrotask so async callers observe QUEUED immediately
      if (opts.async !== false) {
        await new Promise((r) => setTimeout(r, 15));
      }

      // ── Revenue Mode path (3): SaaS render credit ──
      // Resume sau clarification không trừ credit lần hai cho cùng job.
      const credit = internal?.skipRenderCredit
        ? null
        : getSharedRevenueMode().consumeRenderCredit({
            tenantId: job.tenantId,
            jobId: job.jobId,
          });
      if (credit && !credit.ok) {
        const err = new Error(credit.error || "SAAS_CREDITS_EXHAUSTED") as Error & {
          code?: string;
          stage?: string;
          recoverable?: boolean;
        };
        err.code = "SAAS_CREDITS_EXHAUSTED";
        err.stage = "QUEUED";
        err.recoverable = true;
        throw err;
      }
      if (credit && credit.state.creditsRemaining <= 5) {
        job.warnings.push(
          `SaaS credits low: ${credit.state.creditsRemaining} remaining on plan ${credit.state.planId}`
        );
      }

      // ── STAGE 1: SELECTING_TOPIC ──
      let stageStart = performance.now();
      if (this.checkCancelled(job, stageStart)) return job;
      this.transition(
        job,
        "SELECTING_TOPIC",
        stageStart,
        "Evaluating topic sources & deduplicating"
      );

      const previouslyProduced = [...this.jobs.values()]
        .filter((j) => j.tenantId === job.tenantId && j.jobId !== job.jobId && j.state === "COMPLETED" && j.topicSelection)
        .map((j) => ({
          topic: j.topicSelection!.selectedTopic,
          normalizedTopic: j.topicSelection!.normalizedTopic,
          domain: j.topicSelection!.domain,
        }));

      const kgProduced = loadProducedTopicsFromKnowledgeGraph(this.storeDir);
      const mergedProduced = [...previouslyProduced, ...kgProduced];

      const preferViralFormats = resolveM811PreferViral({
              explicit: normalizeM811CreateOptions(opts).preferViralFormats,
              envPreferViral: process.env.M811_PREFER_VIRAL,
            });
      const allowTopicRepeat =
        normalizedCreateOptions.allowTopicRepeat ??
        (process.env.MATHBITS_ALLOW_TOPIC_REPEAT === "1" ||
          process.env.MATHBITS_ALLOW_TOPIC_REPEAT?.toLowerCase() === "true");
      // Ghim topic: resolve lại từ requestOptions (retry/restart vẫn ghim
      // đúng). Clarification đã trả lời thì topic làm rõ thắng, không ép
      // ngược về topic ghim. Không ghim -> rotation/dedupe cũ nguyên vẹn.
      const pinned =
        opts.pinnedTopic?.trim() && !opts.clarificationAnswer
          ? resolvePinnedTopic(opts.pinnedTopic)
          : null;
      const selection = selectAutonomousTopic({
        queuePath: this.queuePath,
        producedTopics: mergedProduced,
        topic: pinned ? pinned.canonicalTopic : opts.topic,
        forceTopic: opts._testForceTopic,
        preferViralFormats,
        // Ghim là chủ đích sản xuất lại đúng topic: dedupe không được chặn.
        allowTopicRepeat: pinned ? true : allowTopicRepeat,
        learningDomainStats: loadLearningDomainStats(this.storeDir),
      });
      if (pinned) {
        applyPinnedTopicSelection(selection, pinned);
      }
      job.topicSelection = selection;
      const topicAudioMode = resolveM811AudioMode({
              explicit: normalizedCreateOptions.audioMode,
              topic: selection.selectedTopic,
              envAudioMode: process.env.M811_AUDIO_MODE,
              preferViralFormats,
            });
            job.audioSubtitleStatus.audioMode = topicAudioMode;
            job.audioSubtitleStatus.requestedAudioMode = topicAudioMode;
            selection.language = agentLanguage;
            const localizedAgentTopic = localizeTopicTitle(
              selection.selectedTopic,
              selection.selectedTopic,
              agentLanguage
            );
            await agentSession.runManager({
              topic: localizedAgentTopic,
              language: agentLanguage,
              durationTargetSec,
            });
      await agentSession.runTrendHunter({
        topic: localizedAgentTopic,
        language: agentLanguage,
        preferViralFormats,
      });
      job.agentExecution = agentSession.buildSummary();
      recordStageDur("SELECTING_TOPIC", stageStart);

      // ── STAGE 2: RESEARCHING ──
      stageStart = performance.now();
      if (this.checkCancelled(job, stageStart)) return job;
      this.transition(
        job,
        "RESEARCHING",
        stageStart,
        `Researching & fact-checking "${selection.selectedTopic}"`
      );

      const canonicalSemantic = buildM810SemanticTruth(selection.selectedTopic, selection.language);
      job.semanticTruth = canonicalSemantic;
      const p1Semantic = buildP1SemanticUnderstanding(selection.selectedTopic);
      const p1SemanticValidation = validateP1SemanticUnderstanding(p1Semantic);
      job.p1SemanticUnderstanding = p1Semantic ?? null;
      job.p1SemanticValid = p1SemanticValidation.valid;
      job.p1CoverageMode = p1SemanticValidation.valid ? "curated" : "legacy_m810";
      if (!p1Semantic || !p1SemanticValidation.valid) {
        const legacySemantic = buildM810SemanticTruth(selection.selectedTopic, selection.language);
        if (!legacySemantic?.domain || !legacySemantic?.normalizedTopic) {
          job.warnings.push(...p1SemanticValidation.errors);
          throw Object.assign(
            new Error(
              `P1_SEMANTIC_UNAVAILABLE: No validated semantic understanding for "${selection.selectedTopic}"; refusing generic fallback.`
            ),
            { code: "P1_SEMANTIC_UNAVAILABLE", stage: "RESEARCHING" as M811JobState, recoverable: true }
          );
        }
        job.warnings.push(
          `P1_COVERAGE_LEGACY: No P1 curated semantic for "${selection.selectedTopic}"; using the existing M8.10 semantic pipeline (not claimed as P1 curated).`
        );
        job.p1SemanticUnderstanding = null;
        job.p1CreativeDirection = null;
        job.p1SemanticValid = false;
        job.p1CreativeValid = false;
      } else {
        job.p1SemanticUnderstanding = p1Semantic;
      }
      if (p1Semantic && p1SemanticValidation.valid) {
        const p1Creative = buildP1CreativeDirection(p1Semantic);
        const p1CreativeValidation = validateP1CreativeDirection(p1Creative, p1Semantic);
        job.p1CreativeDirection = p1Creative ?? null;
        job.p1CreativeValid = p1CreativeValidation.valid;
        job.p1CoverageMode = p1CreativeValidation.valid ? "curated" : "legacy_m810";
        if (!p1Creative || !p1CreativeValidation.valid) {
          job.warnings.push(...p1CreativeValidation.errors);
          throw Object.assign(
            new Error(
              `P1_CREATIVE_UNAVAILABLE: No validated creative direction for "${selection.selectedTopic}"; refusing generic fallback.`
            ),
            { code: "P1_CREATIVE_UNAVAILABLE", stage: "RESEARCHING" as M811JobState, recoverable: true }
          );
        }
      } else {
        job.p1CreativeDirection = null;
        job.p1CreativeValid = false;
      }
            const research = conductAutonomousResearch(canonicalSemantic);
            job.research = research;
      // TopicBrief gate (Autonomous Universal Education Creator, lát 1):
      // hiểu đúng trước khi thiết kế; claim thiếu bằng chứng bị chặn/hạ cấp
      // trung thực ngay ở RESEARCHING, không đi tiếp mù.
      // Gói GHI: adapter map thẳng vào TopicBrief sourced_research, bỏ qua
      // buildTopicBrief/generalResearch — NHƯNG chủ đề bẫy vẫn bị chặn như
      // thường, gói GHI không phải đường lách evidence gate.
      const ghiPackage = normalizedCreateOptions.ghiPackage;
      const trapDowngrade = detectTopicTrapDowngrade(selection.selectedTopic);
      let topicBrief;
      let topicBriefValidation;
      if (ghiPackage && trapDowngrade === null) {
        const adapted = adaptGhiPackageToTopicBrief(ghiPackage, {
          jobId: job.jobId,
          rawTopic: selection.selectedTopic,
        });
        topicBrief = adapted.topicBrief;
        topicBriefValidation = adapted.validation;
        job.warnings.push(...adapted.warnings);
        if (job.ghiPackageSummary) {
          job.ghiPackageSummary = { ...job.ghiPackageSummary, validationGate: adapted.validation.gate };
        }
      } else {
        if (ghiPackage && trapDowngrade !== null) {
          job.warnings.push(
            `GHI_PACKAGE: chủ đề thuộc diện bẫy (${trapDowngrade}) — không dùng adapter GHI, giữ cổng chặn/hỏi lại như thường`
          );
        }
        topicBrief = buildTopicBrief({
          jobId: job.jobId,
          selection,
          research,
          semanticTruth: canonicalSemantic,
          p1Semantic: job.p1SemanticUnderstanding ?? null,
          p1SemanticValid: Boolean(job.p1SemanticValid),
          language: agentLanguage,
        });
        topicBriefValidation = validateTopicBrief(topicBrief);
      }
      // Lát cắt 5: chủ đề general ngoài curated/executable bị refuse vì thiếu
      // bằng chứng (không phải chủ đề bẫy) → research có nguồn thật
      // (OpenAlex/Crossref/local, free-only) rồi dựng lại TopicBrief.
      // Đủ bằng chứng → sourced_research/explainer_only đi tiếp Format C;
      // thiếu/mâu thuẫn → giữ refuse trung thực, không hạ chuẩn gate.
      if (
        !ghiPackage &&
        topicBriefValidation.gate === "blocked" &&
        topicBrief.coverage.downgrade === "refuse" &&
        detectTopicTrapDowngrade(selection.selectedTopic) === null
      ) {
        const generalResearch = await conductGeneralResearch(selection.selectedTopic, {
          language: agentLanguage,
          ...this.generalResearchOptions,
        });
        job.generalResearch = generalResearch;
        job.warnings.push(
          `GENERAL_RESEARCH: ${generalResearch.status} confidence=${generalResearch.confidence} ` +
            `sources=${generalResearch.sources.length} claims=${generalResearch.claims.length} ` +
            `providers=${generalResearch.providersConsulted.join(",") || "none"}`
        );
        topicBrief = buildTopicBrief({
          jobId: job.jobId,
          selection,
          research,
          semanticTruth: canonicalSemantic,
          p1Semantic: job.p1SemanticUnderstanding ?? null,
          p1SemanticValid: Boolean(job.p1SemanticValid),
          generalResearch,
          language: agentLanguage,
        });
        topicBriefValidation = validateTopicBrief(topicBrief);
      }
      job.topicBrief = topicBrief;
      job.topicBriefValidation = topicBriefValidation;
      job.warnings.push(...topicBriefValidation.warnings.map((w) => `TOPIC_BRIEF: ${w}`));
      // Clarification resume: chủ đề mơ hồ không fail job; dừng ở
      // AWAITING_CLARIFICATION với câu hỏi cụ thể, trả lời xong chạy tiếp
      // cùng jobId qua answerClarification().
      if (
        topicBriefValidation.gate === "blocked" &&
        topicBrief.coverage.downgrade === "needs_clarification"
      ) {
        const question =
          topicBrief.ambiguities.find((a) => a.blocking)?.question ??
          topicBrief.coverage.downgradeReason ??
          "Chủ đề còn mơ hồ, bạn muốn nói về nghĩa nào?";
        job.clarification = {
          question,
          status: "pending",
          askedAt: new Date().toISOString(),
          answer: null,
          answeredAt: null,
          originalTopic: selection.selectedTopic,
          clarifiedTopic: null,
          resumeCount: job.clarification?.resumeCount ?? 0,
        };
        recordStageDur("RESEARCHING", stageStart);
        this.transition(
          job,
          "AWAITING_CLARIFICATION",
          stageStart,
          `Needs clarification: ${question}`
        );
        return job;
      }
      if (topicBriefValidation.gate === "blocked") {
        const reason =
          topicBrief.coverage.downgradeReason ??
          topicBriefValidation.errors.join("; ") ??
          "TopicBrief không đạt cổng kiểm chứng";
        throw Object.assign(
          new Error(`TOPIC_BRIEF_BLOCKED (${topicBrief.coverage.downgrade}): ${reason}`),
          { code: "TOPIC_BRIEF_BLOCKED", stage: "RESEARCHING" as M811JobState, recoverable: true }
        );
      }
      if (topicBriefValidation.gate === "downgraded_proceed") {
        job.warnings.push(
          `TOPIC_BRIEF_DOWNGRADED: ${topicBrief.coverage.downgrade} — ${topicBrief.coverage.downgradeReason ?? ""}`
        );
      }
      // Lát cắt 6: bản địa hóa claim sourced tiếng Anh sang tiếng Việt cho
      // narration/overlay/caption; không LLM/validator loại → giữ nguyên
      // văn + đánh dấu unlocalized trong brief/QA/provenance.
      {
        const localized = await localizeSourcedClaims(topicBrief, { targetLanguage: agentLanguage });
        topicBrief = localized.brief;
        job.topicBrief = topicBrief;
        if (localized.summary.status !== "not_needed") {
          job.warnings.push(
            `CLAIM_LOCALIZATION: ${localized.summary.status} localized=${localized.summary.localizedClaimIds.length} unlocalized=${localized.summary.unlocalizedClaimIds.length}`
          );
        }
      }
      const agentResearch = await agentSession.runResearch({
        topic: localizedAgentTopic,
        language: agentLanguage,
      });
      job.agentExecution = agentSession.buildSummary();
      recordStageDur("RESEARCHING", stageStart);

      // ── STAGE 3: PLANNING ──
      stageStart = performance.now();
      if (this.checkCancelled(job, stageStart)) return job;
      this.transition(
        job,
        "PLANNING",
        stageStart,
        "Planning concepts, learning objectives, skills & scenes"
      );
      const researchSummary =
        agentResearch?.summary || research.establishedFacts.slice(0, 4).join(" ");
      await agentSession.runScriptwriter({
              topic: localizedAgentTopic,
              researchSummary,
              language: agentLanguage,
              durationTargetSec,
            });
            await agentSession.runStoryboard({
              topic: localizedAgentTopic,
              language: agentLanguage,
              durationTargetSec,
              sceneCount: requestedSceneCount,
            });
      // DesignPlan contract (Autonomous Universal Education Creator, lát 2):
      // thiết kế thống nhất từ TopicBrief — representation, format A/B/C,
      // storyboard theo giây, overlay cues Format B sinh từ claim mustShow.
      // TopicBrief đã qua cổng ở RESEARCHING nên plan phải tồn tại và validate
      // được; không đạt thì dừng ở PLANNING thay vì render thiết kế hứa lố.
      let designPlan = buildDesignPlan({
        brief: topicBrief,
        selection,
        research,
        semanticTruth: canonicalSemantic,
        p1Creative: job.p1CreativeDirection ?? null,
        durationTargetSec: normalizedCreateOptions.durationExplicit
          ? durationTargetSec
          : undefined,
        sceneCount: normalizedCreateOptions.sceneCountExplicit
          ? requestedSceneCount
          : undefined,
        audioMode: job.audioSubtitleStatus.requestedAudioMode ?? null,
        preferViralFormats,
        formatWeights: loadAppliedFormatWeights(),
        // Hook một nguồn: script/curated đã duyệt lái hook plan.
        scriptHook: findCuratedStemSpec(selection.selectedTopic)?.hookNarration ?? null,
      });
      if (!designPlan) {
        throw Object.assign(
          new Error(
            `DESIGN_PLAN_UNAVAILABLE: TopicBrief ${topicBrief.coverage.downgrade} không có DesignPlan cho "${selection.selectedTopic}"`
          ),
          { code: "DESIGN_PLAN_UNAVAILABLE", stage: "PLANNING" as M811JobState, recoverable: true }
        );
      }
      let designPlanValidation = validateDesignPlan(designPlan, topicBrief);
      job.designPlan = designPlan;
      job.designPlanValidation = designPlanValidation;
      job.warnings.push(...designPlanValidation.warnings.map((w) => `DESIGN_PLAN: ${w}`));
      if (designPlanValidation.gate === "blocked") {
        throw Object.assign(
          new Error(`DESIGN_PLAN_BLOCKED: ${designPlanValidation.errors.join("; ")}`),
          { code: "DESIGN_PLAN_BLOCKED", stage: "PLANNING" as M811JobState, recoverable: true }
        );
      }
      // Voice preflight TRƯỚC compose/render qua cổng dùng chung
      // applyVoicePreflightGate (designPlanRender): mọi đường vào render
      // có thoại đều qua cổng này — PLANNING ở đây, RENDERING sau khi
      // resolve lại audio mode, QA repair/Grok re-render. Trước vòng 2
      // preflight chỉ chạy khi plan.format === C ở PLANNING, nên mode
      // render resolve lệch plan (B bị ép voice, C bị ép music_only),
      // hạ cấp thất bại vẫn render C, và repair re-render đều bypass →
      // critical FORMAT_C_VOICE_MISSING sau render (job băng nổi).
      let voiceDowngraded = false;
      const voicePreflightFn = opts._testTtsUnavailable
        ? async () => ({
            ok: false,
            voice: agentLanguage === "en" ? "en-US-JennyNeural" : "vi-VN-HoaiMyNeural",
            reason: "EDGE_TTS_UNAVAILABLE" as const,
            error: "TTS simulated unavailable (test hook)",
            cached: false,
            checkedAt: new Date().toISOString(),
          })
        : undefined;
      const voiceDowngradeInput = () => ({
        brief: topicBrief,
        selection,
        research,
        semanticTruth: canonicalSemantic,
        p1Creative: job.p1CreativeDirection ?? null,
        preferViralFormats,
      });
      const resolveRenderAudioMode = () =>
        resolveM811AudioMode({
          explicit: normalizedCreateOptions.audioMode,
          topic: selection.selectedTopic,
          envAudioMode: process.env.M811_AUDIO_MODE,
          preferViralFormats,
        });
      // Áp kết quả cổng vào job/plan/status; voice_only hỏng hoặc hạ cấp
      // không thành công thì dừng sớm lỗi rõ TRƯỚC render, không để QA
      // critical sau render dài. Trả true nếu plan đã đổi (caller dựng
      // lại binding nếu binding đã tồn tại).
      const applyVoiceGateResult = (
        gate: Awaited<ReturnType<typeof applyVoicePreflightGate>>,
        stage: M811JobState
      ): boolean => {
        if (gate.action === "not_needed") return false;
        if (gate.voicePreflight) {
          job.audioSubtitleStatus.voicePreflight = gate.voicePreflight;
        }
        const reason = gate.voicePreflight?.reason ?? "EDGE_TTS_UNAVAILABLE";
        const detail = gate.voicePreflight?.error ?? "unknown";
        if (gate.action === "ok") {
          job.audioSubtitleStatus.voiceAvailable = true;
          return false;
        }
        if (gate.action === "downgraded") {
          const planChanged = gate.plan !== designPlan;
          designPlan = gate.plan;
          if (gate.validation) designPlanValidation = gate.validation;
          job.designPlan = designPlan;
          job.designPlanValidation = designPlanValidation;
          voiceDowngraded = true;
          job.audioSubtitleStatus.voiceAvailable = false;
          job.audioSubtitleStatus.fallbackReason = reason;
          job.audioSubtitleStatus.status = "DEGRADED_OPTIONAL_AUDIO";
          job.warnings.push(
            `voice_preflight_downgrade: thoại không dùng được (${reason}: ${detail}) — ` +
              `đã hạ cấp ${gate.voicePreflight?.fromFormat ?? "C_explainer_voice"} → ${gate.voicePreflight?.toFormat ?? "B_hook_board"} music-only trước render, caption chữ thay narration. ` +
              "Muốn có thoại: cài python package edge-tts (pip install edge-tts) rồi tạo lại."
          );
          return planChanged;
        }
        // voice_only_unavailable | downgrade_failed: dừng sớm.
        job.audioSubtitleStatus.status = "AUDIO_MODE_UNSATISFIABLE";
        job.audioSubtitleStatus.fallbackReason = "AUDIO_MODE_UNSATISFIABLE";
        job.audioSubtitleStatus.actualAudioMode = null;
        job.audioSubtitleStatus.voiceAvailable = false;
        job.audioSubtitleStatus.audioValidation = {
          requestedMode: gate.effectiveAudioMode,
          actualMode: null,
          voiceUsed: false,
          voiceAvailable: false,
          musicAvailable: false,
          narrationTracks: 0,
          musicTracks: 0,
          satisfied: false,
          degraded: true,
          fallbackReason: "AUDIO_MODE_UNSATISFIABLE",
          checkedAt: new Date().toISOString(),
        };
        job.warnings.push(
          `AUDIO_MODE_UNSATISFIABLE: voice preflight failed before render (${reason}: ${detail}). ` +
            "Cài python package edge-tts (pip install edge-tts) và kiểm tra mạng/IP, hoặc chọn audioMode=music_only/voice_and_music để hạ cấp tự động."
        );
        throw Object.assign(
          new Error(
            gate.action === "voice_only_unavailable"
              ? `AUDIO_MODE_UNSATISFIABLE: VOICE_ONLY requested but voice preflight failed before render (${reason}). ` +
                "Install the python edge-tts package (pip install edge-tts) or choose voice_and_music/music_only."
              : `AUDIO_MODE_UNSATISFIABLE: voice preflight failed before render (${reason}) and Format C could not be downgraded to music-only; refusing to render a plan that would fail QA with FORMAT_C_VOICE_MISSING. ` +
                "Install the python edge-tts package (pip install edge-tts) or choose audioMode=music_only."
          ),
          { code: "AUDIO_MODE_UNSATISFIABLE", stage, recoverable: true }
        );
      };
      if (produceVideo) {
        const gate = await applyVoicePreflightGate({
          plan: designPlan,
          audioMode: resolveRenderAudioMode(),
          language: agentLanguage === "en" ? "en" : "vi",
          downgradeInput: voiceDowngradeInput(),
          preflightFn: voicePreflightFn,
        });
        applyVoiceGateResult(gate, "PLANNING" as M811JobState);
      }
      // Lát cắt 4: DesignPlan lái render thật — format quyết định thời
      // lượng/scene count khi người dùng không ép tường minh, representation
      // quyết định experienceType compose, binding mang timing/narration/
      // caption/cover/captionPost xuống export + đóng gói.
      const boardProvidesHookCaption = Boolean(
        findCuratedStemSpec(selection.selectedTopic)?.viralHookLines?.length
      );
      let designBinding = buildDesignPlanRenderBinding(designPlan, {
        explicitTextOverlay: normalizedCreateOptions.textOverlay ?? null,
        boardProvidesHookCaption,
      });
      job.designPlanRender = designBinding;
      if (!normalizedCreateOptions.durationExplicit) {
        durationTargetSec = designBinding.durationTargetSec;
      }
      if (!normalizedCreateOptions.sceneCountExplicit) {
        requestedSceneCount = designBinding.sceneCount;
      }
      job.warnings.push(...designBinding.notes.map((n) => `DESIGN_PLAN_RENDER: ${n}`));
      job.agentExecution = agentSession.buildSummary();
      recordStageDur("PLANNING", stageStart);

      // ── STAGE 4 & 5: GENERATING & COMPOSING (delegates directly to M8.10 -> M8.1-M8.8; zero duplicate engines) ──
      stageStart = performance.now();
      if (this.checkCancelled(job, stageStart)) return job;
      this.transition(
        job,
        "GENERATING",
        stageStart,
        "Executing domain models, visualizations & narration"
      );

      const injectDefect =
        opts._testDefect === "bitcoin_neural_poison" ||
        opts._testDefect === "subtitle_overflow" ||
        opts._testDefect === "invalid_si_unit"
          ? opts._testDefect
          : undefined;

      const m810Job = await this.m810.createOneClick({
              ownerId: job.tenantId,
              request: {
                topic: selection.selectedTopic,
                language: agentLanguage,
                audienceLevel: "intermediate",
                experienceType: designBinding.experienceType,
                outputFormat: "none",
                depth: "standard",
                seed: 42 + (previouslyProduced.length % 100),
                p1SemanticUnderstanding: job.p1SemanticUnderstanding ?? undefined,
                p1CreativeDirection: job.p1CreativeDirection ?? undefined,
                options: {
                  autoRepair: true,
                  preferLocalFreeProviders: true,
                  useCache: true,
                  simulateAudioFailure: opts._testDefect === "audio_failure",
                  simulateCoreModelFailure: opts._testDefect === "core_model_failure",
                  injectDefectForTest: injectDefect,
                  durationTargetSec,
                  sceneCount: requestedSceneCount,
                  designPlanStoryboard: designBinding.storyboard,
                },
              },
            });

      job.m810JobId = m810Job.jobId;
      job.semanticTruth = m810Job.semanticTruth ?? canonicalSemantic;
      job.skillRouting = m810Job.routingPlan;
      job.warnings.push(...m810Job.warnings);
      recordStageDur("GENERATING", stageStart);

      if (m810Job.status === "FAILED") {
        throw Object.assign(
          new Error(m810Job.error?.message ?? "Core model or generation stage failed"),
          { code: m810Job.error?.code ?? "CORE_GENERATION_FAILED", stage: "GENERATING" as M811JobState, recoverable: true }
        );
      }

      await agentSession.runVisualGenerator({
        topic: localizedAgentTopic,
        language: agentLanguage,
        sceneTitles: m810Job.experience?.scenes.map((sc) => sc.title) ?? [],
      });
      job.agentExecution = agentSession.buildSummary();

      // ── STAGE 5: COMPOSING ──
      stageStart = performance.now();
      if (this.checkCancelled(job, stageStart)) return job;
      this.transition(
        job,
        "COMPOSING",
        stageStart,
        "Composing 9:16 scenes & synchronized timeline"
      );

      if (m810Job.experience) {
        job.experienceId = m810Job.experience.experienceId;
        job.sceneCount = m810Job.experience.scenes.length;
        const mismatch = viralSceneCountMismatchWarning(
          selection.selectedTopic,
          m810Job.experience.scenes.length
        );
        if (mismatch) job.warnings.push(mismatch);
        const sessions = Object.values(m810Job.experience.controllerSessions);
        job.modelsExecuted = sessions.map((s) => ({
          engine: s.engineSource,
          modelId: s.modelId,
          outputsPreview: Object.fromEntries(Object.entries(s.outputs ?? {}).slice(0, 5)),
        }));
        const totalCues = m810Job.experience.scenes.reduce((n, sc) => n + sc.subtitleCues.length, 0);
        const audioStage = m810Job.stages.find((s) => s.stageId === "audio_subtitle_generation");
        const plannedAudioMode = designBinding.audioMode;
        job.audioSubtitleStatus = {
          ...job.audioSubtitleStatus,
          audioMode: plannedAudioMode,
          // Hạ cấp preflight: giữ requested gốc (voice_and_music) để
          // dashboard/QA thấy rõ đã hạ cấp, không ghi đè thành music_only.
          requestedAudioMode: voiceDowngraded
            ? (job.audioSubtitleStatus.requestedAudioMode ?? "voice_and_music")
            : plannedAudioMode,
          voiceUsed: false,
          musicTrackTitle: null,
          musicProvider: null,
          narrationTracks: 0,
          subtitleCues: totalCues,
          // Narration fallback chỉ là degraded khi plan thật sự cần thoại;
          // music_only tường minh thì MUSIC_ONLY là trạng thái đúng, không
          // phải suy giảm (test production-options kỳ vọng đúng như vậy).
          status: voiceDowngraded
            ? "DEGRADED_OPTIONAL_AUDIO"
            : plannedAudioMode === "music_only"
              ? "MUSIC_ONLY"
              : audioStage?.status === "COMPLETED_WITH_WARNING"
                ? "DEGRADED_OPTIONAL_AUDIO"
                : plannedAudioMode === "voice_and_music"
                  ? "NOT_GENERATED"
                  : "MUSIC_ONLY",
        };
      }
      job.versionId = m810Job.versionId ?? null;
      recordStageDur("COMPOSING", stageStart);

      // ── STAGE 6 & 7: VALIDATING & REPAIRING (M8.8 mandatory quality gate) ──
      stageStart = performance.now();
      if (this.checkCancelled(job, stageStart)) return job;
      this.transition(
        job,
        "VALIDATING",
        stageStart,
        "Evaluating mandatory M8.8 quality gate"
      );

      const qr = m810Job.qualityReport;
      if (!qr) {
        throw Object.assign(new Error("Missing M8.8 quality report"), {
          code: "MISSING_QUALITY_REPORT",
          stage: "VALIDATING" as M811JobState,
          recoverable: false,
        });
      }

      const criticalCount = qr.criticalIssues.length;
      const warnCount = qr.warnings.length;

      if (m810Job.repairAppliedCount > 0) {
        recordStageDur("VALIDATING", stageStart);
        const repStart = performance.now();
        this.transition(
          job,
          "REPAIRING",
          repStart,
          `Applied ${m810Job.repairAppliedCount} bounded safe automatic repair(s) and revalidated`
        );
        recordStageDur("REPAIRING", repStart);
        const revalStart = performance.now();
        this.transition(
          job,
          "VALIDATING",
          revalStart,
          "Re-verifying post-repair M8.8 release gate"
        );
        recordStageDur("REVALIDATING", revalStart);
      } else {
        recordStageDur("VALIDATING", stageStart);
      }

      const releaseDecision: "APPROVED" | "APPROVED_WITH_WARNINGS" | "BLOCKED" =
        qr.releaseGate.decision === "BLOCKED"
          ? "BLOCKED"
          : warnCount > 0
            ? "APPROVED_WITH_WARNINGS"
            : "APPROVED";

      job.quality = {
        reportId: qr.reportId,
        overallScore: qr.weightedScore,
        evidenceCoverage: qr.overallEvidenceCoverage,
        releaseDecision,
        criticalFailureCount: criticalCount,
        warningCount: warnCount,
        repairsApplied: m810Job.repairAppliedCount,
        repairIterations: m810Job.repairAppliedCount > 0 ? 1 : 0,
        revalidated: m810Job.repairAppliedCount > 0 ? qr.releaseGate.decision !== "BLOCKED" : true,
      };

      // ── AUTO-REPAIR (VALIDATING → REPAIRING → VALIDATING): Vietnamese compound split across subtitle cues ──
      if (selection.language.toLowerCase().startsWith("vi") && m810Job.experience) {
        const cueTexts = () =>
          m810Job.experience?.scenes.flatMap((sc) => sc.subtitleCues.map((c) => ({ text: c.text }))) ?? [];
        const preRepairAudit = auditVietnameseSubtitleCues(cueTexts());
        if (!preRepairAudit.passed) {
          const repStart = performance.now();
          this.transition(
            job,
            "REPAIRING",
            repStart,
            `Auto-repair: ${preRepairAudit.splitPairs.length} Vietnamese compound split(s) (${preRepairAudit.splitPairs.join(", ")})`
          );
          const repair = this.m810.repairExperienceSubtitleCues({
            jobId: m810Job.jobId,
            actor: { id: job.tenantId, role: "owner" },
            repair: (cues) => repairVietnameseCueBoundaries(cues),
          });
          const refreshed = this.m810.getJob(m810Job.jobId, { id: job.tenantId, role: "owner" });
          if (refreshed?.experience) m810Job.experience = refreshed.experience;
          const postRepairAudit = auditVietnameseSubtitleCues(cueTexts());
          job.warnings.push(...repair.repairs.map((r) => `Subtitle auto-repair: ${r}`));
          agentSession.recordSubtitleRepairLesson({
            jobId: job.jobId,
            splitPairs: preRepairAudit.splitPairs,
            repairNotes: repair.repairs,
          });
          recordStageDur("REPAIRING", repStart);
          const revalStart = performance.now();
          this.transition(
            job,
            "VALIDATING",
            revalStart,
            "Re-verifying subtitle cues after auto-repair"
          );
          recordStageDur("REVALIDATING_SUBTITLES", revalStart);
          if (!postRepairAudit.passed || repair.unresolved.length > 0) {
            throw Object.assign(
              new Error(
                `Subtitle compound split could not be auto-repaired: ${[...postRepairAudit.splitPairs, ...repair.unresolved].join(", ")}`
              ),
              { code: "SUBTITLE_COMPOUND_UNRESOLVED", stage: "VALIDATING" as M811JobState, recoverable: false }
            );
          }
        }
      }

      const allSubtitleCues =
        m810Job.experience?.scenes.flatMap((sc) => sc.subtitleCues.map((c) => ({ text: c.text }))) ?? [];
      await agentSession.runQaInspector({
        language: agentLanguage,
        expectedDurationSec: durationTargetSec,
        productionSuccess: releaseDecision !== "BLOCKED",
        subtitleCues: allSubtitleCues,
        liveResults: [
          {
            checkType: "m88_quality_gate",
            passed: releaseDecision !== "BLOCKED",
            details: `score=${qr.weightedScore}, decision=${releaseDecision}, critical=${criticalCount}, warnings=${warnCount}`,
          },
        ],
      });
      job.agentExecution = agentSession.buildSummary();

      if (m810Job.status === "BLOCKED" || qr.releaseGate.decision === "BLOCKED") {
        throw Object.assign(
          new Error(
            `M8.8 Quality Gate BLOCKED release (${criticalCount} critical failure(s)): ${qr.releaseGate.reason}`
          ),
          { code: "QUALITY_GATE_BLOCKED", stage: "VALIDATING" as M811JobState, recoverable: false }
        );
      }

      // ── STAGE 8: RENDERING (real decodable vertical 9:16 FFmpeg MP4 + FFprobe + frame decode) ──
      const jobArtifactDir = path.join(this.artifactsRoot, job.jobId);
      fs.mkdirSync(jobArtifactDir, { recursive: true });
      const qaFramesDir = path.join(jobArtifactDir, "qa_frames");
      const collectedArtifacts: M811ArtifactRecord[] = [];
      // Ghi artifact tăng dần: MP4 vừa render xong là lộ ra job record
      // + đĩa ngay, không chờ cuối SAVING. Trước vòng 4 job.artifacts
      // chỉ gán ở dòng cuối SAVING nên job FAILED tại SAVING giấu mất
      // video đã render (file có trên đĩa, dashboard không thấy).
      const publishArtifacts = () => {
        job.artifacts = [...collectedArtifacts];
        try {
          this.persistStore();
        } catch (err) {
          job.warnings.push(
            `ARTIFACT_PUBLISH_WARNING: không persist được artifact list (${err instanceof Error ? err.message : String(err)})`
          );
        }
      };
      const upsertArtifact = (record: M811ArtifactRecord) => {
        const idx = collectedArtifacts.findIndex((a) => a.kind === record.kind);
        if (idx >= 0) collectedArtifacts[idx] = record;
        else collectedArtifacts.push(record);
      };
      let renderedMp4Path: string | undefined;
      let renderedSrtPath: string | undefined;
      let loudnormApplied = false;
      let loudnormTargetLufs: number | undefined;
      let tiktokSafeZoneCompliant = true;
      let musicAttribution: M811MusicAttribution | null = null;
      let visualFrameQa: M811VisualFrameQaResult | null = null;
      let grokVisionQa: M811GrokVisionQaResult | null = null;
      let latestP1Verification: P1VerificationSummary | null = null;
      let latestScorecard: VideoScorecard | null = null;
      let latestOcr: OcrEvidenceResult | null = null;
      let loudnessMeasurement: M811AutonomousJob["loudnessMeasurement"] = null;
      let coverGenerated = false;
      let latestDeepInspect: { freezeEvents?: number; duplicatePairs?: number; durationSec?: number } | null = null;
      // Đọc qua getter: gán chỉ xảy ra trong closure deepInspectCached,
      // đọc trực tiếp bị TS thu hẹp thành null vĩnh viễn.
      const getLatestDeepInspect = () => latestDeepInspect;
      let recentMusicTracks: string[] = [];
      // Cache chuỗi frame theo SHA của MP4: cùng một bản render chỉ
      // decode frame một lần cho deep-inspect/OCR/cover; repair đổi MP4
      // thì SHA đổi và cache tự hết hạn. Trước vòng 4 SAVING decode lại
      // toàn bộ (M31 deep-inspect + silence/clipping + cover) dù QA vừa
      // làm xong, cộng knowledge prune đồng bộ — treo tới stage timeout.
      let renderedMp4Sha: string | null = null;
      let latestDeepReport: DeepMp4Report | null = null;
      let latestDeepSha: string | null = null;
      let coverSourceSha: string | null = null;
      const visualQaCache = new Map<string, M811VisualFrameQaResult>();
      const ocrCache = new Map<string, OcrEvidenceResult>();
      const refreshMp4Sha = (): string | null => {
        if (!renderedMp4Path || !fs.existsSync(renderedMp4Path)) return null;
        renderedMp4Sha = sha256File(renderedMp4Path);
        return renderedMp4Sha;
      };
      const deepInspectCached = async (): Promise<DeepMp4Report | null> => {
        if (!renderedMp4Path) return null;
        const sha = refreshMp4Sha();
        if (latestDeepReport && sha && latestDeepSha === sha) return latestDeepReport;
        const report = await runAux("deep_inspect", () =>
          deepInspectMp4(renderedMp4Path!, qaFramesDir)
        );
        if (!report) return null;
        latestDeepReport = report;
        latestDeepSha = sha;
        latestDeepInspect = {
          freezeEvents: report.freezeEvents,
          duplicatePairs: report.duplicatePairs,
          durationSec: report.durationSec,
        };
        return report;
      };
      const runVisualFrameQaCached = async (
        sceneCount: number
      ): Promise<M811VisualFrameQaResult> => {
        const sha = refreshMp4Sha();
        if (sha && visualQaCache.has(sha)) return visualQaCache.get(sha)!;
        const result = await runAux("visual_frame_qa", () =>
          runVisualFrameQa({
            mp4Path: renderedMp4Path!,
            sceneCount,
            durationSec: durationTargetSec,
          })
        );
        // Timeout/lỗi frame QA = SKIPPED trung thực, không chặn job và
        // không mặc định PASS.
        const settled: M811VisualFrameQaResult = result ?? {
          status: "SKIPPED",
          openingLuma: null,
          openingNotBlack: null,
          avgSceneDelta: null,
          scenesVisuallyDistinct: null,
          motionDelta: null,
          motionDetected: null,
          sampledTimestampsSec: [],
          layoutQa: null,
          warnings: ["Visual Frame QA quá ngân sách/lỗi — bỏ qua bằng chứng frame"],
          checkedAt: new Date().toISOString(),
        };
        if (sha) visualQaCache.set(sha, settled);
        return settled;
      };
      const runOcrCached = async (
        expectedTexts: string[]
      ): Promise<OcrEvidenceResult> => {
        const sha = refreshMp4Sha() ?? "no-mp4";
        const key = `${sha}|${expectedTexts.join("|")}`;
        if (ocrCache.has(key)) return ocrCache.get(key)!;
        const budgetMs =
          this.savingAuxOptions?.budgetsMs?.ocr ?? resolveSavingAuxBudgetMs("ocr");
        const result =
          (await runAux("ocr", () =>
            runOcrEvidence({ framesDir: qaFramesDir, expectedTexts, budgetMs })
          )) ??
          ({
            status: "UNAVAILABLE",
            tool: null,
            framesChecked: 0,
            expectedTexts,
            foundTexts: [],
            detail: "OCR quá ngân sách/lỗi — bằng chứng OCR bỏ qua, QA còn lại vẫn giữ",
            checkedAt: new Date().toISOString(),
          } satisfies OcrEvidenceResult);
        ocrCache.set(key, result);
        return result;
      };

      if (produceVideo) {
        stageStart = performance.now();
        if (this.checkCancelled(job, stageStart)) return job;
        recentMusicTracks = [...this.jobs.values()]
          .filter(
            (j) =>
              j.tenantId === job.tenantId &&
              j.state === "COMPLETED" &&
              j.audioSubtitleStatus?.musicTrackTitle
          )
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 12)
          .map((j) => String(j.audioSubtitleStatus.musicTrackTitle));

        // RENDERING resolve lại audio mode từ nguồn sự thật (explicit >
        // env > curated topic > preferViralFormats) thay vì tin mù
        // designBinding: plan có thể ép voice cho sourced Format C dù
        // người dùng/env/preferViralFormats nói khác. Kết quả resolve
        // thắng và được ghi ngược vào binding để export options, QA và
        // repair cùng nhìn một mode.
        let requestedAudioMode = voiceDowngraded
          ? "music_only"
          : resolveRenderAudioMode();
        // Cổng voice preflight LẠI ở RENDERING với mode vừa resolve:
        // mode render có thể lệch plan lúc PLANNING (env/topic/explicit
        // đổi, plan B bị ép voice, plan C bị ép music_only) — đường
        // bypass của job băng nổi. Verdict ok đã có thì không synth lại;
        // chưa có/hỏng thì hạ cấp plan+binding ngay tại đây, trước export.
        const renderGate = await applyVoicePreflightGate({
          plan: designPlan,
          audioMode: requestedAudioMode,
          language: agentLanguage === "en" ? "en" : "vi",
          downgradeInput: voiceDowngradeInput(),
          priorPreflight: job.audioSubtitleStatus.voicePreflight ?? null,
          preflightFn: voicePreflightFn,
        });
        const renderPlanChanged = applyVoiceGateResult(
          renderGate,
          "RENDERING" as M811JobState
        );
        requestedAudioMode = renderGate.effectiveAudioMode;
        if (renderPlanChanged) {
          designBinding = buildDesignPlanRenderBinding(designPlan, {
            explicitTextOverlay: normalizedCreateOptions.textOverlay ?? null,
            boardProvidesHookCaption,
          });
          job.designPlanRender = designBinding;
          job.warnings.push(...designBinding.notes.map((n) => `DESIGN_PLAN_RENDER: ${n}`));
        }
        if (designBinding.audioMode !== requestedAudioMode) {
          designBinding.audioMode = requestedAudioMode;
          job.designPlanRender = designBinding;
        }

                this.transition(
                  job,
                  "RENDERING",
                  stageStart,
                  requestedAudioMode === "voice_and_music"
                    ? "Rendering 9:16 MP4 (Voice + Music: Edge TTS + ducked BGM) via local FFmpeg & FFprobe"
                    : requestedAudioMode === "voice_only"
                      ? "Rendering 9:16 MP4 (Voice Only, no music) via local FFmpeg & FFprobe"
                      : "Rendering 9:16 MP4 (Music Only, no voice) via local FFmpeg & FFprobe"
                );

                const mp4Export = await this.m810.exportFromJob({
                  signal: jobSignal,
                  jobId: job.m810JobId!,
                  actor: { id: job.tenantId, role: "owner" },
                  formatId: "video_mp4",
                  options: {
                    aspectRatio: "9:16",
                    width: 1080,
                    height: 1920,
                    fps: resolveM811RenderFps(),
                    bitrateKbps: 5500,
                    includeSubtitles: true,
                    includeAudio: true,
                                        locale: agentLanguage === "en" ? "en" : "vi",
                                        excludeMusicTracks: recentMusicTracks,
                                        // DesignPlan binding lái audio/timing/
                                        // narration/caption/overlay (lát 4).
                                        ...designPlanExportOptions(designBinding),
                                        acknowledgeWarnings: true,
                                        _testTtsUnavailable: opts._testTtsUnavailable === true,
                                      },
                });

                if (mp4Export.status !== "COMPLETED" || !mp4Export.validation?.valid) {
                  throw Object.assign(
                    new Error(
                      `MP4 render/validation failed: ${mp4Export.error?.message ?? mp4Export.validation?.checksFailed.join("; ") ?? "unknown"}`
                    ),
                    { code: "VIDEO_RENDER_FAILED", stage: "RENDERING" as M811JobState, recoverable: true }
                  );
                }

                const valMeta = (mp4Export.validation?.metadata ?? {}) as Record<string, unknown>;
                loudnormApplied = Boolean(valMeta.loudnormApplied ?? false);
                loudnormTargetLufs = typeof valMeta.loudnormTargetLufs === "number" ? valMeta.loudnormTargetLufs : undefined;
                tiktokSafeZoneCompliant = valMeta.tiktokSafeZoneCompliant !== false;
                if (valMeta.p1VerificationSummary && typeof valMeta.p1VerificationSummary === "object") {
                  latestP1Verification = valMeta.p1VerificationSummary as P1VerificationSummary;
                  job.p1FrameVerification = latestP1Verification;
                }
                if (typeof valMeta.loudnessLufs === "number") {
                  loudnessMeasurement = {
                    loudnessLufs: valMeta.loudnessLufs,
                    truePeakDbtp: typeof valMeta.truePeakDbtp === "number" ? valMeta.truePeakDbtp : null,
                    loudnessRangeLu: typeof valMeta.loudnessRangeLu === "number" ? valMeta.loudnessRangeLu : null,
                    measuredAt: new Date().toISOString(),
                  };
                  job.loudnessMeasurement = loudnessMeasurement;
                }

                const actualVoiceUsed = Boolean(valMeta.voiceUsed ?? false);
                const rawActualAudioMode =
                  typeof valMeta.actualAudioMode === "string" ? valMeta.actualAudioMode : valMeta.audioMode;
                const actualAudioMode: M811AudioMode =
                  rawActualAudioMode === "voice_only" && actualVoiceUsed
                    ? "voice_only"
                    : rawActualAudioMode === "voice_and_music" && actualVoiceUsed
                      ? "voice_and_music"
                      : "music_only";
                const voiceFellBack =
                                  (requestedAudioMode === "voice_and_music" && actualAudioMode === "music_only") ||
                                  (requestedAudioMode === "voice_only" && actualAudioMode !== "voice_only");
                                const voiceAvailable = Boolean(valMeta.voiceAvailable ?? actualVoiceUsed);
                const musicAvailable = Boolean(valMeta.musicAvailable ?? actualAudioMode !== "voice_only");
                const fallbackReason =
                  typeof valMeta.fallbackReason === "string" ? valMeta.fallbackReason : voiceFellBack ? "VOICE_UNAVAILABLE" : null;
                job.audioSubtitleStatus.requestedAudioMode = voiceDowngraded
                  ? (job.audioSubtitleStatus.requestedAudioMode ?? "voice_and_music")
                  : requestedAudioMode;
                job.audioSubtitleStatus.audioMode = actualAudioMode;
                job.audioSubtitleStatus.voiceUsed = actualVoiceUsed;
                job.audioSubtitleStatus.voiceAvailable = voiceAvailable;
                job.audioSubtitleStatus.musicAvailable = musicAvailable;
                job.audioSubtitleStatus.fallbackReason =
                  fallbackReason ??
                  (voiceDowngraded
                    ? (job.audioSubtitleStatus.voicePreflight?.reason ?? "EDGE_TTS_UNAVAILABLE")
                    : null);
                job.audioSubtitleStatus.narrationTracks = actualVoiceUsed ? 1 : 0;
                job.audioSubtitleStatus.status = actualVoiceUsed
                  ? "READY"
                  : voiceFellBack || voiceDowngraded
                    ? "DEGRADED_OPTIONAL_AUDIO"
                    : "MUSIC_ONLY";
                job.audioSubtitleStatus.audioValidation = {
                                  requestedMode: requestedAudioMode,
                                  actualMode: actualAudioMode,
                                  voiceUsed: actualVoiceUsed,
                                  voiceAvailable,
                                  musicAvailable,
                                  narrationTracks: actualVoiceUsed ? 1 : 0,
                                  musicTracks: musicAvailable ? 1 : 0,
                                  satisfied: actualAudioMode === requestedAudioMode,
                                  degraded: actualAudioMode !== requestedAudioMode,
                                  fallbackReason,
                                  checkedAt: new Date().toISOString(),
                                };
                                job.audioSubtitleStatus.actualAudioMode = actualAudioMode;
                if (voiceFellBack) {
                                  job.warnings.push(
                                    requestedAudioMode === "voice_only"
                                      ? `create_voice_mode_failure: requested voice_only but render completed ${actualAudioMode}`
                                      : "create_voice_fallback: requested voice_and_music but render completed music_only (no usable narration track)"
                                  );
                                }
                // Lưới an toàn cuối: preflight qua nhưng provider chết
                // giữa synth dài → render music_only trong khi plan vẫn
                // C. Hạ cấp plan C→B ngay trước QA (ghi rõ trong
                // voicePreflight/warning/provenance) để không còn
                // critical FORMAT_C_VOICE_MISSING sau render vì thiếu
                // provider; trạng thái vẫn DEGRADED trung thực.
                if (
                  voiceFellBack &&
                  requestedAudioMode === "voice_and_music" &&
                  designPlan.format === "C_explainer_voice"
                ) {
                  const downgradedPlan = downgradeDesignPlanToMusicOnly(
                    designPlan,
                    voiceDowngradeInput()
                  );
                  if (downgradedPlan) {
                    const downgradedValidation = validateDesignPlan(
                      downgradedPlan,
                      topicBrief
                    );
                    if (downgradedValidation.gate !== "blocked") {
                      designPlan = downgradedPlan;
                      designPlanValidation = downgradedValidation;
                      job.designPlan = designPlan;
                      job.designPlanValidation = designPlanValidation;
                      designBinding = buildDesignPlanRenderBinding(designPlan, {
                        explicitTextOverlay: normalizedCreateOptions.textOverlay ?? null,
                        boardProvidesHookCaption,
                      });
                      job.designPlanRender = designBinding;
                      voiceDowngraded = true;
                      job.audioSubtitleStatus.voicePreflight = {
                        ...(job.audioSubtitleStatus.voicePreflight ?? {
                          ok: false,
                          voice:
                            agentLanguage === "en"
                              ? "en-US-JennyNeural"
                              : "vi-VN-HoaiMyNeural",
                          cached: false,
                          checkedAt: new Date().toISOString(),
                        }),
                        ok: false,
                        reason: fallbackReason ?? "EDGE_TTS_UNAVAILABLE",
                        error:
                          "Provider thoại hỏng trong lúc render dù preflight đã qua; hạ cấp C→B trước QA",
                        downgraded: true,
                        fromFormat: "C_explainer_voice",
                        toFormat: "B_hook_board",
                      };
                      job.audioSubtitleStatus.fallbackReason =
                        fallbackReason ?? "EDGE_TTS_UNAVAILABLE";
                      job.audioSubtitleStatus.status = "DEGRADED_OPTIONAL_AUDIO";
                      job.warnings.push(
                        "voice_preflight_downgrade: provider thoại hỏng giữa render — đã hạ cấp Format C → B music-only trước QA, caption chữ thay narration"
                      );
                    }
                  }
                }
                                if (requestedAudioMode === "voice_only" && actualAudioMode !== "voice_only") {
                                                  job.audioSubtitleStatus.status = "AUDIO_MODE_UNSATISFIABLE";
                                                  throw Object.assign(
                                                    new Error(
                                                      `AUDIO_MODE_UNSATISFIABLE: VOICE_ONLY requested but render produced ${actualAudioMode}${
                                                        typeof valMeta.fallbackReason === "string" ? ` (${valMeta.fallbackReason})` : ""
                                                      }`
                                                    ),
                                                    { code: "AUDIO_MODE_UNSATISFIABLE", stage: "RENDERING" as M811JobState, recoverable: false }
                                                  );
                                                }
                        if (typeof valMeta.musicTrackTitle === "string" && valMeta.musicTrackTitle.length > 0) {
          job.audioSubtitleStatus.musicTrackTitle = valMeta.musicTrackTitle;
        }
        if (typeof valMeta.musicProvider === "string" && valMeta.musicProvider.length > 0) {
          job.audioSubtitleStatus.musicProvider = valMeta.musicProvider;
        }
        musicAttribution = buildMusicAttribution({
          title: typeof valMeta.musicTrackTitle === "string" ? valMeta.musicTrackTitle : null,
          provider: typeof valMeta.musicProvider === "string" ? valMeta.musicProvider : null,
          author: typeof valMeta.musicAuthor === "string" ? valMeta.musicAuthor : null,
          license: typeof valMeta.musicLicense === "string" ? valMeta.musicLicense : null,
          licenseUrl: typeof valMeta.musicLicenseUrl === "string" ? valMeta.musicLicenseUrl : null,
          sourceUrl: typeof valMeta.musicSourceUrl === "string" ? valMeta.musicSourceUrl : null,
        });
        job.musicAttribution = musicAttribution;

        for (const art of mp4Export.artifacts) {
          let srcPath = art.internalPath;
          if (!srcPath || !fs.existsSync(srcPath)) {
            try {
              srcPath = this.exporter.resolveAuthorizedDownload({
                jobId: mp4Export.jobId,
                artifactId: art.artifactId,
                actor: { id: job.tenantId, role: "owner" },
              }).filePath;
            } catch {
              continue;
            }
          }
          if (!srcPath || !fs.existsSync(srcPath)) continue;
          const destPath = path.join(jobArtifactDir, path.basename(art.fileName));
          fs.copyFileSync(srcPath, destPath);
          const kind: M811ArtifactRecord["kind"] = art.fileName.endsWith(".mp4")
            ? "video_mp4"
            : art.fileName.endsWith(".srt")
              ? "subtitle_srt"
              : "frame_preview_png";
          if (kind === "video_mp4") renderedMp4Path = destPath;
          if (kind === "subtitle_srt") renderedSrtPath = destPath;
          collectedArtifacts.push({
            artifactId: `${job.jobId}_${kind}`,
            jobId: job.jobId,
            kind,
            fileName: path.basename(art.fileName),
            filePath: destPath,
            mimeType: art.mimeType,
            bytes: fs.statSync(destPath).size,
            sha256: sha256File(destPath),
            validationStatus: "VALID",
            validationChecks: mp4Export.validation.checksPassed,
            mediaDetails:
              kind === "video_mp4"
                ? {
                    width: Number(valMeta.width ?? 1080),
                    height: Number(valMeta.height ?? 1920),
                    durationSec: Number(valMeta.durationSec ?? 0),
                    fps: Number(valMeta.fps ?? 60),
                    videoCodec: String(valMeta.videoCodec ?? "h264"),
                    audioCodec: String(valMeta.audioCodec ?? "aac"),
                    frameDecoded: Boolean(valMeta.frameDecoded ?? true),
                    audioMode: actualAudioMode,
                                        voiceUsed: actualVoiceUsed,
                                        voiceAvailable,
                                        musicAvailable,
                                        fallbackReason,
                                        musicTrackTitle:
                      typeof valMeta.musicTrackTitle === "string" ? valMeta.musicTrackTitle : undefined,
                    musicProvider:
                      typeof valMeta.musicProvider === "string" ? valMeta.musicProvider : undefined,
                    loudnormApplied,
                    loudnormTargetLufs,
                    tiktokSafeZoneCompliant,
                  }
                : undefined,
            createdAt: new Date().toISOString(),
          });
        }
        if (!renderedMp4Path || !fs.existsSync(renderedMp4Path)) {
          throw Object.assign(
            new Error("RENDER_NO_MP4: render finished without a valid MP4 artifact"),
            { code: "RENDER_NO_MP4", stage: "RENDERING", recoverable: true },
          );
        }
        // Video đã render+validate: lộ ra dashboard ngay từ đây.
        refreshMp4Sha();
        publishArtifacts();
        await agentSession.runVideoGenerator({
          m811Stage: "RENDERING",
          renderedMp4Path,
          sceneCount: job.sceneCount,
          audioMode: requestedAudioMode,
        });
        job.agentExecution = agentSession.buildSummary();
        recordStageDur("RENDERING", stageStart);
      } else {
        const composeAudioMode = designBinding.audioMode;
        await agentSession.runVideoGenerator({
          m811Stage: "COMPOSING",
          sceneCount: job.sceneCount,
          audioMode: composeAudioMode,
        });
        job.agentExecution = agentSession.buildSummary();
      }

      // Post-render vision QA (qa_frames + Grok) must complete before offline export packaging.
      if (renderedMp4Path && m810Job.experience) {
        const subtitlesPath = path.join(jobArtifactDir, "subtitles.srt");
        if (renderedSrtPath && fs.existsSync(renderedSrtPath) && !fs.existsSync(subtitlesPath)) {
          fs.copyFileSync(renderedSrtPath, subtitlesPath);
        }

        const hasQaFrameImages =
          fs.existsSync(qaFramesDir) &&
          fs.readdirSync(qaFramesDir).some((f) => /\.(png|jpe?g|webp)$/i.test(f));
        if (!hasQaFrameImages) {
          await deepInspectCached();
        }

        visualFrameQa = await runVisualFrameQaCached(m810Job.experience.scenes.length);
        if (visualFrameQa.warnings.length > 0) {
          for (const w of visualFrameQa.warnings) job.warnings.push(w);
        }
        job.visualFrameQa = visualFrameQa;

        const runGrokQa =
          Boolean(opts._testGrokVisionBlocked) ||
          Boolean(opts._testGrokVisionHighWarn) ||
          isGrokVisionQaEnabled();
        if (runGrokQa) {
          const subtitleExcerpt = fs.existsSync(subtitlesPath)
            ? fs.readFileSync(subtitlesPath, "utf8")
            : m810Job.experience.scenes.flatMap((sc) => sc.subtitleCues.map((c) => c.text)).join(" ");
          if (opts._testGrokVisionBlocked) {
            grokVisionQa = {
              status: "BLOCKED",
              model: "test-hook",
              provider: "xai",
              framesReviewed: [],
              findings: [
                {
                  severity: "High",
                  category: "other",
                  location: "test",
                  finding: "Simulated Grok Vision QA block for pipeline ordering test",
                },
              ],
              highCount: 1,
              mediumCount: 0,
              lowCount: 0,
              reviewerSummary: "Simulated BLOCKED (test hook)",
              checkedAt: new Date().toISOString(),
            };
          } else if (opts._testGrokVisionHighWarn) {
            grokVisionQa = {
              status: "WARN",
              model: "test-hook",
              provider: "xai",
              framesReviewed: [],
              findings: [
                {
                  severity: "High",
                  category: "subtitle",
                  location: "test",
                  finding: "Simulated High finding (non-blocking) for TikTok auto-publish skip test",
                },
              ],
              highCount: 1,
              mediumCount: 0,
              lowCount: 0,
              reviewerSummary: "Simulated WARN with 1 High finding (test hook)",
              checkedAt: new Date().toISOString(),
            };
          } else {
            grokVisionQa = await runGrokVisionQa({
              qaFramesDir,
              topic: selection.selectedTopic,
              domain: selection.domain,
              subtitleExcerpt,
            });
          }
          agentSession.recordGrokVisionQa(grokVisionQa);
          job.agentExecution = agentSession.buildSummary();
          if (!opts._testGrokVisionBlocked && !opts._testGrokVisionHighWarn) {
            try {
              const learned = learnFromGrokVisionQa(grokVisionQa);
              if (learned.addedCompounds.length > 0 || learned.addedLabels.length > 0) {
                const parts: string[] = [];
                if (learned.addedCompounds.length > 0) {
                  parts.push(`${learned.addedCompounds.length} vi compound(s): ${learned.addedCompounds.join(", ")}`);
                }
                if (learned.addedLabels.length > 0) {
                  parts.push(`${learned.addedLabels.length} label(s): ${learned.addedLabels.join(", ")}`);
                }
                job.warnings.push(`M8.11 dynamic QA learner saved ${parts.join("; ")}`);

                // 1. Repair experience subtitle cues using the newly learned compounds
                try {
                  this.m810.repairExperienceSubtitleCues({
                    jobId: m810Job.jobId,
                    actor: { id: job.tenantId, role: "owner" },
                    repair: (cues) => repairVietnameseCueBoundaries(cues),
                  });
                  const refreshed = this.m810.getJob(m810Job.jobId, { id: job.tenantId, role: "owner" });
                  if (refreshed?.experience) m810Job.experience = refreshed.experience;
                } catch (repErr) {
                  job.warnings.push(
                    `Grok auto-repair subtitle cue pass warning: ${repErr instanceof Error ? repErr.message : String(repErr)}`
                  );
                }

                // 2. Re-render vertical MP4 ONCE (max 1 repair pass) to overwrite renderedMp4Path + subtitles.srt
                try {
                  // Re-render cũng qua cổng voice preflight (verdict ok
                  // đã có thì không synth lại; provider chết giữa chừng
                  // thì hạ cấp binding trước khi export lại).
                  const grokGate = await applyVoicePreflightGate({
                    plan: designPlan,
                    audioMode: designBinding.audioMode,
                    language: agentLanguage === "en" ? "en" : "vi",
                    downgradeInput: voiceDowngradeInput(),
                    priorPreflight: job.audioSubtitleStatus.voicePreflight ?? null,
                    preflightFn: voicePreflightFn,
                  });
                  if (applyVoiceGateResult(grokGate, "RENDERING" as M811JobState)) {
                    designBinding = buildDesignPlanRenderBinding(designPlan, {
                      explicitTextOverlay: normalizedCreateOptions.textOverlay ?? null,
                      boardProvidesHookCaption,
                    });
                    job.designPlanRender = designBinding;
                  }
                  if (designBinding.audioMode !== grokGate.effectiveAudioMode) {
                    designBinding.audioMode = grokGate.effectiveAudioMode;
                    job.designPlanRender = designBinding;
                  }
                  const repairedExport = await this.m810.exportFromJob({
                    signal: jobSignal,
                    jobId: job.m810JobId!,
                    actor: { id: job.tenantId, role: "owner" },
                    formatId: "video_mp4",
                    options: {
                      aspectRatio: "9:16",
                      width: 1080,
                      height: 1920,
                      fps: resolveM811RenderFps(),
                      bitrateKbps: 5500,
                      includeSubtitles: true,
                      includeAudio: true,
                      locale: agentLanguage === "en" ? "en" : "vi",
                      excludeMusicTracks: recentMusicTracks,
                      ...designPlanExportOptions(designBinding),
                      acknowledgeWarnings: true,
                      _testTtsUnavailable: opts._testTtsUnavailable === true,
                    },
                  });

                  if (repairedExport.status === "COMPLETED" && repairedExport.validation?.valid) {
                    for (const art of repairedExport.artifacts) {
                      let srcPath = art.internalPath;
                      if (!srcPath || !fs.existsSync(srcPath)) {
                        try {
                          srcPath = this.exporter.resolveAuthorizedDownload({
                            jobId: repairedExport.jobId,
                            artifactId: art.artifactId,
                            actor: { id: job.tenantId, role: "owner" },
                          }).filePath;
                        } catch {
                          continue;
                        }
                      }
                      if (!srcPath || !fs.existsSync(srcPath)) continue;
                      const isMp4 = art.fileName.endsWith(".mp4");
                      const isSrt = art.fileName.endsWith(".srt");
                      const destPath = isMp4
                        ? renderedMp4Path
                        : path.join(jobArtifactDir, path.basename(art.fileName));
                      fs.copyFileSync(srcPath, destPath);
                      if (isSrt) {
                        renderedSrtPath = destPath;
                        fs.copyFileSync(srcPath, subtitlesPath);
                      }
                      const kind: M811ArtifactRecord["kind"] = isMp4
                        ? "video_mp4"
                        : isSrt
                          ? "subtitle_srt"
                          : "frame_preview_png";
                      const existingArt = collectedArtifacts.find((a) => a.kind === kind);
                      if (existingArt) {
                        existingArt.filePath = destPath;
                        existingArt.bytes = fs.statSync(destPath).size;
                        existingArt.sha256 = sha256File(destPath);
                        existingArt.createdAt = new Date().toISOString();
                      }
                    }

                    // Clear old qa_frames before refreshing from the repaired MP4
                    if (fs.existsSync(qaFramesDir)) {
                      for (const f of fs.readdirSync(qaFramesDir)) {
                        if (/\.(png|jpe?g|webp)$/i.test(f)) {
                          try {
                            fs.unlinkSync(path.join(qaFramesDir, f));
                          } catch {
                            // ignore
                          }
                        }
                      }
                    }
                    // MP4 đã đổi sau repair: SHA mới làm cache hết hạn,
                    // deep-inspect trích frame tươi cho Grok/OCR.
                    await deepInspectCached();
                    publishArtifacts();

                    // Re-run Grok Vision QA ONCE after the single repair pass
                    const updatedSubtitleExcerpt = fs.existsSync(subtitlesPath)
                      ? fs.readFileSync(subtitlesPath, "utf8")
                      : m810Job.experience.scenes.flatMap((sc) => sc.subtitleCues.map((c) => c.text)).join(" ");
                    grokVisionQa = await runGrokVisionQa({
                      qaFramesDir,
                      topic: selection.selectedTopic,
                      domain: selection.domain,
                      subtitleExcerpt: updatedSubtitleExcerpt,
                    });
                    agentSession.recordGrokVisionQa(grokVisionQa);
                    job.agentExecution = agentSession.buildSummary();

                    job.warnings.push(
                      `Grok auto-repair re-rendered video after learning ${learned.addedCompounds.length} compound(s), ${learned.addedLabels.length} label(s)`
                    );
                  } else {
                    job.warnings.push(
                      `Grok auto-repair re-render skipped: ${repairedExport.error?.message ?? "validation warning"}`
                    );
                  }
                } catch (rerenderErr) {
                  job.warnings.push(
                    `Grok auto-repair re-render failed: ${rerenderErr instanceof Error ? rerenderErr.message : String(rerenderErr)}`
                  );
                }
              }
            } catch (learnErr) {
              job.warnings.push(
                `M8.11 dynamic QA learner skipped: ${learnErr instanceof Error ? learnErr.message : String(learnErr)}`
              );
            }
          }
          if (grokVisionQa.findings.length > 0) {
            for (const f of grokVisionQa.findings) {
              const alreadyLogged = job.warnings.some(
                (w) => w.startsWith("Grok Vision QA [") && w.endsWith(`: ${f.finding}`)
              );
              if (!alreadyLogged) {
                job.warnings.push(`Grok Vision QA [${f.severity}] ${f.location}: ${f.finding}`);
              }
            }
          }
          if (grokVisionQa.status === "BLOCKED") {
            throw Object.assign(new Error(`Grok Vision QA BLOCKED: ${grokVisionQa.reviewerSummary}`), {
              code: "GROK_VISION_QA_BLOCKED",
              stage: "RENDERING" as M811JobState,
              recoverable: false,
            });
          }
        }
        job.grokVisionQa = grokVisionQa;
      }

      const subtitleTimingForVerification = () => {
        if (!renderedSrtPath || !fs.existsSync(renderedSrtPath)) return undefined;
        try {
          return analyzeSubtitleTiming(
            fs.readFileSync(renderedSrtPath, "utf8"),
            durationTargetSec,
                        job.tiktokIntegration?.mediaVerification?.mp4DeepInspect?.durationSec ??
                                      durationTargetSec
          );
        } catch {
          return undefined;
        }
      };

      let unifiedVerification: UnifiedVerificationReport = runUnifiedContentVerification({
        topic: selection.selectedTopic,
        domain: selection.domain,
        subtitleCues:
          m810Job.experience?.scenes.flatMap((sc) => sc.subtitleCues.map((c) => ({ text: c.text }))) ?? [],
        narrationTexts:
          m810Job.experience?.scenes.flatMap((sc) => sc.narrationSegments.map((n) => n.text)) ?? [],
        statPills: [],
        claims: job.research?.establishedFacts ?? [],
        visualFrameQa,
                mp4DeepInspect: {
                          ...(getLatestDeepInspect() ?? job.tiktokIntegration?.mediaVerification?.mp4DeepInspect ?? {}),
                          durationSec:
                            getLatestDeepInspect()?.durationSec ??
                            job.tiktokIntegration?.mediaVerification?.mp4DeepInspect?.durationSec ??
                            durationTargetSec,
                        },
                                                grokVisionQa,
                                                expectedDurationSec: durationTargetSec,
                                                subtitleTiming: subtitleTimingForVerification(),
                                                audio: job.audioSubtitleStatus.audioValidation,
                                                expectedArtifacts: collectedArtifacts.map((a) => ({ path: a.filePath, required: true })),
                                                m88QualityReport: m810Job.qualityReport,
                                              });
      job.unifiedVerification = unifiedVerification;
            if (unifiedVerification.status === "BLOCKED") {
              job.warnings.push(
                `Unified Verification BLOCKED: ${unifiedVerification.highCount} High issue(s) prevent TikTok auto-publish; release gate is not APPROVED`
              );
              if (job.quality) {
                job.quality = {
                  ...job.quality,
                  releaseDecision: "BLOCKED",
                  criticalFailureCount: Math.max(job.quality.criticalFailureCount, unifiedVerification.highCount),
                  warningCount: Math.max(job.quality.warningCount, unifiedVerification.mediumCount),
                                  };
                                }
                              } else if (unifiedVerification.status === "WARN") {
                                job.warnings.push(
                                  `Unified Verification WARN: ${unifiedVerification.mediumCount} media warning(s); release is not fully clean`
                                );
                                if (job.quality && job.quality.releaseDecision === "APPROVED") {
                                  job.quality = {
                                    ...job.quality,
                                    releaseDecision: "APPROVED_WITH_WARNINGS",
                                    warningCount: Math.max(job.quality.warningCount, unifiedVerification.mediumCount),
                                  };
                                }
                              }

      // ── QAReport hợp nhất + vòng tự sửa có giới hạn (lát cắt 3) ──
      // Tổng hợp M8.8/unified/visual frame/P1.3/vision thành qa-report.v1.
      // Repair thật trong lifecycle chỉ áp cho lỗi overlay chữ an toàn:
      // sửa DesignPlan → re-render MP4 với cues mới → chạy lại visual QA +
      // unified verifier → chấm lại, tối đa 3 vòng, giữ best-so-far (backup
      // MP4 theo vòng). Lỗi khác được planner ghi nhận nhưng không vá mù.
      let qaReports: QAReport[] = [];
      let repairActions: RepairAction[] = [];
      const buildJobQaReport = (round: number): QAReport =>
        buildQaReport({
          jobId: job.jobId,
          round,
          mp4Sha256: renderedMp4Sha ?? refreshMp4Sha(),
          topicBrief: job.topicBrief ?? null,
          designPlan: job.designPlan ?? null,
          designPlanValidation: job.designPlanValidation ?? null,
          m88QualityReport: m810Job.qualityReport,
          unifiedVerification,
          visualFrameQa,
          grokVisionQa,
          p1FrameVerification: latestP1Verification,
          scorecard: latestScorecard,
          ocr: latestOcr,
          audio: {
            actualAudioMode: job.audioSubtitleStatus.actualAudioMode ?? null,
            voiceUsed: job.audioSubtitleStatus.voiceUsed,
            musicAvailable: job.audioSubtitleStatus.musicAvailable,
            fallbackReason: job.audioSubtitleStatus.fallbackReason ?? null,
            loudnormApplied,
            loudnessLufs: loudnessMeasurement?.loudnessLufs ?? null,
            truePeakDbtp: loudnessMeasurement?.truePeakDbtp ?? null,
          },
          subtitleTiming: subtitleTimingForVerification() ?? null,
          safeZoneCompliant: tiktokSafeZoneCompliant,
          packaging: {
            coverPresent: fs.existsSync(path.join(jobArtifactDir, "cover.png")),
            captionPresent: true,
            hashtagsCount: 3,
            // Attribution đủ khi có license xác định (Pixabay/CC0/ffmpeg_local
            // đều có license trong provenance); creditLine chỉ bắt buộc với
            // incompetech nên không dùng làm điều kiện duy nhất.
            musicAttributionPresent: Boolean(
              musicAttribution?.license &&
                musicAttribution.license !== "Royalty-free / local track"
            ),
            commentPromptPresent: Boolean(job.designPlan?.loopOrCommentPrompt?.trim()),
          },
          durationSec: getLatestDeepInspect()?.durationSec ?? durationTargetSec,
          targetDurationSec: durationTargetSec,
        });
      if (renderedMp4Path && fs.existsSync(renderedMp4Path)) {
        // Cover từ DesignPlan trước QA để packaging evidence là thật.
        // Ghi SHA nguồn: SAVING chỉ vẽ lại cover khi repair đã đổi MP4.
        const coverPathEarly = path.join(jobArtifactDir, "cover.png");
        coverGenerated =
          (await runAux("cover", () =>
            generateTikTokCoverImage(
              renderedMp4Path!,
              coverPathEarly,
              designBinding.coverTitle,
              selection.domain,
              toCoverHeroPictograms(designPlan),
              buildCoverRenderOptions(designPlan, selection.selectedTopic, selection.domain)
            )
          )) ?? false;
        if (coverGenerated) coverSourceSha = refreshMp4Sha();
        latestScorecard = await runAux("scorecard", () =>
          buildVideoScorecard({
            mp4Path: renderedMp4Path!,
            srtPath: renderedSrtPath && fs.existsSync(renderedSrtPath) ? renderedSrtPath : undefined,
          })
        );
        if (latestScorecard) job.videoScorecard = latestScorecard;
        latestOcr = await runOcrCached([designPlan.hook.text, designPlan.payoff.text]);
        job.ocrEvidence = latestOcr;
      }
      let qaReport = buildJobQaReport(0);
      qaReports.push(qaReport);
      if (
        qaReport.decision === "repair" &&
        job.designPlan &&
        renderedMp4Path &&
        fs.existsSync(renderedMp4Path) &&
        !normalizedCreateOptions.textOverlay
      ) {
        const mp4Backups = new Map<number, string>();
        const backupMp4 = (round: number) => {
          if (!renderedMp4Path || !fs.existsSync(renderedMp4Path)) return;
          const dest = path.join(jobArtifactDir, `.qa_best_round${round}.mp4`);
          fs.copyFileSync(renderedMp4Path, dest);
          mp4Backups.set(round, dest);
        };
        backupMp4(0);
        try {
          const loop = await runQaRepairLoop({
            initialPlan: job.designPlan,
            initialReport: qaReport,
            brief: job.topicBrief ?? null,
            evaluate: async (repairedPlanIn, round) => {
              // Repair re-render cũng qua cổng voice preflight: plan sửa
              // có thể quay lại Format C/voice mà chưa preflight. Hỏng
              // voice_and_music → hạ cấp B trước re-render; voice_only
              // hỏng → throw, vòng repair bị bỏ qua giữ MP4/QA gốc.
              const repairGate = await applyVoicePreflightGate({
                plan: repairedPlanIn,
                audioMode: repairedPlanIn.audio.mode,
                language: agentLanguage === "en" ? "en" : "vi",
                downgradeInput: voiceDowngradeInput(),
                priorPreflight: job.audioSubtitleStatus.voicePreflight ?? null,
                preflightFn: voicePreflightFn,
              });
              applyVoiceGateResult(repairGate, "RENDERING" as M811JobState);
              const repairedPlan = repairGate.plan;
              // Repair lái output thật: binding dựng lại từ plan đã sửa nên
              // caption cues, payoff/scene timing, narration và audio/loudnorm
              // của vòng sửa đều vào re-render, không chỉ overlay.
              const repairedBinding = buildDesignPlanRenderBinding(repairedPlan, {
                explicitTextOverlay: normalizedCreateOptions.textOverlay ?? null,
                boardProvidesHookCaption: Boolean(
                  findCuratedStemSpec(selection.selectedTopic)?.viralHookLines?.length
                ),
              });
              if (repairedBinding.audioMode !== repairGate.effectiveAudioMode) {
                repairedBinding.audioMode = repairGate.effectiveAudioMode;
              }
              const repairedExport = await this.m810.exportFromJob({
                signal: jobSignal,
                jobId: job.m810JobId!,
                actor: { id: job.tenantId, role: "owner" },
                formatId: "video_mp4",
                options: {
                  aspectRatio: "9:16",
                  width: 1080,
                  height: 1920,
                  fps: resolveM811RenderFps(),
                  bitrateKbps: 5500,
                  includeSubtitles: true,
                  includeAudio: true,
                  locale: agentLanguage === "en" ? "en" : "vi",
                  excludeMusicTracks: recentMusicTracks,
                  ...designPlanExportOptions(repairedBinding),
                  acknowledgeWarnings: true,
                  _testTtsUnavailable: opts._testTtsUnavailable === true,
                },
              });
              if (repairedExport.status !== "COMPLETED" || !repairedExport.validation?.valid) {
                job.warnings.push(
                  `QA repair re-render round ${round} failed: ${repairedExport.error?.message ?? "validation warning"}`
                );
                return buildQaReport({
                  jobId: job.jobId,
                  round,
                  topicBrief: job.topicBrief ?? null,
                  designPlan: repairedPlan,
                  m88QualityReport: m810Job.qualityReport,
                  unifiedVerification,
                  visualFrameQa: null,
                  grokVisionQa,
                  audio: { musicAvailable: job.audioSubtitleStatus.musicAvailable, loudnormApplied },
                  safeZoneCompliant: tiktokSafeZoneCompliant,
                  durationSec: durationTargetSec,
                  targetDurationSec: durationTargetSec,
                });
              }
              for (const art of repairedExport.artifacts) {
                let srcPath = art.internalPath;
                if (!srcPath || !fs.existsSync(srcPath)) {
                  try {
                    srcPath = this.exporter.resolveAuthorizedDownload({
                      jobId: repairedExport.jobId,
                      artifactId: art.artifactId,
                      actor: { id: job.tenantId, role: "owner" },
                    }).filePath;
                  } catch {
                    continue;
                  }
                }
                if (!srcPath || !fs.existsSync(srcPath)) continue;
                if (art.fileName.endsWith(".mp4") && renderedMp4Path) {
                  fs.copyFileSync(srcPath, renderedMp4Path);
                } else if (art.fileName.endsWith(".srt")) {
                  const destPath = path.join(jobArtifactDir, path.basename(art.fileName));
                  fs.copyFileSync(srcPath, destPath);
                  renderedSrtPath = destPath;
                }
              }
              job.designPlan = repairedPlan;
              job.designPlanRender = repairedBinding;
              const repairedMeta = (repairedExport.validation?.metadata ?? {}) as Record<string, unknown>;
              if (repairedMeta.p1VerificationSummary && typeof repairedMeta.p1VerificationSummary === "object") {
                latestP1Verification = repairedMeta.p1VerificationSummary as P1VerificationSummary;
                job.p1FrameVerification = latestP1Verification;
              }
              if (typeof repairedMeta.loudnessLufs === "number") {
                loudnessMeasurement = {
                  loudnessLufs: repairedMeta.loudnessLufs,
                  truePeakDbtp: typeof repairedMeta.truePeakDbtp === "number" ? repairedMeta.truePeakDbtp : null,
                  loudnessRangeLu: typeof repairedMeta.loudnessRangeLu === "number" ? repairedMeta.loudnessRangeLu : null,
                  measuredAt: new Date().toISOString(),
                };
                job.loudnessMeasurement = loudnessMeasurement;
              }
              if (typeof repairedMeta.voiceUsed === "boolean") {
                job.audioSubtitleStatus = {
                  ...job.audioSubtitleStatus,
                  voiceUsed: repairedMeta.voiceUsed,
                  actualAudioMode:
                    typeof repairedMeta.audioMode === "string"
                      ? (repairedMeta.audioMode as typeof job.audioSubtitleStatus.actualAudioMode)
                      : job.audioSubtitleStatus.actualAudioMode,
                  fallbackReason:
                    typeof repairedMeta.fallbackReason === "string"
                      ? repairedMeta.fallbackReason
                      : job.audioSubtitleStatus.fallbackReason,
                };
              }
              if (renderedMp4Path && fs.existsSync(renderedMp4Path)) {
                // MP4 vòng repair là bản mới: trích frame tươi (cache
                // theo SHA tự hết hạn) để OCR/unified/QA nhìn đúng bản
                // vừa render thay vì qa_frames của vòng trước, và để
                // SAVING dùng lại deep-inspect này thay vì decode lại.
                if (fs.existsSync(qaFramesDir)) {
                  for (const f of fs.readdirSync(qaFramesDir)) {
                    if (/\.(png|jpe?g|webp)$/i.test(f)) {
                      try { fs.unlinkSync(path.join(qaFramesDir, f)); } catch { /* ignore */ }
                    }
                  }
                }
                await deepInspectCached();
                const repairedScorecard = await runAux("scorecard", () =>
                  buildVideoScorecard({
                    mp4Path: renderedMp4Path!,
                    srtPath: renderedSrtPath && fs.existsSync(renderedSrtPath) ? renderedSrtPath : undefined,
                  })
                );
                if (repairedScorecard) {
                  latestScorecard = repairedScorecard;
                  job.videoScorecard = latestScorecard;
                }
                latestOcr = await runOcrCached([repairedPlan.hook.text, repairedPlan.payoff.text]);
                job.ocrEvidence = latestOcr;
              }
              if (renderedMp4Path && m810Job.experience) {
                visualFrameQa = await runVisualFrameQaCached(m810Job.experience.scenes.length);
                job.visualFrameQa = visualFrameQa;
              }
              unifiedVerification = runUnifiedContentVerification({
                topic: selection.selectedTopic,
                domain: selection.domain,
                subtitleCues:
                  m810Job.experience?.scenes.flatMap((sc) => sc.subtitleCues.map((c) => ({ text: c.text }))) ?? [],
                narrationTexts:
                  m810Job.experience?.scenes.flatMap((sc) => sc.narrationSegments.map((n) => n.text)) ?? [],
                statPills: [],
                claims: job.research?.establishedFacts ?? [],
                visualFrameQa,
                mp4DeepInspect: {
                  ...(getLatestDeepInspect() ?? {}),
                  durationSec: getLatestDeepInspect()?.durationSec ?? durationTargetSec,
                },
                grokVisionQa,
                expectedDurationSec: durationTargetSec,
                subtitleTiming: subtitleTimingForVerification(),
                audio: job.audioSubtitleStatus.audioValidation,
                expectedArtifacts: collectedArtifacts.map((a) => ({ path: a.filePath, required: true })),
                m88QualityReport: m810Job.qualityReport,
              });
              job.unifiedVerification = unifiedVerification;
              const report = buildJobQaReport(round);
              backupMp4(round);
              return report;
            },
          });
          qaReports = loop.reports;
          repairActions = loop.actions;
          // Vòng repair không được khôi phục plan C đè lên hạ cấp voice:
          // provenance/QA phải giữ plan B music-only đã render thật.
          job.designPlan =
            voiceDowngraded && loop.finalPlan.format === "C_explainer_voice"
              ? designPlan
              : loop.finalPlan;
          designPlan = job.designPlan;
          qaReport = loop.finalReport;
          // Best-so-far không phải bản render cuối: khôi phục MP4 của vòng tốt nhất.
          const lastReport = loop.reports[loop.reports.length - 1];
          if (lastReport && loop.finalReport.round < lastReport.round && renderedMp4Path) {
            const bestBackup = mp4Backups.get(loop.finalReport.round);
            if (bestBackup && fs.existsSync(bestBackup)) {
              fs.copyFileSync(bestBackup, renderedMp4Path);
              job.warnings.push(
                `QA repair kept best-so-far round ${loop.finalReport.round} (${loop.finalReport.overallScore}/100) over later rounds`
              );
            }
          }
          for (const backup of mp4Backups.values()) {
            try { fs.unlinkSync(backup); } catch { /* ignore */ }
          }
          const mp4Art = collectedArtifacts.find((a) => a.kind === "video_mp4");
          if (mp4Art && renderedMp4Path && fs.existsSync(renderedMp4Path)) {
            mp4Art.bytes = fs.statSync(renderedMp4Path).size;
            mp4Art.sha256 = sha256File(renderedMp4Path);
            mp4Art.createdAt = new Date().toISOString();
          }
          job.warnings.push(
            `QAReport repair loop: ${loop.roundsUsed} round(s), stopped=${loop.stoppedReason}, best=${loop.bestScore}/100, decision=${qaReport.decision}`
          );
        } catch (qaErr) {
          job.warnings.push(
            `QA repair loop skipped: ${qaErr instanceof Error ? qaErr.message : String(qaErr)}`
          );
        }
      }
      job.qaReports = qaReports;
      job.repairActions = repairActions;
      job.warnings.push(
        `QAReport ${qaReport.overallScore}/100 decision=${qaReport.decision} coverage=${qaReport.evidenceCoverage} — ${qaReport.decisionReason}`
      );
      if (qaReport.decision === "fail" && job.quality) {
        job.quality = {
          ...job.quality,
          releaseDecision: "BLOCKED",
          criticalFailureCount: Math.max(
            job.quality.criticalFailureCount,
            qaReport.issues.filter((i) => i.severity === "critical").length
          ),
        };
      }

      // ── Ghi artifact thiết yếu NGAY sau render+QA, trước mọi bước phụ ──
      // provenance/post_ready/qa_report/topic_brief/design_plan/cover
      // lên đĩa + job.artifacts persist ngay tại đây; SAVING chạy lại
      // bundle này lần cuối để bổ sung knowledge/tiktok/auto-publish.
      // Mỗi file ghi lỗi chỉ thành warning, không đánh FAILED job.
      let packagingSourceLogged = false;
      let packageIssuesLogged = false;
      let funnelImpressionRecorded = false;
      const writeSavingBundle = (
        knowledgeAndLearning: ReturnType<typeof recordJobToKnowledgeAndLearning> | null,
        tiktokAutoPublish: M811TikTokAutoPublishResult | null
      ) => {
        const writeJsonArtifact = (
          kind: M811ArtifactRecord["kind"],
          artifactSuffix: string,
          fileName: string,
          payload: unknown,
          validationChecks: string[]
        ) => {
          try {
            const filePath = path.join(jobArtifactDir, fileName);
            atomicWriteJson(filePath, payload);
            upsertArtifact({
              artifactId: `${job.jobId}_${artifactSuffix}`,
              jobId: job.jobId,
              kind,
              fileName,
              filePath,
              mimeType: "application/json",
              bytes: fs.statSync(filePath).size,
              sha256: sha256File(filePath),
              validationStatus: "VALID",
              validationChecks,
              createdAt: new Date().toISOString(),
            });
          } catch (err) {
            job.warnings.push(
              `SAVING_WRITE_FAILED: ghi ${fileName} lỗi (${err instanceof Error ? err.message : String(err)}) — video+QA vẫn giữ`
            );
          }
        };
        writeJsonArtifact(
          "quality_report",
          "quality_report",
          "quality_and_provenance.json",
          {
            schemaVersion: M811_SCHEMA_VERSION,
            jobId: job.jobId,
            tenantId: job.tenantId,
            topicSelection: job.topicSelection,
            research: job.research,
            topicBrief: job.topicBrief ?? null,
            topicBriefValidation: job.topicBriefValidation ?? null,
            generalResearch: job.generalResearch ?? null,
            clarification: job.clarification ?? null,
            designPlan: job.designPlan ?? null,
            designPlanValidation: job.designPlanValidation ?? null,
            semanticTruth: job.semanticTruth,
            skillRouting: job.skillRouting,
            modelsExecuted: job.modelsExecuted,
            qualityReport: qr,
            visualFrameQa,
            grokVisionQa,
            unifiedVerification,
            qaReports: job.qaReports ?? [],
            repairActions: job.repairActions ?? [],
            designPlanRender: job.designPlanRender ?? null,
            audioSubtitleStatus: job.audioSubtitleStatus,
            p1FrameVerification: job.p1FrameVerification ?? null,
            videoScorecard: job.videoScorecard ?? null,
            ocrEvidence: job.ocrEvidence ?? null,
            loudnessMeasurement: job.loudnessMeasurement ?? null,
            tiktokAutoPublish,
            musicAttribution,
            visualAssets: summarizeVisualAssets(job.designPlan ?? null),
            knowledgeAndLearning,
            tiktokIntegration: job.tiktokIntegration ?? null,
            agentExecution: job.agentExecution ?? null,
            revenue: getSharedRevenueMode().getStatus(job.tenantId),
            warnings: job.warnings,
            versionId: job.versionId,
            savedAt: new Date().toISOString(),
          },
          ["JSON_PARSED", "JOB_ID_LINKED", "SHA256_COMPUTED"]
        );
        try {
          const postReadyPath = path.join(jobArtifactDir, "post_ready.txt");
          const localizedPostTitle = localizeTopicTitle(
            m810Job.experience?.title || selection.selectedTopic,
            m810Job.experience?.topic || selection.selectedTopic,
            agentLanguage === "en" ? "en" : "vi"
          );
          const tiktokMeta = job.tiktokIntegration?.distribution?.tiktokMetadata;
          const legacyPostCopy = buildViralPostReadyCopy({
            topic: selection.selectedTopic,
            fallbackTitle: localizedPostTitle,
            tiktokTitle: tiktokMeta?.title,
            tiktokDescription: tiktokMeta?.description,
            tiktokHashtags: tiktokMeta?.hashtags,
            language: agentLanguage === "en" ? "en" : "vi",
            includeFunnelCta: true,
          });
          const packaged = resolveDesignPlanPackaging(job.designPlan ?? designPlan, legacyPostCopy);
          const postCopy = { ...legacyPostCopy, ...packaged };
          if (!packagingSourceLogged) {
            job.warnings.push(`PACKAGING_SOURCE: ${packaged.source}`);
            packagingSourceLogged = true;
          }
          if (!funnelImpressionRecorded) {
            getSharedRevenueMode().recordFunnelImpression({
              tenantId: job.tenantId,
              jobId: job.jobId,
              topic: selection.selectedTopic,
            });
            funnelImpressionRecorded = true;
          }
          const revenueStatus = getSharedRevenueMode().getStatus(job.tenantId);
          // Một điểm nối đóng gói đăng qua buildPostPackage (làn 10):
          // cover/caption/hashtag/credit/post_ready sạch placeholder;
          // placeholder funnel/env var, SaaS, đường dẫn file chỉ ở
          // internalLines (mục NỘI BỘ — KHÔNG COPY ĐĂNG).
          const postLanguage = agentLanguage === "en" ? "en" : "vi";
          const planForPackage = job.designPlan ?? designPlan;
          const visualSummaries = summarizeVisualAssets(planForPackage ?? null);
          const postPackage = buildAutonomousPostReadyPackage({
            hook: planForPackage?.hook?.text,
            topic: localizedPostTitle,
            domain: selection.domain,
            payoff: planForPackage?.payoff?.text,
            commentPrompt: planForPackage?.loopOrCommentPrompt,
            elements: visualSummaries.flatMap((v) => v.mechanismElements),
            caption: postCopy.description,
            legacyTitles: [postCopy.title, legacyPostCopy.title, localizedPostTitle],
            existingCoverTitle: planForPackage?.cover?.title,
            existingCoverSubtitle: planForPackage?.cover?.subtitle,
            existingHashtags: postCopy.hashtagLine.split(/\s+/),
            locale: postLanguage,
            music: musicAttribution
              ? {
                  title: musicAttribution.title,
                  author: musicAttribution.author,
                  license: musicAttribution.license,
                  provider: musicAttribution.provider,
                  sourceUrl: musicAttribution.sourceUrl,
                }
              : null,
            stock: visualSummaries
              .filter((v) => v.source === "licensed_stock")
              .map((v) => ({
                title: v.title ?? v.attribution,
                author: v.creator,
                license: v.license,
                sourceUrl: v.sourceUrl ?? v.url,
              })),
            internalLines: [
              `--- REVENUE FUNNEL (1) ---`,
              postCopy.funnel?.enabled
                ? postCopy.funnel.productConfigured
                  ? `Product: ${postCopy.funnel.productName}\nBio hint: ${postCopy.funnel.bioHint}\nTracking URL: ${postCopy.funnel.trackingUrl}`
                  : `Product URL chưa gắn — set M811_FUNNEL_PRODUCT_URL\nBio hint: ${postCopy.funnel.bioHint}`
                : `Funnel disabled`,
              ``,
              `--- SAAS CREDITS (3) ---`,
              `Plan: ${revenueStatus.saas.planName} · Credits left: ${revenueStatus.saas.creditsRemaining}/${revenueStatus.saas.creditsPerMonth} · Stripe live: ${revenueStatus.saas.liveChargesEnabled}`,
              ``,
              `--- FILES ---`,
              `Video: ${renderedMp4Path || "(none)"}`,
              `Cover: ${path.join(jobArtifactDir, "cover.png")}`,
            ],
          });
          const packageErrors = postPackage.issues.filter((i) => i.severity === "error");
          if (packageErrors.length > 0 && !packageIssuesLogged) {
            packageIssuesLogged = true;
            job.warnings.push(
              `POST_PACKAGE_ISSUES: ${packageErrors.map((i) => i.code).join(", ")}`
            );
          }
          fs.writeFileSync(postReadyPath, postPackage.postReadyText, "utf8");
        } catch (err) {
          job.warnings.push(
            `SAVING_WRITE_FAILED: ghi post_ready.txt lỗi (${err instanceof Error ? err.message : String(err)}) — video+QA vẫn giữ`
          );
        }
        if (job.topicBrief) {
          writeJsonArtifact("topic_brief", "topic_brief", "topic_brief.json", {
            topicBrief: job.topicBrief,
            validation: job.topicBriefValidation ?? null,
            generalResearch: job.generalResearch ?? null,
            clarification: job.clarification ?? null,
          }, ["JSON_PARSED", "JOB_ID_LINKED", "SHA256_COMPUTED"]);
        }
        if (job.designPlan) {
          writeJsonArtifact("design_plan", "design_plan", "design_plan.json", {
            designPlan: job.designPlan,
            validation: job.designPlanValidation ?? null,
          }, ["JSON_PARSED", "JOB_ID_LINKED", "SHA256_COMPUTED"]);
        }
        if ((job.qaReports ?? []).length > 0) {
          writeJsonArtifact("qa_report", "qa_report", "qa_report.json", {
            schemaVersion: "qa-report.v1",
            jobId: job.jobId,
            finalDecision: qaReport.decision,
            finalScore: qaReport.overallScore,
            reports: job.qaReports ?? [],
            repairActions: job.repairActions ?? [],
          }, ["JSON_PARSED", "JOB_ID_LINKED", "SHA256_COMPUTED"]);
        }
        const coverPath = path.join(jobArtifactDir, "cover.png");
        if (fs.existsSync(coverPath) && fs.statSync(coverPath).size > 0) {
          upsertArtifact({
            artifactId: `${job.jobId}_cover_png`,
            jobId: job.jobId,
            kind: "cover_image",
            fileName: "cover.png",
            filePath: coverPath,
            mimeType: "image/png",
            bytes: fs.statSync(coverPath).size,
            sha256: sha256File(coverPath),
            validationStatus: "VALID",
            validationChecks: ["PNG_EXISTS", "NON_EMPTY_COVER", "SHA256_COMPUTED"],
            createdAt: new Date().toISOString(),
          });
        }
        publishArtifacts();
      };
      writeSavingBundle(null, null);
      salvageAfterQa = {
        artifacts: [...collectedArtifacts],
        qaDecision: qaReport.decision,
        qaScore: qaReport.overallScore,
      };

                              // ── STAGE 9: EXPORTING (interactive standalone offline HTML experience package) ──
      stageStart = performance.now();
      if (this.checkCancelled(job, stageStart)) return job;
      this.transition(
        job,
        "EXPORTING",
        stageStart,
        "Packaging validated experience"
      );

      // Gói offline là bước phụ sau QA: lỗi/timeout chỉ warning.
      const offlineExport = await runAux("offline_export", () =>
        this.m810.exportFromJob({
          signal: jobSignal,
          jobId: job.m810JobId!,
          actor: { id: job.tenantId, role: "owner" },
          formatId: "standalone_offline",
          options: {
            includeSubtitles: true,
            includeQualityReport: true,
            acknowledgeWarnings: true,
          },
        })
      );

      if (offlineExport?.status === "COMPLETED" && offlineExport.validation?.valid) {
        const primaryArt = offlineExport.artifacts[0];
        if (primaryArt) {
          let srcPath = primaryArt.internalPath;
          if (!srcPath || !fs.existsSync(srcPath)) {
            try {
              srcPath = this.exporter.resolveAuthorizedDownload({
                jobId: offlineExport.jobId,
                artifactId: primaryArt.artifactId,
                actor: { id: job.tenantId, role: "owner" },
              }).filePath;
            } catch {
              srcPath = "";
            }
          }
          if (srcPath && fs.existsSync(srcPath)) {
            const destPath = path.join(jobArtifactDir, path.basename(primaryArt.fileName));
            fs.copyFileSync(srcPath, destPath);
            collectedArtifacts.push({
              artifactId: `${job.jobId}_standalone_offline`,
              jobId: job.jobId,
              kind: "standalone_offline",
              fileName: path.basename(primaryArt.fileName),
              filePath: destPath,
              mimeType: primaryArt.mimeType,
              bytes: fs.statSync(destPath).size,
              sha256: sha256File(destPath),
              validationStatus: "VALID",
              validationChecks: offlineExport.validation.checksPassed,
              createdAt: new Date().toISOString(),
            });
          }
        }
      } else {
        job.warnings.push(`Standalone offline package export skipped: ${offlineExport?.error?.message ?? "validation warning"}`);
      }
      publishArtifacts();
      recordStageDur("EXPORTING", stageStart);

      // ── STAGE 10: SAVING (M31 M14/M15/M28/M29/M30 integration + full provenance bundle) ──
      stageStart = performance.now();
      if (this.checkCancelled(job, stageStart)) return job;
      this.transition(
        job,
        "SAVING",
        stageStart,
        "Persisting artifacts, provenance & knowledge"
      );

      // SAVING nhanh: artifact thiết yếu đã ghi ngay sau QA; dưới đây
      // chỉ còn bước phụ, mỗi bước ngân sách riêng, lỗi/timeout thành
      // warning chứ không FAILED mất video đã render+QA.
      publishArtifacts();
      await runAux("growth_optimizer", () =>
        agentSession.runGrowthOptimizer({
          topic: localizedAgentTopic,
          language: agentLanguage,
        })
      );
      job.agentExecution = agentSession.buildSummary();

      if (m810Job.experience) {
        const experienceForM31 = m810Job.experience;
        const integration = await runAux("tiktok_integration", () =>
          runM31TikTokIntegration({
            experience: experienceForM31,
            research: job.research,
                        locale: agentLanguage === "en" ? "en" : "vi",
            mp4Path: renderedMp4Path,
            srtPath: renderedSrtPath,
            jobArtifactDir,
            loudnormApplied,
            loudnormTargetLufs,
            tiktokSafeZoneCompliant,
            // Cache chuỗi frame: deep-inspect của đúng bản MP4 này đã
            // chạy ở QA/repair thì SAVING không decode lại.
            cachedDeepInspect:
              latestDeepReport && latestDeepSha && latestDeepSha === refreshMp4Sha()
                ? latestDeepReport
                : null,
          })
        );
        if (integration) {
          job.tiktokIntegration = integration;
          if (!getLatestDeepInspect() && job.tiktokIntegration?.mediaVerification?.mp4DeepInspect) {
            unifiedVerification = runUnifiedContentVerification({
              topic: selection.selectedTopic,
              domain: selection.domain,
              subtitleCues:
                m810Job.experience.scenes.flatMap((sc) => sc.subtitleCues.map((c) => ({ text: c.text }))) ?? [],
              narrationTexts:
                m810Job.experience.scenes.flatMap((sc) => sc.narrationSegments.map((n) => n.text)) ?? [],
              statPills: [],
              claims: job.research?.establishedFacts ?? [],
              visualFrameQa,
              mp4DeepInspect: {
                ...(job.tiktokIntegration.mediaVerification.mp4DeepInspect ?? {}),
                durationSec: job.tiktokIntegration.mediaVerification.mp4DeepInspect?.durationSec ?? durationTargetSec,
              },
                                          grokVisionQa,
                                          expectedDurationSec: durationTargetSec,
                                          subtitleTiming: subtitleTimingForVerification(),
                                          audio: job.audioSubtitleStatus.audioValidation,
                                          expectedArtifacts: collectedArtifacts.map((a) => ({ path: a.filePath, required: true })),
                                          m88QualityReport: m810Job.qualityReport,
                                        });
            job.unifiedVerification = unifiedVerification;
                        if (unifiedVerification.status === "BLOCKED") {
                                                  job.warnings.push(
                                                    `Unified Verification BLOCKED: ${unifiedVerification.highCount} High issue(s) prevent TikTok auto-publish; release gate is not APPROVED`
                                                  );
                                                  if (job.quality) {
                                                    job.quality = {
                                                      ...job.quality,
                                                      releaseDecision: "BLOCKED",
                                                      criticalFailureCount: Math.max(job.quality.criticalFailureCount, unifiedVerification.highCount),
                                                      warningCount: Math.max(job.quality.warningCount, unifiedVerification.mediumCount),
                                                    };
                                                  }
                                                } else if (unifiedVerification.status === "WARN") {
                                                  job.warnings.push(
                                                    `Unified Verification WARN: ${unifiedVerification.mediumCount} media warning(s); release is not fully clean`
                                                  );
                                                  if (job.quality && job.quality.releaseDecision === "APPROVED") {
                                                    job.quality = {
                                                      ...job.quality,
                                                      releaseDecision: "APPROVED_WITH_WARNINGS",
                                                      warningCount: Math.max(job.quality.warningCount, unifiedVerification.mediumCount),
                                                    };
                                                  }
                                                }
                                              }
        }
      }

      if (renderedMp4Path && m810Job.experience) {
        // Cover đã vẽ trước QA cho đúng bản MP4 này thì không vẽ lại;
        // chỉ repair đổi MP4 (SHA khác) mới cần cover mới.
        const coverPath = path.join(jobArtifactDir, "cover.png");
        const currentSha = refreshMp4Sha();
        const coverFresh =
          coverGenerated && coverSourceSha && coverSourceSha === currentSha && fs.existsSync(coverPath);
        if (!coverFresh) {
          const localizedCoverTitle = localizeTopicTitle(
            m810Job.experience.title,
            m810Job.experience.topic || selection.selectedTopic,
            agentLanguage === "en" ? "en" : "vi"
          );
          const coverTitle =
            designBinding.coverTitle ||
            resolveViralCoverTitle(
              selection.selectedTopic || m810Job.experience.topic,
              localizedCoverTitle
            );
          const coverOk = await runAux("cover", () =>
            generateTikTokCoverImage(
              renderedMp4Path!,
              coverPath,
              coverTitle,
              selection.domain,
              toCoverHeroPictograms(designPlan),
              buildCoverRenderOptions(designPlan, selection.selectedTopic, selection.domain)
            )
          );
          if (coverOk) {
            coverGenerated = true;
            coverSourceSha = currentSha;
          }
        }
      }

      // Knowledge/learning là bước phụ: ngân sách riêng, prune thư mục
      // export cũ chạy nền async (trước đây rmSync đệ quy đồng bộ chặn
      // event loop ngay trong SAVING).
      const knowledgeAndLearning = await runAux("knowledge_learning", () =>
        recordJobToKnowledgeAndLearning({
          storeDir: this.storeDir,
          jobId: job.jobId,
          topic: selection.selectedTopic,
          domain: selection.domain,
          coreConcepts: job.research?.establishedFacts ?? [],
          overallScore: qr?.weightedScore ?? 0,
          sceneCount: m810Job.experience?.scenes.length ?? 0,
          totalDurationMs: Number((performance.now() - overallStart).toFixed(2)),
          visualFrameQa,
          pruneStaleExports: false,
        })
      );
      void pruneStaleTempExportsAsync(this.storeDir).catch(() => undefined);

      let tiktokAutoPublish: M811TikTokAutoPublishResult | null = null;
      if (renderedMp4Path && isTikTokAutoPublishEnabled()) {
        if (!unifiedVerification.shouldAutoPublishToTikTok || qaReport.decision !== "publishable") {
          job.warnings.push(
            `TikTok Auto-Publish skipped: Unified Verification ${unifiedVerification.status} (${unifiedVerification.highCount} High issue(s)); QAReport ${qaReport.overallScore}/100 decision=${qaReport.decision}`
          );
          tiktokAutoPublish = {
            enabled: true,
            attempted: false,
            published: false,
            privacyLevel: resolveTikTokPrivacyLevel(),
            error: `Skipped by Unified Content Verification (${unifiedVerification.status}: ${unifiedVerification.highCount} High issue(s))`,
            checkedAt: new Date().toISOString(),
          };
        } else {
          const ttMeta = job.tiktokIntegration?.distribution?.tiktokMetadata;
          const growthCaption =
            ttMeta?.title || localizeTopicTitle(selection.selectedTopic, selection.selectedTopic, agentLanguage === "en" ? "en" : "vi");
          const growthHashtags = ttMeta?.hashtags ?? ["#MathBits", "#STEM"];
          tiktokAutoPublish = await runAux("auto_publish", () =>
            autoPublishToTikTok({
              videoPath: renderedMp4Path!,
              coverPath: path.join(jobArtifactDir, "cover.png"),
              title: growthCaption,
              description: ttMeta?.description,
              hashtags: growthHashtags,
              grokVisionQa,
            })
          );
          if (tiktokAutoPublish && !tiktokAutoPublish.published && tiktokAutoPublish.error) {
            job.warnings.push(`TikTok Auto-Publish: ${tiktokAutoPublish.error}`);
          }
        }
      }
      job.tiktokAutoPublish = tiktokAutoPublish;

      // Ghi lại bundle thiết yếu lần cuối với knowledge/tiktok/publish
      // (bản đầu đã lên đĩa ngay sau QA, trước mọi bước phụ).
      writeSavingBundle(knowledgeAndLearning, tiktokAutoPublish);
      recordStageDur("SAVING", stageStart);

      const mem = process.memoryUsage();
      job.performance = {
        totalDurationMs: Number((performance.now() - overallStart).toFixed(2)),
        stageDurationsMs: stageDurations,
        memoryRssMb: Number((mem.rss / (1024 * 1024)).toFixed(2)),
        heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(2)),
        providerPolicy: "LOCAL_FREE_PREFERRED_NO_PAID_SWITCH",
        externalPaidApiCalls: 0,
        estimatedPaidCostUsd: 0,
      };

      // Cancel vẫn thắng. Nhưng stage/job timeout bắn trong SAVING sau
      // khi video+QA đã xong thì COMPLETED kèm warning, không FAILED
      // mất video (job Avogadro vòng 4).
      const finalAbortReason = this.abortReasons.get(job.jobId);
      if (finalAbortReason === "stage_timeout" || finalAbortReason === "job_timeout") {
        job.warnings.push(
          `SAVING_TIMEOUT_SALVAGED: ${finalAbortReason} tại SAVING sau khi render+QA xong — job COMPLETED, video/artifact giữ nguyên`
        );
        this.abortReasons.delete(job.jobId);
      } else if (this.checkCancelled(job, overallStart)) {
        return job;
      }
      const finalQa = (job.qaReports ?? [])[(job.qaReports ?? []).length - 1];
      const hasMp4 = collectedArtifacts.some((a) => a.kind === "video_mp4");
      job.outcome = resolveJobOutcome(finalQa?.decision, hasMp4);
      if (job.outcome === "qa_failed" && finalQa) {
        job.warnings.push(
          "QA_FAILED: video đã render xong nhưng QA " + finalQa.overallScore +
          "/100 decision=" + finalQa.decision + " — chưa đạt chuẩn đăng, vẫn xem được"
        );
      }
      clearAbortTimers();
      this.transition(
        job,
        "COMPLETED",
        overallStart,
        job.outcome === "qa_failed"
          ? "Completed with QA FAILED (not publishable) \"" + selection.selectedTopic + "\" — MP4 vẫn xem được"
          : `Completed "${selection.selectedTopic}" with ${collectedArtifacts.length} verified artifacts`
      );
      return job;
    } catch (err) {
      const abortReason = this.abortReasons.get(job.jobId);
      clearAbortTimers();
      if (abortReason === "cancel" && job.state !== "CANCELLED" && job.state !== "COMPLETED" && job.state !== "FAILED") {
        job.outcome = "cancelled";
        this.transition(job, "CANCELLED", overallStart, "Cancelled by request");
        try {
          getSharedRevenueMode().refundRenderCredit({ tenantId: job.tenantId, jobId: job.jobId });
        } catch { /* best-effort */ }
        return job;
      }
      // Cứu hộ sau QA: lỗi/timeout ở EXPORTING/SAVING (bước phụ) không
      // được đánh FAILED job đã render+QA xong — COMPLETED kèm warning,
      // artifact/video đã publish từ trước vẫn lộ ra dashboard.
      if (
        salvageAfterQa &&
        (job.state === "EXPORTING" || job.state === "SAVING" || job.state === "RENDERING")
      ) {
        const message = err instanceof Error ? err.message : String(err);
        job.warnings.push(
          `SAVING_SALVAGED_COMPLETED: lỗi tại ${job.state} sau render+QA (${message}) — job COMPLETED, video/artifact giữ nguyên`
        );
        if (!job.artifacts.some((a) => a.kind === "video_mp4")) {
          job.artifacts = [...salvageAfterQa.artifacts];
        }
        const hasMp4 = job.artifacts.some((a) => a.kind === "video_mp4");
        job.outcome = resolveJobOutcome(salvageAfterQa.qaDecision, hasMp4);
        job.error = null;
        const mem = process.memoryUsage();
        job.performance = {
          totalDurationMs: Number((performance.now() - overallStart).toFixed(2)),
          stageDurationsMs: stageDurations,
          memoryRssMb: Number((mem.rss / (1024 * 1024)).toFixed(2)),
          heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(2)),
          providerPolicy: "LOCAL_FREE_PREFERRED_NO_PAID_SWITCH",
          externalPaidApiCalls: 0,
          estimatedPaidCostUsd: 0,
        };
        if (job.state === "RENDERING") {
          this.transition(job, "EXPORTING", overallStart, "QA xong, chuyển đóng gói (cứu hộ sau lỗi bước phụ)");
        }
        if (job.state === "EXPORTING") {
          this.transition(job, "SAVING", overallStart, "QA xong, chuyển lưu artifact (cứu hộ sau lỗi bước phụ)");
        }
        this.transition(
          job,
          "COMPLETED",
          overallStart,
          `Completed with saving warning (QA ${salvageAfterQa.qaScore ?? "?"}/100) — MP4 vẫn xem được`
        );
        return job;
      }
      const e = err as Error & { code?: string; stage?: M811JobState; recoverable?: boolean };
      if ((abortReason === "job_timeout" || abortReason === "stage_timeout") && !e.code) {
        e.code = abortReason === "job_timeout" ? "JOB_TIMEOUT" : "STAGE_TIMEOUT";
        e.recoverable = true;
        e.message =
          abortReason === "job_timeout"
            ? `CREATE job timeout after ${resolveJobTimeoutMs()}ms`
            : `CREATE stage timeout after ${resolveStageTimeoutMs(job.state)}ms at ${job.state}`;
      }
      const failStage = e.stage ?? job.state;
            job.error = {
              code: e.code ?? "AUTONOMOUS_EXECUTION_FAILED",
              message: e.message ?? String(err),
              stage: failStage,
              recoverable: Boolean(e.recoverable ?? false),
            };

            // If a voice mode was requested and no narration track exists, the persisted job must not
            // show the requested mode as if it were the actual audio mode. Record the failure explicitly.
            const audioStatus = job.audioSubtitleStatus;
            const requestedAudio = audioStatus?.requestedAudioMode ?? audioStatus?.audioMode;
            const audioFailure =
              job.error.code === "AUDIO_MODE_UNSATISFIABLE" ||
              /AUDIO_MODE_UNSATISFIABLE|TTS|voice|narration/i.test(job.error.message ?? "");
            if (audioStatus && requestedAudio && (requestedAudio === "voice_only" || (requestedAudio === "voice_and_music" && audioFailure)) && !audioStatus.voiceUsed) {
              const unsatisfied = job.error.code === "AUDIO_MODE_UNSATISFIABLE" || /AUDIO_MODE_UNSATISFIABLE/.test(job.error.message ?? "");
                            const fallbackReason = unsatisfied ? "AUDIO_MODE_UNSATISFIABLE" : "TTS_UNAVAILABLE";
              audioStatus.actualAudioMode = null;
              audioStatus.status = "AUDIO_MODE_UNSATISFIABLE";
              audioStatus.fallbackReason = fallbackReason;
              audioStatus.voiceAvailable = false;
              audioStatus.musicAvailable = false;
              audioStatus.narrationTracks = 0;
              audioStatus.audioValidation = {
                requestedMode: requestedAudio,
                actualMode: null,
                voiceUsed: false,
                voiceAvailable: false,
                musicAvailable: false,
                narrationTracks: 0,
                musicTracks: 0,
                satisfied: false,
                degraded: true,
                fallbackReason,
                checkedAt: new Date().toISOString(),
              };
              audioStatus.audioValidation && job.warnings.push(
                `AUDIO_MODE_UNSATISFIABLE: requested ${requestedAudio} but no usable narration was produced (${job.error.message})`
              );
            }

            const mem = process.memoryUsage();
      job.performance = {
        totalDurationMs: Number((performance.now() - overallStart).toFixed(2)),
        stageDurationsMs: stageDurations,
        memoryRssMb: Number((mem.rss / (1024 * 1024)).toFixed(2)),
        heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(2)),
        providerPolicy: "LOCAL_FREE_PREFERRED_NO_PAID_SWITCH",
        externalPaidApiCalls: 0,
        estimatedPaidCostUsd: 0,
      };
      // Dù FAILED, video đã render trên đĩa vẫn phải lộ ra dashboard.
      this.recoverRenderedArtifacts(job, false);
      if (job.state !== "FAILED" && job.state !== "CANCELLED" && job.state !== "COMPLETED") {
        job.outcome = "failed";
        this.transition(
          job,
          "FAILED",
          overallStart,
          String(job.error.message ?? "").startsWith("Failed:")
            ? job.error.message
            : `Failed: ${job.error.message}`
        );
      } else {
        this.persistStore();
      }
      // Job did not complete: refund its render credit (idempotent per job).
      try {
        getSharedRevenueMode().refundRenderCredit({ tenantId: job.tenantId, jobId: job.jobId });
      } catch { /* ledger best-effort */ }
      return job;
    }
  }
}

let sharedM811Service: M811AutonomousCreatorService | null = null;

export function getSharedM811AutonomousCreator(): M811AutonomousCreatorService {
  if (!sharedM811Service) {
    sharedM811Service = new M811AutonomousCreatorService();
  }
  return sharedM811Service;
}

/** Test-only: swap the shared service (e.g. isolated storeDir) so suites never depend on real job history. */
export function setSharedM811AutonomousCreatorForTests(svc: M811AutonomousCreatorService | null): void {
  sharedM811Service = svc;
}
