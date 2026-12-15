/**
 * Format B text overlay — timeline cues burned into the exported MP4.
 *
 * Self-contained on purpose: the exporter applies this as one extra FFmpeg
 * pass over the finished video-only stream, so the board renderers
 * (viralMotionBridge / motionGraphics) stay untouched.
 *
 * Layout follows the TikTok safe zone in the format experiment spec
 * (1080x1920 reference): important text inside x 72..900, y 260..1450.
 * Hook/payoff sit in the top band (y 300..640), label/comment in the
 * lower band above the TikTok caption area. Coordinates scale with the
 * output size so 9:16 exports match the spec exactly.
 *
 * Font dependency: a bold font with full Vietnamese diacritics.
 * Resolution order: VIDEO_OVERLAY_FONT env override, then Windows
 * Segoe UI Bold / Arial Bold (native MO-DASHBOARD host), then common
 * Linux Noto/DejaVu/Liberation bold paths (Docker/CI). If none exists
 * the build throws — overlay text is never silently dropped.
 */
import fs from "node:fs";
import path from "node:path";

export type M89TextOverlayRole = "hook" | "label" | "payoff" | "comment" | "milestone";

export interface M89TextOverlayCue {
  /** Seconds from video start when the cue appears. */
  fromSec: number;
  /** Seconds from video start when the cue disappears (exclusive). */
  toSec: number;
  text: string;
  role: M89TextOverlayRole;
}

/** Reference safe zone at 1080x1920 (format experiment spec section 1.2). */
export const TEXT_OVERLAY_SAFE_ZONE = {
  refWidth: 1080,
  refHeight: 1920,
  xMin: 72,
  xMax: 900,
  yMin: 260,
  yMax: 1450,
} as const;

interface RoleLayout {
  /** Top of the text block at reference height. */
  y: number;
  fontSize: number;
  maxLines: number;
  fontColor: string;
}

const ROLE_LAYOUT: Record<M89TextOverlayRole, RoleLayout> = {
  hook: { y: 300, fontSize: 72, maxLines: 2, fontColor: "0xffffff" },
  label: { y: 1210, fontSize: 48, maxLines: 2, fontColor: "0xe2e8f0" },
  payoff: { y: 300, fontSize: 76, maxLines: 2, fontColor: "0xfde68a" },
  comment: { y: 1210, fontSize: 54, maxLines: 2, fontColor: "0xffffff" },
  // Mốc số/năm verified phóng lớn ngắn hạn ở phần dưới-trung tâm (hướng
  // video mẫu π 2026-12-15): không phải hook chữ lớn giữa khung kéo dài,
  // tối đa 1 dòng số + đơn vị, hiện <=2.5s rồi nhường hình kể chuyện.
  milestone: { y: 1080, fontSize: 96, maxLines: 1, fontColor: "0xfacc15" },
};

/**
 * Hình học board viral portrait 1080x1920 (viralMotionRenderer.py):
 * badge y77-127, headline hook y147-281, stage y281-1212, stat pills
 * y1230-1314, caption y1332-1534, footer y1552-1636. Không còn băng trống
 * cho overlay Format B: hook y300 nằm trong stage, comment/label y1210 đè
 * pills. Board đã tự render hook/headline + pills + caption thì overlay
 * phải tắt (designPlanRender suppression), không đốt chồng lên.
 */
export const BOARD_TEXT_ZONES = [
  { id: "board_badge", yMin: 77, yMax: 127 },
  { id: "board_headline", yMin: 147, yMax: 281 },
  { id: "board_stage", yMin: 281, yMax: 1212 },
  { id: "board_stat_pills", yMin: 1230, yMax: 1314 },
  { id: "board_caption", yMin: 1332, yMax: 1534 },
  { id: "board_footer", yMin: 1552, yMax: 1636 },
] as const;

/** Cue overlay chồng vùng chữ/stage của board (hình học thật, không cue-vs-cue). */
export function overlayBoardOverlapIssues(
  cues: M89TextOverlayCue[],
  width: number,
  height: number
): string[] {
  const sy = height / TEXT_OVERLAY_SAFE_ZONE.refHeight;
  const issues: string[] = [];
  cues.forEach((cue, i) => {
    const box = layoutOverlayCue(cue, width, height);
    const top = box.y / sy;
    const bottom = (box.y + box.lines.length * box.fontSize * LINE_HEIGHT_RATIO) / sy;
    for (const zone of BOARD_TEXT_ZONES) {
      if (top < zone.yMax && bottom > zone.yMin) {
        issues.push(
          `cue[${i}] ${cue.role} y ${Math.round(top)}..${Math.round(bottom)} chồng ${zone.id} y ${zone.yMin}..${zone.yMax}`
        );
      }
    }
  });
  return issues;
}

const MAX_CUE_TEXT_LEN = 90;
/** Conservative average glyph advance for bold Vietnamese text, as a font-size ratio. */
const CHAR_WIDTH_RATIO = 0.5;
const LINE_HEIGHT_RATIO = 1.18;

const FONT_CANDIDATES = [
  "C:/Windows/Fonts/segoeuib.ttf",
  "C:/Windows/Fonts/arialbd.ttf",
  "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
];

export function resolveOverlayFontPath(
  env: NodeJS.ProcessEnv = process.env
): string | null {
  const override = env.VIDEO_OVERLAY_FONT?.trim();
  if (override) return fs.existsSync(override) ? override : null;
  for (const candidate of FONT_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function escapeFilterPath(p: string): string {
  return p.replace(/\\/g, "/").replace(/^([A-Za-z]):/, "$1\\:");
}

/**
 * Word-wrap overlay text. Never truncates silently: when the text needs
 * more than maxLines (or a single word exceeds the line width) the
 * returned overflow flag is true and QA validation reports it.
 */
export function wrapOverlayText(
  text: string,
  maxCharsPerLine: number,
  maxLines: number
): { lines: string[]; overflow: boolean } {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return { lines: [], overflow: false };
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  let overflow = false;
  for (const word of words) {
    if (word.length > maxCharsPerLine) overflow = true;
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxCharsPerLine) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  if (lines.length > maxLines) overflow = true;
  return { lines: lines.slice(0, maxLines), overflow };
}

export interface OverlayLayoutBox {
  x: number;
  y: number;
  width: number;
  fontSize: number;
  maxLines: number;
  maxCharsPerLine: number;
  lines: string[];
  overflow: boolean;
}

/** Compute the scaled layout box for one cue at the given output size. */
export function layoutOverlayCue(
  cue: M89TextOverlayCue,
  width: number,
  height: number
): OverlayLayoutBox {
  const role = ROLE_LAYOUT[cue.role];
  const sx = width / TEXT_OVERLAY_SAFE_ZONE.refWidth;
  const sy = height / TEXT_OVERLAY_SAFE_ZONE.refHeight;
  const fontScale = Math.min(sx, sy);
  const x = Math.round(TEXT_OVERLAY_SAFE_ZONE.xMin * sx);
  const boxWidth = Math.round((TEXT_OVERLAY_SAFE_ZONE.xMax - TEXT_OVERLAY_SAFE_ZONE.xMin) * sx);
  // Auto-fit: canonical hooks/payoffs (8-9 Vietnamese words) overflow 2 lines
  // at the role's display size, which used to fail the whole render with
  // TEXT_OVERLAY_QA_FAILED. Shrink the font stepwise to a still-readable
  // floor (44px at reference size) before declaring overflow; QA still
  // reports overflow when even the floor cannot fit the text.
  const minFontSize = Math.max(24, Math.round(44 * fontScale));
  let fontSize = Math.max(24, Math.round(role.fontSize * fontScale));
  let maxCharsPerLine = Math.max(8, Math.floor(boxWidth / (fontSize * CHAR_WIDTH_RATIO)));
  let wrapped = wrapOverlayText(cue.text, maxCharsPerLine, role.maxLines);
  while (wrapped.overflow && fontSize > minFontSize) {
    fontSize = Math.max(minFontSize, fontSize - Math.max(2, Math.round(4 * fontScale)));
    maxCharsPerLine = Math.max(8, Math.floor(boxWidth / (fontSize * CHAR_WIDTH_RATIO)));
    wrapped = wrapOverlayText(cue.text, maxCharsPerLine, role.maxLines);
  }
  const { lines, overflow } = wrapped;
  return {
    x,
    y: Math.round(role.y * sy),
    width: boxWidth,
    fontSize,
    maxLines: role.maxLines,
    maxCharsPerLine,
    lines,
    overflow,
  };
}

/**
 * QA gate for overlay cues: timeline sanity, text length, wrap overflow
 * and safe-zone containment. Returns human-readable issues; empty = pass.
 */
export function validateOverlayCues(
  cues: M89TextOverlayCue[],
  opts: { width: number; height: number; durationSec?: number; boardProvidesText?: boolean }
): string[] {
  const issues: string[] = [];
  const sy = opts.height / TEXT_OVERLAY_SAFE_ZONE.refHeight;
  const safeTop = TEXT_OVERLAY_SAFE_ZONE.yMin * sy;
  const safeBottom = TEXT_OVERLAY_SAFE_ZONE.yMax * sy;
  cues.forEach((cue, i) => {
    const tag = `cue[${i}] ${cue.role}`;
    if (!cue.text?.trim()) issues.push(`${tag}: empty text`);
    if (/\|/.test(cue.text ?? "")) {
      issues.push(`${tag}: text chứa ký tự phân đoạn "|" nội bộ`);
    }
    if ((cue.text ?? "").length > MAX_CUE_TEXT_LEN) {
      issues.push(`${tag}: text longer than ${MAX_CUE_TEXT_LEN} chars`);
    }
    if (!Number.isFinite(cue.fromSec) || cue.fromSec < 0) {
      issues.push(`${tag}: fromSec must be >= 0`);
    }
    if (!Number.isFinite(cue.toSec) || cue.toSec <= cue.fromSec) {
      issues.push(`${tag}: toSec must be after fromSec`);
    }
    if (opts.durationSec !== undefined && cue.toSec > opts.durationSec + 0.01) {
      issues.push(
        `${tag}: toSec ${cue.toSec} exceeds video duration ${opts.durationSec}`
      );
    }
    if (cue.role === "milestone") {
      if (cue.toSec - cue.fromSec > 2.5) {
        issues.push(`${tag}: milestone hiện quá 2.5s — mốc số chỉ nhấn ngắn hạn`);
      }
      // Milestone số kèm đối tượng + đơn vị + mốc thời gian (vd
      // "Đô la 56,70% · 2026Q2" = 5 token) — khớp cổng designPlan (<=6 từ).
      // Cổng cũ 4 từ làm job GHI 32s fail render TEXT_OVERLAY_QA_FAILED
      // dù designPlan valid (issue #3 kiểm chứng 2026-12-15).
      if (cue.text.trim().split(/\s+/).filter(Boolean).length > 6) {
        issues.push(`${tag}: milestone vượt 6 từ (số + đối tượng/đơn vị/mốc)`);
      }
      if (!/\d/.test(cue.text)) {
        issues.push(`${tag}: milestone phải chứa số/năm verified`);
      }
    }
    const box = layoutOverlayCue(cue, opts.width, opts.height);
    if (box.overflow) {
      issues.push(
        `${tag}: text overflows ${box.maxLines} lines x ${box.maxCharsPerLine} chars at ${box.fontSize}px`
      );
    }
    const blockBottom = box.y + box.lines.length * box.fontSize * LINE_HEIGHT_RATIO;
    if (box.y < safeTop || blockBottom > safeBottom) {
      issues.push(
        `${tag}: text block y ${Math.round(box.y)}..${Math.round(blockBottom)} outside safe zone ${Math.round(safeTop)}..${Math.round(safeBottom)}`
      );
    }
  });
  if (opts.boardProvidesText) {
    issues.push(...overlayBoardOverlapIssues(cues, opts.width, opts.height));
  }
  const sorted = [...cues].sort((a, b) => a.fromSec - b.fromSec);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i]!.fromSec < sorted[i - 1]!.toSec) {
      issues.push(
        `cue overlap: ${sorted[i - 1]!.role} (${sorted[i - 1]!.fromSec}-${sorted[i - 1]!.toSec}s) overlaps ${sorted[i]!.role} (${sorted[i]!.fromSec}-${sorted[i]!.toSec}s)`
      );
    }
  }
  return issues;
}

/**
 * Scale cues authored against the planned timeline onto the effective
 * rendered timeline. Scene xfade transitions (0.35s each) shorten the real
 * MP4 below the planned total (e.g. 28s plan -> 26.95s with 4 scenes), so
 * plan cues ending exactly at the planned duration would otherwise fail QA
 * ("toSec exceeds video duration") and kill the whole render. Proportional
 * scaling preserves hook/payoff/comment relative positions; cues already
 * inside the effective duration are returned unchanged.
 */
export function scaleOverlayCuesToDuration(
  cues: M89TextOverlayCue[],
  authoredDurationSec: number,
  effectiveDurationSec: number
): M89TextOverlayCue[] {
  if (
    cues.length === 0 ||
    !Number.isFinite(authoredDurationSec) ||
    !Number.isFinite(effectiveDurationSec) ||
    authoredDurationSec <= 0 ||
    effectiveDurationSec <= 0 ||
    effectiveDurationSec >= authoredDurationSec - 0.01
  ) {
    return cues;
  }
  const factor = effectiveDurationSec / authoredDurationSec;
  return cues.map((cue) => ({
    ...cue,
    fromSec: Number((cue.fromSec * factor).toFixed(2)),
    toSec: Number(Math.min(effectiveDurationSec, cue.toSec * factor).toFixed(2)),
  }));
}

/** Parse/validate untrusted overlay input (API body, export options). */
export function normalizeOverlayCues(raw: unknown): M89TextOverlayCue[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    throw new Error("M89_INVALID_TEXT_OVERLAY: expected an array of cues");
  }
  const roles: M89TextOverlayRole[] = ["hook", "label", "payoff", "comment", "milestone"];
  return raw.map((item, i) => {
    const c = (item ?? {}) as Record<string, unknown>;
    const role = String(c.role ?? "") as M89TextOverlayRole;
    if (!roles.includes(role)) {
      throw new Error(
        `M89_INVALID_TEXT_OVERLAY: cue[${i}] role must be hook|label|payoff|comment|milestone`
      );
    }
    const fromSec = Number(c.fromSec);
    const toSec = Number(c.toSec);
    const text = typeof c.text === "string" ? c.text.trim() : "";
    if (!text || !Number.isFinite(fromSec) || !Number.isFinite(toSec)) {
      throw new Error(
        `M89_INVALID_TEXT_OVERLAY: cue[${i}] needs text, fromSec and toSec`
      );
    }
    return { fromSec, toSec, text, role };
  });
}

/**
 * Format B cue timeline from the experiment spec (24s template, scaled):
 * hook 0-2s, optional mid label, payoff, then comment prompt to the end.
 */
export function buildFormatBOverlayCues(input: {
  hook: string;
  label?: string;
  payoff: string;
  commentPrompt: string;
  durationSec: number;
}): M89TextOverlayCue[] {
  const dur = Math.max(8, input.durationSec);
  const cues: M89TextOverlayCue[] = [
    { fromSec: 0, toSec: 2, text: input.hook, role: "hook" },
  ];
  if (input.label?.trim()) {
    const labelFrom = Number((dur * 0.25).toFixed(2));
    cues.push({
      fromSec: labelFrom,
      toSec: Number(Math.min(dur - 7, labelFrom + 3).toFixed(2)),
      text: input.label.trim(),
      role: "label",
    });
  }
  cues.push(
    {
      fromSec: Number((dur - 7).toFixed(2)),
      toSec: Number((dur - 3).toFixed(2)),
      text: input.payoff,
      role: "payoff",
    },
    {
      fromSec: Number((dur - 3).toFixed(2)),
      toSec: Number(dur.toFixed(2)),
      text: input.commentPrompt,
      role: "comment",
    }
  );
  return cues;
}

/**
 * Build the FFmpeg video filter chain (drawbox backdrop + drawtext lines)
 * for the cues. Writes UTF-8 textfiles into textfileDir so Vietnamese
 * diacritics never go through filtergraph escaping.
 * Throws on QA issues or a missing font — never silently drops text.
 */
export function buildOverlayFilter(input: {
  cues: M89TextOverlayCue[];
  width: number;
  height: number;
  durationSec?: number;
  textfileDir: string;
  fontPath?: string | null;
}): string {
  const issues = validateOverlayCues(input.cues, input);
  if (issues.length > 0) {
    throw new Error(`TEXT_OVERLAY_QA_FAILED: ${issues.join("; ")}`);
  }
  const fontPath = input.fontPath === undefined ? resolveOverlayFontPath() : input.fontPath;
  if (!fontPath) {
    throw new Error(
      "TEXT_OVERLAY_FONT_MISSING: no bold Vietnamese-capable font found " +
        "(tried VIDEO_OVERLAY_FONT, Segoe UI/Arial on Windows, Noto/DejaVu/Liberation on Linux)"
    );
  }
  fs.mkdirSync(input.textfileDir, { recursive: true });
  const filters: string[] = [];
  let counter = 0;
  for (const cue of input.cues) {
    const box = layoutOverlayCue(cue, input.width, input.height);
    const role = ROLE_LAYOUT[cue.role];
    const enable = `between(t,${cue.fromSec.toFixed(2)},${cue.toSec.toFixed(2)})`;
    const lineHeight = Math.round(box.fontSize * LINE_HEIGHT_RATIO);
    const pad = Math.round(box.fontSize * 0.35);
    filters.push(
      `drawbox=x=${Math.max(0, box.x - pad)}:y=${Math.max(0, box.y - pad)}` +
        `:w=${box.width + pad * 2}:h=${box.lines.length * lineHeight + pad * 2}` +
        `:color=black@0.45:t=fill:enable='${enable}'`
    );
    box.lines.forEach((line, lineIdx) => {
      const filePath = path.join(input.textfileDir, `overlay_${counter++}.txt`);
      fs.writeFileSync(filePath, line, "utf8");
      const y = box.y + lineIdx * lineHeight;
      filters.push(
        [
          `drawtext=fontfile='${escapeFilterPath(fontPath)}'`,
          "expansion=none",
          `textfile='${escapeFilterPath(filePath)}'`,
          `x=${box.x}+(${box.width}-text_w)/2`,
          `y=${y}`,
          `fontsize=${box.fontSize}`,
          `fontcolor=${role.fontColor}`,
          "borderw=2",
          "bordercolor=black@0.6",
          "shadowcolor=black@0.65",
          "shadowx=0",
          "shadowy=2",
          `enable='${enable}'`,
        ].join(":")
      );
    });
  }
  return filters.join(",");
}
