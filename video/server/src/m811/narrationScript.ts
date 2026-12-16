/**
 * Scriptwriter narration thật (issue #5, Vương Voice lane).
 *
 * Nguồn sự thật duy nhất của lời thoại là TopicBrief.claims[] đã kiểm
 * chứng (executable/canonical/sourced). Module này biến claims thành
 * narrationSegments[{sceneId,text,claimIds,estSec}] để DesignPlan,
 * storyboard M8.10 và exporter M8.9 dùng đúng một bản lời — không còn
 * narration sinh rời trong designPlan, không pad meta-instruction /
 * self-help generic để đủ chữ.
 *
 * Thiếu chữ thì fail SCRIPT_TOO_SHORT (thêm claim/example ở khâu nghiên
 * cứu), thừa chữ thì cắt bớt đơn vị claim theo ngân sách — không bao
 * giờ bịa câu đệm. Mọi câu trong segment đều truy về claimId; câu mở
 * (hook/payoff/hiểu lầm/mục tiêu) chỉ được dùng khi caller gắn sẵn
 * claimId cho nó.
 */

export interface NarrationClaimInput {
  claimId: string;
  text: string;
  localizedText?: string;
  kind?: string;
  verifiability?: string;
}

export interface NarrationSegment {
  sceneId: string;
  text: string;
  claimIds: string[];
  estSec: number;
}

export interface NarrationMetrics {
  sentenceCount: number;
  mappedSentenceCount: number;
  /** Tỷ lệ câu truy về claimId (nghiệm thu issue #5: >= 0.9). */
  mappedRatio: number;
  /** Số câu pad meta/self-help (nghiệm thu: 0, kể cả trong SRT). */
  padSentenceCount: number;
  estSec: number;
  /** Mục tiêu giây nói thật (đã trừ khoảng nghỉ/chuyển cảnh). */
  targetSec: number;
  /** |est-target|/target (nghiệm thu: <= 0.1). */
  estDeviationRatio: number;
  wordCount: number;
  tooShort: boolean;
}

export interface BuildNarrationSegmentsInput {
  claims: NarrationClaimInput[];
  /** Thời lượng video đích (giây). */
  durationTargetSec: number;
  sceneCount: number;
  language?: string;
  /**
   * Câu khung đã gắn claimId (hook/payoff/hiểu lầm/giới hạn từ
   * TopicBrief/DesignPlan). Đặt ở đầu/cuối theo `position`.
   */
  framedSentences?: Array<{
    text: string;
    claimIds: string[];
    position: "open" | "close";
  }>;
}

export class ScriptTooShortError extends Error {
  readonly code = "SCRIPT_TOO_SHORT" as const;
  readonly metrics: NarrationMetrics;
  constructor(metrics: NarrationMetrics) {
    super(
      `SCRIPT_TOO_SHORT: narration từ claim chỉ ước ${metrics.estSec}s / mục tiêu nói ${metrics.targetSec}s ` +
        `(${metrics.wordCount} từ, ${metrics.mappedSentenceCount}/${metrics.sentenceCount} câu map claim) — ` +
        `thêm claim/example đã kiểm chứng thay vì pad meta/self-help`
    );
    this.name = "ScriptTooShortError";
    this.metrics = metrics;
  }
}

/**
 * Nhịp đọc kế hoạch: 2,45 từ/giây (durationIntegrity.SPOKEN_WORDS_PER_SEC,
 * đã gồm nhịp nam bình tĩnh -12% của explainer/COFER). Giữ hằng số cục bộ
 * để module thuần, không import vòng với pipeline.
 */
export const NARRATION_WORDS_PER_SEC = 2.45;
/** Thoại chiếm ~85% thời lượng; phần còn lại là nghỉ câu/chuyển cảnh/nhạc. */
export const NARRATION_FILL_RATIO = 0.85;

const VERIFIED = new Set(["executable", "canonical", "sourced"]);

/**
 * Câu pad bị cấm: meta-instruction (dặn người xem/người làm video phải
 * làm gì với nội dung) và self-help generic (thói quen/năng suất chung
 * chung không truy về claim). Áp cho cả narration lẫn caption/SRT.
 */
const PAD_PATTERNS: RegExp[] = [
  // self-help generic VI
  /áp dụng ngay một bước nhỏ/i,
  /làm đúng (năm|5) phút/i,
  /ghi lại kết quả.*(so sánh|lặp lại)/i,
  /lặp lại ngày mai/i,
  /tạo đà/i,
  /một thói quen rõ ràng/i,
  /chia nhỏ mục tiêu thành bước/i,
  /loại bỏ xao nhãng/i,
  /điện thoại im lặng/i,
  /tiến bộ đều đặn quan trọng hơn/i,
  /giữ môi trường sẵn sàng/i,
  /quay lại bước nhỏ nhất/i,
  /ôn lại ba điểm đã làm tốt/i,
  /đo thời gian thực tế bạn dành cho/i,
  /save clip này và follow để nhận mẹo/i,
  // meta-instruction VI
  /giữ đơn vị si rõ ràng/i,
  /nhắc lại công thức cốt lõi một lần/i,
  /kết bằng một hệ quả đời thường ngắn/i,
  /tránh danh sách mẹo chung chung/i,
  /thân bài cảnh \d/i,
  /cảnh \d+\s*:/i,
  // self-help / meta EN
  /apply one small step/i,
  /five focused minutes/i,
  /repeat tomorrow/i,
  /one clear habit beats/i,
  /break the goal into one clear step/i,
  /remove distractions first/i,
  /steady progress beats/i,
  /keep si units explicit/i,
  /restate the governing formula once/i,
  /never generic productivity tips/i,
];

export function isPadSentence(text: string): boolean {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (!clean) return false;
  return PAD_PATTERNS.some((re) => re.test(clean));
}

export function countNarrationWords(text: string): number {
  return (text || "").trim().split(/\s+/).filter(Boolean).length;
}

export function estimateNarrationSec(text: string): number {
  return Math.round((countNarrationWords(text) / NARRATION_WORDS_PER_SEC) * 100) / 100;
}

export function narrationTargetSec(durationTargetSec: number): number {
  const dur =
    typeof durationTargetSec === "number" && Number.isFinite(durationTargetSec) && durationTargetSec > 0
      ? durationTargetSec
      : 90;
  return Math.round(dur * NARRATION_FILL_RATIO * 100) / 100;
}

/** Tách câu, không cắt tại dấu chấm thập phân (2.45 GHz, 1.000.000). */
export function splitNarrationSentences(text: string): string[] {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const parts = clean.split(/(?<=[.!?…])\s+(?=[A-ZÀ-Ỹ0-9"“])/u);
  return parts.map((p) => p.trim()).filter(Boolean);
}

function ensureSentence(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim().replace(/[;:]+$/, "");
  if (!clean) return "";
  return /[.!?…]$/.test(clean) ? clean : `${clean}.`;
}

function normalizeKey(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

interface NarrationUnit {
  text: string;
  claimIds: string[];
  words: number;
  /** 0 = câu khung mở, 1 = claim, 2 = suy ra từ số liệu claim, 3 = khung đóng. */
  rank: number;
}

/**
 * Câu suy ra trực tiếp từ số liệu trong claim (không bịa dữ kiện mới):
 * tỷ trọng % thì phần còn lại là phép trừ hiển nhiên, gắn cùng claimId.
 * Chỉ dùng khi cần thêm chữ mà claim chưa đủ ngân sách.
 */
function derivedUnits(claim: NarrationClaimInput, displayText: string): NarrationUnit[] {
  const out: NarrationUnit[] = [];
  const pct = /(\d{1,3}(?:[.,]\d+)?)\s*%/.exec(displayText);
  if (pct) {
    const value = Number(pct[1]!.replace(",", "."));
    if (Number.isFinite(value) && value > 0 && value < 100) {
      const rest = Math.round((100 - value) * 100) / 100;
      const restText = rest.toFixed(2).replace(".", ",");
      const text = `Phần còn lại ngoài mốc ${pct[1]}% là ${restText}%.`;
      out.push({ text, claimIds: [claim.claimId], words: countNarrationWords(text), rank: 2 });
    }
  }
  return out;
}

function claimUnits(claims: NarrationClaimInput[]): NarrationUnit[] {
  const units: NarrationUnit[] = [];
  const seen = new Set<string>();
  for (const claim of claims) {
    if (claim.verifiability && !VERIFIED.has(claim.verifiability)) continue;
    const display = (claim.localizedText || claim.text || "").replace(/\s+/g, " ").trim();
    if (!display) continue;
    for (const sentence of splitNarrationSentences(display)) {
      const text = ensureSentence(sentence);
      if (!text || isPadSentence(text)) continue;
      const key = normalizeKey(text);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      units.push({ text, claimIds: [claim.claimId], words: countNarrationWords(text), rank: 1 });
    }
    for (const derived of derivedUnits(claim, display)) {
      const key = normalizeKey(derived.text);
      if (seen.has(key)) continue;
      seen.add(key);
      units.push(derived);
    }
  }
  return units;
}

/**
 * Dựng narrationSegments từ claims. Ném ScriptTooShortError khi tổng
 * chữ claim (kể cả câu khung/suy ra) vẫn dưới 90% mục tiêu nói — caller
 * phải bổ sung claim/example, tuyệt đối không pad.
 */
export function buildNarrationSegments(input: BuildNarrationSegmentsInput): {
  segments: NarrationSegment[];
  metrics: NarrationMetrics;
} {
  const sceneCount = Math.max(1, Math.min(24, Math.floor(input.sceneCount) || 1));
  const targetSec = narrationTargetSec(input.durationTargetSec);
  const wordBudget = Math.round(targetSec * NARRATION_WORDS_PER_SEC);
  const minWords = Math.ceil(wordBudget * 0.9);
  const maxWords = Math.floor(wordBudget * 1.1);

  const verifiedIds = new Set(
    input.claims
      .filter((c) => !c.verifiability || VERIFIED.has(c.verifiability))
      .map((c) => c.claimId)
  );

  const framed: NarrationUnit[] = [];
  const seen = new Set<string>();
  for (const f of input.framedSentences ?? []) {
    const claimIds = f.claimIds.filter((id) => verifiedIds.has(id));
    if (!claimIds.length) continue;
    for (const sentence of splitNarrationSentences(f.text)) {
      const text = ensureSentence(sentence);
      if (!text || isPadSentence(text)) continue;
      const key = normalizeKey(text);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      framed.push({
        text,
        claimIds,
        words: countNarrationWords(text),
        rank: f.position === "open" ? 0 : 3,
      });
    }
  }

  const body = claimUnits(input.claims).filter((u) => !seen.has(normalizeKey(u.text)));
  // Câu khung là bản rút gọn của chính claim (hook/payoff) thì bỏ khung,
  // giữ câu claim đầy đủ — tránh ăn ngân sách bằng nội dung trùng.
  const tokenSet = (s: string) => new Set(normalizeKey(s).split(" ").filter(Boolean));
  const framedDeduped = framed.filter((f) => {
    const ft = tokenSet(f.text);
    return !body.some((u) => {
      const ut = tokenSet(u.text);
      const overlap = [...ft].filter((w) => ut.has(w)).length;
      return overlap / Math.max(1, Math.min(ft.size, ut.size)) >= 0.7;
    });
  });
  const open = framedDeduped.filter((u) => u.rank === 0);
  const close = framedDeduped.filter((u) => u.rank === 3);
  const claimBody = body.filter((u) => u.rank === 1);
  const derived = body.filter((u) => u.rank === 2);

  // Chọn đơn vị theo ưu tiên: khung mở -> claim -> suy ra (chỉ khi thiếu)
  // -> khung đóng. Cắt khi vượt trần 110% ngân sách; câu khung đóng luôn
  // giữ chỗ trước bằng cách trừ ngân sách của nó khỏi phần thân.
  // Thân claim là xương sống: câu khung đóng (payoff) chỉ giữ khi còn
  // chỗ trong trần ngân sách — payoff đã có trong claim/metadata, không
  // được ăn mất chữ của claim rồi làm script thiếu.
  const selected: NarrationUnit[] = [...open];
  let words = open.reduce((n, u) => n + u.words, 0);
  for (const unit of claimBody) {
    if (words + unit.words > maxWords) continue;
    selected.push(unit);
    words += unit.words;
  }
  if (words < minWords) {
    // Câu claim nguyên không vừa trần thì lấy mệnh đề của chính claim
    // chưa dùng để điền tới ngân sách — vẫn truy claimId, không pad.
    const usedKeys = new Set(selected.map((u) => normalizeKey(u.text)));
    for (const unit of claimBody) {
      if (words >= minWords) break;
      if (usedKeys.has(normalizeKey(unit.text))) continue;
      const bare = unit.text.replace(/[.!?…]$/, "");
      const clauses = bare
        .split(/,\s+|\s+(?=(?:vì|nên|nhưng|khi|để)\s)/u)
        .map((c) => ensureSentence(c.trim().replace(/^./, (ch) => ch.toUpperCase())))
        .filter((c) => countNarrationWords(c) >= 5 && !isPadSentence(c));
      for (const clause of clauses) {
        if (words >= minWords) break;
        const clauseWords = countNarrationWords(clause);
        if (words + clauseWords > maxWords) continue;
        selected.push({ text: clause, claimIds: unit.claimIds, words: clauseWords, rank: 1 });
        words += clauseWords;
      }
    }
  }
  if (words < minWords) {
    for (const unit of derived) {
      if (words >= minWords) break;
      if (words + unit.words > maxWords) continue;
      selected.push(unit);
      words += unit.words;
    }
  }
  for (const unit of close) {
    if (words + unit.words > maxWords) continue;
    selected.push(unit);
    words += unit.words;
  }

  const metrics = auditNarrationUnits(selected, targetSec);
  if (metrics.tooShort) throw new ScriptTooShortError(metrics);

  // Câu claim dài được tách tại ranh giới mệnh đề để mỗi cảnh có lời
  // riêng (cùng claimId, nối lại đúng nguyên văn) thay vì dồn hết vào
  // cảnh đầu và để cảnh sau trống thoại.
  const distributable = [...selected];
  while (distributable.length < sceneCount) {
    let longestIdx = -1;
    let longestWords = 9;
    distributable.forEach((u, i) => {
      if (u.words > longestWords) { longestWords = u.words; longestIdx = i; }
    });
    if (longestIdx < 0) break;
    const unit = distributable[longestIdx]!;
    const bare = unit.text.replace(/[.!?…]$/, "");
    const clauseAt = bare.search(/,\s+(?=[a-zà-ỹ])/u);
    let left: string;
    let right: string;
    if (clauseAt > 0 && countNarrationWords(bare.slice(0, clauseAt)) >= 4) {
      left = `${bare.slice(0, clauseAt)},`;
      right = bare.slice(clauseAt + 2);
    } else {
      const ws = bare.split(/\s+/);
      const mid = Math.floor(ws.length / 2);
      left = `${ws.slice(0, mid).join(" ")},`;
      right = ws.slice(mid).join(" ");
    }
    right = ensureSentence(right.charAt(0).toUpperCase() + right.slice(1));
    distributable.splice(
      longestIdx,
      1,
      { ...unit, text: left, words: countNarrationWords(left) },
      { ...unit, text: right, words: countNarrationWords(right) }
    );
  }

  // Chia đơn vị cho từng cảnh theo tỷ lệ từ: mỗi cảnh ít nhất một câu
  // khi đủ câu; cảnh không có câu riêng thì gộp vào cảnh trước (không
  // bịa câu cho cảnh trống) — segment vẫn đủ sceneId cho mọi cảnh.
  const perScene: NarrationUnit[][] = Array.from({ length: sceneCount }, () => []);
  const wordsPerScene = Math.max(1, words / sceneCount);
  let unitIdx = 0;
  for (let s = 0; s < sceneCount; s++) {
    let sceneWords = 0;
    while (unitIdx < distributable.length) {
      const remainingUnits = distributable.length - unitIdx;
      const remainingScenes = sceneCount - s;
      // Cảnh cuối nhận hết; các cảnh trước chừa ít nhất một đơn vị cho
      // mỗi cảnh còn lại và dừng khi đã đủ nhịp từ của cảnh.
      if (s < sceneCount - 1 && sceneWords > 0 && remainingUnits <= remainingScenes - 1) break;
      if (s < sceneCount - 1 && sceneWords >= wordsPerScene) break;
      const unit = distributable[unitIdx++]!;
      perScene[s]!.push(unit);
      sceneWords += unit.words;
    }
  }

  const segments: NarrationSegment[] = perScene.map((units, i) => {
    const text = units.map((u) => u.text).join(" ");
    return {
      sceneId: `scene_${i + 1}`,
      text,
      claimIds: [...new Set(units.flatMap((u) => u.claimIds))],
      estSec: estimateNarrationSec(text),
    };
  });
  return { segments, metrics: auditNarrationSegments(segments, input.durationTargetSec) };
}

function auditNarrationUnits(units: NarrationUnit[], targetSec: number): NarrationMetrics {
  const sentenceCount = units.length;
  const mappedSentenceCount = units.filter((u) => u.claimIds.length > 0).length;
  const padSentenceCount = units.filter((u) => isPadSentence(u.text)).length;
  const wordCount = units.reduce((n, u) => n + u.words, 0);
  const estSec = Math.round((wordCount / NARRATION_WORDS_PER_SEC) * 100) / 100;
  return {
    sentenceCount,
    mappedSentenceCount,
    mappedRatio: sentenceCount ? mappedSentenceCount / sentenceCount : 0,
    padSentenceCount,
    estSec,
    targetSec,
    estDeviationRatio: targetSec ? Math.abs(estSec - targetSec) / targetSec : 0,
    wordCount,
    tooShort: estSec < targetSec * 0.9,
  };
}

/**
 * Đo nghiệm thu issue #5 trên segments có sẵn (kể cả segments do caller
 * khác đưa vào): % câu map claimId, số câu pad, lệch estSec so mục tiêu.
 * Câu được tính là map khi segment chứa nó có claimIds không rỗng.
 */
export function auditNarrationSegments(
  segments: NarrationSegment[],
  durationTargetSec: number
): NarrationMetrics {
  const targetSec = narrationTargetSec(durationTargetSec);
  let sentenceCount = 0;
  let mappedSentenceCount = 0;
  let padSentenceCount = 0;
  let wordCount = 0;
  for (const segment of segments) {
    const sentences = splitNarrationSentences(segment.text);
    sentenceCount += sentences.length;
    if (segment.claimIds.length > 0) mappedSentenceCount += sentences.length;
    padSentenceCount += sentences.filter((s) => isPadSentence(s)).length;
    wordCount += countNarrationWords(segment.text);
  }
  const estSec = Math.round((wordCount / NARRATION_WORDS_PER_SEC) * 100) / 100;
  return {
    sentenceCount,
    mappedSentenceCount,
    mappedRatio: sentenceCount ? mappedSentenceCount / sentenceCount : 0,
    padSentenceCount,
    estSec,
    targetSec,
    estDeviationRatio: targetSec ? Math.abs(estSec - targetSec) / targetSec : 0,
    wordCount,
    tooShort: estSec < targetSec * 0.9,
  };
}

/** Lời thoại phẳng từ segments — đúng thứ tự cảnh, dùng cho TTS/SRT. */
export function narrationTextFromSegments(segments: NarrationSegment[]): string {
  return segments
    .map((s) => s.text.trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}
