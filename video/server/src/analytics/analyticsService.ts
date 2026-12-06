import { getDb } from "../db/index.js";
import { randomUUID } from "node:crypto";
import { buildRecommendations } from "../analysis/feedback.js";
import { notConnected } from "../analysis/performance.js";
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
    this.db.prepare(
      "INSERT INTO analytics_snapshots (id, published_post_id, views, likes, comments, shares) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(id, publishedPostId, views, likes, comments, shares);

    return {
      id,
      publishedPostId,
      views,
      likes,
      comments,
      shares,
      capturedAt: new Date().toISOString(),
    };
  }

  async getMetricsForPost(publishedPostId: string): Promise<AnalyticsSnapshot[]> {
    const stmt = this.db.prepare("SELECT * FROM analytics_snapshots WHERE published_post_id = ? ORDER BY captured_at DESC");
    return stmt.all(publishedPostId) as unknown as AnalyticsSnapshot[];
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
          views: row.views,
          likes: row.likes,
          comments: row.comments,
          shares: row.shares,
          importedAt: row.captured_at,
          note: "From analytics_snapshots for this video job",
        };
      }
    }

    const recs: AnalysisRecommendation[] = buildRecommendations({
      modules: [],
      scores: emptyScores,
      performance,
      failures: [],
    });

    return recs.map((r) => ({
      kind: "RECOMMEND" as const,
      type: r.source,
      message: r.message,
      impact: r.impact,
      evidence: r.evidence,
      confidence: r.confidence,
      source: r.source,
    }));
  }
}
