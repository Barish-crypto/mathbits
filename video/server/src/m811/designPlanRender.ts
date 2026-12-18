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
import type {
  M89AnchorBadge,
  M89ExportOptions,
  M89SceneMechanism,
  M89SceneVisualAsset,
  M89TextOverlayCue,
} from "../m89/types.js";
import {
  M89_KNOWN_MECHANISM_PRIMITIVES,
  assessM89SceneGraph,
  cloneDrawableM89SceneGraph,
} from "../m89/types.js";
import {
  downgradeDesignPlanToMusicOnly,
  validateDesignPlan,
  type BuildDesignPlanInput,
  type DesignPlan,
  type DesignPlanValidation,
} from "./designPlan.js";
import type { StoryboardDirective } from "../m87/storyboardAdapter.js";
import {
  edgeTtsPreflight,
  type EdgeTtsPreflightResult,
} from "../providers/adapters/edgeTtsAdapter.js";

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
  /** Format C narration script joined from scenes; null for A/B. */
  narrationText: string | null;
  /** Plan caption cues on the plan timeline (C: narration, B: objective); empty for A. */
  captionCues: Array<{ startSec: number; endSec: number; text: string; anchor?: string }>;
  /** Đường mắt từng scene lái render/QA (nguyên tắc cốt lõi 2026-12-15). */
  eyePath: DesignPlan["scenes"][number]["eyePath"][];
  visualGrammar?: string;
  visualGrammars: string[];
  visualLabels: string[][];
  /** Hook đã duyệt: renderer hiện nguyên văn ở khung/cảnh đầu. */
  hookText: string;
  /** Chữ/số trên board từng cảnh từ plan (onScreenText) cho renderer mã hoá đúng ví dụ. */
  visualOnScreenText: string[][];
  /** Bố cục từng cảnh luân phiên theo beat (khung hình động). */
  visualLayouts: string[];
  /** Sự kiện hình từng cảnh renderer thực thi reveal mỗi ~1.2-2s. */
  visualEvents: Array<Array<{ atSec: number; kind: string; label: string }>>;
  visualMechanisms: Array<M89SceneMechanism | null>;
  /** Primitive lạ đã hạ về text_board_fallback (elements/process giữ nguyên). */
  visualMechanismWarnings: string[];
  visualTextAnchors: Array<Array<{ text: string; element: string; mechanism: string }>>;
  /** Ảnh asset từng scene truyền nguyên vẹn xuống renderer (null = procedural). */
  visualAssets: Array<M89SceneVisualAsset | null>;
  /**
   * Anchor badge + mốc payoff vòng 3: bridge/renderer chỉ hiện text
   * thật/stat payoff từ startSec/payoffAtSec, trước đó placeholder "?".
   * Thiếu các field này bridge phải suy gate từ nhãn đã mask.
   */
  anchorBadge: M89AnchorBadge | null;
  payoffAtSec: number;
  payoffText: string;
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
  const narrationText =
    plan.format === "C_explainer_voice"
      ? plan.scenes
          .map((s) => (s.narration ?? "").trim())
          .filter(Boolean)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim() || null
      : null;
  // Format C: caption theo narration. Format B (kể cả hạ cấp từ C khi
  // thoại hỏng): caption từ objective/mechanism từng cảnh trong plan.
  const captionCues =
    plan.format === "A_music_only"
      ? []
      : plan.scenes.flatMap((s) =>
          s.captionCues.map((c) => ({ startSec: c.startSec, endSec: c.endSec, text: c.text, anchor: c.anchor }))
        );
  const notes: string[] = [
    `DesignPlan ${plan.format}/${plan.representation} lái render: ${plan.durationTargetSec}s, ${plan.scenes.length} planned scenes, audio=${plan.audio.mode}`,
  ];
  if (plan.format === "C_explainer_voice" && !narrationText) {
    notes.push(
      "Format C nhưng DesignPlan không có narration: voice sẽ fallback trung thực (NO_NARRATION_TEXT), không fake success"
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
  // Mechanism/anchors truyền nguyên vẹn; primitive lạ -> board sạch + warning
  // metadata (notes + visualMechanismWarnings), không vẽ bể generic.
  // Scene graph (mechanism.graph, đọc phòng thủ qua unknown để không phụ
  // thuộc type DesignPlan phía designPlan.ts) đi theo binding nguyên vẹn:
  // graph hợp lệ vẫn giữ kể cả khi primitive lạ hạ text_board_fallback
  // (renderer vẽ graph), graph hỏng (rỗng/mọi node kind lạ) bỏ + warning.
  const visualMechanismWarnings: string[] = [];
  const visualMechanisms = plan.scenes.map((s) => {
    if (!s.visual.mechanism) return null;
    const primitive = s.visual.mechanism.primitive;
    const elements = [...s.visual.mechanism.elements];
    const process = s.visual.mechanism.process;
    const rawGraph = (s.visual.mechanism as { graph?: unknown }).graph;
    const graphAssessment = assessM89SceneGraph(rawGraph);
    const graph = cloneDrawableM89SceneGraph(rawGraph);
    const graphBroken = graphAssessment.status === "empty" || graphAssessment.status === "undrawable";
    const graphBrokenNote = graphAssessment.status === "empty"
      ? "scene graph rỗng (không có node) đã bị bỏ khỏi binding"
      : `scene graph không vẽ được (mọi node kind lạ: ${graphAssessment.unknownKinds.join(", ")}) đã bị bỏ khỏi binding`;
    const pushWarning = (warning: string) => {
      visualMechanismWarnings.push(warning);
      notes.push(warning);
    };
    if (M89_KNOWN_MECHANISM_PRIMITIVES.has(primitive)) {
      if (graphBroken) pushWarning(`scene ${s.sceneIndex}: ${graphBrokenNote}`);
      return { primitive, elements, process, ...(graph ? { graph } : {}) };
    }
    if (graph) {
      pushWarning(
        `scene ${s.sceneIndex}: primitive lạ '${primitive}' -> text_board_fallback ` +
        `nhưng scene graph hợp lệ (${graphAssessment.drawableNodeCount}/${graphAssessment.nodeCount} node vẽ được) ` +
        `được giữ nguyên trong binding để renderer vẽ graph`
      );
      return { primitive: "text_board_fallback", elements, process, graph };
    }
    pushWarning(
      `scene ${s.sceneIndex}: primitive lạ '${primitive}' -> text_board_fallback (board chữ/số sạch)` +
      (graphBroken ? `; ${graphBrokenNote}` : "")
    );
    return { primitive: "text_board_fallback", elements, process };
  });
  // Asset ảnh truyền nguyên vẹn (clone JSON) xuống renderer; đọc phòng thủ
  // qua unknown để không phụ thuộc type DesignPlanScene.visual.asset.
  // Renderer tự fallback + warning ASSET_* khi path thiếu/hỏng/url-only.
  const visualAssets: Array<M89SceneVisualAsset | null> = plan.scenes.map((s) => {
    const asset = (s.visual as { asset?: unknown }).asset;
    if (!asset || typeof asset !== "object" || Array.isArray(asset)) return null;
    try {
      return JSON.parse(JSON.stringify(asset)) as M89SceneVisualAsset;
    } catch {
      return null;
    }
  });
  const assetSceneCount = visualAssets.filter(Boolean).length;
  if (assetSceneCount > 0) {
    notes.push(
      `Ảnh asset minh họa nền ở ${assetSceneCount}/${plan.scenes.length} scene (composite cover-crop + gradient, primitive/nhãn vẽ trên lớp phủ; file thiếu/hỏng fallback procedural + warning layout QA)`
    );
  }
  if (plan.anchorBadge) {
    notes.push(
      `Anchor badge "${plan.anchorBadge.text}" chỉ hiện text thật từ ${plan.anchorBadge.startSec ?? plan.payoff.atSec}s (payoff ${plan.payoff.atSec}s), trước đó placeholder "${plan.anchorBadge.placeholderText ?? "?"}"`
    );
  }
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
    captionCues,
    // Không đốt hook/payoff/comment chữ lớn giữa khung (hướng Abigail
    // 2026-12-14): chỉ nhãn ngắn + mốc số verified ngắn hạn của plan được render, và tắt hẳn khi board
    // đã tự render headline/pills/caption. Overlay tường minh vẫn thắng.
    eyePath: plan.scenes.map((s) => s.eyePath).filter(Boolean),
    visualGrammar: plan.visualGrammar,
    visualGrammars: plan.scenes.map((s) => s.visual.grammar),
    visualLabels: plan.scenes.map((s) => [...s.visual.labels]),
    hookText: plan.hook.text,
    visualOnScreenText: plan.scenes.map((s) => [...s.visual.onScreenText]),
    visualLayouts: plan.scenes.map((s) => s.visual.layoutMode ?? "mechanism_full"),
    visualEvents: plan.scenes.map((s) => (s.visual.events ?? []).map((e) => ({ ...e }))),
    visualMechanisms,
    visualMechanismWarnings,
    visualTextAnchors: plan.scenes.map((s) =>
      (s.visual.textAnchors ?? []).map((a) => ({ text: a.text, element: a.element, mechanism: a.mechanism }))
    ),
    visualAssets,
    anchorBadge: plan.anchorBadge
      ? {
          text: plan.anchorBadge.text,
          claimId: plan.anchorBadge.claimId,
          zone: plan.anchorBadge.zone,
          // Badge thiếu startSec (plan cũ): gate theo mốc payoff thay
          // vì hiện text thật từ frame đầu.
          startSec: plan.anchorBadge.startSec ?? plan.payoff.atSec,
          placeholderText: plan.anchorBadge.placeholderText ?? "?",
        }
      : null,
    payoffAtSec: plan.payoff.atSec,
    payoffText: plan.payoff.text,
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
      hookText: plan.hook.text,
      scenes: plan.scenes.map((s) => ({
        sceneIndex: s.sceneIndex,
        startSec: s.startSec,
        endSec: s.endSec,
        objective: s.objective,
        claimIds: [...s.claimIds],
        onScreenText: [...s.visual.onScreenText],
        labels: [...s.visual.labels],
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
  | "captionCues"
  | "eyePath"
  | "visualGrammar"
  | "visualGrammars"
  | "visualLabels"
  | "hookText"
  | "visualOnScreenText"
  | "visualLayouts"
  | "visualEvents"
  | "visualMechanisms"
  | "visualMechanismWarnings"
  | "visualTextAnchors"
  | "visualAssets"
  | "anchorBadge"
  | "payoffAtSec"
  | "payoffText"
  | "textOverlay"
  | "renderBinding"
  | "loudnessTargetLufs"
> {
  return {
    audioMode: binding.audioMode,
    targetDurationSec: binding.durationTargetSec,
    sceneDurationsSec: binding.sceneDurationsSec,
    ...(binding.narrationText ? { narrationText: binding.narrationText } : {}),
    ...(binding.captionCues.length > 0 ? { captionCues: binding.captionCues } : {}),
    ...(binding.eyePath.length > 0 ? { eyePath: binding.eyePath } : {}),
    ...(binding.visualGrammar ? { visualGrammar: binding.visualGrammar } : {}),
    visualGrammars: binding.visualGrammars,
    visualLabels: binding.visualLabels,
    hookText: binding.hookText,
    visualOnScreenText: binding.visualOnScreenText,
    visualLayouts: binding.visualLayouts,
    visualEvents: binding.visualEvents,
    visualMechanisms: binding.visualMechanisms,
    ...(binding.visualMechanismWarnings.length > 0 ? { visualMechanismWarnings: binding.visualMechanismWarnings } : {}),
    visualTextAnchors: binding.visualTextAnchors,
    ...(binding.visualAssets.some(Boolean) ? { visualAssets: binding.visualAssets } : {}),
    ...(binding.anchorBadge ? { anchorBadge: binding.anchorBadge } : {}),
    payoffAtSec: binding.payoffAtSec,
    payoffText: binding.payoffText,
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

/**
 * Cổng voice preflight dùng chung cho MỌI đường vào render có thoại
 * (vòng 2, 2026-12-18). Trước đây preflight chỉ chạy ở PLANNING khi
 * plan.format === C, nên các đường sau bypass và render xong mới fail
 * critical FORMAT_C_VOICE_MISSING (job băng nổi: provenance không có
 * voicePreflight, warning create_voice_fallback sau render):
 *  - RENDERING resolve lại audio mode độc lập (explicit/env/topic/
 *    preferViral) và ghi đè binding.audioMode — plan B/A vẫn có thể bị
 *    ép voice_and_music/voice_only mà chưa preflight, hoặc plan C bị
 *    resolve thành music_only (QA critical vì plan hứa thoại).
 *  - Preflight fail nhưng hạ cấp C→B không thành công thì đường cũ vẫn
 *    render C tiếp ("QA sẽ báo trung thực") — critical chắc chắn.
 *  - QA repair / Grok auto-repair re-render dựng binding mới từ
 *    repairedPlan mà không qua preflight.
 * Hàm đồng bộ buildDesignPlanRenderBinding/designPlanExportOptions giữ
 * nguyên API; caller async gọi cổng này TRƯỚC compose/render và dùng
 * plan/effectiveAudioMode trả về. Không đường render nào được bỏ qua.
 */
export type VoicePreflightGateAction =
  | "not_needed"
  | "ok"
  | "downgraded"
  | "voice_only_unavailable"
  | "downgrade_failed";

export interface VoicePreflightRecord
  extends Omit<EdgeTtsPreflightResult, "reason"> {
  /** Rộng hơn union của adapter để khớp audioSubtitleStatus.voicePreflight. */
  reason?: string;
  downgraded: boolean;
  fromFormat?: string;
  toFormat?: string;
}

export interface VoicePreflightGateResult {
  action: VoicePreflightGateAction;
  /** Plan caller phải dùng từ đây (đã hạ cấp B nếu action=downgraded). */
  plan: DesignPlan;
  /** Validation của plan hạ cấp; null khi plan không đổi. */
  validation: DesignPlanValidation | null;
  /** Audio mode render thật sau cổng (music_only khi đã hạ cấp). */
  effectiveAudioMode: DesignPlan["audio"]["mode"];
  /** Bản ghi cho audioSubtitleStatus.voicePreflight/provenance; null khi not_needed. */
  voicePreflight: VoicePreflightRecord | null;
  downgraded: boolean;
}

export async function applyVoicePreflightGate(params: {
  plan: DesignPlan;
  /** Audio mode render đã resolve ở caller (nguồn sự thật của đường render đó). */
  audioMode: DesignPlan["audio"]["mode"];
  language: string;
  /** Input rebuild plan B khi hạ cấp (brief/selection/research/...). */
  downgradeInput: Omit<
    BuildDesignPlanInput,
    "formatOverride" | "audioMode" | "durationTargetSec" | "sceneCount" | "scriptHook"
  >;
  /** Verdict preflight đã có trong job (tránh synth lại ở re-render/repair). */
  priorPreflight?: VoicePreflightRecord | null;
  /** Inject cho test; mặc định synth thử thật bằng edgeTtsPreflight. */
  preflightFn?: (language: string) => Promise<EdgeTtsPreflightResult>;
}): Promise<VoicePreflightGateResult> {
  const { plan, audioMode } = params;
  const planNeedsVoice = plan.format === "C_explainer_voice";
  const modeNeedsVoice = audioMode === "voice_and_music" || audioMode === "voice_only";
  if (!planNeedsVoice && !modeNeedsVoice) {
    return {
      action: "not_needed",
      plan,
      validation: null,
      effectiveAudioMode: audioMode,
      voicePreflight: null,
      downgraded: false,
    };
  }

  const preflight: Omit<EdgeTtsPreflightResult, "reason"> & { reason?: string } =
    params.priorPreflight && params.priorPreflight.ok
      ? params.priorPreflight
      : await (params.preflightFn ?? ((lang: string) => edgeTtsPreflight(lang)))(
          params.language
        );

  const downgradePlan = (): {
    plan: DesignPlan;
    validation: DesignPlanValidation;
  } | null => {
    if (!planNeedsVoice) return null;
    const downgraded = downgradeDesignPlanToMusicOnly(plan, params.downgradeInput);
    if (!downgraded) return null;
    const validation = validateDesignPlan(downgraded, params.downgradeInput.brief);
    if (validation.gate === "blocked") return null;
    return { plan: downgraded, validation };
  };

  // Plan C nhưng mode render là music_only (explicit/env thắng plan
  // sourced): plan hứa thoại mà render không có thoại → QA critical
  // chắc chắn. Hạ cấp plan B trước render cho nhất quán, ghi rõ lý do.
  if (planNeedsVoice && !modeNeedsVoice) {
    const dg = downgradePlan();
    if (!dg) {
      return {
        action: "downgrade_failed",
        plan,
        validation: null,
        effectiveAudioMode: audioMode,
        voicePreflight: {
          ...preflight,
          ok: false,
          reason: preflight.reason ?? "EDGE_TTS_UNAVAILABLE",
          error: "Format C nhưng audio mode render là music_only và hạ cấp plan thất bại",
          downgraded: false,
          fromFormat: plan.format,
          toFormat: plan.format,
        },
        downgraded: false,
      };
    }
    return {
      action: "downgraded",
      plan: dg.plan,
      validation: dg.validation,
      effectiveAudioMode: "music_only",
      voicePreflight: {
        ...preflight,
        reason: preflight.ok ? undefined : preflight.reason,
        error: preflight.ok
          ? "Audio mode render là music_only nên Format C hạ cấp B để plan/QA nhất quán"
          : preflight.error,
        downgraded: true,
        fromFormat: plan.format,
        toFormat: dg.plan.format,
      },
      downgraded: true,
    };
  }

  if (preflight.ok) {
    return {
      action: "ok",
      plan,
      validation: null,
      effectiveAudioMode: audioMode,
      voicePreflight: { ...preflight, downgraded: false },
      downgraded: false,
    };
  }

  // Preflight fail + voice_only: dừng sớm, lỗi rõ, không render.
  if (audioMode === "voice_only") {
    return {
      action: "voice_only_unavailable",
      plan,
      validation: null,
      effectiveAudioMode: audioMode,
      voicePreflight: { ...preflight, downgraded: false },
      downgraded: false,
    };
  }

  // Preflight fail + voice_and_music: hạ cấp có chủ đích trước render.
  // Plan không phải C (B/A bị ép voice ở render) thì chỉ cần bỏ thoại:
  // effective mode music_only, binding từ plan vốn không có narration.
  if (!planNeedsVoice) {
    return {
      action: "downgraded",
      plan,
      validation: null,
      effectiveAudioMode: "music_only",
      voicePreflight: {
        ...preflight,
        downgraded: true,
        fromFormat: plan.format,
        toFormat: plan.format,
      },
      downgraded: true,
    };
  }
  const dg = downgradePlan();
  if (!dg) {
    // Không hạ cấp được thì DỪNG SỚM: render C tiếp là critical
    // FORMAT_C_VOICE_MISSING chắc chắn sau render dài.
    return {
      action: "downgrade_failed",
      plan,
      validation: null,
      effectiveAudioMode: audioMode,
      voicePreflight: {
        ...preflight,
        downgraded: false,
        fromFormat: plan.format,
        toFormat: plan.format,
      },
      downgraded: false,
    };
  }
  return {
    action: "downgraded",
    plan: dg.plan,
    validation: dg.validation,
    effectiveAudioMode: "music_only",
    voicePreflight: {
      ...preflight,
      downgraded: true,
      fromFormat: plan.format,
      toFormat: dg.plan.format,
    },
    downgraded: true,
  };
}
