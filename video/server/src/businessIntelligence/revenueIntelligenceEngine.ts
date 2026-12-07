/**
 * RevenueIntelligenceEngine — honest disconnect; no fictional forecasts.
 */
import { unavailableNull } from "./businessIntelligenceDataLayer.js";
import { REVENUE_NOT_CONNECTED_MESSAGE, type RevenueIntelligenceReport } from "./types.js";

export class RevenueIntelligenceEngine {
  snapshot(): RevenueIntelligenceReport {
    return {
      connected: false,
      message: REVENUE_NOT_CONNECTED_MESSAGE,
      revenueUsd: unavailableNull(REVENUE_NOT_CONNECTED_MESSAGE, ["revenue"]),
      adsRevenueUsd: unavailableNull(REVENUE_NOT_CONNECTED_MESSAGE, ["ads"]),
      affiliateRevenueUsd: unavailableNull(REVENUE_NOT_CONNECTED_MESSAGE, ["affiliate"]),
      rpm: unavailableNull(REVENUE_NOT_CONNECTED_MESSAGE, ["rpm"]),
      cpm: unavailableNull(REVENUE_NOT_CONNECTED_MESSAGE, ["cpm"]),
      forecastNext30dUsd: unavailableNull(
        "No verified revenue feed — forecasts forbidden (not ESTIMATED)",
        ["forecast"]
      ),
      fabricatedForecast: false,
      spendCents: 0,
      honestyNote:
        "No ads/payout/affiliate connector on this host. Missing ≠ $0 revenue. Auto ads disabled.",
    };
  }
}

export const revenueIntelligenceEngine = new RevenueIntelligenceEngine();
