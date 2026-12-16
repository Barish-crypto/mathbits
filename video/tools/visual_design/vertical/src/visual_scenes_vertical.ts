// Vertical 9:16 quality-upgrade scenes for the MathBits TS exporter.
//
// Round 2 per Abigail's verdict on the 16:9 frames ("tạm tạm thôi"): true
// vertical canvas, a punchy 56,70% hook in the first 3 seconds, depth /
// light / subtle texture, topic-shaped drawn objects (coin, globe, reserve
// vault), rhythmic storytelling motion, bigger type, emotional high-contrast
// color for a phone screen in daylight.
//
// Contract unchanged: the exporter consumes ONLY a validated DesignPlan.
// validateDesignPlan() additionally enforces the 9:16 canvas, phone safe
// zones and a minimum rendered font size, on top of the round-1 gates
// (no planning labels, no generic A/B, no unlabeled bars/nodes/edges,
// caption never overlaps chips, chip text never clips, no static scenes).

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
  | "bar" | "node" | "edge" | "chip" | "text" | "track" | "knob" | "beam"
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
  fromId?: string;
  toId?: string;
  level?: number;
  animation?: Animation;
};

export type VisualScene = {
  id: string;
  durationSec: number;
  title: string;
  caption: string;
  elements: VisualElement[];
};

export type DesignPlan = {
  topic: string;
  canvas: { w: number; h: number };
  zones: { title: Rect; stage: Rect; caption: Rect };
  scenes: VisualScene[];
};

// True vertical 9:16. Safe margins keep type clear of phone UI chrome:
// nothing textual in the top 70px or bottom 150px.
export const CANVAS = { w: 1080, h: 1920 };
export const ZONES = {
  title: { x: 72, y: 84, w: 936, h: 216 },
  stage: { x: 72, y: 330, w: 936, h: 1120 },
  caption: { x: 72, y: 1490, w: 936, h: 264 },
};
export const MIN_FONT_PX = 30; // readable on a phone in daylight at 1080 wide

// ---------------------------------------------------------------------------
// Scene 1 — hook (0-3s): 56,70% lands like a visual punch, then the labeled
// proportional bars count up in rhythm underneath it.
// ---------------------------------------------------------------------------
export function sceneHookSharesVertical(): VisualScene {
  const scalePxPerPercent = 14.6; // USD bar = 828px, strictly proportional
  const rows = [
    { id: "usd", label: "USD — đô la Mỹ", value: 56.7, valueLabel: "56,70%", color: "#ffb62e", y: 1010 },
    { id: "eur", label: "EUR — euro", value: 20.6, valueLabel: "20,60%", color: "#38b6ff", y: 1190 },
    { id: "rest", label: "Các đồng tiền còn lại", value: 22.7, valueLabel: "22,70%", color: "#a7b4cc", y: 1370 },
  ];
  const elements: VisualElement[] = [
    {
      id: "globe", kind: "globe", label: "Dự trữ toàn cầu",
      rect: { x: 690, y: 330, w: 330, h: 330 }, color: "#2e6fd8",
      animation: { type: "float_glow", speed: 0.5 },
    },
    {
      id: "coin-hero", kind: "coin", label: "USD",
      rect: { x: 96, y: 352, w: 190, h: 190 }, color: "#ffb62e",
      animation: { type: "punch_in", start: 0.05, end: 0.55 },
    },
    {
      id: "hero-number", kind: "hero_number", role: "hero", label: "56,70%",
      value: 56.7, valueLabel: "56,70%",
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
      id: `label-${r.id}`, kind: "text", role: "mechanism_label", label: r.label,
      rect: { x: 96, y: r.y - 52, w: 640, h: 44 }, fontSize: 36, color: "#ffffff",
      animation: { type: "fade_rise", start: 1.0 + i * 0.35, end: 1.5 + i * 0.35 },
    });
    elements.push({
      id: `bar-${r.id}`, kind: "bar", label: r.label, value: r.value, valueLabel: r.valueLabel,
      rect: { x: 96, y: r.y, w: barW, h: 62 }, color: r.color, fontSize: 34,
      animation: { type: "grow_count", start: 1.05 + i * 0.35, end: 2.55 + i * 0.12 },
    });
    elements.push({
      id: `chip-${r.id}`, kind: "chip", role: "chip", label: r.valueLabel,
      rect: { x: Math.min(96 + barW + 18, 1080 - 72 - 190), y: r.y + 4, w: 190, h: 54 },
      fontSize: 34, color: r.color,
      animation: { type: "grow_count", start: 1.05 + i * 0.35, end: 2.55 + i * 0.12 },
    });
  }
  return {
    id: "cofer-hook-vertical",
    durationSec: 3,
    title: "Hơn nửa dự trữ thế giới\nchỉ nằm trong USD",
    caption: "Cứ 100 đơn vị dự trữ toàn cầu, gần 57 là USD. Euro chỉ hơn 20 — vì sao khoảng cách lớn đến vậy?",
    elements,
  };
}

// ---------------------------------------------------------------------------
// Scene 2 — lock-in network as a vertical loop around a globe; nodes light
// up one after another so the eye follows the reinforcing cycle.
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
      id: "globe-center", kind: "globe", label: "Vòng khóa USD",
      rect: { x: cx - 150, y: cy - 150, w: 300, h: 300 }, color: "#2e6fd8",
      animation: { type: "float_glow", speed: 0.4 },
    },
    {
      id: "coin-center", kind: "coin", label: "USD",
      rect: { x: cx - 62, y: cy - 62, w: 124, h: 124 }, color: "#ffb62e",
      animation: { type: "float_glow", speed: 0.7 },
    },
  ];
  for (const [i, e] of edges.entries()) {
    const a = byId.get(e.fromId)!;
    const b = byId.get(e.toId)!;
    elements.push({
      id: `edge-${i}`, kind: "edge", label: e.label, fromId: e.fromId, toId: e.toId,
      rect: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) },
      fontSize: 30, color: "#7fa8e0",
      animation: { type: "pulse_edge", speed: 0.32 + i * 0.04 },
    });
  }
  for (const [i, n] of nodes.entries()) {
    elements.push({
      id: n.id, kind: "node", role: "mechanism_label", label: n.label,
      rect: { x: n.x - 160, y: n.y - 58, w: 320, h: 116 },
      fontSize: 34, color: n.id === "reserve" ? "#ffb62e" : "#33507e",
      animation: { type: "light_loop", order: i, periodSec: 3 },
    });
  }
  return {
    id: "cofer-lockin-vertical",
    durationSec: 3,
    title: "Càng nhiều người dùng USD,\ncàng khó rời bỏ",
    caption: "Dự trữ, thanh toán và nợ cùng khóa vào một đồng tiền. Mỗi vòng lặp làm vòng sau chắc hơn.",
    elements,
  };
}

// ---------------------------------------------------------------------------
// Scene 3 — sliding peg over a reserve vault that drains in caption beats:
// holding the rate still visibly costs reserves, coin by coin.
// ---------------------------------------------------------------------------
export function sceneSlidingPegVertical(): VisualScene {
  const elements: VisualElement[] = [
    {
      id: "beam", kind: "beam", label: "Cân tỷ giá",
      rect: { x: 150, y: 470, w: 780, h: 20 }, color: "#ffffff",
      animation: { type: "tilt_settle", start: 0.2, end: 2.9, fromDeg: -6, toDeg: 0 },
    },
    {
      id: "pan-usd", kind: "chip", role: "chip", label: "USD",
      rect: { x: 120, y: 540, w: 170, h: 64 }, fontSize: 36, color: "#ffb62e",
      animation: { type: "fade_rise", start: 0.1, end: 0.7 },
    },
    {
      id: "pan-local", kind: "chip", role: "chip", label: "Đồng nội tệ",
      rect: { x: 700, y: 540, w: 290, h: 64 }, fontSize: 36, color: "#38b6ff",
      animation: { type: "fade_rise", start: 0.1, end: 0.7 },
    },
    {
      id: "track-label", kind: "text", role: "mechanism_label", label: "Thang tỷ giá mục tiêu",
      rect: { x: 120, y: 668, w: 620, h: 48 }, fontSize: 38, color: "#ffffff",
    },
    {
      id: "track", kind: "track", label: "Thang tỷ giá mục tiêu",
      rect: { x: 120, y: 770, w: 840, h: 18 }, color: "#42557a",
    },
    {
      id: "knob", kind: "knob", label: "Tỷ giá hiện tại",
      rect: { x: 512, y: 740, w: 56, h: 78 }, color: "#ffb62e", fontSize: 30,
      animation: { type: "slide_lock", start: 0.3, end: 2.9, fromX: 850, toX: 512 },
    },
    {
      id: "lock", kind: "lock", role: "mechanism_label", label: "Khóa tỷ giá",
      rect: { x: 400, y: 852, w: 280, h: 62 }, fontSize: 34, color: "#4be38a",
      animation: { type: "fade_rise", start: 2.4, end: 2.95 },
    },
    {
      id: "vault-label", kind: "text", role: "mechanism_label", label: "Két dự trữ ngoại hối",
      rect: { x: 120, y: 980, w: 640, h: 48 }, fontSize: 38, color: "#ffffff",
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
    caption: "Muốn tỷ giá không đổi, ngân hàng trung ương phải bán dự trữ mỗi khi thị trường đẩy giá đi.",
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
    scenes: [sceneHookSharesVertical(), sceneLockInNetworkVertical(), sceneSlidingPegVertical()],
  };
}

// ---------------------------------------------------------------------------
// Validator — round-1 gates + vertical gates (aspect, safe zones, min type).
// ---------------------------------------------------------------------------
const PLANNING_MARKERS = [
  "visual_intent", "receipt", "planning", "mô phỏng & sơ đồ cơ chế",
  "nguyên lý vận hành", "sơ đồ cơ chế", "key:", "footer", "planning pill",
];
const PLANNING_PATTERNS = [/\bcảnh\s*\d+\s*\|/i, /^\s*cảnh\s*\d+\s*$/i, /^\s*key\s*$/i];
const GENERIC_LABEL = /^(a|b|a\/b|b\/a|option\s*[ab]|phương án\s*[ab])$/i;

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

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

function checkLearnerText(text: string, where: string, errors: string[]): void {
  const lower = text.toLowerCase();
  for (const marker of PLANNING_MARKERS) {
    if (lower.includes(marker)) {
      errors.push(`${where}: planning text "${marker}" must never render ("${text}")`);
    }
  }
  for (const pattern of PLANNING_PATTERNS) {
    if (pattern.test(text)) errors.push(`${where}: planning scene label must never render ("${text}")`);
  }
  if (GENERIC_LABEL.test(text.trim())) {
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
  for (const scene of plan.scenes) {
    checkLearnerText(scene.title, `${scene.id}.title`, errors);
    checkLearnerText(scene.caption, `${scene.id}.caption`, errors);
    let moving = 0;
    const textRects: { id: string; rect: Rect }[] = [];
    for (const el of scene.elements) {
      const where = `${scene.id}.${el.id}`;
      if (el.label) checkLearnerText(el.label, where, errors);
      if (el.valueLabel) checkLearnerText(el.valueLabel, where, errors);
      if (el.fontSize !== undefined && el.fontSize < MIN_FONT_PX) {
        errors.push(`${where}: fontSize ${el.fontSize} < ${MIN_FONT_PX}px minimum for phone daylight`);
      }
      if (el.rect.x < 48 || el.rect.y < 70 || el.rect.x + el.rect.w > w - 48 || el.rect.y + el.rect.h > h - 140) {
        errors.push(`${where}: element escapes phone safe zone`);
      }
      if (el.kind === "bar") {
        if (!el.label || GENERIC_LABEL.test(el.label.trim())) errors.push(`${where}: bar without a real mechanism label`);
        if (el.value === undefined || !el.valueLabel) errors.push(`${where}: bar without a real value/valueLabel`);
      }
      if (el.kind === "node" && (!el.label || el.label.trim().length < 4)) errors.push(`${where}: network node without a real label`);
      if (el.kind === "edge" && (!el.label || el.label.trim().length < 4)) errors.push(`${where}: network edge without a mechanism relation label`);
      if (el.kind === "chip") {
        if (!el.label) errors.push(`${where}: chip without text`);
        else {
          const needed = estimateTextWidth(el.label, el.fontSize ?? 34) + 36;
          if (needed > el.rect.w) errors.push(`${where}: chip text "${el.label}" needs ~${Math.ceil(needed)}px > box ${el.rect.w}px (clipped)`);
        }
        if (rectsOverlap(el.rect, captionRect)) errors.push(`${where}: caption zone overlaps chip (caption must never cover chips)`);
      }
      if (el.kind === "node" && el.label) {
        const needed = estimateTextWidth(el.label, el.fontSize ?? 34) + 32;
        if (needed > el.rect.w * 2) errors.push(`${where}: node label "${el.label}" overflows node box`);
      }
      if ((el.kind === "text" || el.kind === "chip" || el.kind === "hero_number") && el.label) {
        textRects.push({ id: el.id, rect: el.rect });
      }
      if (el.animation) {
        const a = el.animation;
        if (a.type === "pulse_edge" && a.speed > 0) moving += 1;
        if (a.type === "slide_lock" && a.fromX !== a.toX) moving += 1;
        if (a.type === "drain_beats" && a.fromLevel !== a.toLevel && a.beats >= 2) moving += 1;
        if (a.type === "tilt_settle" && a.fromDeg !== a.toDeg) moving += 1;
        if (a.type === "grow_count" || a.type === "fade_rise" || a.type === "punch_in" || a.type === "light_loop" || a.type === "float_glow") moving += 1;
      }
    }
    for (let i = 0; i < textRects.length; i++) {
      for (let j = i + 1; j < textRects.length; j++) {
        if (rectsOverlap(textRects[i].rect, textRects[j].rect)) {
          errors.push(`${scene.id}: text boxes ${textRects[i].id} and ${textRects[j].id} overlap`);
        }
      }
    }
    if (moving === 0) errors.push(`${scene.id}: static scene — no mechanism motion`);
  }
  return errors;
}
