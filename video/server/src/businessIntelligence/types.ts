/**
 * M29 AI Video Business Intelligence & Revenue Optimization — shared types.
 * No fabricated metrics/revenue/demographics. Missing ≠ zero. $0. Exactly 9 pipeline agents.
 */

export const BI_ENGINE_VERSION = "business-intelligence-1.0.0";
export const BI_PACKAGE_VERSION = "1.0";

/** M29 provenance vocabulary — required on every metric claim. */
export type BiProvenance =
  | "MEASURED"
  | "USER_PROVIDED"
  | "DERIVED"
  | "ESTIMATED"
  | "UNAVAILABLE"
  | "INSUFFICIENT_EVIDENCE";

export const REVENUE_NOT_CONNECTED_MESSAGE = "REVENUE DATA NOT CONNECTED" as const;

export interface LabeledValue<T> {
  value: T;
  provenance: BiProvenance;
  note?: string;
  sources?: string[];
}

export interface BiJobStats {
  total: LabeledValue<number>;
  completed: LabeledValue<number>;
  failed: LabeledValue<number>;
  inProgress: LabeledValue<number>;
}

export interface BiEngagementCounters {
  views: LabeledValue<number | null>;
  likes: LabeledValue<number | null>;
  comments: LabeledValue<number | null>;
  shares: LabeledValue<number | null>;
}

export interface VideoPerformanceReport {
  id: string;
  videoJobId?: string;
  publishedPostId?: string;
  engagement: BiEngagementCounters;
  connection: "CONNECTED" | "NOT_CONNECTED";
  honestyNote: string;
  fabricatedMetrics: false;
  fixture?: boolean;
  createdAt: string;
}

export interface ContentStrategyBiSummary {
  packageId: string | null;
  topic: string | null;
  depth: string | null;
  ideaCount: LabeledValue<number | null>;
  predictedViews: null;
  predictedEngagement: null;
  status: BiProvenance;
  honestyNote: string;
  sources: string[];
}

export interface CampaignBiReport {
  campaignId: string;
  title: string;
  projectCount: LabeledValue<number>;
  linkedJobCount: LabeledValue<number>;
  strategyPackageCount: LabeledValue<number>;
  engagement: BiEngagementCounters;
  revenueUsd: LabeledValue<null>;
  honestyNote: string;
  fabricatedMetrics: false;
}

export interface SeriesBiReport {
  seriesId: string;
  title: string;
  episodeCount: LabeledValue<number>;
  linkedJobCount: LabeledValue<number>;
  engagement: BiEngagementCounters;
  revenueUsd: LabeledValue<null>;
  honestyNote: string;
  fabricatedMetrics: false;
}

export interface ProductionEfficiencyReport {
  reportCount: LabeledValue<number>;
  passedCount: LabeledValue<number>;
  failedCount: LabeledValue<number>;
  qaPassRate: LabeledValue<number | null>;
  avgScore: LabeledValue<number | null>;
  spendCents: 0;
  honestyNote: string;
  fabricatedMetrics: false;
  sources: string[];
}

export interface RevenueIntelligenceReport {
  connected: false;
  message: typeof REVENUE_NOT_CONNECTED_MESSAGE;
  revenueUsd: LabeledValue<null>;
  adsRevenueUsd: LabeledValue<null>;
  affiliateRevenueUsd: LabeledValue<null>;
  rpm: LabeledValue<null>;
  cpm: LabeledValue<null>;
  forecastNext30dUsd: LabeledValue<null>;
  fabricatedForecast: false;
  spendCents: 0;
  honestyNote: string;
}

export interface CreativeExperimentBiSummary {
  experimentId: string;
  name: string;
  variantCount: number;
  significance: string;
  metricsSource: string;
  fabricatedResults: false;
  provenance: BiProvenance;
  honestyNote: string;
}

export interface BusinessAdviceItem {
  kind: "RECOMMEND";
  code: string;
  message: string;
  impact: "high" | "medium" | "low";
  confidence: number;
  evidence: Array<{ source: string; provenance: BiProvenance; detail: string }>;
  autoAds: false;
  autoPublish: false;
}

export interface BusinessAdvisorReport {
  items: BusinessAdviceItem[];
  revenueMessage: typeof REVENUE_NOT_CONNECTED_MESSAGE;
  fabricatedMetrics: false;
  spendCents: 0;
  honestyNote: string;
}

export interface M25FeedbackLoopResult {
  learningPackageId: string | null;
  mode: "OBSERVE" | "RECOMMEND";
  modelWeightTraining: false;
  forwardedDomains: string[];
  honestyNote: string;
  spendCents: 0;
}

export interface BiWorkspaceSnapshot {
  milestone: "M29";
  engineVersion: typeof BI_ENGINE_VERSION;
  jobStats: BiJobStats;
  videoPerformance: VideoPerformanceReport[];
  strategy: ContentStrategyBiSummary;
  campaigns: CampaignBiReport[];
  series: SeriesBiReport[];
  productionEfficiency: ProductionEfficiencyReport;
  revenue: RevenueIntelligenceReport;
  experiments: CreativeExperimentBiSummary[];
  advisor: BusinessAdvisorReport;
  freeProduceEntry: "/create";
  doesNotCompeteWithFreeProduce: true;
  agentCount: number;
  fabricatedMetrics: false;
  spendCents: 0;
  autoAds: false;
  autoPublish: false;
}

export interface BiPackage {
  id: string;
  createdAt: string;
  updatedAt: string;
  topic?: string;
  workspace: BiWorkspaceSnapshot;
  m25Feedback?: M25FeedbackLoopResult;
  fabricatedMetrics: false;
  spendCents: 0;
  fixture?: boolean;
}
