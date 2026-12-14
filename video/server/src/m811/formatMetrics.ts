/**
 * M8.11 — Vòng lặp chỉ số TikTok → học format (lát cắt 7).
 *
 * Nhập chỉ số thủ công cho video đã đăng (không cần credential TikTok,
 * không đăng bài), tổng hợp theo format A/B/C bằng trung vị theo spec
 * thử nghiệm 14 ngày, và chỉ điều chỉnh trọng số chọn format khi đủ mẫu:
 * mỗi format >= 6 video đã qua mốc 72h và trung vị view >= 500.
 * Dưới ngưỡng đó hệ thống chỉ báo "chưa đủ dữ liệu/phân phối", trọng số
 * giữ nguyên. Cờ tắt: M811_FORMAT_WEIGHTS_ENABLED=0.
 *
 * Khuyến nghị được ghi vào learned rules store sẵn có của M8.11
 * (dynamicQaLearner) để agentIntegration/designPlan cùng đọc một nguồn,
 * không dựng hệ học song song.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  loadLearnedRules,
  resolveLearnedRulesPath,
  type M811FormatLearningRule,
} from "./dynamicQaLearner.js";

export type M811FormatId = "A" | "B" | "C";
export type M811MetricsCheckpoint = "24h" | "72h" | "7d";

export const M811_FORMAT_IDS: readonly M811FormatId[] = ["A", "B", "C"];
export const M811_MIN_VIDEOS_PER_FORMAT = 6;
export const M811_MIN_MEDIAN_VIEWS = 500;

const CHECKPOINT_HOURS: Record<M811MetricsCheckpoint, number> = {
  "24h": 24,
  "72h": 72,
  "7d": 24 * 7,
};

export interface M811FormatMetricsRecord {
  schemaVersion: "format-metrics.v1";
  /** Job M8.11 đã xuất MP4 (nếu video sinh từ hệ thống). */
  jobId: string | null;
  /** Định danh video đã đăng (id TikTok hoặc mã nội bộ do người nhập đặt). */
  videoId: string;
  format: M811FormatId;
  topic: string;
  publishedAt: string;
  checkpoint: M811MetricsCheckpoint;
  views: number;
  /** % xem hết 0..100, null nếu TikTok Analytics không cho. */
  completionRatePct: number | null;
  avgWatchSec: number | null;
  saves: number;
  shares: number;
  comments: number;
  follows: number;
  recordedAt: string;
}

export interface M811FormatMetricsInput {
  jobId?: unknown;
  videoId?: unknown;
  format?: unknown;
  topic?: unknown;
  publishedAt?: unknown;
  checkpoint?: unknown;
  views?: unknown;
  completionRatePct?: unknown;
  avgWatchSec?: unknown;
  saves?: unknown;
  shares?: unknown;
  comments?: unknown;
  follows?: unknown;
}

export interface M811FormatAggregate {
  format: M811FormatId;
  /** Video có mốc >= 72h (mốc quyết định theo spec). */
  eligibleVideos: number;
  totalVideos: number;
  medianViews: number | null;
  medianCompletionRatePct: number | null;
  medianSavesPer1000: number | null;
  medianSharesPer1000: number | null;
  medianCommentsPer1000: number | null;
  medianFollowsPer1000: number | null;
  medianSaveSharePer1000: number | null;
  viewsRange: { min: number; max: number } | null;
}

export type M811FormatDecision =
  | "insufficient_data"
  | "insufficient_distribution"
  | "scale_winner"
  | "keep_all"
  | "cut_loser";

export interface M811FormatRecommendation {
  decision: M811FormatDecision;
  /** Trọng số đề xuất cho A/B/C; bằng nhau khi chưa đủ mẫu. */
  weights: Record<M811FormatId, number>;
  /** Trọng số thật sự áp dụng (bằng nhau khi cờ tắt hoặc chưa đủ mẫu). */
  appliedWeights: Record<M811FormatId, number>;
  weightsEnabled: boolean;
  winner: M811FormatId | null;
  cut: M811FormatId[];
  reasons: string[];
  aggregates: M811FormatAggregate[];
  generatedAt: string;
}

interface MetricsStore {
  version: 1;
  updatedAt: string;
  records: M811FormatMetricsRecord[];
}

export function resolveFormatMetricsPath(storePath?: string): string {
  if (storePath && storePath.trim()) return path.resolve(storePath.trim());
  const fromEnv = process.env.M811_FORMAT_METRICS_PATH?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.resolve(process.cwd(), "data", "m811_format_metrics.json");
}

export function isFormatWeightsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = env.M811_FORMAT_WEIGHTS_ENABLED?.trim().toLowerCase();
  return raw !== "0" && raw !== "false" && raw !== "off";
}

function atomicWriteJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, filePath);
}

function fail(message: string): never {
  throw new Error(`M811_FORMAT_METRICS_INVALID: ${message}`);
}

function asNonNegativeInt(value: unknown, field: string): number {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
    fail(`${field} phải là số nguyên không âm`);
  }
  return n as number;
}

function asOptionalNumber(
  value: unknown,
  field: string,
  min: number,
  max: number
): number | null {
  if (value === undefined || value === null || value === "") return null;
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n < min || n > max) {
    fail(`${field} phải nằm trong [${min}, ${max}]`);
  }
  return Number((n as number).toFixed(3));
}

/**
 * Validate + chuẩn hoá một bản ghi chỉ số nhập tay.
 * Chặn: số âm/không nguyên, completion ngoài 0..100, save/share/comment/
 * follow lớn hơn views (mâu thuẫn cơ bản), checkpoint chưa tới hạn so với
 * thời điểm đăng (cho phép lệch 1 giờ do nhập sớm).
 */
export function validateFormatMetricsInput(
  input: M811FormatMetricsInput,
  now: Date = new Date()
): M811FormatMetricsRecord {
  const videoId = typeof input.videoId === "string" ? input.videoId.trim() : "";
  if (!videoId || videoId.length > 200) fail("videoId bắt buộc, tối đa 200 ký tự");
  const jobId =
    typeof input.jobId === "string" && input.jobId.trim() ? input.jobId.trim().slice(0, 200) : null;
  const format = input.format;
  if (format !== "A" && format !== "B" && format !== "C") fail("format phải là A, B hoặc C");
  const topic = typeof input.topic === "string" ? input.topic.trim().slice(0, 300) : "";
  if (!topic) fail("topic bắt buộc");
  const checkpoint = input.checkpoint;
  if (checkpoint !== "24h" && checkpoint !== "72h" && checkpoint !== "7d") {
    fail("checkpoint phải là 24h, 72h hoặc 7d");
  }
  const publishedAtRaw = typeof input.publishedAt === "string" ? input.publishedAt.trim() : "";
  const publishedAt = new Date(publishedAtRaw);
  if (!publishedAtRaw || Number.isNaN(publishedAt.getTime())) {
    fail("publishedAt phải là thời gian ISO hợp lệ");
  }
  if (publishedAt.getTime() > now.getTime() + 60 * 60 * 1000) {
    fail("publishedAt không được ở tương lai");
  }
  const ageHours = (now.getTime() - publishedAt.getTime()) / 3_600_000;
  if (ageHours + 1 < CHECKPOINT_HOURS[checkpoint as M811MetricsCheckpoint]) {
    fail(
      `video mới đăng ${ageHours.toFixed(1)}h, chưa tới mốc ${checkpoint} — nhập số liệu ở mốc nhỏ hơn`
    );
  }
  const views = asNonNegativeInt(input.views, "views");
  const saves = asNonNegativeInt(input.saves ?? 0, "saves");
  const shares = asNonNegativeInt(input.shares ?? 0, "shares");
  const comments = asNonNegativeInt(input.comments ?? 0, "comments");
  const follows = asNonNegativeInt(input.follows ?? 0, "follows");
  for (const [field, value] of [
    ["saves", saves],
    ["shares", shares],
    ["comments", comments],
    ["follows", follows],
  ] as const) {
    if (value > views) fail(`${field} (${value}) không thể lớn hơn views (${views})`);
  }
  return {
    schemaVersion: "format-metrics.v1",
    jobId,
    videoId,
    format: format as M811FormatId,
    topic,
    publishedAt: publishedAt.toISOString(),
    checkpoint: checkpoint as M811MetricsCheckpoint,
    views,
    completionRatePct: asOptionalNumber(input.completionRatePct, "completionRatePct", 0, 100),
    avgWatchSec: asOptionalNumber(input.avgWatchSec, "avgWatchSec", 0, 3600),
    saves,
    shares,
    comments,
    follows,
    recordedAt: now.toISOString(),
  };
}

export function loadFormatMetrics(storePath?: string): M811FormatMetricsRecord[] {
  const target = resolveFormatMetricsPath(storePath);
  if (!fs.existsSync(target)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(target, "utf8")) as Partial<MetricsStore>;
    if (!parsed || !Array.isArray(parsed.records)) return [];
    return parsed.records.filter(
      (r): r is M811FormatMetricsRecord =>
        !!r && typeof r.videoId === "string" && (r.format === "A" || r.format === "B" || r.format === "C")
    );
  } catch {
    return [];
  }
}

/** Upsert theo (videoId, checkpoint): nhập lại cùng mốc thì ghi đè bản mới. */
export function recordFormatMetrics(
  input: M811FormatMetricsInput,
  opts?: { storePath?: string; now?: Date }
): { record: M811FormatMetricsRecord; records: M811FormatMetricsRecord[] } {
  const record = validateFormatMetricsInput(input, opts?.now ?? new Date());
  const target = resolveFormatMetricsPath(opts?.storePath);
  const existing = loadFormatMetrics(target);
  // Cùng videoId không được đổi format/topic giữa các mốc (tránh trộn dữ liệu).
  const sameVideo = existing.find((r) => r.videoId === record.videoId);
  if (sameVideo && sameVideo.format !== record.format) {
    fail(
      `videoId ${record.videoId} đã ghi format ${sameVideo.format}, không đổi sang ${record.format} được`
    );
  }
  const records = existing.filter(
    (r) => !(r.videoId === record.videoId && r.checkpoint === record.checkpoint)
  );
  records.push(record);
  records.sort(
    (a, b) =>
      a.publishedAt.localeCompare(b.publishedAt) ||
      a.videoId.localeCompare(b.videoId) ||
      CHECKPOINT_HOURS[a.checkpoint] - CHECKPOINT_HOURS[b.checkpoint]
  );
  const store: MetricsStore = { version: 1, updatedAt: new Date().toISOString(), records };
  atomicWriteJson(target, store);
  return { record, records };
}

export function median(values: number[]): number | null {
  const sorted = [...values].filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  const value =
    sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  return Number(value.toFixed(3));
}

function per1000(count: number, views: number): number | null {
  if (views <= 0) return null;
  return (count / views) * 1000;
}

/**
 * Tổng hợp theo format. Mỗi video chỉ tính một lần bằng mốc lớn nhất đã có
 * (7d > 72h > 24h); video chỉ có mốc 24h chưa đủ điều kiện quyết định.
 */
export function aggregateFormatMetrics(
  records: M811FormatMetricsRecord[]
): M811FormatAggregate[] {
  const latestByVideo = new Map<string, M811FormatMetricsRecord>();
  for (const record of records) {
    const prev = latestByVideo.get(record.videoId);
    if (!prev || CHECKPOINT_HOURS[record.checkpoint] > CHECKPOINT_HOURS[prev.checkpoint]) {
      latestByVideo.set(record.videoId, record);
    }
  }
  return M811_FORMAT_IDS.map((format) => {
    const videos = [...latestByVideo.values()].filter((r) => r.format === format);
    const eligible = videos.filter((r) => CHECKPOINT_HOURS[r.checkpoint] >= 72);
    const pick = (fn: (r: M811FormatMetricsRecord) => number | null) =>
      median(eligible.map(fn).filter((v): v is number => v !== null));
    return {
      format,
      eligibleVideos: eligible.length,
      totalVideos: videos.length,
      medianViews: pick((r) => r.views),
      medianCompletionRatePct: pick((r) => r.completionRatePct),
      medianSavesPer1000: pick((r) => per1000(r.saves, r.views)),
      medianSharesPer1000: pick((r) => per1000(r.shares, r.views)),
      medianCommentsPer1000: pick((r) => per1000(r.comments, r.views)),
      medianFollowsPer1000: pick((r) => per1000(r.follows, r.views)),
      medianSaveSharePer1000: pick((r) => per1000(r.saves + r.shares, r.views)),
      viewsRange:
        eligible.length > 0
          ? {
              min: Math.min(...eligible.map((r) => r.views)),
              max: Math.max(...eligible.map((r) => r.views)),
            }
          : null,
    };
  });
}

const EQUAL_WEIGHTS: Record<M811FormatId, number> = { A: 1, B: 1, C: 1 };

/**
 * Khuyến nghị theo ngưỡng spec 14 ngày:
 * - Không cắt format trước 6 video/format đã qua mốc 72h.
 * - Trung vị view < 500 ở bất kỳ format nào = chưa đủ phân phối.
 * - Thắng = trung vị % xem hết cao nhất và (save+share)/1000 không thua
 *   format dẫn đầu chỉ số đó quá 20%. Cách biệt <15% coi như hoà.
 * - Cắt = thua >=30% ở cả % xem hết lẫn (save+share)/1000 so với dẫn đầu.
 */
export function recommendFormatWeights(
  records: M811FormatMetricsRecord[],
  opts?: { weightsEnabled?: boolean; now?: Date }
): M811FormatRecommendation {
  const weightsEnabled = opts?.weightsEnabled ?? isFormatWeightsEnabled();
  const aggregates = aggregateFormatMetrics(records);
  const generatedAt = (opts?.now ?? new Date()).toISOString();
  const base = {
    weightsEnabled,
    aggregates,
    generatedAt,
  };

  const short = aggregates.filter((a) => a.eligibleVideos < M811_MIN_VIDEOS_PER_FORMAT);
  if (short.length > 0) {
    return {
      ...base,
      decision: "insufficient_data",
      weights: { ...EQUAL_WEIGHTS },
      appliedWeights: { ...EQUAL_WEIGHTS },
      winner: null,
      cut: [],
      reasons: [
        `Chưa đủ mẫu: ${short
          .map((a) => `format ${a.format} có ${a.eligibleVideos}/${M811_MIN_VIDEOS_PER_FORMAT} video qua mốc 72h`)
          .join(", ")}. Không cắt format, giữ trọng số bằng nhau.`,
      ],
    };
  }

  const lowDistribution = aggregates.filter(
    (a) => (a.medianViews ?? 0) < M811_MIN_MEDIAN_VIEWS
  );
  if (lowDistribution.length > 0) {
    return {
      ...base,
      decision: "insufficient_distribution",
      weights: { ...EQUAL_WEIGHTS },
      appliedWeights: { ...EQUAL_WEIGHTS },
      winner: null,
      cut: [],
      reasons: [
        `Chưa đủ phân phối: trung vị view ${lowDistribution
          .map((a) => `${a.format}=${a.medianViews ?? 0}`)
          .join(", ")} dưới ngưỡng ${M811_MIN_MEDIAN_VIEWS}. Chỉ kết luận chưa đủ phân phối, không tuyên bố format thắng/thua.`,
      ],
    };
  }

  const completion = (a: M811FormatAggregate) => a.medianCompletionRatePct ?? 0;
  const saveShare = (a: M811FormatAggregate) => a.medianSaveSharePer1000 ?? 0;
  const byCompletion = [...aggregates].sort((a, b) => completion(b) - completion(a));
  const bySaveShare = [...aggregates].sort((a, b) => saveShare(b) - saveShare(a));
  const completionLeader = byCompletion[0]!;
  const saveShareLeader = bySaveShare[0]!;

  // Thắng phải dẫn % xem hết và không thua save+share quá 20%.
  let winner: M811FormatAggregate | null = null;
  if (
    saveShare(completionLeader) >= 0.8 * saveShare(saveShareLeader) &&
    completion(completionLeader) >= 1.15 * completion(byCompletion[1]!)
  ) {
    winner = completionLeader;
  }

  const cut = aggregates
    .filter(
      (a) =>
        a.format !== completionLeader.format &&
        completion(a) <= 0.7 * completion(completionLeader) &&
        saveShare(a) <= 0.7 * saveShare(saveShareLeader)
    )
    .map((a) => a.format);

  const weights: Record<M811FormatId, number> = { ...EQUAL_WEIGHTS };
  const reasons: string[] = [
    `Trung vị % xem hết: ${aggregates.map((a) => `${a.format}=${completion(a)}%`).join(", ")}.`,
    `Trung vị (save+share)/1000 view: ${aggregates
      .map((a) => `${a.format}=${saveShare(a)}`)
      .join(", ")}.`,
  ];
  let decision: M811FormatDecision = "keep_all";
  if (winner) {
    weights[winner.format] = 2;
    decision = "scale_winner";
    reasons.push(
      `Format ${winner.format} dẫn % xem hết cách biệt >=15% và không thua save+share quá 20% → tăng trọng số lên 2.`
    );
  } else {
    reasons.push("Cách biệt trung vị dưới ngưỡng rõ ràng (<15% hoặc xung đột chỉ số) → coi như hoà, giữ cả ba format.");
  }
  for (const format of cut) {
    weights[format] = 0.25;
    reasons.push(
      `Format ${format} thua >=30% ở cả % xem hết lẫn save+share → giảm trọng số còn 0.25 (không xoá hẳn để còn dữ liệu kiểm chứng).`
    );
  }
  if (cut.length > 0 && !winner) decision = "cut_loser";

  return {
    ...base,
    decision,
    weights,
    appliedWeights: weightsEnabled ? { ...weights } : { ...EQUAL_WEIGHTS },
    winner: winner?.format ?? null,
    cut,
    reasons: weightsEnabled
      ? reasons
      : [...reasons, "Cờ M811_FORMAT_WEIGHTS_ENABLED đang tắt: chỉ đề xuất, không áp dụng trọng số."],
  };
}

/**
 * Ghi khuyến nghị vào learned rules store của M8.11 (cùng file với
 * viCompoundPairs/labelTranslations) để selection/agent cùng đọc.
 * Chỉ ghi khi đủ mẫu; dữ liệu ít thì không đụng hành vi hiện tại.
 */
export function syncFormatLearningToLearnedRules(
  recommendation: M811FormatRecommendation,
  learnedRulesPath?: string
): M811FormatLearningRule | null {
  if (
    recommendation.decision === "insufficient_data" ||
    recommendation.decision === "insufficient_distribution"
  ) {
    return null;
  }
  const target = resolveLearnedRulesPath(learnedRulesPath);
  const existing = loadLearnedRules(target);
  const rule: M811FormatLearningRule = {
    weights: { ...recommendation.appliedWeights },
    decision: recommendation.decision,
    winner: recommendation.winner,
    cut: [...recommendation.cut],
    sampleCounts: Object.fromEntries(
      recommendation.aggregates.map((a) => [a.format, a.eligibleVideos])
    ) as Record<M811FormatId, number>,
    reasons: [...recommendation.reasons],
    updatedAt: recommendation.generatedAt,
  };
  atomicWriteJson(target, { ...existing, updatedAt: recommendation.generatedAt, formatLearning: rule });
  return rule;
}

/** Trọng số format đang áp dụng từ learned rules; bằng nhau khi chưa học đủ. */
export function loadAppliedFormatWeights(
  learnedRulesPath?: string,
  env: NodeJS.ProcessEnv = process.env
): Record<M811FormatId, number> {
  if (!isFormatWeightsEnabled(env)) return { ...EQUAL_WEIGHTS };
  const rule = loadLearnedRules(learnedRulesPath).formatLearning;
  if (!rule) return { ...EQUAL_WEIGHTS };
  const weights = { ...EQUAL_WEIGHTS };
  for (const format of M811_FORMAT_IDS) {
    const value = rule.weights?.[format];
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      weights[format] = Math.min(4, Math.max(0.1, value));
    }
  }
  return weights;
}

/**
 * Chọn format theo trọng số một cách xác định (hash của seed) để cùng một
 * job/topic luôn ra cùng format, tỉ lệ dài hạn khớp trọng số. Trọng số bằng
 * nhau hoặc format khả thi chỉ có một → trả null để caller giữ hành vi cũ.
 */
export function pickWeightedFormat(
  feasible: M811FormatId[],
  weights: Record<M811FormatId, number>,
  seed: string
): M811FormatId | null {
  const unique = [...new Set(feasible)];
  if (unique.length <= 1) return null;
  const total = unique.reduce((sum, f) => sum + (weights[f] ?? 1), 0);
  if (total <= 0) return null;
  if (unique.every((f) => (weights[f] ?? 1) === (weights[unique[0]!] ?? 1))) return null;
  const hash = crypto.createHash("sha256").update(seed).digest();
  const roll = (hash.readUInt32BE(0) / 0xffffffff) * total;
  let acc = 0;
  for (const format of unique) {
    acc += weights[format] ?? 1;
    if (roll < acc) return format;
  }
  return unique[unique.length - 1]!;
}
