/**
 * AdaptiveOptimization — OBSERVE / RECOMMEND / GUARDED actions.
 * GUARDED may only apply allowlisted prompt rollback / memory pin.
 */
import { randomUUID } from "node:crypto";
import type {
  AdaptiveOptimizationAction,
  AdaptiveOptimizationReport,
  FeedbackInterpretationReport,
  LearningMode,
  PromptVersionSnapshot,
} from "./types.js";

const GUARDED_ALLOWLIST = ["prompt_version_rollback", "memory_pin_lesson"] as const;

export class AdaptiveOptimizationEngine {
  plan(input: {
    mode: LearningMode;
    feedback: FeedbackInterpretationReport;
    promptVersions: PromptVersionSnapshot;
    allowPromptRollback?: boolean;
  }): AdaptiveOptimizationReport {
    const actions: AdaptiveOptimizationAction[] = [];

    if (input.mode === "OBSERVE") {
      actions.push({
        id: `opt-${randomUUID().slice(0, 8)}`,
        kind: "observe_only",
        domain: "ops",
        description: "OBSERVE mode — record lessons; no recommendations applied; no mutations.",
        evidence: [
          {
            source: "mode",
            detail: "OBSERVE",
            status: "VERIFIED",
          },
        ],
        applied: false,
        reversible: true,
      });
      return {
        mode: input.mode,
        actions,
        honestyNote: "Observe-only cycle. No auto-apply. No weight training.",
        modelWeightTraining: false,
        spendCents: 0,
      };
    }

    for (const item of input.feedback.items.filter((i) => i.severity === "action" || i.severity === "warn")) {
      actions.push({
        id: `opt-${randomUUID().slice(0, 8)}`,
        kind: "recommend",
        domain: item.domain,
        description: item.suggestedAction,
        evidence: item.evidence,
        applied: false,
        reversible: true,
      });
    }

    if (input.mode === "GUARDED") {
      const canRollback =
        !!input.allowPromptRollback &&
        input.promptVersions.rollbackAvailable &&
        input.promptVersions.history.length >= 2;

      if (canRollback) {
        const history = input.promptVersions.history;
        const current = input.promptVersions.activeVersion;
        const idx = history.indexOf(current);
        const target = idx > 0 ? history[idx - 1] : history[0] !== current ? history[0] : null;
        if (target && target !== current) {
          actions.push({
            id: `opt-${randomUUID().slice(0, 8)}`,
            kind: "guarded_apply",
            domain: "prompt",
            description: `GUARDED rollback of production prompt template ${current} → ${target}`,
            evidence: [
              {
                source: "prompt_version_control",
                detail: `allowlist=${GUARDED_ALLOWLIST.join(",")};target=${target}`,
                status: "VERIFIED",
              },
            ],
            applied: true,
            reversible: true,
            rollbackToken: `prompt:${current}`,
          });
        }
      } else {
        actions.push({
          id: `opt-${randomUUID().slice(0, 8)}`,
          kind: "observe_only",
          domain: "prompt",
          description:
            "GUARDED mode — no allowlisted prompt rollback eligible (history insufficient or disallowed).",
          evidence: [
            {
              source: "governance",
              detail: `allowlist=${GUARDED_ALLOWLIST.join(",")}`,
              status: "PARTIALLY_VERIFIED",
            },
          ],
          applied: false,
          reversible: true,
        });
      }
    }

    return {
      mode: input.mode,
      actions: actions.slice(0, 30),
      honestyNote:
        "RECOMMEND never mutates. GUARDED mutates only allowlisted prompt version rollback / memory pin — not model weights.",
      modelWeightTraining: false,
      spendCents: 0,
    };
  }

  allowlist(): readonly string[] {
    return GUARDED_ALLOWLIST;
  }
}
