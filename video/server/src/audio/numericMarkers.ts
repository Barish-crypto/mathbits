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
 * Trung thực timing: biên segment là đo thật (measured_segment).
 * Khi entry có wordTimestamps ASR thật, mốc neo vào token ASR khớp
 * cụm số-đọc (timingSource "asr_word_timestamps", Paul hook0457
 * 2026-12-16: token-estimate lệch ASR tới 1,12s). Không có ASR thì
 * vị trí là ƯỚC LƯỢNG theo tỉ lệ token trong spokenText
 * (timingSource "estimated_token_in_measured_segment") — không khai
 * timestamp thật khi chưa đo ASR/align.
 */
import { viDecimalWords, viNumberWords } from "./pronunciation.js";

export type NumericMarkerKind =
  | "percent"
  | "percentage_point"
  | "quantity"
  | "time_period"
  | "year";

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
  timingSource: "estimated_token_in_measured_segment" | "asr_word_timestamps";
  /** "asr_word" = neo token ASR thật; "spoken_token" = tỉ lệ token cụm đọc; "display_offset" = fallback vị trí ký tự. */
  timingBasis: "asr_word" | "spoken_token" | "display_offset";
}

export interface NumericWordTimestamp {
  word: string;
  startSec: number;
  endSec: number;
}

export interface NumericMarkerEntry {
  segmentId: string;
  sceneId?: string;
  claimIds?: string[];
  displayText: string;
  spokenText?: string;
  startSec: number;
  endSec: number;
  /**
   * Word timestamps ASR thật trên timeline manifest (tuyệt đối, cùng
   * gốc với startSec/endSec của segment). Có thì mốc số neo vào
   * token ASR; không có thì khai ước lượng token, không giả ASR.
   */
  wordTimestamps?: readonly NumericWordTimestamp[];
}

const UNIT_MULTIPLIERS: Record<string, number> = {
  "tỷ": 1e9,
  "triệu": 1e6,
  "nghìn": 1e3,
};

// Unit phải giữ nguyên trong marker (Paul hook0457 Q3/Q6: "1.092,4
// tấn"/"863 tấn" mất unit; Q5: "0,12 điểm phần trăm" bị parse thành
// quantity unit "điểm" thay vì pp). "điểm phần trăm" đứng trước
// "điểm" để khớp dài nhất; hệ số tỷ/triệu/nghìn có thể kèm đơn vị
// sau nó ("1.092,4 tỷ USD", "5 nghìn tấn") — giữ cả cụm làm unit.
const NUMBER_RE =
  /(?<quarterA>quý\s*(?<qA>[1-4])\s*\/\s*(?<yA>\d{4}))|(?<quarterB>(?<yB>\d{4})\s*Q(?<qB>[1-4])\b)|(?<quarterC>\bQ(?<qC>[1-4])\s*\/\s*(?<yC>\d{4}))|(?<percent>(?<pctNum>\d{1,3}(?:\.\d{3})*,\d+|\d+,\d+|\d+)\s*%)|(?<quantity>(?<qtyNum>\d{1,3}(?:\.\d{3})*,\d+|\d+,\d+|\d{1,3}(?:\.\d{3})+|\d+)(?:\s*(?<unit>điểm phần trăm|(?:tỷ|triệu|nghìn)(?:\s+(?:USD|EUR|đô la|euro|tấn|kg))?|tấn|kg|km|lần|điểm|USD|EUR|đô la|euro))?)/gi;

function parseViNumber(raw: string): number {
  return Number(raw.replace(/\./g, "").replace(",", "."));
}

function spokenForNumber(raw: string): string {
  return raw.includes(",") ? viDecimalWords(raw) : viNumberWords(parseViNumber(raw));
}

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    // ASR hay trả "%" rời hoặc dính số ("70%", ",60%,") trong khi
    // spokenText đọc "phần trăm" — chuẩn hoá về cùng token.
    .replace(/%/g, " phần trăm ")
    .replace(/[.,;:!?()"'“”‘’—–\/-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function findTokenSubsequence(
  haystack: string[],
  needle: string[],
  from = 0
): number {
  if (!needle.length || needle.length > haystack.length) return -1;
  for (let i = from; i + needle.length <= haystack.length; i++) {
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
      const rawUnit = g.unit?.replace(/\s+/g, " ") ?? null;
      // "điểm phần trăm" là pp, không phải quantity unit "điểm" (Q5).
      const isPp = rawUnit === "điểm phần trăm";
      const unit = isPp ? "pp" : rawUnit;
      const isYear = !rawUnit && /^\d{4}$/.test(g.qtyNum!) && value >= 1900 && value <= 2100;
      out.push({
        kind: isPp ? "percentage_point" : isYear ? "year" : "quantity",
        displayValue: match[0].trim(),
        numericValue: value,
        unit,
        spokenValue: `${spokenForNumber(g.qtyNum!)}${rawUnit ? ` ${rawUnit}` : ""}`,
        index,
      });
    }
  }
  return out;
}

interface AsrToken {
  token: string;
  startSec: number;
  endSec: number;
}

function flattenAsrTokens(entry: NumericMarkerEntry): AsrToken[] {
  const out: AsrToken[] = [];
  for (const w of entry.wordTimestamps ?? []) {
    for (const token of normalizeTokens(w.word)) {
      out.push({ token, startSec: w.startSec, endSec: w.endSec });
    }
  }
  return out;
}

function relaxedNeedle(needle: string[]): string[] {
  return needle.filter(
    (tok, i) =>
      !(tok === "không" && needle[i + 1] === "trăm") &&
      !(tok === "trăm" && needle[i - 1] === "không")
  );
}

export function buildNumericMarkers(
  entries: readonly NumericMarkerEntry[]
): NumericMarker[] {
  const markers: NumericMarker[] = [];
  for (const entry of entries) {
    const span = Math.max(0, entry.endSec - entry.startSec);
    const spokenTokens = normalizeTokens(entry.spokenText ?? "");
    const asrTokens = flattenAsrTokens(entry);
    const asrTokenTexts = asrTokens.map((t) => t.token);
    // Số trùng nhau trong cùng segment phải neo vào lần đọc tương
    // ứng, không phải cùng một token đầu tiên.
    let spokenCursor = 0;
    let asrCursor = 0;
    for (const parsed of parseNarrationNumbers(entry.displayText)) {
      const needle = normalizeTokens(parsed.spokenValue);
      let tokenIndex = findTokenSubsequence(spokenTokens, needle, spokenCursor);
      if (tokenIndex < 0) tokenIndex = findTokenSubsequence(spokenTokens, needle);
      // Scriptwriter hay đọc năm gọn "hai nghìn hai mươi sáu" thay vì
      // "hai nghìn không trăm hai mươi sáu" — thử bỏ "không trăm".
      if (tokenIndex < 0) {
        const relaxed = relaxedNeedle(needle);
        if (relaxed.length !== needle.length) {
          tokenIndex = findTokenSubsequence(spokenTokens, relaxed, spokenCursor);
          if (tokenIndex < 0) tokenIndex = findTokenSubsequence(spokenTokens, relaxed);
          if (tokenIndex >= 0) needle.splice(0, needle.length, ...relaxed);
        }
      }
      if (tokenIndex >= 0) spokenCursor = tokenIndex + needle.length;

      // Neo ASR thật (Paul hook0457): khớp cụm số-đọc, hoặc dạng ASR
      // hay nghe thành chữ số của displayValue ("863 tấn", "56,70%").
      let asrIndex = -1;
      let asrNeedle: string[] = [];
      if (asrTokens.length) {
        const candidates = [
          needle,
          relaxedNeedle(needle),
          normalizeTokens(parsed.displayValue),
        ];
        if (parsed.kind === "time_period") {
          // ASR hay nghe "Quý 2/2026" thành "2 năm 2026" (mất "quý").
          const m = parsed.displayValue.match(/(\d)\s*\/\s*(\d{4})/);
          if (m) candidates.push([m[1]!, "năm", m[2]!], [m[1]!, m[2]!]);
        }
        for (const cand of candidates) {
          if (!cand.length) continue;
          asrIndex = findTokenSubsequence(asrTokenTexts, cand, asrCursor);
          if (asrIndex < 0) asrIndex = findTokenSubsequence(asrTokenTexts, cand);
          if (asrIndex >= 0) {
            asrNeedle = cand;
            break;
          }
        }
        if (asrIndex >= 0) asrCursor = asrIndex + asrNeedle.length;
      }

      let startSec: number;
      let endSec: number;
      let timingBasis: NumericMarker["timingBasis"];
      let timingSource: NumericMarker["timingSource"];
      if (asrIndex >= 0) {
        timingBasis = "asr_word";
        timingSource = "asr_word_timestamps";
        startSec = asrTokens[asrIndex]!.startSec;
        endSec = asrTokens[asrIndex + asrNeedle.length - 1]!.endSec;
      } else if (tokenIndex >= 0 && spokenTokens.length > 0) {
        timingBasis = "spoken_token";
        timingSource = "estimated_token_in_measured_segment";
        startSec = entry.startSec + (span * tokenIndex) / spokenTokens.length;
        endSec =
          entry.startSec + (span * (tokenIndex + needle.length)) / spokenTokens.length;
      } else {
        timingBasis = "display_offset";
        timingSource = "estimated_token_in_measured_segment";
        const total = Math.max(1, entry.displayText.length);
        startSec = entry.startSec + (span * parsed.index) / total;
        endSec =
          entry.startSec + (span * (parsed.index + parsed.displayValue.length)) / total;
      }
      startSec = Number(Math.max(entry.startSec, Math.min(startSec, entry.endSec)).toFixed(3));
      endSec = Number(
        Math.max(startSec, Math.min(Math.max(endSec, startSec + 0.05), entry.endSec)).toFixed(3)
      );
      // Unit ghép "tỷ USD"/"nghìn tấn": hệ số lấy từ token đầu.
      const multiplier = parsed.unit
        ? UNIT_MULTIPLIERS[parsed.unit.split(" ")[0]!]
        : undefined;
      markers.push({
        segmentId: entry.segmentId,
        sceneId: entry.sceneId,
        claimIds: entry.claimIds ?? [],
        kind: parsed.kind,
        displayValue: parsed.displayValue,
        numericValue: parsed.numericValue,
        unit: parsed.unit,
        fraction:
          (parsed.kind === "percent" || parsed.kind === "percentage_point") &&
          parsed.numericValue !== null
            ? Number((parsed.numericValue / 100).toFixed(6))
            : null,
        absoluteValue:
          parsed.numericValue === null
            ? null
            : multiplier
              ? Number((parsed.numericValue * multiplier).toPrecision(15))
              : parsed.numericValue,
        spokenValue: parsed.spokenValue,
        spokenMatch: timingBasis !== "display_offset",
        startSec,
        endSec,
        timingSource,
        timingBasis,
      });
    }
  }
  return markers.sort((a, b) => a.startSec - b.startSec);
}

/**
 * Gate cho QA/Visual (siết theo Paul hook0457 W2–W5): manifest phải
 * khớp narration từng trường — kind/displayValue/numericValue/unit/
 * fraction/absoluteValue/spokenValue/claimIds — không chỉ đủ số
 * lượng; cửa sổ marker phải chứa tâm mốc token kỳ vọng (ASR thật
 * khi entry có wordTimestamps, không thì ước lượng token), và khi
 * có ASR thì startSec lệch mốc ASR quá 0,5s là violation. Lệch là
 * FAIL (số trên hình lệch claim/mốc đọc).
 */
export function validateNumericMarkers(
  entries: readonly NumericMarkerEntry[],
  markers: readonly NumericMarker[]
): string[] {
  const violations: string[] = [];
  const close = (a: number | null, b: number | null, tol: number) =>
    a === null || b === null ? a === b : Math.abs(a - b) <= tol;
  for (const entry of entries) {
    const expected = buildNumericMarkers([entry]);
    const actual = markers
      .filter((m) => m.segmentId === entry.segmentId)
      .slice()
      .sort((a, b) => a.startSec - b.startSec);
    if (actual.length !== expected.length) {
      violations.push(
        `${entry.segmentId}: narration có ${expected.length} số (${expected
          .map((n) => n.displayValue)
          .join(", ")}) nhưng manifest có ${actual.length} numeric marker`
      );
    }
    expected.forEach((exp, i) => {
      const marker = actual[i];
      if (!marker) return;
      const tag = `${entry.segmentId}: marker ${marker.displayValue}`;
      if (marker.kind !== exp.kind)
        violations.push(`${tag} kind ${marker.kind} != narration ${exp.kind} (${exp.displayValue})`);
      if (marker.displayValue.replace(/\s+/g, " ") !== exp.displayValue.replace(/\s+/g, " "))
        violations.push(`${tag} displayValue != narration ${exp.displayValue}`);
      if (!close(marker.numericValue, exp.numericValue, 1e-9))
        violations.push(`${tag} numericValue ${marker.numericValue} != narration ${exp.numericValue}`);
      if (marker.unit !== exp.unit)
        violations.push(`${tag} unit ${marker.unit} != narration ${exp.unit}`);
      if (!close(marker.fraction, exp.fraction, 1e-6))
        violations.push(`${tag} fraction ${marker.fraction} != narration ${exp.fraction}`);
      const absTol =
        exp.absoluteValue === null ? 1e-9 : Math.max(1e-9, Math.abs(exp.absoluteValue) * 1e-12);
      if (!close(marker.absoluteValue, exp.absoluteValue, absTol))
        violations.push(`${tag} absoluteValue ${marker.absoluteValue} != narration ${exp.absoluteValue}`);
      if (marker.spokenValue !== exp.spokenValue)
        violations.push(`${tag} spokenValue "${marker.spokenValue}" != narration "${exp.spokenValue}"`);
      if (JSON.stringify(marker.claimIds ?? []) !== JSON.stringify(exp.claimIds))
        violations.push(`${tag} claimIds ${JSON.stringify(marker.claimIds)} != segment ${JSON.stringify(exp.claimIds)}`);
      if (marker.startSec < entry.startSec || marker.endSec > entry.endSec) {
        violations.push(
          `${tag} [${marker.startSec}..${marker.endSec}] ngoài segment [${entry.startSec}..${entry.endSec}]`
        );
      }
      if (marker.kind !== "time_period" && (marker.numericValue === null || !Number.isFinite(marker.numericValue))) {
        violations.push(`${tag} không parse được giá trị số`);
      }
      if (
        (marker.kind === "percent" || marker.kind === "percentage_point") &&
        marker.fraction === null
      ) {
        violations.push(`${tag} thiếu fraction cho scale thanh`);
      }
      // W2: cửa sổ phải chứa tâm mốc đọc kỳ vọng, không được nằm
      // đầu segment trong khi số đọc ở giữa segment.
      const expectedCenter = (exp.startSec + exp.endSec) / 2;
      if (!(marker.startSec <= expectedCenter && expectedCenter <= marker.endSec)) {
        violations.push(
          `${tag} cửa sổ [${marker.startSec}..${marker.endSec}] không chứa mốc đọc kỳ vọng ${expectedCenter.toFixed(3)}s (${exp.timingBasis})`
        );
      }
      // Có ASR thật thì start phải neo trong 0,5s của mốc ASR.
      if (exp.timingBasis === "asr_word" && Math.abs(marker.startSec - exp.startSec) > 0.5) {
        violations.push(
          `${tag} startSec ${marker.startSec} lệch mốc ASR ${exp.startSec} quá 0,5s`
        );
      }
    });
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
