import type {
  DomainModel,
  DomainPlugin,
  DomainSceneFrame,
  DomainState,
  DomainTimeline,
  DomainValidationResult,
} from "../types.js";
import type { DomainId } from "../types.js";

function unsupportedPlugin(
  domainId: DomainId,
  domainName: string,
  concepts: string[]
): DomainPlugin {
  const conceptStatus = Object.fromEntries(concepts.map((c) => [c, "UNSUPPORTED" as const]));
  return {
    domainId,
    domainName,
    supportedConcepts: concepts,
    capability: "UNSUPPORTED",
    conceptStatus,
    detectConcept(): string | null {
      return null;
    },
    validateInput(): DomainValidationResult {
      return {
        ok: false,
        issues: [
          {
            severity: "error",
            code: "DOMAIN_UNSUPPORTED",
            message: `${domainId} has no verified producer in M4.2`,
          },
        ],
      };
    },
    buildModel(): DomainModel {
      throw new Error(`${domainId} unsupported`);
    },
    generateStates(): DomainState[] {
      throw new Error(`${domainId} unsupported`);
    },
    buildVisualization(): DomainSceneFrame[] {
      throw new Error(`${domainId} unsupported`);
    },
    buildTimeline(): DomainTimeline {
      throw new Error(`${domainId} unsupported`);
    },
    validateScientificConsistency(): DomainValidationResult {
      return {
        ok: false,
        issues: [{ severity: "error", code: "DOMAIN_UNSUPPORTED", message: domainId }],
      };
    },
  };
}

export const engineeringPlugin = unsupportedPlugin("engineering", "Engineering", [
  "robotics",
  "circuits",
  "control_systems",
]);
export const geographyPlugin = unsupportedPlugin("geography", "Geography", [
  "maps",
  "climate",
]);
export const economicsPlugin = unsupportedPlugin("economics", "Economics", [
  "supply_demand",
  "market_equilibrium",
]);
