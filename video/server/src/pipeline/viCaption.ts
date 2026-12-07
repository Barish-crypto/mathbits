/**
 * Vietnamese caption helpers: phrase-safe line/cue breaks + loanword display forms.
 * Used for burn-in SRT (reading comfort); TTS may still speak EN loanwords.
 */

/** Multi-word units that must not split across lines or cue boundaries. */
const VI_KEEP_PHRASES: string[] = [
  "thay vì",
  "tiếp theo",
  "quy tắc",
  "lý thuyết",
  "ví dụ",
  "bận rộn",
  "dù bận",
  "mỗi ngày",
  "bắt đầu",
  "kết quả",
  "phần tiếp",
  "đọc sách",
  "thói quen",
  "bất ngờ",
  "một lúc",
  "làm được",
  "sai chỗ",
  "công nghệ",
  "theo dõi",
  "xem tiếp",
  "ghi lại",
  "nhồi hết",
  "tiến bộ",
  "nhịp lặp",
  "quyết định",
  "danh sách",
  "mục tiêu",
  "thời gian",
  "hôm nay",
  // VP-90: sample finals broke these mid-word across cues/lines
  "hoàn thành",
  "mô hình",
  "chú ý",
  "kịch bản",
  "làn khói",
  "debug",
  "phân tích",
  "trí tuệ",
  "nhân tạo",
  "máy tính",
  "màn hình",
].sort((a, b) => b.length - a.length);

/** Single tokens / compounds that should stay intact when wrapping. */
const VI_KEEP_TOKENS = new Set(
  [
    "thay",
    "vì",
    "tiếp",
    "theo",
    "quy",
    "tắc",
    "lý",
    "thuyết",
    "ví",
    "dụ",
    "bận",
    "rộn",
    "dù",
  ].map((t) => t.toLowerCase())
);

/** Caption-facing loanword localization (display only). */
const LOANWORD_CAPTION: Array<[RegExp, string]> = [
  [/\bSave\b/g, "Lưu"],
  [/\bsave\b/g, "lưu"],
  [/\bFollow\b/g, "Theo dõi"],
  [/\bfollow\b/g, "theo dõi"],
  [/\bLike\b/g, "Thích"],
  [/\blike\b/g, "thích"],
  [/\bShare\b/g, "Chia sẻ"],
  [/\bshare\b/g, "chia sẻ"],
  [/\bSubscribe\b/g, "Đăng ký"],
  [/\bsubscribe\b/g, "đăng ký"],
  [/\bClick\b/g, "Bấm"],
  [/\bclick\b/g, "bấm"],
  [/\bComment\b/g, "Bình luận"],
  [/\bcomment\b/g, "bình luận"],
  [/\bclip này\b/gi, "clip này"],
];

/** Pair continuations: if line ends with left, prefer keeping right with it. */
const VI_PAIR_RIGHT: Record<string, string> = {
  thay: "vì",
  tiếp: "theo",
  quy: "tắc",
  lý: "thuyết",
  ví: "dụ",
  bận: "rộn",
  dù: "bận",
  phần: "tiếp",
  đọc: "sách",
  thói: "quen",
  một: "lúc",
  sai: "chỗ",
  ghi: "lại",
  theo: "dõi",
  xem: "tiếp",
  nhồi: "hết",
  tiến: "bộ",
  nhịp: "lặp",
  quyết: "định",
  danh: "sách",
  mục: "tiêu",
  thời: "gian",
  hôm: "nay",
  hoàn: "thành",
  mô: "hình",
  chú: "ý",
  kịch: "bản",
  làn: "khói",
  phân: "tích",
  trí: "tuệ",
  nhân: "tạo",
  máy: "tính",
  màn: "hình",
};

export function localizeCaptionLoanwords(text: string): string {
  let s = (text || "").replace(/\s+/g, " ").trim();
  // Keycap emoji digits → plain "1." (burn-in fonts often miss glyphs)
  s = s.replace(/([1-9])\uFE0F?\u20E3/g, "$1.");
  s = s.replace(/[\u{1F300}-\u{1FAFF}]/gu, "");
  for (const [re, rep] of LOANWORD_CAPTION) s = s.replace(re, rep);
  return s.replace(/\s+/g, " ").trim();
}

/** Glue keep-phrases with NBSP so naive space splits keep them together. */
export function protectViPhrases(text: string): string {
  let s = (text || "").replace(/\s+/g, " ").trim();
  for (const phrase of VI_KEEP_PHRASES) {
    const re = new RegExp(phrase.replace(/\s+/g, "\\s+"), "gi");
    s = s.replace(re, (m) => m.replace(/\s+/g, "\u00a0"));
  }
  return s;
}

export function releaseViPhrases(text: string): string {
  return (text || "").replace(/\u00a0/g, " ");
}

function tokenizeProtected(text: string): string[] {
  return protectViPhrases(text)
    .split(" ")
    .map((w) => w.trim())
    .filter(Boolean);
}

function displayLen(token: string): number {
  return releaseViPhrases(token).length;
}

function shouldKeepWithNext(token: string, next?: string): boolean {
  if (!next) return false;
  const left = releaseViPhrases(token).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const right = releaseViPhrases(next).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  if (VI_PAIR_RIGHT[left] === right) return true;
  if (token.includes("\u00a0")) return false;
  return false;
}

/**
 * Wrap caption to ≤2 lines without breaking VN keep-phrases / loanword pairs.
 */
function clampCaptionMaxChars(maxChars: number, fallback = 36): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback >= 8
      ? Math.floor(fallback)
      : 36;
  return typeof maxChars === "number" && Number.isFinite(maxChars) && maxChars >= 8
    ? Math.floor(maxChars)
    : fb;
}

export function wrapViCaption(text: string, maxChars = 36): string {
  const cleaned = localizeCaptionLoanwords(text);
  const words = tokenizeProtected(cleaned);
  if (words.length === 0) return "";
  maxChars = clampCaptionMaxChars(maxChars);

  const lines: string[] = [];
  let cur: string[] = [];
  let curLen = 0;

  const flush = () => {
    if (!cur.length) return;
    lines.push(releaseViPhrases(cur.join(" ")));
    cur = [];
    curLen = 0;
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const wLen = displayLen(w);
    const next = words[i + 1];
    const glueNext = shouldKeepWithNext(w, next);
    const pair = glueNext && next ? `${w} ${next}` : w;
    const pairLen = glueNext && next ? displayLen(w) + 1 + displayLen(next) : wLen;
    const nextLen = curLen ? curLen + 1 + pairLen : pairLen;

    if (curLen > 0 && nextLen > maxChars) {
      flush();
      if (lines.length >= 2) {
        const rest = releaseViPhrases(words.slice(i).join(" "));
        lines[1] = `${lines[1]} ${rest}`.trim().slice(0, maxChars * 2);
        return lines.slice(0, 2).join("\n");
      }
    }

    if (glueNext && next) {
      cur.push(pair);
      curLen = curLen ? curLen + 1 + pairLen : pairLen;
      i++;
    } else {
      cur.push(w);
      curLen = curLen ? curLen + 1 + wLen : wLen;
    }
  }
  flush();
  return lines.slice(0, 2).join("\n");
}

/**
 * Pack script into cue-sized chunks without splitting keep-phrases.
 */
export function splitViCaptionChunks(script: string, maxChars = 36): string[] {
  const cleaned = localizeCaptionLoanwords(script);
  if (!cleaned) return [];
  maxChars = clampCaptionMaxChars(maxChars);

  const sentences = cleaned
    .split(/(?<=[.!?…,;:])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const units = sentences.length ? sentences : [cleaned];
  const chunks: string[] = [];

  for (const unit of units) {
    if (unit.length <= maxChars) {
      chunks.push(unit);
      continue;
    }
    const words = tokenizeProtected(unit);
    let cur: string[] = [];
    let curLen = 0;
    const flush = () => {
      if (!cur.length) return;
      chunks.push(releaseViPhrases(cur.join(" ")));
      cur = [];
      curLen = 0;
    };
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const next = words[i + 1];
      const glueNext = shouldKeepWithNext(w, next);
      const piece = glueNext && next ? `${w} ${next}` : w;
      const pieceLen = displayLen(piece);
      const nextLen = curLen ? curLen + 1 + pieceLen : pieceLen;
      if (curLen > 0 && nextLen > maxChars) flush();
      cur.push(piece);
      curLen = curLen ? curLen + 1 + pieceLen : pieceLen;
      if (glueNext && next) i++;
    }
    flush();
  }

  return chunks.length ? chunks : [cleaned.slice(0, maxChars * 2)];
}

/** True if a cue ending would orphan the left half of a keep-pair. */
export function endsWithBrokenViPair(text: string): boolean {
  const words = releaseViPhrases(text).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  const last = words[words.length - 1].toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  return Object.prototype.hasOwnProperty.call(VI_PAIR_RIGHT, last);
}

export function isViKeepToken(word: string): boolean {
  const w = releaseViPhrases(word).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  return VI_KEEP_TOKENS.has(w) || Object.prototype.hasOwnProperty.call(VI_PAIR_RIGHT, w);
}
