/**
 * SeriesAnalyzer — M27 series episode rollups; engagement only when MEASURED.
 */
import {
  businessIntelligenceDataLayer,
  labeled,
  unavailableNull,
} from "./businessIntelligenceDataLayer.js";
import { videoPerformanceAnalyzer } from "./videoPerformanceAnalyzer.js";
import type { BiEngagementCounters, SeriesBiReport } from "./types.js";
import { REVENUE_NOT_CONNECTED_MESSAGE } from "./types.js";

function mergeEngagement(jobIds: string[]): BiEngagementCounters {
  if (!jobIds.length) {
    return {
      views: labeled(null, "UNAVAILABLE", "Series has no linked episode jobs"),
      likes: labeled(null, "UNAVAILABLE", "Series has no linked episode jobs"),
      comments: labeled(null, "UNAVAILABLE", "Series has no linked episode jobs"),
      shares: labeled(null, "UNAVAILABLE", "Series has no linked episode jobs"),
    };
  }
  let views = 0;
  let likes = 0;
  let comments = 0;
  let shares = 0;
  let measured = 0;
  for (const id of jobIds) {
    const rep = videoPerformanceAnalyzer.analyzeJob(id);
    if (rep.connection !== "CONNECTED" || rep.engagement.views.value === null) continue;
    measured += 1;
    views += rep.engagement.views.value;
    likes += rep.engagement.likes.value ?? 0;
    comments += rep.engagement.comments.value ?? 0;
    shares += rep.engagement.shares.value ?? 0;
  }
  if (measured === 0) {
    return {
      views: labeled(null, "INSUFFICIENT_EVIDENCE", "Episode jobs lack verified analytics"),
      likes: labeled(null, "INSUFFICIENT_EVIDENCE", "Episode jobs lack verified analytics"),
      comments: labeled(null, "INSUFFICIENT_EVIDENCE", "Episode jobs lack verified analytics"),
      shares: labeled(null, "INSUFFICIENT_EVIDENCE", "Episode jobs lack verified analytics"),
    };
  }
  return {
    views: labeled(views, "DERIVED", `Sum of ${measured} MEASURED episode snapshots`, ["series"]),
    likes: labeled(likes, "DERIVED", `Sum of ${measured} MEASURED episode snapshots`, ["series"]),
    comments: labeled(comments, "DERIVED", `Sum of ${measured} MEASURED episode snapshots`, ["series"]),
    shares: labeled(shares, "DERIVED", `Sum of ${measured} MEASURED episode snapshots`, ["series"]),
  };
}

export class SeriesAnalyzer {
  analyze(seriesId: string): SeriesBiReport | null {
    const series = businessIntelligenceDataLayer.loadSeries(seriesId);
    if (!series) return null;
    const jobIds = series.episodes.map((e) => e.jobId).filter((x): x is string => Boolean(x));
    return {
      seriesId: series.id,
      title: series.title,
      episodeCount: labeled(series.episodes.length, "MEASURED", "M27 series.episodes", [
        "creator_studio",
        series.id,
      ]),
      linkedJobCount: labeled(jobIds.length, "MEASURED", "Episode jobId refs", [
        "creator_studio",
        series.id,
      ]),
      engagement: mergeEngagement(jobIds),
      revenueUsd: unavailableNull(REVENUE_NOT_CONNECTED_MESSAGE, ["revenue"]),
      honestyNote: "Series rollup from M27 index; revenue UNAVAILABLE",
      fabricatedMetrics: false,
    };
  }

  analyzeAll(limit = 20): SeriesBiReport[] {
    return businessIntelligenceDataLayer
      .series(limit)
      .map((s) => this.analyze(s.id))
      .filter((x): x is SeriesBiReport => Boolean(x));
  }
}

export const seriesAnalyzer = new SeriesAnalyzer();
