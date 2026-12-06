/**
 * Real performance metrics — NEVER invent views/AWT/completion.
 * Absent data → NOT_CONNECTED. Demo rows labeled DEMO.
 */
import fs from "node:fs";
import { getDb } from "../db/index.js";
import type { PerformanceMetrics } from "./types.js";

export function notConnected(note?: string): PerformanceMetrics {
  return {
    connected: false,
    status: "NOT_CONNECTED",
    source: "none",
    note: note || "No real performance metrics available. Import CSV or enter metrics; platform APIs not connected.",
  };
}

export function parsePerformanceCsv(csvText: string): {
  rows: Array<Record<string, string>>;
  metrics: PerformanceMetrics | null;
  error?: string;
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return { rows: [], metrics: null, error: "CSV needs header + at least one data row" };
  }
  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const rows: Array<Record<string, string>> = [];
  for (const line of lines.slice(1)) {
    const cols = line.split(",").map((c) => c.trim());
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = cols[i] ?? "";
    });
    rows.push(row);
  }
  const first = rows[0];
  const num = (k: string) => {
    const v = first[k];
    if (v === undefined || v === "") return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };
  const isDemo = String(first.demo || first.is_demo || "").toLowerCase() === "true" || first.demo === "1";
  const metrics: PerformanceMetrics = {
    connected: true,
    status: isDemo ? "DEMO" : "CONNECTED",
    source: isDemo ? "demo" : "csv_import",
    views: num("views"),
    likes: num("likes"),
    comments: num("comments"),
    shares: num("shares"),
    awtSec: num("awt") ?? num("awt_sec") ?? num("average_watch_time"),
    completionRate: num("completion") ?? num("completion_rate"),
    importedAt: new Date().toISOString(),
    note: isDemo
      ? "DEMO metrics from CSV — not live platform data."
      : "Imported from user CSV — not scraped; treat as user-entered truth.",
  };
  return { rows, metrics };
}

export function loadPerformanceFromCsvPath(filePath: string): PerformanceMetrics {
  if (!filePath || !fs.existsSync(filePath)) {
    return notConnected(`CSV not found: ${filePath || "(empty)"}`);
  }
  const text = fs.readFileSync(filePath, "utf8");
  const { metrics, error } = parsePerformanceCsv(text);
  if (!metrics) return notConnected(error || "CSV parse failed");
  return metrics;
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
    return {
      connected: true,
      status: "CONNECTED",
      source: "db_snapshot",
      views: row.views,
      likes: row.likes,
      comments: row.comments,
      shares: row.shares,
      importedAt: row.captured_at,
      note: "From analytics_snapshots (user/platform capture). AWT/completion absent unless columns exist.",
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
  const hasAny = [input.views, input.likes, input.comments, input.shares, input.awtSec, input.completionRate].some(
    (v) => typeof v === "number" && Number.isFinite(v)
  );
  if (!hasAny) return notConnected("Manual entry empty");
  return {
    connected: true,
    status: input.demo ? "DEMO" : "CONNECTED",
    source: input.demo ? "demo" : "manual_entry",
    views: input.views,
    likes: input.likes,
    comments: input.comments,
    shares: input.shares,
    awtSec: input.awtSec,
    completionRate: input.completionRate,
    importedAt: new Date().toISOString(),
    note: input.demo ? "DEMO manual entry" : "User-entered performance metrics",
  };
}

/** Score 0–100 only when real metrics exist; else null. */
export function realPerformanceScore(m: PerformanceMetrics): number | null {
  if (!m.connected || m.status === "NOT_CONNECTED") return null;
  // Simple honest composite from available fields — not a predictor
  let parts = 0;
  let n = 0;
  if (typeof m.completionRate === "number") {
    parts += Math.max(0, Math.min(100, m.completionRate <= 1 ? m.completionRate * 100 : m.completionRate));
    n++;
  }
  if (typeof m.awtSec === "number" && m.awtSec > 0) {
    parts += Math.max(0, Math.min(100, (m.awtSec / 30) * 100));
    n++;
  }
  if (typeof m.views === "number" && typeof m.likes === "number" && m.views > 0) {
    parts += Math.max(0, Math.min(100, (m.likes / m.views) * 1000)); // engagement ratio scaled
    n++;
  }
  if (n === 0) return null;
  return Math.round(parts / n);
}
