/**
 * BusinessIntelligenceDataLayer — unified reads with provenance.
 * Reuses DB / M20 / M22 / M25 / M27 / M28 — does not duplicate analytics engines.
 */
import { getDb } from "../db/index.js";
import { listReports as listQaReports, loadReport as loadQaReport } from "../productionQa/store.js";
import { listPackages as listStrategyPackages, loadPackage as loadStrategyPackage } from "../strategy/store.js";
import { listLearningExperiments } from "../learning/experiments.js";
import {
  listCampaigns,
  listSeries,
  loadCampaign,
  loadSeries,
} from "../creatorStudio/store.js";
import { distributionAnalyticsIngestion } from "../distribution/analyticsIngestion.js";
import type { BiJobStats, BiProvenance, LabeledValue } from "./types.js";

export function labeled<T>(
  value: T,
  provenance: BiProvenance,
  note?: string,
  sources?: string[]
): LabeledValue<T> {
  return { value, provenance, note, sources };
}

export function unavailableNull(note: string, sources?: string[]): LabeledValue<null> {
  return labeled(null, "UNAVAILABLE", note, sources);
}

export class BusinessIntelligenceDataLayer {
  jobStats(): BiJobStats {
    try {
      const db = getDb();
      const total = (
        db.prepare("SELECT COUNT(*) AS n FROM video_jobs").get() as { n: number } | undefined
      )?.n;
      const completed = (
        db
          .prepare(
            "SELECT COUNT(*) AS n FROM video_jobs WHERE lower(status) IN ('completed','complete','done','success')"
          )
          .get() as { n: number } | undefined
      )?.n;
      const failed = (
        db
          .prepare(
            "SELECT COUNT(*) AS n FROM video_jobs WHERE lower(status) IN ('failed','error','cancelled','canceled')"
          )
          .get() as { n: number } | undefined
      )?.n;
      const inProgress = (
        db
          .prepare(
            "SELECT COUNT(*) AS n FROM video_jobs WHERE lower(status) IN ('running','in_progress','queued','pending','processing')"
          )
          .get() as { n: number } | undefined
      )?.n;
      const t = typeof total === "number" ? total : 0;
      const c = typeof completed === "number" ? completed : 0;
      const f = typeof failed === "number" ? failed : 0;
      const i = typeof inProgress === "number" ? inProgress : 0;
      return {
        total: labeled(t, "MEASURED", "Count from video_jobs", ["video_jobs"]),
        completed: labeled(c, "MEASURED", "Completed statuses from video_jobs", ["video_jobs"]),
        failed: labeled(f, "MEASURED", "Failed statuses from video_jobs", ["video_jobs"]),
        inProgress: labeled(i, "MEASURED", "In-progress statuses from video_jobs", ["video_jobs"]),
      };
    } catch (e) {
      const note = e instanceof Error ? e.message : String(e);
      return {
        total: labeled(0, "UNAVAILABLE", `video_jobs unreadable: ${note}`),
        completed: labeled(0, "UNAVAILABLE", `video_jobs unreadable: ${note}`),
        failed: labeled(0, "UNAVAILABLE", `video_jobs unreadable: ${note}`),
        inProgress: labeled(0, "UNAVAILABLE", `video_jobs unreadable: ${note}`),
      };
    }
  }

  latestAnalyticsSnapshotForJob(videoJobId: string): {
    publishedPostId: string;
    views: number;
    likes: number;
    comments: number;
    shares: number;
    capturedAt: string;
  } | null {
    if (!videoJobId) return null;
    try {
      const db = getDb();
      const row = db
        .prepare(
          `SELECT a.published_post_id AS publishedPostId, a.views, a.likes, a.comments, a.shares, a.captured_at AS capturedAt
           FROM analytics_snapshots a
           JOIN published_posts pp ON pp.id = a.published_post_id
           JOIN publishing_jobs pj ON pj.id = pp.publishing_job_id
           WHERE pj.video_job_id = ?
           ORDER BY a.captured_at DESC LIMIT 1`
        )
        .get(videoJobId) as
        | {
            publishedPostId: string;
            views: number;
            likes: number;
            comments: number;
            shares: number;
            capturedAt: string;
          }
        | undefined;
      return row || null;
    } catch {
      return null;
    }
  }

  distributionHonestSnapshots() {
    return distributionAnalyticsIngestion.listHonest();
  }

  strategySummaries(limit = 20) {
    return listStrategyPackages(limit);
  }

  loadStrategy(id: string) {
    return loadStrategyPackage(id);
  }

  qaReportSummaries(limit = 40) {
    return listQaReports(limit);
  }

  loadQa(id: string) {
    return loadQaReport(id);
  }

  campaigns(limit = 40) {
    return listCampaigns(limit);
  }

  loadCampaign(id: string) {
    return loadCampaign(id);
  }

  series(limit = 40) {
    return listSeries(limit);
  }

  loadSeries(id: string) {
    return loadSeries(id);
  }

  learningExperiments() {
    return listLearningExperiments();
  }
}

export const businessIntelligenceDataLayer = new BusinessIntelligenceDataLayer();
