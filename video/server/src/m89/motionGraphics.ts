/**
 * M8.9 — Domain-Aware FFmpeg Motion Graphics Builder
 *
 * Generates rich, animated, broadcast-grade FFmpeg filtergraphs for 9:16, 16:9, and 1:1
 * educational videos using native FFmpeg `gradients`, `drawbox`, `drawtext`, and `fade`
 * with Windows Segoe UI / Consolas fonts (zero external npm dependencies).
 *
 * Supports full Vietnamese localization (default `vi`) and UTF-8 `textfile=` rendering
 * so Vietnamese diacritics and punctuation render cleanly without filtergraph escaping issues.
 */
import fs from "node:fs";
import path from "node:path";
import type { M87ComposedExperience, M87ComposedScene } from "../m87/types.js";
import {
  DEFAULT_M89_VIDEO_LOCALE,
  formatHeaderPillText,
  getCenterpieceStrings,
  localizeMetricLabel,
  localizeMetricValue,
  localizeSceneContent,
  localizeTopicTitle,
  resolveDomainBadgeLabel,
  type M89VideoLocale,
  type VisualDomainBadgeKey,
} from "./videoLocalization.js";

export type VisualDomainKind =
  | "algorithms"
  | "mathematics"
  | "physics"
  | "cryptography"
  | "ai"
  | "biology";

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
  "·": "|",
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
  const candidates: Record<typeof kind, string[]> = {
    bold: ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf"],
    regular: ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"],
    mono: ["C:/Windows/Fonts/consola.ttf", "C:/Windows/Fonts/cour.ttf"],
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
    out = out.slice(0, Math.max(8, maxLen - 3)).trimEnd() + "...";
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
  const t = topic.toLowerCase();
  const d = `${domain} ${topic}`.toLowerCase();
  if (/crypto|bitcoin|hash|sha-?256|blockchain|cipher|rsa|aes|mật mã/.test(d)) {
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
  if (/physics|projectile|orbit|gravity|wave|quantum|astronomy|planet|optics|mechanics|vật lý|thiên văn|ném xiên/.test(d)) {
    const badgeKey: VisualDomainBadgeKey = /astronomy|planet|orbit|thiên văn|quỹ đạo hành tinh/.test(d)
      ? "astronomy"
      : "physics";
    return {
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
  if (/biology|chemistry|dna|cell|molecule|atom|genetics|enzyme|protein|sinh học|hóa học|quang hợp/.test(d)) {
    const badgeKey: VisualDomainBadgeKey = /chemistry|molecule|atom|hóa học|phản ứng/.test(d)
      ? "chemistry"
      : "biology";
    return {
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
  if (/math|calculus|derivative|integral|algebra|geometry|matrix|fourier|trigonometry|toán học|giải tích/.test(d)) {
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
  if (opts.enable) {
    parts.push(`enable='${opts.enable}'`);
  }
  return `drawtext=${parts.join(":")}`;
}

interface StageRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function buildDomainCenterpiece(params: {
  ctx: DrawTextContext;
  theme: DomainTheme;
  locale: M89VideoLocale;
  stage: StageRect;
  dur: number;
  sceneIndex: number;
  scene: M87ComposedScene;
  fontBold: string | null;
  fontMono: string | null;
}): string[] {
  const { ctx, theme, locale, stage, dur, sceneIndex, fontBold, fontMono } = params;
  const f: string[] = [];
  const dStr = dur.toFixed(2);
  const cp = getCenterpieceStrings(locale);

  // Stage glass card + subtle accent top border + inner grid
  f.push(`drawbox=x=${stage.x}:y=${stage.y}:w=${stage.w}:h=${stage.h}:color=${theme.cardBg}@0.82:t=fill`);
  f.push(`drawbox=x=${stage.x}:y=${stage.y}:w=${stage.w}:h=4:color=0x${theme.accent}@0.95:t=fill`);
  f.push(`drawbox=x=${stage.x}:y=${stage.y}:w=${stage.w}:h=${stage.h}:color=0x${theme.accent}@0.28:t=2`);

  // Subtle background grid lines inside stage
  for (let g = 1; g <= 3; g++) {
    const gy = Math.round(stage.y + (stage.h * g) / 4);
    f.push(`drawbox=x=${stage.x + 12}:y=${gy}:w=${stage.w - 24}:h=1:color=0x94a3b8@0.12:t=fill`);
  }

  const innerX = stage.x + Math.round(stage.w * 0.06);
  const innerW = Math.round(stage.w * 0.88);
  const innerY = stage.y + Math.round(stage.h * 0.16);
  const innerH = Math.round(stage.h * 0.72);
  const labelSize = Math.max(13, Math.round(stage.h * 0.052));

  switch (theme.kind) {
    case "algorithms": {
      const lbl = drawTextFilter(ctx, fontMono, cp.algorithmsHeader, {
        x: innerX,
        y: stage.y + Math.round(stage.h * 0.045),
        fontsize: labelSize,
        fontcolor: `0x${theme.accent}`,
      });
      if (lbl) f.push(lbl);

      const bars = 8;
      const gap = Math.max(8, Math.round(innerW * 0.025));
      const barW = Math.max(14, Math.floor((innerW - gap * (bars - 1)) / bars));
      const baseLineY = innerY + innerH - 18;
      const stepDur = dur / bars;

      for (let b = 0; b < bars; b++) {
        const val = 28 + (((b * 23 + sceneIndex * 19 + 11) % 68));
        const bh = Math.max(24, Math.round(((innerH - 32) * val) / 100));
        const bx = innerX + b * (barW + gap);
        const by = baseLineY - bh;
        const t0 = (b * stepDur).toFixed(2);
        const t1 = ((b + 1) * stepDur).toFixed(2);

        // Base bar
        f.push(`drawbox=x=${bx}:y=${by}:w=${barW}:h=${bh}:color=0x334155@0.9:t=fill`);
        // Active sweep highlight bar
        f.push(
          `drawbox=x=${bx}:y=${by}:w=${barW}:h=${bh}:color=0x${theme.accent}@0.95:t=fill:enable='between(t,${t0},${t1})'`
        );
        // Sorted prefix glow
        if (b < bars - 1) {
          f.push(
            `drawbox=x=${bx}:y=${by}:w=${barW}:h=6:color=0x${theme.accentAlt}@0.9:t=fill:enable='gte(t,${t1})'`
          );
        }
      }
      // Animated scanner cursor sweeping across array
      const curW = Math.max(16, barW);
      f.push(
        `drawbox=x='${innerX}+floor(${Math.max(1, innerW - curW)}*min(1,t/${dStr}))':y=${baseLineY + 6}:w=${curW}:h=6:color=0x${theme.accentAlt}@0.95:t=fill`
      );
      break;
    }

    case "mathematics": {
      const lbl = drawTextFilter(ctx, fontMono, cp.mathematicsHeader, {
        x: innerX,
        y: stage.y + Math.round(stage.h * 0.045),
        fontsize: labelSize,
        fontcolor: `0x${theme.accent}`,
      });
      if (lbl) f.push(lbl);

      const cx = innerX + Math.round(innerW * 0.12);
      const cy = innerY + Math.round(innerH * 0.54);
      // Coordinate axes
      f.push(`drawbox=x=${innerX}:y=${cy}:w=${innerW}:h=2:color=0x94a3b8@0.55:t=fill`);
      f.push(`drawbox=x=${cx}:y=${innerY}:w=2:h=${innerH}:color=0x94a3b8@0.55:t=fill`);

      // Plotted sine/polynomial curve points
      const pts = 24;
      const amp = Math.round(innerH * 0.34);
      const phase = sceneIndex * 0.7;
      for (let p = 0; p <= pts; p++) {
        const u = p / pts;
        const px = Math.round(innerX + u * innerW);
        const py = Math.round(cy - Math.sin(u * Math.PI * 2 + phase) * amp);
        f.push(`drawbox=x=${px - 3}:y=${py - 3}:w=7:h=7:color=0x${theme.accent}@0.88:t=fill`);
      }

      // Animated moving point gliding along f(x)
      const dotR = 14;
      f.push(
        `drawbox=x='${innerX}+floor(${innerW}*min(1,t/${dStr}))-${Math.floor(dotR / 2)}':y='${cy}-floor(${amp}*sin(2*PI*t/${dStr}+${phase.toFixed(2)}))-${Math.floor(dotR / 2)}':w=${dotR}:h=${dotR}:color=0x${theme.accentAlt}@1.0:t=fill`
      );
      // Vertical drop-line to x-axis
      f.push(
        `drawbox=x='${innerX}+floor(${innerW}*min(1,t/${dStr}))':y=${innerY + 8}:w=2:h=${innerH - 16}:color=0x${theme.accentAlt}@0.35:t=fill`
      );
      break;
    }

    case "physics": {
      const header = theme.badgeKey === "astronomy" ? cp.astronomyHeader : cp.physicsHeader;
      const lbl = drawTextFilter(ctx, fontMono, header, {
        x: innerX,
        y: stage.y + Math.round(stage.h * 0.045),
        fontsize: labelSize,
        fontcolor: `0x${theme.accent}`,
      });
      if (lbl) f.push(lbl);

      const cx = stage.x + Math.round(stage.w * 0.5);
      const cy = innerY + Math.round(innerH * 0.52);
      const rx = Math.round(innerW * 0.4);
      const ry = Math.round(innerH * 0.36);

      // Orbital ring markers
      const segs = 24;
      for (let s = 0; s < segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        const ox = Math.round(cx + Math.cos(ang) * rx);
        const oy = Math.round(cy + Math.sin(ang) * ry);
        f.push(`drawbox=x=${ox - 2}:y=${oy - 2}:w=4:h=4:color=0x${theme.accent}@0.45:t=fill`);
      }

      // Central attractor glow
      f.push(`drawbox=x=${cx - 16}:y=${cy - 16}:w=32:h=32:color=0x${theme.accent}@0.35:t=fill`);
      f.push(`drawbox=x=${cx - 9}:y=${cy - 9}:w=18:h=18:color=0x${theme.accentAlt}@0.95:t=fill`);

      // Animated orbiting body 1
      f.push(
        `drawbox=x='${cx}+floor(${rx}*cos(2*PI*t/${dStr}))-9':y='${cy}+floor(${ry}*sin(2*PI*t/${dStr}))-9':w=18:h=18:color=0xffffff@0.98:t=fill`
      );
      // Secondary counter-phase satellite
      f.push(
        `drawbox=x='${cx}+floor(${Math.round(rx * 0.58)}*cos(4*PI*t/${dStr}+1.2))-6':y='${cy}+floor(${Math.round(ry * 0.58)}*sin(4*PI*t/${dStr}+1.2))-6':w=12:h=12:color=0x${theme.accent}@0.95:t=fill`
      );
      break;
    }

    case "cryptography": {
      const lbl = drawTextFilter(ctx, fontMono, cp.cryptographyHeader, {
        x: innerX,
        y: stage.y + Math.round(stage.h * 0.045),
        fontsize: labelSize,
        fontcolor: `0x${theme.accent}`,
      });
      if (lbl) f.push(lbl);

      const boxW = Math.round(innerW * 0.27);
      const boxH = Math.round(innerH * 0.42);
      const boxY = innerY + Math.round(innerH * 0.16);
      const gap = Math.round((innerW - boxW * 3) / 2);
      const labels = cp.cryptoStages;

      for (let i = 0; i < 3; i++) {
        const bx = innerX + i * (boxW + gap);
        f.push(`drawbox=x=${bx}:y=${boxY}:w=${boxW}:h=${boxH}:color=0x1e293b@0.92:t=fill`);
        f.push(`drawbox=x=${bx}:y=${boxY}:w=${boxW}:h=${boxH}:color=0x${theme.accent}@0.8:t=2`);
        const t = drawTextFilter(ctx, fontBold, labels[i]!, {
          x: `${bx}+(${boxW}-text_w)/2`,
          y: boxY + Math.round(boxH * 0.36),
          fontsize: Math.max(13, Math.round(boxH * 0.22)),
          fontcolor: "0xffffff",
        });
        if (t) f.push(t);
        if (i < 2) {
          f.push(
            `drawbox=x=${bx + boxW + 2}:y=${boxY + Math.round(boxH / 2) - 2}:w=${Math.max(6, gap - 4)}:h=4:color=0x${theme.accentAlt}@0.75:t=fill`
          );
        }
      }

      // Animated data packet gliding across pipeline
      const pktW = Math.max(16, Math.round(boxW * 0.24));
      f.push(
        `drawbox=x='${innerX}+floor(${Math.max(1, innerW - pktW)}*mod(t*0.65,1))':y=${boxY + boxH + 14}:w=${pktW}:h=8:color=0x${theme.accent}@0.98:t=fill`
      );
      const digest = drawTextFilter(
        ctx,
        fontMono,
        `0000a9f3e7c1...9b4${sceneIndex}d2 ${cp.cryptoVerifiedSuffix}`,
        {
          x: innerX,
          y: boxY + boxH + 30,
          fontsize: Math.max(13, labelSize),
          fontcolor: `0x${theme.accentAlt}`,
        }
      );
      if (digest) f.push(digest);
      break;
    }

    case "ai": {
      const lbl = drawTextFilter(ctx, fontMono, cp.aiHeader, {
        x: innerX,
        y: stage.y + Math.round(stage.h * 0.045),
        fontsize: labelSize,
        fontcolor: `0x${theme.accent}`,
      });
      if (lbl) f.push(lbl);

      const layers = [3, 4, 2];
      const layerXs = [
        innerX + Math.round(innerW * 0.14),
        innerX + Math.round(innerW * 0.5),
        innerX + Math.round(innerW * 0.86),
      ];
      const nodeR = Math.max(12, Math.round(Math.min(innerW, innerH) * 0.07));
      const coords: Array<Array<{ x: number; y: number }>> = [];

      for (let l = 0; l < layers.length; l++) {
        const count = layers[l]!;
        const pts: Array<{ x: number; y: number }> = [];
        for (let n = 0; n < count; n++) {
          const ny = innerY + Math.round(((n + 1) * innerH) / (count + 1));
          pts.push({ x: layerXs[l]!, y: ny });
        }
        coords.push(pts);
      }

      // Horizontal synapse bands
      for (let l = 0; l < coords.length - 1; l++) {
        const x1 = layerXs[l]!;
        const x2 = layerXs[l + 1]!;
        for (const a of coords[l]!) {
          f.push(`drawbox=x=${x1}:y=${a.y}:w=${x2 - x1}:h=2:color=0x${theme.accent}@0.25:t=fill`);
        }
      }

      // Animated forward propagation pulse sweeping left -> right
      const span = layerXs[2]! - layerXs[0]!;
      f.push(
        `drawbox=x='${layerXs[0]!}+floor(${span}*mod(t*0.55,1))-6':y=${innerY + 6}:w=12:h=${innerH - 12}:color=0x${theme.accentAlt}@0.28:t=fill`
      );

      // Draw neuron nodes
      for (let l = 0; l < coords.length; l++) {
        const color = l === 1 ? theme.accent : theme.accentAlt;
        for (const p of coords[l]!) {
          f.push(
            `drawbox=x=${p.x - Math.floor(nodeR / 2)}:y=${p.y - Math.floor(nodeR / 2)}:w=${nodeR}:h=${nodeR}:color=0x${color}@0.95:t=fill`
          );
        }
      }
      break;
    }

    case "biology": {
      const header = theme.badgeKey === "chemistry" ? cp.chemistryHeader : cp.biologyHeader;
      const lbl = drawTextFilter(ctx, fontMono, header, {
        x: innerX,
        y: stage.y + Math.round(stage.h * 0.045),
        fontsize: labelSize,
        fontcolor: `0x${theme.accent}`,
      });
      if (lbl) f.push(lbl);

      const cx = stage.x + Math.round(stage.w * 0.5);
      const cy = innerY + Math.round(innerH * 0.52);
      const rad = Math.round(Math.min(innerW, innerH) * 0.34);

      // Central nucleus
      f.push(`drawbox=x=${cx - 18}:y=${cy - 18}:w=36:h=36:color=0x${theme.accent}@0.88:t=fill`);

      // 6 bonded satellite nodes
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        const nx = Math.round(cx + Math.cos(ang) * rad);
        const ny = Math.round(cy + Math.sin(ang) * rad);
        f.push(`drawbox=x=${nx - 10}:y=${ny - 10}:w=20:h=20:color=0x${theme.accentAlt}@0.85:t=fill`);
      }

      // Animated orbital electron / signal molecule
      f.push(
        `drawbox=x='${cx}+floor(${rad}*cos(2*PI*t/${dStr}))-8':y='${cy}+floor(${rad}*sin(2*PI*t/${dStr}))-8':w=16:h=16:color=0xffffff@0.98:t=fill`
      );
      break;
    }
  }

  return f;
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
}

export interface SceneFilterGraphResult {
  lavfiSource: string;
  vf: string;
  renderedTexts: string[];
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

  const fontBold = resolveFontPath("bold");
  const fontReg = resolveFontPath("regular");
  const fontMono = resolveFontPath("mono");

  const isPortrait = height > width;
  const padX = Math.round(width * 0.06);
  const contentW = width - padX * 2;
  const durStr = sceneDurationSec.toFixed(2);
  const totalDurStr = Math.max(0.5, totalDurationSec).toFixed(2);
  const startOffStr = sceneStartOffsetSec.toFixed(2);

  // Subtle dark studio gradient background
  const lavfiSource = `gradients=s=${width}x${height}:c0=${theme.gradStart}:c1=${theme.gradEnd}:x0=0:y0=0:x1=${width}:y1=${height}:r=${fps}:d=${durStr}`;

  const filters: string[] = [];

  // Top & bottom subtle vignette/safe-zone framing
  const topBarH = Math.round(height * 0.075);
  const botBarH = Math.round(height * 0.085);
  filters.push(`drawbox=x=0:y=0:w=${width}:h=${topBarH}:color=0x000000@0.28:t=fill`);
  filters.push(`drawbox=x=0:y=${height - botBarH}:w=${width}:h=${botBarH}:color=0x000000@0.35:t=fill`);

  // Header pill: LĨNH VỰC: <DOMAIN> | CẢNH i/N (left) + Brand badge (right)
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
  filters.push(`drawbox=x=${padX}:y=${pillY}:w=5:h=${pillH}:color=0x${theme.accent}@0.98:t=fill`);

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

  // Topic Title (bold, wrapped)
  const titleFontSize = Math.max(24, Math.round((isPortrait ? width : height) * (isPortrait ? 0.050 : 0.050)));
  const titleY = pillY + pillH + Math.round(height * 0.018);
  const titleLines = wrapTextLines(localizedTitle, isPortrait ? 28 : 46, 2);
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

  // Scene headline + takeaway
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

  // Localize metric cards
  const localizedMetrics: Array<[string, string]> = metrics
    .slice(0, 4)
    .map(([k, v]) => [localizeMetricLabel(k, locale), localizeMetricValue(v, locale)]);

  // Responsive stage + metrics layout
  const stageTop = purposeY + Math.round(purposeSize * 1.55);
  const captionTop = Math.round(height * (isPortrait ? 0.80 : 0.80));
  const captionH = Math.round(height * (isPortrait ? 0.105 : 0.11));

  if (isPortrait) {
    const stageH = Math.max(180, Math.round(height * 0.30));
    filters.push(
      ...buildDomainCenterpiece({
        ctx,
        theme,
        locale,
        stage: { x: padX, y: stageTop, w: contentW, h: stageH },
        dur: sceneDurationSec,
        sceneIndex,
        scene,
        fontBold,
        fontMono,
      })
    );

    // 2x2 Telemetry metric cards below stage
    const metricsTop = stageTop + stageH + Math.round(height * 0.022);
    const availH = Math.max(90, captionTop - metricsTop - Math.round(height * 0.02));
    const cardGap = 12;
    const cols = 2;
    const rows = localizedMetrics.length > 2 ? 2 : 1;
    const cardW = Math.floor((contentW - cardGap * (cols - 1)) / cols);
    const cardH = Math.min(92, Math.floor((availH - cardGap * (rows - 1)) / rows));

    localizedMetrics.forEach(([k, v], idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = padX + col * (cardW + cardGap);
      const cy = metricsTop + row * (cardH + cardGap);
      if (cy + cardH <= captionTop - 8) {
        filters.push(`drawbox=x=${cx}:y=${cy}:w=${cardW}:h=${cardH}:color=0x0f172a@0.82:t=fill`);
        filters.push(`drawbox=x=${cx}:y=${cy}:w=4:h=${cardH}:color=0x${theme.accent}@0.9:t=fill`);
        const kDt = drawTextFilter(ctx, fontMono, k, {
          x: cx + 14,
          y: cy + 10,
          fontsize: Math.max(12, Math.round(cardH * 0.18)),
          fontcolor: "0x94a3b8",
        });
        const vDt = drawTextFilter(ctx, fontBold, v, {
          x: cx + 14,
          y: cy + Math.round(cardH * 0.42),
          fontsize: Math.max(16, Math.round(cardH * 0.28)),
          fontcolor: "0xffffff",
        });
        if (kDt) filters.push(kDt);
        if (vDt) filters.push(vDt);
      }
    });
  } else {
    // Landscape / Square: stage on left, metric cards on right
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
        scene,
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

  // Synced on-screen captions from localized scene.subtitleCues
  filters.push(`drawbox=x=${padX}:y=${captionTop}:w=${contentW}:h=${captionH}:color=0x020617@0.78:t=fill`);
  filters.push(`drawbox=x=${padX}:y=${captionTop}:w=${contentW}:h=2:color=0x${theme.accent}@0.45:t=fill`);

  const cues =
    localizedScene.subtitleCues.length > 0
      ? localizedScene.subtitleCues
      : [{ startSec: 0, endSec: sceneDurationSec, text: purposeText || localizedScene.title }];

  const capFontSize = Math.max(15, Math.round(captionH * (isPortrait ? 0.22 : 0.28)));
  const maxCapChars = isPortrait ? 38 : 72;

  for (const cue of cues.slice(0, 4)) {
    const cStart = Math.max(0, Math.min(sceneDurationSec - 0.1, Number(cue.startSec) || 0));
    const cEnd = Math.max(cStart + 0.3, Math.min(sceneDurationSec, Number(cue.endSec) || sceneDurationSec));
    const lines = wrapTextLines(cue.text, maxCapChars, 2);
    lines.forEach((line, li) => {
      const dt = drawTextFilter(ctx, fontReg, line, {
        x: padX + 18,
        y: captionTop + Math.round(captionH * 0.2) + li * Math.round(capFontSize * 1.28),
        fontsize: capFontSize,
        fontcolor: "0xf8fafc",
        enable: `between(t,${cStart.toFixed(2)},${cEnd.toFixed(2)})`,
      });
      if (dt) filters.push(dt);
    });
  }

  // Global animated timeline progress bar
  const progY = height - Math.round(botBarH * 0.52);
  const progH = 8;
  filters.push(`drawbox=x=${padX}:y=${progY}:w=${contentW}:h=${progH}:color=0x1e293b@0.9:t=fill`);
  filters.push(
    `drawbox=x=${padX}:y=${progY}:w='max(12,floor(${contentW}*min(1,(${startOffStr}+t)/${totalDurStr})))':h=${progH}:color=0x${theme.accent}@0.98:t=fill`
  );

  // Subtle footer brand signature below progress bar (MathBits stays untranslated)
  if (brandLabel) {
    const footerSize = Math.max(12, Math.round(botBarH * 0.18));
    const footerTop = progY + progH;
    const footerY = footerTop + Math.max(4, Math.round((height - footerTop - footerSize) / 2));
    const footerDt = drawTextFilter(ctx, fontMono, brandLabel, {
      x: `${padX + contentW}-text_w`,
      y: Math.min(height - footerSize - 4, footerY),
      fontsize: footerSize,
      fontcolor: "0x94a3b8@0.85",
    });
    if (footerDt) filters.push(footerDt);
  }

  // Smooth scene fade in/out transitions
  const fadeDur = Math.min(0.32, sceneDurationSec / 5);
  const fadeOutStart = Math.max(0.1, sceneDurationSec - fadeDur);
  filters.push(`fade=t=in:st=0:d=${fadeDur.toFixed(2)}`);
  filters.push(`fade=t=out:st=${fadeOutStart.toFixed(2)}:d=${fadeDur.toFixed(2)}`);

  return {
    lavfiSource,
    vf: filters.join(","),
    renderedTexts: ctx.renderedTexts,
  };
}
