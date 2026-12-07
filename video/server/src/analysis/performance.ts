/**
 * Real performance metrics — NEVER invent views/AWT/completion / TikTok scrapes.
 * Absent platform data → NOT_CONNECTED. Demo rows labeled DEMO.
 * E2E job-metrics CSV → pipeline REAL_METRIC / HEURISTIC provenance (not platform).
 */
import fs from "node:fs";
import path from "node:path";
import { getDb } from "../db/index.js";
import type {
  JobMetricRow,
  MetricProvenanceKind,
  PerformanceCsvFormat,
  PerformanceMetrics,
} from "./types.js";

export const DEFAULT_E2E_JOB_METRICS_CSV = path.resolve(
  process.cwd(),
  "outputs",
  "free",
  "e2e-job-metrics.csv"
);

/** E2E columns that are measured pipeline facts */
const E2E_REAL_FIELDS = new Set([
  "job_id",
  "status",
  "quality_score",
  "tts",
  "requested_duration_sec",
  "voice_duration_sec",
  "ffprobe_duration_sec",
  "subtitle_end_sec",
  "render_timeline_sec",
]);

/** Derived comparison label — not a platform scrape */
const E2E_HEURISTIC_FIELDS = new Set(["first_divergence_stage"]);

const PLATFORM_FIELDS = ["views", "likes", "comments", "shares", "awtSec", "completionRate"] as const;

export function notConnected(note?: string): PerformanceMetrics {
  return {
    connected: false,
    status: "NOT_CONNECTED",
    source: "none",
    format: "unknown",
    metricProvenance: Object.fromEntries(PLATFORM_FIELDS.map((k) => [k, "ABSENT" as MetricProvenanceKind])),
    note: note || "No real performance metrics available. Import CSV or enter metrics; platform APIs not connected.",
  };
}

function splitCsvLine(line: string): string[] {
  // Simple CSV (no quoted commas in seed / platform fixtures)
  return line.split(",").map((c) => c.trim());
}

function detectFormat(headers: string[]): PerformanceCsvFormat {
  const set = new Set(headers);
  if (set.has("job_id") && (set.has("quality_score") || set.has("ffprobe_duration_sec") || set.has("voice_duration_sec"))) {
    return "e2e_job_metrics";
  }
  if (set.has("views") || set.has("likes") || set.has("completion_rate") || set.has("awt") || set.has("awt_sec")) {
    return "platform";
  }
  return "unknown";
}

function numFrom(row: Record<string, string>, ...keys: string[]): number | undefined {
  for (const k of keys) {
    const v = row[k];
    if (v === undefined || v === "") continue;
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function parseRows(csvText: string): { headers: string[]; rows: Array<Record<string, string>>; error?: string } {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return { headers: [], rows: [], error: "CSV needs header + at least one data row" };
  }
  const headers = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const rows: Array<Record<string, string>> = [];
  for (const line of lines.slice(1)) {
    const cols = splitCsvLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = cols[i] ?? "";
    });
    rows.push(row);
  }
  return { headers, rows };
}

function e2eFieldProvenance(row: Record<string, string>): Record<string, MetricProvenanceKind> {
  const out: Record<string, MetricProvenanceKind> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === undefined || v === "") {
      out[k] = "ABSENT";
    } else if (E2E_HEURISTIC_FIELDS.has(k)) {
      out[k] = "HEURISTIC";
    } else if (E2E_REAL_FIELDS.has(k)) {
      out[k] = "REAL_METRIC";
    } else {
      // Unknown column — treat as heuristic until classified
      out[k] = "HEURISTIC";
    }
  }
  return out;
}

function rowToJobMetric(row: Record<string, string>): JobMetricRow | null {
  const jobId = row.job_id?.trim();
  if (!jobId) return null;
  return {
    jobId,
    status: row.status || undefined,
    qualityScore: numFrom(row, "quality_score"),
    tts: row.tts || undefined,
    requestedDurationSec: numFrom(row, "requested_duration_sec"),
    voiceDurationSec: numFrom(row, "voice_duration_sec"),
    ffprobeDurationSec: numFrom(row, "ffprobe_duration_sec"),
    subtitleEndSec: numFrom(row, "subtitle_end_sec"),
    renderTimelineSec: numFrom(row, "render_timeline_sec"),
    firstDivergenceStage: row.first_divergence_stage || undefined,
    fieldProvenance: e2eFieldProvenance(row),
  };
}

function platformProvenance(m: {
  views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  awtSec?: number;
  completionRate?: number;
}): Record<string, MetricProvenanceKind> {
  const tag = (v: number | undefined): MetricProvenanceKind =>
    typeof v === "number" && Number.isFinite(v) ? "REAL_METRIC" : "ABSENT";
  return {
    views: tag(m.views),
    likes: tag(m.likes),
    comments: tag(m.comments),
    shares: tag(m.shares),
    awtSec: tag(m.awtSec),
    completionRate: tag(m.completionRate),
  };
}

export function parsePerformanceCsv(
  csvText: string,
  opts?: { jobId?: string }
): {
  rows: Array<Record<string, string>>;
  metrics: PerformanceMetrics | null;
  format: PerformanceCsvFormat;
  error?: string;
} {
  const parsed = parseRows(csvText);
  if (parsed.error) {
    return { rows: [], metrics: null, format: "unknown", error: parsed.error };
  }
  const { headers, rows } = parsed;
  const format = detectFormat(headers);

  if (format === "e2e_job_metrics") {
    let jobMetrics = rows.map(rowToJobMetric).filter((r): r is JobMetricRow => !!r);
    if (opts?.jobId) {
      jobMetrics = jobMetrics.filter((r) => r.jobId === opts.jobId);
    }
    if (!jobMetrics.length) {
      return {
        rows,
        metrics: null,
        format,
        error: opts?.jobId
          ? `No e2e job-metrics row for jobId=${opts.jobId}`
          : "E2E job-metrics CSV has no usable job_id rows",
      };
    }
    const metrics: PerformanceMetrics = {
      // Honest: pipeline CSV ≠ platform views — do not claim TikTok CONNECTED
      connected: false,
      status: "NOT_CONNECTED",
      source: "csv_import",
      format: "e2e_job_metrics",
      jobMetrics,
      metricProvenance: Object.fromEntries(PLATFORM_FIELDS.map((k) => [k, "ABSENT" as MetricProvenanceKind])),
      importedAt: new Date().toISOString(),
      note:
        `Imported ${jobMetrics.length} e2e job-metrics row(s) with REAL_METRIC/HEURISTIC provenance. ` +
        "Platform views/likes remain NOT_CONNECTED — no TikTok scrape.",
    };
    return { rows, metrics, format };
  }

  if (format === "unknown") {
    return {
      rows,
      metrics: null,
      format,
      error: "Unrecognized CSV — expect platform (views/likes) or e2e-job-metrics (job_id/quality_score) headers",
    };
  }

  // Platform engagement CSV (user-entered / exported — never scraped here)
  const first = rows[0];
  const num = (k: string) => numFrom(first, k);
  const isDemo =
    String(first.demo || first.is_demo || "").toLowerCase() === "true" || first.demo === "1";
  const views = num("views");
  const likes = num("likes");
  const comments = num("comments");
  const shares = num("shares");
  const awtSec = num("awt") ?? num("awt_sec") ?? num("average_watch_time");
  const completionRate = num("completion") ?? num("completion_rate");
  const metrics: PerformanceMetrics = {
    connected: true,
    status: isDemo ? "DEMO" : "CONNECTED",
    source: isDemo ? "demo" : "csv_import",
    format: "platform",
    views,
    likes,
    comments,
    shares,
    awtSec,
    completionRate,
    metricProvenance: platformProvenance({ views, likes, comments, shares, awtSec, completionRate }),
    importedAt: new Date().toISOString(),
    note: isDemo
      ? "DEMO metrics from CSV — not live platform data."
      : "Imported from user CSV — not scraped; treat as user-entered truth (REAL_METRIC).",
  };
  return { rows, metrics, format };
}

export function loadPerformanceFromCsvPath(
  filePath: string,
  opts?: { jobId?: string }
): PerformanceMetrics {
  if (!filePath || !fs.existsSync(filePath)) {
    return notConnected(`CSV not found: ${filePath || "(empty)"}`);
  }
  const text = fs.readFileSync(filePath, "utf8");
  const { metrics, error } = parsePerformanceCsv(text, opts);
  if (!metrics) return notConnected(error || "CSV parse failed");
  return metrics;
}

/** Load default seed e2e-job-metrics.csv when present (gitignored artifact). */
export function loadDefaultE2eJobMetrics(opts?: { jobId?: string }): PerformanceMetrics {
  return loadPerformanceFromCsvPath(DEFAULT_E2E_JOB_METRICS_CSV, opts);
}

export function loadPerformanceFromDb(publishedPostId?: string): PerformanceMetrics {
  if (!publishedPostId) return notConnected("No published_post_id — snapshots unlinked.");
  try {
    const db = getDb();
    const row = db
      .prepare(
        "SELECT views, likes, comments, shares, captured_at FROM analytics_snapshots WHERE published_post_id = ? ORDER BY captured_at DESC LIMIT 1"
      )
      .get(publishedPostId) as
      | { views: number; likes: number; comments: number; shares: number; captured_at: string }
      | undefined;
    if (!row) return notConnected(`No analytics_snapshots for post ${publishedPostId}`);
    const views = row.views;
    const likes = row.likes;
    const comments = row.comments;
    const shares = row.shares;
    return {
      connected: true,
      status: "CONNECTED",
      source: "db_snapshot",
      format: "platform",
      views,
      likes,
      comments,
      shares,
      metricProvenance: platformProvenance({ views, likes, comments, shares }),
      importedAt: row.captured_at,
      note: "From analytics_snapshots (user/platform capture). AWT/completion absent unless columns exist. Not a live scrape.",
    };
  } catch (e) {
    return notConnected(`DB read failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export function manualPerformanceEntry(input: {
  views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  awtSec?: number;
  completionRate?: number;
  demo?: boolean;
}): PerformanceMetrics {
  const finiteOrUndef = (v: unknown): number | undefined =>
    typeof v === "number" && Number.isFinite(v) ? v : undefined;
  const views = finiteOrUndef(input.views);
  const likes = finiteOrUndef(input.likes);
  const comments = finiteOrUndef(input.comments);
  const shares = finiteOrUndef(input.shares);
  const awtSec = finiteOrUndef(input.awtSec);
  const completionRate = finiteOrUndef(input.completionRate);
  const hasAny = [views, likes, comments, shares, awtSec, completionRate].some((v) => v != null);
  if (!hasAny) return notConnected("Manual entry empty");
  return {
    connected: true,
    status: input.demo ? "DEMO" : "CONNECTED",
    source: input.demo ? "demo" : "manual_entry",
    format: "platform",
    views,
    likes,
    comments,
    shares,
    awtSec,
    completionRate,
    metricProvenance: platformProvenance({ views, likes, comments, shares, awtSec, completionRate }),
    importedAt: new Date().toISOString(),
    note: input.demo ? "DEMO manual entry" : "User-entered performance metrics (REAL_METRIC) — not scraped",
  };
}

/** Score 0–100 only when real platform metrics exist; else null. E2E job CSV alone → null. */
export function realPerformanceScore(m: PerformanceMetrics): number | null {
  if (!m.connected || m.status === "NOT_CONNECTED") return null;
  if (m.format === "e2e_job_metrics") return null;
  // Simple honest composite from available fields — not a predictor
  let parts = 0;
  let n = 0;
  if (typeof m.completionRate === "number" && Number.isFinite(m.completionRate)) {
    parts += Math.max(0, Math.min(100, m.completionRate <= 1 ? m.completionRate * 100 : m.completionRate));
    n++;
  }
  if (typeof m.awtSec === "number" && Number.isFinite(m.awtSec) && m.awtSec > 0) {
    parts += Math.max(0, Math.min(100, (m.awtSec / 30) * 100));
    n++;
  }
  if (
    typeof m.views === "number" &&
    Number.isFinite(m.views) &&
    typeof m.likes === "number" &&
    Number.isFinite(m.likes) &&
    m.views > 0
  ) {
    parts += Math.max(0, Math.min(100, (m.likes / m.views) * 1000)); // engagement ratio scaled
    n++;
  }
  if (n === 0) return null;
  return Math.round(parts / n);
}

export function summarizeProvenance(m: PerformanceMetrics): {
  REAL_METRIC: string[];
  HEURISTIC: string[];
  ABSENT: string[];
} {
  const out = { REAL_METRIC: [] as string[], HEURISTIC: [] as string[], ABSENT: [] as string[] };
  if (m.metricProvenance) {
    for (const [k, v] of Object.entries(m.metricProvenance)) {
      out[v].push(`platform.${k}`);
    }
  }
  for (const row of m.jobMetrics || []) {
    for (const [k, v] of Object.entries(row.fieldProvenance)) {
      out[v].push(`${row.jobId}.${k}`);
    }
  }
  return out;
}
