/**
 * AudienceLearning — honest audience/TikTok analytics.
 * Default NOT_CONNECTED; never fabricate views/engagement.
 */
import { randomUUID } from "node:crypto";
import type { AudienceLearningReport, EvidenceRef, LearningLesson } from "./types.js";

export class AudienceLearningEngine {
  learn(input: {
    importedMetrics?: {
      views?: number;
      likes?: number;
      comments?: number;
      shares?: number;
      completionRate?: number | null;
      source?: string;
    } | null;
    nicheHints?: string[];
  }): AudienceLearningReport {
    const now = new Date().toISOString();
    const hasReal =
      !!input.importedMetrics &&
      typeof input.importedMetrics.views === "number" &&
      Number.isFinite(input.importedMetrics.views);

    if (!hasReal) {
      return {
        connectionStatus: "NOT_CONNECTED",
        patterns: [
          {
            id: `al-${randomUUID().slice(0, 8)}`,
            domain: "audience",
            lesson:
              "TikTok/platform analytics NOT_CONNECTED — import real metrics before audience optimization claims.",
            evidence: [
              {
                source: "audience_learning",
                detail: "status=NOT_CONNECTED",
                status: "UNAVAILABLE",
                at: now,
              },
            ],
            confidence: 1,
            createdAt: now,
            reviewStatus: "unreviewed",
            appliesTo: ["growth_metadata"],
          },
        ],
        engagementMetrics: null,
        predictedViews: null,
        predictedEngagement: null,
        honestyNote:
          "Audience learning never invents views/likes/watch-time. TikTok analytics stay NOT_CONNECTED without real imports.",
        tikTokAnalytics: "NOT_CONNECTED",
      };
    }

    const m = input.importedMetrics!;
    const evidence: EvidenceRef[] = [
      {
        source: m.source || "imported_metrics",
        detail: `views=${m.views};likes=${m.likes ?? 0};comments=${m.comments ?? 0};shares=${m.shares ?? 0}`,
        status: "VERIFIED",
        at: now,
      },
    ];

    const patterns: LearningLesson[] = [
      {
        id: `al-${randomUUID().slice(0, 8)}`,
        domain: "audience",
        lesson:
          typeof m.completionRate === "number" && m.completionRate < 0.35
            ? "Imported completion is low — test tighter hook + earlier payoff (evidence from import only)."
            : "Imported metrics present — use RECOMMEND mode for growth metadata only; no auto-publish.",
        evidence,
        confidence: 0.65,
        createdAt: now,
        reviewStatus: "unreviewed",
        appliesTo: ["growth_metadata", "hook"],
      },
    ];

    for (const hint of input.nicheHints || []) {
      patterns.push({
        id: `al-${randomUUID().slice(0, 8)}`,
        domain: "audience",
        lesson: `Niche hint (editorial, not platform scrape): ${hint}`,
        evidence: [
          {
            source: "niche_hint",
            detail: hint,
            status: "HYPOTHESIS",
            at: now,
          },
        ],
        confidence: 0.4,
        createdAt: now,
        reviewStatus: "unreviewed",
        appliesTo: ["strategy"],
      });
    }

    return {
      connectionStatus: "CONNECTED",
      patterns,
      engagementMetrics: null,
      predictedViews: null,
      predictedEngagement: null,
      honestyNote:
        "Metrics are imported counters only — no predicted views/engagement; no fabricated TikTok scrape.",
      tikTokAnalytics: "IMPORTED",
    };
  }
}
