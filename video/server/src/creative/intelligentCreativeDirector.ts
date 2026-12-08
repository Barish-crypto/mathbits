/**
 * IntelligentCreativeDirector — orchestrates M21 creative engines into one package.
 * Functionally owned by ManagerAgent — NOT a 13th BaseAgent.
 */
import { CreativeBriefEngine } from "./creativeBriefEngine.js";
import { CreativeConceptEngine } from "./creativeConceptEngine.js";
import { NarrativeDirectorEngine } from "./narrativeDirectorEngine.js";
import { VisualStorytellingEngine } from "./visualStorytellingEngine.js";
import { VisualStyleBibleEngine } from "./visualStyleBibleEngine.js";
import { CinematographyDirectorEngine } from "./cinematographyDirectorEngine.js";
import { EmotionalPacingEngine } from "./emotionalPacingEngine.js";
import { AudioDirectorEngine } from "./audioDirectorEngine.js";
import { AdaptiveProductionPlanner } from "./adaptiveProductionPlanner.js";
import { CreativeFeedbackEngine } from "./creativeFeedbackEngine.js";
import { assertCreativeNoThirteenthAgent, creativeAgentMappingRecord } from "./agentMapping.js";
import {
  CREATIVE_ENGINE_VERSION,
  CREATIVE_PACKAGE_VERSION,
  type CreativePackage,
  type ProductionMethod,
  type PromptIntegrationHints,
} from "./types.js";
import type { ProductionQaReport } from "../productionQa/types.js";
import { savePackage } from "./store.js";

export interface CreativeDirectorInput {
  topic: string;
  language?: string;
  durationTargetSec?: number;
  genreHint?: string;
  audience?: string;
  goal?: string;
  tone?: string;
  brandHints?: string[];
  scriptOverride?: string;
  forceMethod?: ProductionMethod;
  preferVp?: boolean;
  lowResources?: boolean;
  requestedMoves?: string[];
  /** Optional M17.1 prompt hints (or safe defaults). */
  promptHints?: PromptIntegrationHints;
  /** When true (default), try M17.1 getPromptHintsForAgents / safe defaults. */
  usePromptIntelligence?: boolean;
  /** Optional real M20 QA report for feedback loop. */
  qaReport?: ProductionQaReport | null;
  /** Load M20 report by id when qaReport not provided. */
  qaReportId?: string;
  persist?: boolean;
}

function defaultPromptHints(language: string): PromptIntegrationHints {
  const vi = language.toLowerCase().startsWith("vi");
  return {
    used: false,
    source: "safe_default",
    scriptHint: vi
      ? "Hook cụ thể → 1 mẹo → ví dụ → CTA. Không bịa %."
      : "Concrete hook → one tip → example → CTA. No invented stats.",
    visualHint: "Bright vertical still, clear subject, no text overlay.",
    storyboardHint: "4–7 beats; concrete visualIntent; fade transitions.",
    audioHint: "Clear pacing; duck music under VO; match duration.",
    vsCameraHint: "Moves in static|dolly_in|dolly_out|pan_left|pan_right|orbit|crane_up only.",
  };
}

export class IntelligentCreativeDirector {
  private briefEngine = new CreativeBriefEngine();
  private conceptEngine = new CreativeConceptEngine();
  private narrativeEngine = new NarrativeDirectorEngine();
  private visualEngine = new VisualStorytellingEngine();
  private styleEngine = new VisualStyleBibleEngine();
  private cinemaEngine = new CinematographyDirectorEngine();
  private pacingEngine = new EmotionalPacingEngine();
  private audioEngine = new AudioDirectorEngine();
  private adaptivePlanner = new AdaptiveProductionPlanner();
  private feedbackEngine = new CreativeFeedbackEngine();

  async compose(input: CreativeDirectorInput): Promise<CreativePackage> {
    assertCreativeNoThirteenthAgent();

    const brief = this.briefEngine.build(input);
    const concept = this.conceptEngine.build(brief);
    const narrative = this.narrativeEngine.build(brief, concept, input.scriptOverride);
    const visualStory = this.visualEngine.build(brief, concept, narrative);
    const styleBible = this.styleEngine.build(brief, concept);
    const adaptivePlan = this.adaptivePlanner.plan(brief, concept, {
      forceMethod: input.forceMethod,
      preferVp: input.preferVp,
      lowResources: input.lowResources,
    });
    const preferVp =
      adaptivePlan.method === "vp_25d" ||
      adaptivePlan.method === "vp_true3d" ||
      adaptivePlan.method === "hybrid" ||
      !!input.preferVp;
    const cinematography = this.cinemaEngine.build(brief, concept, narrative, {
      preferVp,
      requestedMoves: input.requestedMoves,
    });
    const emotionalPacing = this.pacingEngine.build(brief, narrative);
    const audioDirection = this.audioEngine.build(brief, narrative, emotionalPacing);

    let promptHints = input.promptHints;
    if (!promptHints && input.usePromptIntelligence !== false) {
      promptHints = await this.resolvePromptHints(brief.topic, brief.language);
    }
    promptHints = promptHints || defaultPromptHints(brief.language);

    let qaReport = input.qaReport;
    if (!qaReport && input.qaReportId) {
      const { loadReport } = await import("../productionQa/store.js");
      qaReport = loadReport(input.qaReportId);
    }
    const feedback = this.feedbackEngine.fromProductionQa(qaReport);

    const limitations: string[] = [
      "Creative engines are libraries mapped onto the existing 9 pipeline agents — not a 10th agent",
      "Unsupported camera moves are documented fallbacks — not claimed as filmed",
      "engagementMetrics always null",
      "Offline GPU VP render unimplemented — true3d is CPU software when selected",
      ...cinematography.notes.filter((n) => n.startsWith("fallback:")),
    ];

    if (!promptHints.used) {
      limitations.push("PromptIntelligence hints used safe defaults (MCP/cache not required)");
    }

    const pkg: CreativePackage = {
      id: `creative-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      version: CREATIVE_PACKAGE_VERSION,
      engineVersion: CREATIVE_ENGINE_VERSION,
      createdAt: new Date().toISOString(),
      brief,
      concept,
      narrative,
      visualStory,
      styleBible,
      cinematography,
      emotionalPacing,
      audioDirection,
      adaptivePlan,
      promptHints,
      feedback,
      agentMapping: creativeAgentMappingRecord(),
      limitations,
      spendCents: 0,
    };

    if (input.persist !== false) {
      savePackage(pkg);
    }
    return pkg;
  }

  private async resolvePromptHints(
    topic: string,
    language: string
  ): Promise<PromptIntegrationHints> {
    try {
      const { getPromptHintsForAgents } = await import("../prompts/promptIntelligence.js");
      const hints = await getPromptHintsForAgents({ topic, language, role: "script" });
      const source =
        hints.report?.sourceUsed ||
        (hints.report ? "prompt_intelligence" : "safe_default");
      return {
        used: true,
        source: String(source),
        scriptHint: hints.scriptHint,
        visualHint: hints.visualHint,
        storyboardHint: hints.storyboardHint,
        audioHint: hints.audioHint,
        vsCameraHint: hints.vsCameraHint,
      };
    } catch {
      return defaultPromptHints(language);
    }
  }
}
