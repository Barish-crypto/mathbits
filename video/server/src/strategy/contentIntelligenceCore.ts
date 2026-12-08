/**
 * ContentIntelligenceCore — orchestrates M22 strategy engines into one package.
 * Functionally owned by ManagerAgent — NOT a 13th BaseAgent.
 * Distinct from M15 ContentIntelligenceEngine (script-stage planner).
 */
import { TrendDiscoveryEngine } from "./trendDiscoveryEngine.js";
import { AudienceIntelligenceEngine } from "./audienceIntelligenceEngine.js";
import { CompetitorIntelligenceEngine } from "./competitorIntelligenceEngine.js";
import { TrendScoringEngine } from "./trendScoringEngine.js";
import { ContentOpportunityEngine } from "./contentOpportunityEngine.js";
import { ContentStrategyEngine } from "./contentStrategyEngine.js";
import { ContentIdeaEngine } from "./contentIdeaEngine.js";
import { ContentMemoryEngine } from "./contentMemoryEngine.js";
import { StrategyFeedbackEngine } from "./strategyFeedbackEngine.js";
import {
  assertStrategyNoThirteenthAgent,
  strategyAgentMappingRecord,
} from "./agentMapping.js";
import {
  STRATEGY_ENGINE_VERSION,
  STRATEGY_PACKAGE_VERSION,
  type CreativeBriefFeed,
  type PromptStrategyHints,
  type ResearchDepth,
  type StrategyPackage,
} from "./types.js";
import type { ProductionQaReport } from "../productionQa/types.js";
import { savePackage } from "./store.js";

export interface StrategyAnalyzeInput {
  topic: string;
  language?: string;
  category?: string;
  depth?: ResearchDepth;
  brandHints?: string[];
  /** Pre-seeded TrendHunter output when pipeline already ran it. */
  hunterTrends?: Array<{
    topic?: string;
    source?: string;
    confidence?: number;
    metadata?: Record<string, unknown>;
  }>;
  allowFreeLlm?: boolean;
  usePromptIntelligence?: boolean;
  promptHints?: PromptStrategyHints;
  qaReport?: ProductionQaReport | null;
  qaReportId?: string;
  contentPassed?: boolean | null;
  contentScore?: number | null;
  persist?: boolean;
}

function defaultPromptHints(language: string): PromptStrategyHints {
  const vi = language.toLowerCase().startsWith("vi");
  return {
    used: false,
    source: "safe_default",
    researchHint: vi
      ? "Ưu tiên fact niche local; không bịa citation/view."
      : "Prefer local niche facts; no invented citations/views.",
    scriptHint: vi
      ? "Hook cụ thể → 1 mẹo → ví dụ → CTA."
      : "Concrete hook → one tip → example → CTA.",
    growthHint: vi
      ? "Metadata trung thực — không dự báo engagement."
      : "Honest metadata — no engagement forecasts.",
  };
}

function inferGenreHint(topic: string, niche: string): string {
  if (niche === "education") return "educational";
  if (niche === "technology") return "futuristic";
  if (niche === "product_tools") return "product";
  if (/nature|forest|ocean|wildlife/i.test(topic)) return "nature";
  return "general";
}

export class ContentIntelligenceCore {
  private trends = new TrendDiscoveryEngine();
  private audience = new AudienceIntelligenceEngine();
  private competitors = new CompetitorIntelligenceEngine();
  private scoring = new TrendScoringEngine();
  private opportunities = new ContentOpportunityEngine();
  private strategyEngine = new ContentStrategyEngine();
  private ideas = new ContentIdeaEngine();
  private memory = new ContentMemoryEngine();
  private feedback = new StrategyFeedbackEngine();

  async analyze(input: StrategyAnalyzeInput): Promise<StrategyPackage> {
    assertStrategyNoThirteenthAgent();

    const seedTopic = (input.topic || "").trim() || "untitled topic";
    const language = (input.language || "en").trim() || "en";
    const depth: ResearchDepth = input.depth || "STANDARD";

    const memorySnap = this.memory.recall({ topic: seedTopic });
    const discovered = await this.trends.discover({
      topic: seedTopic,
      language,
      depth,
      hunterTrends: input.hunterTrends,
      allowFreeLlm: input.allowFreeLlm === true,
    });
    const audience = this.audience.profile({
      topic: seedTopic,
      language,
      category: input.category,
      depth,
    });
    const competitors = this.competitors.analyze({
      topic: seedTopic,
      language,
      depth,
      trends: discovered,
    });
    const scoredTrends = this.scoring.score({
      trends: discovered,
      seedTopic,
      memoryHits: memorySnap.similar,
    });
    const opportunities = this.opportunities.build({
      seedTopic,
      language,
      depth,
      scored: scoredTrends,
      competitors,
    });
    const strategy = this.strategyEngine.plan({
      seedTopic,
      language,
      depth,
      audience,
      opportunities,
    });
    const ideas = this.ideas.generate({
      seedTopic,
      language,
      depth,
      audience,
      strategy,
      opportunities,
    });

    let promptHints = input.promptHints;
    if (!promptHints && input.usePromptIntelligence !== false) {
      promptHints = await this.resolvePromptHints(seedTopic, language);
    }
    promptHints = promptHints || defaultPromptHints(language);

    let qaReport = input.qaReport;
    if (!qaReport && input.qaReportId) {
      try {
        const { loadReport } = await import("../productionQa/store.js");
        qaReport = loadReport(input.qaReportId);
      } catch {
        qaReport = null;
      }
    }
    const feedback = this.feedback.fromSignals({
      qaReport,
      qaReportId: input.qaReportId,
      contentPassed: input.contentPassed,
      contentScore: input.contentScore,
    });

    const primary = ideas[0]!;
    const creativeBriefFeed: CreativeBriefFeed = {
      topic: primary.title || seedTopic,
      audience: primary.audience,
      goal: primary.goal,
      tone: primary.tone,
      genreHint: inferGenreHint(seedTopic, audience.niche),
      brandHints: input.brandHints,
      ideaTitle: primary.title,
    };

    const limitations: string[] = [
      "Strategy engines are libraries mapped onto the existing 9 pipeline agents — not a 10th agent",
      "No live trend/competitor scrape — signals are HYPOTHESIS/ESTIMATED/INSUFFICIENT_EVIDENCE unless measured",
      "predictedViews and engagementMetrics always null",
      "Distinct from M15 ContentIntelligenceEngine (script-stage)",
      `researchDepth=${depth}`,
    ];
    if (!promptHints.used) {
      limitations.push("PromptIntelligence hints used safe defaults (MCP/cache not required)");
    }

    const pkg: StrategyPackage = {
      id: `strategy-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      version: STRATEGY_PACKAGE_VERSION,
      engineVersion: STRATEGY_ENGINE_VERSION,
      createdAt: new Date().toISOString(),
      seedTopic,
      language,
      depth,
      trends: discovered,
      audience,
      competitors,
      scoredTrends,
      opportunities,
      strategy,
      ideas,
      memory: memorySnap,
      feedback,
      promptHints,
      creativeBriefFeed: { ...creativeBriefFeed, strategyPackageId: undefined },
      agentMapping: strategyAgentMappingRecord(),
      limitations,
      spendCents: 0,
    };
    pkg.creativeBriefFeed.strategyPackageId = pkg.id;

    if (input.persist !== false) {
      savePackage(pkg);
    }
    return pkg;
  }

  /** Bridge: strategy package → M21 CreativeBriefEngine / director input fields. */
  toCreativeDirectorInput(pkg: StrategyPackage): {
    topic: string;
    language: string;
    audience: string;
    goal: string;
    tone: string;
    genreHint?: string;
    brandHints?: string[];
  } {
    const feed = pkg.creativeBriefFeed;
    return {
      topic: feed.topic || pkg.seedTopic,
      language: pkg.language,
      audience: feed.audience,
      goal: feed.goal,
      tone: feed.tone,
      genreHint: feed.genreHint,
      brandHints: feed.brandHints,
    };
  }

  private async resolvePromptHints(
    topic: string,
    language: string
  ): Promise<PromptStrategyHints> {
    try {
      const { getPromptHintsForAgents } = await import("../prompts/promptIntelligence.js");
      const hints = await getPromptHintsForAgents({ topic, language, role: "research" });
      const source =
        hints.report?.sourceUsed ||
        (hints.report ? "prompt_intelligence" : "safe_default");
      return {
        used: true,
        source: String(source),
        researchHint: hints.researchHint,
        scriptHint: hints.scriptHint,
        growthHint: hints.growthHint,
      };
    } catch {
      return defaultPromptHints(language);
    }
  }
}
