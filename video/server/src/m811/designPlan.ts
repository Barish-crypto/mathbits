/**
 * DesignPlan — contract "tự thiết kế" của Autonomous Universal Education Creator.
 *
 * Cắm vào trạng thái PLANNING của M8.11, ngay sau TopicBrief (RESEARCHING).
 * Builder suy ra DesignPlan từ TopicBrief + selection/research/P1 creative hiện
 * có; validator chặn thiết kế hứa quá claim, chữ trên hình không truy về claim
 * đã kiểm chứng, storyboard vượt thời lượng, và representation mô phỏng giả
 * tạo khi TopicBrief đã hạ cấp explainer_only. Chủ đề refuse /
 * needs_clarification không bao giờ có DesignPlan.
 *
 * DesignPlan là nguồn sự thật cho lớp chữ Format B: overlayCues sinh tự động
 * từ hook/label/payoff/comment prompt và được autonomousCreator truyền thẳng
 * vào đường render M8.9 (trừ khi người dùng đã cấp textOverlay tường minh).
 */
import type { M810SemanticTruth } from "../m810/types.js";
import type { P1CreativeDirection } from "../p1/types.js";
import {
  buildFormatBOverlayCues,
  type M89TextOverlayCue,
} from "../m89/textOverlay.js";
import type { EyeFocalZone, EyeMotionKind, SceneEyePath } from "../m89/types.js";
import { chooseSceneVisualGrammar, chooseVisualGrammar, type VisualGrammar } from "../m89/visualGrammar.js";
export type { VisualGrammar };
export type { EyeFocalZone, EyeMotionKind };
import type {
  TopicBrief,
  TopicBriefClaim,
  TopicBriefRepresentationKind,
} from "./topicBrief.js";
import type { M811ResearchRecord, M811TopicSelectionRecord } from "./types.js";
import { claimDisplayText } from "./claimLocalization.js";
import { splitKaraokeCaptionChunks } from "../m89/videoLocalization.js";
import { pickWeightedFormat, type M811FormatId } from "./formatMetrics.js";
import { numbersIn } from "./numbers.js";
export { numbersIn };

export const DESIGN_PLAN_SCHEMA_VERSION = "design-plan.v1" as const;

export type DesignPlanFormat = "A_music_only" | "B_hook_board" | "C_explainer_voice";
export type DesignPlanRepresentation = TopicBriefRepresentationKind;
export type DesignPlanOverlayRole = "hook" | "label" | "payoff" | "comment_prompt" | "milestone";

export interface DesignPlanOverlayText {
  role: DesignPlanOverlayRole;
  text: string;
  startSec: number;
  endSec: number;
  safeZone: "top" | "center" | "bottom";
  /** Claim mà chữ này khẳng định; null chỉ cho comment_prompt (câu hỏi). */
  claimId: string | null;
}

export type DesignPlanEyePath = SceneEyePath;

/**
 * Khung hình động (Abigail 2026-12-15 tối, ca dơi): bố cục luân phiên theo
 * beat và sự kiện hình thật trong cảnh — element/label/mũi tên/sóng/cột/
 * nút xuất hiện-biến đổi-highlight mỗi ~1.2-2s, renderer thực thi, không
 * một khung cứng + panel tĩnh suốt video.
 */
export type SceneLayoutMode =
  | "mechanism_full"
  | "comparison_split"
  | "step_build"
  | "zoom_callout";

export const SCENE_LAYOUT_MODES: SceneLayoutMode[] = [
  "mechanism_full",
  "comparison_split",
  "step_build",
  "zoom_callout",
];

export type SceneVisualEventKind =
  | "reveal"
  | "label"
  | "arrow"
  | "wave"
  | "bar"
  | "node"
  | "highlight"
  | "zoom"
  | "transform";

export interface SceneVisualEvent {
  /** Giây tính từ đầu cảnh. */
  atSec: number;
  kind: SceneVisualEventKind;
  /** Nhãn ngắn truy về claim/caption của cảnh, hiện khi sự kiện xảy ra. */
  label: string;
}

/** Bố cục cảnh: luân phiên 4 mode, hai cảnh kề nhau không cùng bố cục. */
export function layoutModeForScene(sceneIndex: number): SceneLayoutMode {
  return SCENE_LAYOUT_MODES[Math.abs(sceneIndex) % SCENE_LAYOUT_MODES.length]!;
}

const EVENT_KINDS_BY_GRAMMAR: Record<VisualGrammar, SceneVisualEventKind[]> = {
  flow: ["reveal", "wave", "arrow", "highlight", "transform"],
  ratio_area: ["reveal", "bar", "label", "bar", "highlight"],
  comparison: ["reveal", "bar", "arrow", "highlight", "label"],
  transformation: ["reveal", "transform", "highlight", "label", "zoom"],
  cycle: ["reveal", "node", "arrow", "highlight", "transform"],
  force_motion: ["reveal", "arrow", "transform", "highlight", "zoom"],
  structure: ["reveal", "node", "node", "highlight", "zoom"],
  algorithm: ["reveal", "highlight", "arrow", "transform", "label"],
  timeline: ["reveal", "node", "label", "highlight", "zoom"],
};

/**
 * Sự kiện hình trong một cảnh: nhịp 1.2-2s, nhãn lấy từ cụm caption/claim
 * của chính cảnh (không bịa dữ kiện), loại sự kiện theo grammar cơ chế.
 */
export function buildSceneVisualEvents(input: {
  spanSec: number;
  grammar: VisualGrammar;
  labels: string[];
  layoutMode?: SceneLayoutMode;
}): SceneVisualEvent[] {
  const span = Math.max(0.5, input.spanSec);
  // Không cap cứng 16: cảnh dài tường minh (vd 60s/3 cảnh, thân 48s) cần
  // ~27 sự kiện mới giữ gap <=2.2s của validator; cap cũ làm planner tự
  // chặn chính plan của mình (LOW_VISUAL_EVENT_DENSITY gap 3s).
  const count = Math.max(2, Math.ceil(span / 1.8));
  const kinds = EVENT_KINDS_BY_GRAMMAR[input.grammar] ?? EVENT_KINDS_BY_GRAMMAR.flow;
  const cleanLabels = input.labels
    .map((l) => shortenCompleteClause(l.replace(/[.;:]$/, ""), 7))
    .filter((l) => l && !isTruncatedText(l));
  const events: SceneVisualEvent[] = [];
  for (let i = 0; i < count; i++) {
    events.push({
      atSec: i === 0 ? 0.2 : round2((span * i) / count),
      kind: input.layoutMode === "zoom_callout" && i === count - 1 ? "zoom" : kinds[i % kinds.length]!,
      label: cleanLabels[i % Math.max(1, cleanLabels.length)] ?? "",
    });
  }
  return events;
}

/** Khoảng trống sự kiện hình dài nhất trong cảnh (giây). */
export function maxVisualEventGapSec(spanSec: number, events: SceneVisualEvent[] | undefined): number {
  if (!events || events.length === 0) return spanSec;
  const times = [0, ...events.map((e) => e.atSec).sort((a, b) => a - b), spanSec];
  let gap = 0;
  for (let i = 1; i < times.length; i++) gap = Math.max(gap, times[i]! - times[i - 1]!);
  return Number(gap.toFixed(2));
}

/** Primitive visual mã hoá cơ chế của scene (chữ phải sát visual). */
export type SceneMechanismPrimitive =
  | "two_state_comparison"
  | "process_flow"
  | "transformation"
  | "ratio_board"
  | "structure_diagram"
  | "timeline_board"
  | "algorithm_board"
  | "text_board_fallback";

/** Cặp chữ–visual: chữ này chỉ đúng phần tử visual đang hiện, truy về claim. */
export interface SceneTextAnchor {
  text: string;
  /** Phần tử visual chữ neo vào (phải nằm trong mechanism.elements). */
  element: string;
  /** Cơ chế đang diễn ra trên phần tử đó lúc chữ hiện. */
  mechanism: string;
  claimId: string;
}

export interface SceneMechanism {
  primitive: SceneMechanismPrimitive;
  claimId: string;
  /** Phần tử visual chính hiện trên khung (vd "cốc nóng", "cốc lạnh"). */
  elements: string[];
  /** Quá trình/biến đổi đang diễn ra (vd "hơi bay, mực nước giảm"). */
  process: string;
}

export interface DesignPlanScene {
  sceneIndex: number;
  startSec: number;
  endSec: number;
  objective: string;
  claimIds: string[];
  visual: {
    kind: DesignPlanRepresentation;
    description: string;
    onScreenText: string[];
    /** Grammar hình trực quan của riêng cảnh này theo cơ chế claim. */
    grammar: VisualGrammar;
    /** Nhãn số kèm đối tượng + đơn vị + mốc (vd "Đô la 56,70% · 2026Q2"). */
    labels: string[];
    /** Bố cục cảnh luân phiên theo beat, renderer đổi composition thật. */
    layoutMode?: SceneLayoutMode;
    /** Sự kiện hình trong cảnh (nhịp ~1.2-2s), renderer thực thi reveal. */
    events?: SceneVisualEvent[];
    /** Cơ chế visual của scene: primitive + phần tử + quá trình, gắn claim. */
    mechanism?: SceneMechanism;
    /** Mọi chữ cơ chế của scene neo vào phần tử visual tương ứng. */
    textAnchors?: SceneTextAnchor[];
  };
  narration: string | null;
  captionCues: Array<{ startSec: number; endSec: number; text: string; anchor?: DesignPlanEyePath["captionAnchor"]; highlight?: string }>;
  eyePath: DesignPlanEyePath;
  overlayTexts: DesignPlanOverlayText[];
  musicCue: string | null;
  transition: string;
}

export interface DesignPlan {
  schemaVersion: typeof DESIGN_PLAN_SCHEMA_VERSION;
  jobId: string;
  topicBriefRef: string;
  format: DesignPlanFormat;
  representation: DesignPlanRepresentation;
  /** Grammar hình trực quan chủ đạo; từng cảnh có grammar riêng theo claim. */
  visualGrammar?: VisualGrammar;
  rendererBinding: { engine: string; modelId: string | null; fallbackEngine: string | null };
  durationTargetSec: number;
  hook: { text: string; visual: string; claimId: string; promise: string };
  payoff: { text: string; claimId: string; atSec: number };
  loopOrCommentPrompt: string;
  scenes: DesignPlanScene[];
  /** Cues sẵn sàng cho đường render M8.9; rỗng ở Format A. */
  overlayCues: M89TextOverlayCue[];
  /**
   * Mốc số/năm verified nhấn lớn ngắn hạn (hướng video mẫu π 2026-12-15):
   * mỗi mốc truy về claim verified, hiện <=2.5s ở phần dưới-trung tâm qua
   * overlay role milestone; không phải hook chữ lớn giữa khung kéo dài.
   */
  milestones?: Array<{ text: string; claimId: string; atSec: number; durationSec: number }>;
  /**
   * Điểm neo bất biến (mẫu xu hướng 2026-12-15): badge số/ký hiệu verified
   * cố định một góc, mọi chuyển động quay quanh nó; payoff hiện sớm ở
   * scene đầu rồi mới chứng minh; kết bằng thử thách số cụ thể từ claim.
   */
  anchorBadge?: { text: string; claimId: string; zone: "upper_right" };
  payoffEarly?: { text: string; claimId: string; atSec: number };
  challengeEnding?: { text: string; claimId: string };
  /** Khảo sát TikTok 997 mục 2026-12-15: series, chọn A/B, khung tóm tắt lưu. */
  series?: { part: number; label: string };
  endingChoice?: { text: string; claimId: string };
  summaryFrame?: { lines: string[]; claimIds: string[] };
  audio: {
    mode: "music_only" | "voice_and_music" | "voice_only";
    voiceId: string | null;
    musicPolicy: "local_attributed" | "generated" | "none";
    /** Mặc định -14 LUFS; vòng repair audio_mix bù delta đo được (-17..-11). */
    loudnessTargetLufs: number;
  };
  cover: { title: string; subtitle: string | null };
  captionPost: { text: string; hashtags: string[] };
  accuracyNotes: string[];
  confidence: number;
  provenance: Array<{ sourceId: string; kind: string; label: string }>;
  createdAt: string;
}

export interface DesignPlanValidation {
  valid: boolean;
  gate: "proceed" | "blocked";
  errors: string[];
  warnings: string[];
}

export interface BuildDesignPlanInput {
  brief: TopicBrief;
  selection?: M811TopicSelectionRecord | null;
  research?: M811ResearchRecord | null;
  semanticTruth?: M810SemanticTruth | null;
  p1Creative?: P1CreativeDirection | null;
  durationTargetSec?: number;
  /**
   * Số scene người dùng ép tường minh (production options). Bỏ trống thì
   * storyboard mặc định 4 scene hook/thân/payoff/comment; có giá trị thì
   * storyboard phải đúng số scene đó — option tường minh không bị plan
   * ghi đè lặng lẽ.
   */
  sceneCount?: number;
  /** Audio mode đã resolve ở M8.11 (music_only / voice_and_music / voice_only). */
  audioMode?: string | null;
  preferViralFormats?: boolean;
  /** Ép format cho thử nghiệm A/B/C; bỏ trống thì builder tự chọn theo spec. */
  formatOverride?: DesignPlanFormat;
  /**
   * Trọng số format học từ chỉ số TikTok thật (lát cắt 7). Chỉ ảnh hưởng
   * lựa chọn A/B ở đường mặc định khi trọng số lệch nhau (đủ mẫu); bằng
   * nhau/thiếu thì giữ nguyên hành vi cũ (B). Không ép C khi audio không
   * có thoại và không đổi đường sourced_research/voice.
   */
  formatWeights?: Record<M811FormatId, number>;
  /** Hook script/curated đã duyệt: một nguồn duy nhất cho hook plan. */
  scriptHook?: string | null;
  now?: Date;
}

const VERIFIED = new Set(["executable", "canonical", "sourced"]);
const PRECISE_SIMULATION: ReadonlySet<DesignPlanRepresentation> = new Set([
  "algorithm_board",
  "domain_simulation",
]);
// Abigail 2026-12-15: mặc định 90s mọi format; duration tường minh vẫn thắng.
export const M811_DEFAULT_VIDEO_DURATION_SEC = 90;
const FORMAT_DEFAULT_DURATION: Record<DesignPlanFormat, number> = {
  A_music_only: M811_DEFAULT_VIDEO_DURATION_SEC,
  B_hook_board: M811_DEFAULT_VIDEO_DURATION_SEC,
  C_explainer_voice: M811_DEFAULT_VIDEO_DURATION_SEC,
};
/** Từ hứa lố: chỉ được xuất hiện nếu chính claim cũng nói vậy. */
const OVERPROMISE_WORDS = [
  "nhanh nhat", "tot nhat", "pha vo", "khong the tin", "sieu", "than thanh",
  "dam bao", "chac chan 100", "moi luc moi noi", "khong bao gio sai",
];

function fold(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}
function clamp01(n: number): number {
  return Math.max(0, Math.min(1, Number(n.toFixed(3))));
}
function round2(n: number): number {
  return Number(n.toFixed(2));
}
function words(text: string): string[] {
  return text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
}
/**
 * Chữ lên hình không được mang dấu phân đoạn nội bộ của registry/claim
 * ("Hb-O₂ đỏ tươi | deoxy-Hb...") hay prefix title tiếng Anh chưa Việt hóa
 * ("Blood Blue Veins Myth: ...") — lỗi thật job máu tĩnh mạch 2026-12-14:
 * hook rút gọn 8 từ cắt đúng vào token "|" thành "Hb-O₂ đỏ tươi |?".
 */
export function sanitizeOnScreenText(text: string): string {
  let clean = text.replace(/\s+/g, " ").trim();
  // Bỏ prefix "English Title:" khi phần sau đã là tiếng Việt có dấu.
  const colon = clean.indexOf(": ");
  if (colon > 0) {
    const prefix = clean.slice(0, colon);
    const rest = clean.slice(colon + 2);
    const prefixWords = words(prefix);
    const prefixHasVi = /[àáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(prefix);
    const restHasVi = /[àáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(rest);
    if (!prefixHasVi && restHasVi && prefixWords.length >= 2 && prefixWords.length <= 6) {
      clean = rest;
    }
  }
  clean = clean
    .replace(/\s*\|\s*/g, "; ")
    .replace(/;\s*;/g, ";")
    .replace(/\s+([?.!,;:])/g, "$1")
    .trim();
  return clean;
}

const ENGLISH_ON_SCREEN_WORDS = new Set([
  "the", "is", "are", "of", "and", "or", "to", "in", "on", "for", "with",
  "blood", "blue", "veins", "vein", "myth", "search", "sort", "algorithm",
  "how", "why", "what", "when", "your", "you", "this", "that", "from",
]);

/**
 * Audit chữ lên hình cho video tiếng Việt: ký tự rác phân đoạn, hoặc câu
 * tiếng Anh chưa Việt hóa (không dấu tiếng Việt + nhiều từ Anh/title-case).
 * Công thức/ký hiệu ngắn (O(n log n), Hb-O₂) không bị chặn.
 */
export function auditOnScreenText(text: string, language: string): string[] {
  const issues: string[] = [];
  if (/\|/.test(text)) issues.push(`chứa ký tự phân đoạn "|" nội bộ: "${text}"`);
  // Chữ Hán/Hiragana/Katakana/Hangul sót trên hình (lỗi video mẫu π):
  // không thuộc claim tiếng Việt thì chặn, tránh chữ lạ không truy vết được.
  if (/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(text)) {
    issues.push(`chứa chữ lạ CJK không thuộc claim: "${text}"`);
  }
  if (/(^|\s)[|/\\&+—–-](\s|$|[?.!])/.test(text.replace(/\s+/g, " ").trim())) {
    issues.push(`kết thúc/bắt đầu bằng token phân đoạn cụt: "${text}"`);
  }
  if (language === "vi") {
    const alphaWords = words(text).filter((w) => /[A-Za-zÀ-ỹ]/.test(w));
    const hasViDiacritic = /[àáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(text);
    const englishHits = alphaWords.filter((w) =>
      ENGLISH_ON_SCREEN_WORDS.has(w.toLowerCase().replace(/[^a-z]/g, ""))
    ).length;
    const titleCase = alphaWords.filter((w) => /^[A-Z][a-z]+$/.test(w.replace(/[^A-Za-z]/g, ""))).length;
    if (!hasViDiacritic && alphaWords.length >= 4 && (englishHits >= 2 || titleCase >= 4)) {
      issues.push(`chưa Việt hóa cho video tiếng Việt: "${text}"`);
    }
  }
  return issues;
}

function shorten(text: string, maxWords: number): string {
  const clean = sanitizeOnScreenText(text).replace(/[.;:]$/, "");
  const ws = words(clean);
  const picked = ws.length <= maxWords ? ws : ws.slice(0, maxWords);
  // Không để câu rút gọn kết thúc bằng token cụt (phân đoạn/liên từ).
  while (
    picked.length > 1 &&
    /^[|/\\&+—–\-;:,]$/.test(picked[picked.length - 1]!)
  ) {
    picked.pop();
  }
  return picked.join(" ").replace(/[.;:]$/, "");
}

const DANGLING_END_WORDS = new Set([
  "trong", "của", "và", "là", "để", "khi", "với", "cho", "vào", "ở", "tại",
  "theo", "bằng", "qua", "từ", "đến", "hay", "hoặc", "nhưng", "nên", "thì",
  "mà", "vì", "các", "một", "này", "đó", "=>", "—", "–", "-",
]);

/** Chữ cắt cụt: kết thúc bằng từ treo/dấu phân đoạn/placeholder. */
export function isTruncatedText(text: string): boolean {
  const t = String(text || "").trim();
  if (!t) return true;
  if (/(\.\.\.|…)$/.test(t)) return true;
  if (/hoạt động thế$/i.test(t.replace(/[?.!,;:]+$/, ""))) return true;
  const ws = words(t.replace(/[?.!,;:]+$/, ""));
  const last = (ws[ws.length - 1] ?? "").toLowerCase();
  // Câu hỏi kết thúc "thì?/sao?/không?" là trọn nghĩa, không phải cụt.
  if (/\?$/.test(t) && ["thì", "sao", "không", "nào", "chưa"].includes(last)) return false;
  return DANGLING_END_WORDS.has(last);
}

/**
 * Rút gọn giữ mệnh đề trọn: cắt tại biên mệnh đề (=>, dấu phẩy, ngoặc)
 * thay vì cắt ngang câu thành payoff/cover cụt ("...trong điều kiện.").
 */
export function shortenCompleteClause(text: string, maxWords: number): string {
  const clean = sanitizeOnScreenText(text)
    .replace(/\([^)]*\)/g, "")
    .replace(/\s+([?.!,;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean.includes("=>") && words(clean).length <= maxWords && !isTruncatedText(clean)) return clean;
  // Ưu tiên vế sau "=>" nếu trọn và vừa (KEY: X => Y -> payoff là Y).
  const arrow = clean.split(/=>/).map((x) => x.trim()).filter(Boolean);
  if (arrow.length > 1) {
    const rhs = arrow[arrow.length - 1]!.replace(/\([^)]*\)\s*$/, "").trim();
    if (words(rhs).length <= maxWords && !isTruncatedText(rhs)) return rhs;
  }
  const clauses = clean
    .replace(/\([^)]*\)/g, "")
    .split(/(?<=[,;:])\s+|\s+—\s+/)
    .map((c) => c.trim().replace(/[,;:]$/, ""))
    .filter(Boolean);
  let picked = "";
  for (const clause of clauses) {
    const cand = picked ? `${picked}, ${clause}` : clause;
    if (words(cand).length > maxWords) break;
    picked = cand;
  }
  if (picked && !isTruncatedText(picked)) return picked;
  // Không mệnh đề nào vừa: rút gọn rồi lùi tới khi hết từ treo.
  const ws = words(clean.replace(/\([^)]*\)/g, "")).slice(0, maxWords);
  while (ws.length > 2 && isTruncatedText(ws.join(" "))) ws.pop();
  return ws.join(" ").replace(/[,;:]$/, "");
}

/** Đoạn hiển thị đầu tiên có tiếng Việt; tránh lấy nguyên title/KEY ghép. */
function displaySegment(text: string): string {
  const clean = sanitizeOnScreenText(text);
  const segments = clean.split(/;\s*/).map((x) => x.trim()).filter(Boolean);
  const vi = segments.find((x) => /[àáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(x));
  return vi ?? segments[0] ?? clean;
}
function firstSentence(text: string): string {
  // Dấu chấm thập phân (2.45 GHz) không phải hết câu: cắt tại đó sinh payoff
  // cụt "...Vi sóng 2" và validator truy vết số chặn job thật (Microwave
  // Radiation Myth, 2026-12-15). Chỉ [.!?] không nằm giữa hai chữ số mới
  // kết thúc câu.
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch !== "." && ch !== "!" && ch !== "?") continue;
    const prev = text[i - 1] ?? "";
    const next = text[i + 1] ?? "";
    if (ch === "." && /\d/.test(prev) && /\d/.test(next)) continue;
    return text.slice(0, i + 1).trim();
  }
  return text.trim();
}
function formatViNumber(n: number): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
function hashtag(raw: string): string | null {
  const slug = fold(raw).replace(/[^a-z0-9]+/g, "");
  return slug.length >= 3 ? `#${slug.slice(0, 30)}` : null;
}

function verifiedClaims(brief: TopicBrief): TopicBriefClaim[] {
  return brief.claims.filter((c) => VERIFIED.has(c.verifiability));
}
function coreClaimOf(brief: TopicBrief): TopicBriefClaim | null {
  const verified = verifiedClaims(brief);
  return verified.find((c) => c.mustShowOnScreen) ?? verified[0] ?? null;
}

function selectRepresentation(
  brief: TopicBrief,
  input: BuildDesignPlanInput
): { kind: DesignPlanRepresentation; feasibility: number; reason: string } {
  const explainerOnly = brief.coverage.downgrade === "explainer_only";
  const candidates = [...brief.representationCandidates]
    .filter((c) => !explainerOnly || !PRECISE_SIMULATION.has(c.kind))
    .sort((a, b) => b.feasibility - a.feasibility);

  // Ý định so sánh / sửa sai đọc tốt nhất trên bảng đối chiếu, kể cả khi
  // TopicBrief chưa liệt kê candidate này.
  if ((brief.intent === "compare" || brief.intent === "myth_bust") && !explainerOnly) {
    const board = candidates.find((c) => PRECISE_SIMULATION.has(c.kind));
    if (!board || board.feasibility < 0.8) {
      return {
        kind: "comparison_board",
        feasibility: 0.7,
        reason: "Intent compare/myth_bust: hai phía đặt cạnh nhau để người xem thấy điểm khác/sai.",
      };
    }
  }
  if (candidates[0]) return candidates[0];
  return {
    kind: "concept_explainer",
    feasibility: 0.6,
    reason: "Đường hạ cấp an toàn khi không candidate nào khả thi.",
  };
}

function selectFormat(
  brief: TopicBrief,
  representation: DesignPlanRepresentation,
  input: BuildDesignPlanInput
): DesignPlanFormat {
  if (input.formatOverride) return input.formatOverride;
  // Chủ đề general có nguồn thật (lát cắt 5): explainer thoại + caption
  // (Format C) là đường chính, claim sourced cần lời dẫn để truy vết.
  if (brief.coverage.mode === "sourced_research") return "C_explainer_voice";
  const audio = (input.audioMode ?? "").toLowerCase();
  if (audio === "voice_and_music" || audio === "voice_only") return "C_explainer_voice";
  if (brief.coverage.downgrade === "explainer_only" && representation === "concept_explainer") {
    // Explainer không thoại vẫn cần hook chữ để giữ retention: Format B.
    return "B_hook_board";
  }
  // Mặc định viral: board/simulation luôn kèm hook chữ (B). Format A là nhóm
  // đối chứng của thử nghiệm. Khi chỉ số TikTok thật đủ mẫu và trọng số học
  // được lệch nhau, chọn A/B theo trọng số (xác định theo job/topic); chưa
  // đủ mẫu thì trọng số bằng nhau và hành vi cũ (B) được giữ nguyên.
  if (input.formatWeights) {
    const picked = pickWeightedFormat(
      ["A", "B"],
      input.formatWeights,
      `${brief.jobId}:${brief.normalizedTopic}`
    );
    if (picked === "A") return "A_music_only";
    if (picked === "B") return "B_hook_board";
  }
  return "B_hook_board";
}

/**
 * Mọi số trong hook/payoff phải truy về claim lõi, chủ đề gốc hoặc coreIdea
 * — đúng tập validator cho phép. Fallback lấy chữ từ nguồn khác (learning
 * objective, claim verified khác, misconception) có thể mang số lạ (vd "1")
 * mà claimId vẫn là claim lõi, làm job chết DESIGN_PLAN_BLOCKED dù số đó
 * có thật ở nguồn khác. Chặn ở nguồn sinh chữ, không nới validator.
 */
function numbersTraceable(
  text: string,
  brief: TopicBrief,
  coreClaim: TopicBriefClaim
): boolean {
  const allowed = new Set([
    ...numbersIn(coreClaim.text),
    ...numbersIn(coreClaim.localizedText ?? ""),
    ...numbersIn(brief.rawTopic),
    ...numbersIn(brief.coreIdea),
  ]);
  return numbersIn(text).every((n) => allowed.has(n));
}

function deriveHook(
  brief: TopicBrief,
  coreClaim: TopicBriefClaim,
  scriptHook?: string | null
): string {
  const clean = (text: string) =>
    auditOnScreenText(text, brief.language).length === 0 &&
    !isTruncatedText(text) &&
    numbersTraceable(text, brief, coreClaim);
  // Fallback tiếng Việt khi mọi nguồn curated đều là tiếng Anh nội bộ:
  // hook chỉ còn ở cover/caption, nhưng cover/caption vẫn phải tiếng Việt.
  const fallback = (): string => {
    const topicRaw = shorten(brief.normalizedTopic, 8).replace(/[?.!]$/, "");
    const topicQ = `${topicRaw.charAt(0).toUpperCase()}${topicRaw.slice(1)}?`;
    // Cấm hook generic không nói gì về nội dung (lỗi Mpemba): fallback
    // cuối là câu hỏi từ learningObjective/claim của chính chủ đề.
    const objectiveQ = `${shortenCompleteClause(firstSentence(brief.learningObjective), 8).replace(/[?.!]$/, "")}?`;
    if (clean(objectiveQ) && words(objectiveQ).length >= 3) return objectiveQ;
    const claimQ = `${shortenCompleteClause(firstSentence(displaySegment(claimDisplayText(coreClaim))), 8).replace(/[?.!]$/, "")}?`;
    return clean(claimQ) ? claimQ : topicQ;
  };
  const ensure = (candidate: string): string => (clean(candidate) ? candidate : fallback());
  // Một nguồn hook duy nhất: hook script/curated đã duyệt thắng hook suy
  // từ topic (lỗi Mpemba: plan "Điều này hoạt động thế nào?" lệch script
  // "Nước ấm đông nhanh hơn không?").
  const script = (scriptHook ?? "").replace(/\s+/g, " ").trim();
  if (script && words(script).length <= 9 && clean(script) && !isTruncatedText(script)) {
    return /[?.!]$/.test(script) ? script : `${script}?`;
  }
  if (brief.intent === "myth_bust" && brief.misconceptions[0]) {
    return ensure(`${shorten(brief.misconceptions[0].replace(/[.?]$/, ""), 8)}?`);
  }
  // Chủ đề chứa sẵn cặp số của payoff (vd "Binary Search: 1.000.000 số, chỉ
  // 20 lần đoán"): đoạn sau dấu hai chấm là hook đúng bản chất, số đã nằm
  // trong claim cốt lõi.
  const afterColon = brief.rawTopic.split(":").slice(1).join(":").trim();
  const topicNumbers = numbersIn(brief.rawTopic);
  const claimNumbers = new Set(numbersIn(coreClaim.text));
  if (
    afterColon &&
    topicNumbers.length >= 2 &&
    topicNumbers.every((n) => claimNumbers.has(n)) &&
    words(afterColon).length <= 9
  ) {
    return ensure(`${shorten(afterColon, 9)}.`);
  }
  if (brief.intent === "compare") {
    return ensure(`${shorten(brief.normalizedTopic, 7)}: ai thắng?`);
  }
  if (brief.intent === "quiz") {
    return ensure(`${shorten(brief.normalizedTopic, 8)}?`);
  }
  // Claim sourced tiếng Anh chưa dịch không được thành hook chữ Anh trên
  // video tiếng Việt: fallback tiếng Việt thay vì chặn job.
  return ensure(`${shorten(firstSentence(displaySegment(brief.coreIdea)), 8)}?`);
}

function derivePayoff(brief: TopicBrief, coreClaim: TopicBriefClaim): string {
  const m = claimDisplayText(coreClaim).match(
    /(tối đa\s+)?(\d[\d.,]*\s*(?:lần đoán|lần|bước|giây|phần trăm|%|ngày|năm))/i
  );
  if (m) {
    const isMax = Boolean(m[1]) || /tối đa/i.test(coreClaim.text);
    const phrase = `${isMax ? "Tối đa " : ""}${m[2]}`.trim();
    const payoff = `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}.`;
    if (numbersTraceable(payoff, brief, coreClaim)) return payoff;
  }
  const candidate = `${shortenCompleteClause(firstSentence(displaySegment(claimDisplayText(coreClaim))), 12).replace(/[.]$/, "")}.`;
  if (
    auditOnScreenText(candidate, brief.language).length === 0 &&
    numbersTraceable(candidate, brief, coreClaim)
  ) {
    return candidate;
  }
  // Registry curated có learningObjective tiếng Anh nội bộ (vd Merge Sort:
  // "Explain how merge sort recursively splits...") — payoff cũ lấy thẳng
  // làm fallback nên validator chặn chết job. Chuỗi fallback: objective
  // sạch tiếng Việt -> claim verified khác có đoạn tiếng Việt -> câu payoff
  // tiếng Việt trung tính không số liệu (không hứa quá bằng chứng).
  const objective = `${shortenCompleteClause(firstSentence(brief.learningObjective), 12).replace(/[.]$/, "")}.`;
  if (
    auditOnScreenText(objective, brief.language).length === 0 &&
    numbersTraceable(objective, brief, coreClaim)
  ) {
    return objective;
  }
  for (const claim of verifiedClaims(brief)) {
    const text = `${shortenCompleteClause(firstSentence(displaySegment(claimDisplayText(claim))), 12).replace(/[.]$/, "")}.`;
    if (
      auditOnScreenText(text, brief.language).length === 0 &&
      numbersTraceable(text, brief, coreClaim)
    ) {
      return text;
    }
  }
  return "Xem hình sẽ thấy toàn bộ cơ chế.";
}

function deriveLabel(
  brief: TopicBrief,
  coreClaim: TopicBriefClaim
): { text: string; claimId: string } | null {
  const f = fold(coreClaim.text);
  if (f.includes("mot nua") && (f.includes("doan") || f.includes("loai"))) {
    return { text: "Mỗi lần đoán, loại một nửa", claimId: coreClaim.claimId };
  }
  const second = verifiedClaims(brief).find(
    (c) => c.mustShowOnScreen && c.claimId !== coreClaim.claimId
  );
  if (second) {
    const label = shorten(firstSentence(displaySegment(claimDisplayText(second))), 7);
    // Label là chữ thật trên hình: chưa Việt hóa thì bỏ label, không chặn
    // job. claimId phải là claim sinh ra label (không phải claim lõi) để
    // validator truy vết số đúng nguồn.
    return auditOnScreenText(label, brief.language).length === 0
      ? { text: label, claimId: second.claimId }
      : null;
  }
  return null;
}

function deriveCommentPrompt(brief: TopicBrief, coreClaim: TopicBriefClaim): string {
  // Cặp số kiểu log2: nhân đôi dữ kiện, hỏi lại — đáp án suy ra được từ payoff.
  const nums = numbersIn(brief.rawTopic).map(Number).filter((n) => Number.isFinite(n));
  if (nums.length >= 2) {
    const [big, small] = [Math.max(...nums), Math.min(...nums)];
    if (big >= 1000 && small >= 2 && Math.abs(Math.log2(big) - small) <= 1.5) {
      return `${formatViNumber(big * 2)} số thì mấy lần? Comment đáp án nhé`;
    }
  }
  if (brief.intent === "myth_bust") return "Bạn từng tin điều ngược lại không?";
  if (brief.intent === "compare") return "Bạn chọn phía nào? Comment lý do nhé";
  if (brief.intent === "quiz") return "Đáp án của bạn là gì? Comment nhé";
  if (brief.misconceptions[0]) {
    // Never quote the misconception verbatim on screen: truncated false
    // claims ("SHA-256 is encryption and can be...") read as assertions and
    // trip semantic quality gates. Ask about it without restating it.
    return "Bạn từng tin điều ngược lại không? Comment nhé";
  }
  void coreClaim;
  return "Ví dụ nào bạn muốn xem tiếp theo?";
}

/**
 * Số trên màn hình phải kèm đối tượng + đơn vị + mốc thời gian đúng claim:
 * "Đô la 56,70% · 2026Q2", "Euro 20,60%", không số trần ghép sai ngữ cảnh
 * (lỗi live: "Giảm từ 57,18%" rồi "Chiếm 20,60%" không rõ của ai).
 */
export function labeledNumbers(claimText: string): string[] {
  const text = String(claimText || "");
  const out: string[] = [];
  const entities = ["đô la", "euro", "vàng", "dự trữ ngoại hối", "tỷ trọng đô la", "ngân hàng trung ương"];
  for (const m of text.matchAll(/(\d[\d.,]*\s*(?:%|điểm phần trăm|tấn|tỷ|triệu|nghìn tỷ)?)/g)) {
    const num = m[1]!.trim();
    if (!/%|điểm|tấn|tỷ|triệu/.test(num) && !/\d[.,]\d/.test(num)) continue;
    const before = text.slice(Math.max(0, m.index! - 60), m.index!).toLowerCase();
    const after = text.slice(m.index! + num.length, m.index! + num.length + 64);
    const subjects = ["đô la", "euro", "vàng"];
    const entity =
      subjects.filter((e) => before.includes(e)).sort((a, b) => before.lastIndexOf(b) - before.lastIndexOf(a))[0] ??
      entities.filter((e) => before.includes(e)).sort((a, b) => before.lastIndexOf(b) - before.lastIndexOf(a))[0];
    const when = after.match(/ở\s+(\d{4}Q\d|\d{4})/)?.[1] ?? before.match(/(\d{4}Q\d|năm\s+\d{4})/)?.[1];
    const label = [entity ? entity.charAt(0).toUpperCase() + entity.slice(1) : null, num, when ? `· ${when}` : null]
      .filter(Boolean).join(" ");
    if (label && !out.includes(label)) out.push(label);
    if (out.length >= 3) break;
  }
  return out;
}

function chunkCaption(text: string): string[] {
  // Caption karaoke cụm 2-4 từ (hướng video mẫu π): nhịp đọc đồng bộ thay
  // câu dài đứng yên; timing chia đều theo cụm trong scene ở dưới.
  const chunks = splitKaraokeCaptionChunks(sanitizeOnScreenText(text), 4);
  // Cụm karaoke đầu câu viết hoa; cụm nối tiếp viết thường là hợp lệ
  // (nó là nhịp đọc của cùng một câu, không phải mảnh cụt).
  if (chunks[0]) chunks[0] = chunks[0].charAt(0).toUpperCase() + chunks[0].slice(1);
  return chunks;
}

/**
 * Mốc số/năm đáng nhớ từ claim verified: năm, số + đơn vị, hoặc số thập
 * phân đặc trưng (π ≈ 3,1416). Chỉ lấy số thật trong claim — validator
 * truy vết lại, số bịa không qua được.
 */
function deriveMilestones(
  brief: TopicBrief,
  duration: number,
  labelCue: M89TextOverlayCue | null
): Array<{ text: string; claimId: string; atSec: number; durationSec: number }> {
  const found: Array<{ text: string; claimId: string }> = [];
  const seen = new Set<string>();
  const pattern =
    /(\d[\d.,]*\s*(?:cạnh|năm|lần|bước|giây|ngày|%|GHz|eV|km\/h|chữ số|phần trăm))|(năm\s+\d{3,4})|(\d+[.,]\d{2}(?!\d)|\d+[.,]\d{4,})/gi;
  for (const claim of verifiedClaims(brief)) {
    const text = claimDisplayText(claim);
    for (const labeled of labeledNumbers(text)) {
      const key = labeled.toLowerCase();
      if (seen.has(key) || words(labeled).length > 6) continue;
      seen.add(key);
      found.push({ text: labeled, claimId: claim.claimId });
      if (found.length >= 2) break;
    }
    if (found.length >= 2) break;
    for (const m of text.matchAll(pattern)) {
      const milestone = sanitizeOnScreenText(m[0]).replace(/\s+/g, " ").trim();
      const key = milestone.toLowerCase();
      if (!milestone || seen.has(key) || words(milestone).length > 4) continue;
      seen.add(key);
      found.push({ text: milestone, claimId: claim.claimId });
      if (found.length >= 2) break;
    }
    if (found.length >= 2) break;
  }
  // Rải mốc trong thân bài, tránh chồng label cue; mỗi mốc 2s.
  const out: Array<{ text: string; claimId: string; atSec: number; durationSec: number }> = [];
  let cursor = 3.5;
  for (const item of found) {
    let at = cursor;
    if (labelCue && at < labelCue.toSec && at + 2 > labelCue.fromSec) {
      at = round2(labelCue.toSec + 0.5);
    }
    if (at + 2 > duration - 7) break;
    out.push({ ...item, atSec: round2(at), durationSec: 2 });
    cursor = at + 4;
  }
  return out;
}

const EYE_PATH_SEQUENCE: Array<Omit<DesignPlanEyePath, "rationale">> = [
  { focalZone: "upper_left", focalPoint: { x: 0.22, y: 0.24 }, motionKind: "sweep", motionDirection: "left_to_right", captionAnchor: "lower_right" },
  { focalZone: "upper_right", focalPoint: { x: 0.78, y: 0.26 }, motionKind: "scan", motionDirection: "right_to_left", captionAnchor: "lower_left" },
  { focalZone: "center_left", focalPoint: { x: 0.20, y: 0.50 }, motionKind: "flow", motionDirection: "left_to_right", captionAnchor: "lower_right" },
  { focalZone: "center_right", focalPoint: { x: 0.80, y: 0.54 }, motionKind: "split_merge", motionDirection: "right_to_left", captionAnchor: "lower_left" },
  { focalZone: "upper_left", focalPoint: { x: 0.26, y: 0.30 }, motionKind: "orbit", motionDirection: "arc", captionAnchor: "lower_right" },
  { focalZone: "lower_right", focalPoint: { x: 0.76, y: 0.64 }, motionKind: "converge", motionDirection: "inward", captionAnchor: "lower_left" },
  { focalZone: "center", focalPoint: { x: 0.50, y: 0.44 }, motionKind: "converge", motionDirection: "inward", captionAnchor: "lower_center" },
  { focalZone: "lower_left", focalPoint: { x: 0.24, y: 0.62 }, motionKind: "sweep", motionDirection: "bottom_to_top", captionAnchor: "lower_right" },
];
function eyePathForScene(
  sceneIndex: number, totalScenes: number,
  representation: DesignPlanRepresentation, claimText: string
): DesignPlanEyePath {
  // Payoff (scene áp chót khi >=3) hội tụ về trung tâm: mắt đi khắp khung
  // theo cơ chế rồi chốt ở kết quả; scene cuối lệch trái để loop về đầu.
  const isPayoff = totalScenes >= 5 && sceneIndex === totalScenes - 2;
  const isLast = totalScenes >= 3 && sceneIndex === totalScenes - 1;
  const base = isPayoff
    ? EYE_PATH_SEQUENCE[6]!
    : isLast
      ? EYE_PATH_SEQUENCE[7]!
      : EYE_PATH_SEQUENCE[sceneIndex % 6]!;
  const motionKind: EyeMotionKind =
    representation === "algorithm_board"
      ? (sceneIndex % 3 === 0 ? "narrow" : sceneIndex % 3 === 1 ? "split_merge" : "scan")
      : representation === "domain_simulation"
        ? (sceneIndex % 2 === 0 ? "flow" : "sweep")
        : base.motionKind;
  return {
    ...base,
    focalPoint: { ...base.focalPoint },
    motionKind,
    rationale: `Mắt bám ${motionKind} tại ${base.focalZone} theo claim: ${shorten(firstSentence(claimText), 10)}`,
  };
}
export function eyePathTravel(scenes: Array<{ eyePath?: DesignPlanEyePath }>): number {
  let travel = 0;
  for (let i = 1; i < scenes.length; i++) {
    const a = scenes[i - 1]?.eyePath?.focalPoint, b = scenes[i]?.eyePath?.focalPoint;
    if (a && b) travel += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return Number(travel.toFixed(3));
}


/**
 * Cơ chế visual của scene từ claim của chính scene (chữ phải sát visual,
 * Abigail 2026-12-18): so sánh hai trạng thái khi claim có cặp đối lập,
 * quá trình vật lý/khoa học khi claim nêu cơ chế, còn lại board chữ/số
 * đúng plan — cấm hình generic không liên quan tới chữ đang hiện.
 */
const CONTRAST_PAIRS: Array<[RegExp, string, string]> = [
  [/nóng.*lạnh|lạnh.*nóng|ấm.*lạnh/i, "cốc nóng", "cốc lạnh"],
  [/trước.*sau|sau.*trước/i, "trước", "sau"],
  [/tăng.*giảm|giảm.*tăng/i, "tăng", "giảm"],
  [/nhanh.*chậm|chậm.*nhanh/i, "nhanh", "chậm"],
  [/đúng.*sai|sai.*đúng/i, "đúng", "sai"],
  [/lớn.*nhỏ|nhỏ.*lớn/i, "lớn", "nhỏ"],
  [/mở.*đóng|đóng.*mở|đậy kín/i, "mở", "đậy kín"],
];
const PROCESS_KEYWORDS: Array<[RegExp, string, string]> = [
  [/bay hơi|bốc hơi/i, "mặt thoáng", "hơi bay lên, mực nước giảm"],
  [/đối lưu/i, "dòng đối lưu", "đối lưu đưa nước nóng lên mặt thoáng"],
  [/siêu lạnh/i, "cốc lạnh", "dưới 0°C chưa kết tinh"],
  [/đậy kín|kín nắp|khuấy đều/i, "nắp kín", "chặn bay hơi, lạnh đóng trước"],
  [/kết tinh|đóng băng|đông/i, "mặt nước", "tinh thể băng lan dần"],
  [/hấp thụ|quang hợp/i, "lá cây", "ánh sáng được hấp thụ"],
  [/phản ứng|oxy hóa/i, "chất phản ứng", "biến đổi thành sản phẩm"],
  [/truyền nhiệt|dẫn nhiệt|tỏa nhiệt/i, "bề mặt tiếp xúc", "nhiệt truyền qua bề mặt"],
  [/áp suất/i, "cột áp suất", "áp suất thay đổi theo trạng thái"],
  [/sóng|dao động/i, "nguồn sóng", "sóng lan ra môi trường"],
  [/dòng điện|điện áp/i, "mạch điện", "dòng điện chạy qua mạch"],
  [/lực|gia tốc|trọng lực/i, "vật thể", "lực làm vật đổi chuyển động"],
];

export function deriveSceneMechanism(params: {
  claimText: string;
  objective: string;
  grammar: VisualGrammar;
  claimId: string;
  boardLines: string[];
  sceneIndex?: number;
}): SceneMechanism {
  // Scene tiến triển theo mệnh đề claim: mỗi scene tập trung một mệnh đề
  // cơ chế (bay hơi -> đối lưu -> siêu lạnh -> đậy kín) thay vì lặp một
  // mechanism tổng hợp nguyên xi mọi cảnh.
  const clauses = params.claimText
    .split(/;|,(?=\s*(?:bay hơi|đối lưu|siêu lạnh|đậy kín|khuấy|kết tinh|đóng băng))/)
    .map((c) => c.trim())
    .filter((c) => c.length > 8);
  const focus =
    clauses.length > 1 && typeof params.sceneIndex === "number"
      ? clauses[params.sceneIndex % clauses.length]!
      : params.claimText;
  const text = `${focus} ${params.objective}`;
  const fullText = `${params.claimText} ${params.objective}`;
  const processes = PROCESS_KEYWORDS.filter(([re]) => re.test(text));
  const contrast = CONTRAST_PAIRS.find(([re]) => re.test(fullText));
  const elements: string[] = [];
  if (contrast) elements.push(contrast[1], contrast[2]);
  for (const [, element] of processes) {
    if (!elements.includes(element)) elements.push(element);
  }
  const process = processes.length
    ? processes.map(([, , p]) => p).join("; ")
    : contrast
      ? `so sánh ${contrast[1]} với ${contrast[2]} theo thời gian`
      : "";
  if (contrast || processes.length > 0) {
    return {
      primitive: contrast ? "two_state_comparison" : "process_flow",
      claimId: params.claimId,
      elements: elements.slice(0, 4),
      process,
    };
  }
  const byGrammar: Partial<Record<VisualGrammar, SceneMechanismPrimitive>> = {
    comparison: "two_state_comparison",
    transformation: "transformation",
    ratio_area: "ratio_board",
    structure: "structure_diagram",
    timeline: "timeline_board",
    algorithm: "algorithm_board",
    flow: "process_flow",
    cycle: "process_flow",
    force_motion: "process_flow",
  };
  const primitive = byGrammar[params.grammar] ?? "text_board_fallback";
  const boardElements = params.boardLines
    .map((l) => shortenCompleteClause(l, 6))
    .filter((l) => l && !isTruncatedText(l))
    .slice(0, 3);
  return {
    primitive: boardElements.length ? primitive : "text_board_fallback",
    claimId: params.claimId,
    elements: boardElements.length ? boardElements : [shortenCompleteClause(params.objective, 6)],
    process: process || "board chữ/số đúng plan hiện dần theo scene",
  };
}

/** Neo từng chữ cơ chế của scene vào phần tử visual nó gọi tên. */
export function buildSceneTextAnchors(params: {
  texts: string[];
  mechanism: SceneMechanism;
}): SceneTextAnchor[] {
  const anchors: SceneTextAnchor[] = [];
  for (const raw of params.texts) {
    const text = String(raw || "").replace(/\s+/g, " ").trim();
    if (!text || isTruncatedText(text)) continue;
    const folded = fold(text);
    const matched =
      params.mechanism.elements.find((el) => folded.includes(fold(el))) ??
      PROCESS_KEYWORDS.find(([re]) => re.test(text))?.[1];
    const element =
      matched && params.mechanism.elements.includes(matched)
        ? matched
        : params.mechanism.elements[0]!;
    if (!anchors.some((a) => a.text === text)) {
      anchors.push({
        text,
        element,
        mechanism: params.mechanism.process,
        claimId: params.mechanism.claimId,
      });
    }
  }
  if (anchors.length === 0) {
    // Objective/overlay đều cụt: neo bằng chính cơ chế đang hiện thay vì
    // để scene chữ treo không anchor.
    anchors.push({
      text: shortenCompleteClause(
        `${params.mechanism.elements[0]}: ${params.mechanism.process}`,
        10
      ),
      element: params.mechanism.elements[0]!,
      mechanism: params.mechanism.process,
      claimId: params.mechanism.claimId,
    });
  }
  return anchors;
}

/**
 * Dựng DesignPlan từ TopicBrief. Trả null khi brief bị chặn
 * (refuse / needs_clarification / không claim kiểm chứng được):
 * không thiết kế video cho chủ đề chưa hiểu đúng.
 */
export function buildDesignPlan(input: BuildDesignPlanInput): DesignPlan | null {
  const { brief } = input;
  if (brief.coverage.downgrade === "refuse" || brief.coverage.downgrade === "needs_clarification") {
    return null;
  }
  const coreClaim = coreClaimOf(brief);
  if (!coreClaim) return null;

  const rep = selectRepresentation(brief, input);
  const format = selectFormat(brief, rep.kind, input);
  const duration = Math.max(
    8,
    Math.min(120, Math.round(input.durationTargetSec ?? FORMAT_DEFAULT_DURATION[format]))
  );
  const audioMode: DesignPlan["audio"]["mode"] =
    format === "C_explainer_voice"
      ? (input.audioMode ?? "").toLowerCase() === "voice_only"
        ? "voice_only"
        : "voice_and_music"
      : "music_only";

  const hookText = deriveHook(brief, coreClaim, input.scriptHook);
  const payoffText = derivePayoff(brief, coreClaim);
  const label = format === "A_music_only" ? null : deriveLabel(brief, coreClaim);
  const labelText = label?.text ?? null;
  const commentPrompt = deriveCommentPrompt(brief, coreClaim);
  // Chữ thật sự hiển thị (cover/caption/thoại) không lấy learningObjective
  // tiếng Anh nội bộ của registry curated; objective chỉ dùng khi sạch audit.
  const objectiveClean =
    auditOnScreenText(brief.learningObjective, brief.language).length === 0;
  const displayObjective = objectiveClean
    ? shorten(firstSentence(brief.learningObjective), 18)
    : payoffText.replace(/\.$/, "");

  // Payoff phải nằm trong ngưỡng QA (qaReport: max(21/25, duration-10)):
  // planner cũ đặt duration-7 nên video 90s payoff 83s tự vi phạm QA 80s.
  const payoffStart = round2(Math.max(4, Math.min(duration - 7, Math.max(21, duration - 10))));
  const commentStart = round2(Math.max(payoffStart + 1, duration - 3));
  // Hướng Abigail 2026-12-14: hook đã có ở cover/caption/tiêu đề, KHÔNG
  // hiển thị hook/payoff/comment chữ lớn giữa khung nữa — khung hình dành
  // cho mô phỏng/hình minh họa động kể chuyện. Overlay plan chỉ giữ nhãn
  // ngắn (label) nếu có; hook/payoff vẫn là metadata cho cover/caption/QA.
  const labelCue: M89TextOverlayCue | null =
    format === "A_music_only" || !labelText
      ? null
      : buildFormatBOverlayCues({
          hook: hookText,
          label: labelText,
          payoff: payoffText,
          commentPrompt,
          durationSec: duration,
        }).find((c) => c.role === "label") ?? null;
  const milestones =
    format === "A_music_only" ? [] : deriveMilestones(brief, duration, labelCue);
  const overlayCues: M89TextOverlayCue[] = [
    ...(labelCue ? [labelCue] : []),
    ...milestones.map((m) => ({
      fromSec: m.atSec,
      toSec: round2(m.atSec + m.durationSec),
      text: m.text,
      role: "milestone" as const,
    })),
  ].sort((a, b) => a.fromSec - b.fromSec);

  const anchorMilestone = milestones[0];
  const anchorBadge = anchorMilestone
    ? { text: anchorMilestone.text, claimId: anchorMilestone.claimId, zone: "upper_right" as const }
    : undefined;
  const payoffEarly = { text: payoffText, claimId: coreClaim.claimId, atSec: 0 };
  const challengeNums = numbersIn(coreClaim.text);
  const challengeEnding = {
    text: challengeNums.length
      ? `Thử thách: đổi số ${challengeNums[0]} thì kết quả sao? Comment đáp án nhé`
      : commentPrompt,
    claimId: coreClaim.claimId,
  };
  const series = { part: 1, label: "P1" };
  const endingChoice = {
    text: "Dừng lại đoán trước: chọn A hay B? Comment lựa chọn nhé",
    claimId: coreClaim.claimId,
  };
  const summaryFrame = {
    lines: [payoffText, anchorBadge ? `Mốc nhớ: ${anchorBadge.text}` : shortenCompleteClause(displayObjective, 8)],
    claimIds: [coreClaim.claimId],
  };
  const creative = input.p1Creative ?? null;
  const visualDescription = (fallback: string, sceneIndex: number): string => {
    const dir = creative?.sceneDirections[sceneIndex];
    return dir ? `${dir.visualMetaphor} (${dir.visualMedium}, ${dir.camera})` : fallback;
  };
  const transition = (sceneIndex: number): string =>
    creative?.sceneDirections[sceneIndex]?.transition ?? "cut";

  // Nội dung sâu theo thời lượng (90s mặc định): hook -> hiểu lầm -> cơ chế
  // từng bước từ MỌI claim verified -> ví dụ/giới hạn -> payoff -> A/B.
  // Chỉ dùng claim/hiểu lầm đã có trong TopicBrief, không bịa thêm dữ kiện.
  const narrationSentences =
    format === "C_explainer_voice"
      ? [
          firstSentence(hookText),
          ...(brief.misconceptions[0]
            ? [`Nhiều người nghĩ: ${shorten(brief.misconceptions[0].replace(/[.?]$/, ""), 16)}. Nhưng cơ chế thật khác hẳn.`]
            : []),
          `${shorten(displayObjective, 18)}.`,
          ...verifiedClaims(brief).map(
            (c, i) => `Bước ${i + 1}: ${shorten(firstSentence(claimDisplayText(c)), 22)}.`
          ),
          ...(brief.excludedConcepts.length
            ? [`Giới hạn cần nhớ: video này chưa xét ${brief.excludedConcepts.slice(0, 2).join(", ")}.`]
            : []),
          payoffText,
          endingChoice.text,
          commentPrompt,
        ].filter((s, i, arr) => s && arr.indexOf(s) === i)
      : [];

  const overlayFor = (role: DesignPlanOverlayRole): DesignPlanOverlayText[] => {
    const cueRole = role === "comment_prompt" ? "comment" : role;
    return overlayCues
      .filter((c) => c.role === cueRole)
      .map((c) => ({
        role,
        text: c.text,
        startSec: c.fromSec,
        endSec: c.toSec,
        safeZone: role === "hook" || role === "payoff" ? ("top" as const) : ("bottom" as const),
        claimId: role === "comment_prompt" ? null : coreClaim.claimId,
      }));
  };

  // Storyboard bounds: mặc định 4 scene hook/thân/payoff/comment. Khi
  // người dùng ép sceneCount, giữ nguyên nhịp hook/payoff/comment nhưng
  // gộp (ít scene) hoặc tách thân bài (nhiều scene) cho đúng số đã ép.
  // Nhịp cảnh ngắn theo ý (hướng video mẫu π): mặc định thân bài tách
  // thành nhiều cảnh ngắn đổi hình liên tục thay một cảnh thân 15s đứng
  // yên — 24s thành 6 scene (thân 3 cảnh ~5s), 28s thành 7 scene.
  // sceneCount tường minh của người dùng vẫn thắng tuyệt đối.
  const requestedScenes = Number.isInteger(input.sceneCount)
    ? Math.max(1, Math.min(24, input.sceneCount!))
    : Math.max(6, Math.min(18, Math.round(duration / 6)));
  // Headline cảnh là chữ NGƯỜI XEM đọc trên màn hình — suy từ claim của
  // cảnh, tuyệt đối không phải planning language ("Thân bài cảnh 1: nêu
  // hiểu lầm...", lỗi live COFER 2026-12-15 lọt nguyên lên khung hình).
  const sceneClaimFor = (b: number) => {
    const cycle = verifiedClaims(brief);
    return cycle[b % Math.max(1, cycle.length)] ?? coreClaim;
  };
  const headlineForClaim = (claim: TopicBriefClaim, fallback: string): string => {
    const text = shortenCompleteClause(firstSentence(claimDisplayText(claim)), 9).replace(/[.;:]$/, "");
    return text && auditOnScreenText(text, brief.language).length === 0 ? text : fallback;
  };
  const viewerBeats = [
    "Hiểu lầm thường gặp",
    "Cơ chế nhân quả",
    "Biến đổi tiếp theo",
    "Ví dụ cụ thể",
    "Con số có nguồn",
    "Giới hạn cần nhớ",
    "Kiểm chứng lại",
    "Trường hợp ngược",
    "Ứng dụng thực tế",
    "Điều kiện quyết định",
    "Chuỗi nhân quả",
    // Đủ beat riêng cho tối đa 15 cảnh thân (18 cảnh tổng): objective
    // không được trùng khi headline claim quay vòng.
    "Mốc so sánh",
    "Điều kiện biên",
    "Chuỗi hệ quả",
    "Bằng chứng bổ sung",
    "Kết luận từng phần",
  ];
  const bodyObjectiveFor = (b: number): string =>
    `${viewerBeats[b % viewerBeats.length]}: ${headlineForClaim(sceneClaimFor(b), shortenCompleteClause(displayObjective, 9))}`;
  const bodyObjective = bodyObjectiveFor(0);
  const hookObjective = shorten(firstSentence(hookText), 10).replace(/[?.!]$/, "");
  const payoffObjective = shorten(firstSentence(payoffText), 10).replace(/[.]$/, "");
  const commentObjective = "Bạn đoán sao? Chọn A hay B nhé";
  let sceneBounds: Array<[number, number]>;
  let sceneObjectives: string[];
  let sceneRoles: Array<Array<"hook" | "label" | "payoff" | "comment_prompt">>;
  if (requestedScenes === 1) {
    sceneBounds = [[0, duration]];
    sceneObjectives = [`${hookObjective} ${bodyObjective} ${payoffObjective}`];
    sceneRoles = [["hook", "label", "payoff", "comment_prompt"]];
  } else if (requestedScenes === 2) {
    sceneBounds = [[0, 2], [2, duration]];
    sceneObjectives = [hookObjective, `${bodyObjective} ${payoffObjective}`];
    sceneRoles = [["hook"], ["label", "payoff", "comment_prompt"]];
  } else if (requestedScenes === 3) {
    sceneBounds = [[0, 2], [2, payoffStart], [payoffStart, duration]];
    sceneObjectives = [hookObjective, bodyObjective, `${payoffObjective} ${commentObjective}`];
    sceneRoles = [["hook"], ["label"], ["payoff", "comment_prompt"]];
  } else {
    const bodyParts = requestedScenes - 3;
    const bodySpan = Math.max(0.5, payoffStart - 2);
    sceneBounds = [[0, 2]];
    sceneObjectives = [hookObjective];
    sceneRoles = [["hook"]];
    let bodyCursor = 2;
    for (let b = 0; b < bodyParts; b++) {
      const start = bodyCursor;
      const remaining = payoffStart - bodyCursor;
      const partsLeft = bodyParts - b;
      let end = b === bodyParts - 1 ? payoffStart : round2(bodyCursor + remaining / partsLeft);
      bodyCursor = end;
      sceneBounds.push([start, end]);
      sceneObjectives.push(bodyObjectiveFor(b));
      sceneRoles.push(b === 0 ? ["label"] : []);
    }
    sceneBounds.push([payoffStart, commentStart], [commentStart, duration]);
    sceneObjectives.push(payoffObjective, commentObjective);
    sceneRoles.push(["payoff"], ["comment_prompt"]);
  }
  // Label cue phải nằm trọn trong một scene (validator) mà không ép cảnh
  // thân đầu dài ra phá nhịp ngắn: dời label vào scene chứa điểm bắt đầu
  // của nó (hoặc scene kế tiếp nếu còn <1.5s), rồi gỡ chồng mốc số.
  if (labelCue) {
    const host = sceneBounds.find(([a, b]) => labelCue.fromSec >= a && labelCue.fromSec < b)
      ?? sceneBounds[1] ?? sceneBounds[0]!;
    if (labelCue.toSec > host[1]) {
      if (host[1] - labelCue.fromSec >= 1.5) {
        labelCue.toSec = round2(host[1]);
      } else {
        const next = sceneBounds[sceneBounds.indexOf(host) + 1] ?? host;
        labelCue.fromSec = round2(next[0] + 0.2);
        labelCue.toSec = round2(Math.min(next[1], labelCue.fromSec + 2.5));
      }
    }
    for (const cue of overlayCues) {
      if (cue.role === "milestone" && cue.fromSec < labelCue.toSec && cue.toSec > labelCue.fromSec) {
        const dur = cue.toSec - cue.fromSec;
        cue.fromSec = round2(labelCue.toSec + 0.3);
        cue.toSec = round2(cue.fromSec + dur);
        const m = milestones.find((x) => x.text === cue.text);
        if (m) m.atSec = cue.fromSec;
      }
    }
    overlayCues.sort((a, b) => a.fromSec - b.fromSec);
  }
  // Tiến triển 90s (Abigail 2026-12-15, ca Birthday lặp 3 cảnh x5):
  // mỗi scene một ý mới, cấm lặp nguyên narration/caption/hình. Arc riêng
  // cho birthday; chủ đề khác đi mạch hiểu lầm->cơ chế->ví dụ->số->giới
  // hạn->ứng dụng, câu thoại từng scene khác nhau từ claim verified.
  const isBirthday = /birthday|sinh nhật/i.test(`${brief.normalizedTopic} ${brief.rawTopic}`);
  const birthdayArc = [
    "Chỉ cần bao nhiêu người để khả năng trùng sinh nhật vượt một nửa?",
    "Đoán đầu tiên thường là khoảng một trăm tám mươi ba người.",
    "Nhưng câu hỏi không hỏi ai trùng với một ngày cố định.",
    "Mỗi người mới bước vào tạo cặp với mọi người đã có mặt.",
    "Mười người đã tạo bốn mươi lăm cặp ghép khác nhau.",
    "Hai mươi người tạo tới một trăm chín mươi cặp ghép.",
    "Xác suất trùng lúc này đã khoảng bốn mươi mốt phần trăm.",
    "Thêm người thứ hai mươi ba, số cặp thành hai trăm năm mươi ba.",
    "Xác suất có ít nhất một cặp trùng vượt năm mươi phần trăm.",
    "Ba mươi người thì xác suất trùng khoảng bảy mươi phần trăm.",
    "Năm mươi người thì gần như chắc chắn có cặp trùng.",
    "Bảy mươi người, xác suất trùng tới chín mươi chín phẩy chín phần trăm.",
    "Giả định ở đây là sinh nhật phân bố đều trong năm.",
    "Cùng cơ chế cặp ghép này làm tấn công băm nhanh hơn nhiều.",
    "Vậy hai mươi ba người đã đủ, bạn đoán đúng không?",
  ];
  const claimsCycle = verifiedClaims(brief);
  const progressionNarration: string[] = sceneBounds.map((_, i) => {
    if (isBirthday && requestedScenes >= 6) {
      if (requestedScenes <= birthdayArc.length) {
        // Sample the arc evenly so short plans still reach the 23-person payoff.
        const idx = Math.round((i * (birthdayArc.length - 1)) / Math.max(1, requestedScenes - 1));
        return birthdayArc[idx]!;
      }
      if (i < birthdayArc.length) return birthdayArc[i]!;
      const extra = [
        "Đếm lại số cặp ở mốc này để kiểm chứng kết quả.",
        "So sánh mốc này với mốc trước, tốc độ tăng đã rõ.",
        "Thử thay đổi giả định, kết luận vẫn giữ nguyên hướng.",
        "Ứng dụng thêm một tình huống nữa cùng cơ chế cặp ghép.",
        "Tóm tắt chuỗi đếm cặp trước khi chốt đáp án.",
        "Kiểm tra trường hợp biên cuối cùng của bài toán.",
        "Đối chiếu trực giác ban đầu với số cặp thực tế.",
        "Chốt lại vì sao đáp án nhỏ hơn dự đoán rất nhiều.",
        "Mở rộng sang nhóm đông hơn, xác suất tiến gần chắc chắn.",
      ];
      return extra[(i - birthdayArc.length) % extra.length]! +
        (i - birthdayArc.length >= extra.length ? ` (phần ${Math.floor((i - birthdayArc.length) / extra.length) + 2})` : "");
    }
    if (i === 0) return firstSentence(hookText);
    if (i === sceneBounds.length - 1) return endingChoice.text;
    if (i === sceneBounds.length - 2) return payoffText;
    const b = i - 1;
    const claim = claimsCycle[b % Math.max(1, claimsCycle.length)] ?? coreClaim;
    // Ít claim hơn số cảnh: mỗi lần quay lại claim phải đào một mệnh đề
    // khác của chính claim đó (sub-beat thật), không phát lại nguyên câu
    // claim với khung dẫn khác như vòng lặp 3 beat ca dơi.
    const claimClauses = claimDisplayText(claim)
      .split(/(?<=[.!?;:])\s+|,\s+(?=(?:và|nhưng|nên|vì|khi|để|mà)\s)/)
      .map((c) => c.trim().replace(/[.;:]$/, ""))
      .filter((c) => words(c).length >= 4);
    const claimRound = Math.floor(b / Math.max(1, claimsCycle.length));
    const claimText = claimClauses.length > 1
      ? shorten(claimClauses[claimRound % claimClauses.length]!, 20)
      : shorten(firstSentence(claimDisplayText(claim)), 20);
    const frames = [
      `Hiểu lầm nằm ở chỗ nhìn sai đối tượng cần đếm. ${claimText}.`,
      `Cơ chế bắt đầu từ nguyên nhân trực tiếp này. ${claimText}.`,
      `Khi biến đổi tiếp diễn, trạng thái thay đổi theo. ${claimText}.`,
      `Ví dụ cụ thể làm cơ chế dễ thấy hơn. ${claimText}.`,
      `Con số có nguồn cho thấy quy mô thật. ${claimText}.`,
      `Trường hợp biên cho biết kết luận dừng ở đâu. ${claimText}.`,
      `Kiểm chứng bằng tình huống khác vẫn cùng cơ chế. ${claimText}.`,
      `Đối chiếu trường hợp ngược làm rõ điều kiện quyết định. ${claimText}.`,
      `Ứng dụng thực tế dùng đúng cơ chế này. ${claimText}.`,
      `Giới hạn giả định cần nhớ trước khi kết luận. ${claimText}.`,
      `Chuỗi nhân quả tới đây đã đủ để dự đoán. ${claimText}.`,
      `Điểm quyết định cuối cùng nằm ở bước này. ${claimText}.`,
    ];
    const round = Math.floor(b / frames.length);
    return frames[b % frames.length]! +
      (round > 0 ? ` Ở vòng đào sâu ${round + 1}, xét thêm một lớp điều kiện nữa.` : "");
  });
  const lastSceneIndex = sceneBounds.length - 1;
  const payoffSceneIndex = requestedScenes >= 3 ? lastSceneIndex - (requestedScenes === 3 ? 0 : 1) : lastSceneIndex;
  const scenes: DesignPlanScene[] = sceneBounds.map(([startSec, endSec], i) => {
    const overlayTexts = [
      ...sceneRoles[i]!.filter((r) => r !== "label").flatMap((role) => overlayFor(role)),
      // Label/mốc số thuộc scene chứa trọn khoảng thời gian của cue.
      ...overlayCues
        .filter((c) => (c.role === "label" || c.role === "milestone")
          && c.fromSec >= startSec - 0.01 && c.toSec <= endSec + 0.01)
        .map((c) => ({
          role: c.role as DesignPlanOverlayRole,
          text: c.text,
          startSec: c.fromSec,
          endSec: c.toSec,
          safeZone: "bottom" as const,
          claimId:
            c.role === "milestone"
              ? milestones.find((m) => m.text === c.text)?.claimId ?? coreClaim.claimId
              : label?.claimId ?? coreClaim.claimId,
        })),
    ];
    // Narration theo vai scene: hook câu đầu, comment câu cuối, payoff câu
    // áp chót, phần còn lại chia cho các scene thân bài.
    const narrationForScene = (): string | null => {
      if (format !== "C_explainer_voice") return null;
      if (requestedScenes >= 6) return progressionNarration[i] ?? null;
      if (narrationSentences.length === 0) return null;
      const n = narrationSentences.length;
      if (requestedScenes === 4) {
        return (
          narrationSentences
            .slice(
              i === 0 ? 0 : i === 1 ? 1 : i === 2 ? n - 2 : n - 1,
              i === 0 ? 1 : i === 1 ? n - 2 : i === 2 ? n - 1 : n
            )
            .join(" ") || null
        );
      }
      if (i === 0 && requestedScenes > 1) return narrationSentences[0] ?? null;
      if (i === lastSceneIndex && requestedScenes >= 3) {
        return requestedScenes === 3
          ? narrationSentences.slice(Math.max(1, n - 2)).join(" ") || null
          : narrationSentences[n - 1] ?? null;
      }
      if (i === payoffSceneIndex && requestedScenes > 3) return narrationSentences[n - 2] ?? null;
      const bodySentences = narrationSentences.slice(1, Math.max(1, n - 2));
      const bodyScenes = sceneBounds
        .map((_, idx) => idx)
        .filter((idx) => idx > 0 && idx < payoffSceneIndex);
      const pos = Math.max(0, bodyScenes.indexOf(i));
      const per = Math.max(1, Math.ceil(bodySentences.length / Math.max(1, bodyScenes.length)));
      return bodySentences.slice(pos * per, (pos + 1) * per).join(" ") || null;
    };
    const narration = narrationForScene();
    // Music-only (Format B, gồm hạ cấp từ C khi thoại không dùng được)
    // vẫn cần caption đọc được: lấy từ objective của cảnh — chữ neo đúng
    // mechanism đang hiện — thay vì để trống rồi compose tự suy template.
    const captionChunks = narration
      ? chunkCaption(narration)
      : format === "B_hook_board"
        ? chunkCaption(sceneObjectives[i]!)
        : [];
    const sceneClaim = i === 0 || i >= payoffSceneIndex ? coreClaim : sceneClaimFor(i - 1);
    const sceneGrammar = chooseSceneVisualGrammar(
      claimDisplayText(sceneClaim), i, brief.normalizedTopic
    );
    const sceneLabels = labeledNumbers(claimDisplayText(sceneClaim));
    const span = Math.max(0.5, endSec - startSec);
    const mechanism = deriveSceneMechanism({
      claimText: claimDisplayText(sceneClaim),
      objective: sceneObjectives[i]!,
      grammar: sceneGrammar,
      claimId: sceneClaim.claimId,
      boardLines: [...sceneLabels, sceneObjectives[i]!],
      sceneIndex: i,
    });
    const textAnchors = buildSceneTextAnchors({
      texts: [
        sceneObjectives[i]!,
        ...overlayTexts.map((o) => o.text),
        ...(narration ? [shortenCompleteClause(firstSentence(narration), 10)] : []),
      ],
      mechanism,
    });
    // Nhãn bước/sự kiện là cụm trọn nghĩa neo phần tử, không mảnh caption.
    const eventLabels = [
      ...textAnchors.map((a) => shortenCompleteClause(`${a.element}: ${a.mechanism}`, 7)),
      ...sceneLabels,
    ].filter((l, idx, arr) => l && !isTruncatedText(l) && arr.indexOf(l) === idx);
    return {
      sceneIndex: i,
      startSec: round2(startSec),
      endSec: round2(endSec),
      objective: sceneObjectives[i]!,
      claimIds: [sceneClaim.claimId],
      visual: {
        kind: rep.kind,
        description: visualDescription(
          `Hình trực quan ${sceneGrammar} cho "${brief.normalizedTopic}": ${sceneLabels.join(" · ") || sceneObjectives[i]}`,
          i
        ),
        onScreenText: overlayTexts.map((o) => o.text),
        grammar: sceneGrammar,
        labels: sceneLabels,
        layoutMode: layoutModeForScene(i),
        mechanism,
        textAnchors,
        events: buildSceneVisualEvents({
          spanSec: span,
          grammar: sceneGrammar,
          layoutMode: layoutModeForScene(i),
          labels: eventLabels.length ? eventLabels : [sceneObjectives[i]!],
        }),
      },
      narration,
      captionCues: captionChunks.map((text, ci) => ({
        startSec: round2(startSec + (span * ci) / Math.max(1, captionChunks.length)),
        endSec: round2(startSec + (span * (ci + 1)) / Math.max(1, captionChunks.length)),
        text,
        anchor: eyePathForScene(i, sceneBounds.length, rep.kind, claimDisplayText(coreClaim)).captionAnchor,
        highlight: (text.match(/\d[\d.,]*|π/) ?? text.split(/\s+/).sort((a, b) => b.length - a.length))[0],
      })),
      eyePath: eyePathForScene(i, sceneBounds.length, rep.kind, claimDisplayText(coreClaim)),
      overlayTexts,
      musicCue: audioMode === "voice_only" ? null : i === lastSceneIndex ? "fade_out_loop" : "epic_bed_sync",
      transition: transition(i),
    };
  });

  const hashtags = [
    "#MathBits",
    hashtag(brief.domain),
    hashtag(words(brief.normalizedTopic.split(":")[0]!).slice(0, 2).join(" ")),
    brief.domain === "algorithms" ? "#thuattoan" : "#STEM",
    "#hocmoingay",
  ].filter((h, i, arr): h is string => Boolean(h) && arr.indexOf(h) === i).slice(0, 3);

  const accuracyNotes = [
    ...(brief.coverage.downgradeReason ? [brief.coverage.downgradeReason] : []),
    ...(brief.localization && brief.localization.status !== "not_needed"
      ? [`Bản địa hóa claim sourced: ${brief.localization.status} (${brief.localization.localizedClaimIds.length} đã dịch qua validator, ${brief.localization.unlocalizedClaimIds.length} giữ nguyên văn).`]
      : []),
    ...(rep.kind === "analogy_scene"
      ? ["Ví von chỉ là cầu nối trực giác; điểm sai lệch của ví von phải được nêu trong video hoặc caption."]
      : []),
    ...(creative?.accuracyNotes ?? []),
    ...(brief.excludedConcepts.length
      ? [`Ngoài phạm vi video này: ${brief.excludedConcepts.slice(0, 4).join(", ")}.`]
      : []),
  ];

  return {
    schemaVersion: DESIGN_PLAN_SCHEMA_VERSION,
    jobId: brief.jobId,
    topicBriefRef: `${brief.schemaVersion}:${brief.jobId}`,
    format,
    representation: rep.kind,
    visualGrammar: chooseVisualGrammar(`${brief.normalizedTopic} ${brief.learningObjective} ${brief.claims.map((c) => c.text).join(" ")}`),
    rendererBinding: {
      engine:
        rep.kind === "algorithm_board"
          ? "algorithm_engine"
          : rep.kind === "domain_simulation"
            ? "domain_plugin"
            : rep.kind === "concept_explainer"
              ? "explainer_renderer"
              : "diagram_renderer",
      modelId:
        input.semanticTruth?.relevantAlgorithms[0] ??
        input.semanticTruth?.relevantScientificModels[0] ??
        null,
      fallbackEngine: rep.kind === "concept_explainer" ? null : "explainer_renderer",
    },
    durationTargetSec: duration,
    hook: {
      text: hookText,
      visual: visualDescription(`Trạng thái gây tò mò nhất của ${rep.kind} ngay frame đầu.`, 0),
      claimId: coreClaim.claimId,
      promise: shorten(firstSentence(brief.learningObjective), 16),
    },
    payoff: { text: payoffText, claimId: coreClaim.claimId, atSec: payoffStart },
    loopOrCommentPrompt: commentPrompt,
    scenes,
    overlayCues,
    milestones,
    anchorBadge,
    payoffEarly,
    challengeEnding,
    series,
    endingChoice,
    summaryFrame,
    audio: {
      mode: audioMode,
      voiceId: null,
      musicPolicy: audioMode === "voice_only" ? "none" : "local_attributed",
      loudnessTargetLufs: -14,
    },
    cover: {
      title: shortenCompleteClause(hookText.replace(/[?.!]$/, ""), 5),
      subtitle: shorten(brief.normalizedTopic.split(":")[0]!, 5) || null,
    },
    captionPost: {
      text: `${hookText} ${displayObjective}. ${commentPrompt}`,
      hashtags,
    },
    accuracyNotes,
    confidence: clamp01(brief.coverage.confidence * 0.7 + rep.feasibility * 0.3),
    provenance: [
      { sourceId: "topic_brief", kind: "contract", label: `TopicBrief ${brief.coverage.mode}` },
      { sourceId: "format_spec", kind: "spec", label: "Spec format A/B/C (MathBits)" },
      ...(creative
        ? [{ sourceId: "p1_creative_direction", kind: "curated_spec", label: creative.creativeApproach }]
        : []),
      ...(input.selection?.contentFormat
        ? [{
            sourceId: "curated_content_format",
            kind: "selection",
            label: `contentFormat=${input.selection.contentFormat}`,
          }]
        : []),
      ...(input.research
        ? [{
            sourceId: "m811_research",
            kind: "research",
            label: `${input.research.domainVerificationChecks.filter((c) => c.passed).length} domain check pass`,
          }]
        : []),
    ],
    createdAt: (input.now ?? new Date()).toISOString(),
  };
}

/**
 * Hạ cấp có chủ đích Format C → B_hook_board khi preflight thoại thất bại
 * TRƯỚC compose/render. Giữ nguyên thời lượng, số cảnh, hook đã duyệt và
 * toàn bộ claim/mechanism; chỉ bỏ narration, audio thành music_only và
 * caption sinh từ objective từng cảnh. Nhờ vậy job vẫn ra video xem được
 * với plan/QA nhất quán, thay vì render dài rồi fail critical
 * FORMAT_C_VOICE_MISSING (job Mpemba 2026-12-18). Trả null nếu plan gốc
 * không phải Format C hoặc rebuild không qua được builder.
 */
export function downgradeDesignPlanToMusicOnly(
  plan: DesignPlan,
  input: Omit<BuildDesignPlanInput, "formatOverride" | "audioMode" | "durationTargetSec" | "sceneCount" | "scriptHook">
): DesignPlan | null {
  if (plan.format !== "C_explainer_voice") return null;
  const downgraded = buildDesignPlan({
    ...input,
    formatOverride: "B_hook_board",
    audioMode: "music_only",
    durationTargetSec: plan.durationTargetSec,
    sceneCount: plan.scenes.length,
    scriptHook: plan.hook.text,
  });
  if (!downgraded) return null;
  downgraded.accuracyNotes = [
    ...downgraded.accuracyNotes,
    "Hạ cấp Format C → B (music-only) trước render vì provider thoại không dùng được; caption chữ thay narration.",
  ];
  downgraded.provenance = [
    ...downgraded.provenance,
    { sourceId: "voice_preflight_downgrade", kind: "contract", label: "C_explainer_voice → B_hook_board (voice unavailable)" },
  ];
  return downgraded;
}

export function validateDesignPlan(plan: DesignPlan, brief: TopicBrief): DesignPlanValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const claimMap = new Map(brief.claims.map((c) => [c.claimId, c]));

  if (plan.schemaVersion !== DESIGN_PLAN_SCHEMA_VERSION) {
    errors.push("schemaVersion không đúng design-plan.v1");
  }
  if (plan.jobId !== brief.jobId) errors.push("jobId không khớp TopicBrief");
  if (brief.coverage.downgrade === "refuse" || brief.coverage.downgrade === "needs_clarification") {
    errors.push(`TopicBrief ${brief.coverage.downgrade} thì không được có DesignPlan`);
  }
  if (
    brief.coverage.downgrade === "explainer_only" &&
    PRECISE_SIMULATION.has(plan.representation)
  ) {
    errors.push(
      `explainer_only không được chọn representation mô phỏng chính xác giả tạo: ${plan.representation}`
    );
  }
  if (!(plan.confidence >= 0 && plan.confidence <= 1)) errors.push("confidence ngoài [0,1]");
  if (words(plan.cover.title).length > 5) errors.push("cover.title vượt 5 từ");
  if (isTruncatedText(plan.cover.title)) {
    errors.push(`cover.title cắt cụt: "${plan.cover.title}"`);
  }
  if (/^điều này hoạt động thế nào\??$/i.test(plan.hook.text.trim())) {
    errors.push("hook generic không sát nội dung: hook phải là câu hỏi của chính chủ đề/script");
  }
  if (isTruncatedText(plan.payoff.text)) {
    errors.push(`payoff cắt cụt: "${plan.payoff.text}"`);
  }
  if (isTruncatedText(plan.hook.text)) {
    errors.push(`hook cắt cụt: "${plan.hook.text}"`);
  }
  if (plan.format !== "A_music_only" && words(plan.hook.text).length > 9) {
    errors.push("hook vượt 9 từ (spec Format B/C)");
  }
  if (plan.format === "A_music_only" && plan.overlayCues.length > 0) {
    errors.push("Format A là đối chứng music_only, không được có overlay cues");
  }
  for (const cue of plan.overlayCues) {
    if (cue.role !== "label" && cue.role !== "milestone") {
      errors.push(
        `overlay ${cue.role} chữ lớn giữa khung bị cấm: hook/payoff thuộc cover/caption, khung hình dành cho hình ảnh trực quan`
      );
    }
    if (cue.role === "milestone") {
      if (cue.toSec - cue.fromSec > 2.5) {
        errors.push("overlay milestone hiện quá 2.5s — mốc số chỉ nhấn ngắn hạn, không che chủ thể");
      }
      if (words(cue.text).length > 6 || !/\d/.test(cue.text)) {
        errors.push(`overlay milestone phải là số kèm đối tượng/đơn vị/mốc ngắn: "${cue.text}"`);
      }
    }
  }
  for (const milestone of plan.milestones ?? []) {
    const claim = claimMap.get(milestone.claimId);
    if (!claim || !VERIFIED.has(claim.verifiability)) {
      errors.push(`milestone "${milestone.text}": claimId ${milestone.claimId} không verified`);
      continue;
    }
    const claimNumbers = new Set([
      ...numbersIn(claim.text),
      ...numbersIn(claim.localizedText ?? ""),
    ]);
    for (const n of numbersIn(milestone.text)) {
      if (!claimNumbers.has(n) && !numbersIn(brief.rawTopic).includes(n)) {
        errors.push(`milestone "${milestone.text}": số "${n}" không có trong claim — hứa quá bằng chứng`);
      }
    }
    if (milestone.durationSec > 2.5) {
      errors.push(`milestone "${milestone.text}": durationSec vượt 2.5s`);
    }
  }
  if (plan.format !== "C_explainer_voice" && plan.audio.mode !== "music_only") {
    errors.push("Format A/B phải music_only");
  }
  if (plan.format === "C_explainer_voice" && plan.audio.mode === "music_only") {
    errors.push("Format C phải có thoại (voice_and_music hoặc voice_only)");
  }
  if (plan.captionPost.hashtags.length < 3 || plan.captionPost.hashtags.length > 5) {
    errors.push("captionPost.hashtags phải 3..5");
  }

  // Hook/payoff phải truy về claim mustShow đã kiểm chứng và không hứa quá:
  // mọi số trong hook/payoff phải nằm trong claim hoặc chính chủ đề gốc.
  const allowedNumbers = new Set([
    ...numbersIn(brief.rawTopic),
    ...numbersIn(brief.coreIdea),
  ]);
  const checkPromise = (
    label: string,
    text: string,
    claimId: string,
    requireMustShow = true
  ) => {
    const claim = claimMap.get(claimId);
    if (!claim) {
      errors.push(`${label}: claimId ${claimId} không tồn tại trong TopicBrief`);
      return;
    }
    if (!VERIFIED.has(claim.verifiability) || (requireMustShow && !claim.mustShowOnScreen)) {
      errors.push(`${label}: claim ${claimId} phải verified${requireMustShow ? " + mustShowOnScreen" : ""}`);
    }
    const claimNumbers = new Set([...numbersIn(claim.text), ...numbersIn(claim.localizedText ?? "")]);
    for (const n of numbersIn(text)) {
      if (!claimNumbers.has(n) && !allowedNumbers.has(n)) {
        errors.push(`${label}: số "${n}" không có trong claim/chủ đề — hứa quá bằng chứng`);
      }
    }
    const foldedText = fold(text);
    const foldedClaim = fold(`${claim.text} ${brief.coreIdea}`);
    for (const w of OVERPROMISE_WORDS) {
      if (foldedText.includes(w) && !foldedClaim.includes(w)) {
        errors.push(`${label}: từ hứa lố "${w}" không có trong claim`);
      }
    }
  };
  checkPromise("hook", plan.hook.text, plan.hook.claimId);
  checkPromise("payoff", plan.payoff.text, plan.payoff.claimId);
  // Hook/payoff không còn hiển thị giữa khung (Abigail 2026-12-14): chúng là
  // metadata nội bộ, audit Việt hóa ở đó chỉ cảnh báo. Chặn cứng áp đúng chữ
  // thật sự hiển thị: cover, caption đăng bài, overlay label trên hình.
  for (const [label, text] of [
    ["hook (metadata)", plan.hook.text],
    ["payoff (metadata)", plan.payoff.text],
  ] as Array<[string, string]>) {
    for (const issue of auditOnScreenText(text, brief.language)) {
      warnings.push(`${label}: ${issue}`);
    }
  }
  for (const [label, text] of [
    ["cover.title", plan.cover.title],
    ["captionPost", plan.captionPost.text],
    ["comment_prompt", plan.loopOrCommentPrompt],
    ...plan.overlayCues.map((c) => [`overlay ${c.role}`, c.text] as [string, string]),
  ] as Array<[string, string]>) {
    for (const issue of auditOnScreenText(text, brief.language)) {
      errors.push(`${label}: ${issue}`);
    }
  }
  if (plan.hook.claimId !== plan.payoff.claimId) {
    warnings.push("hook và payoff khác claimId — kiểm tra hook hứa đúng payoff");
  }

  // Storyboard: thứ tự, không vượt thời lượng, claim truy vết, chữ trên hình.
  let decorativeScenes = 0;
  const shownClaimIds = new Set<string>();
  let prevEnd = 0;
  for (const scene of plan.scenes) {
    if (scene.startSec < prevEnd - 0.01) {
      errors.push(`scene ${scene.sceneIndex}: chồng thời gian với scene trước`);
    }
    if (scene.endSec <= scene.startSec) {
      errors.push(`scene ${scene.sceneIndex}: endSec phải lớn hơn startSec`);
    }
    if (scene.endSec > plan.durationTargetSec + 0.01) {
      errors.push(
        `scene ${scene.sceneIndex}: vượt thời lượng ${plan.durationTargetSec}s (end ${scene.endSec}s)`
      );
    }
    prevEnd = Math.max(prevEnd, scene.endSec);
    if (scene.claimIds.length === 0) {
      decorativeScenes += 1;
      if (scene.visual.onScreenText.some((t) => numbersIn(t).length > 0)) {
        errors.push(`scene ${scene.sceneIndex}: scene trang trí không được chứa số liệu`);
      }
    }
    for (const id of scene.claimIds) {
      const claim = claimMap.get(id);
      if (!claim) errors.push(`scene ${scene.sceneIndex}: claimId ${id} không tồn tại`);
      else if (!VERIFIED.has(claim.verifiability)) {
        errors.push(`scene ${scene.sceneIndex}: claim ${id} chưa kiểm chứng (${claim.verifiability})`);
      } else shownClaimIds.add(id);
    }
    for (const overlay of scene.overlayTexts) {
      if (overlay.startSec < scene.startSec - 0.01 || overlay.endSec > scene.endSec + 0.01) {
        errors.push(`scene ${scene.sceneIndex}: overlay ${overlay.role} nằm ngoài scene`);
      }
      if (overlay.role === "comment_prompt") continue;
      if (!overlay.claimId) {
        errors.push(`scene ${scene.sceneIndex}: overlay ${overlay.role} thiếu claimId`);
      } else {
        checkPromise(
          `overlay ${overlay.role}`,
          overlay.text,
          overlay.claimId,
          overlay.role !== "milestone"
        );
      }
    }
    if (plan.format !== "C_explainer_voice" && scene.narration) {
      errors.push(`scene ${scene.sceneIndex}: Format A/B không có narration`);
    }
    scene.captionCues.forEach((cue, cueIdx) => {
      // Karaoke: chỉ cue đầu scene bắt đầu viết thường mới là mảnh cụt;
      // cụm nối tiếp của cùng câu viết thường là nhịp đọc hợp lệ.
      if (cueIdx === 0 && /^[a-zàáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/.test(cue.text.trim())) {
        errors.push(`scene ${scene.sceneIndex}: caption cue bắt đầu bằng mảnh câu viết thường: "${cue.text}"`);
      }
      // Caption sourced tiếng Anh chưa dịch do lớp localization/QA ghi
      // nhận riêng; validator plan chỉ chặn ký tự rác trong caption.
      if (/\|/.test(cue.text)) {
        errors.push(`scene ${scene.sceneIndex}: caption cue chứa ký tự phân đoạn "|": "${cue.text}"`);
      }
      if (cue.text.length > 52) {
        errors.push(`scene ${scene.sceneIndex}: caption cue vượt 2 dòng x 26 ký tự`);
      }
      if (words(cue.text).length > 8) {
        errors.push(
          `scene ${scene.sceneIndex}: caption cue ${words(cue.text).length} từ — caption cụm nghĩa 4-7 từ đổi nhịp thường xuyên, không câu dài đứng yên: "${cue.text}"`
        );
      }
      if (cue.endSec > plan.durationTargetSec + 0.01) {
        errors.push(`scene ${scene.sceneIndex}: caption cue vượt thời lượng`);
      }
    });
  }
  // Hình trực quan theo cơ chế (Abigail 2026-12-15 bỏ đường mắt): mỗi
  // cảnh phải có grammar riêng, không timeline chấm tròn cho mọi cảnh,
  // và chữ trên màn hình cấm planning language nội bộ.
  const PLANNING_TEXT = /thân bài cảnh|chứng minh bằng|claim truy|chủ thể động dẫn mắt|chừa khoảng trống|hook nghịch lý|payoff sớm|anchor badge|scene \d+\/|cảnh \d+:/i;
  for (const scene of plan.scenes) {
    if (!scene.visual.grammar) {
      errors.push(`scene ${scene.sceneIndex}: thiếu visual.grammar hình trực quan theo cơ chế`);
    }
    // Chữ phải sát visual: mechanism gắn claim của scene, phần tử thật,
    // mọi anchor neo vào phần tử đang hiện; chữ cơ chế không có visual
    // tương ứng hoặc nhãn treo/cụt đều bị chặn ở planner.
    const mech = scene.visual.mechanism;
    if (!mech) {
      errors.push(`scene ${scene.sceneIndex}: thiếu visual.mechanism (chữ không neo visual)`);
    } else {
      if (!scene.claimIds.includes(mech.claimId)) {
        errors.push(`scene ${scene.sceneIndex}: mechanism claimId ${mech.claimId} không thuộc claim của scene`);
      }
      if (!mech.elements.length || mech.elements.some((e) => !e.trim() || isTruncatedText(e))) {
        errors.push(`scene ${scene.sceneIndex}: mechanism.elements trống/cụt`);
      }
      if (!mech.process.trim() || isTruncatedText(mech.process)) {
        errors.push(`scene ${scene.sceneIndex}: mechanism.process trống/cụt`);
      }
      const anchors = scene.visual.textAnchors ?? [];
      if (anchors.length === 0) {
        errors.push(`scene ${scene.sceneIndex}: thiếu textAnchors (chữ treo không neo phần tử visual)`);
      }
      for (const anchor of anchors) {
        if (!mech.elements.includes(anchor.element)) {
          errors.push(
            `scene ${scene.sceneIndex}: chữ "${anchor.text}" neo phần tử "${anchor.element}" không có trên visual (${mech.elements.join(", ")})`
          );
        }
        if (anchor.claimId !== mech.claimId) {
          errors.push(`scene ${scene.sceneIndex}: textAnchor claimId lệch mechanism claimId`);
        }
        if (isTruncatedText(anchor.text)) {
          errors.push(`scene ${scene.sceneIndex}: textAnchor cắt cụt: "${anchor.text}"`);
        }
      }
    }
    for (const ev of scene.visual.events ?? []) {
      if (isTruncatedText(ev.label) || /\.\.\.|…/.test(ev.label)) {
        errors.push(`scene ${scene.sceneIndex}: nhãn bước cụt/placeholder: "${ev.label}"`);
      }
    }
    // Caption vỡ cụm: bắt đầu bằng mảnh đơn vị, hoặc số tách khỏi đơn vị.
    scene.captionCues.forEach((cue, cueIdx) => {
      const t = cue.text.trim();
      if (/^(độ\s*[CF]\b|°[CF]\b|phần trăm\b)/i.test(t)) {
        errors.push(`scene ${scene.sceneIndex}: caption vỡ cụm số+đơn vị: "${t}"`);
      }
      const next = scene.captionCues[cueIdx + 1]?.text.trim() ?? "";
      if (/\d$/.test(t) && /^(độ|°|%|phần trăm|giây|phút|lần|bước)/i.test(next)) {
        errors.push(`scene ${scene.sceneIndex}: caption tách số khỏi đơn vị: "${t}" | "${next}"`);
      }
      if (/hiệu ứng$/i.test(t) && /^[A-ZÀ-Ỹ]/.test(next)) {
        errors.push(`scene ${scene.sceneIndex}: caption tách tên riêng: "${t}" | "${next}"`);
      }
    });
    // Số trong narration phải truy về claim của scene/chủ đề.
    if (scene.narration) {
      const allowed = new Set<string>([...allowedNumbers]);
      // Số truy về bất kỳ claim nào của brief (narration được nhắc số
      // của claim khác trong cùng video), không chỉ claim của scene.
      for (const claim of brief.claims) {
        numbersIn(claim.text).forEach((n) => allowed.add(n));
        numbersIn(claim.localizedText ?? "").forEach((n) => allowed.add(n));
      }
      // Số ví dụ suy ra trong plan (board/milestone/label đã qua cổng
      // claim) được narration nhắc lại; số chỉ có trong script mà không
      // ở claim/board nào (70°C Mpemba) vẫn bị chặn.
      for (const sc of plan.scenes) {
        for (const t of [...sc.visual.labels, ...sc.visual.onScreenText]) {
          numbersIn(t).forEach((n) => allowed.add(n));
        }
      }
      for (const m of plan.milestones ?? []) numbersIn(m.text).forEach((n) => allowed.add(n));
      for (const n of numbersIn(scene.narration)) {
        if (!allowed.has(n)) {
          // Cảnh báo ở planner (số ví dụ suy ra có thể hợp lệ), cổng QA
          // sát nội dung chặn publishable nếu không truy được evidence.
          warnings.push(
            `scene ${scene.sceneIndex}: số "${n}" trong narration không truy về claim/evidence`
          );
        }
      }
    }
    for (const text of [scene.objective, ...scene.visual.onScreenText]) {
      if (PLANNING_TEXT.test(text)) {
        errors.push(`scene ${scene.sceneIndex}: planning text nội bộ lọt lên màn hình: "${text}"`);
      }
    }
  }
  if (
    plan.scenes.length >= 6 &&
    plan.representation !== "algorithm_board" &&
    plan.representation !== "domain_simulation"
  ) {
    const grammars = new Set(plan.scenes.map((sc) => sc.visual.grammar));
    if (grammars.size < 3) {
      errors.push(`hình trực quan chỉ có ${grammars.size} grammar (${[...grammars].join(",")}) — mỗi cảnh một hình theo cơ chế, cần >=3`);
    }
    const timelineCount = plan.scenes.filter((sc) => sc.visual.grammar === "timeline").length;
    if (timelineCount > Math.ceil(plan.scenes.length / 3)) {
      errors.push(`timeline chấm tròn chiếm ${timelineCount}/${plan.scenes.length} cảnh — timeline chỉ cho mốc lịch sử thật`);
    }
  }
  // Khung hình động (ca dơi 2026-12-15): bố cục luân phiên >=3 mode và
  // sự kiện hình mỗi <=2.2s trong cảnh — khung cứng/panel tĩnh bị chặn
  // ngay ở planner, không đợi render xong mới phát hiện.
  if (plan.scenes.length >= 6) {
    const layouts = new Set(plan.scenes.map((sc) => sc.visual.layoutMode).filter(Boolean));
    if (layouts.size < 3) {
      errors.push(`STATIC_LAYOUT: chỉ ${layouts.size} bố cục (${[...layouts].join(",") || "thiếu"}) cho ${plan.scenes.length} cảnh — cần >=3 mode luân phiên theo beat`);
    }
    let sameRun = 1;
    for (let i = 1; i < plan.scenes.length; i++) {
      sameRun = plan.scenes[i]!.visual.layoutMode &&
        plan.scenes[i]!.visual.layoutMode === plan.scenes[i - 1]!.visual.layoutMode
        ? sameRun + 1 : 1;
      if (sameRun > 2) {
        errors.push(`STATIC_LAYOUT: bố cục ${plan.scenes[i]!.visual.layoutMode} đứng yên ${sameRun} cảnh liên tiếp`);
        break;
      }
    }
  }
  for (const scene of plan.scenes) {
    const span = scene.endSec - scene.startSec;
    if (span >= 3.5) {
      const gap = maxVisualEventGapSec(span, scene.visual.events);
      if (gap > 2.2) {
        errors.push(`LOW_VISUAL_EVENT_DENSITY: scene ${scene.sceneIndex} (${span.toFixed(1)}s) có khoảng trống sự kiện hình ${gap}s > 2.2s — chữ/hình phải xuất hiện-thay đổi mỗi ~1.2-2s`);
      }
      if ((scene.visual.events ?? []).some((e) => !e.label.trim())) {
        errors.push(`scene ${scene.sceneIndex}: sự kiện hình thiếu nhãn truy về claim`);
      }
    }
  }
  // Cấm lặp cảnh (ca Birthday 3 cảnh gốc lặp 5 vòng thành 15): hash nội
  // dung scene — objective/narration/caption/hình trùng nguyên văn là lỗi.
  {
    const seenScene = new Map<string, number>();
    for (const scene of plan.scenes) {
      const key = [scene.objective, scene.narration ?? "", scene.captionCues.map((c) => c.text).join(" "), scene.visual.description]
        .join("|").toLowerCase().replace(/\s+/g, " ").trim();
      const prev = seenScene.get(key);
      if (prev !== undefined) {
        errors.push(`SCENE_REPEATED: scene ${scene.sceneIndex} lặp nguyên scene ${prev} (objective/narration/caption/hình) — 90s phải tiến triển ý mới, không loop`);
      } else seenScene.set(key, scene.sceneIndex);
      for (const cue of scene.captionCues) {
        const t = cue.text.trim();
        if (/^[—\-–]/.test(t)) errors.push(`scene ${scene.sceneIndex}: caption bắt đầu bằng dấu gạch mảnh cụt: "${t}"`);
        if (words(t).length === 1 && !/^\d/.test(t)) errors.push(`scene ${scene.sceneIndex}: caption một từ cụt: "${t}"`);
      }
    }
    const narrations = plan.scenes.map((sc) => (sc.narration ?? "").trim().toLowerCase()).filter(Boolean);
    if (new Set(narrations).size !== narrations.length) {
      errors.push("SCENE_REPEATED: narration trùng lặp giữa các scene — mỗi scene một ý tiến triển mới");
    }
  }
  if (decorativeScenes > 1) errors.push("tối đa 1 scene trang trí không claim");
  if (plan.scenes.length === 0) errors.push("storyboard trống");
  if (plan.scenes[0] && plan.scenes[0].startSec !== 0) {
    errors.push("scene đầu phải bắt đầu ở 0s (hook từ frame đầu)");
  }
  for (const claim of brief.claims) {
    if (claim.mustShowOnScreen && VERIFIED.has(claim.verifiability) && !shownClaimIds.has(claim.claimId)) {
      warnings.push(`${claim.claimId}: mustShowOnScreen nhưng chưa xuất hiện trong storyboard`);
    }
  }
  if (!plan.visualGrammar) errors.push("visualGrammar thiếu: mọi chủ đề phải có grammar hình động theo cơ chế, không concept-map hộp chữ tĩnh");
  if (plan.payoff.atSec > plan.durationTargetSec) errors.push("payoff.atSec vượt thời lượng");
  if (plan.anchorBadge) checkPromise("anchorBadge", plan.anchorBadge.text, plan.anchorBadge.claimId, false);
  if (plan.payoffEarly && plan.payoffEarly.atSec > 2) {
    errors.push("payoffEarly phải hiện trong 2s đầu (payoff sớm rồi mới chứng minh)");
  }
  if (plan.challengeEnding) {
    checkPromise("challengeEnding", plan.challengeEnding.text, plan.challengeEnding.claimId, false);
  }

  return {
    valid: errors.length === 0,
    gate: errors.length === 0 ? "proceed" : "blocked",
    errors,
    warnings,
  };
}
