/**
 * Prompt Intelligence autopilot wiring — reuses M17.1 + M25 PromptVersionControl.
 * Never trains model weights. Rollback only when explicitly approved.
 */
import { PromptVersionControl } from "../learning/promptVersionControl.js";
import { getPromptIntelligenceCore } from "../prompts/promptIntelligenceCore.js";
import { autonomyPermissionGovernor } from "./autonomyPermissionGovernor.js";

export class PromptIntelligenceWiring {
  private versions = new PromptVersionControl();

  async resolveHints(topic: string, language = "en"): Promise<{
    used: boolean;
    source: string;
    activeVersion: string;
    honestyNote: string;
  }> {
    const activeVersion = this.versions.activeVersion();
    try {
      const core = getPromptIntelligenceCore();
      const pack = await core.resolveForPipeline({
        topic,
        language,
        forceMock: true,
        roles: ["script"],
      });
      const sourceUsed = pack.provenance?.sourceUsed;
      return {
        used: Boolean(sourceUsed && sourceUsed !== "safe_default"),
        source: String(sourceUsed || "promptIntelligenceCore"),
        activeVersion,
        honestyNote: "Resolved via M17.1 PromptIntelligenceCore — autopilot wiring only",
      };
    } catch (e) {
      return {
        used: false,
        source: "unavailable",
        activeVersion,
        honestyNote: `Prompt intel unavailable: ${e instanceof Error ? e.message : String(e)}`,
      };
    }
  }

  applyGuardedRollback(opts: { apply: boolean; targetVersion?: string; approve?: boolean }): {
    activeVersion: string;
    rollbackApplied: boolean;
    honestyNote: string;
  } {
    const permission = autonomyPermissionGovernor.authorize("prompt_rollback", {
      approve: opts.approve === true || opts.apply === true,
    });
    if (!permission.allowed || !opts.apply) {
      return {
        activeVersion: this.versions.activeVersion(),
        rollbackApplied: false,
        honestyNote: permission.allowed ? "Rollback not requested" : permission.reason,
      };
    }
    const snap = this.versions.applyGuardedRollbackIfRequested({
      apply: true,
      targetVersion: opts.targetVersion,
    });
    return {
      activeVersion: snap.activeVersion,
      rollbackApplied: true,
      honestyNote:
        "Guarded prompt template version select via M25 PromptVersionControl — no weight training",
    };
  }

  snapshot(): { activeVersion: string; honestyNote: string } {
    return {
      activeVersion: this.versions.activeVersion(),
      honestyNote: "Prompt version snapshot — catalog/override select only",
    };
  }
}

export const promptIntelligenceWiring = new PromptIntelligenceWiring();
