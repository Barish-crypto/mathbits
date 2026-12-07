/**
 * Numbered-promise coverage ("3 bước", "5 mẹo", "4 tips"): make sure the spoken script
 * actually delivers the promised N markers within the duration word budget, or shrink the
 * promise in the hook when it cannot fit (short 15s reels ≈ 40 words total).
 *
 * Marker format: "Bước 1:" / "Step 1:" (or "Mẹo 1:", "Tip 1:" … matching the promised unit).
 * Markers are emitted right after the hook so tail-trimming (trimSpokenToWordBudget /
 * sanitizeSpokenScript) drops filler/CTA first, never the step markers.
 */
import { trimSpokenToWordBudget, wordBudgetForDurationSec } from "../pipeline/durationIntegrity.js";

/** Unit alternation shared by promise + label detection. */
const PROMISE_UNITS = "công\\s*cụ|mẹo|tips?|tools?|ways?|bước|steps?";

const PROMISE_RE = new RegExp(`(?:^|[^\\d])(\\d+)\\s*(${PROMISE_UNITS})(?=$|[\\s.,!?…])`, "iu");

const ORDINAL_MARKER_RE =
  /(đầu tiên|thứ hai|thứ ba|thứ tư|thứ năm|tiếp theo|one:|two:|three:|first[,:]|second[,:]|third[,:]|(?:^|[^\d])[123][).])/giu;

/** "Bước 2:" / "Step 3." style labels (number AFTER the unit). */
const LABELED_MARKER_RE =
  /(?:^|[^\p{L}\d])(?:bước|mẹo|công\s*cụ|step|tip|tool|way)\s*\d{1,2}(?=$|[\s:.,;)\-–—])/giu;

export const LIST_PROMISE_MIN = 3;
export const LIST_PROMISE_MAX = 12;
/** "Bước 1:" label (2 words) + at least a 4-word action. */
export const LIST_MIN_STEP_WORDS = 6;
const LIST_MAX_STEP_WORDS = 40;

export interface ListPromise {
  n: number;
  unit: string;
}

const countWords = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length;

/** First "N <unit>" promise in the text with N in 3..12 (same rule as the QA detector). */
export function parseListPromise(text: string): ListPromise | null {
  const m = (text || "").match(PROMISE_RE);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n < LIST_PROMISE_MIN || n > LIST_PROMISE_MAX) return null;
  return { n, unit: m[2].replace(/\s+/g, " ") };
}

/** Number of ordered/labelled step markers present in the text. */
export function countListMarkers(text: string): number {
  const t = text || "";
  return (t.match(ORDINAL_MARKER_RE) || []).length + (t.match(LABELED_MARKER_RE) || []).length;
}

/** Marker label word used for the promised unit ("bước" → "Bước", "tips" → "Tip" …). */
export function listMarkerLabel(unit: string, vi: boolean): string {
  const u = unit.toLowerCase().replace(/\s+/g, " ");
  if (/bước|step/.test(u)) return vi ? "Bước" : "Step";
  if (/mẹo/.test(u)) return "Mẹo";
  if (/tip/.test(u)) return "Tip";
  if (/công cụ/.test(u)) return "Công cụ";
  if (/tool/.test(u)) return "Tool";
  if (/way/.test(u)) return "Way";
  return vi ? "Bước" : "Step";
}

const COMPACT_VI = [
  "Chọn một việc nhỏ.",
  "Làm thử năm phút.",
  "Ghi lại kết quả.",
  "Chỉnh một điểm nhỏ.",
  "Lặp lại mỗi ngày.",
  "Giữ thước đo đơn giản.",
];
const NORMAL_VI = [
  "Chọn một việc nhỏ đủ rõ để làm trong năm phút.",
  "Làm thử ngay rồi ghi lại kết quả cụ thể.",
  "Xem lại kết quả và chỉnh đúng một điểm.",
  "Lặp lại nhịp này vài ngày trước khi tăng độ khó.",
  "Giữ một thước đo thật đơn giản để so sánh.",
  "Loại bỏ xao nhãng trước khi bắt đầu làm.",
];
const COMPACT_EN = [
  "Pick one small task.",
  "Try it five minutes.",
  "Note the result.",
  "Adjust one thing.",
  "Repeat it daily.",
  "Keep one simple metric.",
];
const NORMAL_EN = [
  "Pick one small task clear enough for five minutes.",
  "Try it right away and note a concrete result.",
  "Review the result and adjust exactly one thing.",
  "Repeat this loop for a few days before raising difficulty.",
  "Keep one very simple metric so you can compare.",
  "Remove distractions before you start working.",
];

function normKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]+/gi, "");
}

function splitSentences(text: string): string[] {
  return (text || "")
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Existing "Bước 2:" / "Step 1 -" prefix on a source sentence (we re-label ourselves). */
const LEADING_LABEL_RE =
  /^(?:bước|mẹo|công\s*cụ|step|tip|tool|way)\s*\d{1,2}\s*[:.\-–—)]?\s*/iu;

/** Whole sentence if ≤ cap words, else its longest leading clause group (≥3 words) within cap. */
function fitSentenceToCap(sentence: string, cap: number): string | null {
  const s = sentence.trim();
  if (!s || cap < 3) return null;
  if (countWords(s) <= cap) return s;
  const parts = s.split(/(?<=[,;:–—])\s+/);
  let acc = "";
  for (const part of parts) {
    const next = acc ? `${acc} ${part}` : part;
    if (countWords(next.replace(/[,;:–—]+$/, "")) > cap) break;
    acc = next;
  }
  const clipped = acc.replace(/[,;:–—\s]+$/, "");
  return countWords(clipped) >= 3 ? clipped : null;
}

function ensureEnd(s: string): string {
  const t = s.trim();
  if (!t) return t;
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}

/** Rewrite every "N <unit>" in text to "K <unit>" (or a vague quantity when K < 2). */
export function rewriteListPromise(text: string, p: ListPromise, k: number, vi: boolean): string {
  const unitRe = p.unit.replace(/\s+/g, "\\s*");
  const re = new RegExp(`(^|[^\\d])${p.n}(\\s*)(${unitRe})(?=$|[\\s.,!?…])`, "giu");
  return text.replace(re, (_m, pre: string, sp: string, unit: string) => {
    if (k >= 2) return `${pre}${k}${sp || " "}${unit}`;
    return `${pre}${vi ? "vài" : "a few"} ${unit}`;
  });
}

export interface ListPromiseFitInput {
  hook: string;
  body: string;
  cta: string;
  language: string;
  durationSec: number;
}

export interface ListPromiseFitResult {
  hook: string;
  body: string;
  cta: string;
  changed: boolean;
  promised?: number;
  /** Marker count delivered (== promised unless reduced). */
  delivered?: number;
  /** True when the hook promise was lowered because N markers did not fit the word budget. */
  reduced?: boolean;
}

/**
 * If hook/title/body promise N items but fewer than min(3, N) markers exist, rebuild the body as
 * "Bước 1/2/3 …" lines that fit the duration word budget; otherwise lower the promised N.
 * No-op when there is no promise or the coverage is already satisfied.
 */
export function fitListPromise(input: ListPromiseFitInput): ListPromiseFitResult {
  const unchanged: ListPromiseFitResult = {
    hook: input.hook,
    body: input.body,
    cta: input.cta,
    changed: false,
  };
  const vi = (input.language || "vi").toLowerCase().startsWith("vi");
  const joined = `${input.hook} ${input.body} ${input.cta}`;
  const promise = parseListPromise(joined);
  if (!promise) return unchanged;
  const needMarkers = Math.min(3, promise.n);
  // Coverage must hold inside the window that survives tail-trimming to the word budget
  // (trimSpokenToWordBudget keeps leading sentences), not just somewhere in the full text.
  const windowText = trimSpokenToWordBudget(joined, input.durationSec);
  if (countListMarkers(windowText) >= needMarkers && parseListPromise(windowText)) return unchanged;

  const budget = wordBudgetForDurationSec(input.durationSec);
  // Matches trimSpokenToWordBudget default maxRatio (1.05).
  const maxWords = Math.ceil(budget * 1.05);
  const hookW = countWords(input.hook);
  const ctaW = countWords(input.cta);
  const avail = maxWords - hookW - ctaW;
  const fit = Math.max(0, Math.floor(avail / LIST_MIN_STEP_WORDS));
  const k = Math.min(promise.n, fit);

  // Does not fit even two steps → vague promise, keep the rest of the script as is.
  if (k < 2) {
    const hook = rewriteListPromise(input.hook, promise, k, vi);
    const body = rewriteListPromise(input.body, promise, k, vi);
    const cta = rewriteListPromise(input.cta, promise, k, vi);
    return { hook, body, cta, changed: true, promised: promise.n, delivered: 0, reduced: true };
  }

  const label = listMarkerLabel(promise.unit, vi);
  const perStepCap = Math.min(LIST_MAX_STEP_WORDS, Math.max(LIST_MIN_STEP_WORDS, Math.floor(avail / k)));
  const contentCap = perStepCap - 2;
  const compact = vi ? COMPACT_VI : COMPACT_EN;
  const normal = vi ? NORMAL_VI : NORMAL_EN;

  const skip = new Set([normKey(input.hook), normKey(input.cta)]);
  const pool = splitSentences(input.body)
    .map((s) => s.replace(LEADING_LABEL_RE, "").trim())
    .filter((s) => {
      const key = normKey(s);
      if (!key || skip.has(key)) return false;
      // Drop sentences that restate the numbered promise itself.
      return !PROMISE_RE.test(s);
    });
  let pi = 0;
  const steps: string[] = [];
  for (let i = 0; i < k; i++) {
    let content = "";
    // Prefer original body copy: whole sentence if it fits the per-step cap, else its leading
    // clause(s) (cut at , ; : —) so we never hard-cut mid-phrase.
    while (pi < pool.length) {
      const s = pool[pi];
      pi += 1;
      const fitted = fitSentenceToCap(s, contentCap);
      if (fitted) {
        content = fitted;
        // Follow-up detail sentences only while enough sentences remain for later steps.
        while (
          pi < pool.length &&
          pool.length - pi > k - i - 1 &&
          countWords(`${content} ${pool[pi]}`) <= contentCap
        ) {
          content = `${content} ${pool[pi]}`;
          pi += 1;
        }
        break;
      }
    }
    if (!content) {
      const n = normal[i % normal.length];
      content = countWords(n) <= contentCap ? n : compact[i % compact.length];
    }
    steps.push(`${label} ${i + 1}: ${ensureEnd(content)}`);
  }

  let hook = input.hook;
  let cta = input.cta;
  let body = steps.join(" ");
  const reduced = k < promise.n;
  if (reduced) {
    hook = rewriteListPromise(hook, promise, k, vi);
    cta = rewriteListPromise(cta, promise, k, vi);
    body = rewriteListPromise(body, promise, k, vi);
  }
  return { hook, body, cta, changed: true, promised: promise.n, delivered: k, reduced };
}
