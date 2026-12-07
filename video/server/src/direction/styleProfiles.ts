/**
 * M30.1 lighting / colour / visual-style profiles (A7).
 *
 * One StyleProfile is chosen per reel and applied to EVERY shot (consistency);
 * only the grade intensity varies per narrative purpose. The grade is a plain
 * FFmpeg filter chain (eq, curves, colortemperature, vignette, noise) applied
 * before subtitle burn-in, so values stay restrained to keep white captions readable.
 */
import type {
  CreativeBrief,
  GetStyleProfile,
  GradeFilter,
  LightingProfileId,
  NarrativePurpose,
  PickStyleForBrief,
  StyleProfile,
} from "./types.js";

export const PROFILES: Record<LightingProfileId, StyleProfile> = {
  natural_daylight: {
    id: "natural_daylight",
    label: "Natural daylight",
    exposure: 0.02,
    contrast: 1.04,
    saturation: 1.06,
    colorTemperatureK: 6200,
    highlights: -0.1,
    shadows: 0.05,
    vignette: 0.1,
    grain: 0.05,
    palette: ["clean daylight", "soft whites", "fresh greens", "sky blue"],
    atmosphere: "airy, bright, everyday",
  },
  golden_hour: {
    id: "golden_hour",
    label: "Golden hour",
    exposure: 0.02,
    contrast: 1.06,
    saturation: 1.08,
    colorTemperatureK: 4700,
    highlights: -0.15,
    shadows: 0.1,
    vignette: 0.2,
    grain: 0.1,
    palette: ["amber", "honey", "warm skin tones", "peach sky"],
    atmosphere: "low warm sun, gentle flare, nostalgic",
  },
  blue_hour: {
    id: "blue_hour",
    label: "Blue hour",
    exposure: -0.04,
    contrast: 1.06,
    saturation: 0.92,
    colorTemperatureK: 8800,
    highlights: -0.2,
    shadows: 0.05,
    vignette: 0.3,
    grain: 0.12,
    palette: ["deep teal", "indigo", "cool shadows", "warm window light"],
    atmosphere: "quiet dusk, city lights, calm night",
  },
  studio: {
    id: "studio",
    label: "Clean studio",
    exposure: 0.01,
    contrast: 1.08,
    saturation: 1.0,
    colorTemperatureK: 6500,
    highlights: -0.05,
    shadows: 0,
    vignette: 0.08,
    grain: 0,
    palette: ["neutral grey", "clean white", "crisp desk tones"],
    atmosphere: "even key light, tidy, professional",
  },
  soft_cinematic: {
    id: "soft_cinematic",
    label: "Soft cinematic",
    exposure: 0,
    contrast: 0.96,
    saturation: 0.9,
    colorTemperatureK: 6000,
    highlights: -0.25,
    shadows: 0.2,
    vignette: 0.25,
    grain: 0.15,
    palette: ["muted pastel", "soft teal", "warm skin", "faded blacks"],
    atmosphere: "diffused window light, intimate, reflective",
  },
  high_contrast: {
    id: "high_contrast",
    label: "High contrast",
    exposure: -0.01,
    contrast: 1.2,
    saturation: 1.05,
    colorTemperatureK: 6800,
    highlights: 0.05,
    shadows: -0.25,
    vignette: 0.2,
    grain: 0.08,
    palette: ["deep blacks", "bright whites", "punchy accent"],
    atmosphere: "hard key light, urgency, pressure",
  },
  low_key: {
    id: "low_key",
    label: "Low key",
    exposure: -0.06,
    contrast: 1.15,
    saturation: 0.85,
    colorTemperatureK: 7200,
    highlights: -0.1,
    shadows: -0.3,
    vignette: 0.45,
    grain: 0.18,
    palette: ["charcoal", "steel blue", "single warm practical"],
    atmosphere: "dark room, pools of light, mystery",
  },
  dramatic_backlight: {
    id: "dramatic_backlight",
    label: "Dramatic backlight",
    exposure: -0.03,
    contrast: 1.14,
    saturation: 0.95,
    colorTemperatureK: 5200,
    highlights: 0.1,
    shadows: -0.2,
    vignette: 0.35,
    grain: 0.12,
    palette: ["silhouette black", "glowing amber edge", "haze"],
    atmosphere: "strong backlight, silhouettes, haze",
  },
  rim_light: {
    id: "rim_light",
    label: "Rim light",
    exposure: -0.03,
    contrast: 1.12,
    saturation: 0.95,
    colorTemperatureK: 7000,
    highlights: 0.05,
    shadows: -0.2,
    vignette: 0.3,
    grain: 0.08,
    palette: ["dark backdrop", "cool edge light", "sculpted subject"],
    atmosphere: "subject separated by a thin edge light",
  },
  atmospheric: {
    id: "atmospheric",
    label: "Atmospheric",
    exposure: 0.01,
    contrast: 0.9,
    saturation: 0.85,
    colorTemperatureK: 7400,
    highlights: -0.2,
    shadows: 0.25,
    vignette: 0.3,
    grain: 0.2,
    palette: ["mist grey", "desaturated teal", "soft bloom"],
    atmosphere: "fog, rain, volumetric haze",
  },
  product: {
    id: "product",
    label: "Product clean",
    exposure: 0.03,
    contrast: 1.1,
    saturation: 1.08,
    colorTemperatureK: 6500,
    highlights: -0.05,
    shadows: 0.05,
    vignette: 0.05,
    grain: 0,
    palette: ["seamless white", "brand accent", "glossy highlights"],
    atmosphere: "softbox key, clean surfaces, crisp detail",
  },
  documentary: {
    id: "documentary",
    label: "Documentary natural",
    exposure: 0,
    contrast: 1.02,
    saturation: 0.95,
    colorTemperatureK: 6300,
    highlights: -0.1,
    shadows: 0.05,
    vignette: 0.12,
    grain: 0.1,
    palette: ["true-to-life", "muted neutrals", "available light"],
    atmosphere: "observational, honest, available light",
  },
};

export const LIGHTING_PROFILE_IDS = Object.keys(PROFILES) as LightingProfileId[];

function cloneProfile(p: StyleProfile): StyleProfile {
  return { ...p, palette: [...p.palette] };
}

export const getStyleProfile: GetStyleProfile = (id) => {
  const p = PROFILES[id];
  if (!p) throw new Error(`Unknown lighting profile: ${String(id)}`);
  return cloneProfile(p);
};

// ───────────────────────── Grade filter ─────────────────────────

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function fmt(n: number): string {
  const s = n.toFixed(3).replace(/\.?0+$/, "");
  return s === "-0" ? "0" : s;
}

/** Temperatures within this distance of 6500K are treated as neutral (no colortemperature filter). */
const NEUTRAL_TEMP_TOLERANCE_K = 150;
const COLORTEMP_MIX = 0.5;
/** Curve offsets at full intensity for highlights/shadows = ±1. */
const CURVE_MID_RANGE = 0.06;
const CURVE_END_RANGE = 0.03;
const VIGNETTE_MAX_ANGLE = Math.PI / 3;
const GRAIN_MAX_STRENGTH = 12;

export const gradeFilter: GradeFilter = (profile, opts) => {
  const i = clamp(opts?.intensity ?? 1, 0, 1);
  if (i <= 0) return "";
  const parts: string[] = [];

  const brightness = clamp(profile.exposure, -0.2, 0.2) * i;
  const contrast = 1 + (clamp(profile.contrast, 0.7, 1.5) - 1) * i;
  const saturation = 1 + (clamp(profile.saturation, 0, 2) - 1) * i;
  if (Math.abs(brightness) >= 0.001 || Math.abs(contrast - 1) >= 0.001 || Math.abs(saturation - 1) >= 0.001) {
    parts.push(`eq=brightness=${fmt(brightness)}:contrast=${fmt(contrast)}:saturation=${fmt(saturation)}`);
  }

  // curves/colortemperature run in RGB; keeping them adjacent costs a single YUV↔RGB round trip.
  let rgbStages = 0;
  const h = clamp(profile.highlights, -1, 1) * i;
  const s = clamp(profile.shadows, -1, 1) * i;
  if (Math.abs(h) >= 0.01 || Math.abs(s) >= 0.01) {
    rgbStages++;
    const black = Math.max(0, s) * CURVE_END_RANGE;
    const white = 1 + Math.min(0, h) * CURVE_END_RANGE;
    const lo = clamp(0.25 + s * CURVE_MID_RANGE, black + 0.01, 0.5);
    const hi = clamp(0.75 + h * CURVE_MID_RANGE, 0.5, white - 0.01);
    parts.push(`curves=master='0/${fmt(black)} 0.25/${fmt(lo)} 0.75/${fmt(hi)} 1/${fmt(white)}'`);
  }

  const kelvin = Math.round(6500 + (clamp(profile.colorTemperatureK, 2500, 10000) - 6500) * i);
  if (Math.abs(kelvin - 6500) > NEUTRAL_TEMP_TOLERANCE_K) {
    rgbStages++;
    parts.push(`colortemperature=temperature=${kelvin}:mix=${fmt(COLORTEMP_MIX)}`);
  }

  const angle = clamp(profile.vignette, 0, 1) * i * VIGNETTE_MAX_ANGLE;
  const grain = Math.round(clamp(profile.grain, 0, 1) * i * GRAIN_MAX_STRENGTH);
  // vignette/noise on planar RGB process 3 full planes (~2x slower than yuv420p).
  if (rgbStages > 0 && (angle >= 0.02 || grain > 0)) parts.push("format=yuv420p");
  if (angle >= 0.02) parts.push(`vignette=angle=${fmt(angle)}:dither=0`);

  if (grain > 0) parts.push(`noise=alls=${grain}:allf=t`);

  return parts.join(",");
};

// ───────────────────────── Brief → style rules ─────────────────────────

export interface StyleRule {
  id: string;
  profile: LightingProfileId;
  /** Matched diacritic-insensitively as whole words/phrases (VI folded + EN). */
  keywords: string[];
  /** Ambiguous Vietnamese words matched only WITH diacritics (e.g. "đêm" vs "đem", "não" vs "nào"). */
  exactVi?: string[];
}

/** Ordered: first matching rule wins within a source. */
export const STYLE_RULES: StyleRule[] = [
  {
    id: "product_tool",
    profile: "product",
    keywords: ["product", "products", "tool", "tools", "app", "apps", "gadget", "software", "unboxing", "san pham", "ung dung", "cong cu", "dien thoai", "phan mem"],
  },
  {
    id: "dramatic_mystery",
    profile: "low_key",
    keywords: ["dramatic", "mystery", "mysterious", "thriller", "noir", "horror", "secret", "bi an", "kinh di", "bi mat", "am muu"],
  },
  {
    id: "work_pressure",
    profile: "high_contrast",
    keywords: ["deadline", "deadlines", "overtime", "pressure", "burnout", "chay deadline", "ap luc", "tang ca", "kiet suc"],
  },
  {
    id: "sleep_night",
    profile: "blue_hour",
    keywords: ["sleep", "sleeping", "insomnia", "night", "nights", "evening", "midnight", "bedtime", "late night", "mat ngu", "giac ngu", "di ngu", "ngu ngon", "thuc khuya", "khuya", "ban dem", "nua dem", "dem khuya", "buoi toi"],
    exactVi: ["đêm", "ngủ"],
  },
  {
    id: "emotion_brain",
    profile: "soft_cinematic",
    keywords: ["emotion", "emotions", "emotional", "anxiety", "anxious", "brain", "overthink", "overthinking", "mood", "stress", "lonely", "mental", "feelings", "cam xuc", "lo au", "lo lang", "cang thang", "co don", "tam ly", "nao bo", "bo nao", "nao ban", "bo cuoc", "suy nghi"],
    exactVi: ["não", "buồn"],
  },
  {
    id: "work_office",
    profile: "studio",
    keywords: ["work", "job", "jobs", "interview", "meeting", "meetings", "office", "boss", "career", "resume", "inbox", "email", "phong van", "cuoc hop", "hop zoom", "van phong", "cong viec", "viec lam", "di lam", "dong nghiep", "sep", "fresher"],
    exactVi: ["họp"],
  },
  {
    id: "relationships",
    profile: "golden_hour",
    keywords: ["relationship", "relationships", "friend", "friends", "friendship", "family", "love", "crush", "couple", "dating", "ban be", "gia dinh", "nguoi yeu", "quan he", "tin nhan", "loi moi", "tinh ban", "tinh yeu"],
    exactVi: ["mẹ", "bố", "bạn thân"],
  },
  {
    id: "spending_cafe",
    profile: "natural_daylight",
    keywords: ["cafe", "coffee", "spending", "shopping", "takeaway", "ca phe", "tra sua", "mang di", "chi tieu", "mua sam", "mua do"],
    exactVi: ["đắt", "mua"],
  },
  {
    id: "money_finance",
    profile: "documentary",
    keywords: ["money", "salary", "budget", "finance", "finances", "saving", "savings", "invest", "investing", "bank", "debt", "tien tui", "tiet kiem", "chia luong", "tang luong", "nhan luong", "dau tu", "ngan hang", "no nan"],
    exactVi: ["tiền", "lương"],
  },
  {
    id: "news_facts",
    profile: "documentary",
    keywords: ["news", "history", "facts", "data", "statistics", "report", "documentary", "tin tuc", "lich su", "su that", "thong ke"],
  },
  {
    id: "weather_haze",
    profile: "atmospheric",
    keywords: ["fog", "foggy", "rain", "rainy", "mist", "haze", "storm", "suong mu", "troi mua"],
    exactVi: ["mưa"],
  },
  {
    id: "silhouette",
    profile: "dramatic_backlight",
    keywords: ["silhouette", "backlight", "backlit", "nguoc sang"],
  },
  {
    id: "portrait_rim",
    profile: "rim_light",
    keywords: ["portrait", "rim light", "chan dung"],
  },
  {
    id: "bright_playful",
    profile: "natural_daylight",
    keywords: ["bright", "playful", "sunny", "cheerful", "tuoi sang", "vui ve"],
  },
];

export const XAM_BRAND_ID = "xam-nhung-co-tam";
export const DEFAULT_PROFILE_ID: LightingProfileId = "natural_daylight";

/** lowercase, strip Vietnamese diacritics (đ→d), non-alphanumerics → single spaces, padded. */
export function foldText(text: string): string {
  const folded = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return ` ${folded} `;
}

function exactText(text: string): string {
  const t = text.toLowerCase().normalize("NFC").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return ` ${t} `;
}

function matchRule(text: string): StyleRule | undefined {
  if (!text.trim()) return undefined;
  const folded = foldText(text);
  const exact = exactText(text);
  return STYLE_RULES.find(
    (r) =>
      r.keywords.some((k) => folded.includes(foldText(k))) ||
      (r.exactVi ?? []).some((k) => exact.includes(` ${k.normalize("NFC")} `)),
  );
}

function explicitProfileIn(styleHint: string): LightingProfileId | undefined {
  const folded = foldText(styleHint.replace(/_/g, " "));
  return LIGHTING_PROFILE_IDS.find((id) => folded.includes(` ${id.replace(/_/g, " ")} `));
}

export interface StylePick {
  profile: StyleProfile;
  ruleId: string;
  source: "styleHint_explicit" | "topic" | "nicheId" | "styleHint" | "brand_default" | "default";
}

/** Brand default: natural daylight nudged warmer and brighter ("bright playful, warm contrast"). */
function xamBrandDaylight(): StyleProfile {
  const base = getStyleProfile("natural_daylight");
  return {
    ...base,
    label: "Natural daylight (warm, bright — Xàm nhưng có tâm)",
    exposure: 0.03,
    contrast: 1.06,
    saturation: 1.1,
    colorTemperatureK: 5600,
    palette: ["warm daylight", "sunlit whites", "playful pops of colour", "soft peach"],
    atmosphere: "bright, playful, warm everyday light",
  };
}

/** Like pickStyleForBrief but also reports which rule decided (logged as evidence). */
export function explainStylePick(brief: Pick<CreativeBrief, "topic" | "styleHint" | "brandId" | "nicheId">): StylePick {
  const hint = brief.styleHint ?? "";
  const explicit = hint ? explicitProfileIn(hint) : undefined;
  if (explicit) return { profile: getStyleProfile(explicit), ruleId: `explicit:${explicit}`, source: "styleHint_explicit" };

  const sources: Array<[StylePick["source"], string]> = [
    ["topic", brief.topic ?? ""],
    ["nicheId", (brief.nicheId ?? "").replace(/[-_]/g, " ")],
    ["styleHint", hint],
  ];
  const isXam = brief.brandId === XAM_BRAND_ID;
  for (const [source, text] of sources) {
    const rule = matchRule(text);
    if (!rule) continue;
    const profile = isXam && rule.profile === "natural_daylight" ? xamBrandDaylight() : getStyleProfile(rule.profile);
    return { profile, ruleId: rule.id, source };
  }
  if (isXam) return { profile: xamBrandDaylight(), ruleId: "brand:xam-nhung-co-tam", source: "brand_default" };
  return { profile: getStyleProfile(DEFAULT_PROFILE_ID), ruleId: "default", source: "default" };
}

export const pickStyleForBrief: PickStyleForBrief = (brief) => explainStylePick(brief).profile;

// ───────────────────────── Per-shot consistency ─────────────────────────

export const SHOT_GRADE_INTENSITY: Record<NarrativePurpose, number> = {
  hook: 1.0,
  context: 0.85,
  problem: 0.9,
  explanation: 0.85,
  example: 0.85,
  evidence: 0.85,
  emphasis: 0.9,
  transition: 0.85,
  payoff: 1.0,
  cta: 0.9,
};

/** Same profile for every shot; only intensity varies slightly by purpose. */
export function shotGradeIntensity(purpose: NarrativePurpose): number {
  return SHOT_GRADE_INTENSITY[purpose] ?? 0.9;
}

/** Deliberate narrative turns where a style shift is allowed (silly → sincere payoff). */
export const ALLOWED_STYLE_TRANSITIONS: ReadonlyArray<readonly [NarrativePurpose, NarrativePurpose]> = [
  ["problem", "payoff"],
];

export function allowStyleTransition(prev: NarrativePurpose, next: NarrativePurpose): boolean {
  return ALLOWED_STYLE_TRANSITIONS.some(([a, b]) => a === prev && b === next);
}

/** Coefficient of variation at or above this counts as fully inconsistent. */
export const CONSISTENCY_MAX_CV = 0.5;

function coefficientOfVariation(values: number[]): number {
  const xs = values.filter((v) => Number.isFinite(v));
  if (xs.length < 2) return 0;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const variance = xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length;
  const std = Math.sqrt(variance);
  if (Math.abs(mean) < 1e-9) return std > 0 ? Infinity : 0;
  return std / Math.abs(mean);
}

/**
 * 0..1 (1 = consistent) from per-shot mean luma and saturation.
 * Each channel: 1 − min(1, CV / CONSISTENCY_MAX_CV); luma weighted 0.6, saturation 0.4.
 */
export function styleConsistencyScore(lumaMeans: number[], satMeans: number[]): number {
  const part = (xs: number[]) => 1 - Math.min(1, coefficientOfVariation(xs) / CONSISTENCY_MAX_CV);
  return Math.round((0.6 * part(lumaMeans) + 0.4 * part(satMeans)) * 1000) / 1000;
}
