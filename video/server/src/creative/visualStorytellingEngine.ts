/**
 * VisualStorytellingEngine — narrative beats → scene visual intents.
 * Owned by StoryboardAgent; reuses sceneVisualPlanner.
 */
import { planSceneVisual } from "../visual/sceneVisualPlanner.js";
import type { CreativeBrief, CreativeConcept, NarrativePlan, VisualBeatPlan } from "./types.js";

export class VisualStorytellingEngine {
  build(
    brief: CreativeBrief,
    concept: CreativeConcept,
    narrative: NarrativePlan
  ): VisualBeatPlan[] {
    return narrative.beats.map((beat, i) => {
      const planned = planSceneVisual({
        sceneNumber: i + 1,
        role: beat.role,
        sceneText: beat.text,
        topic: brief.topic,
        language: brief.language,
        styleHint: `${concept.visualThesis}; genre=${brief.genre}`,
        index: i,
      });

      return {
        sceneNumber: i + 1,
        role: beat.role,
        description: planned.visualIntent || beat.visualIntent || beat.text.slice(0, 120),
        searchQuery: planned.searchQueries?.[0] || brief.topic,
        composition: `${planned.motion}; ${planned.colorMood}; subject-centered vertical`,
        transition: "fade",
        durationSec: beat.targetSec,
      };
    });
  }
}
