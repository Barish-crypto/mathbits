// Vertical 9:16 scenes for the MathBits TS exporter — G7 fix round 2.
//
// Verdict c9ed5481 (Paul, needs_changes narrowed) re-ran the 30 G7 tests,
// injected 11 cases, and found two real validator holes: (P1/P11) a
// grow_count ending AFTER scene.durationSec passed — the exact production
// defect where scene-1 chips still read 55,98%/19,56%/18,56% at scene end
// (count-up unfinished); (P9) the USD bar relabelled "EUR — euro" with
// claimId still USD passed — no entity-name binding between label and claim.
// This round closes both in the validator, adds a freeze gate (no static
// gap > 1s inside a scene), and ships src/production_plan.ts +
// src/timing_manifest.ts so the same gates run on a production plan with
// overlayCues / animation timing / narration cues.
//
// Contract unchanged: the exporter consumes ONLY a validated DesignPlan.
// Backstop round (verdicts 64d945e8 + e75d9602, Paul injected 31 cases):
// learner-text matching is diacritic-insensitive and shared by DesignPlan,
// production-plan and timing-manifest validators; lag is gated both ways
// (±0,5s), speech rate <= 4,5 words/s, morph <= 3s, and a pure pulse no
// longer counts as mechanism motion for the freeze gate.
//
// Wiring this module into the production TS exporter is still NOT VERIFIED
// (repo unreachable, GitHub flagged) — see REPORT_G7_FIX.md.

export type Rect = { x: number; y: number; w: number; h: number };
export type TextRole = "title" | "mechanism_label" | "readout" | "caption" | "chip" | "hero";

export type Animation =
  | { type: "grow_count"; start: number; end: number }
  | { type: "punch_in"; start: number; end: number }
  | { type: "fade_rise"; start: number; end: number }
  | { type: "pulse_edge"; speed: number }
  | { type: "light_loop"; order: number; periodSec: number }
  | { type: "slide_lock"; start: number; end: number; fromX: number; toX: number }
  | { type: "tilt_settle"; start: number; end: number; fromDeg: number; toDeg: number }
  | { type: "drain_beats"; start: number; end: number; fromLevel: number; toLevel: number; beats: number }
  | { type: "float_glow"; speed: number };

export type ElementKind =
  | "bar" | "node" | "edge" | "chip" | "pill" | "text" | "track" | "knob" | "beam"
  | "tank" | "lock" | "hero_number" | "coin" | "globe" | "vault";

export type VisualElement = {
  id: string;
  kind: ElementKind;
  rect: Rect;
  label?: string; // learner-facing text only
  role?: TextRole;
  fontSize?: number;
  color?: string;
  value?: number;
  valueLabel?: string;
  claimId?: string; // binds every number on this element to one declared claim
  forId?: string; // chip -> the bar/element it labels; claims must match
  labelRect?: Rect; // edge label bbox, explicit in the plan so it can be gated
  fromId?: string;
  toId?: string;
  level?: number;
  animation?: Animation;
};

// One numeric claim = one source of truth. Title, caption, hero, bar and chip
// that show the number all reference the same claimId and must match its value.
export type Claim = {
  claimId: string;
  value: number;
  valueLabel: string; // exact learner-facing rendering, e.g. "56,70%"
  entity?: string; // canonical entity the number belongs to, e.g. "USD".
  // Label text on any element carrying this claim must name THIS entity,
  // never another one (verdict c9ed5481, case P9).
};

// Canonical entity -> learner-facing names that count as naming it. Matching
// is case-insensitive on word boundaries; Vietnamese and English aliases.
export const ENTITY_ALIASES: Record<string, string[]> = {
  USD: ["usd", "đô la mỹ", "đô la", "dollar", "đồng bạc xanh"],
  EUR: ["eur", "euro", "đồng euro"],
  JPY: ["jpy", "yên nhật", "đồng yên"],
  GBP: ["gbp", "bảng anh", "đồng bảng"],
  CNY: ["cny", "nhân dân tệ"],
  CHF: ["chf", "franc thụy sĩ"],
  GOLD: ["vàng", "gold"],
  REST: ["còn lại", "các đồng tiền khác", "phần còn lại"],
};

// Diacritic-insensitive normalisation: "MÔ PHỎNG", "MO PHONG" and
// "mô phỏng" must all hit the same planning-text gate (Paul backstop:
// the unaccented overlay passed because matching was literal).
export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "D")
    .toLowerCase();
}

// Entities named in a piece of learner text (canonical ids). Matching is
// diacritic-insensitive, so "do la My" names USD exactly like "đô la Mỹ".
export function entitiesInLabel(text: string): string[] {
  const lower = ` ${normalizeText(text)} `;
  const found: string[] = [];
  for (const [entity, aliases] of Object.entries(ENTITY_ALIASES)) {
    if (aliases.some((a) => {
      const alias = normalizeText(a).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(^|[^a-z0-9])${alias}([^a-z0-9]|$)`).test(lower);
    })) {
      found.push(entity);
    }
  }
  return found;
}

// No static gap longer than this inside a scene (Paul verdict c9ed5481:
// production froze 13 events ~44,6s; condition: no freeze > 1s in-scene).
export const MAX_FREEZE_SEC = 1.0;
// A visual event may lead its narration cue by at most this much
// (production G9 defect: visual led narration by 3,5-5,8s). Chosen 0,5s:
// enough for a punch-in to land on the spoken word, far below the defect.
export const MAX_VISUAL_LEAD_SEC = 0.5;
// Completion lag: a visual beat must also FINISH within this long after its
// narration cue ends (backstop: bars finishing 2,3s after the cue passed).
export const MAX_VISUAL_LAG_SEC = 0.5;
// Speech-rate sanity: Vietnamese narration above ~4,5 words/s is not
// speakable TTS pacing (backstop: 45-48 words in a 2,5s cue passed, and
// the 20s sample itself ran 5,2 words/s on three cues).
export const MAX_SPEECH_WORDS_PER_SEC = 4.5;
// A morph longer than this leaves the mechanism unreadable mid-flight
// (backstop: a 4s morph passed the production validator).
export const MAX_MORPH_SEC = 3.0;

export function countWords(text: string): number {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}
export function speechWordsPerSec(text: string, startSec: number, endSec: number): number {
  const dur = endSec - startSec;
  return dur > 0 ? countWords(text) / dur : Infinity;
}
// A pure pulse (scale/opacity throb with no mechanism state change) is
// decoration, not motion: it must not fill the freeze gate nor satisfy a
// narration cue's visual beat (backstop: repeated declared pulses hid a
// freeze). Directed flow (pulse_edge/light_loop in DesignPlan) is a
// different, mechanism-carrying animation and is not matched here.
export function isPulseKind(kind: string): boolean {
  return /^pulse($|[_-])/.test(kind) && kind !== "pulse_edge";
}

export type VisualScene = {
  id: string;
  durationSec: number;
  title: string;
  caption: string;
  captionFontSize: number;
  titleClaimIds: string[]; // claims whose values may appear in the title
  captionClaimIds: string[]; // claims whose values may appear in the caption
  elements: VisualElement[];
};

export type DesignPlan = {
  topic: string;
  canvas: { w: number; h: number };
  zones: { title: Rect; stage: Rect; caption: Rect };
  claims: Claim[];
  scenes: VisualScene[];
};

// True vertical 9:16. Safe margins keep type clear of phone UI chrome:
// nothing textual in the top 70px or bottom 140px.
export const CANVAS = { w: 1080, h: 1920 };
export const ZONES = {
  title: { x: 72, y: 84, w: 936, h: 216 },
  stage: { x: 72, y: 330, w: 936, h: 1120 },
  // Caption zone sized for exactly 2 lines at captionFontSize + padding.
  caption: { x: 72, y: 1520, w: 936, h: 200 },
};
export const MIN_FONT_PX = 30; // readable on a phone in daylight at 1080 wide
export const CAPTION_MAX_LINES = 2;
export const CAPTION_FONT_PX = 44;
export const CAPTION_PAD_X = 40; // renderer padding each side; validator wraps at w - 2*pad
export const BAR_SCALE_TOLERANCE = 0.02; // px-per-value across bars in a scene, ±2%

// COFER shares verified 2026-12-16 against IMF COFER Q2 2026
// (USD 56,70%, EUR 20,60%, allocated total $13,22T).
export const COFER_CLAIMS: Claim[] = [
  { claimId: "cofer-usd-share", value: 56.7, valueLabel: "56,70%", entity: "USD" },
  { claimId: "cofer-eur-share", value: 20.6, valueLabel: "20,60%", entity: "EUR" },
  { claimId: "cofer-rest-share", value: 22.7, valueLabel: "22,70%", entity: "REST" },
];

// ---------------------------------------------------------------------------
// Scene 1 — hook (0-3s): 56,70% punch, then labeled proportional bars.
// Bar scale leaves room for the value chip AFTER the bar tail: the chip must
// never cover the bar, or the visible USD/EUR ratio shrinks (was 2,40 not 2,75).
// ---------------------------------------------------------------------------
export function sceneHookSharesVertical(): VisualScene {
  const scalePxPerPercent = 12.3; // USD bar 697px + gap + 190px chip fits the stage
  const rows = [
    { id: "usd", claimId: "cofer-usd-share", label: "USD — đô la Mỹ", value: 56.7, valueLabel: "56,70%", color: "#ffb62e", y: 1010 },
    { id: "eur", claimId: "cofer-eur-share", label: "EUR — euro", value: 20.6, valueLabel: "20,60%", color: "#38b6ff", y: 1190 },
    { id: "rest", claimId: "cofer-rest-share", label: "Các đồng tiền còn lại", value: 22.7, valueLabel: "22,70%", color: "#a7b4cc", y: 1370 },
  ];
  const elements: VisualElement[] = [
    {
      id: "globe", kind: "globe", label: "Dự trữ toàn cầu",
      rect: { x: 690, y: 330, w: 330, h: 330 }, color: "#2e6fd8",
      animation: { type: "float_glow", speed: 0.5 },
    },
    {
      id: "coin-hero", kind: "coin", label: "USD", claimId: "cofer-usd-share",
      rect: { x: 96, y: 352, w: 190, h: 190 }, color: "#ffb62e",
      animation: { type: "punch_in", start: 0.05, end: 0.55 },
    },
    {
      id: "hero-number", kind: "hero_number", role: "hero", label: "56,70%",
      value: 56.7, valueLabel: "56,70%", claimId: "cofer-usd-share",
      rect: { x: 72, y: 560, w: 936, h: 270 }, fontSize: 232, color: "#ffb62e",
      animation: { type: "punch_in", start: 0.12, end: 0.85 },
    },
    {
      id: "hero-sub", kind: "text", role: "mechanism_label",
      label: "dự trữ thế giới trong một đồng tiền",
      rect: { x: 96, y: 852, w: 888, h: 96 }, fontSize: 42, color: "#ffffff",
      animation: { type: "fade_rise", start: 0.7, end: 1.25 },
    },
  ];
  for (const [i, r] of rows.entries()) {
    const barW = Math.round(r.value * scalePxPerPercent);
    elements.push({
      id: `label-${r.id}`, kind: "text", role: "mechanism_label", label: r.label, claimId: r.claimId,
      rect: { x: 96, y: r.y - 52, w: 640, h: 44 }, fontSize: 36, color: "#ffffff",
      animation: { type: "fade_rise", start: 1.0 + i * 0.35, end: 1.5 + i * 0.35 },
    });
    elements.push({
      id: `bar-${r.id}`, kind: "bar", label: r.label, value: r.value, valueLabel: r.valueLabel,
      claimId: r.claimId,
      rect: { x: 96, y: r.y, w: barW, h: 62 }, color: r.color, fontSize: 34,
      animation: { type: "grow_count", start: 1.05 + i * 0.35, end: 2.55 + i * 0.12 },
    });
    elements.push({
      id: `chip-${r.id}`, kind: "chip", role: "chip", label: r.valueLabel,
      claimId: r.claimId, forId: `bar-${r.id}`,
      // Strictly after the bar tail — no clamping back over the bar.
      rect: { x: 96 + barW + 18, y: r.y + 4, w: 190, h: 54 },
      fontSize: 34, color: r.color,
      animation: { type: "grow_count", start: 1.05 + i * 0.35, end: 2.55 + i * 0.12 },
    });
  }
  return {
    id: "cofer-hook-vertical",
    durationSec: 3,
    title: "Hơn nửa dự trữ thế giới\nchỉ nằm trong USD",
    caption: "USD chiếm 56,70% dự trữ toàn cầu, euro chỉ 20,60% — vì sao?",
    captionFontSize: CAPTION_FONT_PX,
    titleClaimIds: ["cofer-usd-share"],
    captionClaimIds: ["cofer-usd-share", "cofer-eur-share"],
    elements,
  };
}

// ---------------------------------------------------------------------------
// Scene 2 — lock-in network. Edge labels carry an explicit labelRect in the
// plan (midpoint pill) so the validator can gate label-vs-node overlap.
// ---------------------------------------------------------------------------
export function sceneLockInNetworkVertical(): VisualScene {
  const cx = 540, cy = 900, rx = 318, ry = 430;
  const defs = [
    { id: "reserve", label: "Dự trữ bằng USD" },
    { id: "pay", label: "Thanh toán quốc tế" },
    { id: "debt", label: "Nợ vay bằng USD" },
    { id: "trade", label: "Thương mại toàn cầu" },
    { id: "bonds", label: "Trái phiếu chính phủ Mỹ" },
    { id: "cb", label: "Ngân hàng trung ương" },
  ];
  const nodes = defs.map((d, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / defs.length;
    return { ...d, x: Math.round(cx + rx * Math.cos(a)), y: Math.round(cy + ry * Math.sin(a)) };
  });
  const edges = [
    { fromId: "cb", toId: "reserve", label: "giữ dự trữ" },
    { fromId: "reserve", toId: "pay", label: "sẵn sàng trả" },
    { fromId: "pay", toId: "debt", label: "vay bằng USD" },
    { fromId: "debt", toId: "trade", label: "trả nợ USD" },
    { fromId: "trade", toId: "bonds", label: "mua trái phiếu" },
    { fromId: "bonds", toId: "cb", label: "thanh khoản cao" },
  ];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const elements: VisualElement[] = [
    {
      id: "globe-center", kind: "globe", label: "Vòng khóa USD", claimId: "cofer-usd-share",
      rect: { x: cx - 150, y: cy - 150, w: 300, h: 300 }, color: "#2e6fd8",
      animation: { type: "float_glow", speed: 0.4 },
    },
    {
      id: "coin-center", kind: "coin", label: "USD", claimId: "cofer-usd-share",
      rect: { x: cx - 62, y: cy - 62, w: 124, h: 124 }, color: "#ffb62e",
      animation: { type: "float_glow", speed: 0.7 },
    },
  ];
  for (const [i, e] of edges.entries()) {
    const a = byId.get(e.fromId)!;
    const b = byId.get(e.toId)!;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const lw = Math.ceil(estimateTextWidth(e.label, 30)) + 52; // real-font padding headroom
    elements.push({
      id: `edge-${i}`, kind: "edge", label: e.label, fromId: e.fromId, toId: e.toId,
      claimId: entitiesInLabel(e.label).includes("USD") ? "cofer-usd-share" : undefined,
      rect: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) },
      labelRect: { x: Math.round(mx - lw / 2), y: Math.round(my - 26), w: lw, h: 52 },
      fontSize: 30, color: "#7fa8e0",
      animation: { type: "pulse_edge", speed: 0.32 + i * 0.04 },
    });
  }
  for (const [i, n] of nodes.entries()) {
    elements.push({
      id: n.id, kind: "node", role: "mechanism_label", label: n.label,
      claimId: entitiesInLabel(n.label).includes("USD") ? "cofer-usd-share" : undefined,
      rect: { x: n.x - 160, y: n.y - 58, w: 320, h: 116 },
      fontSize: 34, color: n.id === "reserve" ? "#ffb62e" : "#33507e",
      animation: { type: "light_loop", order: i, periodSec: 3 },
    });
  }
  return {
    id: "cofer-lockin-vertical",
    durationSec: 3,
    title: "Càng nhiều người dùng USD,\ncàng khó rời bỏ",
    caption: "Dự trữ, thanh toán, nợ cùng khóa vào USD — mỗi vòng chắc hơn.",
    captionFontSize: CAPTION_FONT_PX,
    titleClaimIds: ["cofer-usd-share"],
    captionClaimIds: ["cofer-usd-share"],
    elements,
  };
}

// ---------------------------------------------------------------------------
// Scene 3 — sliding peg over a reserve vault that drains in caption beats.
// Upper stage gets topic objects (globe + coins) and the vault interior gets
// shelves/wheel/gauge in the renderer, so the top half is not cold empty.
// ---------------------------------------------------------------------------
export function sceneSlidingPegVertical(): VisualScene {
  const elements: VisualElement[] = [
    {
      id: "globe-peg", kind: "globe", label: "Thị trường toàn cầu",
      rect: { x: 84, y: 330, w: 176, h: 176 }, color: "#2e6fd8",
      animation: { type: "float_glow", speed: 0.45 },
    },
    {
      id: "coin-peg-big", kind: "coin", label: "USD", claimId: "cofer-usd-share",
      rect: { x: 838, y: 330, w: 128, h: 128 }, color: "#ffb62e",
      animation: { type: "float_glow", speed: 0.6 },
    },
    {
      id: "coin-peg-small", kind: "coin", label: "USD", claimId: "cofer-usd-share",
      rect: { x: 716, y: 372, w: 76, h: 76 }, color: "#ffb62e",
      animation: { type: "float_glow", speed: 0.8 },
    },
    {
      id: "beam", kind: "beam", label: "Cân tỷ giá",
      rect: { x: 150, y: 540, w: 780, h: 20 }, color: "#ffffff",
      animation: { type: "tilt_settle", start: 0.2, end: 2.9, fromDeg: -6, toDeg: 0 },
    },
    {
      id: "pan-usd", kind: "chip", role: "chip", label: "USD", claimId: "cofer-usd-share",
      rect: { x: 120, y: 610, w: 170, h: 64 }, fontSize: 36, color: "#ffb62e",
      animation: { type: "fade_rise", start: 0.1, end: 0.7 },
    },
    {
      id: "pan-local", kind: "chip", role: "chip", label: "Đồng nội tệ",
      rect: { x: 700, y: 610, w: 290, h: 64 }, fontSize: 36, color: "#38b6ff",
      animation: { type: "fade_rise", start: 0.1, end: 0.7 },
    },
    {
      id: "track-label", kind: "text", role: "mechanism_label", label: "Thang tỷ giá mục tiêu",
      rect: { x: 120, y: 716, w: 620, h: 48 }, fontSize: 38, color: "#ffffff",
    },
    {
      id: "track", kind: "track", label: "Thang tỷ giá mục tiêu",
      rect: { x: 120, y: 812, w: 840, h: 18 }, color: "#42557a",
    },
    {
      id: "knob", kind: "knob", label: "Tỷ giá hiện tại",
      rect: { x: 512, y: 782, w: 56, h: 78 }, color: "#ffb62e", fontSize: 30,
      animation: { type: "slide_lock", start: 0.3, end: 2.9, fromX: 850, toX: 512 },
    },
    {
      id: "lock", kind: "lock", role: "mechanism_label", label: "Khóa tỷ giá",
      rect: { x: 400, y: 890, w: 280, h: 62 }, fontSize: 34, color: "#4be38a",
      animation: { type: "fade_rise", start: 2.4, end: 2.95 },
    },
    {
      id: "vault-label", kind: "text", role: "mechanism_label", label: "Két dự trữ ngoại hối",
      rect: { x: 120, y: 986, w: 640, h: 48 }, fontSize: 38, color: "#ffffff",
    },
    {
      id: "vault", kind: "vault", label: "Két dự trữ ngoại hối", level: 0.42,
      rect: { x: 240, y: 1050, w: 600, h: 360 }, color: "#ffb62e",
      animation: { type: "drain_beats", start: 0.5, end: 2.9, fromLevel: 0.88, toLevel: 0.42, beats: 4 },
    },
    {
      id: "tank-note", kind: "text", role: "readout", label: "Bán dự trữ để giữ giá",
      rect: { x: 240, y: 1430, w: 600, h: 48 }, fontSize: 36, color: "#ffd98a",
      animation: { type: "fade_rise", start: 1.0, end: 1.8 },
    },
  ];
  return {
    id: "cofer-peg-vertical",
    durationSec: 3,
    title: "Giữ tỷ giá đứng yên\nkhông hề miễn phí",
    caption: "Giữ tỷ giá yên, ngân hàng trung ương phải bán dần dự trữ.",
    captionFontSize: CAPTION_FONT_PX,
    titleClaimIds: [],
    captionClaimIds: [],
    elements,
  };
}

export function buildCoferVerticalDesignPlan(): DesignPlan {
  return {
    topic: "COFER — vì sao USD chiếm ưu thế trong dự trữ toàn cầu (dọc 9:16)",
    canvas: { ...CANVAS },
    zones: {
      title: { ...ZONES.title },
      stage: { ...ZONES.stage },
      caption: { ...ZONES.caption },
    },
    claims: COFER_CLAIMS.map((c) => ({ ...c })),
    scenes: [sceneHookSharesVertical(), sceneLockInNetworkVertical(), sceneSlidingPegVertical()],
  };
}

// ---------------------------------------------------------------------------
// Text measurement helpers (shared by builder + validator; renderer asserts
// the same 2-line caption cap with real font metrics).
// ---------------------------------------------------------------------------
export function estimateTextWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    if (ch === " ") units += 0.30;
    else if ("iljtf.,:;|'".includes(ch)) units += 0.34;
    else if ("mwMW".includes(ch)) units += 0.92;
    else if (ch >= "A" && ch <= "Z") units += 0.72;
    else if (ch >= "0" && ch <= "9") units += 0.60;
    else units += 0.56;
  }
  return units * fontSize;
}

export function wrapTextLines(text: string, fontSize: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur ? `${cur} ${w}` : w;
    if (estimateTextWidth(trial, fontSize) <= maxWidth || !cur) cur = trial;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function parseNumberToken(token: string): number {
  return Number(token.replace("%", "").replace(",", "."));
}

export function numbersInText(text: string): number[] {
  return (text.match(/\d+(?:[.,]\d+)?%?/g) ?? []).map(parseNumberToken);
}

// ---------------------------------------------------------------------------
// Validator — round-1/2 gates + G7 gates (direction, proportion, label-value
// claim binding, pill clipping/grammar names, edge-label vs node, caption
// ≤2 lines, chip never covering a bar).
// ---------------------------------------------------------------------------
// Planning / receipt / grammar text that must never reach the learner.
// Matched on diacritic-stripped text, so "MO PHONG & SO DO CO CHE" and
// "Nguyen ly van hanh" are caught exactly like the accented originals
// (Paul backstop verdict 64d945e8, G2).
const PLANNING_MARKERS = [
  "visual_intent", "visual intent", "receipt", "planning", "planning pill",
  "mo phong & so do co che", "so do co che", "nguyen ly van hanh",
  "grammar", "scene-type", "scene_type", "scene type", "storyboard",
  "designplan", "design plan", "template", "wireframe", "placeholder",
  "lorem", "render layer", "exporter", "validator", "mechanism_type",
  "mechanism type", "layout_type", "layout type", "visual grammar",
  "footer",
];
const PLANNING_PATTERNS = [
  /\bcanh\s*\d+\b/, // "CẢNH 3" / "CANH 3" scene-number label
  /(^|[^a-z0-9])key\s*([:|]|$)/, // footer KEY / "KEY:" (lowercase "key idea" prose passes)
  /\b[a-z][a-z0-9]*_[a-z0-9_]+\b/, // snake_case identifier leaked onto frame
];
const GENERIC_LABEL = /^(a|b|a\/b|b\/a|(option|phuong an|nhom|group)\s*[ab])$/;
export function isGenericLabel(text: string): boolean {
  return GENERIC_LABEL.test(normalizeText(text).trim());
}
// Elements whose bbox carries data; learner text must not cover them.
const DATA_KINDS = new Set<ElementKind>(["bar", "node", "vault", "tank", "track", "knob", "beam"]);
const TEXT_KINDS = new Set<ElementKind>(["text", "chip", "pill", "lock", "hero_number"]);
const SINGLE_LINE_KINDS = new Set<ElementKind>(["chip", "pill", "lock"]);

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
export { rectsOverlap };

// G2 learner-text gate, shared by DesignPlan / production plan / manifest:
// every string a learner can see (title, caption, overlay, pill, label)
// goes through here. Generic A/B is rejected on the same path (G6).
export function checkLearnerText(text: string, where: string, errors: string[]): void {
  const norm = normalizeText(text);
  for (const marker of PLANNING_MARKERS) {
    if (norm.includes(marker)) {
      errors.push(`${where}: planning/grammar text "${marker}" must never render ("${text}")`);
    }
  }
  for (const pattern of PLANNING_PATTERNS) {
    if (pattern.test(norm)) errors.push(`${where}: planning/grammar label must never render ("${text}")`);
  }
  if (/\bKEY\b/.test(text)) {
    errors.push(`${where}: planning/grammar label "KEY" must never render ("${text}")`);
  }
  if (isGenericLabel(text)) {
    errors.push(`${where}: generic A/B label is forbidden ("${text}")`);
  }
}

export function validateDesignPlan(plan: DesignPlan): string[] {
  const errors: string[] = [];
  const { w, h } = plan.canvas;
  if (Math.abs(w / h - 9 / 16) > 0.01) {
    errors.push(`canvas ${w}x${h} is not vertical 9:16`);
  }
  const captionRect = plan.zones.caption;
  const inSafeZone = (r: Rect) =>
    r.x >= 48 && r.y >= 70 && r.x + r.w <= w - 48 && r.y + r.h <= h - 140;

  // --- claim registry: unique ids, valueLabel must parse to value ---
  const claims = new Map<string, Claim>();
  if (!Array.isArray(plan.claims) || plan.claims.length === 0) {
    errors.push("plan.claims missing/empty: every number on frame needs a claimId");
  }
  for (const c of plan.claims ?? []) {
    if (!c.claimId) errors.push("claim without claimId");
    else if (claims.has(c.claimId)) errors.push(`duplicate claimId "${c.claimId}"`);
    else claims.set(c.claimId, c);
    if (!Number.isFinite(c.value)) errors.push(`claim ${c.claimId}: value is not a finite number`);
    else if (Math.abs(parseNumberToken(c.valueLabel ?? "") - c.value) > 0.005) {
      errors.push(`claim ${c.claimId}: valueLabel "${c.valueLabel}" does not match value ${c.value}`);
    }
  }
  const claimOf = (id: string | undefined, where: string): Claim | undefined => {
    if (!id) return undefined;
    const c = claims.get(id);
    if (!c) errors.push(`${where}: unknown claimId "${id}"`);
    return c;
  };
  // Numbers in a free text (title/caption) must match a declared claim for it.
  const checkTextNumbers = (text: string, claimIds: string[], where: string) => {
    const declared = (claimIds ?? []).map((id) => claimOf(id, where)).filter(Boolean) as Claim[];
    for (const n of numbersInText(text)) {
      if (!declared.some((c) => Math.abs(c.value - n) <= 0.01)) {
        errors.push(`${where}: number ${n} does not match any declared claim [${(claimIds ?? []).join(", ") || "none"}] ("${text}")`);
      }
    }
  };

  for (const scene of plan.scenes) {
    checkLearnerText(scene.title, `${scene.id}.title`, errors);
    checkLearnerText(scene.caption, `${scene.id}.caption`, errors);
    checkTextNumbers(scene.title, scene.titleClaimIds, `${scene.id}.title`);
    checkTextNumbers(scene.caption, scene.captionClaimIds, `${scene.id}.caption`);
    // Entity named in title/caption must be covered by a declared claim of
    // that entity — a caption naming EUR under only a USD claim is the
    // wrong-entity defect even when it carries no number (backstop G9).
    for (const [text, ids, where] of [
      [scene.title, scene.titleClaimIds, `${scene.id}.title`],
      [scene.caption, scene.captionClaimIds, `${scene.id}.caption`],
    ] as const) {
      const declaredEntities = new Set((ids ?? []).map((id) => claims.get(id)?.entity).filter(Boolean));
      for (const named of entitiesInLabel(text)) {
        if (!declaredEntities.has(named)) {
          errors.push(`${where}: text names entity ${named} but no declared claim covers it ("${text}")`);
        }
      }
    }

    // Title ≤2 lines, each line fits the title zone.
    const titleLines = scene.title.split("\n");
    if (titleLines.length > 2) errors.push(`${scene.id}.title: ${titleLines.length} lines > 2`);
    for (const line of titleLines) {
      if (estimateTextWidth(line, 66) > plan.zones.title.w) {
        errors.push(`${scene.id}.title: line "${line}" overflows title zone (clipped)`);
      }
    }
    // G7 caption cap: rendered caption ≤2 lines at the declared font/width.
    const capFont = scene.captionFontSize ?? CAPTION_FONT_PX;
    if (capFont < MIN_FONT_PX) errors.push(`${scene.id}.caption: fontSize ${capFont} < ${MIN_FONT_PX}px minimum`);
    const capLines = wrapTextLines(scene.caption, capFont, captionRect.w - 2 * CAPTION_PAD_X);
    if (capLines.length > CAPTION_MAX_LINES) {
      errors.push(`${scene.id}.caption: wraps to ${capLines.length} lines > ${CAPTION_MAX_LINES} max ("${scene.caption}")`);
    }
    if (capLines.length * (capFont + 16) > captionRect.h) {
      errors.push(`${scene.id}.caption: ${capLines.length} lines do not fit caption zone height ${captionRect.h}`);
    }

    let moving = 0;
    const motionIntervals: [number, number][] = [];
    const textRects: { id: string; rect: Rect }[] = [];
    const byId = new Map(scene.elements.map((e) => [e.id, e]));

    for (const el of scene.elements) {
      const where = `${scene.id}.${el.id}`;
      if (el.label) checkLearnerText(el.label, where, errors);
      if (el.valueLabel) checkLearnerText(el.valueLabel, where, errors);
      if (el.fontSize !== undefined && el.fontSize < MIN_FONT_PX) {
        errors.push(`${where}: fontSize ${el.fontSize} < ${MIN_FONT_PX}px minimum for phone daylight`);
      }
      // G7(d): every element — topic pill included — inside the safe zone.
      if (!inSafeZone(el.rect)) errors.push(`${where}: element escapes phone safe zone (clipped)`);
      if (el.labelRect && !inSafeZone(el.labelRect)) {
        errors.push(`${where}: labelRect escapes phone safe zone (clipped)`);
      }

      // --- claim binding for numbers on the element ---
      const claim = claimOf(el.claimId, where);
      const labelNumbers = el.label ? numbersInText(el.label) : [];
      const carriesNumber = el.value !== undefined || !!el.valueLabel || labelNumbers.length > 0;
      if (carriesNumber && !el.claimId) {
        errors.push(`${where}: element carries a number but has no claimId`);
      }
      if (claim) {
        if (el.value !== undefined && Math.abs(el.value - claim.value) > 0.005) {
          errors.push(`${where}: value ${el.value} does not match claim ${claim.claimId} (${claim.value})`);
        }
        if (el.valueLabel && el.valueLabel !== claim.valueLabel) {
          errors.push(`${where}: valueLabel "${el.valueLabel}" does not match claim ${claim.claimId} ("${claim.valueLabel}")`);
        }
        for (const n of labelNumbers) {
          if (Math.abs(n - claim.value) > 0.01) {
            errors.push(`${where}: label number ${n} does not match claim ${claim.claimId} (${claim.value}) ("${el.label}")`);
          }
        }
      }
      // Verdict c9ed5481 P9: the entity NAMED in the label must be the
      // claim's entity. A USD bar relabelled "EUR — euro" (claimId kept
      // USD) is rejected even though every number still matches.
      if (claim?.entity && el.label) {
        for (const named of entitiesInLabel(el.label)) {
          if (named !== claim.entity) {
            errors.push(`${where}: label names entity ${named} but claim ${claim.claimId} is entity ${claim.entity} (label-claim entity mismatch) ("${el.label}")`);
          }
        }
        // A bar must positively name its own entity — an unlabelled or
        // entity-free bar is how a swapped label hides.
        if (el.kind === "bar" && !entitiesInLabel(el.label).includes(claim.entity)) {
          errors.push(`${where}: bar label does not name its claim entity ${claim.entity} ("${el.label}")`);
        }
      }
      if (el.kind === "bar" && el.claimId && !claim?.entity) {
        errors.push(`${where}: bar claim ${el.claimId} declares no entity (entity gate cannot run)`);
      }
      // Backstop P9: entity is mandatory on bar/chip/hero claims — dropping
      // claim.entity and relabelling the bar EUR must not disarm the gate.
      if ((el.kind === "chip" || el.kind === "hero_number") && el.claimId && !claim?.entity) {
        errors.push(`${where}: ${el.kind} claim ${el.claimId} declares no entity (entity gate cannot run)`);
      }
      // Any label naming an entity must carry that entity's claimId.
      if (el.label) {
        for (const named of entitiesInLabel(el.label)) {
          if (!el.claimId) {
            errors.push(`${where}: label names entity ${named} but element has no claimId ("${el.label}")`);
          } else if (claim && claim.entity && claim.entity !== named) {
            // mismatch already reported above; keep one clear error per label
          } else if (claim && !claim.entity) {
            errors.push(`${where}: label names entity ${named} but claim ${el.claimId} declares no entity ("${el.label}")`);
          }
        }
      }

      if (el.kind === "bar") {
        if (!el.label || isGenericLabel(el.label)) errors.push(`${where}: bar without a real mechanism label`);
        if (el.value === undefined || !el.valueLabel) errors.push(`${where}: bar without a real value/valueLabel`);
        if (!el.claimId) errors.push(`${where}: bar without claimId`);
      }
      if (el.kind === "node" && (!el.label || el.label.trim().length < 4)) errors.push(`${where}: network node without a real label`);
      if (el.kind === "edge") {
        if (!el.label || el.label.trim().length < 4) errors.push(`${where}: network edge without a mechanism relation label`);
        if (!el.labelRect) errors.push(`${where}: edge without labelRect (label bbox must be explicit to gate overlap)`);
        else if (el.label) {
          const needed = estimateTextWidth(el.label, el.fontSize ?? 30) + 28;
          if (needed > el.labelRect.w) errors.push(`${where}: edge label "${el.label}" needs ~${Math.ceil(needed)}px > labelRect ${el.labelRect.w}px (clipped)`);
        }
      }
      // G7(d): single-line pills/chips/locks — text must fit the box.
      if (SINGLE_LINE_KINDS.has(el.kind)) {
        if (!el.label) errors.push(`${where}: ${el.kind} without text`);
        else {
          const needed = estimateTextWidth(el.label, el.fontSize ?? 34) + 36;
          if (needed > el.rect.w) errors.push(`${where}: ${el.kind} text "${el.label}" needs ~${Math.ceil(needed)}px > box ${el.rect.w}px (clipped)`);
        }
        if (rectsOverlap(el.rect, captionRect)) errors.push(`${where}: caption zone overlaps ${el.kind} (caption must never cover chips)`);
      }
      // Numeric chip must label a specific element with the SAME claim (G7c).
      if (el.kind === "chip" && labelNumbers.length > 0) {
        if (!el.forId) errors.push(`${where}: numeric chip without forId (which bar does it label?)`);
        else {
          const target = byId.get(el.forId);
          if (!target) errors.push(`${where}: chip forId "${el.forId}" not found in scene`);
          else if (target.claimId !== el.claimId) {
            errors.push(`${where}: chip claim ${el.claimId ?? "none"} does not match ${el.forId} claim ${target.claimId ?? "none"} (label-value mismatch)`);
          }
        }
      }
      if (el.kind === "node" && el.label) {
        const lines = wrapTextLines(el.label, el.fontSize ?? 34, el.rect.w - 28);
        if (lines.length > 2 || lines.length * ((el.fontSize ?? 34) + 8) > el.rect.h) {
          errors.push(`${where}: node label "${el.label}" overflows node box (clipped)`);
        }
      }
      if (el.kind === "text" && el.label) {
        const lines = wrapTextLines(el.label, el.fontSize ?? 36, el.rect.w);
        if (lines.length > 2 || lines.length * ((el.fontSize ?? 36) + 8) > el.rect.h + 8) {
          errors.push(`${where}: text "${el.label}" overflows its box (clipped)`);
        }
      }
      if (el.kind === "hero_number" && el.label) {
        if (estimateTextWidth(el.label, el.fontSize ?? 200) > el.rect.w) {
          errors.push(`${where}: hero number "${el.label}" overflows its box (clipped)`);
        }
      }

      // G7(a): a draining reserve must DRAIN — level falls over time, and the
      // resting level equals where the animation ends.
      if (el.animation?.type === "drain_beats") {
        const a = el.animation;
        if (!(a.toLevel < a.fromLevel)) {
          errors.push(`${where}: drain_beats goes ${a.fromLevel} -> ${a.toLevel}; reserve must drain down, not fill up (direction)`);
        }
        if (a.fromLevel < 0 || a.fromLevel > 1 || a.toLevel < 0 || a.toLevel > 1) {
          errors.push(`${where}: drain_beats levels out of [0,1]`);
        }
        if (el.level !== undefined && Math.abs(el.level - a.toLevel) > 0.01) {
          errors.push(`${where}: level ${el.level} != drain end level ${a.toLevel}`);
        }
      }

      if (TEXT_KINDS.has(el.kind) && el.label) textRects.push({ id: el.id, rect: el.rect });
      if (el.kind === "edge" && el.labelRect) textRects.push({ id: `${el.id}-label`, rect: el.labelRect });

      if (el.animation) {
        const a = el.animation;
        // Verdict c9ed5481 P1/P11: every timed animation must START inside
        // the scene and END by scene end. A grow_count ending after
        // durationSec leaves the chip mid-count at scene end (production
        // scene 1 read 55,98% instead of 56,70%).
        if ("start" in a && "end" in a) {
          if (!(a.start >= 0)) errors.push(`${where}: animation ${a.type} starts at ${a.start}s < 0`);
          if (!(a.end > a.start)) errors.push(`${where}: animation ${a.type} end ${a.end}s <= start ${a.start}s`);
          if (a.end > scene.durationSec + 1e-9) {
            errors.push(`${where}: animation ${a.type} ends at ${a.end}s > scene duration ${scene.durationSec}s (unfinished at scene end)`);
          }
          motionIntervals.push([Math.max(0, a.start), Math.min(scene.durationSec, a.end)]);
        } else if (a.type === "pulse_edge" || a.type === "float_glow") {
          if (!(a.speed > 0)) errors.push(`${where}: animation ${a.type} speed ${a.speed} <= 0 (no motion)`);
          else motionIntervals.push([0, scene.durationSec]);
        } else if (a.type === "light_loop") {
          if (!(a.periodSec > 0)) errors.push(`${where}: light_loop periodSec ${a.periodSec} <= 0`);
          else motionIntervals.push([0, scene.durationSec]);
        }
        if (a.type === "pulse_edge" && a.speed > 0) moving += 1;
        if (a.type === "slide_lock" && a.fromX !== a.toX) moving += 1;
        if (a.type === "drain_beats" && a.fromLevel !== a.toLevel && a.beats >= 2) moving += 1;
        if (a.type === "tilt_settle" && a.fromDeg !== a.toDeg) moving += 1;
        if (a.type === "grow_count" || a.type === "fade_rise" || a.type === "punch_in" || a.type === "light_loop" || a.type === "float_glow") moving += 1;
      }
    }

    // G7(b): bars in a scene share one px-per-value scale (within tolerance),
    // so width ratios equal value ratios; bigger value => wider bar.
    const bars = scene.elements.filter((e) => e.kind === "bar" && e.value !== undefined && e.value > 0);
    if (bars.length > 1) {
      const scales = bars.map((b) => b.rect.w / (b.value as number));
      const lo = Math.min(...scales), hi = Math.max(...scales);
      if (hi / lo > 1 + BAR_SCALE_TOLERANCE) {
        errors.push(`${scene.id}: bar widths not proportional to values (px-per-value ${scales.map((s) => s.toFixed(2)).join("/")} — width ratio must equal value ratio)`);
      }
      const sorted = [...bars].sort((a, b) => (b.value as number) - (a.value as number));
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i].rect.w > sorted[i - 1].rect.w) {
          errors.push(`${scene.id}: bar ${sorted[i].id} (value ${sorted[i].value}) wider than ${sorted[i - 1].id} (value ${sorted[i - 1].value}) — proportion inverted`);
        }
      }
    }

    // Text boxes never overlap each other (edge labels included).
    for (let i = 0; i < textRects.length; i++) {
      for (let j = i + 1; j < textRects.length; j++) {
        if (rectsOverlap(textRects[i].rect, textRects[j].rect)) {
          errors.push(`${scene.id}: text boxes ${textRects[i].id} and ${textRects[j].id} overlap`);
        }
      }
    }
    // G7(e) + chip-over-bar: learner text bbox must not cover a data element.
    // (A node's own label lives inside the node and is not a separate text box;
    // decorative coin/globe are not data elements.)
    const dataEls = scene.elements.filter((e) => DATA_KINDS.has(e.kind));
    for (const t of textRects) {
      for (const d of dataEls) {
        if (rectsOverlap(t.rect, d.rect)) {
          errors.push(`${scene.id}: text ${t.id} overlaps data element ${d.id} (${d.kind}) — labels/chips must not cover data`);
        }
      }
    }
    // Data-data overlap (bar over bar, chip under bar, node over node) and
    // any non-decorative element inside the caption/title zone: bbox pairs
    // the backstop injection showed passing (64d945e8 condition 4).
    const DECORATIVE = new Set(["globe", "coin", "edge", "track", "beam"]);
    const solid = scene.elements.filter((e) => !DECORATIVE.has(e.kind));
    for (let i = 0; i < solid.length; i++) {
      for (let j = i + 1; j < solid.length; j++) {
        if (rectsOverlap(solid[i].rect, solid[j].rect)) {
          errors.push(`${scene.id}: elements ${solid[i].id} (${solid[i].kind}) and ${solid[j].id} (${solid[j].kind}) overlap`);
        }
      }
      if (rectsOverlap(solid[i].rect, captionRect)) {
        errors.push(`${scene.id}: element ${solid[i].id} (${solid[i].kind}) overlaps caption zone`);
      }
      if (rectsOverlap(solid[i].rect, plan.zones.title)) {
        errors.push(`${scene.id}: element ${solid[i].id} (${solid[i].kind}) overlaps title zone`);
      }
    }
    if (moving === 0) errors.push(`${scene.id}: static scene — no mechanism motion`);
    // Freeze gate (verdict c9ed5481): motion coverage must leave no static
    // gap > MAX_FREEZE_SEC inside the scene, head and tail included.
    {
      const iv = motionIntervals.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
      let cursor = 0;
      for (const [a, b] of iv) {
        if (a - cursor > MAX_FREEZE_SEC + 1e-9) {
          errors.push(`${scene.id}: freeze ${(a - cursor).toFixed(2)}s from ${cursor.toFixed(2)}s to ${a.toFixed(2)}s > ${MAX_FREEZE_SEC}s max static gap`);
        }
        cursor = Math.max(cursor, b);
      }
      if (scene.durationSec - cursor > MAX_FREEZE_SEC + 1e-9) {
        errors.push(`${scene.id}: freeze ${(scene.durationSec - cursor).toFixed(2)}s at scene tail (${cursor.toFixed(2)}s..${scene.durationSec}s) > ${MAX_FREEZE_SEC}s max static gap`);
      }
    }
  }
  return errors;
}
