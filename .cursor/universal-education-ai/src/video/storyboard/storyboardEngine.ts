import type { Storyboard, StoryboardScene, VideoScript, AspectRatio, VisualType } from "../types.js";
import type { VideoConcept } from "../types.js";

export class StoryboardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StoryboardError";
  }
}

export function buildStoryboard(
  script: VideoScript,
  concept: VideoConcept,
  aspect: AspectRatio = "16:9"
): Storyboard {
  const visual: VisualType =
    (concept.visual_opportunities[0] as VisualType) || "ALGORITHM_VISUALIZATION";

  const scenes: StoryboardScene[] = script.segments.map((seg, i) => ({
    scene_id: seg.scene_reference || `s${i + 1}`,
    sequence: i + 1,
    duration: seg.estimated_duration,
    narration_ref: seg.segment_id,
    visual_type: visual,
    composition: aspect === "16:9" ? "landscape_safe_center" : "vertical_safe_center",
    camera: i === 0 ? "push_in" : "static",
    objects: ["array_bars", "labels", "complexity_badge"],
    animation: seg.motion_direction,
    transitions: i === 0 ? "fade_in" : "cut",
    audio_cues: [seg.sound_direction],
    subtitles: seg.narration,
    source_refs: [],
    knowledge_refs: seg.knowledge_refs,
    educational_purpose: concept.learning_objectives[Math.min(i, concept.learning_objectives.length - 1)] || "explain",
  }));

  const total = scenes.reduce((a, s) => a + s.duration, 0);
  validateStoryboard({ scenes, total_duration: total, aspect_ratio: aspect }, script);
  return { scenes, total_duration: total, aspect_ratio: aspect };
}

export function validateStoryboard(board: Storyboard, script: VideoScript): void {
  if (!board.scenes.length) throw new StoryboardError("no scenes");
  for (const s of board.scenes) {
    if (s.duration <= 0) throw new StoryboardError(`invalid duration ${s.scene_id}`);
    if (!s.educational_purpose.trim()) {
      throw new StoryboardError(`missing educational purpose ${s.scene_id}`);
    }
    const seg = script.segments.find((x) => x.segment_id === s.narration_ref);
    if (!seg) throw new StoryboardError(`missing narration_ref ${s.narration_ref}`);
  }
  const drift = Math.abs(board.total_duration - script.total_estimated_duration);
  if (drift > 2) {
    throw new StoryboardError(
      `timeline drift ${drift}s between storyboard and script`
    );
  }
}
