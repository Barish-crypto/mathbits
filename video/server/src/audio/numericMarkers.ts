/**
 * Numeric markers trong timing manifest (Abigail chốt 2026-12-17
 * 03:26–03:27 ICT qua hub Barish 34008c77 + 061ae64f): bỏ luôn
 * caption burn-in, nhưng số liệu phải khớp hình — giọng đọc số nào
 * thì hình lúc đó hiện đúng số đó, thanh/biểu đồ vẽ đúng giá trị
 * thật, nhãn khớp claim nguồn.
 *
 * Phần của lane Voice: timing manifest đánh dấu mốc đọc từng số
 * (giá trị hiển thị + giá trị số + đơn vị + claimIds + cửa sổ thời
 * gian) để Visual (Amani) gắn sự kiện hình vào đúng mốc và QA
 * (Paul) đối chiếu số trên hình với claim + mốc giọng đọc.
 *
 * Trung thực timing: biên segment là đo thật (measured_segment);
 * vị trí số bên trong segment là ƯỚC LƯỢNG theo tỉ lệ token của
 * cụm số-đọc trong spokenText (timingSource ghi rõ
 * "estimated_token_in_measured_segment"), chưa phải forced-align
 * mức từ. Không khai timestamp thật khi chưa đo ASR/align.
 */
import { viDecimalWords, viNumberWords } from "./pronunciation.js";

export type NumericMarkerKind = "percent" | "quantity" | "time_period" | "year";

export interface NumericMarker {
  segmentId: string;
  sceneId?: string;
  /** Claim nguồn của segment chứa số — nhãn hình phải khớp claim này. */
  claimIds: string[];
  kind: NumericMarkerKind;
  /** Nguyên văn số như narration hiển thị, vd "56,70%", "Quý 2/2026". */
  displayValue: string;
  /** Giá trị số như hiển thị (56,70% -> 56.7; Quý 2/2026 -> null). */
  numericValue: number | null;
  unit: string | null;
  /** Percent -> tỉ lệ 0..1 (56,70% -> 0.567) để vẽ thanh đúng scale. */
  fraction: number | null;
  /** Quantity có hệ số (tỷ/triệu/nghìn) -> giá trị tuyệt đối; còn lại = numericValue. */
  absoluteValue: number | null;
  /** Dạng đọc tiếng Việt kỳ vọng trong spokenText. */
  spokenValue: string;
  /** true khi cụm số-đọc tìm thấy nguyên văn trong spokenText của segment. */
  spokenMatch: boolean;
  startSec: number;
  endSec: number;
  timingSource: "estimated_token_in_measured_segment";
  /** "spoken_token" = tỉ lệ token cụm đọc; "display_offset" = fallback vị trí ký tự. */
  timingBasis: "spoken_token" | "display_offset";
}

export interface NumericMarkerEntry {
  segmentId: string;
  sceneId?: string;
  claimIds?: string[];
  displayText: string;
  spokenText?: string;
  startSec: number;
  endSec: number;
}

const UNIT_MULTIPLIERS: Record<string, number> = {
  "tỷ": 1e9,
  "triệu": 1e6,
  "nghìn": 1e3,
};

const NUMBER_RE =
  /(?<quarterA>quý\s*(?<qA>[1-4])\s*\/\s*(?<yA>\d{4}))|(?<quarterB>(?<yB>\d{4})\s*Q(?<qB>[1-4])\b)|(?<quarterC>\bQ(?<qC>[1-4])\s*\/\s*(?<yC>\d{4}))|(?<percent>(?<pctNum>\d{1,3}(?:\.\d{3})*,\d+|\d+,\d+|\d+)\s*%)|(?<quantity>(?<qtyNum>\d{1,3}(?:\.\d{3})*,\d+|\d+,\d+|\d{1,3}(?:\.\d{3})+|\d+)(?:\s*(?<unit>tỷ|triệu|nghìn|lần|điểm|USD|EUR|đô la|euro))?)/gi;

function parseViNumber(raw: string): number {
  return Number(raw.replace(/\./g, "").replace(",", "."));
}

function spokenForNumber(raw: string): string {
  return raw.includes(",") ? viDecimalWords(raw) : viNumberWords(parseViNumber(raw));
}

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[.,;:!?()"'“”‘’—–-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function findTokenSubsequence(haystack: string[], needle: string[]): number {
  if (!needle.length || needle.length > haystack.length) return -1;
  for (let i = 0; i + needle.length <= haystack.length; i++) {
    if (needle.every((tok, j) => haystack[i + j] === tok)) return i;
  }
  return -1;
}

interface ParsedNumber {
  kind: NumericMarkerKind;
  displayValue: string;
  numericValue: number | null;
  unit: string | null;
  spokenValue: string;
  index: number;
}

export function parseNarrationNumbers(displayText: string): ParsedNumber[] {
  const out: ParsedNumber[] = [];
  for (const match of displayText.matchAll(NUMBER_RE)) {
    const g = match.groups ?? {};
    const index = match.index ?? 0;
    if (g.quarterA || g.quarterB || g.quarterC) {
      const q = Number(g.qA ?? g.qB ?? g.qC);
      const y = Number(g.yA ?? g.yB ?? g.yC);
      out.push({
        kind: "time_period",
        displayValue: match[0].trim(),
        numericValue: null,
        unit: null,
        spokenValue: `quý ${viNumberWords(q)} năm ${viNumberWords(y)}`,
        index,
      });
    } else if (g.percent) {
      out.push({
        kind: "percent",
        displayValue: match[0].trim(),
        numericValue: parseViNumber(g.pctNum!),
        unit: "%",
        spokenValue: `${spokenForNumber(g.pctNum!)} phần trăm`,
        index,
      });
    } else if (g.quantity) {
      const value = parseViNumber(g.qtyNum!);
      const unit = g.unit ?? null;
      const isYear = !unit && /^\d{4}$/.test(g.qtyNum!) && value >= 1900 && value <= 2100;
      out.push({
        kind: isYear ? "year" : "quantity",
        displayValue: match[0].trim(),
        numericValue: value,
        unit,
        spokenValue: `${spokenForNumber(g.qtyNum!)}${unit ? ` ${unit}` : ""}`,
        index,
      });
    }
  }
  return out;
}

export function buildNumericMarkers(
  entries: readonly NumericMarkerEntry[]
): NumericMarker[] {
  const markers: NumericMarker[] = [];
  for (const entry of entries) {
    const span = Math.max(0, entry.endSec - entry.startSec);
    const spokenTokens = normalizeTokens(entry.spokenText ?? "");
    for (const parsed of parseNarrationNumbers(entry.displayText)) {
      const needle = normalizeTokens(parsed.spokenValue);
      let tokenIndex = findTokenSubsequence(spokenTokens, needle);
      // Scriptwriter hay đọc năm gọn "hai nghìn hai mươi sáu" thay vì
      // "hai nghìn không trăm hai mươi sáu" — thử bỏ "không trăm".
      if (tokenIndex < 0) {
        const relaxed = needle.filter(
          (tok, i) => !(tok === "không" && needle[i + 1] === "trăm") && !(tok === "trăm" && needle[i - 1] === "không")
        );
        if (relaxed.length !== needle.length) {
          tokenIndex = findTokenSubsequence(spokenTokens, relaxed);
          if (tokenIndex >= 0) needle.splice(0, needle.length, ...relaxed);
        }
      }
      let startSec: number;
      let endSec: number;
      let timingBasis: NumericMarker["timingBasis"];
      if (tokenIndex >= 0 && spokenTokens.length > 0) {
        timingBasis = "spoken_token";
        startSec = entry.startSec + (span * tokenIndex) / spokenTokens.length;
        endSec =
          entry.startSec + (span * (tokenIndex + needle.length)) / spokenTokens.length;
      } else {
        timingBasis = "display_offset";
        const total = Math.max(1, entry.displayText.length);
        startSec = entry.startSec + (span * parsed.index) / total;
        endSec =
          entry.startSec + (span * (parsed.index + parsed.displayValue.length)) / total;
      }
      startSec = Number(Math.max(entry.startSec, Math.min(startSec, entry.endSec)).toFixed(3));
      endSec = Number(
        Math.max(startSec, Math.min(Math.max(endSec, startSec + 0.05), entry.endSec)).toFixed(3)
      );
      const multiplier = parsed.unit ? UNIT_MULTIPLIERS[parsed.unit] : undefined;
      markers.push({
        segmentId: entry.segmentId,
        sceneId: entry.sceneId,
        claimIds: entry.claimIds ?? [],
        kind: parsed.kind,
        displayValue: parsed.displayValue,
        numericValue: parsed.numericValue,
        unit: parsed.unit,
        fraction:
          parsed.kind === "percent" && parsed.numericValue !== null
            ? Number((parsed.numericValue / 100).toFixed(6))
            : null,
        absoluteValue:
          parsed.numericValue === null
            ? null
            : multiplier
              ? Number((parsed.numericValue * multiplier).toPrecision(15))
              : parsed.numericValue,
        spokenValue: parsed.spokenValue,
        spokenMatch: timingBasis === "spoken_token",
        startSec,
        endSec,
        timingSource: "estimated_token_in_measured_segment",
        timingBasis,
      });
    }
  }
  return markers.sort((a, b) => a.startSec - b.startSec);
}

/**
 * Gate cho QA/Visual: mọi số trong narration phải có marker, cửa sổ
 * marker nằm trong segment đo thật, giá trị parse được. Lệch là
 * violation (Paul: số trên hình lệch claim/mốc đọc = FAIL).
 */
export function validateNumericMarkers(
  entries: readonly NumericMarkerEntry[],
  markers: readonly NumericMarker[]
): string[] {
  const violations: string[] = [];
  for (const entry of entries) {
    const expected = parseNarrationNumbers(entry.displayText);
    const actual = markers.filter((m) => m.segmentId === entry.segmentId);
    if (actual.length !== expected.length) {
      violations.push(
        `${entry.segmentId}: narration có ${expected.length} số (${expected
          .map((n) => n.displayValue)
          .join(", ")}) nhưng manifest có ${actual.length} numeric marker`
      );
    }
    for (const marker of actual) {
      if (marker.startSec < entry.startSec || marker.endSec > entry.endSec) {
        violations.push(
          `${entry.segmentId}: marker ${marker.displayValue} [${marker.startSec}..${marker.endSec}] ngoài segment [${entry.startSec}..${entry.endSec}]`
        );
      }
      if (marker.kind !== "time_period" && (marker.numericValue === null || !Number.isFinite(marker.numericValue))) {
        violations.push(`${entry.segmentId}: marker ${marker.displayValue} không parse được giá trị số`);
      }
      if (marker.kind === "percent" && marker.fraction === null) {
        violations.push(`${entry.segmentId}: marker ${marker.displayValue} thiếu fraction cho scale thanh`);
      }
    }
  }
  return violations;
}

export function assertNumericMarkers(
  entries: readonly NumericMarkerEntry[],
  markers: readonly NumericMarker[]
): void {
  const violations = validateNumericMarkers(entries, markers);
  if (violations.length) {
    throw new Error(`NUMERIC_MARKER_VIOLATION: ${violations.join("; ")}`);
  }
}
