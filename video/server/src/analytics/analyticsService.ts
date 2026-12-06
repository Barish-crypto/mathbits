import { getDb } from "../db/index.js";
import { randomUUID } from "node:crypto";
import { buildRecommendations } from "../analysis/feedback.js";
import { loadDefaultE2eJobMetrics, notConnected } from "../analysis/performance.js";
import type { AnalysisRecommendation, SeparateScores } from "../analysis/types.js";
import { SCORE_DISCLAIMER } from "../analysis/types.js";

export interface AnalyticsSnapshot {
  id: string;
  publishedPostId: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  capturedAt: string;
}

/** Platform counters — NaN/Infinity/negative → 0 (never store non-finite REAL_METRIC). */
export function coerceAnalyticsCount(raw: unknown): number {
  return typeof raw === "number" && Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 0;
}

export interface GrowthRecommendationDto {
  kind: "RECOMMEND";
  type: string;
  message: string;
  impact: "high" | "medium" | "low";
  evidence: string[];
  confidence: number;
  source: string;
}

export class AnalyticsService {
  private db = getDb();

  constructor(dbPath?: string) {
    if (dbPath) {
      this.db = getDb(dbPath);
    }
  }

  async captureMetrics(publishedPostId: string, views: number, likes: number, comments: number, shares: number): Promise<AnalyticsSnapshot> {
    const id = randomUUID();
    const v = coerceAnalyticsCount(views);
    const l = coerceAnalyticsCount(likes);
    const c = coerceAnalyticsCount(comments);
    const s = coerceAnalyticsCount(shares);
    this.db.prepare(
      "INSERT INTO analytics_snapshots (id, published_post_id, views, likes, comments, shares) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(id, publishedPostId, v, l, c, s);

    return {
      id,
      publishedPostId,
      views: v,
      likes: l,
      comments: c,
      shares: s,
      capturedAt: new Date().toISOString(),
    };
  }

  async getMetricsForPost(publishedPostId: string): Promise<AnalyticsSnapshot[]> {
    const stmt = this.db.prepare("SELECT * FROM analytics_snapshots WHERE published_post_id = ? ORDER BY captured_at DESC");
    const rows = stmt.all(publishedPostId) as Array<{
      id: string;
      published_post_id: string;
      views: number;
      likes: number;
      comments: number;
      shares: number;
      captured_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      publishedPostId: r.published_post_id,
      views: coerceAnalyticsCount(r.views),
      likes: coerceAnalyticsCount(r.likes),
      comments: coerceAnalyticsCount(r.comments),
      shares: coerceAnalyticsCount(r.shares),
      capturedAt: r.captured_at,
    }));
  }

  /**
   * Evidence-based RECOMMEND-only. Never invent retention % or AI insights without data.
   */
  async generateGrowthRecommendations(videoJobId: string): Promise<GrowthRecommendationDto[]> {
    const emptyScores: SeparateScores = {
      technical: null,
      editorial: null,
      fact: null,
      heuristicRetention: null,
      realPerformance: null,
      disclaimer: SCORE_DISCLAIMER,
    };

    let performance = notConnected(
      videoJobId
        ? `No linked performance metrics for videoJobId=${videoJobId}`
        : "No videoJobId — cannot bind snapshots"
    );

    if (videoJobId) {
      const row = this.db
        .prepare(
          `SELECT a.views, a.likes, a.comments, a.shares, a.captured_at
           FROM analytics_snapshots a
           JOIN published_posts pp ON pp.id = a.published_post_id
           JOIN publishing_jobs pj ON pj.id = pp.publishing_job_id
           WHERE pj.video_job_id = ?
           ORDER BY a.captured_at DESC LIMIT 1`
        )
        .get(videoJobId) as
        | { views: number; likes: number; comments: number; shares: number; captured_at: string }
        | undefined;

      if (row) {
        performance = {
          connected: true,
          status: "CONNECTED",
          source: "db_snapshot",
          format: "platform",
          views: coerceAnalyticsCount(row.views),
          likes: coerceAnalyticsCount(row.likes),
          comments: coerceAnalyticsCount(row.comments),
          shares: coerceAnalyticsCount(row.shares),
          metricProvenance: {
            views: "REAL_METRIC",
            likes: "REAL_METRIC",
            comments: "REAL_METRIC",
            shares: "REAL_METRIC",
            awtSec: "ABSENT",
            completionRate: "ABSENT",
          },
          importedAt: row.captured_at,
          note: "From analytics_snapshots for this video job — not a live TikTok scrape",
        };
      } else {
        // Growth path: attach seeded e2e job metrics when present (pipeline REAL_METRIC/HEURISTIC)
        const e2e = loadDefaultE2eJobMetrics({ jobId: videoJobId });
        if (e2e.jobMetrics?.length) {
          performance = e2e;
        }
      }
    }

    const recs: AnalysisRecommendation[] = buildRecommendations({
      modules: [],
      scores: emptyScores,
      performance,
      failures: [],
    });

    const mapped = recs.map((r) => ({
      kind: "RECOMMEND" as const,
      type: r.source,
      message: r.message,
      impact: r.impact,
      evidence: r.evidence,
      confidence:
        typeof r.confidence === "number" && Number.isFinite(r.confidence) ? r.confidence : 0,
      source: r.source,
    }));

    // Extra growth note from e2e REAL_METRIC duration when platform still NOT_CONNECTED
    const jobRow = performance.jobMetrics?.[0];
    if (jobRow && performance.format === "e2e_job_metrics") {
      const evidence = [
        `jobId=${jobRow.jobId}`,
        `provenance=REAL_METRIC|HEURISTIC`,
        "scrapedTikTok=false",
      ];
      if (typeof jobRow.ffprobeDurationSec === "number" && Number.isFinite(jobRow.ffprobeDurationSec)) {
        evidence.push(`ffprobe_duration_sec=${jobRow.ffprobeDurationSec}[REAL_METRIC]`);
      }
      if (typeof jobRow.voiceDurationSec === "number" && Number.isFinite(jobRow.voiceDurationSec)) {
        evidence.push(`voice_duration_sec=${jobRow.voiceDurationSec}[REAL_METRIC]`);
      }
      if (jobRow.firstDivergenceStage) {
        evidence.push(`first_divergence_stage=${jobRow.firstDivergenceStage}[HEURISTIC]`);
      }
      if (typeof jobRow.qualityScore === "number" && Number.isFinite(jobRow.qualityScore)) {
        evidence.push(`quality_score=${jobRow.qualityScore}[REAL_METRIC]`);
      }
      mapped.push({
        kind: "RECOMMEND",
        type: "e2e_job_metrics",
        message: jobRow.firstDivergenceStage
          ? `Pipeline duration divergence at stage "${jobRow.firstDivergenceStage}" (HEURISTIC label on REAL_METRIC durations). Platform views still NOT_CONNECTED — import platform CSV, do not scrape TikTok.`
          : "E2E job metrics imported with REAL_METRIC fields; platform engagement still NOT_CONNECTED — no TikTok scrape.",
        impact: jobRow.firstDivergenceStage ? "medium" : "low",
        evidence,
        confidence: 0.85,
        source: "e2e_job_metrics_csv",
      });
    }

    return mapped;
  }
}
