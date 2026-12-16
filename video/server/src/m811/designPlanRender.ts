/**
 * DesignPlan → render/packaging adapter (Autonomous Universal Education
 * Creator, lát cắt 4).
 *
 * Trước lát này DesignPlan chỉ lái lớp overlay chữ; timing scene, format
 * A/B/C, narration/caption Format C, cover và caption đăng bài vẫn do các
 * đường cũ quyết định. Adapter này là điểm nối duy nhất: lifecycle lấy
 * binding từ đây cho compose (sceneCount/experienceType), export M8.9
 * (scene durations, narration, caption cues, audio mode, overlay) và đóng
 * gói (cover/captionPost). Không có DesignPlan hợp lệ thì trả null và
 * lifecycle giữ nguyên hành vi cũ.
 */
import type { M89ExportOptions, M89TextOverlayCue } from "../m89/types.js";
import type { DesignPlan } from "./designPlan.js";
import type { StoryboardDirective } from "../m87/storyboardAdapter.js";

export interface DesignPlanRenderBinding {
  format: DesignPlan["format"];
  representation: DesignPlan["representation"];
  /** M8.10 compose experience type derived from the planned representation. */
  experienceType: "guided_simulation" | "visual_explainer";
  durationTargetSec: number;
  sceneCount: number;
  /** Planned per-scene durations; exporter resamples onto composed scenes. */
  sceneDurationsSec: number[];
  audioMode: DesignPlan["audio"]["mode"];
  loudnessTargetLufs: number;
  /** Narration script joined from narrationSegments; null khi music_only. */
  narrationText: string | null;
  /** Segments lời thoại thật theo cảnh (issue #5) cho exporter/QA. */
  narrationSegments: NonNullable<DesignPlan["narrationSegments"]>;
  narrationMetrics?: DesignPlan["narrationMetrics"];
  /** Caption cues sinh từ đúng narrationSegments; rỗng khi music_only. */
  captionCues: Array<{ startSec: number; endSec: number; text: string; anchor?: string }>;
  /** Đường mắt từng scene lái render/QA (nguyên tắc cốt lõi 2026-12-15). */
  eyePath: DesignPlan["scenes"][number]["eyePath"][];
  visualGrammar?: string;
  visualGrammars: string[];
  visualLabels: string[][];
  /** Bố cục từng cảnh luân phiên theo beat (khung hình động). */
  visualLayouts: string[];
  /** Sự kiện hình từng cảnh renderer thực thi reveal mỗi ~1.2-2s. */
  visualEvents: Array<Array<{ atSec: number; kind: string; label: string }>>;
  overlayCues: M89TextOverlayCue[];
  renderBinding: string;
  /** Storyboard directive lái M8.10/M8.7 compose thật (lát cắt 6). */
  storyboard: StoryboardDirective;
  coverTitle: string;
  captionPost: { text: string; hashtags: string[] };
  /** Human-readable notes on what the plan drives vs what compose cannot take. */
  notes: string[];
}

export function experienceTypeForRepresentation(
  representation: DesignPlan["representation"]
): DesignPlanRenderBinding["experienceType"] {
  return representation === "algorithm_board" || representation === "domain_simulation"
    ? "guided_simulation"
    : "visual_explainer";
}

/**
 * Build the render binding for a validated DesignPlan. Explicit user overlay
 * cues still win over plan cues (historical precedence); everything else —
 * timing, format audio, narration, caption, cover, caption post — comes
 * from the plan.
 */
export function buildDesignPlanRenderBinding(
  plan: DesignPlan,
  opts?: {
    explicitTextOverlay?: M89TextOverlayCue[] | null;
    /**
     * Board viral/curated đã tự render headline hook + stat pills + caption
     * (hình học kín khung 1080x1920): overlay Format B đốt thêm sẽ đè stage/
     * pills. Plan vẫn giữ cue cho QA/packaging, render thì tắt cue của plan.
     * Overlay tường minh của người dùng vẫn thắng.
     */
    boardProvidesHookCaption?: boolean;
  }
): DesignPlanRenderBinding {
  const sceneDurationsSec = plan.scenes.map((s) =>
    Number(Math.max(0.5, s.endSec - s.startSec).toFixed(2))
  );
  const narrationSegments = plan.audio.mode === "music_only" ? [] : (plan.narrationSegments ?? []);
  const narrationText =
    plan.audio.mode === "music_only"
      ? null
      : narrationSegments
          .map((s) => s.text.trim())
          .filter(Boolean)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim() ||
        plan.scenes
          .map((s) => (s.narration ?? "").trim())
          .filter(Boolean)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim() ||
        null;
  const captionCues =
    plan.audio.mode === "music_only"
      ? []
      : plan.scenes.flatMap((s) =>
          s.captionCues.map((c) => ({ startSec: c.startSec, endSec: c.endSec, text: c.text, anchor: c.anchor }))
        );
  const notes: string[] = [
    `DesignPlan ${plan.format}/${plan.representation} lái render: ${plan.durationTargetSec}s, ${plan.scenes.length} planned scenes, audio=${plan.audio.mode}`,
  ];
  if (plan.audio.mode !== "music_only" && !narrationText) {
    notes.push(
      "Job cần giọng nhưng DesignPlan không có narrationSegments: SCRIPT_TOO_SHORT/NO_NARRATION_TEXT, không fake success, không music_only lặng lẽ"
    );
  }
  if (plan.narrationMetrics) {
    const m = plan.narrationMetrics;
    notes.push(
      `Narration segments: ${narrationSegments.length} cảnh, map claim ${m.mappedSentenceCount}/${m.sentenceCount} câu, pad=${m.padSentenceCount}, est=${m.estSec}s/${m.targetSec}s`
    );
  }
  if (opts?.boardProvidesHookCaption && !(opts.explicitTextOverlay?.length)) {
    notes.push(
      "Board đã tự render headline hook + stat pills + caption: tắt overlay Format B của plan khi render để không đè stage/pills (cue vẫn nằm trong DesignPlan cho QA)"
    );
  }
  notes.push(
    `Hình trực quan từng cảnh: ${plan.scenes.map((s) => s.visual.grammar).join(" -> ")} (grammar theo cơ chế claim, nhãn số kèm đối tượng)`
  );
  notes.push(
    "M8.10 compose nhận storyboard directive: scene count/timing/representation từ plan lái scene thật qua adapter M8.7 (gộp/tách scene nguồn, giữ model binding); exporter vẫn nhận sceneDurationsSec cùng profile"
  );
  return {
    format: plan.format,
    representation: plan.representation,
    experienceType: experienceTypeForRepresentation(plan.representation),
    durationTargetSec: plan.durationTargetSec,
    sceneCount: plan.scenes.length,
    sceneDurationsSec,
    audioMode: plan.audio.mode,
    loudnessTargetLufs: plan.audio.loudnessTargetLufs,
    narrationText,
    narrationSegments,
    narrationMetrics: plan.narrationMetrics,
    captionCues,
    // Không đốt hook/payoff/comment chữ lớn giữa khung (hướng Abigail
    // 2026-12-14): chỉ nhãn ngắn + mốc số verified ngắn hạn của plan được render, và tắt hẳn khi board
    // đã tự render headline/pills/caption. Overlay tường minh vẫn thắng.
    eyePath: plan.scenes.map((s) => s.eyePath).filter(Boolean),
    visualGrammar: plan.visualGrammar,
    visualGrammars: plan.scenes.map((s) => s.visual.grammar),
    visualLabels: plan.scenes.map((s) => [...s.visual.labels]),
    visualLayouts: plan.scenes.map((s) => s.visual.layoutMode ?? "mechanism_full"),
    visualEvents: plan.scenes.map((s) => (s.visual.events ?? []).map((e) => ({ ...e }))),
    overlayCues:
      opts?.explicitTextOverlay && opts.explicitTextOverlay.length > 0
        ? opts.explicitTextOverlay
        : opts?.boardProvidesHookCaption
          ? []
          : plan.overlayCues.filter((c) => c.role === "label" || c.role === "milestone"),
    renderBinding: `${plan.schemaVersion}:${plan.format}:${plan.representation}:${plan.rendererBinding.engine}`,
    storyboard: {
      representation: plan.representation,
      format: plan.format,
      scenes: plan.scenes.map((s) => ({
        sceneIndex: s.sceneIndex,
        startSec: s.startSec,
        endSec: s.endSec,
        objective: s.objective,
        claimIds: [...s.claimIds],
        onScreenText: [...s.visual.onScreenText],
        narration: s.narration,
        eyePath: s.eyePath,
      })),
    },
    coverTitle: plan.cover.title,
    captionPost: plan.captionPost,
    notes,
  };
}

/** Export options fragment driven by the binding; merge into M8.9 options. */
export function designPlanExportOptions(
  binding: DesignPlanRenderBinding
): Pick<
  M89ExportOptions,
  | "audioMode"
  | "targetDurationSec"
  | "sceneDurationsSec"
  | "narrationText"
  | "narrationSegments"
  | "captionCues"
  | "eyePath"
  | "visualGrammar"
  | "visualGrammars"
  | "visualLabels"
  | "visualLayouts"
  | "visualEvents"
  | "textOverlay"
  | "renderBinding"
  | "loudnessTargetLufs"
> {
  return {
    audioMode: binding.audioMode,
    targetDurationSec: binding.durationTargetSec,
    sceneDurationsSec: binding.sceneDurationsSec,
    ...(binding.narrationText ? { narrationText: binding.narrationText } : {}),
    ...(binding.narrationSegments.length > 0
      ? { narrationSegments: binding.narrationSegments }
      : {}),
    ...(binding.captionCues.length > 0 ? { captionCues: binding.captionCues } : {}),
    ...(binding.eyePath.length > 0 ? { eyePath: binding.eyePath } : {}),
    ...(binding.visualGrammar ? { visualGrammar: binding.visualGrammar } : {}),
    visualGrammars: binding.visualGrammars,
    visualLabels: binding.visualLabels,
    visualLayouts: binding.visualLayouts,
    visualEvents: binding.visualEvents,
    ...(binding.overlayCues.length > 0 ? { textOverlay: binding.overlayCues } : {}),
    renderBinding: binding.renderBinding,
    loudnessTargetLufs: binding.loudnessTargetLufs,
  };
}

export interface PostReadyCopyLike {
  title: string;
  description: string;
  hashtagLine: string;
  captionBody: string;
}

/**
 * Packaging precedence: a valid DesignPlan cover/captionPost wins over the
 * legacy viral copy builder, because cover and hook must make the same
 * promise. Falls back to the legacy copy when the plan packaging is
 * incomplete (title >5 words, caption empty, hashtags outside 3..5).
 */
export function resolveDesignPlanPackaging(
  plan: DesignPlan | null | undefined,
  fallback: PostReadyCopyLike
): PostReadyCopyLike & { source: "design_plan" | "legacy" } {
  if (!plan) return { ...fallback, source: "legacy" };
  const title = plan.cover.title.trim();
  const titleWords = title.split(/\s+/).filter(Boolean).length;
  const captionText = plan.captionPost.text.trim();
  const hashtags = plan.captionPost.hashtags.filter((h) => h.trim().length > 1);
  if (!title || titleWords > 5 || !captionText || hashtags.length < 3 || hashtags.length > 5) {
    return { ...fallback, source: "legacy" };
  }
  const hashtagLine = hashtags.join(" ");
  return {
    title,
    description: captionText,
    hashtagLine,
    captionBody: `${captionText}\n${hashtagLine}`,
    source: "design_plan",
  };
}
