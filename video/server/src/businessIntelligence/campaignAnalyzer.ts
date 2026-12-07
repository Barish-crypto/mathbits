/**
 * CampaignAnalyzer — M27 campaign index rollups; engagement only when MEASURED.
 */
import {
  businessIntelligenceDataLayer,
  labeled,
  unavailableNull,
} from "./businessIntelligenceDataLayer.js";
import { videoPerformanceAnalyzer } from "./videoPerformanceAnalyzer.js";
import type { BiEngagementCounters, CampaignBiReport } from "./types.js";
import { REVENUE_NOT_CONNECTED_MESSAGE } from "./types.js";

function mergeEngagement(jobIds: string[]): BiEngagementCounters {
  if (!jobIds.length) {
    return {
      views: labeled(null, "UNAVAILABLE", "Campaign has no linked jobs"),
      likes: labeled(null, "UNAVAILABLE", "Campaign has no linked jobs"),
      comments: labeled(null, "UNAVAILABLE", "Campaign has no linked jobs"),
      shares: labeled(null, "UNAVAILABLE", "Campaign has no linked jobs"),
    };
  }
  let views = 0;
  let likes = 0;
  let comments = 0;
  let shares = 0;
  let measured = 0;
  for (const id of jobIds) {
    const rep = videoPerformanceAnalyzer.analyzeJob(id);
    if (rep.connection !== "CONNECTED") continue;
    if (rep.engagement.views.value === null) continue;
    measured += 1;
    views += rep.engagement.views.value;
    likes += rep.engagement.likes.value ?? 0;
    comments += rep.engagement.comments.value ?? 0;
    shares += rep.engagement.shares.value ?? 0;
  }
  if (measured === 0) {
    return {
      views: labeled(null, "INSUFFICIENT_EVIDENCE", "Linked jobs lack verified analytics snapshots"),
      likes: labeled(null, "INSUFFICIENT_EVIDENCE", "Linked jobs lack verified analytics snapshots"),
      comments: labeled(null, "INSUFFICIENT_EVIDENCE", "Linked jobs lack verified analytics snapshots"),
      shares: labeled(null, "INSUFFICIENT_EVIDENCE", "Linked jobs lack verified analytics snapshots"),
    };
  }
  return {
    views: labeled(views, "DERIVED", `Sum of ${measured} MEASURED job snapshots`, ["campaign", "analytics_snapshots"]),
    likes: labeled(likes, "DERIVED", `Sum of ${measured} MEASURED job snapshots`, ["campaign", "analytics_snapshots"]),
    comments: labeled(comments, "DERIVED", `Sum of ${measured} MEASURED job snapshots`, [
      "campaign",
      "analytics_snapshots",
    ]),
    shares: labeled(shares, "DERIVED", `Sum of ${measured} MEASURED job snapshots`, [
      "campaign",
      "analytics_snapshots",
    ]),
  };
}

export class CampaignAnalyzer {
  analyze(campaignId: string): CampaignBiReport | null {
    const camp = businessIntelligenceDataLayer.loadCampaign(campaignId);
    if (!camp) return null;
    return {
      campaignId: camp.id,
      title: camp.title,
      projectCount: labeled(camp.projectIds.length, "MEASURED", "M27 campaign.projectIds", [
        "creator_studio",
        camp.id,
      ]),
      linkedJobCount: labeled(camp.jobIds.length, "MEASURED", "M27 campaign.jobIds", [
        "creator_studio",
        camp.id,
      ]),
      strategyPackageCount: labeled(
        camp.strategyPackageIds.length,
        "MEASURED",
        "M27 campaign.strategyPackageIds",
        ["creator_studio", camp.id]
      ),
      engagement: mergeEngagement(camp.jobIds),
      revenueUsd: unavailableNull(REVENUE_NOT_CONNECTED_MESSAGE, ["revenue"]),
      honestyNote: "Campaign rollup from M27 index; revenue UNAVAILABLE; no demographics invented",
      fabricatedMetrics: false,
    };
  }

  analyzeAll(limit = 20): CampaignBiReport[] {
    return businessIntelligenceDataLayer
      .campaigns(limit)
      .map((c) => this.analyze(c.id))
      .filter((x): x is CampaignBiReport => Boolean(x));
  }
}

export const campaignAnalyzer = new CampaignAnalyzer();
