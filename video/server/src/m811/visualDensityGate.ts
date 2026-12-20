/**
 * M8.11 — Cổng QA thẩm mỹ mật độ chữ/hình (làn C vòng lặp đẹp).
 *
 * Vấn đề: video kiểu ISS từng đạt QA 95/100 nhưng chưa đẹp — chữ dày đặc,
 * nhãn generic "vật thể", stat pill lặp nguyên trạng qua nhiều scene,
 * headline bị cắt, cơ chế chính chiếm tỉ lệ khung quá nhỏ. Các check cũ
 * (stageOccupancy >= 0.06, layout truncated) quá lỏng nên điểm cao giả.
 *
 * Module này thuần tính toán (không IO, không phụ thuộc qaReport.ts) đo
 * từ plan + số đo frame khi có:
 *  - tỉ lệ diện tích hộp chữ / khung hình từng scene (ước lượng theo
 *    hằng số renderer viralMotionRenderer.py ở khung tham chiếu
 *    1080x1920; số đo thật textAreaFraction thắng ước lượng),
 *  - số nhãn đồng thời / scene,
 *  - cỡ chữ tối thiểu ước lượng (chữ phải co để vừa hộp thì cỡ hiệu dụng
 *    giảm; số đo thật minFontPx thắng ước lượng),
 *  - headline bị cắt: renderer wrap tối đa 2 dòng rồi rớt chữ lặng lẽ
 *    (wrap_lines_exact max_lines=2) hoặc chứa ellipsis,
 *  - stat pill lặp liên tiếp nguyên trạng qua các scene,
 *  - nhãn generic ("vật thể", "phần tử", "object", ...),
 *  - cơ chế chính chiếm tỉ lệ khung hình quá nhỏ (mechanismAreaFraction
 *    đo thật / focalRegion / anchorRegions; fallback stageOccupancyFraction
 *    của visualFrameQa quy về khung — là cận trên vì occupancy tính cả
 *    panel chữ, nên chỉ dùng khi không có số đo cơ chế riêng).
 *
 * Cho điểm 0..100 (100 - tổng trừ, có trần trừ theo từng mã lỗi) và issue
 * mã rõ để qaReport nối vào sau: TEXT_DENSITY_HIGH, LABEL_COUNT_HIGH,
 * TEXT_TOO_SMALL, HEADLINE_TRUNCATED, GENERIC_LABEL, STAT_PILL_REPEATED,
 * MECHANISM_TOO_SMALL. Kèm suggestedOverallCap: trần điểm tổng gợi ý để
 * video xấu thẩm mỹ không còn điểm cao giả (gate < 85 thì cap <= 84,
 * dưới ngưỡng publish 85 của QAReport).
 *
 * Thiếu bằng chứng thì không bịa: không scene nào -> score null /
 * grade "unavailable"; scene thiếu số đo cơ chế -> metric null, không
 * trừ điểm, nhưng summary.mechanismMeasuredScenes ghi rõ độ phủ.
 */
import type { DesignPlan } from "./designPlan.js";

export type VisualDensityIssueCode =
  | "TEXT_DENSITY_HIGH"
  | "LABEL_COUNT_HIGH"
  | "TEXT_TOO_SMALL"
  | "HEADLINE_TRUNCATED"
  | "GENERIC_LABEL"
  | "STAT_PILL_REPEATED"
  | "MECHANISM_TOO_SMALL";

export type VisualDensitySeverity = "error" | "warning";
export type VisualDensityGrade = "pass" | "warn" | "fail" | "unavailable";

export interface VisualDensityIssue {
  code: VisualDensityIssueCode;
  severity: VisualDensitySeverity;
  sceneIndex: number | null;
  message: string;
  /** Số đo làm bằng chứng, ví dụ "textAreaFraction=0.27 (ngưỡng lỗi 0.22)". */
  evidence: string;
  /** Điểm trừ của riêng issue này (trước trần theo mã). */
  deduction: number;
  /** Đường dẫn đích trong DesignPlan cho repair, ví dụ designPlan.scenes[2].visual.labels. */
  target: string | null;
}

export type StatPillLike =
  | string
  | { label?: string; value?: string }
  | readonly [string, string];

export interface VisualDensitySceneInput {
  sceneIndex: number;
  /** Headline/hook hiện trên khung (renderer wrap tối đa 2 dòng). */
  headline?: string | null;
  /** Dòng phụ dưới headline (purpose/objective). */
  subHeadline?: string | null;
  /** Nhãn đồng thời trên khung (visual.labels + textAnchors). */
  labels?: readonly string[];
  /** Dòng board số/chữ (draw_plan_board: mỗi dòng một hàng cao ~92px). */
  boardLines?: readonly string[];
  /** Chữ hiện tuần tự (event/overlay): chỉ kiểm generic/cắt cụt, không tính mật độ. */
  extraTexts?: readonly string[];
  /** Tên phần tử cơ chế (mechanism.elements): kiểm generic. */
  mechanismElements?: readonly string[];
  statPills?: readonly StatPillLike[];
  /** Cue caption dài nhất đang hiện (chỉ để ước lượng cỡ chữ hiệu dụng). */
  captionText?: string | null;
  /** Tỉ lệ diện tích cơ chế chính / khung hình 0..1, đo thật nếu có. */
  mechanismAreaFraction?: number | null;
  /** Tỉ lệ diện tích hộp chữ / khung hình 0..1, đo thật nếu có (thắng ước lượng). */
  textAreaFraction?: number | null;
  /** Cỡ chữ nhỏ nhất đo thật (px ở frameWidth), thắng ước lượng. */
  minFontPx?: number | null;
}

export interface VisualDensityGateInput {
  scenes: readonly VisualDensitySceneInput[];
  /** Khung render; mặc định 1080x1920 (autonomousCreator). */
  frameWidth?: number;
  frameHeight?: number;
  /**
   * stageOccupancyFraction từ visualFrameQa (tỉ lệ pixel khác nền trong
   * vùng stage y 15%..63%, x 5%..92%). Chỉ là fallback cận trên cho cơ chế.
   */
  stageOccupancyFraction?: number | null;
  /** Mẫu chữ bị cắt renderer ghi ở layout_qa.json (truncatedSamples). */
  layoutTruncatedSamples?: readonly string[];
  now?: Date;
}

export interface VisualDensitySceneMetrics {
  sceneIndex: number;
  /** Tỉ lệ diện tích hộp chữ tùy biến (headline/sub/nhãn/board/pill) / khung. */
  textAreaFraction: number;
  textAreaSource: "measured" | "estimated";
  labelCount: number;
  /** Cỡ chữ hiệu dụng nhỏ nhất ước lượng/đo, quy về khung rộng 1080. */
  minFontPxAt1080: number | null;
  headlineLinesEstimated: number | null;
  headlineTruncated: boolean;
  mechanismAreaFraction: number | null;
  mechanismSource: "measured" | "stage_occupancy_fallback" | null;
  /** textArea / mechanismArea khi đo được cơ chế; >1.5 là chữ lấn hình. */
  textToMechanismRatio: number | null;
}

export interface VisualDensityGateResult {
  schemaVersion: "visual-density-gate.v1";
  /** 0..100; null khi không có scene nào để đo (unavailable, không bịa điểm). */
  score: number | null;
  grade: VisualDensityGrade;
  totalDeduction: number;
  deductionByCode: Partial<Record<VisualDensityIssueCode, number>>;
  issues: VisualDensityIssue[];
  scenes: VisualDensitySceneMetrics[];
  summary: {
    sceneCount: number;
    maxTextAreaFraction: number | null;
    avgTextAreaFraction: number | null;
    maxLabelCount: number;
    minFontPxAt1080: number | null;
    mechanismMeasuredScenes: number;
    minMechanismAreaFraction: number | null;
    longestStatPillRun: number;
  };
  /**
   * Trần điểm tổng QAReport nên áp: gate >= 85 -> null (không cap);
   * gate thấp hơn -> cap <= 84 để không publishable nhờ điểm cao giả.
   */
  suggestedOverallCap: number | null;
  checkedAt: string;
}

/**
 * Ngưỡng cổng. Hằng số renderer ở khung 1080x1920 (viralMotionRenderer.py):
 * content_w = 86% bề ngang, hook font 48 wrap 2 dòng, sub 25/21, pill row
 * cao 84, board row cao 92, caption/footer/HUD là chrome cố định nên KHÔNG
 * tính vào mật độ chữ tùy biến (nếu tính, video sạch nào cũng ~25%).
 * Video sạch điển hình: headline 1-2 dòng (2.5-5%) + sub 1 dòng (~1%) +
 * 2-3 nhãn (~0.8%/nhãn) + pill row (3.8%) ≈ 9-12% khung.
 */
export const VISUAL_DENSITY_THRESHOLDS = {
  textAreaWarn: 0.16,
  textAreaError: 0.22,
  labelCountWarn: 5,
  labelCountError: 7,
  /** Cỡ chữ hiệu dụng tối thiểu ở bề ngang 1080 (pill key mono_xs=18 là chrome, không tính). */
  minFontWarnPxAt1080: 20,
  minFontErrorPxAt1080: 16,
  /** Cơ chế / khung: stage chiếm ~40-45% khung, hình tốt chiếm 12-27%. */
  mechanismWarn: 0.09,
  mechanismError: 0.05,
  /** Vùng stage của visualFrameQa: x 5%..92%, y 15%..63% của khung. */
  stageFrameFraction: 0.87 * 0.48,
} as const;

/** Trần trừ điểm theo mã: một bệnh lặp mọi scene không nuốt hết điểm một mình. */
const DEDUCTION_CAP: Record<VisualDensityIssueCode, number> = {
  TEXT_DENSITY_HIGH: 12,
  LABEL_COUNT_HIGH: 8,
  TEXT_TOO_SMALL: 8,
  HEADLINE_TRUNCATED: 12,
  GENERIC_LABEL: 8,
  STAT_PILL_REPEATED: 9,
  MECHANISM_TOO_SMALL: 12,
};

const REF_W = 1080;
const REF_H = 1920;
const CONTENT_W = 0.86 * REF_W; // pad_x 5.5% .. right_safe_x 91.5%
const FRAME_AREA = REF_W * REF_H;

/** Nhãn generic: đứng một mình không chỉ đúng vật/cơ chế nào. */
const GENERIC_LABEL_RE =
  /^(vật thể|vật|đối tượng|phần tử|thành phần|hình ảnh|hình|sơ đồ|biểu đồ|mô hình|hệ thống|dữ liệu|thông tin|nội dung|nhãn|chữ|hộp|khung|object|element|item|thing|box|panel|label|text|data|info)(\s+\d+|\s+[a-z])?$/i;

export function isGenericLabel(text: string): boolean {
  const clean = text.replace(/\s+/g, " ").trim().replace(/[:：.。]+$/, "").trim();
  return clean.length > 0 && GENERIC_LABEL_RE.test(clean);
}

function charWidthFactor(ch: string, bold: boolean): number {
  if (ch === " ") return 0.28;
  if ("ilj.,:;|!'`".includes(ch)) return 0.3;
  if ("mwMW".includes(ch)) return 0.86;
  if (ch >= "0" && ch <= "9") return 0.56;
  if (ch !== ch.toLowerCase() && ch === ch.toUpperCase()) return 0.68;
  return bold ? 0.54 : 0.5;
}

/** Ước lượng bề ngang chữ (px ở khung 1080), sai số kỳ vọng ±15%. */
export function estimateTextWidthPx(text: string, fontPx: number, bold = false): number {
  let units = 0;
  for (const ch of text) units += charWidthFactor(ch, bold);
  return units * fontPx;
}

/** Greedy wrap như renderer: trả số dòng cần để hiện trọn text. */
export function estimateWrappedLines(
  text: string,
  fontPx: number,
  maxWidthPx: number,
  bold = false
): number {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length === 0) return 0;
  let lines = 1;
  let cur = "";
  for (const word of words) {
    const cand = cur ? `${cur} ${word}` : word;
    if (estimateTextWidthPx(cand, fontPx, bold) <= maxWidthPx || !cur) {
      cur = cand;
    } else {
      lines += 1;
      cur = word;
    }
  }
  return lines;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function round3(n: number): number {
  return Number(n.toFixed(3));
}

function pillSignature(pill: StatPillLike): string {
  if (typeof pill === "string") return pill.replace(/\s+/g, " ").trim().toLowerCase();
  if (Array.isArray(pill)) {
    return `${String(pill[0] ?? "").trim()}|${String(pill[1] ?? "").trim()}`.toLowerCase();
  }
  const obj = pill as { label?: string; value?: string };
  return `${String(obj.label ?? "").trim()}|${String(obj.value ?? "").trim()}`.toLowerCase();
}

interface SceneEstimate {
  textAreaFraction: number;
  minFontPxAt1080: number | null;
  headlineLines: number | null;
  headlineTruncated: boolean;
  headlineTruncationEvidence: string | null;
}

/**
 * Ước lượng diện tích hộp chữ + cỡ chữ hiệu dụng của một scene theo
 * layout renderer. Cỡ hiệu dụng: chữ dài hơn hộp thì renderer hoặc co
 * font (pill value 28 -> 23 rồi ellipsis) hoặc cắt; ta quy về cỡ font
 * cần để vừa hộp một dòng — nhỏ hơn ngưỡng là chữ quá nhỏ/khó đọc.
 */
function estimateSceneText(scene: VisualDensitySceneInput): SceneEstimate {
  let areaPx = 0;
  const fontCandidates: number[] = [];
  let headlineLines: number | null = null;
  let headlineTruncated = false;
  let headlineTruncationEvidence: string | null = null;

  const headline = (scene.headline ?? "").trim();
  if (headline) {
    const fontPx = 48; // fonts["hook"] ở scale=1
    headlineLines = estimateWrappedLines(headline, fontPx, CONTENT_W, true);
    const shownLines = Math.min(2, headlineLines);
    areaPx += shownLines * fontPx * 1.16 * CONTENT_W;
    fontCandidates.push(fontPx);
    if (/…|\.\.\./.test(headline)) {
      headlineTruncated = true;
      headlineTruncationEvidence = `headline chứa ellipsis: "${headline}"`;
    } else if (headlineLines > 2) {
      headlineTruncated = true;
      headlineTruncationEvidence =
        `headline cần ~${headlineLines} dòng ở font 48 nhưng renderer chỉ vẽ 2 dòng, phần thừa bị rớt: "${headline}"`;
    }
  }

  const sub = (scene.subHeadline ?? "").trim();
  if (sub) {
    // Renderer thử reg_sm 25, không vừa một dòng thì reg_xs 21, rồi wrap 2 dòng.
    const fontPx = estimateTextWidthPx(sub, 25) <= CONTENT_W ? 25 : 21;
    const lines = Math.min(2, estimateWrappedLines(sub, fontPx, CONTENT_W));
    areaPx += lines * fontPx * 1.24 * Math.min(CONTENT_W, estimateTextWidthPx(sub, fontPx));
    fontCandidates.push(fontPx);
  }

  const labels = (scene.labels ?? []).map((s) => s.trim()).filter(Boolean);
  for (const label of labels) {
    const fontPx = 23; // bold_xs cho nhãn neo phần tử
    const textW = estimateTextWidthPx(label, fontPx, true);
    const boxW = Math.min(0.46 * CONTENT_W, textW + 36);
    areaPx += boxW * fontPx * 1.9;
    // Nhãn dài hơn hộp tối đa ~46% content: phải co chữ mới vừa.
    const effective = textW > 0.46 * CONTENT_W - 36
      ? fontPx * ((0.46 * CONTENT_W - 36) / textW)
      : fontPx;
    fontCandidates.push(effective);
  }

  const boardLines = (scene.boardLines ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 3);
  for (const line of boardLines) {
    // draw_plan_board: panel 92% stage, mỗi dòng cao 92px.
    areaPx += 0.92 * CONTENT_W * 92;
    const textW = estimateTextWidthPx(line, 28, true);
    const effective = textW > 0.92 * CONTENT_W - 48
      ? 28 * ((0.92 * CONTENT_W - 48) / textW)
      : 28;
    fontCandidates.push(effective);
  }

  const pills = (scene.statPills ?? []).map(pillSignature).filter((s) => s.replace("|", "").trim());
  if (pills.length > 0) {
    areaPx += CONTENT_W * 84; // pill row portrait cao 84px
    const pillW = (CONTENT_W - 12 * (pills.length - 1)) / pills.length;
    for (const pill of scene.statPills ?? []) {
      const value = typeof pill === "string"
        ? pill
        : Array.isArray(pill)
          ? String(pill[1] ?? "")
          : String((pill as { value?: string }).value ?? "");
      if (!value.trim()) continue;
      const textW = estimateTextWidthPx(value.trim(), 28, true); // bold_sm, co xuống bold_xs 23
      const effective = textW > pillW - 36 ? 28 * ((pillW - 36) / textW) : 28;
      fontCandidates.push(effective);
    }
  }

  const caption = (scene.captionText ?? "").trim();
  if (caption) {
    // Caption font 38, hộp cao 10.5% khung: cue quá dài phải co/wrap chật.
    const lines = estimateWrappedLines(caption, 38, CONTENT_W - 40, true);
    if (lines > 2) fontCandidates.push(38 * (2 / lines));
  }

  return {
    textAreaFraction: clamp01(areaPx / FRAME_AREA),
    minFontPxAt1080: fontCandidates.length ? Math.min(...fontCandidates) : null,
    headlineLines,
    headlineTruncated,
    headlineTruncationEvidence,
  };
}

export function evaluateVisualDensityGate(
  input: VisualDensityGateInput
): VisualDensityGateResult {
  const checkedAt = (input.now ?? new Date()).toISOString();
  const scenes = [...(input.scenes ?? [])].sort((a, b) => a.sceneIndex - b.sceneIndex);
  const frameWidth = input.frameWidth && input.frameWidth > 0 ? input.frameWidth : REF_W;
  const fontScaleTo1080 = REF_W / frameWidth;
  const t = VISUAL_DENSITY_THRESHOLDS;

  if (scenes.length === 0) {
    return {
      schemaVersion: "visual-density-gate.v1",
      score: null,
      grade: "unavailable",
      totalDeduction: 0,
      deductionByCode: {},
      issues: [],
      scenes: [],
      summary: {
        sceneCount: 0,
        maxTextAreaFraction: null,
        avgTextAreaFraction: null,
        maxLabelCount: 0,
        minFontPxAt1080: null,
        mechanismMeasuredScenes: 0,
        minMechanismAreaFraction: null,
        longestStatPillRun: 0,
      },
      suggestedOverallCap: null,
      checkedAt,
    };
  }

  const issues: VisualDensityIssue[] = [];
  const metrics: VisualDensitySceneMetrics[] = [];
  const layoutSamples = (input.layoutTruncatedSamples ?? [])
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  for (const scene of scenes) {
    const idx = scene.sceneIndex;
    const est = estimateSceneText(scene);
    const measuredText = typeof scene.textAreaFraction === "number" && Number.isFinite(scene.textAreaFraction);
    const textAreaFraction = measuredText ? clamp01(scene.textAreaFraction!) : est.textAreaFraction;
    const labels = (scene.labels ?? []).map((s) => s.trim()).filter(Boolean);
    const boardLines = (scene.boardLines ?? []).map((s) => s.trim()).filter(Boolean);
    const labelCount = labels.length + boardLines.length;

    const measuredFont = typeof scene.minFontPx === "number" && Number.isFinite(scene.minFontPx);
    const minFontPxAt1080 = measuredFont
      ? scene.minFontPx! * fontScaleTo1080
      : est.minFontPxAt1080;

    let mechanismAreaFraction: number | null = null;
    let mechanismSource: VisualDensitySceneMetrics["mechanismSource"] = null;
    if (typeof scene.mechanismAreaFraction === "number" && Number.isFinite(scene.mechanismAreaFraction)) {
      mechanismAreaFraction = clamp01(scene.mechanismAreaFraction);
      mechanismSource = "measured";
    } else if (
      typeof input.stageOccupancyFraction === "number" &&
      Number.isFinite(input.stageOccupancyFraction)
    ) {
      mechanismAreaFraction = clamp01(input.stageOccupancyFraction * t.stageFrameFraction);
      mechanismSource = "stage_occupancy_fallback";
    }

    // Headline cắt: ước lượng wrap/ellipsis, hoặc layout_qa xác nhận mẫu
    // cắt trùng headline (renderer ghi chữ đã bị fit_single_line cắt).
    let headlineTruncated = est.headlineTruncated;
    let truncationEvidence = est.headlineTruncationEvidence;
    const headline = (scene.headline ?? "").trim();
    if (!headlineTruncated && headline && layoutSamples.length > 0) {
      const hit = layoutSamples.find((sample) => {
        const bare = sample.replace(/…|\.\.\.$/, "").trim();
        return bare.length >= 8 && (headline.startsWith(bare) || bare.startsWith(headline.slice(0, 24)));
      });
      if (hit) {
        headlineTruncated = true;
        truncationEvidence = `layout_qa ghi headline bị cắt khi render: "${hit}"`;
      }
    }

    metrics.push({
      sceneIndex: idx,
      textAreaFraction: round3(textAreaFraction),
      textAreaSource: measuredText ? "measured" : "estimated",
      labelCount,
      minFontPxAt1080: minFontPxAt1080 == null ? null : Number(minFontPxAt1080.toFixed(1)),
      headlineLinesEstimated: est.headlineLines,
      headlineTruncated,
      mechanismAreaFraction: mechanismAreaFraction == null ? null : round3(mechanismAreaFraction),
      mechanismSource,
      textToMechanismRatio:
        mechanismAreaFraction != null && mechanismAreaFraction > 0
          ? Number((textAreaFraction / mechanismAreaFraction).toFixed(2))
          : null,
    });

    if (textAreaFraction > t.textAreaWarn) {
      const isError = textAreaFraction > t.textAreaError;
      issues.push({
        code: "TEXT_DENSITY_HIGH",
        severity: isError ? "error" : "warning",
        sceneIndex: idx,
        message: `Scene ${idx}: hộp chữ chiếm ${Math.round(textAreaFraction * 100)}% khung hình — chữ lấn hình, khung chật`,
        evidence: `textAreaFraction=${round3(textAreaFraction)} (${measuredText ? "đo thật" : "ước lượng layout renderer"}), ngưỡng cảnh báo ${t.textAreaWarn}, lỗi ${t.textAreaError}`,
        deduction: isError ? 5 : 3,
        target: `designPlan.scenes[${idx}].visual`,
      });
    }

    if (labelCount >= t.labelCountWarn) {
      const isError = labelCount >= t.labelCountError;
      issues.push({
        code: "LABEL_COUNT_HIGH",
        severity: isError ? "error" : "warning",
        sceneIndex: idx,
        message: `Scene ${idx}: ${labelCount} nhãn/board line đồng thời trên khung — mắt không biết nhìn đâu`,
        evidence: `labelCount=${labelCount}, ngưỡng cảnh báo ${t.labelCountWarn}, lỗi ${t.labelCountError}`,
        deduction: isError ? 3 : 2,
        target: `designPlan.scenes[${idx}].visual.labels`,
      });
    }

    if (minFontPxAt1080 != null && minFontPxAt1080 < t.minFontWarnPxAt1080) {
      const isError = minFontPxAt1080 < t.minFontErrorPxAt1080;
      issues.push({
        code: "TEXT_TOO_SMALL",
        severity: isError ? "error" : "warning",
        sceneIndex: idx,
        message: `Scene ${idx}: cỡ chữ hiệu dụng nhỏ nhất ~${minFontPxAt1080.toFixed(1)}px ở bề ngang 1080 — trên điện thoại khó đọc`,
        evidence: `minFontPxAt1080=${minFontPxAt1080.toFixed(1)} (${measuredFont ? "đo thật" : "ước lượng co chữ vừa hộp"}), ngưỡng cảnh báo ${t.minFontWarnPxAt1080}px, lỗi ${t.minFontErrorPxAt1080}px`,
        deduction: isError ? 3 : 2,
        target: `designPlan.scenes[${idx}].visual.labels`,
      });
    }

    if (headlineTruncated) {
      issues.push({
        code: "HEADLINE_TRUNCATED",
        severity: "error",
        sceneIndex: idx,
        message: `Scene ${idx}: headline bị cắt/tràn hộp 2 dòng`,
        evidence: truncationEvidence ?? `headline="${headline}"`,
        deduction: 5,
        target: idx === 0 ? "designPlan.hook.text" : `designPlan.scenes[${idx}]`,
      });
    }

    const genericHits: Array<{ text: string; where: string }> = [];
    const seenGeneric = new Set<string>();
    const collectGeneric = (texts: readonly string[] | undefined, where: string) => {
      for (const raw of texts ?? []) {
        const text = raw.trim();
        if (!text || !isGenericLabel(text)) continue;
        const key = text.toLowerCase();
        if (seenGeneric.has(key)) continue;
        seenGeneric.add(key);
        genericHits.push({ text, where });
      }
    };
    collectGeneric(labels, "visual.labels");
    collectGeneric(boardLines, "boardLines");
    collectGeneric(scene.extraTexts, "visual.events/overlayTexts");
    collectGeneric(scene.mechanismElements, "visual.mechanism.elements");
    for (const hit of genericHits) {
      issues.push({
        code: "GENERIC_LABEL",
        severity: "warning",
        sceneIndex: idx,
        message: `Scene ${idx}: nhãn generic "${hit.text}" (${hit.where}) không chỉ đúng vật/cơ chế nào`,
        evidence: `label="${hit.text}" khớp danh sách generic; nhãn phải gọi tên đúng phần tử (vd "trạm ISS", "Trái Đất")`,
        deduction: 2,
        target: `designPlan.scenes[${idx}].${hit.where}`,
      });
    }

    if (mechanismAreaFraction != null && mechanismAreaFraction < t.mechanismWarn) {
      const isError = mechanismAreaFraction < t.mechanismError;
      issues.push({
        code: "MECHANISM_TOO_SMALL",
        severity: isError ? "error" : "warning",
        sceneIndex: idx,
        message: `Scene ${idx}: cơ chế chính chỉ chiếm ${Math.round(mechanismAreaFraction * 100)}% khung hình — hình nhỏ, chữ/panel chiếm sân khấu`,
        evidence:
          `mechanismAreaFraction=${round3(mechanismAreaFraction)} (${mechanismSource === "measured" ? "đo thật" : "fallback stageOccupancy quy về khung, là cận trên"}), ` +
          `ngưỡng cảnh báo ${t.mechanismWarn}, lỗi ${t.mechanismError}; text/mechanism=${mechanismAreaFraction > 0 ? (textAreaFraction / mechanismAreaFraction).toFixed(2) : "∞"}`,
        deduction: isError ? 5 : 3,
        target: `designPlan.scenes[${idx}].visual.mechanism`,
      });
    }
  }

  // Stat pill lặp liên tiếp nguyên trạng: pill là chrome tĩnh, lặp qua
  // nhiều scene liên tiếp nghĩa là khung không đổi theo nội dung.
  const pillSets = scenes.map((scene) => {
    const sigs = (scene.statPills ?? []).map(pillSignature).filter((s) => s.replace("|", "").trim());
    return sigs.length ? [...sigs].sort().join(";;") : null;
  });
  let longestRun = 0;
  let runStart = 0;
  for (let i = 1; i <= pillSets.length; i++) {
    const continues = i < pillSets.length && pillSets[i] !== null && pillSets[i] === pillSets[runStart];
    if (continues) continue;
    const runLength = pillSets[runStart] ? i - runStart : 0;
    longestRun = Math.max(longestRun, runLength);
    if (runLength >= 2) {
      const from = scenes[runStart]!.sceneIndex;
      const to = scenes[i - 1]!.sceneIndex;
      issues.push({
        code: "STAT_PILL_REPEATED",
        severity: runLength >= 3 ? "error" : "warning",
        sceneIndex: from,
        message: `Stat pill lặp nguyên trạng ${runLength} scene liên tiếp (scene ${from}–${to}) — chrome tĩnh không đổi theo nội dung`,
        evidence: `pillSet="${pillSets[runStart]}" lặp ${runLength} scene liên tiếp`,
        deduction: 3 * (runLength - 1),
        target: "statPills",
      });
    }
    runStart = i;
  }

  const deductionByCode: Partial<Record<VisualDensityIssueCode, number>> = {};
  for (const issue of issues) {
    deductionByCode[issue.code] = (deductionByCode[issue.code] ?? 0) + issue.deduction;
  }
  let totalDeduction = 0;
  for (const code of Object.keys(deductionByCode) as VisualDensityIssueCode[]) {
    deductionByCode[code] = Math.min(DEDUCTION_CAP[code], deductionByCode[code]!);
    totalDeduction += deductionByCode[code]!;
  }
  const score = Math.max(0, Math.min(100, 100 - totalDeduction));
  const grade: VisualDensityGrade = score >= 85 ? "pass" : score >= 70 ? "warn" : "fail";
  const suggestedOverallCap = score >= 85 ? null : Math.min(84, Math.round(50 + score * 0.4));

  const textFractions = metrics.map((m) => m.textAreaFraction);
  const mechanismFractions = metrics
    .map((m) => m.mechanismAreaFraction)
    .filter((n): n is number => n != null);
  const fontValues = metrics
    .map((m) => m.minFontPxAt1080)
    .filter((n): n is number => n != null);

  return {
    schemaVersion: "visual-density-gate.v1",
    score,
    grade,
    totalDeduction,
    deductionByCode,
    issues,
    scenes: metrics,
    summary: {
      sceneCount: scenes.length,
      maxTextAreaFraction: textFractions.length ? Math.max(...textFractions) : null,
      avgTextAreaFraction: textFractions.length
        ? round3(textFractions.reduce((a, b) => a + b, 0) / textFractions.length)
        : null,
      maxLabelCount: metrics.reduce((m, s) => Math.max(m, s.labelCount), 0),
      minFontPxAt1080: fontValues.length ? Math.min(...fontValues) : null,
      mechanismMeasuredScenes: mechanismFractions.length,
      minMechanismAreaFraction: mechanismFractions.length ? Math.min(...mechanismFractions) : null,
      longestStatPillRun: longestRun,
    },
    suggestedOverallCap,
    checkedAt,
  };
}

/**
 * Adapter DesignPlan (+ số đo frame tùy chọn) -> input cổng.
 * - headline: scene 0 là hook; scene sau renderer dùng title storyboard
 *   không nằm trong DesignPlan nên để null (không bịa), trừ khi caller
 *   truyền headlinesPerScene.
 * - boardLines chỉ khi scene không có mechanism (renderer bỏ board khi
 *   có mechanism); có mechanism thì onScreenText tính như nhãn.
 * - mechanismAreaFraction từ asset.focalRegion, else tổng anchorRegions.
 * - stat pill không nằm trong DesignPlan (curated spec cấp lúc render)
 *   nên caller truyền statPillsPerScene nếu có.
 */
export function visualDensityInputFromPlan(params: {
  plan: DesignPlan;
  headlinesPerScene?: ReadonlyArray<string | null | undefined>;
  statPillsPerScene?: ReadonlyArray<readonly StatPillLike[] | null | undefined>;
  mechanismAreaPerScene?: ReadonlyArray<number | null | undefined>;
  stageOccupancyFraction?: number | null;
  layoutTruncatedSamples?: readonly string[];
  frameWidth?: number;
  frameHeight?: number;
  now?: Date;
}): VisualDensityGateInput {
  const { plan } = params;
  const scenes: VisualDensitySceneInput[] = plan.scenes.map((scene, i) => {
    const visual = scene.visual;
    const hasMechanism = Boolean(visual?.mechanism);
    const labelSet = new Set<string>();
    for (const label of visual?.labels ?? []) if (label.trim()) labelSet.add(label.trim());
    for (const anchor of visual?.textAnchors ?? []) {
      if (anchor.text?.trim()) labelSet.add(anchor.text.trim());
    }
    const onScreen = (visual?.onScreenText ?? []).map((s) => s.trim()).filter(Boolean);
    if (hasMechanism) for (const text of onScreen) labelSet.add(text);

    let mechanismAreaFraction: number | null =
      params.mechanismAreaPerScene?.[i] ?? null;
    if (mechanismAreaFraction == null && visual?.asset?.focalRegion) {
      const r = visual.asset.focalRegion;
      mechanismAreaFraction = clamp01(Math.max(0, r.w) * Math.max(0, r.h));
    }
    if (mechanismAreaFraction == null && visual?.asset?.anchorRegions) {
      const total = Object.values(visual.asset.anchorRegions).reduce(
        (sum, r) => sum + Math.max(0, r.w) * Math.max(0, r.h),
        0
      );
      if (total > 0) mechanismAreaFraction = clamp01(total);
    }

    const captionText = (scene.captionCues ?? [])
      .map((cue) => cue.text.trim())
      .sort((a, b) => b.length - a.length)[0] ?? null;

    return {
      sceneIndex: scene.sceneIndex,
      headline: params.headlinesPerScene?.[i] ?? (i === 0 ? plan.hook.text : null),
      subHeadline: scene.objective ?? null,
      labels: [...labelSet],
      boardLines: hasMechanism ? [] : onScreen,
      extraTexts: [
        ...(visual?.events ?? []).map((e) => e.label),
        ...(scene.overlayTexts ?? []).map((o) => o.text),
      ],
      mechanismElements: visual?.mechanism?.elements ?? [],
      statPills: params.statPillsPerScene?.[i] ?? [],
      captionText,
      mechanismAreaFraction,
    };
  });
  return {
    scenes,
    frameWidth: params.frameWidth,
    frameHeight: params.frameHeight,
    stageOccupancyFraction: params.stageOccupancyFraction ?? null,
    layoutTruncatedSamples: params.layoutTruncatedSamples,
    now: params.now,
  };
}
