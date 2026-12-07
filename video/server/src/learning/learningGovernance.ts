/**
 * LearningGovernance — mode allowlists, anti-fabrication, no secrets, no weight training.
 */
import type { LearningGovernanceDecision, LearningMode } from "./types.js";
import { AdaptiveOptimizationEngine } from "./adaptiveOptimization.js";

export class LearningGovernanceEngine {
  decide(mode: LearningMode): LearningGovernanceDecision {
    const allowlist = [...new AdaptiveOptimizationEngine().allowlist()];
    if (mode === "OBSERVE") {
      return {
        allowed: true,
        mode,
        reason: "OBSERVE permitted — persist evidence only",
        allowlist: [],
        modelWeightTraining: false,
        secretsPolicy: "never_store_or_log_secrets",
      };
    }
    if (mode === "RECOMMEND") {
      return {
        allowed: true,
        mode,
        reason: "RECOMMEND permitted — suggestions require evidence; no auto-apply",
        allowlist: [],
        modelWeightTraining: false,
        secretsPolicy: "never_store_or_log_secrets",
      };
    }
    return {
      allowed: true,
      mode,
      reason: "GUARDED permitted — only allowlisted prompt rollback / memory pin",
      allowlist,
      modelWeightTraining: false,
      secretsPolicy: "never_store_or_log_secrets",
    };
  }

  assertNoSecrets(payload: unknown): void {
    const text = JSON.stringify(payload ?? {});
    if (/api[_-]?key|secret|password|bearer\s+[a-z0-9]|sk-[a-z0-9]/i.test(text)) {
      throw new Error("LearningGovernance refused payload that looks like it contains secrets");
    }
  }
}
