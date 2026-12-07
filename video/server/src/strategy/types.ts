/**
 * M22 Intelligent Content & Trend Strategy — shared types.
 * Never fabricate trends, views, or engagement; always label provenance.
 */

export const STRATEGY_ENGINE_VERSION = "content-strategy-1.0.0";
export const STRATEGY_PACKAGE_VERSION = "1.0";

/** Honest evidence / claim provenance for strategy outputs. */
export type EvidenceStatus =
  | "VERIFIED"
  | "PARTIALLY_VERIFIED"
  | "ESTIMATED"
  | "HYPOTHESIS"
  | "INSUFFICIENT_EVIDENCE"
  | "UNAVAILABLE";

export type ResearchDepth = "QUICK" | "STANDARD" | "DEEP";

export interface EvidenceLabeled<T> {
  value: T;
  status: EvidenceStatus;
  rationale: string;
  sources: string[];
}

export interface DiscoveredTrend {
  id: string;
  topic: string;
  angle: string;
  hookStyle: string;
  whyNow: string;
  confidence: number;
  status: EvidenceStatus;
  sources: string[];
  /** Never populated with fake view/like counts. */
  engagementMetrics: null;
}

export interface AudienceProfile {
  niche: string;
  audience: string;
  interests: string[];
  pains: string[];
  language: string;
  status: EvidenceStatus;
  sources: string[];
}

export interface CompetitorSignal {
  id: string;
  angle: string;
  gap: string;
  status: EvidenceStatus;
  sources: string[];
  note: string;
}

export interface ScoredTrend {
  trendId: string;
  topic: string;
  editorialFit: number;
  specificity: number;
  noveltyVsMemory: number;
  overall: number;
  status: EvidenceStatus;
  rationale: string[];
  /** Explicitly null — no predicted views. */
  predictedViews: null;
  predictedEngagement: null;
}

export interface ContentOpportunity {
  id: string;
  title: string;
  description: string;
  priority: number;
  relatedTrendIds: string[];
  status: EvidenceStatus;
  sources: string[];
}

export interface ContentStrategyPlan {
  thesis: string;
  pillars: string[];
  cadenceNote: string;
  riskNotes: string[];
  depth: ResearchDepth;
  status: EvidenceStatus;
}

export interface ContentIdea {
  id: string;
  title: string;
  hook: string;
  outline: string[];
  audience: string;
  goal: string;
  tone: string;
  opportunityId?: string;
  status: EvidenceStatus;
  sources: string[];
}

export interface ContentMemoryHit {
  packageId: string;
  topic: string;
  similarity: number;
  createdAt: string;
}

export interface ContentMemorySnapshot {
  priorCount: number;
  similar: ContentMemoryHit[];
  status: EvidenceStatus;
  note: string;
}

export interface StrategyFeedbackItem {
  code: string;
  severity: "info" | "warn" | "action";
  message: string;
  suggestedAction: string;
  status: EvidenceStatus;
}

export interface StrategyFeedback {
  items: StrategyFeedbackItem[];
  qaReportId?: string;
  overallFromQa?: string;
  engagementMetrics: null;
  honestyNote: string;
}

export interface PromptStrategyHints {
  used: boolean;
  source: string;
  researchHint?: string;
  scriptHint?: string;
  growthHint?: string;
}

/** Fields suitable for CreativeBriefEngine / IntelligentCreativeDirector. */
export interface CreativeBriefFeed {
  topic: string;
  audience: string;
  goal: string;
  tone: string;
  genreHint?: string;
  brandHints?: string[];
  ideaTitle?: string;
  strategyPackageId?: string;
}

export interface StrategyPackage {
  id: string;
  version: string;
  engineVersion: string;
  createdAt: string;
  seedTopic: string;
  language: string;
  depth: ResearchDepth;
  trends: DiscoveredTrend[];
  audience: AudienceProfile;
  competitors: CompetitorSignal[];
  scoredTrends: ScoredTrend[];
  opportunities: ContentOpportunity[];
  strategy: ContentStrategyPlan;
  ideas: ContentIdea[];
  memory: ContentMemorySnapshot;
  feedback: StrategyFeedback;
  promptHints: PromptStrategyHints;
  creativeBriefFeed: CreativeBriefFeed;
  agentMapping: Record<string, string>;
  limitations: string[];
  spendCents: 0;
}
