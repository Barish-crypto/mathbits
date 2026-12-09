/**
 * M4.4 Phase G — Visual Design System.
 *
 * Reusable design tokens, responsive safe zones (9:16, 16:9, 1:1),
 * domain-aware color themes, WCAG contrast measurement, and automated
 * bounding-box collision / safe-zone containment checks.
 */
import type { DomainId } from "../domains/types.js";
import type { M44AspectRatio, M44DomainTheme, M44Rect, M44SafeZones } from "./types.js";

export const M44_TYPOGRAPHY = {
  fontFamilyDisplay: "Segoe UI",
  fontFamilyBody: "Segoe UI",
  fontFamilyMono: "Consolas",
  sizesVertical: {
    title: 44,
    subtitle: 28,
    equation: 30,
    label: 26,
    badge: 22,
    caption: 24,
    disclaimer: 20,
  },
  minMobileReadablePx: 20,
} as const;

export function dimensionsForAspectRatio(aspect: M44AspectRatio): { width: number; height: number } {
  switch (aspect) {
    case "landscape_16x9":
      return { width: 1920, height: 1080 };
    case "square_1x1":
      return { width: 1080, height: 1080 };
    case "vertical_9x16":
    default:
      return { width: 1080, height: 1920 };
  }
}

export function computeSafeZones(width: number, height: number): M44SafeZones {
  const marginX = Math.round(width * 0.055);
  const innerW = width - marginX * 2;
  if (height >= width * 1.3) {
    // Vertical 9:16 (1080x1920): reserve top 70px for status, bottom 220px for subtitles + watermark
    return {
      width,
      height,
      marginX,
      headerZone: { x: marginX, y: Math.round(height * 0.035), w: innerW, h: Math.round(height * 0.095) },
      visualStage: { x: marginX, y: Math.round(height * 0.145), w: innerW, h: Math.round(height * 0.495) },
      equationZone: { x: marginX, y: Math.round(height * 0.655), w: innerW, h: Math.round(height * 0.145) },
      disclaimerZone: { x: marginX, y: Math.round(height * 0.81), w: innerW, h: Math.round(height * 0.045) },
      subtitleZone: { x: marginX, y: Math.round(height * 0.865), w: innerW, h: Math.round(height * 0.115) },
    };
  }
  if (width > height * 1.3) {
    // Landscape 16:9 (1920x1080): left visual stage, right equation/inspector panel
    const leftW = Math.round(innerW * 0.62);
    const rightX = marginX + leftW + 24;
    const rightW = innerW - leftW - 24;
    return {
      width,
      height,
      marginX,
      headerZone: { x: marginX, y: 36, w: innerW, h: 96 },
      visualStage: { x: marginX, y: 148, w: leftW, h: height - 300 },
      equationZone: { x: rightX, y: 148, w: rightW, h: Math.round((height - 300) * 0.78) },
      disclaimerZone: { x: rightX, y: 148 + Math.round((height - 300) * 0.82), w: rightW, h: 90 },
      subtitleZone: { x: marginX, y: height - 135, w: innerW, h: 110 },
    };
  }
  // Square 1:1 (1080x1080)
  return {
    width,
    height,
    marginX,
    headerZone: { x: marginX, y: 36, w: innerW, h: 100 },
    visualStage: { x: marginX, y: 148, w: innerW, h: 520 },
    equationZone: { x: marginX, y: 684, w: innerW, h: 180 },
    disclaimerZone: { x: marginX, y: 874, w: innerW, h: 52 },
    subtitleZone: { x: marginX, y: 936, w: innerW, h: 116 },
  };
}

/** Distinct domain-aware visual themes — never one generic template for all sciences. */
export const M44_DOMAIN_THEMES: Record<DomainId, M44DomainTheme> = {
  mathematics: {
    domainId: "mathematics",
    name: "Euclidean Blueprint",
    bgTop: "#061124",
    bgBottom: "#0c1e3a",
    panelFill: "#0f172a",
    panelBorder: "#38bdf8",
    gridColor: "#1e3a5f",
    axisColor: "#94a3b8",
    primaryAccent: "#38bdf8",
    secondaryAccent: "#f59e0b",
    tertiaryAccent: "#34d399",
    warningAccent: "#fb7185",
    textPrimary: "#f8fafc",
    textSecondary: "#bae6fd",
    textMuted: "#94a3b8",
  },
  physics: {
    domainId: "physics",
    name: "Orbital Mechanics Lab",
    bgTop: "#090d1f",
    bgBottom: "#171130",
    panelFill: "#13172d",
    panelBorder: "#a78bfa",
    gridColor: "#2e2a5c",
    axisColor: "#cbd5e1",
    primaryAccent: "#f97316",
    secondaryAccent: "#38bdf8",
    tertiaryAccent: "#22d3ee",
    warningAccent: "#f43f5e",
    textPrimary: "#f8fafc",
    textSecondary: "#fed7aa",
    textMuted: "#a5b4fc",
  },
  biology: {
    domainId: "biology",
    name: "Molecular Bio-Fluorescence",
    bgTop: "#031618",
    bgBottom: "#07282b",
    panelFill: "#0a2024",
    panelBorder: "#2dd4bf",
    gridColor: "#134e4a",
    axisColor: "#99f6e4",
    primaryAccent: "#2dd4bf",
    secondaryAccent: "#f472b6",
    tertiaryAccent: "#facc15",
    warningAccent: "#fb923c",
    textPrimary: "#f0fdfa",
    textSecondary: "#99f6e4",
    textMuted: "#5eead4",
  },
  chemistry: {
    domainId: "chemistry",
    name: "Spectroscopy Studio",
    bgTop: "#12091c",
    bgBottom: "#1f1235",
    panelFill: "#1a102b",
    panelBorder: "#c084fc",
    gridColor: "#3b235e",
    axisColor: "#e9d5ff",
    primaryAccent: "#c084fc",
    secondaryAccent: "#38bdf8",
    tertiaryAccent: "#4ade80",
    warningAccent: "#fb7185",
    textPrimary: "#faf5ff",
    textSecondary: "#e9d5ff",
    textMuted: "#c4b5fd",
  },
  astronomy: {
    domainId: "astronomy",
    name: "Deep Space Observatory",
    bgTop: "#02040d",
    bgBottom: "#0b1126",
    panelFill: "#0b1224",
    panelBorder: "#fbbf24",
    gridColor: "#1e293b",
    axisColor: "#cbd5e1",
    primaryAccent: "#fbbf24",
    secondaryAccent: "#60a5fa",
    tertiaryAccent: "#34d399",
    warningAccent: "#f87171",
    textPrimary: "#f8fafc",
    textSecondary: "#fde68a",
    textMuted: "#94a3b8",
  },
  computer_science: {
    domainId: "computer_science",
    name: "Silicon Logic Lab",
    bgTop: "#04120e",
    bgBottom: "#0a221c",
    panelFill: "#0c1f1a",
    panelBorder: "#10b981",
    gridColor: "#14532d",
    axisColor: "#a7f3d0",
    primaryAccent: "#10b981",
    secondaryAccent: "#38bdf8",
    tertiaryAccent: "#f59e0b",
    warningAccent: "#f43f5e",
    textPrimary: "#ecfdf5",
    textSecondary: "#a7f3d0",
    textMuted: "#6ee7b7",
  },
  algorithms: {
    domainId: "algorithms",
    name: "Cyber-Lab Speed Duel",
    bgTop: "#030712",
    bgBottom: "#0f172a",
    panelFill: "#0f172a",
    panelBorder: "#22d3ee",
    gridColor: "#1e293b",
    axisColor: "#94a3b8",
    primaryAccent: "#22d3ee",
    secondaryAccent: "#f59e0b",
    tertiaryAccent: "#4ade80",
    warningAccent: "#ef4444",
    textPrimary: "#f8fafc",
    textSecondary: "#cffafe",
    textMuted: "#94a3b8",
  },
  engineering: {
    domainId: "engineering",
    name: "CAD Technical Slate",
    bgTop: "#0f172a",
    bgBottom: "#1e293b",
    panelFill: "#1e293b",
    panelBorder: "#fb923c",
    gridColor: "#334155",
    axisColor: "#cbd5e1",
    primaryAccent: "#fb923c",
    secondaryAccent: "#38bdf8",
    tertiaryAccent: "#a3e635",
    warningAccent: "#ef4444",
    textPrimary: "#f8fafc",
    textSecondary: "#fed7aa",
    textMuted: "#94a3b8",
  },
  geography: {
    domainId: "geography",
    name: "Cartographic Atlas",
    bgTop: "#071824",
    bgBottom: "#0f2e3d",
    panelFill: "#0d2533",
    panelBorder: "#38bdf8",
    gridColor: "#164e63",
    axisColor: "#bae6fd",
    primaryAccent: "#38bdf8",
    secondaryAccent: "#4ade80",
    tertiaryAccent: "#facc15",
    warningAccent: "#f97316",
    textPrimary: "#f0f9ff",
    textSecondary: "#bae6fd",
    textMuted: "#7dd3fc",
  },
  economics: {
    domainId: "economics",
    name: "Macro Analytic Slate",
    bgTop: "#0b1120",
    bgBottom: "#172554",
    panelFill: "#111827",
    panelBorder: "#60a5fa",
    gridColor: "#1e3a8a",
    axisColor: "#cbd5e1",
    primaryAccent: "#60a5fa",
    secondaryAccent: "#34d399",
    tertiaryAccent: "#fbbf24",
    warningAccent: "#f87171",
    textPrimary: "#f8fafc",
    textSecondary: "#bfdbfe",
    textMuted: "#93c5fd",
  },
};

export function getDomainTheme(domainId: DomainId): M44DomainTheme {
  return M44_DOMAIN_THEMES[domainId] ?? M44_DOMAIN_THEMES.mathematics;
}

export function parseHexColor(hex: string): { r: number; g: number; b: number; a: number } {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    const r = parseInt(clean[0]! + clean[0]!, 16);
    const g = parseInt(clean[1]! + clean[1]!, 16);
    const b = parseInt(clean[2]! + clean[2]!, 16);
    return { r, g, b, a: 255 };
  }
  if (clean.length === 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
      a: 255,
    };
  }
  if (clean.length === 8) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
      a: parseInt(clean.slice(6, 8), 16),
    };
  }
  return { r: 248, g: 250, b: 252, a: 255 };
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = parseHexColor(hex);
  const toLin = (c: number): number => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

/** WCAG 2.1 contrast ratio in [1, 21]. Normal text should be >= 4.5, large >= 3.0. */
export function contrastRatioHex(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return Number(((hi + 0.05) / (lo + 0.05)).toFixed(2));
}

export interface LabeledBox {
  id: string;
  text: string;
  rect: M44Rect;
}

export function rectsOverlap(a: M44Rect, b: M44Rect, padding = 2): boolean {
  return (
    a.x < b.x + b.w - padding &&
    a.x + a.w > b.x + padding &&
    a.y < b.y + b.h - padding &&
    a.y + a.h > b.y + padding
  );
}

export function detectLabelCollisions(boxes: LabeledBox[]): Array<{ a: string; b: string }> {
  const hits: Array<{ a: string; b: string }> = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (rectsOverlap(boxes[i]!.rect, boxes[j]!.rect)) {
        hits.push({ a: boxes[i]!.id, b: boxes[j]!.id });
      }
    }
  }
  return hits;
}

export function checkSafeZoneContainment(
  rect: M44Rect,
  safeZones: M44SafeZones,
  allowSubtitleZone = false
): { ok: boolean; reason?: string } {
  if (rect.x < 0 || rect.y < 0 || rect.x + rect.w > safeZones.width || rect.y + rect.h > safeZones.height) {
    return { ok: false, reason: "Element extends outside canvas bounds" };
  }
  if (!allowSubtitleZone && rectsOverlap(rect, safeZones.subtitleZone, 0)) {
    return { ok: false, reason: "Element collides with bottom subtitle safe zone" };
  }
  return { ok: true };
}
