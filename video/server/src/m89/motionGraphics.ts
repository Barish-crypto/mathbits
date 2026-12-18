/**
 * M8.9 — Domain-Aware FFmpeg Motion Graphics Builder
 *
 * Generates rich, animated, broadcast-grade FFmpeg filtergraphs for 9:16, 16:9, and 1:1
 * educational videos using native FFmpeg `gradients`, `drawbox`, `drawtext`, and `fade`
 * with Windows Segoe UI / Consolas fonts (zero external npm dependencies).
 *
 * Domain-specific centerpieces live in pluggable modules under `./renderers/`.
 * Supports full Vietnamese localization (default `vi`) and UTF-8 `textfile=` rendering
 * so Vietnamese diacritics and punctuation render cleanly without filtergraph escaping issues.
 */
import fs from "node:fs";
import path from "node:path";
import { isAstronomyOrbitalTopic, isChemistryOrbitalTopic } from "../m85/unitsAndValidation.js";
import type { M87ComposedExperience, M87ComposedScene } from "../m87/types.js";
import type { SceneSimulationSnapshot } from "./sceneSimulationStates.js";
import type { SceneEyePath } from "./types.js";
import {
  DOMAIN_CENTERPIECE_RENDERERS,
  renderDomainCenterpiece,
  resolveDomainCenterpieceRenderer,
  type StageRect,
} from "./renderers/index.js";
import { buildP1CreativeFiltersDetailed } from "./p1CreativeFilters.js";
import {
  DEFAULT_M89_VIDEO_LOCALE,
  formatHeaderPillText,
  getCenterpieceStrings,
  getSceneEditorialCue,
  localizeMetricLabel,
  localizeMetricValue,
  localizeSceneContent,
  localizeTopicTitle,
  expandCaptionCuesToKaraoke,
  resolveDomainBadgeLabel,
  type M89VideoLocale,
  type VisualDomainBadgeKey,
} from "./videoLocalization.js";

export { DOMAIN_CENTERPIECE_RENDERERS, resolveDomainCenterpieceRenderer };

/**
 * M31 TikTok 9:16 portrait safe-zone ratios:
 *  - Bottom 20% (y >= 0.80*H) reserved for TikTok caption/audio overlay
 *  - Right ~10% (x >= 0.90*W) in lower half reserved for TikTok engagement buttons
 */
export const TIKTOK_PORTRAIT_SAFE_ZONE = {
  topMinYRatio: 0.04,
  bottomSafeMaxYRatio: 0.80,
  rightSafeMaxXRatio: 0.905,
  leftMarginRatio: 0.055,
} as const;

export type VisualDomainKind =
  | "algorithms"
  | "mathematics"
  | "physics"
  | "cryptography"
  | "ai"
  | "biology"
  | "economics";

export interface DomainTheme {
  kind: VisualDomainKind;
  badgeKey: VisualDomainBadgeKey;
  badge: string;
  gradStart: string;
  gradEnd: string;
  accent: string;
  accentAlt: string;
  cardBg: string;
}

const UNICODE_REPLACEMENTS: Record<string, string> = {
  "₀": "0",
  "₁": "1",
  "₂": "2",
  "₃": "3",
  "₄": "4",
  "₅": "5",
  "₆": "6",
  "₇": "7",
  "₈": "8",
  "₉": "9",
  "₊": "+",
  "₋": "-",
  "⁰": "^0",
  "¹": "^1",
  "²": "^2",
  "³": "^3",
  "⁴": "^4",
  "⁵": "^5",
  "⁶": "^6",
  "⁷": "^7",
  "⁸": "^8",
  "⁹": "^9",
  "⁺": "+",
  "⁻": "-",
  "—": "-",
  "–": "-",
  "→": "->",
  "←": "<-",
  "·": "-",
  "•": "-",
  "’": "'",
  "‘": "'",
  "“": "",
  "”": "",
  "×": "x",
  "÷": "/",
  "≈": "~",
  "≤": "<=",
  "≥": ">=",
  "≠": "!=",
  "π": "pi",
  "θ": "theta",
  "λ": "lambda",
  "Δ": "Delta",
  "Σ": "Sum",
};

export function resolveFontPath(kind: "bold" | "regular" | "mono"): string | null {
  // Windows first (native host), then Linux families with Vietnamese
  // diacritics. Without the Linux candidates every drawtext was silently
  // dropped on CI/Docker, leaving header/badge/caption boxes empty.
  const candidates: Record<typeof kind, string[]> = {
    bold: [
      "C:/Windows/Fonts/segoeuib.ttf",
      "C:/Windows/Fonts/arialbd.ttf",
      "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
      "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
      "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ],
    regular: [
      "C:/Windows/Fonts/segoeui.ttf",
      "C:/Windows/Fonts/arial.ttf",
      "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
      "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
      "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ],
    mono: [
      "C:/Windows/Fonts/consola.ttf",
      "C:/Windows/Fonts/cour.ttf",
      "/usr/share/fonts/truetype/noto/NotoSansMono-Regular.ttf",
      "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf",
      "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
    ],
  };
  for (const p of candidates[kind]) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function escapeFontArg(fontPath: string): string {
  return fontPath.replace(/\\/g, "/").replace(/^([A-Za-z]):/, "$1\\:");
}

function normalizeMathGlyphs(input: string): string {
  return input
    .replace(
      /[₀-₉₊₋⁰¹²³⁴-⁹⁺⁻—–→←·•’‘“”×÷≈≤≥≠πθλΔΣ]/g,
      (ch) => UNICODE_REPLACEMENTS[ch] ?? ch
    )
    .replace(/[\r\n]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function sanitizeTextfileContent(input: string, maxLen = 84): string {
  let out = normalizeMathGlyphs(input);
  if (out.length > maxLen) {
    const cut = out.slice(0, Math.max(8, maxLen - 1));
    const lastSpace = cut.lastIndexOf(" ");
    out = (lastSpace >= Math.floor(maxLen * 0.55) ? cut.slice(0, lastSpace) : cut).trimEnd() + "...";
  }
  return out;
}

export function sanitizeDrawtext(input: string, maxLen = 84): string {
  let out = normalizeMathGlyphs(input)
    .replace(/\\/g, "")
    .replace(/'/g, "")
    .replace(/:\s*/g, " - ")
    .replace(/%/g, " pct")
    .replace(/,/g, " ")
    .replace(/;/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (out.length > maxLen) {
    out = out.slice(0, Math.max(8, maxLen - 3)).trimEnd() + "...";
  }
  return out;
}

export function wrapTextLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const w of words) {
    const next = current ? `${current} ${w}` : w;
    if (next.length <= maxCharsPerLine) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = w.length > maxCharsPerLine ? w.slice(0, maxCharsPerLine - 1) : w;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

export function resolveDomainTheme(
  domain: string,
  topic = "",
  locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE
): DomainTheme {
  const dom = domain.toLowerCase().trim();
  const t = topic.toLowerCase();
  const d = `${domain} ${topic}`.toLowerCase();
  // Kinh tế/tài chính thắng mọi regex khoa học mơ hồ: chủ đề đô la/dự trữ
  // chứa "phần trăm" từng bị \bph\b khớp thành HÓA HỌC (live COFER).
  if (
    /^(economics|economy|finance|financial|macroeconomics|kinh tế|tài chính)$/.test(dom) ||
    /đô la|dự trữ ngoại hối|tỷ trọng|tỷ giá|ngân hàng trung ương|lạm phát|lãi suất|kinh tế|tài chính|foreign reserves|exchange rate|central bank|inflation/.test(t)
  ) {
    const badgeKey: VisualDomainBadgeKey = dom === "finance" || dom === "financial" ? "finance" : "economics";
    return {
      kind: "economics",
      badgeKey,
      badge: resolveDomainBadgeLabel(badgeKey, locale),
      gradStart: "0x071a12",
      gradEnd: "0x123524",
      accent: "f59e0b",
      accentAlt: "34d399",
      cardBg: "0x0c1f16",
    };
  }
  const isNonCryptoHashAlgo =
    dom === "algorithms" && !/bitcoin|sha-?256|blockchain|cipher|rsa|aes|elliptic|diffie|zero[- ]knowledge|merkle/.test(t);
  if (!isNonCryptoHashAlgo && /crypto|bitcoin|sha-?256|blockchain|cipher|rsa|aes|mật mã|cryptographic\s*hash|hàm\s*băm/.test(d)) {
    return {
      kind: "cryptography",
      badgeKey: "cryptography",
      badge: resolveDomainBadgeLabel("cryptography", locale),
      gradStart: "0x0b0a1a",
      gradEnd: "0x1e1b4b",
      accent: "f59e0b",
      accentAlt: "fbbf24",
      cardBg: "0x0f172a",
    };
  }
  if (/\bai\b|neural|machine learning|deep learning|transformer|llm|backprop|gradient|nơ-ron|trí tuệ nhân tạo/.test(d)) {
    return {
      kind: "ai",
      badgeKey: "ai",
      badge: resolveDomainBadgeLabel("ai", locale),
      gradStart: "0x0c0a1d",
      gradEnd: "0x2e1065",
      accent: "a855f7",
      accentAlt: "38bdf8",
      cardBg: "0x131126",
    };
  }
  if (/calculus|derivative|integral|algebra|geometry|matrix|fourier|trigonometry|toán học|giải tích/.test(t)) {
    return {
      kind: "mathematics",
      badgeKey: "mathematics",
      badge: resolveDomainBadgeLabel("mathematics", locale),
      gradStart: "0x081120",
      gradEnd: "0x1e293b",
      accent: "22d3ee",
      accentAlt: "a78bfa",
      cardBg: "0x0f172a",
    };
  }
  if (/binary\s*search|tim\s*kiem\s*nhi\s*phan|merge\s*sort|quick\s*sort|bubble\s*sort|heap\s*sort|sorting|dijkstra|a\*|astar|pathfinding|\bbfs\b|\bdfs\b|dynamic\s*programming|recursion|thuật\s*toán|sắp\s*xếp|tìm\s*kiếm/.test(t)) {
    return {
      kind: "algorithms",
      badgeKey: "algorithms",
      badge: resolveDomainBadgeLabel("algorithms", locale),
      gradStart: "0x09111f",
      gradEnd: "0x172554",
      accent: "22d3ee",
      accentAlt: "38bdf8",
      cardBg: "0x0f172a",
    };
  }
  if (/quantum\s*comput|quantum\s*gate|máy\s*tính\s*lượng\s*tử|may\s*tinh\s*luong\s*tu|turing\s*machine|halting\s*problem|máy\s*turing|bài\s*toán\s*dừng/.test(t)) {
    return {
      kind: "algorithms",
      badgeKey: "computer_science",
      badge: resolveDomainBadgeLabel("computer_science", locale),
      gradStart: "0x09111f",
      gradEnd: "0x1e1b4b",
      accent: "38bdf8",
      accentAlt: "a78bfa",
      cardBg: "0x0f172a",
    };
  }
  const isChemDomain = isChemistryOrbitalTopic(d) || /\bchemistry\b|hóa học/.test(domain.toLowerCase());
  const isAstro = !isChemDomain && isAstronomyOrbitalTopic(d);
  if (
    !isChemDomain &&
    (isAstro || /physics|projectile|gravity|wave|quantum|optics|mechanics|vật lý|ném xiên/.test(d))
  ) {
    const badgeKey: VisualDomainBadgeKey = isAstro ? "astronomy" : "physics";
    return isAstro
      ? {
          kind: "physics",
          badgeKey,
          badge: resolveDomainBadgeLabel(badgeKey, locale),
          gradStart: "0x08071a",
          gradEnd: "0x1e1145",
          accent: "fbbf24",
          accentAlt: "a78bfa",
          cardBg: "0x120f2c",
        }
      : {
          kind: "physics",
          badgeKey,
          badge: resolveDomainBadgeLabel(badgeKey, locale),
          gradStart: "0x061224",
          gradEnd: "0x0c2d48",
          accent: "38bdf8",
          accentAlt: "818cf8",
          cardBg: "0x0b1a2e",
        };
  }
  if (isChemDomain || /biology|chemistry|dna|cell|molecule|atom|bohr|thang\s*ph|ph\s*(?:scale|=|level)|acid|genetics|enzyme|protein|sinh học|hóa học|nguyên tử|quang hợp/.test(d)) {
    const isChem = isChemDomain || /chemistry|molecule|atom|bohr|thang\s*ph|ph\s*(?:scale|=|level)|acid|hóa học|nguyên tử|phản ứng/.test(d);
    const badgeKey: VisualDomainBadgeKey = isChem ? "chemistry" : "biology";
    return isChem
      ? {
          kind: "biology",
          badgeKey,
          badge: resolveDomainBadgeLabel(badgeKey, locale),
          gradStart: "0x06151c",
          gradEnd: "0x162447",
          accent: "2dd4bf",
          accentAlt: "f472b6",
          cardBg: "0x0c1e2e",
        }
      : {
          kind: "biology",
          badgeKey,
          badge: resolveDomainBadgeLabel(badgeKey, locale),
          gradStart: "0x051914",
          gradEnd: "0x064e3b",
          accent: "10b981",
          accentAlt: "34d399",
          cardBg: "0x08201a",
        };
  }
  if (/math|calculus|derivative|integral|algebra|geometry|matrix|eigenvalue|eigenvector|fourier|trigonometry|toán học|giải tích/.test(d)) {
    return {
      kind: "mathematics",
      badgeKey: "mathematics",
      badge: resolveDomainBadgeLabel("mathematics", locale),
      gradStart: "0x081120",
      gradEnd: "0x1e293b",
      accent: "22d3ee",
      accentAlt: "a78bfa",
      cardBg: "0x0f172a",
    };
  }
  if (dom === "science" || dom === "general_science" || dom === "earth_science") {
    return {
      kind: "physics",
      badgeKey: "science",
      badge: resolveDomainBadgeLabel("science", locale),
      gradStart: "0x09131f",
      gradEnd: "0x172554",
      accent: "38bdf8",
      accentAlt: "22d3ee",
      cardBg: "0x0f172a",
    };
  }
  return {
    kind: "algorithms",
    badgeKey: "algorithms",
    badge: resolveDomainBadgeLabel("algorithms", locale),
    gradStart: "0x09111f",
    gradEnd: "0x172554",
    accent: "22d3ee",
    accentAlt: "38bdf8",
    cardBg: "0x0f172a",
  };
}

interface DrawTextContext {
  sceneIndex: number;
  textfileDir?: string;
  counter: number;
  renderedTexts: string[];
}

function drawTextFilter(
  ctx: DrawTextContext,
  fontPath: string | null,
  text: string,
  opts: {
    x: string | number;
    y: string | number;
    fontsize: number;
    fontcolor: string;
    shadow?: boolean;
    border?: boolean;
    enable?: string;
    maxLen?: number;
  }
): string | null {
  if (!fontPath) return null;
  const maxLen = opts.maxLen ?? 84;
  let textArg: string;
  let finalRendered: string;

  if (ctx.textfileDir) {
    finalRendered = sanitizeTextfileContent(text, maxLen);
    if (!finalRendered) return null;
    fs.mkdirSync(ctx.textfileDir, { recursive: true });
    const filePath = path.join(ctx.textfileDir, `dt_s${ctx.sceneIndex}_${ctx.counter++}.txt`);
    fs.writeFileSync(filePath, finalRendered, "utf8");
    textArg = `textfile='${escapeFontArg(filePath)}'`;
  } else {
    finalRendered = sanitizeDrawtext(text, maxLen);
    if (!finalRendered) return null;
    textArg = `text='${finalRendered}'`;
  }

  ctx.renderedTexts.push(finalRendered);

  const parts = [
    `fontfile='${escapeFontArg(fontPath)}'`,
    "expansion=none",
    textArg,
    `x=${opts.x}`,
    `y=${opts.y}`,
    `fontsize=${Math.max(12, Math.round(opts.fontsize))}`,
    `fontcolor=${opts.fontcolor}`,
  ];
  if (opts.shadow) {
    parts.push("shadowcolor=0x000000@0.65", "shadowx=0", "shadowy=2");
  }
  if (opts.border) {
    parts.push("borderw=3", "bordercolor=black@0.85");
  }
  if (opts.enable) {
    parts.push(`enable='${opts.enable}'`);
  }
  return `drawtext=${parts.join(":")}`;
}

function extractModelOutputsForExperience(
  experience: M87ComposedExperience,
  scene: M87ComposedScene
): Record<string, unknown> {
  const sessions = Object.values(experience.controllerSessions ?? {});
  const byModel = scene.modelBinding?.modelId
    ? sessions.find((s) => s.modelId === scene.modelBinding?.modelId)
    : undefined;
  const active = experience.activeControllerSessionId
    ? experience.controllerSessions[experience.activeControllerSessionId]
    : undefined;
  return (byModel?.outputs ?? active?.outputs ?? sessions[0]?.outputs ?? {}) as Record<string, unknown>;
}

function buildDomainCenterpiece(params: {
  ctx: DrawTextContext;
  theme: DomainTheme;
  locale: M89VideoLocale;
  stage: StageRect;
  dur: number;
  sceneIndex: number;
  totalScenes: number;
  scene: M87ComposedScene;
  experience: M87ComposedExperience;
  modelOutputs: Record<string, unknown>;
  simulationSnapshot?: SceneSimulationSnapshot;
  fontBold: string | null;
  fontMono: string | null;
}): string[] {
  const { ctx, stage, dur, locale } = params;
  return renderDomainCenterpiece({
    theme: params.theme,
    locale,
    cp: getCenterpieceStrings(locale),
    stage,
    innerX: stage.x + Math.round(stage.w * 0.06),
    innerW: Math.round(stage.w * 0.88),
    innerY: stage.y + Math.round(stage.h * 0.16),
    innerH: Math.round(stage.h * 0.72),
    labelSize: Math.max(13, Math.round(stage.h * 0.052)),
    dur,
    dStr: dur.toFixed(2),
    sceneIndex: params.sceneIndex,
    totalScenes: params.totalScenes,
    scene: params.scene,
    experience: params.experience,
    modelOutputs: params.modelOutputs,
    simulationSnapshot: params.simulationSnapshot,
    fontBold: params.fontBold,
    fontMono: params.fontMono,
    drawText: (fontPath, text, opts) => drawTextFilter(ctx, fontPath, text, opts),
  });
}

export const DEFAULT_M89_BRAND_NAME = "MathBits";

export function resolveBrandName(brandName?: string): string {
  const raw = String(brandName ?? process.env.BRAND_NAME ?? DEFAULT_M89_BRAND_NAME).trim();
  if (!raw || /^(off|none|false|0)$/i.test(raw)) return "";
  return raw;
}

export interface SceneFilterGraphInput {
  experience: M87ComposedExperience;
  scene: M87ComposedScene;
  sceneIndex: number;
  totalScenes: number;
  sceneDurationSec: number;
  sceneStartOffsetSec: number;
  totalDurationSec: number;
  width: number;
  height: number;
  fps: number;
  metrics: Array<[string, string]>;
  brandName?: string;
  /** Video UI/caption locale (defaults to "vi" — Vietnamese). */
  locale?: M89VideoLocale;
  /** Optional directory for UTF-8 drawtext `textfile=` files (recommended for FFmpeg execution). */
    textfileDir?: string;
    /** Optional real per-scene M8.2 simulation state snapshot (advances nonce/epoch/A* across scenes). */
    simulationSnapshot?: SceneSimulationSnapshot;
    /**
     * Optional P1 channel selection for reference/leave-one-out filter graphs.
     * Defaults to all three channels enabled (production behavior unchanged).
     */
    p1Channels?: Partial<Record<"camera" | "lighting" | "medium", boolean>>;
    /** EyePath DesignPlan của scene này (mọi chủ đề); vắng thì fallback tự suy theo sceneIndex. */
    eyePath?: SceneEyePath;
    /** Bố cục cảnh từ DesignPlan: fallback cũng đổi composition theo beat. */
    visualLayout?: string;
    /** Sự kiện hình/nhãn reveal theo nhịp trong cảnh (atSec từ đầu cảnh). */
    visualEvents?: Array<{ atSec: number; kind: string; label: string }>;
    /** Hook DesignPlan đã duyệt: hiện nguyên văn ở cảnh đầu, thắng tiêu đề suy từ topic. */
    hookText?: string;
    /** Dòng board (visual.onScreenText) của cảnh này: số/chữ đúng contract, vẽ panel trên stage. */
    boardLines?: string[];
    /** Nhãn hình của cảnh này từ DesignPlan, hiện cùng panel board. */
    visualLabels?: string[];
  }

export interface SceneFilterGraphResult {
  lavfiSource: string;
  vf: string;
  renderedTexts: string[];
  safeZoneLayout: {
    isPortrait: boolean;
    captionTop: number;
    captionBottom: number;
    captionRight: number;
    tiktokSafeZoneCompliant: boolean;
  };
}

/**
 * Builds the complete lavfi source + `-vf` filtergraph for one scene.
 */
export function buildSceneMotionGraphics(input: SceneFilterGraphInput): SceneFilterGraphResult {
  const {
    experience,
    scene,
    sceneIndex,
    totalScenes,
    sceneDurationSec,
    sceneStartOffsetSec,
    totalDurationSec,
    width,
    height,
    fps,
    metrics,
  } = input;

  const locale: M89VideoLocale = input.locale ?? DEFAULT_M89_VIDEO_LOCALE;
  const ctx: DrawTextContext = {
    sceneIndex,
    textfileDir: input.textfileDir,
    counter: 0,
    renderedTexts: [],
  };

  const theme = resolveDomainTheme(experience.domain, `${experience.topic} ${experience.title}`, locale);
  const localizedTitle = localizeTopicTitle(experience.title || experience.topic, experience.topic, locale);
  const localizedScene = localizeSceneContent(scene, experience, sceneIndex, locale);
  const modelOutputs = {
    ...extractModelOutputsForExperience(experience, scene),
    ...(input.simulationSnapshot?.outputs ?? {}),
  };
  const editorialCue = getSceneEditorialCue(sceneIndex, totalScenes, locale);

  const fontBold = resolveFontPath("bold");
  const fontReg = resolveFontPath("regular");
  const fontMono = resolveFontPath("mono");

  const isPortrait = height > width;
  const padX = Math.round(width * (isPortrait ? TIKTOK_PORTRAIT_SAFE_ZONE.leftMarginRatio : 0.06));
  const contentW = width - padX * 2;
  const portraitSafeRightPad = isPortrait ? Math.round(width * (1 - TIKTOK_PORTRAIT_SAFE_ZONE.rightSafeMaxXRatio)) : padX;
  const safeContentW = isPortrait ? Math.max(240, width - padX - portraitSafeRightPad) : contentW;
  const durStr = sceneDurationSec.toFixed(2);
  const totalDurStr = Math.max(0.5, totalDurationSec).toFixed(2);
  const startOffStr = sceneStartOffsetSec.toFixed(2);

  // Per-scene gradient direction + accent tint: fallback lavfi scenes
  // otherwise share one static background/layout and fail the visual
  // diversity gate (avgSceneDelta < 2.5) on machines without the viral
  // Python engine. Rotating the gradient and tinting by scene keeps
  // each beat visually distinct without touching text/safe zones.
  const gradDirs = [
    { x0: 0, y0: 0, x1: width, y1: height },
    { x0: width, y0: 0, x1: 0, y1: height },
    { x0: 0, y0: height, x1: width, y1: 0 },
    { x0: width, y0: height, x1: 0, y1: 0 },
  ] as const;
  const gradDir = gradDirs[sceneIndex % gradDirs.length]!;
  const lavfiSource = `gradients=s=${width}x${height}:c0=${theme.gradStart}:c1=${theme.gradEnd}:x0=${gradDir.x0}:y0=${gradDir.y0}:x1=${gradDir.x1}:y1=${gradDir.y1}:r=${fps}:d=${durStr}`;

  const filters: string[] = [];
  if (sceneIndex > 0) {
    const tint = sceneIndex % 2 === 1 ? theme.accent : theme.accentAlt;
    filters.push(`drawbox=x=0:y=0:w=${width}:h=${height}:color=0x${tint}@0.12:t=fill`);
  }

  const topBarH = Math.round(height * 0.075);
  const botBarH = Math.round(height * 0.085);
  filters.push(`drawbox=x=0:y=0:w=${width}:h=${topBarH}:color=0x000000@0.28:t=fill`);
  filters.push(`drawbox=x=0:y=${height - botBarH}:w=${width}:h=${botBarH}:color=0x000000@0.35:t=fill`);

  const pillY = Math.round(height * (isPortrait ? 0.045 : 0.035));
  const pillH = Math.max(28, Math.round(height * (isPortrait ? 0.032 : 0.052)));
  const brandLabel = resolveBrandName(input.brandName);
  const brandGap = 12;
  const brandFontSize = Math.max(13, Math.round(pillH * 0.48));
  const brandW = brandLabel
    ? Math.min(
        Math.round(contentW * (isPortrait ? 0.30 : 0.22)),
        Math.max(108, Math.round(brandLabel.length * brandFontSize * 0.68) + 32)
      )
    : 0;
  const maxPillW = brandLabel ? Math.max(180, contentW - brandW - brandGap) : contentW;
  const pillW = Math.min(maxPillW, Math.round(width * (isPortrait ? 0.68 : 0.48)));
  filters.push(`drawbox=x=${padX}:y=${pillY}:w=${pillW}:h=${pillH}:color=0x0f172a@0.85:t=fill`);
  filters.push(`drawbox=x=${padX}:y=${pillY}:w=${pillW}:h=${pillH}:color=0x${theme.accent}@0.28:t=1`);
  filters.push(`drawbox=x=${padX}:y=${pillY}:w=5:h=${pillH}:color=0x${theme.accent}@0.98:t=fill`);
  // Subtle animated studio light sweep across the top header bar so every frame feels alive
  filters.push(
    `drawbox=x='floor(${padX}+${pillW - 44}*min(1,t/${sceneDurationSec.toFixed(2)}))':y=${pillY}:w=44:h=3:color=0xffffff@0.55:t=fill`
  );

  const pillLabel = formatHeaderPillText(theme.badge, sceneIndex, totalScenes, locale);
  const basePillFontSize = Math.max(13, Math.round(pillH * 0.46));
  const fittedPillFontSize = Math.max(
    12,
    Math.min(basePillFontSize, Math.floor((pillW - 26) / Math.max(1, pillLabel.length * 0.58)))
  );
  const pillText = drawTextFilter(ctx, fontMono, pillLabel, {
    x: padX + 14,
    y: pillY + Math.round((pillH - fittedPillFontSize) / 2),
    fontsize: fittedPillFontSize,
    fontcolor: `0x${theme.accent}`,
  });
  if (pillText) filters.push(pillText);

  if (brandLabel && brandW > 0) {
    const brandX = padX + contentW - brandW;
    filters.push(`drawbox=x=${brandX}:y=${pillY}:w=${brandW}:h=${pillH}:color=0x0f172a@0.90:t=fill`);
    filters.push(`drawbox=x=${brandX}:y=${pillY}:w=${brandW}:h=${pillH}:color=0x${theme.accent}@0.32:t=1`);
    filters.push(`drawbox=x=${brandX + brandW - 5}:y=${pillY}:w=5:h=${pillH}:color=0x${theme.accent}@0.98:t=fill`);
    const brandDt = drawTextFilter(ctx, fontBold, brandLabel, {
      x: `${brandX}+(${brandW}-text_w)/2`,
      y: pillY + Math.round((pillH - brandFontSize) / 2),
      fontsize: brandFontSize,
      fontcolor: "0xffffff",
      shadow: true,
    });
    if (brandDt) filters.push(brandDt);
  }

  const titleFontSize = Math.max(24, Math.round((isPortrait ? width : height) * (isPortrait ? 0.050 : 0.050)));
  const titleY = pillY + pillH + Math.round(height * 0.018);
  // Fallback lavfi cũng phải mở bằng hook nguyên văn của plan như đường
  // viral/Python; thiếu hook mới dùng tiêu đề topic đã localize.
  const planHook = sceneIndex === 0 ? input.hookText?.replace(/\s+/g, " ").trim() : undefined;
  const titleLines = wrapTextLines(planHook || localizedTitle, isPortrait ? 28 : 46, 2);
  titleLines.forEach((line, idx) => {
    const dt = drawTextFilter(ctx, fontBold, line, {
      x: padX,
      y: titleY + idx * Math.round(titleFontSize * 1.18),
      fontsize: titleFontSize,
      fontcolor: "0xffffff",
      shadow: true,
    });
    if (dt) filters.push(dt);
  });

  const sceneTitleY = titleY + titleLines.length * Math.round(titleFontSize * 1.18) + Math.round(height * 0.01);
  const sceneFontSize = Math.max(16, Math.round(titleFontSize * 0.62));
  const sceneDt = drawTextFilter(ctx, fontBold, localizedScene.title, {
    x: padX,
    y: sceneTitleY,
    fontsize: sceneFontSize,
    fontcolor: `0x${theme.accentAlt}`,
  });
  if (sceneDt) filters.push(sceneDt);

  const purposeText = (ctx.textfileDir ? sanitizeTextfileContent : sanitizeDrawtext)(
    localizedScene.purpose,
    isPortrait ? 60 : 94
  );
  const purposeSize = Math.max(14, Math.round(sceneFontSize * 0.78));
  const purposeY = sceneTitleY + Math.round(sceneFontSize * 1.25);
  const purposeDt = drawTextFilter(ctx, fontReg, purposeText, {
    x: padX,
    y: purposeY,
    fontsize: purposeSize,
    fontcolor: "0xcbd5e1",
    maxLen: isPortrait ? 60 : 94,
  });
  if (purposeDt) filters.push(purposeDt);

  // Panel số liệu phải phục vụ claim của cảnh (ca dơi: panel thuật toán
  // di truyền THẾ HỆ/THÍCH NGHI/CHUỖI GEN hiện trên video dơi vì metrics
  // mô phỏng không liên quan chủ đề). Metric mô phỏng chỉ hiện khi chủ
  // đề thật sự thuộc hệ mô phỏng đó; còn lại dùng trọng tâm của cảnh.
  const topicProbe = `${experience.topic} ${experience.title}`.toLowerCase();
  const metricRelevant = (key: string): boolean => {
    const k = key.toLowerCase().replace(/[^a-z]/g, "");
    if (/generation|bestfitness|averagefitness|bestbits|fitness/.test(k)) {
      return /genetic|di truyền|tiến hóa|evolution/.test(topicProbe);
    }
    if (/nonce|hash|leadingzeros|avalanche/.test(k)) {
      return /bitcoin|sha|hash|băm|blockchain|crypto/.test(topicProbe);
    }
    if (/epoch|mseloss|yhat|zout/.test(k)) {
      return /neural|neuron|nơ-ron|machine learning|học máy|gradient/.test(topicProbe);
    }
    if (/level|scenes/.test(k)) return false;
    return true;
  };
  const relevantMetrics = metrics.filter(([k]) => metricRelevant(k)).slice(0, 4);
  const localizedMetrics: Array<[string, string]> = (relevantMetrics.length >= 2
    ? relevantMetrics
    : [
        ["TRỌNG TÂM", localizedScene.title.replace(/^\d+\.\s*/, "").slice(0, 34)],
        ["CƠ CHẾ", localizedScene.purpose.slice(0, 34)],
        ...(input.visualEvents?.[0]?.label
          ? [["SỰ KIỆN", input.visualEvents[0].label.slice(0, 34)] as [string, string]]
          : []),
      ]
  ).map(([k, v]) => [localizeMetricLabel(k, locale), localizeMetricValue(v, locale)]);

  const stageTop = purposeY + Math.round(purposeSize * 1.48);
  const captionTop = Math.round(height * (isPortrait ? 0.675 : 0.80));
  const captionH = Math.round(height * (isPortrait ? 0.095 : 0.11));
  const captionW = isPortrait ? safeContentW : contentW;

  // Bố cục luân phiên theo beat ngay cả ở fallback lavfi: chiều cao stage
  // + vị trí panel đổi theo layoutMode của plan (hoặc xoay theo cảnh).
  const layoutMode = input.visualLayout ??
    ["mechanism_full", "comparison_split", "step_build", "zoom_callout"][sceneIndex % 4]!;
  if (isPortrait) {
    const stageH = Math.max(220, Math.round(height * (
      layoutMode === "zoom_callout" ? 0.37
      : layoutMode === "comparison_split" ? 0.29
      : layoutMode === "step_build" ? 0.30
      : 0.325
    )));
    filters.push(
      ...buildDomainCenterpiece({
        ctx,
        theme,
        locale,
        stage: { x: padX, y: stageTop, w: safeContentW, h: stageH },
        dur: sceneDurationSec,
        sceneIndex,
        totalScenes,
        scene,
        experience,
        modelOutputs,
        simulationSnapshot: input.simulationSnapshot,
        fontBold,
        fontMono,
      })
    );

    const metricsTop = stageTop + stageH + Math.round(height * 0.018);
    const availH = Math.max(88, captionTop - metricsTop - Math.round(height * 0.018));
    const cardGap = 12;
    const cols = 2;
    const rows = localizedMetrics.length > 2 ? 2 : 1;
    const cardW = Math.floor((safeContentW - cardGap * (cols - 1)) / cols);
    const cardH = Math.min(98, Math.floor((availH - cardGap * (rows - 1)) / rows));

    localizedMetrics.forEach(([k, v], idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = padX + col * (cardW + cardGap);
      const cy = metricsTop + row * (cardH + cardGap);
      if (cy + cardH <= captionTop - 6) {
        filters.push(`drawbox=x=${cx}:y=${cy}:w=${cardW}:h=${cardH}:color=0x0f172a@0.82:t=fill`);
        filters.push(`drawbox=x=${cx}:y=${cy}:w=4:h=${cardH}:color=0x${theme.accent}@0.9:t=fill`);
        const kDt = drawTextFilter(ctx, fontMono, k, {
          x: cx + 12,
          y: cy + 8,
          fontsize: Math.max(12, Math.round(cardH * 0.18)),
          fontcolor: "0x94a3b8",
        });
        const vDt = drawTextFilter(ctx, fontBold, v, {
          x: cx + 12,
          y: cy + Math.round(cardH * 0.44),
          fontsize: Math.max(15, Math.round(cardH * 0.28)),
          fontcolor: "0xffffff",
        });
        if (kDt) filters.push(kDt);
        if (vDt) filters.push(vDt);
      }
    });
  } else {
    const bodyH = Math.max(160, captionTop - stageTop - Math.round(height * 0.025));
    const stageW = Math.round(contentW * 0.60);
    filters.push(
      ...buildDomainCenterpiece({
        ctx,
        theme,
        locale,
        stage: { x: padX, y: stageTop, w: stageW, h: bodyH },
        dur: sceneDurationSec,
        sceneIndex,
        totalScenes,
        scene,
        experience,
        modelOutputs,
        simulationSnapshot: input.simulationSnapshot,
        fontBold,
        fontMono,
      })
    );

    const rightX = padX + stageW + 18;
    const rightW = contentW - stageW - 18;
    const count = Math.max(1, Math.min(4, localizedMetrics.length));
    const cardGap = 10;
    const cardH = Math.floor((bodyH - cardGap * (count - 1)) / count);

    localizedMetrics.forEach(([k, v], idx) => {
      const cy = stageTop + idx * (cardH + cardGap);
      filters.push(`drawbox=x=${rightX}:y=${cy}:w=${rightW}:h=${cardH}:color=0x0f172a@0.82:t=fill`);
      filters.push(`drawbox=x=${rightX}:y=${cy}:w=4:h=${cardH}:color=0x${theme.accent}@0.9:t=fill`);
      const kDt = drawTextFilter(ctx, fontMono, k, {
        x: rightX + 14,
        y: cy + Math.max(6, Math.round(cardH * 0.14)),
        fontsize: Math.max(12, Math.round(cardH * 0.19)),
        fontcolor: "0x94a3b8",
      });
      const vDt = drawTextFilter(ctx, fontBold, v, {
        x: rightX + 14,
        y: cy + Math.round(cardH * 0.46),
        fontsize: Math.max(16, Math.round(cardH * 0.28)),
        fontcolor: "0xffffff",
      });
      if (kDt) filters.push(kDt);
      if (vDt) filters.push(vDt);
    });
  }

  // Panel board của DesignPlan trên fallback lavfi: số/chữ đúng contract
  // thắng hình generic phía sau (cùng nguyên tắc draw_plan_board của
  // renderer Python). Dòng board hiện dần theo nhịp cảnh; nhãn plan đi kèm.
  {
    const boardLines = [...(input.boardLines ?? []), ...(input.visualLabels ?? [])]
      .map((x) => String(x || "").replace(/\s+/g, " ").trim())
      .filter((x, idx, arr) => x && arr.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === idx)
      .slice(0, 4);
    if (boardLines.length > 0) {
      const panelW = isPortrait ? safeContentW : Math.round(contentW * 0.60);
      const rowH = Math.max(40, Math.round(height * 0.034));
      const panelH = rowH * boardLines.length + 24;
      const panelY = Math.max(stageTop, captionTop - panelH - Math.round(height * 0.055));
      filters.push(`drawbox=x=${padX}:y=${panelY}:w=${panelW}:h=${panelH}:color=0x020617@0.88:t=fill`);
      filters.push(`drawbox=x=${padX}:y=${panelY}:w=5:h=${panelH}:color=0xfacc15@0.98:t=fill`);
      const boardFontSize = Math.max(18, Math.round(rowH * 0.52));
      boardLines.forEach((line, idx) => {
        const revealAt = (sceneDurationSec * idx) / Math.max(1, boardLines.length);
        const dt = drawTextFilter(ctx, fontBold, line, {
          x: padX + 20,
          y: panelY + 12 + idx * rowH + Math.round((rowH - boardFontSize) / 2),
          fontsize: boardFontSize,
          fontcolor: idx === boardLines.length - 1 ? "0xfacc15" : "0xffffff",
          shadow: true,
          enable: `gte(t,${revealAt.toFixed(2)})`,
        });
        if (dt) filters.push(dt);
      });
    }
  }

  // Continuous stage motion: fallback board scenes (no Python viral engine)
  // are otherwise near-static between centerpiece beats, so freezedetect
  // splits one long static beat into many freeze events (ffmpeg-version
  // dependent) and the unified verifier blocks an otherwise-good 60s job.
  // A soft light sweep + drifting accent particles keep every frame alive
  // without covering text (drawn under caption, low alpha).
  const sweepW = Math.max(48, Math.round(contentW * 0.09));
  const sweepH = Math.max(80, captionTop - stageTop);
  filters.push(
    `drawbox=x='${padX}+floor(${Math.max(1, contentW - sweepW)}*mod(t*0.11,1))':y=${stageTop}:w=${sweepW}:h=${sweepH}:color=0x${theme.accent}@0.07:t=fill`
  );
  for (let p = 0; p < 3; p++) {
    const py = stageTop + Math.round(sweepH * (0.22 + p * 0.28));
    const speed = (0.09 + p * 0.037).toFixed(3);
    const phase = (p * 0.37).toFixed(2);
    filters.push(
      `drawbox=x='${padX}+floor(${Math.max(1, contentW - 14)}*mod(t*${speed}+${phase},1))':y=${py}:w=14:h=14:color=0x${p % 2 ? theme.accentAlt : theme.accent}@0.45:t=fill`
    );
  }

  // Đường mắt fallback board: điểm hút sáng chạy theo đường chéo/vòng cung
  // đổi phía theo scene (trái->phải scene chẵn, phải->trái scene lẻ, kèm
  // dịch dọc) để mắt bám chuyển động cơ chế thay vì đứng giữa khung.
  // Caption anchor lệch phía đối diện điểm hút cuối scene.
  // Plan eyePath (mọi chủ đề generic/explainer/sourced) lái điểm hút:
  // focalPoint là đích, hướng motion quyết định phía bắt đầu; không có
  // plan thì giữ hành vi cũ suy theo sceneIndex.
  const planEye = input.eyePath;
  const eyeLeftToRight = planEye
    ? planEye.motionDirection !== "right_to_left"
    : sceneIndex % 2 === 0;
  const focalX = planEye ? Math.min(0.86, Math.max(0.10, planEye.focalPoint.x)) : (eyeLeftToRight ? 0.78 : 0.18);
  const eyeX0 = eyeLeftToRight ? Math.max(0.10, focalX - 0.55) : Math.min(0.86, focalX + 0.55);
  const eyeX1 = focalX;
  const eyeYBase = planEye
    ? Math.max(stageTop, Math.min(stageTop + sweepH - 44, Math.round(height * planEye.focalPoint.y) - 22))
    : stageTop + Math.round(sweepH * (sceneIndex % 3 === 0 ? 0.06 : sceneIndex % 3 === 1 ? 0.62 : 0.34));
  const eyeTravelW = Math.round(contentW * Math.abs(eyeX1 - eyeX0));
  const eyeStartX = padX + Math.round(contentW * Math.min(eyeX0, eyeX1));
  filters.push(
    `drawbox=x='${eyeStartX}+floor(${eyeTravelW}*${eyeLeftToRight ? `min(1,t/${durStr})` : `(1-min(1,t/${durStr}))`})':y='${eyeYBase}+floor(${Math.round(sweepH * 0.16)}*sin(3.14159*min(1,t/${durStr})))':w=44:h=44:color=0xfacc15@0.95:t=fill`
  );
  filters.push(
    `drawbox=x='${eyeStartX}+floor(${eyeTravelW}*${eyeLeftToRight ? `min(1,t/${durStr})` : `(1-min(1,t/${durStr}))`})-10':y='${eyeYBase}+floor(${Math.round(sweepH * 0.16)}*sin(3.14159*min(1,t/${durStr})))-10':w=64:h=64:color=0xfacc15@0.40:t=4`
  );

  filters.push(`drawbox=x=${padX}:y=${captionTop}:w=${captionW}:h=${captionH}:color=0x020617@0.82:t=fill`);
  filters.push(`drawbox=x=${padX}:y=${captionTop}:w=${captionW}:h=2:color=0x${theme.accent}@0.55:t=fill`);

  // Caption karaoke cụm 2-4 từ vàng đậm viền đen, căn giữa vùng
  // dưới-trung tâm trong safe zone (hướng video mẫu π 2026-12-15):
  // nhịp đọc đồng bộ, không đè chủ thể trung tâm của stage phía trên.
  const cues = expandCaptionCuesToKaraoke(
    localizedScene.subtitleCues.length > 0
      ? localizedScene.subtitleCues.map((c) => ({ startSec: c.startSec, endSec: c.endSec, text: c.text }))
      : [{ startSec: 0, endSec: sceneDurationSec, text: purposeText || localizedScene.title }]
  );

  // Nhãn sự kiện hình reveal theo nhịp ~1.5s trong cảnh (chữ/hình xuất
  // hiện-thay đổi thường xuyên, không khung cứng suốt cảnh).
  {
    const events = (input.visualEvents?.length
      ? input.visualEvents
      : cues.slice(0, 5).map((c) => ({ atSec: c.startSec, kind: "label", label: c.text }))
    ).filter((e) => e.label.trim());
    const chipY = Math.max(stageTop + 8, captionTop - Math.round(height * 0.038));
    events.slice(0, 6).forEach((ev, ei) => {
      const start = Math.max(0, Math.min(sceneDurationSec - 0.2, ev.atSec));
      const end = ei + 1 < events.length
        ? Math.min(sceneDurationSec, Math.max(start + 0.4, events[ei + 1]!.atSec))
        : sceneDurationSec;
      const chipText = ev.label.replace(/\s+/g, " ").trim().slice(0, 42);
      const chipW = Math.min(safeContentW, Math.max(180, chipText.length * 13 + 36));
      const chipX = layoutMode === "comparison_split" ? padX + safeContentW - chipW : padX;
      filters.push(
        `drawbox=x=${chipX}:y=${chipY}:w=${chipW}:h=44:color=0x0f172a@0.92:t=fill:enable='between(t,${start.toFixed(2)},${end.toFixed(2)})'`
      );
      filters.push(
        `drawbox=x=${chipX}:y=${chipY}:w=5:h=44:color=0xfacc15@0.98:t=fill:enable='between(t,${start.toFixed(2)},${end.toFixed(2)})'`
      );
      const chipDt = drawTextFilter(ctx, fontBold, chipText, {
        x: chipX + 16,
        y: chipY + 9,
        fontsize: 24,
        fontcolor: "0xffffff",
        enable: `between(t,${start.toFixed(2)},${end.toFixed(2)})`,
      });
      if (chipDt) filters.push(chipDt);
    });
  }

  const capFontSize = Math.max(15, Math.round(captionH * (isPortrait ? 0.30 : 0.32)));
  const maxCapChars = isPortrait ? 30 : 72;

  const rawSceneDur = Math.max(0.5, Number(scene.durationSec) || sceneDurationSec);
  const cueScale = sceneDurationSec / rawSceneDur;

  for (let ci = 0; ci < cues.length; ci++) {
    const cue = cues[ci]!;
    const rawStart = Number(cue.startSec) || 0;
    const rawEnd = Number(cue.endSec) || rawSceneDur;
    const cStart = Math.max(0, Math.min(sceneDurationSec - 0.12, rawStart * cueScale));
    const isLast = ci === cues.length - 1;
    const nextStart = !isLast
      ? Math.max(0, Math.min(sceneDurationSec - 0.12, (Number(cues[ci + 1]!.startSec) || rawEnd) * cueScale))
      : sceneDurationSec;
    const cEnd = isLast
      ? sceneDurationSec
      : Math.max(cStart + 0.15, Math.min(sceneDurationSec, rawEnd * cueScale, nextStart - 0.03));
    const lines = wrapTextLines(cue.text, maxCapChars, 2);
    const lineStep = Math.round(capFontSize * 1.32);
    const totalTextH = lines.length * capFontSize + Math.max(0, lines.length - 1) * (lineStep - capFontSize);
    const baseCapY = captionTop + Math.max(12, Math.round((captionH - totalTextH) / 2));
    lines.forEach((line, li) => {
      const capAnchorShift = Math.round(captionW * (
        planEye
          ? planEye.captionAnchor === "lower_left" ? -0.10 : planEye.captionAnchor === "lower_right" ? 0.10 : 0
          : eyeLeftToRight ? -0.10 : 0.10
      ));
      const dt = drawTextFilter(ctx, fontBold, line, {
        x: `${padX + capAnchorShift}+(${captionW}-text_w)/2`,
        y: baseCapY + li * lineStep,
        fontsize: capFontSize,
        fontcolor: "0xfacc15",
        border: true,
        shadow: true,
        enable: `between(t,${cStart.toFixed(2)},${cEnd.toFixed(2)})`,
      });
      if (dt) filters.push(dt);
    });
  }

  const progY = isPortrait ? captionTop + captionH + 14 : height - Math.round(botBarH * 0.52);
  const progH = 8;
  const progW = isPortrait ? safeContentW : contentW;
  filters.push(`drawbox=x=${padX}:y=${progY}:w=${progW}:h=${progH}:color=0x1e293b@0.9:t=fill`);
  filters.push(
    `drawbox=x=${padX}:y=${progY}:w='max(12,floor(${progW}*min(1,(${startOffStr}+t)/${totalDurStr})))':h=${progH}:color=0x${theme.accent}@0.98:t=fill`
  );

  if (isPortrait && (editorialCue.kind === "hook" || editorialCue.kind === "cta")) {
    const cueY = progY + progH + 10;
    const cueSize = Math.max(12, Math.round(width * 0.020));
    const cueDt = drawTextFilter(ctx, fontMono, editorialCue.label, {
      x: padX,
      y: cueY,
      fontsize: cueSize,
      fontcolor: editorialCue.kind === "cta" ? "0x34d399" : `0x${theme.accentAlt}`,
    });
    if (cueDt) filters.push(cueDt);
  }

  if (brandLabel) {
    const footerSize = Math.max(12, Math.round(botBarH * 0.18));
    const footerTop = progY + progH;
    const footerY = isPortrait
      ? footerTop + 10
      : footerTop + Math.max(4, Math.round((height - footerTop - footerSize) / 2));
    const footerDt = drawTextFilter(ctx, fontMono, brandLabel, {
      x: `${padX + progW}-text_w`,
      y: Math.min(height - footerSize - 4, footerY),
      fontsize: footerSize,
      fontcolor: "0x94a3b8@0.85",
    });
    if (footerDt) filters.push(footerDt);
  }

  // P1 creative execution: camera, lighting/color look, and a medium-specific accent line.
    // p1Channels lets the exporter build P1-free / leave-one-out reference graphs without
    // changing the production filter order or output when all channels are enabled.
    const p1Channels = input.p1Channels ?? { camera: true, lighting: true, medium: true };
    const p1 = buildP1CreativeFiltersDetailed(scene, width, height, sceneDurationSec, fps);
    if (p1Channels.camera !== false && p1.camera.filter) filters.push(p1.camera.filter);
    if (p1Channels.lighting !== false && p1.lighting.filter) filters.push(p1.lighting.filter);
    if (p1Channels.medium !== false && p1.medium.filter) filters.push(p1.medium.filter);

  const fadeDur = Math.min(0.32, sceneDurationSec / 5);
  const fadeOutStart = Math.max(0.1, sceneDurationSec - fadeDur);
  // Only fade in on the opening scene and fade out on the closing scene so inter-scene xfade stays crisp without double-fade ghosting
  if (sceneIndex === 0) {
    filters.push(`fade=t=in:st=0:d=${fadeDur.toFixed(2)}`);
  }
  if (sceneIndex === totalScenes - 1) {
    filters.push(`fade=t=out:st=${fadeOutStart.toFixed(2)}:d=${fadeDur.toFixed(2)}`);
  }

  const captionBottom = captionTop + captionH;
  const captionRight = padX + captionW;
  const tiktokSafeZoneCompliant = !isPortrait
    ? true
    : captionBottom <= Math.ceil(height * TIKTOK_PORTRAIT_SAFE_ZONE.bottomSafeMaxYRatio) &&
      captionRight <= Math.ceil(width * TIKTOK_PORTRAIT_SAFE_ZONE.rightSafeMaxXRatio) + 2;

  return {
    lavfiSource,
    vf: filters.join(","),
    renderedTexts: ctx.renderedTexts,
    safeZoneLayout: {
      isPortrait,
      captionTop,
      captionBottom,
      captionRight,
      tiktokSafeZoneCompliant,
    },
  };
}
