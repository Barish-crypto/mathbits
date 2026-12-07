/**
 * M28 Analytics ingestion — honest only.
 * Never fabricate views/likes. NOT_CONNECTED when no verified published post + snapshot.
 */
import { AnalyticsService } from "../analytics/analyticsService.js";
import { platformCapabilityRegistry } from "./platformCapabilityRegistry.js";
import type { DistributionPlatformId, HonestAnalyticsSnapshot } from "./types.js";

export class DistributionAnalyticsIngestion {
  constructor(private analytics = new AnalyticsService()) {}

  /**
   * Ingest only caller-supplied verified counters (e.g. from existing DB snapshot).
   * Does not scrape remote platforms.
   */
  async ingestVerified(input: {
    publishedPostId: string;
    views: number;
    likes: number;
    comments: number;
    shares: number;
  }) {
    return this.analytics.captureMetrics(
      input.publishedPostId,
      input.views,
      input.likes,
      input.comments,
      input.shares
    );
  }

  snapshotForPlatform(platform: DistributionPlatformId): HonestAnalyticsSnapshot {
    const cap = platformCapabilityRegistry.get(platform);
    const connection = cap?.analytics || "NOT_CONNECTED";
    return {
      platform,
      connection,
      views: null,
      likes: null,
      comments: null,
      shares: null,
      note:
        connection === "NOT_CONNECTED"
          ? "No verified published post / analytics snapshot — counters intentionally null"
          : "Remote analytics not scraped this session — counters null until verified ingestion",
      fabricatedMetrics: false,
      scrapedRemote: false,
    };
  }

  listHonest(platforms?: DistributionPlatformId[]): HonestAnalyticsSnapshot[] {
    const list =
      platforms?.length
        ? platforms
        : (platformCapabilityRegistry.list().map((p) => p.platform) as DistributionPlatformId[]);
    return list.map((p) => this.snapshotForPlatform(p));
  }

  async recommendationsForJob(videoJobId: string) {
    // Reuse AnalyticsService — evidence-based / empty when disconnected.
    return this.analytics.generateGrowthRecommendations(videoJobId);
  }
}

export const distributionAnalyticsIngestion = new DistributionAnalyticsIngestion();
