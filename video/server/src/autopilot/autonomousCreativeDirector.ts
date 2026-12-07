/**
 * AutonomousCreativeDirector — thin autopilot facade over M21 IntelligentCreativeDirector.
 * Does not duplicate creative engines.
 */
import { IntelligentCreativeDirector } from "../creative/intelligentCreativeDirector.js";
import { assertAutopilotNoThirteenthAgent } from "./agentMapping.js";
import type { CreativeDirectorAutopilotResult } from "./types.js";

export class AutonomousCreativeDirector {
  private director = new IntelligentCreativeDirector();

  async compose(input: {
    topic: string;
    language?: string;
    durationTargetSec?: number;
    niche?: string;
    goal?: string;
    usePromptIntelligence?: boolean;
    qaReportId?: string;
    persist?: boolean;
  }): Promise<CreativeDirectorAutopilotResult> {
    assertAutopilotNoThirteenthAgent();
    const topic = (input.topic || "").trim();
    if (!topic) {
      return {
        creativePackageId: null,
        topic: "",
        promptIntelUsed: false,
        promptSource: "none",
        honestyNote: "Empty topic — creative director skipped",
        spendCents: 0,
      };
    }

    const pkg = await this.director.compose({
      topic,
      language: input.language || "en",
      durationTargetSec: input.durationTargetSec || 30,
      genreHint: input.niche,
      goal: input.goal || "autopilot_assisted_plan",
      usePromptIntelligence: input.usePromptIntelligence !== false,
      qaReportId: input.qaReportId,
      persist: input.persist !== false,
    });

    const hints = (pkg as { promptHints?: { used?: boolean; source?: string } }).promptHints;
    return {
      creativePackageId: pkg.id,
      topic,
      promptIntelUsed: Boolean(hints?.used),
      promptSource: hints?.source || "unknown",
      honestyNote:
        "Composed via M21 IntelligentCreativeDirector facade — no duplicate creative engine",
      spendCents: 0,
    };
  }
}

export const autonomousCreativeDirector = new AutonomousCreativeDirector();
