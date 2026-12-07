/**
 * VideoPerformanceAnalyzer — honest engagement; Missing ≠ zero.
 */
import { randomUUID } from "node:crypto";
import {
  businessIntelligenceDataLayer,
  labeled,
  unavailableNull,
} from "./businessIntelligenceDataLayer.js";
import type { BiEngagementCounters, BiProvenance, VideoPerformanceReport } from "./types.js";

function emptyEngagement(note: string, provenance: BiProvenance = "UNAVAILABLE"): BiEngagementCounters {
  return {
    views: labeled(null, provenance, note),
    likes: labeled(null, provenance, note),
    comments: labeled(null, provenance, note),
    shares: labeled(null, provenance, note),
  };
}

export class VideoPerformanceAnalyzer {
  analyzeJob(videoJobId?: string): VideoPerformanceReport {
    const now = new Date().toISOString();
    if (!videoJobId) {
      return {
        id: `vperf-${randomUUID().slice(0, 8)}`,
        engagement: emptyEngagement("No videoJobId — platform engagement UNAVAILABLE"),
        connection: "NOT_CONNECTED",
        honestyNote: "Cannot bind analytics without videoJobId",
        fabricatedMetrics: false,
        createdAt: now,
      };
    }
    const snap = businessIntelligenceDataLayer.latestAnalyticsSnapshotForJob(videoJobId);
    if (!snap) {
      return {
        id: `vperf-${randomUUID().slice(0, 8)}`,
        videoJobId,
        engagement: emptyEngagement(
          "No verified analytics_snapshots for this job — NOT_CONNECTED (Missing ≠ zero)"
        ),
        connection: "NOT_CONNECTED",
        honestyNote:
          "Reuse AnalyticsService path only when published_posts + snapshots exist; never invent views",
        fabricatedMetrics: false,
        createdAt: now,
      };
    }
    return {
      id: `vperf-${randomUUID().slice(0, 8)}`,
      videoJobId,
      publishedPostId: snap.publishedPostId,
      engagement: {
        views: labeled(snap.views, "MEASURED", "analytics_snapshots.views", [
          "analytics_snapshots",
          snap.publishedPostId,
        ]),
        likes: labeled(snap.likes, "MEASURED", "analytics_snapshots.likes", [
          "analytics_snapshots",
          snap.publishedPostId,
        ]),
        comments: labeled(snap.comments, "MEASURED", "analytics_snapshots.comments", [
          "analytics_snapshots",
          snap.publishedPostId,
        ]),
        shares: labeled(snap.shares, "MEASURED", "analytics_snapshots.shares", [
          "analytics_snapshots",
          snap.publishedPostId,
        ]),
      },
      connection: "CONNECTED",
      honestyNote: "MEASURED from local analytics_snapshots joined to published_posts",
      fabricatedMetrics: false,
      createdAt: snap.capturedAt || now,
    };
  }

  /** Test-only path: fixture must already carry provenance labels. */
  fromLabeledFixture(input: {
    videoJobId?: string;
    views: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
    provenance: BiProvenance;
    note?: string;
  }): VideoPerformanceReport {
    const note = input.note || "Labeled test fixture — not a live platform scrape";
    const field = (v: number | null) =>
      v === null
        ? labeled(null, input.provenance === "MEASURED" ? "UNAVAILABLE" : input.provenance, note, [
            "fixture",
          ])
        : labeled(v, input.provenance, note, ["fixture"]);
    return {
      id: `vperf-fix-${randomUUID().slice(0, 8)}`,
      videoJobId: input.videoJobId,
      engagement: {
        views: field(input.views),
        likes: field(input.likes),
        comments: field(input.comments),
        shares: field(input.shares),
      },
      connection: input.provenance === "MEASURED" && input.views !== null ? "CONNECTED" : "NOT_CONNECTED",
      honestyNote: note,
      fabricatedMetrics: false,
      fixture: true,
      createdAt: new Date().toISOString(),
    };
  }

  distributionNullSummary(): BiEngagementCounters {
    const snaps = businessIntelligenceDataLayer.distributionHonestSnapshots();
    const anyConnected = snaps.some((s) => s.connection === "CONNECTED" && s.views !== null);
    if (!anyConnected) {
      return emptyEngagement("M28 distribution analytics: null counters / NOT_CONNECTED");
    }
    // Should not invent aggregates; if somehow connected with values, still require MEASURED per field.
    const first = snaps.find((s) => s.views !== null);
    if (!first) return emptyEngagement("Connected label without counters — INSUFFICIENT_EVIDENCE", "INSUFFICIENT_EVIDENCE");
    return {
      views: labeled(first.views, "MEASURED", "distribution honest snapshot", ["distribution"]),
      likes: labeled(first.likes, "MEASURED", "distribution honest snapshot", ["distribution"]),
      comments: labeled(first.comments, "MEASURED", "distribution honest snapshot", ["distribution"]),
      shares: labeled(first.shares, "MEASURED", "distribution honest snapshot", ["distribution"]),
    };
  }
}

export const videoPerformanceAnalyzer = new VideoPerformanceAnalyzer();

/** Re-export helper for analyzers that need a null revenue placeholder. */
export { unavailableNull };
