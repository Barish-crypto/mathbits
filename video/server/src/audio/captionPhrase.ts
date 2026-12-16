/**
 * Caption keyword phrase ngắn 5–7 từ từ narration (gói hub
 * 0acf4788, Abigail phán bản integrate2 2026-12-17: giọng/nhạc tạm
 * được, caption/subtitle nhiều chữ quá).
 *
 * Caption không còn nguyên câu: bỏ từ chức năng yếu, giữ số liệu,
 * mốc thời gian, tên riêng/nguồn và cụm danh từ nguyên vẹn, rồi
 * chia phần còn lại thành cụm 5–7 từ. Timing manifest giữ nguyên:
 * mốc đầu/cuối mỗi segment là mốc đo thật không đổi, cue con trong
 * segment chia theo vị trí token nguồn (ước lượng, không khai
 * forced-align mức từ) để Amani/Visual render bám lời như cũ.
 */

export const CAPTION_PHRASE_MIN_WORDS = 5;
export const CAPTION_PHRASE_MAX_WORDS = 7;

/** Từ chức năng bỏ được khi rút keyword; không bao giờ bỏ số/tên riêng. */
const STOPWORDS = new Set([
  "theo", "của", "là", "và", "với", "trong", "đang", "ai", "cũng",
  "đã", "sẽ", "được", "cho", "ở", "tại", "từ", "đến", "này", "đó",
  "một", "các", "những", "khi", "mà", "thì", "về", "trên", "dưới",
  "như", "rất", "hơn", "bị", "do", "nên", "nếu", "hay", "hoặc",
]);

/** Từ yếu: giữ nếu cần đủ 5 từ, bỏ trước khi phải vỡ cụm danh từ. */
const WEAK_WORDS = new Set([
  "còn", "lại", "vẫn", "chỉ", "cả", "đều", "nữa", "thôi", "chăng",
  "nhiều", "ít", "lắm", "quá", "thật", "luôn", "ngay", "vừa", "mới",
]);

/** Từ bổ nghĩa: bỏ trước danh/động từ chính khi phải rút cho vừa 5–7. */
const MODIFIER_WORDS = new Set([
  "nhất", "lặng", "lẽ", "dần", "mạnh", "yếu", "nhanh", "chậm", "sâu",
]);

/** Cụm ghép không được vỡ khi chia caption (charter: không vỡ cụm danh từ). */
const COMPOUNDS: readonly (readonly string[])[] = [
  ["đồng", "tiền"], ["đô", "la"], ["dự", "trữ"], ["ngoại", "hối"],
  ["toàn", "cầu"], ["thập", "kỷ"], ["trật", "tự"], ["lặng", "lẽ"],
  ["thứ", "hai"], ["thứ", "nhất"], ["kinh", "tế"], ["thị", "trường"],
  ["ngân", "hàng"], ["trung", "ương"], ["lãi", "suất"], ["lạm", "phát"],
  ["tăng", "trưởng"], ["chứng", "khoán"], ["cổ", "phiếu"], ["trái", "phiếu"],
  ["bất", "động", "sản"], ["xuất", "khẩu"], ["nhập", "khẩu"],
  ["thương", "mại"], ["đầu", "tư"], ["tài", "chính"], ["tiền", "tệ"],
  ["tỷ", "giá"], ["hối", "đoái"], ["doanh", "nghiệp"], ["người", "dân"],
  ["chính", "phủ"], ["quốc", "gia"], ["thế", "giới"], ["khu", "vực"],
];

interface CaptionToken {
  text: string;
  /** Vị trí token trong narration gốc, để chia timing theo tỉ lệ. */
  sourceIndex: number;
  score: number;
  /** Có dấu ngắt cụm ngay sau token trong câu gốc. */
  clauseBreakAfter: boolean;
}

function cleanToken(raw: string): string {
  return raw.replace(/^[“"'(]+/, "").replace(/[”"'),.;:!?…]+$/, "");
}

function tokenScore(text: string): number {
  if (/\d/.test(text)) return 100; // số, %, mốc quý/năm: không bao giờ bỏ
  if (/^[\p{Lu}]{2,}$/u.test(text)) return 95; // acronym COFER/IMF
  if (/^\p{Lu}/u.test(text)) return 90; // tên riêng Euro, Mỹ (không dùng khoảng À-Ỹ: nó nuốt cả đ/ơ thường)
  const lower = text.toLowerCase();
  if (WEAK_WORDS.has(lower)) return 20;
  if (MODIFIER_WORDS.has(lower)) return 35;
  return 50;
}

function tokenize(text: string): CaptionToken[] {
  const rawParts = text.split(/\s+/).filter(Boolean);
  const tokens: CaptionToken[] = [];
  rawParts.forEach((raw, i) => {
    const cleaned = cleanToken(raw);
    if (!cleaned || cleaned === "—" || cleaned === "–" || cleaned === "-") return;
    tokens.push({
      text: cleaned,
      sourceIndex: i,
      score: tokenScore(cleaned),
      clauseBreakAfter: /[,;:—–]$/.test(raw),
    });
  });
  return tokens;
}

/** Phạt điểm ngắt giữa token i-1 và i: vỡ cụm ghép là đắt nhất. */
function breakPenalty(tokens: CaptionToken[], i: number): number {
  const prev = tokens[i - 1]!;
  const next = tokens[i]!;
  if (prev.clauseBreakAfter) return -4; // ngắt đúng dấu phẩy: tốt
  const prevLower = prev.text.toLowerCase();
  const nextLower = next.text.toLowerCase();
  for (const compound of COMPOUNDS) {
    for (let k = 0; k + 1 < compound.length; k++) {
      if (compound[k] === prevLower && compound[k + 1] === nextLower) return 30;
    }
  }
  if (/^\d/.test(next.text)) return -2; // cụm mới mở bằng số liệu: dễ đọc
  if (/^\p{Lu}/u.test(prev.text) && /^\p{Lu}/u.test(next.text)) return 8;
  return 2;
}

interface Partition {
  groups: CaptionToken[][];
  cost: number;
}

/** Chia tokens thành cụm 5–7 từ với tổng phạt ngắt thấp nhất (DP). */
function partitionTokens(tokens: CaptionToken[]): Partition | null {
  const n = tokens.length;
  if (n === 0) return { groups: [], cost: 0 };
  if (n < CAPTION_PHRASE_MIN_WORDS) return null;
  const INF = Number.POSITIVE_INFINITY;
  const dp = new Array<number>(n + 1).fill(INF);
  const prevCut = new Array<number>(n + 1).fill(-1);
  dp[0] = 0;
  for (let end = 1; end <= n; end++) {
    for (
      let size = CAPTION_PHRASE_MIN_WORDS;
      size <= CAPTION_PHRASE_MAX_WORDS;
      size++
    ) {
      const start = end - size;
      if (start < 0 || dp[start] === INF) continue;
      const cost =
        dp[start]! +
        (start > 0 ? breakPenalty(tokens, start) : 0) +
        Math.abs(size - 6); // ưa cụm ~6 từ
      if (cost < dp[end]!) {
        dp[end] = cost;
        prevCut[end] = start;
      }
    }
  }
  if (dp[n] === INF) return null;
  const groups: CaptionToken[][] = [];
  for (let end = n; end > 0; end = prevCut[end]!) {
    groups.unshift(tokens.slice(prevCut[end]!, end));
  }
  return { groups, cost: dp[n]! };
}

/**
 * Rút keyword phrase 5–7 từ từ một câu narration. Narration gốc
 * ngắn hơn 5 từ thì giữ nguyên (không bịa chữ cho đủ số). Khi số
 * từ khóa còn lại không chia đều 5–7 được (8, 9, 15...), bỏ thêm
 * từ yếu nhất thay vì vỡ cụm danh từ hoặc để cụm 4 từ.
 */
export function extractCaptionPhraseGroups(text: string): CaptionToken[][] {
  const all = tokenize(text);
  if (all.length === 0) return [];
  let kept = all.filter(
    (t) => t.score >= 90 || !STOPWORDS.has(t.text.toLowerCase())
  );
  if (kept.length < CAPTION_PHRASE_MIN_WORDS) kept = all;
  if (kept.length <= CAPTION_PHRASE_MAX_WORDS) return [kept];

  let best: Partition | null = null;
  // Thử bỏ 0..4 từ yếu nhất; mỗi từ bỏ thêm phạt 6 để chỉ bỏ khi
  // nó tránh được vỡ cụm / cụm lệch hẳn 5–7.
  for (let trim = 0; trim <= 4 && kept.length - trim >= CAPTION_PHRASE_MIN_WORDS; trim++) {
    const removable = [...kept]
      .filter((t) => t.score < 90)
      .sort((a, b) => a.score - b.score || a.sourceIndex - b.sourceIndex)
      .slice(0, trim);
    const drop = new Set(removable.map((t) => t.sourceIndex));
    const candidate = kept.filter((t) => !drop.has(t.sourceIndex));
    const partition = partitionTokens(candidate);
    if (!partition) continue;
    const cost = partition.cost + trim * 6;
    if (!best || cost < best.cost) best = { groups: partition.groups, cost };
  }
  if (best) return best.groups;
  // Không chia 5–7 được (hiếm): cắt cứng 7 từ, cụm cuối gộp vào cụm trước.
  const groups: CaptionToken[][] = [];
  for (let i = 0; i < kept.length; i += CAPTION_PHRASE_MAX_WORDS) {
    groups.push(kept.slice(i, i + CAPTION_PHRASE_MAX_WORDS));
  }
  if (groups.length > 1 && groups.at(-1)!.length < CAPTION_PHRASE_MIN_WORDS) {
    groups.at(-2)!.push(...groups.pop()!);
  }
  return groups;
}

export function extractCaptionPhrases(text: string): string[] {
  return extractCaptionPhraseGroups(text).map((g) =>
    g.map((t) => t.text).join(" ")
  );
}

export interface ShortCaptionCue {
  segmentId: string;
  sceneId?: string;
  startSec: number;
  endSec: number;
  /** Keyword phrase 5–7 từ hiện trên màn hình. */
  text: string;
  wordCount: number;
  /** Narration gốc của segment, để QA đối chiếu không mất số liệu. */
  sourceText: string;
  timingSource: "measured_segment" | "estimated_phrase";
}

/**
 * Cue caption ngắn cho các segment narration. Mốc đầu/cuối segment
 * giữ nguyên timing manifest (đo thật); cue con chia theo vị trí
 * token nguồn của cụm trong segment.
 */
export function buildShortCaptionCues(
  entries: Array<{
    segmentId: string;
    sceneId?: string;
    displayText: string;
    startSec: number;
    endSec: number;
  }>
): ShortCaptionCue[] {
  const cues: ShortCaptionCue[] = [];
  for (const entry of entries) {
    const groups = extractCaptionPhraseGroups(entry.displayText);
    if (groups.length === 0) continue;
    const totalSourceTokens = Math.max(
      1,
      entry.displayText.split(/\s+/).filter(Boolean).length
    );
    const span = Math.max(0, entry.endSec - entry.startSec);
    groups.forEach((group, index) => {
      const isFirst = index === 0;
      const isLast = index === groups.length - 1;
      const startSec = isFirst
        ? entry.startSec
        : entry.startSec + (span * group[0]!.sourceIndex) / totalSourceTokens;
      // Cue giữ tới lúc cụm sau bắt đầu (kể cả token yếu đã bỏ ở
      // giữa) để caption không trống giữa câu.
      const endSec = isLast
        ? entry.endSec
        : entry.startSec +
          (span * groups[index + 1]![0]!.sourceIndex) / totalSourceTokens;
      cues.push({
        segmentId: entry.segmentId,
        sceneId: entry.sceneId,
        startSec: Number(startSec.toFixed(3)),
        endSec: Number(Math.max(endSec, startSec + 0.3).toFixed(3)),
        text: group.map((t) => t.text).join(" "),
        wordCount: group.length,
        sourceText: entry.displayText,
        timingSource: groups.length === 1 ? "measured_segment" : "estimated_phrase",
      });
    });
  }
  return cues.sort((a, b) => a.startSec - b.startSec);
}
