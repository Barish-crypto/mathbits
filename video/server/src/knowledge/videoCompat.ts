/**
 * Compatibility bridge: Knowledge Universe ↔ existing free-produce video path.
 * Same knowledge object + simulation must eventually feed both interactive and video.
 * M30.1 documents the path; does not break free-produce.
 */

export interface VideoCompatPlan {
  canFeedFreeProduce: true;
  topicSuggestion: string;
  freeProduceEntry: string;
  cinematicDirectionModule: string;
  sharedSimulationRule: string;
  notes: string[];
  notYetWired: string[];
}

export function buildVideoCompat(knowledgeTitle: string, knowledgeId: string): VideoCompatPlan {
  return {
    canFeedFreeProduce: true,
    topicSuggestion: `Giải thích ${knowledgeTitle} cho người mới học (có mô phỏng từng bước)`,
    freeProduceEntry: "POST /api/pipeline/free-produce → freeLivePipeline.ts",
    cinematicDirectionModule: "server/src/direction/ (prior reel M30.1 — Educational Video export engine)",
    sharedSimulationRule:
      "Interactive learning and video export must consume the same AlgorithmExecutionResult / SimulationSpec; LLM must not invent states for either path.",
    notes: [
      `Knowledge object ${knowledgeId} can seed the free-produce topic string today`,
      "Merge Sort + Bubble Sort + Binary Search share AlgorithmExecutionResult across learn + export",
      "Audio default is music_only; FFmpeg lavfi boards package f(t) samples for TikTok",
      "Do not fork a second implementation of an algorithm for video frames",
    ],
    notYetWired: [
      "Subtitle sync from algorithm step timestamps",
      "Three.js/WebGL interactive board on the website (CPU lavfi export works today)",
      "Remaining CS topics still use conceptual frames until engines land",
    ],
  };
}
