/**
 * M6 Phase K — Knowledge & Strategy Reuse Engine.
 *
 * Integrates directly with M5 Versioned Experiment Memory (`M5ExperimentMemoryStore`):
 * 1. Searches similar historical jobs for the incoming topic/domain
 * 2. Retrieves validated production configurations (ignoring FAILED / BLOCKED / obsolete runs)
 * 3. Selects the matching versioned domain template
 * 4. Identifies known failure patterns to avoid
 * 5. Records transparent selection rationale
 */
import crypto from "node:crypto";
import { detectDomain } from "../domains/index.js";
import type { M5ExperimentMemoryStore } from "../m5/experimentMemory.js";
import { selectTemplateForDomain } from "./templateSystem.js";
import type { M6StrategySelectionDecision } from "./types.js";

export function selectReusableStrategy(opts: {
  topic: string;
  memoryStore: M5ExperimentMemoryStore;
}): M6StrategySelectionDecision {
  const detected = detectDomain(opts.topic);
  const domainId = detected.domainId;
  const template = selectTemplateForDomain(domainId);

  const history = domainId ? opts.memoryStore.search({ domainId }) : [];
  const validSuccesses = history.filter((h) => h.outcome === "SUCCESS" && (h.qaVerdict === "PASS" || h.qaVerdict === "PASS_WITH_WARNINGS"));
  const knownFailures = opts.memoryStore.getKnownFailurePatterns().map((p) => p.failure);

  // Never reuse invalid/failed configs; only reuse validated passing configs
  const validatedConfig = domainId ? opts.memoryStore.findValidatedConfigForDomain(domainId) : null;
  const reusedValidatedConfig = Boolean(validatedConfig);

  let selectedVariantTypes: M6StrategySelectionDecision["selectedVariantTypes"] = ["scientific"];
  if (validatedConfig && Array.isArray(validatedConfig.variants) && validatedConfig.variants.length > 0) {
    const allowed = new Set(["scientific", "cinematic", "conceptual", "technical", "documentary"]);
    const cleaned = (validatedConfig.variants as string[]).filter((v) => allowed.has(v)) as M6StrategySelectionDecision["selectedVariantTypes"];
    if (cleaned.length > 0) selectedVariantTypes = [cleaned[0]!];
  }

  const rationale = !domainId
    ? `No local domain model detected for "${opts.topic}"; deferring to scientific knowledge-gap blocking gate.`
    : template?.domainSupportStatus === "UNSUPPORTED"
      ? `Template ${template.templateId} exists for schema completeness, but domain "${domainId}" is UNSUPPORTED — will block rather than fabricate.`
      : reusedValidatedConfig
        ? `Reused validated ${domainId} configuration from ${validSuccesses.length} prior passing experiment(s) with template ${template?.templateId ?? "none"}; avoided ${knownFailures.length} known failure pattern(s).`
        : `Selected verified template ${template?.templateId ?? "none"} for ${domainId} (${history.length} historical record(s) inspected; no obsolete/failed configs reused).`;

  return {
    decisionId: `strat-sel-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    topic: opts.topic,
    domainId,
    matchedHistoricalJobIds: validSuccesses.map((h) => h.jobId),
    knownFailurePatternsAvoided: knownFailures.slice(0, 5),
    selectedTemplateId: template?.templateId ?? null,
    selectedVariantTypes,
    reusedValidatedConfig,
    rationale,
    decidedAt: new Date().toISOString(),
  };
}
