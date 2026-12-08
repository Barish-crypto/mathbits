/**
 * M15.4 Duration integrity — propagate user target through plan→voice→render→ffprobe.
 * No renderer-only blank/silence padding to fake length.
 */
import { splitSpokenSentences } from "./subtitleTiming.js";

export const FREE_DURATION_MIN_SEC = 15;
export const FREE_DURATION_MAX_SEC = 120;
/** Final MP4 must match requested target within this tolerance (seconds). */
export const DURATION_MATCH_TOLERANCE_SEC = 1;
/**
 * Extra slack for ffprobe float noise (e.g. 61.001 vs ±1.0 of 60).
 * Keeps policy at ±1s while avoiding boundary flakes.
 */
export const DURATION_PROBE_EPSILON_SEC = 0.05;

export type DurationStageTrace = {
  requestedDurationSec: number;
  contentPlanDurationSec?: number;
  storyboardTotalDurationSec?: number;
  voiceDurationSec?: number;
  sceneAllocDurationSec?: number;
  subtitleEndSec?: number;
  renderTimelineSec?: number;
  ffprobeDurationSec?: number;
  firstDivergenceStage?: string;
  firstDivergenceDetail?: string;
};

/** Clamp / normalize user request into free-path window (15–120). */
export function normalizeRequestedDurationSec(raw: unknown, fallback = 30): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0 ? fallback : 30;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n) || n <= 0) {
    return Math.min(FREE_DURATION_MAX_SEC, Math.max(FREE_DURATION_MIN_SEC, Math.round(fb)));
  }
  const rounded = Math.round(n);
  return Math.min(FREE_DURATION_MAX_SEC, Math.max(FREE_DURATION_MIN_SEC, rounded));
}

/**
 * Read duration from free-produce / create body aliases.
 * Accepts durationTarget | durationTargetSec | durationSec (number or numeric string).
 */
export function pickDurationTargetFromBody(body: Record<string, unknown> | null | undefined): number | undefined {
  if (!body || typeof body !== "object") return undefined;
  const raw = body.durationTarget ?? body.durationTargetSec ?? body.durationSec;
  if (raw == null || raw === "") return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Approximate speakable word budget for target seconds.
 * VP-90: ~2.45 w/s with slower TTS rates so 15s reels aren't dense/rushed.
 * Prefer mild overshoot then trim — not packing 3.0 w/s into short clips.
 * Unique budget lines prevent sanitize collapse (~37s).
 */
export const SPOKEN_WORDS_PER_SEC = 2.45;

export function wordBudgetForDurationSec(durationSec: number): number {
  const d = normalizeRequestedDurationSec(durationSec);
  return Math.max(40, Math.round(d * SPOKEN_WORDS_PER_SEC));
}

/** Cap speakable copy near budget so TTS cannot run ~30% long of target. */
export function trimSpokenToWordBudget(
  script: string,
  durationTargetSec: number,
  opts?: { maxRatio?: number }
): string {
  const budget = wordBudgetForDurationSec(durationTargetSec);
  const ratioRaw = opts?.maxRatio ?? 1.05;
  const ratio =
    typeof ratioRaw === "number" && Number.isFinite(ratioRaw) && ratioRaw > 0 ? ratioRaw : 1.05;
  const maxWords = Math.max(40, Math.ceil(budget * ratio));
  const text = (script || "").replace(/\s+/g, " ").trim();
  if (!text) return text;
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return text;
  const sentences = splitSpokenSentences(text);
  if (sentences.length >= 2) {
    // Skip (not stop at) a sentence that does not fit: a long second sentence used to
    // leave only the hook, and the boost then refilled it with clause fragments.
    const out: string[] = [];
    let wc = 0;
    for (const s of sentences) {
      const sw = s.split(/\s+/).filter(Boolean).length;
      if (wc + sw > maxWords && out.length > 0) continue;
      out.push(s);
      wc += sw;
      if (wc >= maxWords) break;
    }
    return out.join(" ").trim();
  }
  return words.slice(0, maxWords).join(" ");
}

/** True when |actual − target| ≤ tolerance (+ probe epsilon). */
export function durationWithinTolerance(
  actualSec: number | undefined | null,
  targetSec: number,
  toleranceSec = DURATION_MATCH_TOLERANCE_SEC
): boolean {
  if (actualSec == null || !Number.isFinite(actualSec) || actualSec <= 0) return false;
  if (!Number.isFinite(targetSec) || targetSec <= 0) return false;
  const tolRaw =
    typeof toleranceSec === "number" && Number.isFinite(toleranceSec)
      ? toleranceSec
      : DURATION_MATCH_TOLERANCE_SEC;
  const tol = Math.max(0, tolRaw) + DURATION_PROBE_EPSILON_SEC;
  return Math.abs(actualSec - targetSec) <= tol;
}

/**
 * How far past the request counts as TTS overshoot that must trim.
 * VP-90 free-produce: prior floor ~4s + 35% left 15s reels accepting ~18–20s
 * voice as "ok", then render-capped at 15 with mid-sentence cut-off. Keep long
 * targets loose (~12% / ≥2s) but reject multi-second overshoot on shorts.
 */
export function severeVoiceOvershootSec(requestedDurationSec: number): number {
  const requested = normalizeRequestedDurationSec(requestedDurationSec);
  return Math.max(DURATION_MATCH_TOLERANCE_SEC * 2, requested * 0.12);
}

/** Classify measured voice vs request for the freeLivePipeline converge loop. */
export function classifyVoiceDurationGap(
  voiceDurationSec: number,
  requestedDurationSec: number
): "short" | "severe_long" | "ok" {
  const requested = normalizeRequestedDurationSec(requestedDurationSec);
  if (!(Number.isFinite(voiceDurationSec) && voiceDurationSec > 0)) return "ok";
  if (voiceDurationSec < requested - DURATION_MATCH_TOLERANCE_SEC) return "short";
  if (voiceDurationSec > requested + severeVoiceOvershootSec(requested)) return "severe_long";
  return "ok";
}

/**
 * Accept a TTS retry only when it moves toward the target without leaping into
 * severe overshoot (boost) or undershoot (trim).
 */
export function shouldAcceptVoiceDurationRetry(opts: {
  kind: "short" | "severe_long";
  prevDur: number;
  retryDur: number;
  requestedDurationSec: number;
}): boolean {
  const { kind, prevDur, retryDur } = opts;
  const requested = normalizeRequestedDurationSec(opts.requestedDurationSec);
  if (!(Number.isFinite(retryDur) && retryDur > 0)) return false;
  if (!(Number.isFinite(prevDur) && prevDur > 0)) return false;
  if (kind === "short") {
    const severe = severeVoiceOvershootSec(requested);
    if (retryDur >= prevDur && retryDur <= requested + severe) return true;
    // Mild overshoot is soft-trimmed at mix time (atrim+fade), a short voice cannot be
    // fixed later — so accept a retry that is strictly closer to the target even when
    // it lands a bit past requested+severe (bounded by one extra tolerance window).
    const closer =
      Math.abs(retryDur - requested) < Math.abs(prevDur - requested) - 1e-6;
    return (
      closer &&
      retryDur > prevDur &&
      retryDur <= requested + severe + DURATION_MATCH_TOLERANCE_SEC
    );
  }
  // trim: must get shorter, but not collapse far below the request
  return (
    retryDur < prevDur &&
    retryDur >= requested - Math.max(DURATION_MATCH_TOLERANCE_SEC * 2, requested * 0.25)
  );
}

/** Distance (sec) between a measured voice and the requested target. */
export function voiceDistanceToTarget(voiceDurationSec: number, requestedDurationSec: number): number {
  const requested = normalizeRequestedDurationSec(requestedDurationSec);
  if (!(Number.isFinite(voiceDurationSec) && voiceDurationSec > 0)) return Number.POSITIVE_INFINITY;
  return Math.abs(voiceDurationSec - requested);
}

/**
 * Best-of-attempts voice selection: smallest distance to target wins; on a tie
 * (within 0.05s) prefer the slightly longer voice because overshoot is soft-trimmed
 * while undershoot cannot be padded (no fake silence).
 */
export function pickBestVoiceCandidate<T extends { durationSec: number }>(
  candidates: readonly T[],
  requestedDurationSec: number
): T | undefined {
  let best: T | undefined;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const c of candidates) {
    const dist = voiceDistanceToTarget(c.durationSec, requestedDurationSec);
    if (!Number.isFinite(dist)) continue;
    if (
      !best ||
      dist < bestDist - 0.05 ||
      (Math.abs(dist - bestDist) <= 0.05 && c.durationSec > best.durationSec)
    ) {
      best = c;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * Render may follow a mildly long voice this far past the request (inside the ±1s gate,
 * leaving encode slack) — atrimming it at the request clipped the final word.
 */
export const VOICE_OVERSHOOT_RENDER_ALLOWANCE_SEC = 0.8;

/**
 * Boost aims this far under the target: voice past the render timeline is atrimmed
 * (mid-sentence cut), while a voice inside the ±1s window just ends naturally.
 */
export const BOOST_AIM_UNDER_SEC = 0.3;

/**
 * Words to add to a short voice, from the measured words/sec of the current voice
 * (edge-tts vi runs ~3 w/s vs the 2.45 planning rate). Damped on later attempts and
 * after a rejected overshoot. Returns 0 when nothing is missing or inputs are invalid.
 */
export function computeBoostWordCount(opts: {
  voiceDurationSec: number;
  requestedDurationSec: number;
  currentWords: number;
  attempt?: number;
  /** Extra damping (0..1] e.g. 0.5 after a rejected overshoot. */
  damp?: number;
}): number {
  const requested = normalizeRequestedDurationSec(opts.requestedDurationSec);
  const voice = opts.voiceDurationSec;
  const words = Math.floor(opts.currentWords);
  if (!(Number.isFinite(voice) && voice > 0) || !(Number.isFinite(words) && words > 0)) return 0;
  const attempt = Math.max(0, Math.floor(opts.attempt ?? 0));
  const deficit = requested - BOOST_AIM_UNDER_SEC - voice;
  if (!(deficit > 0)) return 0;
  const dampRaw = opts.damp ?? 1;
  const damp = Math.min(1, Math.max(0.1, Number.isFinite(dampRaw) ? dampRaw : 1));
  const wps = words / voice;
  return Math.max(1, Math.round(deficit * wps * damp * Math.pow(0.85, attempt)));
}

const SHORT_BOOST_LINES_VI = [
  "Thử áp dụng ngay hôm nay nhé.",
  "Chi tiết này rất dễ bị bỏ qua.",
  "Bạn sẽ thấy khác biệt rõ ràng.",
  "Hãy ghi nhớ điều này.",
  "Chia sẻ cho người đang cần.",
  "Đừng chờ đến lúc quá muộn.",
  "Kết quả sẽ khiến bạn bất ngờ.",
  "Nhỏ thôi nhưng rất đáng giá.",
];
const SHORT_BOOST_LINES_EN = [
  "Try it today.",
  "This detail is easy to miss.",
  "You will notice the difference.",
  "Keep this in mind.",
  "Share it with someone who needs it.",
  "Do not wait until it is too late.",
  "The result may surprise you.",
  "Small, but worth it.",
];

function normSentence(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();
}

/** A lone leading clause starting with these is an unfinished thought ("Khi bạn đặt chìa khóa vào túi."). */
const SUBORDINATE_OPENER = /^(khi|nếu|vì|bởi|tuy|mặc dù|để|sau khi|trước khi|when|if|because|although|while|after|before|so that)\b/i;

/**
 * Leading clause prefixes of a long sentence, cut at commas/semicolons/dashes, longest
 * first: "Khi bạn đặt chìa khóa vào túi, sạc sẽ nằm cùng túi." Arbitrary 4–6 word
 * windows were spoken as fragments ("bạn đặt chìa khóa. đặt chìa khóa vào.").
 */
function clausePrefixes(sentence: string): string[] {
  const body = sentence.replace(/[.!?…]+$/g, "").trim();
  const clauses = body.split(/\s*[,;]\s+|\s+[—–]\s+/).map((c) => c.trim()).filter(Boolean);
  const out: string[] = [];
  for (let k = clauses.length - 1; k >= 1; k--) {
    if (k === 1 && SUBORDINATE_OPENER.test(clauses[0]!)) continue;
    out.push(`${clauses.slice(0, k).join(", ")}.`);
  }
  return out;
}

/**
 * Append ~`addWords` words as whole sentences: short lines the trim dropped,
 * then the leading clauses of a longer dropped line, and only then a generic closer.
 * Generic closers ("Hãy ghi nhớ điều này") were the last thing viewers heard.
 */
export function appendSpokenWords(
  text: string,
  addWords: number,
  opts?: { language?: string; sourceScript?: string }
): string {
  let out = (text || "").replace(/\s+/g, " ").trim();
  if (!(Number.isFinite(addWords) && addWords > 0) || !out) return out;
  const vi = (opts?.language || "vi").toLowerCase().startsWith("vi");
  const splitSentences = splitSpokenSentences;
  const present = new Set(splitSentences(out).map(normSentence));
  const countWords = (s: string) => s.split(/\s+/).filter(Boolean).length;
  let remaining = Math.round(addWords);
  const pick = (pool: string[]): string[] => {
    const chosen: string[] = [];
    for (const c of pool) {
      if (remaining <= 1) break;
      const key = normSentence(c);
      if (!key || present.has(key)) continue;
      const cw = countWords(c);
      if (cw > remaining + 2) continue;
      chosen.push(/[.!?…]$/.test(c) ? c : `${c}.`);
      present.add(key);
      remaining -= cw;
    }
    return chosen;
  };
  const sourceSentences = splitSentences(opts?.sourceScript || "");
  const sourceIndex = new Map(sourceSentences.map((s, i) => [normSentence(s), i]));
  const restored = pick(sourceSentences);
  const spokenBlob = normSentence(out);
  const clauses: string[] = [];
  sourceSentences.forEach((s, i) => {
    if (remaining <= 1 || present.has(normSentence(s))) return;
    const prefix = clausePrefixes(s).find((p) => countWords(p) <= remaining + 2 && !spokenBlob.includes(normSentence(p)));
    if (!prefix) return;
    clauses.push(prefix);
    sourceIndex.set(normSentence(prefix), i);
    present.add(normSentence(prefix));
    remaining -= countWords(prefix);
  });
  const closers =
    clauses.length > 0 ? [] : pick(vi ? SHORT_BOOST_LINES_VI : SHORT_BOOST_LINES_EN);
  // Restored lines and clause prefixes return to their source position when every kept
  // sentence is still from the source (CTA stays last); otherwise they trail.
  const kept = splitSentences(out);
  if ((restored.length || clauses.length) && !closers.length && kept.every((s) => sourceIndex.has(normSentence(s)))) {
    return [...kept, ...clauses, ...restored]
      .sort((a, b) => sourceIndex.get(normSentence(a))! - sourceIndex.get(normSentence(b))!)
      .join(" ");
  }
  return [out, ...clauses, ...closers, ...restored].join(" ");
}

/**
 * Resolve post-TTS render budget:
 * - Prefer measured voice length (no fake pad).
 * - Cap at requested (normalized); floor at min(requested, voice) window.
 * - Never hard-cap at legacy 30 when user asked for more.
 */
export function resolveRenderDurationSec(opts: {
  voiceDurationSec: number;
  requestedDurationSec: number;
  minSec?: number;
  maxSec?: number;
}): number {
  const requested = normalizeRequestedDurationSec(opts.requestedDurationSec);
  const minSec =
    typeof opts.minSec === "number" && Number.isFinite(opts.minSec) && opts.minSec > 0
      ? opts.minSec
      : FREE_DURATION_MIN_SEC;
  const maxSec =
    typeof opts.maxSec === "number" && Number.isFinite(opts.maxSec) && opts.maxSec > 0
      ? opts.maxSec
      : requested;
  const voice = Number.isFinite(opts.voiceDurationSec) && opts.voiceDurationSec > 0
    ? opts.voiceDurationSec
    : requested;
  // Render follows voice; clamp only into [minSec, max(requested,maxSec)]
  const hi = Math.max(requested, Math.min(FREE_DURATION_MAX_SEC, maxSec));
  const lo = Math.min(minSec, requested);
  const out = Math.min(hi, Math.max(lo, voice));
  return Number.isFinite(out) ? out : requested;
}

/** Detect first stage where DurationSec diverges from requested beyond tolerance. */
export function findFirstDurationDivergence(
  trace: DurationStageTrace,
  toleranceSec = DURATION_MATCH_TOLERANCE_SEC
): DurationStageTrace {
  const req = trace.requestedDurationSec;
  const stages: Array<{ stage: string; value?: number }> = [
    { stage: "content_plan", value: trace.contentPlanDurationSec },
    { stage: "storyboard", value: trace.storyboardTotalDurationSec },
    { stage: "voice", value: trace.voiceDurationSec },
    { stage: "scene_alloc", value: trace.sceneAllocDurationSec },
    { stage: "subtitle_end", value: trace.subtitleEndSec },
    { stage: "render_timeline", value: trace.renderTimelineSec },
    { stage: "ffprobe", value: trace.ffprobeDurationSec },
  ];
  const out = { ...trace };
  if (!Number.isFinite(req) || req <= 0) {
    out.firstDivergenceStage = "requested";
    out.firstDivergenceDetail = `requested=${Number.isFinite(req) ? req : "non-finite"}`;
    return out;
  }
  for (const s of stages) {
    if (s.value == null || !Number.isFinite(s.value)) continue;
    // music_only / empty SRT: subtitle_end=0 is intentional, not a duration fail.
    if (s.stage === "subtitle_end" && s.value === 0) continue;
    if (!durationWithinTolerance(s.value, req, toleranceSec)) {
      const delta = s.value - req;
      out.firstDivergenceStage = s.stage;
      out.firstDivergenceDetail = `${s.stage}=${s.value} vs requested=${req} (Δ=${delta.toFixed(3)})`;
      return out;
    }
  }
  return out;
}

export function durationMismatchReason(
  actualSec: number | undefined,
  targetSec: number
): string | null {
  if (durationWithinTolerance(actualSec, targetSec)) return null;
  const a =
    actualSec == null || !Number.isFinite(actualSec) ? "missing" : actualSec.toFixed(3);
  const t = Number.isFinite(targetSec) ? String(targetSec) : "non-finite";
  return `duration_target_mismatch:actual=${a}:target=${t}:tol=${DURATION_MATCH_TOLERANCE_SEC}`;
}

/**
 * Expand speakable script toward the word budget for target duration.
 * Uses concrete coaching lines — never empty/black/silence placeholders.
 */
export function ensureSpokenWordBudget(
  script: string,
  durationTargetSec: number,
  opts?: { language?: string; topic?: string; maxRatio?: number }
): string {
  const dur = normalizeRequestedDurationSec(durationTargetSec);
  const budget = wordBudgetForDurationSec(dur);
  const vi = (opts?.language || "vi").toLowerCase().startsWith("vi");
  const topic = (opts?.topic || (vi ? "chủ đề này" : "this topic")).trim();
  let text = (script || "").replace(/\s+/g, " ").trim();
  const wc = () => text.split(/\s+/).filter(Boolean).length;

  if (wc() < Math.floor(budget * 0.95)) {
    const lines = vi
      ? [
          `Bước tiếp theo với ${topic}: chọn một hành động nhỏ đủ rõ để làm trong năm phút.`,
          `Khi làm, nói to kết quả mong muốn để não ghi nhận mục tiêu.`,
          `Nếu phân tâm, quay lại đúng một việc đã chọn thay vì mở việc mới.`,
          `Ghi một dòng nhật ký: đã làm gì, cảm thấy thế nào, sẽ giữ hay chỉnh.`,
          `Lặp lại nhịp này vài ngày trước khi tăng độ khó.`,
          `Nhớ: tiến bộ đến từ nhịp đều, không phải cố hết sức một lần rồi bỏ.`,
          `Cuối cùng, hẹn khung giờ cụ thể cho lần thử kế tiếp về ${topic}.`,
        ]
      : [
          `Next with ${topic}: pick one small action clear enough to finish in five minutes.`,
          `While doing it, say the desired outcome out loud so the goal sticks.`,
          `If you drift, return to that one chosen action instead of opening a new one.`,
          `Log one line: what you did, how it felt, keep or tweak.`,
          `Repeat this loop for a few days before raising difficulty.`,
          `Remember: progress comes from a steady rhythm, not one all-out try then quit.`,
          `Finally, book a concrete time window for the next ${topic} attempt.`,
        ];

    // Continue beat indices past any already present — re-TTS undershoot boosts
    // used to restart at 1 and sanitizeSpokenScript dropped the "new" duplicates.
    const beatNums = [
      ...text.matchAll(/\b(?:nhịp|beat)\s+(\d+)\b/gi),
    ]
      .map((m) => Number(m[1]))
      .filter((n) => Number.isFinite(n));
    let i = beatNums.length ? Math.max(...beatNums) : 0;
    const startI = i;
    // Enough iterations for 120s budgets without early stop.
    // Each append must be unique — sanitizeSpokenScript drops exact duplicate sentences.
    const maxIter = Math.max(lines.length * 12, Math.ceil(budget / 6));
    while (wc() < Math.floor(budget * 0.95) && i - startI < maxIter) {
      const base = lines[i % lines.length].replace(/\.\s*$/, "");
      const beat = i + 1;
      const unique = vi
        ? `${base}, ghi nhận nhịp ${beat}.`
        : `${base}, mark beat ${beat}.`;
      text = `${text} ${unique}`.replace(/\s+/g, " ").trim();
      i += 1;
    }
  }
  // Always cap — Content Intelligence can already exceed budget for 60s.
  return trimSpokenToWordBudget(text, dur, { maxRatio: opts?.maxRatio ?? 1.05 });
}
