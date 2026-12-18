/**
 * DesignPlan storyboard → M8.7 composed experience adapter (lát cắt 6).
 *
 * M8.7 composer tự chọn scene từ template semantic; DesignPlan (M8.11) là
 * nguồn sự thật cho storyboard: số scene, timing từng scene và representation
 * phải lái compose thật thay vì chỉ ghi cảnh báo SCENE_COUNT_MISMATCH.
 * Adapter này biến đổi experience đã compose theo directive một cách an
 * toàn: scene nguồn được gộp (plan ít scene hơn) hoặc tách dùng lại model
 * binding (plan nhiều scene hơn), narration/subtitle dựng lại theo timing
 * plan, timeline + validation tính lại. Model binding/controller session
 * thật được giữ nguyên — không bịa model hay kết quả mô phỏng.
 */
import type {
  M87ComposedExperience,
  M87ComposedScene,
  M87NarrationSegment,
  M87SubtitleCueRecord,
} from "./types.js";
import { validateM87Experience } from "./validator.js";
import type { SceneEyePath } from "../m89/types.js";

export interface StoryboardDirectiveScene {
  sceneIndex: number;
  startSec: number;
  endSec: number;
  objective: string;
  claimIds: string[];
  onScreenText: string[];
  /** Nhãn số/đối tượng của cảnh từ DesignPlan (board/caption). */
  labels?: string[];
  narration: string | null;
  /** Đường mắt scene (mọi chủ đề generic/explainer/sourced đều có từ DesignPlan). */
  eyePath?: SceneEyePath;
}

export interface StoryboardDirective {
  representation: string;
  format?: string;
  /** Hook đã duyệt của DesignPlan: hiện nguyên văn ở cảnh đầu. */
  hookText?: string;
  scenes: StoryboardDirectiveScene[];
}

export interface StoryboardAdaptResult {
  experience: M87ComposedExperience;
  applied: boolean;
  notes: string[];
}

function chunkText(text: string, maxChars = 52): string[] {
  const chunks: string[] = [];
  let current = "";
  for (const w of text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean)) {
    const next = current ? `${current} ${w}` : w;
    if (next.length <= maxChars) current = next;
    else {
      if (current) chunks.push(current);
      current = w;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function rebuildNarration(
  sceneId: string,
  text: string,
  durationSec: number,
  base: M87ComposedScene,
  captionText?: string
): { narrationSegments: M87NarrationSegment[]; subtitleCues: M87SubtitleCueRecord[] } {
  const clean = text.replace(/\s+/g, " ").trim();
  // Caption tách khỏi narration: format music-only không có lời dẫn nhưng
  // vẫn phải hiện chữ của plan (onScreenText/hook), không kế thừa template.
  const caption = (captionText ?? clean).replace(/\s+/g, " ").trim();
  if (!clean && !caption) return { narrationSegments: [], subtitleCues: [] };
  const prev = base.narrationSegments[0];
  const segmentId = `${sceneId}-nar-1`;
  const chunks = chunkText(caption);
  return {
    narrationSegments: [
      {
        segmentId,
        sceneId,
        order: 1,
        text: clean || caption,
        startSec: 0,
        endSec: durationSec,
        voiceProfile: prev?.voiceProfile ?? "default",
        audioStatus: prev?.audioStatus ?? "fallback_text_only",
        providerName: prev?.providerName ?? "text_only",
        audioFilePath: null,
        fallbackReason: prev?.fallbackReason,
      },
    ],
    subtitleCues: chunks.map((chunk, i) => ({
      cueId: `${sceneId}-cue-${i + 1}`,
      sceneId,
      segmentId,
      text: chunk,
      startSec: Number(((durationSec * i) / chunks.length).toFixed(3)),
      endSec: Number(((durationSec * (i + 1)) / chunks.length).toFixed(3)),
      safeZone: "bottom_center" as const,
      preservesNotation: true,
    })),
  };
}

/** Phân bổ scene nguồn vào từng scene plan: gộp khi plan ít hơn, tách khi nhiều hơn. */
function sourceGroups(sourceCount: number, planCount: number): number[][] {
  const groups: number[][] = [];
  for (let i = 0; i < planCount; i++) {
    const start = Math.floor((i * sourceCount) / planCount);
    const end = Math.max(start + 1, Math.floor(((i + 1) * sourceCount) / planCount));
    const group: number[] = [];
    for (let j = start; j < Math.min(end, sourceCount); j++) group.push(j);
    groups.push(group.length ? group : [Math.min(start, sourceCount - 1)]);
  }
  return groups;
}

export function applyStoryboardDirective(
  experience: M87ComposedExperience,
  directive: StoryboardDirective | null | undefined
): StoryboardAdaptResult {
  if (!directive || !Array.isArray(directive.scenes) || directive.scenes.length === 0) {
    return { experience, applied: false, notes: ["Không có storyboard directive hợp lệ; giữ nguyên compose M8.7."] };
  }
  const planScenes = [...directive.scenes].sort((a, b) => a.sceneIndex - b.sceneIndex);
  if (planScenes.some((s) => !(s.endSec > s.startSec))) {
    return { experience, applied: false, notes: ["Storyboard directive có scene timing không hợp lệ; giữ nguyên compose M8.7."] };
  }
  if (experience.scenes.length === 0) {
    return { experience, applied: false, notes: ["Experience không có scene nguồn để adapt."] };
  }

  const cloned = structuredClone(experience);
  const groups = sourceGroups(cloned.scenes.length, planScenes.length);
  const usedIds = new Set<string>();
  const scenes: M87ComposedScene[] = planScenes.map((plan, i) => {
    const group = groups[i]!.map((idx) => cloned.scenes[idx]!);
    const base = group[0]!;
    const durationSec = Number((plan.endSec - plan.startSec).toFixed(3));
    let sceneId = group.length === 1 && planScenes.length === cloned.scenes.length
      ? base.sceneId
      : `${base.sceneId}-dp${i + 1}`;
    while (usedIds.has(sceneId)) sceneId = `${sceneId}-x`;
    usedIds.add(sceneId);
    // Chỉ format có giọng đọc mới được kế thừa narration template khi plan
    // thiếu narration. Format music-only/hook-board: narration template
    // (tiếng Anh) lọt thành caption là lỗi đã thấy ở bản thử A02/A05 —
    // caption phải đến từ onScreenText/hook/objective của chính plan.
    const isVoiceFormat = directive.format === "C_explainer_voice";
    const narrationText =
      plan.narration?.trim() ||
      (isVoiceFormat
        ? group.flatMap((s) => s.narrationSegments.map((n) => n.text)).join(" ").trim()
        : "");
    const hookText = directive.hookText?.replace(/\s+/g, " ").trim() || "";
    const captionText =
      narrationText ||
      plan.onScreenText.map((t) => t.trim()).filter(Boolean).join(" · ") ||
      (i === 0 ? hookText : "") ||
      plan.objective;
    const { narrationSegments, subtitleCues } = rebuildNarration(
      sceneId, narrationText, durationSec, base, captionText
    );
    const concepts = [...new Set(group.flatMap((s) => s.conceptsCovered))];
    return {
      ...structuredClone(base),
      sceneId,
      order: i + 1,
      // Cảnh đầu mang hook nguyên văn làm headline; các cảnh sau theo objective.
      title:
        (i === 0 && hookText ? hookText : plan.objective.replace(/\s+/g, " ").trim()).slice(0, 90) ||
        base.title,
      purpose: plan.objective || base.purpose,
      conceptsCovered: concepts.length ? concepts : base.conceptsCovered,
      durationSec,
      visualComposition: {
        ...structuredClone(base.visualComposition),
        visualizationType: directive.representation || base.visualComposition.visualizationType,
        primaryVisualElement:
          (i === 0 && hookText ? hookText : plan.onScreenText[0]?.trim()) ||
          base.visualComposition.primaryVisualElement,
      },
      narrationSegments,
      subtitleCues,
      interactionPoints: base.interactionPoints.map((p) => ({ ...p, sceneId })),
      entryCondition: i === 0 ? "experience_start" : `after:plan-scene-${i}`,
      exitCondition: `elapsed:${durationSec}s`,
      transitionIn: i === 0 ? ("cut" as const) : base.transitionIn,
    };
  });

  let cursor = 0;
  const ranges = scenes.map((s, i) => {
    const startSec = Number(cursor.toFixed(3));
    cursor = Number((cursor + s.durationSec).toFixed(3));
    return {
      sceneId: s.sceneId,
      sceneIndex: i,
      startSec,
      endSec: cursor,
      executionPolicy: s.executionPolicy,
    };
  });
  cloned.scenes = scenes;
  cloned.timeline = {
    ...cloned.timeline,
    currentSceneIndex: 0,
    currentSceneId: scenes[0]?.sceneId ?? "",
    currentTimeSec: 0,
    totalEstimatedDurationSec: cursor,
    sceneTimeRanges: ranges,
    lastSyncedAt: new Date().toISOString(),
  };
  // parameterBindings trỏ theo sceneId mới; controller session thật giữ nguyên.
  const bindingByModel = new Map(cloned.parameterBindings.map((b) => [b.modelId, b]));
  cloned.parameterBindings = scenes.flatMap((s) => {
    if (!s.modelBinding) return [];
    const prev = bindingByModel.get(s.modelBinding.modelId);
    if (!prev) return [];
    return [{ ...prev, sceneId: s.sceneId }];
  });
  cloned.updatedAt = new Date().toISOString();
  cloned.validation = validateM87Experience(cloned);
  return {
    experience: cloned,
    applied: true,
    notes: [
      `DesignPlan storyboard lái compose: ${experience.scenes.length} scene nguồn → ${scenes.length} scene plan, representation=${directive.representation}, tổng ${cursor}s.`,
      ...(planScenes.length > experience.scenes.length
        ? ["Plan nhiều scene hơn compose: scene tách dùng lại model binding thật của scene nguồn."]
        : planScenes.length < experience.scenes.length
          ? ["Plan ít scene hơn compose: scene nguồn kề nhau được gộp, concept/model của nhóm được giữ."]
          : []),
    ],
  };
}
