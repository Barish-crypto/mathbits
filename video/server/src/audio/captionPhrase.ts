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

/**
 * Phủ định: token không-bỏ-được (Paul re-QA 2026-12-16T17:39Z,
 * gói 0acf4788). Bỏ "không" đảo ngược nghĩa câu ("không giảm dự
 * trữ" thành "dự trữ"), nên phủ định ngang hàng số liệu.
 */
export const CAPTION_NEGATION_WORDS = new Set([
  "không", "chưa", "chẳng", "chả", "đừng", "khỏi",
]);

/** Động từ chiều: bỏ là mất hướng biến động của claim. */
const DIRECTIONAL_WORDS = new Set([
  "tăng", "giảm", "lên", "xuống", "mất", "rơi", "sụt", "vọt",
  "vượt", "thua", "thắng", "chìm", "nổi", "lao", "trượt", "đảo",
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
  if (CAPTION_NEGATION_WORDS.has(lower)) return 98; // phủ định: không bao giờ bỏ
  if (DIRECTIONAL_WORDS.has(lower)) return 92; // động từ chiều: không bao giờ bỏ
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
 * Chia fallback khi không chia 5–7 đều được (vd 8 acronym / 9 số,
 * mọi token đều không-bỏ-được): vẫn tôn trọng trần 7 từ G11, cụm
 * ngắn hơn 5 từ chấp nhận được (G11 fail ở >7, không fail ở <5).
 * DP phạt cụm <5 để chia cân (8 -> 4+4, 9 -> 5+4) thay vì 7+1.
 */
function partitionTokensFallback(tokens: CaptionToken[]): Partition {
  const n = tokens.length;
  const INF = Number.POSITIVE_INFINITY;
  const dp = new Array<number>(n + 1).fill(INF);
  const prevCut = new Array<number>(n + 1).fill(-1);
  dp[0] = 0;
  for (let end = 1; end <= n; end++) {
    for (let size = 1; size <= CAPTION_PHRASE_MAX_WORDS; size++) {
      const start = end - size;
      if (start < 0 || dp[start] === INF) continue;
      const shortPenalty =
        size < CAPTION_PHRASE_MIN_WORDS
          ? (CAPTION_PHRASE_MIN_WORDS - size) * 10
          : 0;
      const cost =
        dp[start]! +
        (start > 0 ? breakPenalty(tokens, start) : 0) +
        shortPenalty +
        Math.abs(size - 6);
      if (cost < dp[end]!) {
        dp[end] = cost;
        prevCut[end] = start;
      }
    }
  }
  const groups: CaptionToken[][] = [];
  for (let end = n; end > 0; end = prevCut[end]!) {
    groups.unshift(tokens.slice(prevCut[end]!, end));
  }
  return { groups, cost: dp[n]! };
}

/** Phạt bỏ một token: từ yếu rẻ, từ thường đắt, vỡ cụm ghép đắt nhất. */
function dropPenalty(kept: CaptionToken[], token: CaptionToken): number {
  let penalty = token.score <= 20 ? 2 : token.score <= 35 ? 4 : 8;
  const idx = kept.indexOf(token);
  const neighbours = [kept[idx - 1], kept[idx + 1]].filter(Boolean);
  for (const neighbour of neighbours) {
    const a = token.text.toLowerCase();
    const b = neighbour!.text.toLowerCase();
    for (const compound of COMPOUNDS) {
      for (let k = 0; k + 1 < compound.length; k++) {
        if (
          (compound[k] === a && compound[k + 1] === b) ||
          (compound[k] === b && compound[k + 1] === a)
        ) {
          penalty += 30;
        }
      }
    }
  }
  return penalty;
}

/**
 * Rút keyword phrase 5–7 từ từ một câu narration. Narration gốc
 * ngắn hơn 5 từ thì giữ nguyên (không bịa chữ cho đủ số). Khi số
 * từ khóa còn lại không chia đều 5–7 được (8, 9, 15...), bỏ thêm
 * từ yếu nhất thay vì vỡ cụm danh từ hoặc để cụm 4 từ. Phủ định,
 * động từ chiều, số liệu, acronym, tên riêng (score >= 90) không
 * bao giờ bị bỏ; nếu toàn token không-bỏ-được mà vẫn không chia
 * 5–7 được thì fallback chia trần 7, cụm cuối 1–4 từ.
 */
export function extractCaptionPhraseGroups(text: string): CaptionToken[][] {
  const all = tokenize(text);
  if (all.length === 0) return [];
  let kept = all.filter(
    (t) => t.score >= 90 || !STOPWORDS.has(t.text.toLowerCase())
  );
  if (kept.length < CAPTION_PHRASE_MIN_WORDS) kept = all;
  if (kept.length <= CAPTION_PHRASE_MAX_WORDS) return [kept];

  const removable = kept.filter((t) => t.score < 90);
  let best: Partition | null = null;
  // Thử bỏ 0..4 token bỏ-được, xét mọi tổ hợp: bỏ từ thường/vỡ cụm
  // ghép bị phạt nặng hơn hẳn phạt ngắt cụm, nên DP không còn bỏ
  // phủ định/động từ (đã khóa score >= 90) hay xé cụm danh từ chỉ
  // để tránh một điểm ngắt.
  const consider = (dropTokens: CaptionToken[]) => {
    const drop = new Set(dropTokens.map((t) => t.sourceIndex));
    const candidate = kept.filter((t) => !drop.has(t.sourceIndex));
    if (candidate.length < CAPTION_PHRASE_MIN_WORDS) return;
    const partition = partitionTokens(candidate);
    if (!partition) return;
    const cost =
      partition.cost +
      dropTokens.reduce((sum, t) => sum + dropPenalty(kept, t), 0);
    if (!best || cost < best.cost) best = { groups: partition.groups, cost };
  };
  consider([]);
  const maxTrim = Math.min(4, removable.length);
  const chosen: CaptionToken[] = [];
  const walk = (start: number) => {
    if (chosen.length > 0) consider([...chosen]);
    if (chosen.length >= maxTrim) return;
    for (let i = start; i < removable.length; i++) {
      chosen.push(removable[i]!);
      walk(i + 1);
      chosen.pop();
    }
  };
  walk(0);
  if (best) return (best as Partition).groups;
  return partitionTokensFallback(kept).groups;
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
      // giữa) để caption không trống giữa câu. Sàn hiển thị 0.3s
      // bị kẹp theo start cue kế + biên segment (Paul 2026-12-16:
      // segment 0.6s/3 cụm, sàn 0.3s gây chồng cue và end vượt
      // sang segment kế — hai lớp chữ cùng lúc, vi phạm G11).
      const nextStartSec = isLast
        ? entry.endSec
        : entry.startSec +
          (span * groups[index + 1]![0]!.sourceIndex) / totalSourceTokens;
      const endSec = Math.min(
        Math.max(nextStartSec, Math.min(startSec + 0.3, nextStartSec)),
        entry.endSec
      );
      cues.push({
        segmentId: entry.segmentId,
        sceneId: entry.sceneId,
        startSec: Number(startSec.toFixed(3)),
        endSec: Number(endSec.toFixed(3)),
        text: group.map((t) => t.text).join(" "),
        wordCount: group.length,
        sourceText: entry.displayText,
        timingSource: groups.length === 1 ? "measured_segment" : "estimated_phrase",
      });
    });
  }
  return cues.sort((a, b) => a.startSec - b.startSec);
}

/**
 * Gate G11 (Paul, hub 2026-12-16T17:30Z, gói 0acf4788): đơn vị xét
 * là cụm chữ HIỂN THỊ trên frame, không phải cue con trong spec.
 * Mỗi cụm caption hiển thị riêng theo timestamp của nó, cụm cũ tắt
 * trước khi cụm mới hiện, và tại một thời điểm chỉ một lớp chữ
 * (caption / takeaway / overlay) được hiện. Validator production
 * chặn CREATE khi cue hiển thị >7 từ hoặc chồng lớp; renderer
 * karaoke hiện cả câu là vi phạm dù spec cue đều <=7 từ.
 */
export const CAPTION_DISPLAY_RULE =
  "one_caption_phrase_at_a_time_max_7_words_no_text_layer_overlap";

export interface CaptionDisplayCue {
  startSec: number;
  endSec: number;
  text: string;
  /** Narration gốc của segment; có thì validator giữ phủ định. */
  sourceText?: string;
}

export interface CaptionOtherTextLayer {
  /** Tên lớp chữ khác: "takeaway" | "overlay" | ... */
  layer: string;
  startSec: number;
  endSec: number;
  text?: string;
}

export interface CaptionDisplayViolation {
  kind:
    | "too_many_words"
    | "overlap"
    | "invalid_interval"
    | "empty_text"
    | "negation_dropped";
  cueIndex: number;
  detail: string;
}

export interface CaptionDisplayValidation {
  ok: boolean;
  cueCount: number;
  maxWordCount: number;
  wordCounts: number[];
  violations: CaptionDisplayViolation[];
}

/** Đếm từ hiển thị: cùng cách tách token với extractCaptionPhrases. */
export function countCaptionWords(text: string): number {
  return tokenize(text).length;
}

const OVERLAP_EPSILON_SEC = 0.001;

function intervalsOverlap(
  a: { startSec: number; endSec: number },
  b: { startSec: number; endSec: number }
): boolean {
  // Chạm biên (cụm cũ tắt đúng lúc cụm mới hiện) không phải chồng.
  return (
    Math.min(a.endSec, b.endSec) - Math.max(a.startSec, b.startSec) >
    OVERLAP_EPSILON_SEC
  );
}

export function validateCaptionDisplayCues(
  cues: readonly CaptionDisplayCue[],
  otherLayers: readonly CaptionOtherTextLayer[] = [],
  maxWords: number = CAPTION_PHRASE_MAX_WORDS
): CaptionDisplayValidation {
  const violations: CaptionDisplayViolation[] = [];
  const wordCounts = cues.map((cue) => countCaptionWords(cue.text));
  cues.forEach((cue, i) => {
    if (
      !Number.isFinite(cue.startSec) ||
      !Number.isFinite(cue.endSec) ||
      cue.endSec <= cue.startSec
    ) {
      violations.push({
        kind: "invalid_interval",
        cueIndex: i,
        detail: `cue[${i}] khoảng hiển thị không hợp lệ ${cue.startSec}..${cue.endSec}`,
      });
    }
    if (wordCounts[i] === 0) {
      violations.push({
        kind: "empty_text",
        cueIndex: i,
        detail: `cue[${i}] text rỗng`,
      });
    } else if (wordCounts[i]! > maxWords) {
      violations.push({
        kind: "too_many_words",
        cueIndex: i,
        detail: `cue[${i}] "${cue.text}" có ${wordCounts[i]} từ > ${maxWords} (G11)`,
      });
    }
    // Phủ định của narration gốc phải còn trong cụm caption của
    // segment đó (xét gộp mọi cue cùng sourceText, vì phủ định chỉ
    // nằm ở một cụm). Bỏ phủ định là đảo nghĩa claim.
    if (cue.sourceText) {
      const sourceNegations = tokenize(cue.sourceText)
        .map((t) => t.text.toLowerCase())
        .filter((w) => CAPTION_NEGATION_WORDS.has(w));
      if (sourceNegations.length > 0) {
        const siblingText = cues
          .filter((c) => c.sourceText === cue.sourceText)
          .map((c) => c.text.toLowerCase())
          .join(" ");
        const missing = sourceNegations.filter(
          (w) => !siblingText.split(/\s+/).includes(w)
        );
        const firstOfSegment =
          cues.findIndex((c) => c.sourceText === cue.sourceText) === i;
        if (missing.length > 0 && firstOfSegment) {
          violations.push({
            kind: "negation_dropped",
            cueIndex: i,
            detail: `cue[${i}] segment "${cue.sourceText}" mất phủ định "${missing.join(", ")}" trong caption hiển thị (đảo nghĩa)`,
          });
        }
      }
    }
  });
  for (let i = 0; i < cues.length; i++) {
    for (let j = i + 1; j < cues.length; j++) {
      if (intervalsOverlap(cues[i]!, cues[j]!)) {
        violations.push({
          kind: "overlap",
          cueIndex: j,
          detail: `cue[${i}] ${cues[i]!.startSec}..${cues[i]!.endSec} chồng cue[${j}] ${cues[j]!.startSec}..${cues[j]!.endSec} (một cụm caption tại một thời điểm)`,
        });
      }
    }
    for (const other of otherLayers) {
      if (intervalsOverlap(cues[i]!, other)) {
        violations.push({
          kind: "overlap",
          cueIndex: i,
          detail: `cue[${i}] ${cues[i]!.startSec}..${cues[i]!.endSec} chồng lớp ${other.layer} ${other.startSec}..${other.endSec} (một lớp chữ tại một thời điểm, G11)`,
        });
      }
    }
  }
  return {
    ok: violations.length === 0,
    cueCount: cues.length,
    maxWordCount: wordCounts.length ? Math.max(...wordCounts) : 0,
    wordCounts,
    violations,
  };
}

/** Chặn production (trước CREATE/mux) khi caption hiển thị vi phạm G11. */
export function assertCaptionDisplayCues(
  cues: readonly CaptionDisplayCue[],
  otherLayers: readonly CaptionOtherTextLayer[] = []
): CaptionDisplayValidation {
  const validation = validateCaptionDisplayCues(cues, otherLayers);
  if (!validation.ok) {
    throw new Error(
      "CAPTION_G11_VIOLATION: " +
        validation.violations.map((v) => v.detail).join("; ")
    );
  }
  return validation;
}
