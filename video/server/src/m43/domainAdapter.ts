/**
 * M4.3 Phase F — Domain Plugin Integration (reuses M4.2 DomainPlugin registry directly).
 * Never duplicates the domain registry; exposes honest capability & limitation info;
 * returns a structured M43UnsupportedResult instead of routing unsupported topics elsewhere.
 */
import {
  detectDomain,
  domainCapabilityMatrix,
  listDomainPlugins,
} from "../domains/registry.js";
import type { DomainCapabilityStatus, DomainId, DomainPlugin } from "../domains/types.js";
import type { M43DomainCapabilityInfo, M43UnsupportedResult } from "./types.js";
import { normalizeTopic } from "./jobStore.js";

const DOMAIN_LIMITATIONS: Record<DomainId, string[]> = {
  algorithms: [
    "Delegates live board animation to existing MathBits AlgorithmViz path.",
    "Not all advanced graph/DP algorithms have custom animated boards.",
  ],
  mathematics: [
    "2D coordinate-plane lavfi rendering; no 3D surface plotting yet.",
    "VN grades 6–12 curriculum topics covered via deterministic boards; arbitrary symbolic CAS solving is out of scope.",
  ],
  physics: [
    "Projectile motion assumes uniform gravity g=9.81 m/s² in vacuum (no air drag or Coriolis).",
    "Electromagnetism, optics, and quantum mechanics are not yet implemented.",
  ],
  chemistry: [
    "H2O geometry, Bohr model, and bond diagrams are 2D conceptual teaching models, not quantum/MD simulations.",
  ],
  biology: [
    "DNA replication and cell structure are schematic teaching models, not atomistic molecular dynamics.",
    "Genetics/evolution simulations beyond DNA & cell remain unimplemented.",
  ],
  astronomy: [
    "Circular teaching orbit (not full Kepler ellipse / N-body integration); solar system scale uses schematic distances.",
  ],
  computer_science: [
    "Single-layer neural forward pass & memory hierarchy boards only; OS/networking/compilers not implemented.",
  ],
  engineering: [
    "UNSUPPORTED in M4.3 — no verified domain model or visualization renderer implemented.",
  ],
  geography: [
    "UNSUPPORTED in M4.3 — no verified domain model or visualization renderer implemented.",
  ],
  economics: [
    "UNSUPPORTED in M4.3 — no verified domain model or visualization renderer implemented.",
  ],
};

const DOMAIN_LIVE_STATUS: Record<DomainId, M43DomainCapabilityInfo["liveVideoValidationStatus"]> = {
  algorithms: "VALIDATED_M42",
  mathematics: "VALIDATED_M43",
  physics: "VALIDATED_M43",
  chemistry: "VALIDATED_M42",
  biology: "VALIDATED_M43",
  astronomy: "VALIDATED_M42",
  computer_science: "VALIDATED_M42",
  engineering: "UNSUPPORTED",
  geography: "UNSUPPORTED",
  economics: "UNSUPPORTED",
};

export function listM43DomainCapabilities(): M43DomainCapabilityInfo[] {
  return listDomainPlugins().map((p) => ({
    domainId: p.domainId,
    domainName: p.domainName,
    capability: p.capability,
    supportedConcepts: [...p.supportedConcepts],
    conceptStatus: { ...p.conceptStatus },
    limitations: DOMAIN_LIMITATIONS[p.domainId] || [],
    testCoverage: p.capability === "UNSUPPORTED" ? "unsupported-contract unit tests" : "unit + scientific consistency tests",
    liveVideoValidationStatus: DOMAIN_LIVE_STATUS[p.domainId] || "NOT_VERIFIED",
  }));
}

export type M43DomainDetectionResult =
  | {
      supported: true;
      domainId: DomainId;
      conceptId: string;
      capability: DomainCapabilityStatus;
      plugin: DomainPlugin;
      limitations: string[];
    }
  | M43UnsupportedResult;

/**
 * Detect domain & concept using M4.2's single authoritative `detectDomain()`.
 * Never silently routes unsupported topics to an unrelated plugin.
 */
export function detectM43Domain(rawTopic: string): M43DomainDetectionResult {
  const normalizedTopic = normalizeTopic(rawTopic);
  const hit = detectDomain(normalizedTopic);
  const supportedDomains = domainCapabilityMatrix()
    .filter((d) => d.implementedConcepts.length > 0)
    .map((d) => ({ domainId: d.domainId, implementedConcepts: d.implementedConcepts }));

  if (!hit.plugin || !hit.domainId || !hit.conceptId) {
    return {
      supported: false,
      topic: rawTopic,
      normalizedTopic,
      detectedDomain: null,
      reason: `Topic "${normalizedTopic}" does not match any supported M4.2 domain concept. Refusing to fabricate fake visuals or silently route to an unrelated plugin.`,
      supportedDomains,
    };
  }

  const conceptCap = hit.plugin.conceptStatus[hit.conceptId] ?? hit.plugin.capability;
  if (conceptCap === "UNSUPPORTED" || hit.plugin.capability === "UNSUPPORTED") {
    return {
      supported: false,
      topic: rawTopic,
      normalizedTopic,
      detectedDomain: hit.domainId,
      reason: `Domain "${hit.domainId}" concept "${hit.conceptId}" is marked UNSUPPORTED. ${DOMAIN_LIMITATIONS[hit.domainId]?.[0] || ""}`.trim(),
      supportedDomains,
    };
  }

  return {
    supported: true,
    domainId: hit.domainId,
    conceptId: hit.conceptId,
    capability: conceptCap,
    plugin: hit.plugin,
    limitations: DOMAIN_LIMITATIONS[hit.domainId] || [],
  };
}
