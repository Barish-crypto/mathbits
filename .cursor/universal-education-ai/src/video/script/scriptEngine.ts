import type { ScriptSegment, VideoConcept, VideoScript } from "../types.js";
import type { VideoResearchPackage } from "../research/researchPackage.js";

const VI_MERGE_SEGMENTS: Array<Omit<ScriptSegment, "segment_id" | "knowledge_refs" | "claim_refs">> = [
  {
    narration: "Máy tính sắp xếp dữ liệu như thế nào?",
    estimated_duration: 5,
    scene_reference: "s1",
    visual_direction: "Title board + unsorted bars",
    motion_direction: "Fade in array",
    sound_direction: "Soft bed under voice",
  },
  {
    narration: "Hôm nay ta xem Merge Sort — sắp xếp trộn theo chia để trị.",
    estimated_duration: 7,
    scene_reference: "s2",
    visual_direction: "Highlight whole array",
    motion_direction: "Label Merge Sort O(n log n)",
    sound_direction: "Narration lead",
  },
  {
    narration: "Chia mảng thành hai nửa, rồi sắp xếp đệ quy từng nửa.",
    estimated_duration: 8,
    scene_reference: "s3",
    visual_direction: "Divide markers at mid",
    motion_direction: "Split animation",
    sound_direction: "Narration lead",
  },
  {
    narration: "Khi còn một phần tử, đoạn đó đã được coi là đã sắp.",
    estimated_duration: 6,
    scene_reference: "s4",
    visual_direction: "Base-case singles",
    motion_direction: "Pulse base cases",
    sound_direction: "Narration lead",
  },
  {
    narration:
      "Hai nửa đã sắp được gộp bằng so sánh phần tử đầu; ưu tiên trái khi bằng nhau để giữ ổn định.",
    estimated_duration: 12,
    scene_reference: "s5",
    visual_direction: "Merge compare highlights",
    motion_direction: "Two-pointer merge",
    sound_direction: "Narration lead",
  },
  {
    narration:
      "Ví dụ độc lập: gộp [2,4,5] và [0,1,3] cần đúng bốn lần so sánh đầu — không phải sáu.",
    estimated_duration: 10,
    scene_reference: "s6",
    visual_direction: "Independent merge check HUD",
    motion_direction: "Count comparisons = 4",
    sound_direction: "Narration lead",
  },
  {
    narration: "Độ phức tạp thời gian là O của n log n. Chia, sắp, rồi trộn.",
    estimated_duration: 8,
    scene_reference: "s7",
    visual_direction: "Sorted result + complexity badge",
    motion_direction: "Settle final array",
    sound_direction: "Narration lead",
  },
];

export function buildScript(
  concept: VideoConcept,
  research: VideoResearchPackage,
  language = "vi"
): VideoScript {
  const claimRefs = research.verified_claims.map((c) => c.claim_id);
  const knowledgeRefs = research.researched ? [research.package_id] : [];

  let segments: ScriptSegment[];
  if (/merge\s*sort/i.test(concept.title) && language.startsWith("vi")) {
    segments = VI_MERGE_SEGMENTS.map((s, i) => ({
      ...s,
      segment_id: `seg-${i + 1}`,
      knowledge_refs: knowledgeRefs,
      claim_refs: claimRefs,
    }));
  } else {
    segments = concept.narrative_structure.map((beat, i) => ({
      segment_id: `seg-${i + 1}`,
      narration: `${beat}: ${concept.core_message}`,
      estimated_duration: Math.max(4, Math.round(concept.estimated_duration_sec / concept.scene_count)),
      scene_reference: `s${i + 1}`,
      visual_direction: concept.visual_opportunities[0] || "DIAGRAM",
      motion_direction: "gentle motion",
      sound_direction: "narration lead",
      knowledge_refs: knowledgeRefs,
      claim_refs: claimRefs,
    }));
  }

  // Attach contested warnings into last segment notes via claim_refs of contested
  if (research.contested_claims.length) {
    const last = segments[segments.length - 1]!;
    last.claim_refs = [
      ...last.claim_refs,
      ...research.contested_claims.map((c) => c.claim_id),
    ];
  }

  const total = segments.reduce((a, s) => a + s.estimated_duration, 0);
  return {
    language,
    title: concept.title,
    segments,
    total_estimated_duration: total,
  };
}
