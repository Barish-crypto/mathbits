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
import type { SceneSimulationSnapshot } from "./sceneSimulationStates.js";
import {
  DEFAULT_M89_VIDEO_LOCALE,
  formatHeaderPillText,
  getCenterpieceStrings,
  getSceneEditorialCue,
  localizeMetricLabel,
  localizeMetricValue,
  localizeSceneContent,
  localizeTopicTitle,
  resolveDomainBadgeLabel,
  type M89VideoLocale,
  type VisualDomainBadgeKey,
} from "./videoLocalization.js";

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
  const { ctx, theme, locale, stage, dur, sceneIndex, totalScenes, scene, experience, modelOutputs, simulationSnapshot, fontBold, fontMono } = params;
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
      const isAStar = /a\*|astar|pathfinding/i.test(`${experience.topic} ${experience.title} ${scene.sceneId}`);
      if (isAStar) {
        // Dedicated 2D A* Navigation Grid Visualization driven by real M8.2 sim_astar_pathfinding state when present
        const lbl = drawTextFilter(ctx, fontMono, cp.astarHeader, {
          x: innerX,
          y: stage.y + Math.round(stage.h * 0.045),
          fontsize: labelSize,
          fontcolor: `0x${theme.accent}`,
        });
        if (lbl) f.push(lbl);

        const realGrid = simulationSnapshot?.astarGrid;
        const cols = realGrid ? realGrid.gridSize : 7;
        const rows = realGrid ? realGrid.gridSize : 6;
        const cellGap = realGrid ? 4 : 5;
        const cellW = Math.max(14, Math.floor((innerW - cellGap * (cols - 1)) / cols));
        const cellH = Math.max(14, Math.floor((innerH - 28 - cellGap * (rows - 1)) / rows));
        const gridW = cols * cellW + (cols - 1) * cellGap;
        const gridX = innerX + Math.floor((innerW - gridW) / 2);
        const gridY = innerY + 2;

        const wallSet = new Set(
          realGrid
            ? realGrid.obstacles
            : sceneIndex >= 2 || /obstacle/i.test(scene.sceneId)
              ? ["2:0", "2:1", "2:2", "2:3", "2:4", "4:2", "4:3", "4:4", "4:5"]
              : ["3:1", "3:2"]
        );
        const closedSet = new Set(realGrid ? realGrid.closedSet : []);
        const openSet = new Set(realGrid ? realGrid.openSet : []);
        const pathKeys = realGrid
          ? realGrid.reconstructedPath
          : (sceneIndex >= 2 || /obstacle/i.test(scene.sceneId)
              ? [
                  "0:0", "0:1", "0:2", "0:3", "0:4", "0:5",
                  "1:5", "2:5", "3:5", "3:4", "3:3", "3:2", "3:1",
                  "4:1", "5:1", "5:2", "5:3", "5:4", "5:5", "6:5",
                ]
              : [
                  "0:0", "1:0", "2:0", "2:1", "2:2", "2:3",
                  "3:3", "4:3", "4:4", "5:4", "5:5", "6:5",
                ]);
        const pathIndex = new Map(pathKeys.map((k, idx) => [k, idx]));
        const startX = realGrid ? realGrid.start.x : 0;
        const startY = realGrid ? realGrid.start.y : 0;
        const goalX = realGrid ? realGrid.goal.x : cols - 1;
        const goalY = realGrid ? realGrid.goal.y : rows - 1;

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cx = gridX + c * (cellW + cellGap);
            const cy = gridY + r * (cellH + cellGap);
            const key = `${c}:${r}`;
            const isStart = c === startX && r === startY;
            const isGoal = c === goalX && r === goalY;
            const isWall = wallSet.has(key);
            const isClosed = closedSet.has(key);
            const isOpen = openSet.has(key);
            const isCurrent = realGrid?.currentNode === key;
            const pIdx = pathIndex.get(key);

            const baseColor = isWall
              ? "0xef4444@0.82"
              : isStart
                ? "0x22d3ee@0.98"
                : isGoal
                  ? "0x10b981@0.98"
                  : isCurrent
                    ? "0xf43f5e@0.95"
                    : isOpen
                      ? "0x0ea5e9@0.55"
                      : "0x1e293b@0.90";
            f.push(`drawbox=x=${cx}:y=${cy}:w=${cellW}:h=${cellH}:color=${baseColor}:t=fill`);

            // Closed-set cells illuminate progressively in first half of scene
            if (!isWall && !isStart && !isGoal && (realGrid ? isClosed : true)) {
              const dist = Math.abs(c - startX) + Math.abs(r - startY);
              const tExp = Math.min(dur * 0.48, (dist / (cols + rows)) * dur * 0.48).toFixed(2);
              f.push(
                `drawbox=x=${cx}:y=${cy}:w=${cellW}:h=${cellH}:color=0x38bdf8@0.42:t=fill:enable='gte(t,${tExp})'`
              );
            }

            // Reconstructed optimal path illuminates sequentially in second half of scene
            if (pIdx !== undefined && !isStart && !isGoal) {
              const tPath = (dur * 0.32 + (pIdx / Math.max(1, pathKeys.length)) * dur * 0.50).toFixed(2);
              f.push(
                `drawbox=x=${cx}:y=${cy}:w=${cellW}:h=${cellH}:color=0xf59e0b@0.95:t=fill:enable='gte(t,${tPath})'`
              );
            }
          }
        }

        // Continuous animated frontier scanner line below grid (eliminates static-frame freeze flags)
        const scanY = gridY + rows * (cellH + cellGap) + 2;
        const scanW = Math.max(24, Math.round(gridW * 0.22));
        f.push(
          `drawbox=x='${gridX}+floor(${Math.max(1, gridW - scanW)}*mod(t*0.65,1))':y=${scanY}:w=${scanW}:h=4:color=0x${theme.accent}@0.95:t=fill`
        );

        const openCnt = Number(modelOutputs.openSetCount ?? openSet.size);
        const closedCnt = Number(modelOutputs.closedSetCount ?? closedSet.size);
        const pLen = Number(modelOutputs.pathLength ?? pathKeys.length);
        const legend = `S(${startX},${startY})->G(${goalX},${goalY}) | Open:${openCnt} Closed:${closedCnt} Path:${pLen}`;
        const legDt = drawTextFilter(ctx, fontMono, legend, {
          x: innerX,
          y: scanY + 7,
          fontsize: Math.max(12, labelSize - 1),
          fontcolor: realGrid?.searchStatus === "path_found" ? "0x34d399" : `0x${theme.accentAlt}`,
        });
        if (legDt) f.push(legDt);
        break;
      }

      if (simulationSnapshot?.sortingData) {
        const sd = simulationSnapshot.sortingData;
        const lbl = drawTextFilter(ctx, fontMono, cp.sortingHeader, {
          x: innerX,
          y: stage.y + Math.round(stage.h * 0.045),
          fontsize: labelSize,
          fontcolor: `0x${theme.accent}`,
        });
        if (lbl) f.push(lbl);

        const arr = sd.array;
        const bars = Math.max(1, arr.length);
        const maxVal = Math.max(1, ...arr);
        const gap = Math.max(8, Math.round(innerW * 0.025));
        const barW = Math.max(18, Math.floor((innerW - gap * (bars - 1)) / bars));
        const chartH = innerH - 44;
        const baseLineY = innerY + chartH + 10;
        const stepDur = dur / bars;
        const [actLo, actHi] = sd.activeRange;

        for (let b = 0; b < bars; b++) {
          const val = arr[b]!;
          const bh = Math.max(20, Math.round(((chartH - 18) * val) / maxVal));
          const bx = innerX + b * (barW + gap);
          const by = baseLineY - bh;
          const isInActive = b >= actLo && b <= actHi;
          const t0 = (b * stepDur).toFixed(2);
          const t1 = ((b + 1) * stepDur).toFixed(2);

          const baseCol = sd.isFinalSorted
            ? "0x10b981@0.88"
            : isInActive
              ? `0x${theme.accent}@0.75`
              : "0x334155@0.92";
          f.push(`drawbox=x=${bx}:y=${by}:w=${barW}:h=${bh}:color=${baseCol}:t=fill`);
          // Active animated comparison highlight sweeping through elements
          f.push(
            `drawbox=x=${bx}:y=${by}:w=${barW}:h=${bh}:color=0xf59e0b@0.95:t=fill:enable='between(t,${t0},${t1})'`
          );
          if (sd.isFinalSorted) {
            f.push(`drawbox=x=${bx}:y=${by}:w=${barW}:h=5:color=0x34d399@0.98:t=fill`);
          }
          // Numeric value label directly above each bar
          const valDt = drawTextFilter(ctx, fontMono, String(val), {
            x: `${bx}+(${barW}-text_w)/2`,
            y: Math.max(innerY - 2, by - 17),
            fontsize: Math.max(12, Math.min(15, Math.round(barW * 0.42))),
            fontcolor: sd.isFinalSorted ? "0x6ee7b7" : "0xf8fafc",
          });
          if (valDt) f.push(valDt);
        }

        // Midpoint divide line when splitting subarrays
        if (typeof sd.splitMid === "number" && sd.splitMid > 0 && sd.splitMid < bars) {
          const midX = innerX + sd.splitMid * (barW + gap) - Math.floor(gap / 2);
          f.push(`drawbox=x=${midX}:y=${innerY + 2}:w=3:h=${chartH + 10}:color=0xf59e0b@0.92:t=fill`);
        }

        // Continuous animated comparison scanner bar below baseline
        const scanW = Math.max(24, Math.round(innerW * 0.20));
        f.push(
          `drawbox=x='${innerX}+floor(${Math.max(1, innerW - scanW)}*mod(t*0.65,1))':y=${baseLineY + 5}:w=${scanW}:h=4:color=0x${theme.accentAlt}@0.95:t=fill`
        );

        const statusStr = sd.isFinalSorted
          ? `${sd.algorithmName} | So sánh:${sd.comparisons} Gán:${sd.assignments} ${cp.cryptoVerifiedSuffix}`
          : `${sd.algorithmName} [${actLo}..${actHi}] | So sánh:${sd.comparisons} Gán:${sd.assignments}`;
        const footDt = drawTextFilter(ctx, fontMono, statusStr, {
          x: innerX,
          y: baseLineY + 13,
          fontsize: Math.max(12, labelSize - 1),
          fontcolor: sd.isFinalSorted ? "0x34d399" : `0x${theme.accentAlt}`,
        });
        if (footDt) f.push(footDt);
        break;
      }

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
      if (simulationSnapshot?.mathPlot) {
        const mp = simulationSnapshot.mathPlot;
        const lbl = drawTextFilter(ctx, fontMono, cp.calculusHeader, {
          x: innerX,
          y: stage.y + Math.round(stage.h * 0.045),
          fontsize: labelSize,
          fontcolor: `0x${theme.accent}`,
        });
        if (lbl) f.push(lbl);

        const plotX = innerX + 6;
        const plotW = innerW - 12;
        const plotY = innerY + 4;
        const plotH = innerH - 34;

        const mapX = (x: number) =>
          Math.round(plotX + ((x - mp.xMin) / Math.max(0.001, mp.xMax - mp.xMin)) * plotW);
        const mapY = (y: number) =>
          Math.round(plotY + plotH - ((y - mp.yMin) / Math.max(0.001, mp.yMax - mp.yMin)) * plotH);

        // Coordinate axes (x=0 and y=0)
        const zeroX = Math.max(plotX, Math.min(plotX + plotW, mapX(0)));
        const zeroY = Math.max(plotY, Math.min(plotY + plotH, mapY(0)));
        f.push(`drawbox=x=${plotX}:y=${zeroY}:w=${plotW}:h=2:color=0x94a3b8@0.55:t=fill`);
        f.push(`drawbox=x=${zeroX}:y=${plotY}:w=2:h=${plotH}:color=0x94a3b8@0.55:t=fill`);

        // Mode 3: Real shaded Riemann/Simpson vertical partitions under f(x) = x^2 on [a, b]
        if (mp.mode === "integral" && mp.integralBounds) {
          const [intA, intB] = mp.integralBounds;
          const strips = 12;
          const dx = (intB - intA) / strips;
          for (let s = 0; s < strips; s++) {
            const xL = intA + s * dx;
            const xR = xL + dx;
            const xMid = (xL + xR) / 2;
            const yMid = xMid * xMid;
            const pxL = mapX(xL);
            const pxR = mapX(xR);
            const pyTop = Math.max(plotY, mapY(yMid));
            const stripW = Math.max(4, pxR - pxL - 2);
            const stripH = Math.max(2, zeroY - pyTop);
            const tStrip = ((s / strips) * dur * 0.65).toFixed(2);
            f.push(
              `drawbox=x=${pxL + 1}:y=${pyTop}:w=${stripW}:h=${stripH}:color=0x10b981@0.48:t=fill:enable='gte(t,${tStrip})'`
            );
            f.push(
              `drawbox=x=${pxL + 1}:y=${pyTop}:w=${stripW}:h=3:color=0x34d399@0.95:t=fill:enable='gte(t,${tStrip})'`
            );
          }
        }

        // Plot actual M8.4 sampled curve f(x) = x^2
        for (const pt of mp.curvePoints) {
          const px = mapX(pt.x);
          const py = mapY(pt.y);
          if (py >= plotY && py <= plotY + plotH) {
            f.push(`drawbox=x=${px - 3}:y=${py - 3}:w=6:h=6:color=0x${theme.accent}@0.92:t=fill`);
          }
        }

        // Secant or Tangent line plotted accurately from real M8.4 derivative / secant slope
        const lineSlope = mp.mode === "secant" && mp.secantSlope !== undefined ? mp.secantSlope : mp.derivative;
        const lineColor = mp.mode === "secant" ? "0xf59e0b@0.92" : "0xa78bfa@0.96";
        const spanHalf = mp.mode === "secant" ? 1.5 : 1.3;
        const lineSamples = 18;
        for (let k = 0; k <= lineSamples; k++) {
          const lx = mp.x0 - spanHalf + (2 * spanHalf * k) / lineSamples;
          const ly = mp.fx0 + lineSlope * (lx - mp.x0);
          const px = mapX(lx);
          const py = mapY(ly);
          if (px >= plotX && px <= plotX + plotW && py >= plotY && py <= plotY + plotH) {
            f.push(`drawbox=x=${px - 2}:y=${py - 2}:w=5:h=5:color=${lineColor}:t=fill`);
          }
        }

        // Highlight anchor point (x0, f(x0)) + vertical projection to x-axis
        const px0 = mapX(mp.x0);
        const py0 = mapY(mp.fx0);
        f.push(
          `drawbox=x=${px0}:y=${Math.min(py0, zeroY)}:w=2:h=${Math.max(2, Math.abs(zeroY - py0))}:color=0xf8fafc@0.40:t=fill`
        );
        f.push(`drawbox=x=${px0 - 6}:y=${py0 - 6}:w=12:h=12:color=0xffffff@0.98:t=fill`);

        // Second secant point (x0 + Δx) on Scene 0
        if (mp.mode === "secant" && mp.secantDx !== undefined) {
          const x2 = mp.x0 + mp.secantDx;
          const px2 = mapX(x2);
          const py2 = mapY(x2 * x2);
          f.push(`drawbox=x=${px2 - 5}:y=${py2 - 5}:w=10:h=10:color=0xf59e0b@0.98:t=fill`);
        }

        // Continuous animated x-probe & scanner line (prevents freezeEvents and visualizes sweeping x)
        const scanW = Math.max(22, Math.round(plotW * 0.18));
        f.push(
          `drawbox=x='${plotX}+floor(${Math.max(1, plotW - scanW)}*mod(t*0.55,1))':y=${plotY + plotH + 4}:w=${scanW}:h=4:color=0x${theme.accentAlt}@0.95:t=fill`
        );

        const readout =
          mp.mode === "secant"
            ? `f(x)=x^2 | x0=${mp.x0} | Cát tuyến=${mp.secantSlope?.toFixed(2)} -> f'=${mp.derivative.toFixed(2)}`
            : mp.mode === "tangent"
              ? `f(x)=x^2 | x0=${mp.x0} | f(${mp.x0})=${mp.fx0.toFixed(2)} | f'(x0)=${mp.derivative.toFixed(2)}`
              : `Tích phân [0,3] x^2 dx = ${mp.integralArea?.toFixed(4) ?? "9.0000"} (Simpson)`;
        const footDt = drawTextFilter(ctx, fontMono, readout, {
          x: innerX,
          y: plotY + plotH + 12,
          fontsize: Math.max(12, labelSize - 1),
          fontcolor: mp.mode === "integral" ? "0x34d399" : `0x${theme.accentAlt}`,
        });
        if (footDt) f.push(footDt);
        break;
      }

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
      if (simulationSnapshot?.physicsTrajectory) {
        const pt = simulationSnapshot.physicsTrajectory;
        const lbl = drawTextFilter(ctx, fontMono, cp.projectileHeader, {
          x: innerX,
          y: stage.y + Math.round(stage.h * 0.045),
          fontsize: labelSize,
          fontcolor: `0x${theme.accent}`,
        });
        if (lbl) f.push(lbl);

        const plotX = innerX + 6;
        const plotW = innerW - 12;
        const plotY = innerY + 6;
        const plotH = innerH - 36;
        const groundY = plotY + plotH;

        const mapX = (x: number) => Math.round(plotX + (x / Math.max(1, pt.maxX)) * plotW);
        const mapY = (y: number) => Math.round(groundY - (y / Math.max(1, pt.maxY)) * plotH);

        // Ground plane y = 0 and vertical height axis x = 0
        f.push(`drawbox=x=${plotX}:y=${groundY}:w=${plotW}:h=3:color=0x94a3b8@0.75:t=fill`);
        f.push(`drawbox=x=${plotX}:y=${plotY}:w=2:h=${plotH}:color=0x94a3b8@0.45:t=fill`);

        // Optional comparison ghost trajectory (Earth vacuum curve on Mars / Drag scenes)
        if (pt.ghostPoints && pt.ghostPoints.length > 0) {
          for (const gp of pt.ghostPoints) {
            const gx = mapX(gp.x);
            const gy = mapY(gp.y);
            if (gy >= plotY && gy <= groundY) {
              f.push(`drawbox=x=${gx - 2}:y=${gy - 2}:w=5:h=5:color=0x64748b@0.75:t=fill`);
            }
          }
        }

        // Active RK4 trajectory dots illuminating sequentially + moving white projectile marker
        const nPts = pt.points.length;
        const activeCol = pt.regime === "mars_gravity" ? "0xf59e0b@0.95" : pt.regime === "air_drag" ? "0xf43f5e@0.95" : `0x${theme.accent}@0.96`;
        const flightSpan = Math.max(0.8, dur * 0.85);
        for (let k = 0; k < nPts; k++) {
          const p = pt.points[k]!;
          const px = mapX(p.x);
          const py = Math.max(plotY, Math.min(groundY, mapY(p.y)));
          const tK = ((k / Math.max(1, nPts - 1)) * flightSpan).toFixed(2);
          const tNext = (((k + 1) / Math.max(1, nPts - 1)) * flightSpan).toFixed(2);
          f.push(
            `drawbox=x=${px - 3}:y=${py - 3}:w=6:h=6:color=${activeCol}:t=fill:enable='gte(t,${tK})'`
          );
          // Moving projectile ball stepping smoothly through every sampled RK4 point
          const enableBall = k === nPts - 1 ? `gte(t,${tK})` : `between(t,${tK},${tNext})`;
          f.push(
            `drawbox=x=${px - 7}:y=${py - 7}:w=14:h=14:color=0xffffff@0.98:t=fill:enable='${enableBall}'`
          );
        }

        // Launch pad & impact range marker
        const impactX = mapX(pt.range);
        f.push(`drawbox=x=${plotX - 4}:y=${groundY - 6}:w=10:h=10:color=0x34d399@0.95:t=fill`);
        f.push(`drawbox=x=${impactX - 4}:y=${groundY - 6}:w=10:h=10:color=0xf59e0b@0.95:t=fill`);

        // Continuous animated range sweep bar below ground line
        const scanW = Math.max(24, Math.round(plotW * 0.20));
        f.push(
          `drawbox=x='${plotX}+floor(${Math.max(1, plotW - scanW)}*mod(t*0.65,1))':y=${groundY + 5}:w=${scanW}:h=4:color=0x${theme.accent}@0.95:t=fill`
        );

        const readout = `${pt.regimeLabel} | R=${pt.range.toFixed(1)}m H=${pt.maxHeight.toFixed(1)}m`;
        const footDt = drawTextFilter(ctx, fontMono, readout, {
          x: innerX,
          y: groundY + 13,
          fontsize: Math.max(12, labelSize - 1),
          fontcolor: pt.regime === "mars_gravity" ? "0xfbbf24" : pt.regime === "air_drag" ? "0xfb7185" : "0x38bdf8",
        });
        if (footDt) f.push(footDt);
        break;
      }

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
      const boxY = innerY + Math.round(innerH * 0.14);
      const gap = Math.round((innerW - boxW * 3) / 2);
      const labels = cp.cryptoStages;
      // Vary active pipeline box focus across scenes (anti-repetition)
      const activeBoxIdx = sceneIndex <= 1 ? 0 : sceneIndex <= 3 ? 1 : 2;

      for (let i = 0; i < 3; i++) {
        const bx = innerX + i * (boxW + gap);
        const isActive = i === activeBoxIdx;
        const fillCol = isActive ? "0x292524@0.96" : "0x1e293b@0.90";
        const borderCol = isActive ? (i === 2 ? "0x10b981@0.98" : `0x${theme.accent}@0.98`) : `0x${theme.accent}@0.45`;
        f.push(`drawbox=x=${bx}:y=${boxY}:w=${boxW}:h=${boxH}:color=${fillCol}:t=fill`);
        f.push(`drawbox=x=${bx}:y=${boxY}:w=${boxW}:h=${boxH}:color=${borderCol}:t=${isActive ? 3 : 2}`);
        const t = drawTextFilter(ctx, fontBold, labels[i]!, {
          x: `${bx}+(${boxW}-text_w)/2`,
          y: boxY + Math.round(boxH * 0.36),
          fontsize: Math.max(13, Math.round(boxH * 0.22)),
          fontcolor: isActive ? "0xffffff" : "0xcbd5e1",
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
        `drawbox=x='${innerX}+floor(${Math.max(1, innerW - pktW)}*mod(t*0.65,1))':y=${boxY + boxH + 12}:w=${pktW}:h=8:color=0x${theme.accent}@0.98:t=fill`
      );

      // Display REAL computed SHA-256 digest & nonce from M8.2 sim_bitcoin_pow (never a hardcoded fake hash)
      const realHash =
        typeof modelOutputs.doubleSha256 === "string" && modelOutputs.doubleSha256.length >= 16
          ? modelOutputs.doubleSha256
          : typeof modelOutputs.singleSha256 === "string" && modelOutputs.singleSha256.length >= 16
            ? modelOutputs.singleSha256
            : "";
      const realNonce = modelOutputs.nonce !== undefined ? String(modelOutputs.nonce) : "0";
      const realValid = modelOutputs.isValidBlock === true;
      const hashLine = realHash
        ? `N=${realNonce} | ${realHash.slice(0, 12)}...${realHash.slice(-6)} ${realValid ? cp.cryptoVerifiedSuffix : ""}`.trim()
        : `NONCE=${realNonce} | SHA-256 ${cp.cryptoVerifiedSuffix}`;
      const digest = drawTextFilter(ctx, fontMono, hashLine, {
        x: innerX,
        y: boxY + boxH + 28,
        fontsize: Math.max(12, labelSize - 1),
        fontcolor: realValid && sceneIndex === totalScenes - 1 ? "0x34d399" : `0x${theme.accentAlt}`,
      });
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
      const graphH = innerH - 22;

      for (let l = 0; l < layers.length; l++) {
        const count = layers[l]!;
        const pts: Array<{ x: number; y: number }> = [];
        for (let n = 0; n < count; n++) {
          const ny = innerY + Math.round(((n + 1) * graphH) / (count + 1));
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

      // Vary propagation direction & active layer focus per scene (forward pass vs backprop update)
      const isBackpropScene = sceneIndex >= 3 || /training|update/i.test(scene.sceneId);
      const activeLayer = isBackpropScene ? 1 : Math.min(2, sceneIndex);
      const span = layerXs[2]! - layerXs[0]!;
      const pulseExpr = isBackpropScene
        ? `${layerXs[2]!}-floor(${span}*mod(t*0.55,1))-6`
        : `${layerXs[0]!}+floor(${span}*mod(t*0.55,1))-6`;
      const pulseColor = isBackpropScene ? "0x10b981@0.35" : `0x${theme.accentAlt}@0.30`;
      f.push(`drawbox=x='${pulseExpr}':y=${innerY + 6}:w=12:h=${graphH - 12}:color=${pulseColor}:t=fill`);

      // Draw neuron nodes with scene-active layer highlight
      for (let l = 0; l < coords.length; l++) {
        const isActive = l === activeLayer;
        const color = isActive ? "ffffff" : l === 1 ? theme.accent : theme.accentAlt;
        const sz = isActive ? nodeR + 4 : nodeR;
        for (const p of coords[l]!) {
          f.push(
            `drawbox=x=${p.x - Math.floor(sz / 2)}:y=${p.y - Math.floor(sz / 2)}:w=${sz}:h=${sz}:color=0x${color}@0.95:t=fill`
          );
        }
      }

      // Real forward-pass / loss telemetry readout from M8.2 sim_neural_network_ff
      const epochVal = typeof modelOutputs.epoch === "number" ? modelOutputs.epoch : null;
      const yHatVal = typeof modelOutputs.yHat === "number" ? modelOutputs.yHat.toFixed(4) : null;
      const mseVal = typeof modelOutputs.mseLoss === "number" ? modelOutputs.mseLoss.toFixed(5) : null;
      if (yHatVal || mseVal) {
        const nnReadout =
          epochVal !== null
            ? `Epoch=${epochVal} | y^=${yHatVal ?? "-"} | MSE=${mseVal ?? "-"}`
            : `y^=${yHatVal ?? "-"} | MSE=${mseVal ?? "-"}`;
        const nnDt = drawTextFilter(ctx, fontMono, nnReadout, {
          x: innerX,
          y: innerY + graphH + 2,
          fontsize: Math.max(12, labelSize - 1),
          fontcolor: isBackpropScene ? "0x34d399" : `0x${theme.accentAlt}`,
        });
        if (nnDt) f.push(nnDt);
      }
      break;
    }

    case "biology": {
      if (simulationSnapshot?.dnaState) {
        const dna = simulationSnapshot.dnaState;
        const lbl = drawTextFilter(ctx, fontMono, cp.dnaHeader, {
          x: innerX,
          y: stage.y + Math.round(stage.h * 0.045),
          fontsize: labelSize,
          fontcolor: `0x${theme.accent}`,
        });
        if (lbl) f.push(lbl);

        const baseColorMap: Record<string, string> = {
          A: "0xf59e0b", // Adenine - amber
          T: "0xf43f5e", // Thymine - rose
          U: "0xf43f5e", // Uracil - rose
          C: "0x38bdf8", // Cytosine - sky
          G: "0x10b981", // Guanine - emerald
        };

        const stageBotY = innerY + innerH - 22;

        if (dna.stage === "translation") {
          // Scene 3: Real mRNA Codon -> Amino Acid Translation Cards with Animated Ribosome Scanner
          const count = Math.max(1, Math.min(4, dna.codons.length));
          const cardGap = 10;
          const cardW = Math.floor((innerW - cardGap * (count - 1)) / count);
          const codonY = innerY + 10;
          const codonH = Math.round((innerH - 46) * 0.44);
          const aaY = codonY + codonH + 22;
          const aaH = Math.round((innerH - 46) * 0.38);
          const stepDur = dur / count;

          for (let i = 0; i < count; i++) {
            const cx = innerX + i * (cardW + cardGap);
            const codon = dna.codons[i]!;
            const aa = dna.aminoAcids[i] ?? "?";
            const t0 = (i * stepDur).toFixed(2);
            const t1 = ((i + 1) * stepDur).toFixed(2);

            // mRNA codon card
            f.push(`drawbox=x=${cx}:y=${codonY}:w=${cardW}:h=${codonH}:color=0x0f172a@0.92:t=fill`);
            f.push(`drawbox=x=${cx}:y=${codonY}:w=${cardW}:h=${codonH}:color=0x38bdf8@0.75:t=2`);
            // Animated Ribosome active frame highlighting current codon being translated
            f.push(
              `drawbox=x=${cx - 2}:y=${codonY - 2}:w=${cardW + 4}:h=${codonH + 4}:color=0xf59e0b@0.98:t=3:enable='between(t,${t0},${t1})'`
            );
            const cDt = drawTextFilter(ctx, fontBold, codon, {
              x: `${cx}+(${cardW}-text_w)/2`,
              y: codonY + Math.round(codonH * 0.28),
              fontsize: Math.max(15, Math.round(codonH * 0.38)),
              fontcolor: "0x38bdf8",
            });
            if (cDt) f.push(cDt);

            // Connector bar down to amino acid badge
            const midX = cx + Math.floor(cardW / 2);
            f.push(`drawbox=x=${midX - 2}:y=${codonY + codonH + 2}:w=4:h=18:color=0x34d399@0.85:t=fill`);

            // Amino acid badge (illuminates when ribosome reaches it)
            const isStop = aa.toUpperCase() === "STOP";
            const aaFill = isStop ? "0x4c0519@0.92" : "0x064e3b@0.92";
            const aaBorder = isStop ? "0xf43f5e@0.95" : "0x34d399@0.95";
            f.push(`drawbox=x=${cx}:y=${aaY}:w=${cardW}:h=${aaH}:color=${aaFill}:t=fill:enable='gte(t,${t0})'`);
            f.push(`drawbox=x=${cx}:y=${aaY}:w=${cardW}:h=${aaH}:color=${aaBorder}:t=2:enable='gte(t,${t0})'`);
            const aaShort = aa.replace("(Start)", "");
            const aDt = drawTextFilter(ctx, fontBold, aaShort, {
              x: `${cx}+(${cardW}-text_w)/2`,
              y: aaY + Math.round(aaH * 0.26),
              fontsize: Math.max(13, Math.round(aaH * 0.36)),
              fontcolor: isStop ? "0xfda4af" : "0x6ee7b7",
              enable: `gte(t,${t0})`,
            });
            if (aDt) f.push(aDt);
          }

          // Continuous animated ribosome scanner bar
          const scanW = Math.max(24, Math.round(innerW * 0.22));
          f.push(
            `drawbox=x='${innerX}+floor(${Math.max(1, innerW - scanW)}*mod(t*0.55,1))':y=${stageBotY - 2}:w=${scanW}:h=4:color=0xf59e0b@0.95:t=fill`
          );

          const footDt = drawTextFilter(
            ctx,
            fontMono,
            `mRNA: ${dna.codons.join("-")} -> ${dna.aminoAcids.join("-")}`,
            {
              x: innerX,
              y: stageBotY + 5,
              fontsize: Math.max(12, labelSize - 1),
              fontcolor: "0x34d399",
            }
          );
          if (footDt) f.push(footDt);
        } else {
          // Scene 1 (Double Helix) & Scene 2 (Y-Shaped Replication Fork)
          const seq = dna.codingStrand.slice(0, 12);
          const comp = dna.complementaryStrand.slice(0, 12);
          const n = seq.length;
          const midY = innerY + Math.round((innerH - 32) * 0.48);
          const amp = Math.round((innerH - 42) * 0.34);
          const spacing = Math.floor(innerW / Math.max(1, n));
          const isFork = dna.stage === "fork";
          const splitIdx = isFork ? Math.min(n - 2, Math.max(3, dna.forkSplitIndex)) : n;

          for (let i = 0; i < n; i++) {
            const b1 = seq[i]!;
            const b2 = comp[i]!;
            const bx = innerX + Math.round((i + 0.5) * spacing);
            const phi = (i / Math.max(1, n - 1)) * Math.PI * 2.2;

            let yTop: number;
            let yBot: number;
            if (!isFork || i < splitIdx) {
              const offset = Math.round(Math.sin(phi) * amp);
              yTop = midY - Math.abs(offset) - 10;
              yBot = midY + Math.abs(offset) + 10;
              // Hydrogen bond rung connecting complementary bases (width 4 for C-G 3 H-bonds, 2 for A-T 2 H-bonds)
              const hBondW = b1 === "G" || b1 === "C" ? 5 : 3;
              f.push(`drawbox=x=${bx - Math.floor(hBondW / 2)}:y=${yTop}:w=${hBondW}:h=${Math.max(4, yBot - yTop)}:color=0x94a3b8@0.55:t=fill`);
            } else {
              // Unzipped Y-shaped replication fork opening progressively to the right
              const frac = (i - splitIdx + 1) / Math.max(1, n - splitIdx);
              const forkGap = Math.round(amp * (0.55 + frac * 0.65));
              yTop = midY - forkGap;
              yBot = midY + forkGap;
              // Newly synthesized complementary base bars appearing progressively during replication
              const tSynth = ((i - splitIdx) / Math.max(1, n - splitIdx) * dur * 0.7).toFixed(2);
              f.push(
                `drawbox=x=${bx - 2}:y=${yTop + 14}:w=4:h=14:color=0x34d399@0.92:t=fill:enable='gte(t,${tSynth})'`
              );
              f.push(
                `drawbox=x=${bx - 2}:y=${yBot - 28}:w=4:h=14:color=0xf59e0b@0.92:t=fill:enable='gte(t,${tSynth})'`
              );
            }

            const c1 = baseColorMap[b1] ?? "0x10b981";
            const c2 = baseColorMap[b2] ?? "0x38bdf8";
            f.push(`drawbox=x=${bx - 7}:y=${yTop - 7}:w=14:h=14:color=${c1}@0.96:t=fill`);
            f.push(`drawbox=x=${bx - 7}:y=${yBot - 7}:w=14:h=14:color=${c2}@0.96:t=fill`);

            const tB1 = drawTextFilter(ctx, fontMono, b1, {
              x: bx - 4,
              y: yTop - 22,
              fontsize: 12,
              fontcolor: c1,
            });
            const tB2 = drawTextFilter(ctx, fontMono, b2, {
              x: bx - 4,
              y: yBot + 9,
              fontsize: 12,
              fontcolor: c2,
            });
            if (tB1) f.push(tB1);
            if (tB2) f.push(tB2);
          }

          // Animated Helicase wedge at fork junction OR polymerase scan beam along helix
          if (isFork) {
            const forkX = innerX + Math.round(splitIdx * spacing);
            f.push(`drawbox=x=${forkX - 10}:y=${midY - 12}:w=20:h=24:color=0xf59e0b@0.95:t=fill`);
          }
          const scanW = Math.max(20, Math.round(innerW * 0.16));
          f.push(
            `drawbox=x='${innerX}+floor(${Math.max(1, innerW - scanW)}*mod(t*0.60,1))':y=${stageBotY - 2}:w=${scanW}:h=4:color=0x${theme.accentAlt}@0.95:t=fill`
          );

          const footText = isFork
            ? `Chạc ba tái bản 5'->3' | Helicase tách mạch | GC=${dna.gcContentPct.toFixed(1)}%`
            : `5'-${seq}-3' | A-T (2H) & C-G (3H) | GC=${dna.gcContentPct.toFixed(1)}%`;
          const footDt = drawTextFilter(ctx, fontMono, footText, {
            x: innerX,
            y: stageBotY + 5,
            fontsize: Math.max(12, labelSize - 1),
            fontcolor: "0x34d399",
          });
          if (footDt) f.push(footDt);
        }
        break;
      }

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
  /** Optional real per-scene M8.2 simulation state snapshot (advances nonce/epoch/A* across scenes). */
  simulationSnapshot?: SceneSimulationSnapshot;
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
  // On 9:16 TikTok portrait, protect the right ~9.5% strip in the lower half for engagement buttons
  const portraitSafeRightPad = isPortrait ? Math.round(width * (1 - TIKTOK_PORTRAIT_SAFE_ZONE.rightSafeMaxXRatio)) : padX;
  const safeContentW = isPortrait ? Math.max(240, width - padX - portraitSafeRightPad) : contentW;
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

  // Responsive stage + metrics layout (M31: TikTok 9:16 safe-zone compliant — captions finish <= 78% H, above bottom 20% TikTok UI)
  const stageTop = purposeY + Math.round(purposeSize * 1.48);
  const captionTop = Math.round(height * (isPortrait ? 0.675 : 0.80));
  const captionH = Math.round(height * (isPortrait ? 0.095 : 0.11));
  const captionW = isPortrait ? safeContentW : contentW;

  if (isPortrait) {
    const stageH = Math.max(180, Math.round(height * 0.255));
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

    // 2x2 Telemetry metric cards below stage (inside TikTok right safe zone)
    const metricsTop = stageTop + stageH + Math.round(height * 0.016);
    const availH = Math.max(82, captionTop - metricsTop - Math.round(height * 0.016));
    const cardGap = 10;
    const cols = 2;
    const rows = localizedMetrics.length > 2 ? 2 : 1;
    const cardW = Math.floor((safeContentW - cardGap * (cols - 1)) / cols);
    const cardH = Math.min(82, Math.floor((availH - cardGap * (rows - 1)) / rows));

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

  // Synced on-screen captions from localized scene.subtitleCues (positioned strictly inside TikTok safe zone)
  filters.push(`drawbox=x=${padX}:y=${captionTop}:w=${captionW}:h=${captionH}:color=0x020617@0.82:t=fill`);
  filters.push(`drawbox=x=${padX}:y=${captionTop}:w=${captionW}:h=2:color=0x${theme.accent}@0.55:t=fill`);

  const cues =
    localizedScene.subtitleCues.length > 0
      ? localizedScene.subtitleCues
      : [{ startSec: 0, endSec: sceneDurationSec, text: purposeText || localizedScene.title }];

  const capFontSize = Math.max(15, Math.round(captionH * (isPortrait ? 0.23 : 0.28)));
  const maxCapChars = isPortrait ? 34 : 72;

  // Scale ALL scene subtitle cues identically to buildExperienceSrt so burned captions stay 100% synced
  // through the final millisecond of every scene (no arbitrary 4-cue cap, no blank final second).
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
    // Prevent inclusive `between(t, start, end)` boundary collisions where two cues overlap on the exact handoff frame
    const cEnd = isLast
      ? sceneDurationSec
      : Math.max(cStart + 0.15, Math.min(sceneDurationSec, rawEnd * cueScale, nextStart - 0.03));
    const lines = wrapTextLines(cue.text, maxCapChars, 2);
    lines.forEach((line, li) => {
      const dt = drawTextFilter(ctx, fontReg, line, {
        x: padX + 16,
        y: captionTop + Math.round(captionH * 0.18) + li * Math.round(capFontSize * 1.28),
        fontsize: capFontSize,
        fontcolor: "0xf8fafc",
        enable: `between(t,${cStart.toFixed(2)},${cEnd.toFixed(2)})`,
      });
      if (dt) filters.push(dt);
    });
  }

  // Hook opener (Scene 0) or Educational CTA pill (Final Scene) cleanly below captions inside safe zone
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

  // Subtle footer brand signature below progress bar (MathBits stays untranslated)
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

  // Smooth scene fade in/out transitions
  const fadeDur = Math.min(0.32, sceneDurationSec / 5);
  const fadeOutStart = Math.max(0.1, sceneDurationSec - fadeDur);
  filters.push(`fade=t=in:st=0:d=${fadeDur.toFixed(2)}`);
  filters.push(`fade=t=out:st=${fadeOutStart.toFixed(2)}:d=${fadeDur.toFixed(2)}`);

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
