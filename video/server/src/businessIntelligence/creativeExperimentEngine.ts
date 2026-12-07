/**
 * CreativeExperimentEngine — BI facade over M25 learning experiments (no duplicate stats).
 */
import { businessIntelligenceDataLayer } from "./businessIntelligenceDataLayer.js";
import type { BiProvenance, CreativeExperimentBiSummary } from "./types.js";

function mapSignificance(sig: string, metricsSource: string): BiProvenance {
  if (metricsSource === "none" || sig === "NOT_APPLICABLE") return "UNAVAILABLE";
  if (sig === "INSUFFICIENT_DATA") return "INSUFFICIENT_EVIDENCE";
  return "ESTIMATED";
}

export class CreativeExperimentEngine {
  list(): CreativeExperimentBiSummary[] {
    return businessIntelligenceDataLayer.learningExperiments().map((exp) => ({
      experimentId: exp.id,
      name: exp.name,
      variantCount: exp.variants.length,
      significance: exp.significance,
      metricsSource: exp.metricsSource,
      fabricatedResults: false,
      provenance: mapSignificance(exp.significance, exp.metricsSource),
      honestyNote:
        exp.significanceNote ||
        "M25 experiment reused — never fabricate p-values or engagement winners",
    }));
  }
}

export const creativeExperimentEngine = new CreativeExperimentEngine();
