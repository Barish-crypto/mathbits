/**
 * Scene visual planner — maps script beats → visual intent, search queries, motion.
 * Deterministic (no paid LLM required). FreeLLM can enrich when available.
 */
import type {
  KenBurnsMotion,
  OverlayStyle,
  SafeZoneSpec,
  SceneTransition,
  SceneVisualPlan,
  VisualAssetKind,
} from "./types.js";

const DEFAULT_SAFE: SafeZoneSpec = {
  topPct: 0.12,
  bottomPct: 0.22,
  sidePct: 0.06,
};

const MOTIONS: KenBurnsMotion[] = [
  "zoom_in",
  "zoom_out",
  "pan_left",
  "pan_right",
  "pan_up",
];

function hashSeed(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function pickMotion(seed: string, role: string): KenBurnsMotion {
  if (role === "cta") return "zoom_in";
  if (role === "hook") return "zoom_out";
  return MOTIONS[hashSeed(seed) % MOTIONS.length];
}

function pickTransition(index: number): SceneTransition {
  if (index === 0) return "none";
  const opts: SceneTransition[] = ["fade", "dissolve", "slide_left"];
  return opts[index % opts.length];
}

function extractKeywords(text: string, topic: string, language: string): string[] {
  const raw = `${topic} ${text}`
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  const stop = new Set(
    language.startsWith("vi")
      ? [
          "và",
          "của",
          "các",
          "một",
          "này",
          "cho",
          "với",
          "là",
          "để",
          "bạn",
          "hãy",
          "trong",
          "khi",
          "những",
          "được",
          "có",
          "không",
          "rất",
          "nói",
          "về",
        ]
      : [
          "the",
          "and",
          "for",
          "with",
          "this",
          "that",
          "from",
          "your",
          "you",
          "are",
          "was",
          "will",
          "have",
          "into",
          "about",
          "just",
          "like",
        ]
  );
  const words = raw
    .split(" ")
    .filter((w) => w.length >= 3 && !stop.has(w))
    .slice(0, 12);
  const unique = [...new Set(words)];
  const topicBit = topic.trim().slice(0, 48) || "technology";
  const queries = [
    unique.slice(0, 4).join(" ") || topicBit,
    `${topicBit} workspace`,
    `${unique[0] || topicBit} vertical`,
    language.startsWith("vi") ? `${topicBit} công nghệ` : `${topicBit} modern`,
  ];
  return [...new Set(queries.map((q) => q.trim()).filter(Boolean))].slice(0, 4);
}

function colorMoodFor(role: string, seed: string): string {
  const moods = ["cool blue tech", "warm amber focus", "fresh green growth", "deep teal product"];
  if (role === "hook") return "high contrast cool";
  if (role === "cta") return "warm inviting accent";
  return moods[hashSeed(seed) % moods.length];
}

function overlayFor(
  role: string,
  sceneText: string,
  language: string
): { text?: string; style: OverlayStyle } {
  const short = sceneText.replace(/\s+/g, " ").trim().slice(0, 42);
  if (role === "hook") {
    return { text: short || (language.startsWith("vi") ? "Bắt đầu" : "Start here"), style: "title" };
  }
  if (role === "cta") {
    return {
      text: language.startsWith("vi") ? "Theo dõi để xem tiếp" : "Follow for more",
      style: "caption_safe",
    };
  }
  return { text: undefined, style: "none" };
}

export interface PlanSceneInput {
  sceneNumber: number;
  role: string;
  sceneText: string;
  topic: string;
  language?: string;
  styleHint?: string;
  index: number;
}

/**
 * Build a visual plan for one scene. Solid color is never preferred.
 */
export function planSceneVisual(input: PlanSceneInput): SceneVisualPlan {
  const language = (input.language || "vi").toLowerCase();
  const seed = `${input.topic}|${input.sceneNumber}|${input.sceneText.slice(0, 40)}`;
  const queries = extractKeywords(input.sceneText, input.topic, language);
  const overlay = overlayFor(input.role, input.sceneText, language);
  const preferredKinds: VisualAssetKind[] = [
    "photo",
    "ai_image",
    "illustration",
    "svg",
    // solid_fallback intentionally last / not preferred
  ];

  const intentParts = [
    input.role,
    input.styleHint?.trim() || "",
    input.sceneText.replace(/\s+/g, " ").trim().slice(0, 80),
  ].filter(Boolean);

  return {
    sceneNumber: input.sceneNumber,
    role: input.role,
    sceneText: input.sceneText,
    visualIntent: intentParts.join(" · "),
    searchQueries: queries,
    preferredKinds,
    motion: pickMotion(seed, input.role),
    transitionIn: pickTransition(input.index),
    overlayText: overlay.text,
    overlayStyle: overlay.style,
    safeZone: { ...DEFAULT_SAFE },
    rejectSolidAsPrimary: true,
    colorMood: colorMoodFor(input.role, seed),
  };
}

export function planAllScenes(
  scenes: Array<{ text: string; role: string }>,
  topic: string,
  opts?: { language?: string; styleHint?: string }
): SceneVisualPlan[] {
  return scenes.map((s, i) =>
    planSceneVisual({
      sceneNumber: i + 1,
      role: s.role,
      sceneText: s.text,
      topic,
      language: opts?.language,
      styleHint: opts?.styleHint,
      index: i,
    })
  );
}
