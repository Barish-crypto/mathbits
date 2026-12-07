/**
 * Scene visual planner — maps script beats → visual intent, search queries, motion.
 * Deterministic (no paid LLM required). FreeLLM can enrich when available.
 * M15.1: English stock-friendly queries + per-scene diversity; fade-only transitions.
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

/** Map common VN/tech tokens → English stock-search phrases (Pixabay/Pexels). */
const TOKEN_EN: Record<string, string> = {
  "đọc sách": "reading books",
  "thói quen": "daily habit routine",
  "quy tắc": "checklist rules notebook",
  đọc: "reading book",
  sách: "open book library",
  book: "reading books",
  books: "stack of books",
  reading: "person reading book",
  library: "library bookshelf",
  habit: "daily habit routine",
  notebook: "notebook journaling",
  journal: "journaling desk",
  công: "work",
  nghệ: "technology",
  "công nghệ": "technology",
  code: "coding laptop",
  coding: "coding laptop",
  review: "code review desk",
  agent: "ai robot assistant",
  agents: "ai robot assistant",
  ai: "artificial intelligence",
  cursor: "developer ide screen",
  sleep: "sleep bedroom night",
  ngủ: "sleep bedroom",
  thiếu: "tired person",
  tip: "checklist notes",
  mẹo: "productivity tips",
  tool: "software tools desk",
  tools: "software tools desk",
  côngcụ: "software tools",
  "công cụ": "software tools",
  product: "product showcase",
  laptop: "laptop workspace",
  desk: "office desk",
  developer: "software developer",
  wasm: "computer chip circuit",
  javascript: "javascript code screen",
  typescript: "typescript code editor",
  chatgpt: "chat ai interface",
  học: "learning study",
  tiết: "save time productivity",
  kiệm: "productivity",
  "tiết kiệm": "time saving productivity",
  video: "video creator studio",
  faceless: "faceless vertical content",
  diff: "code diff screen",
  bug: "debugging laptop",
  merge: "git merge code",
  local: "local workspace laptop",
  // VP-90: technical VO → less generic coffee/brain stock
  debug: "debugging code screen",
  "mô hình": "neural network diagram",
  "hoàn thành": "checklist completed desk",
  "kịch bản": "storyboard script desk",
  "chú ý": "focus attention closeup",
  "làn khói": "soft smoke light studio",
  "trí tuệ": "artificial intelligence brain tech",
  "nhân tạo": "ai machine learning abstract",
  php: "php code editor screen",
  python: "python code laptop",
  server: "server rack datacenter",
  api: "api documentation screen",
  database: "database server room",
  neural: "neural network visualization",
  model: "machine learning model diagram",
  prompt: "ai prompt engineering desk",
  pipeline: "data pipeline flowchart screen",
  render: "video render timeline screen",
  ffmpeg: "video editing timeline screen",
  subtitle: "caption editing software",
  caption: "subtitle editor screen",
};

/** Short VN syllables that look Latin but are not useful stock keywords. */
const VN_LATIN_STOP = new Set([
  "quen",
  "vang",
  "vàng",
  "sang",
  "dung",
  "dung",
  "theo",
  "nhau",
  "nhieu",
  "duoc",
  "duoc",
  "viec",
  "ngay",
  "muon",
  "thoi",
  "cach",
  "giup",
  "banh",
  "that",
  "nhat",
  "duoc",
]);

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

/** M15.1: fade only — dissolve/slide caused 1-frame black seams on Windows. */
function pickTransition(index: number): SceneTransition {
  if (index === 0) return "none";
  return "fade";
}

function toEnglishVisualTokens(text: string): string[] {
  const lower = text.toLowerCase();
  const hits: string[] = [];
  // Longer multi-word keys first
  const keys = Object.keys(TOKEN_EN).sort((a, b) => b.length - a.length);
  for (const k of keys) {
    if (lower.includes(k) && !hits.includes(TOKEN_EN[k])) hits.push(TOKEN_EN[k]);
  }
  // Latin words ≥4 chars as soft keywords (skip VN syllable false-positives)
  for (const w of lower.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/)) {
    if (!/^[a-z][a-z0-9]{3,}$/i.test(w)) continue;
    if (VN_LATIN_STOP.has(w)) continue;
    if (hits.includes(w)) continue;
    hits.push(w);
  }
  return hits.slice(0, 8);
}

function nicheFallback(topic: string, role: string, sceneNumber: number): string {
  const t = topic.toLowerCase();
  const pool = /đọc|sách|book|reading|library|habit|thói quen/.test(t)
    ? [
        "person reading book cozy",
        "open book pages desk",
        "library bookshelf sunlight",
        "morning coffee reading habit",
        "notebook journaling study",
      ]
    : /sleep|ngủ|rest/.test(t)
      ? ["peaceful bedroom night", "person sleeping calm", "alarm clock morning", "rest recovery"]
      : /product|tool|cursor|agent|dev|code|wasm|js|ai/.test(t)
        ? [
            "developer laptop workspace",
            "code editor screen",
            "artificial intelligence abstract",
            "software team desk",
            "modern tech office",
          ]
        : ["modern technology abstract", "bright workspace desk", "creative studio lights", "focus productivity"];
  const roleBias =
    role === "hook"
      ? "closeup attention"
      : role === "cta"
        ? "inspire follow social"
        : "detail editorial";
  const sn =
    typeof sceneNumber === "number" && Number.isFinite(sceneNumber)
      ? Math.floor(sceneNumber)
      : 1;
  return `${pool[Math.abs(sn + hashSeed(topic)) % pool.length]} ${roleBias}`;
}

/**
 * Build stock-friendly search queries — prefer English visual phrases,
 * unique per scene (not the same topic blob on every beat).
 */
export function extractKeywords(text: string, topic: string, language: string, opts?: {
  role?: string;
  sceneNumber?: number;
}): string[] {
  const role = opts?.role || "visual";
  const sceneNumberRaw = opts?.sceneNumber ?? 1;
  const sceneNumber =
    typeof sceneNumberRaw === "number" && Number.isFinite(sceneNumberRaw) && sceneNumberRaw > 0
      ? Math.floor(sceneNumberRaw)
      : 1;
  const enTokens = toEnglishVisualTokens(`${topic} ${text}`);
  const primary = enTokens.slice(0, 3).join(" ") || nicheFallback(topic, role, sceneNumber);
  const secondary = enTokens.slice(1, 4).join(" ") || nicheFallback(topic, role, sceneNumber + 1);
  const topicEn = toEnglishVisualTokens(topic).slice(0, 2).join(" ") || "technology";
  const sceneSalt = ["desk", "screen", "office", "abstract", "hands"][(sceneNumber - 1) % 5];
  const readingSalt = /đọc|sách|book|reading|library|habit|thói quen/i.test(`${topic} ${text}`)
    ? ["book", "library", "desk", "morning", "pages"][(sceneNumber - 1) % 5]
    : sceneSalt;
  const queries = [
    `${primary} ${readingSalt}`.trim(),
    nicheFallback(topic, role, sceneNumber),
    `${secondary} ${readingSalt}`.trim(),
    `${topicEn} ${role === "cta" ? "call to action" : "workspace"} ${readingSalt}`,
    nicheFallback(topic, role, sceneNumber + 2),
  ];
  // Prefer English-only stock queries (Pixabay/Pexels are EN-biased). Skip raw VN blobs.
  void language;
  return [...new Set(queries.map((q) => q.trim()).filter((q) => q.length >= 3 && /[a-z]/i.test(q)))].slice(
    0,
    5
  );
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
  const queries = extractKeywords(input.sceneText, input.topic, language, {
    role: input.role,
    sceneNumber: input.sceneNumber,
  });
  const overlay = overlayFor(input.role, input.sceneText, language);
  const preferredKinds: VisualAssetKind[] = [
    "photo",
    "ai_image",
    "illustration",
    "svg",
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
