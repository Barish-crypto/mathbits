import type { AudienceLevel, VideoConcept } from "../types.js";

export interface ConceptInput {
  topic: string;
  audience_level?: AudienceLevel;
  target_duration?: number;
  language?: string;
  aspect_ratio?: string;
  visual_style?: string;
  educational_purpose?: string;
}

function detectDomain(topic: string): { domain: string; complexity: VideoConcept["production_complexity"]; review: string[] } {
  const t = topic.toLowerCase();
  if (/merge\s*sort|bubble\s*sort|quick\s*sort|binary\s*search|algorithm|thuật toán|sap xep/.test(t)) {
    return { domain: "computer_science", complexity: "medium", review: [] };
  }
  if (/black\s*hole|hố đen|relativity|quantum|neutron\s*star/.test(t)) {
    return {
      domain: "astronomy_physics",
      complexity: "high",
      review: ["Requires careful physical models; mark simplifications explicitly"],
    };
  }
  if (/evolution|tiến hóa|dna|cell|protein|chemistry|hóa học/.test(t)) {
    return {
      domain: "biology_chemistry",
      complexity: "high",
      review: ["Biological visuals are schematic; label educational simplifications"],
    };
  }
  if (/neural\s*net|mạng neuron|deep\s*learning|transformer/.test(t)) {
    return { domain: "artificial_intelligence", complexity: "high", review: [] };
  }
  if (/derivative|integral|matrix|probability|toán|calculus/.test(t)) {
    return { domain: "mathematics", complexity: "medium", review: [] };
  }
  return {
    domain: "general",
    complexity: "medium",
    review: ["Domain visualization quality varies; may need special assets"],
  };
}

export function buildVideoConcept(input: ConceptInput): VideoConcept {
  const topic = input.topic.trim();
  if (!topic) throw new Error("topic required");
  const dur = input.target_duration ?? 60;
  const { domain, complexity, review } = detectDomain(topic);
  const sceneCount = Math.max(4, Math.min(10, Math.round(dur / 10)));

  return {
    title: topic.includes("—") ? topic : `${topic} — Educational Explainer`,
    core_message: `Explain ${topic} clearly with accurate visuals for ${input.audience_level || "intro"} learners.`,
    learning_objectives: [
      `Identify the core idea of ${topic}`,
      "Follow one concrete worked example",
      "State key limitations or complexity where relevant",
    ],
    narrative_structure: ["hook", "context", "mechanism", "example", "takeaway"],
    key_concepts: topic.split(/[—\-:,]/).map((s) => s.trim()).filter(Boolean).slice(0, 5),
    visual_opportunities:
      domain === "computer_science"
        ? ["ALGORITHM_VISUALIZATION", "DIAGRAM", "TEXT_MOTION"]
        : domain === "mathematics"
          ? ["MATHEMATICAL_VISUALIZATION", "DIAGRAM"]
          : ["DIAGRAM", "INFOGRAPHIC", "2D_ANIMATION"],
    scene_count: sceneCount,
    estimated_duration_sec: dur,
    required_assets: ["narration_track", "subtitle_track", "primary_visual_board"],
    production_complexity: complexity,
    research_requirements: ["verified claims", "source provenance", "contested flags"],
    needs_manual_review: review.length > 0,
    review_reasons: review,
    domain,
  };
}
