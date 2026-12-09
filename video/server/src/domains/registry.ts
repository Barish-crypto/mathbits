import type { DomainId, DomainPlugin, DomainCapabilityStatus } from "./types.js";
import { algorithmsPlugin } from "./plugins/algorithms.js";
import { mathematicsPlugin } from "./plugins/mathematics.js";
import { physicsPlugin } from "./plugins/physics.js";
import { chemistryPlugin } from "./plugins/chemistry.js";
import { biologyPlugin } from "./plugins/biology.js";
import { astronomyPlugin } from "./plugins/astronomy.js";
import { computerSciencePlugin } from "./plugins/computerScience.js";
import {
  economicsPlugin,
  engineeringPlugin,
  geographyPlugin,
} from "./plugins/unsupported.js";

const PLUGINS: DomainPlugin[] = [
  algorithmsPlugin,
  mathematicsPlugin,
  physicsPlugin,
  chemistryPlugin,
  biologyPlugin,
  astronomyPlugin,
  computerSciencePlugin,
  engineeringPlugin,
  geographyPlugin,
  economicsPlugin,
];

const BY_ID = new Map(PLUGINS.map((p) => [p.domainId, p]));

export function listDomainPlugins(): DomainPlugin[] {
  return [...PLUGINS];
}

export function getDomainPlugin(id: DomainId): DomainPlugin | undefined {
  return BY_ID.get(id);
}

export function detectDomain(topic: string): {
  domainId: DomainId | null;
  conceptId: string | null;
  plugin: DomainPlugin | null;
} {
  // Prefer natural-science / math keywords before generic algorithm steal.
  const ordered: DomainPlugin[] = [
    mathematicsPlugin,
    physicsPlugin,
    chemistryPlugin,
    biologyPlugin,
    astronomyPlugin,
    computerSciencePlugin,
    algorithmsPlugin,
    engineeringPlugin,
    geographyPlugin,
    economicsPlugin,
  ];
  for (const p of ordered) {
    const concept = p.detectConcept(topic);
    if (concept) return { domainId: p.domainId, conceptId: concept, plugin: p };
  }
  return { domainId: null, conceptId: null, plugin: null };
}

export function domainCapabilityMatrix(): Array<{
  domainId: DomainId;
  domainName: string;
  capability: DomainCapabilityStatus;
  conceptStatus: Record<string, DomainCapabilityStatus>;
  implementedConcepts: string[];
}> {
  return PLUGINS.map((p) => ({
    domainId: p.domainId,
    domainName: p.domainName,
    capability: p.capability,
    conceptStatus: { ...p.conceptStatus },
    implementedConcepts: Object.entries(p.conceptStatus)
      .filter(([, s]) => s === "IMPLEMENTED")
      .map(([c]) => c),
  }));
}

export function runDomainPipeline(
  topic: string,
  input: Record<string, unknown> = {},
  opts?: { durationSec?: number; stepCount?: number }
) {
  const hit = detectDomain(topic);
  if (!hit.plugin || !hit.conceptId) {
    return {
      ok: false as const,
      error: "No domain plugin matched topic",
      hit,
    };
  }
  if (hit.plugin.capability === "UNSUPPORTED") {
    return { ok: false as const, error: `Domain ${hit.domainId} UNSUPPORTED`, hit };
  }
  const conceptCap = hit.plugin.conceptStatus[hit.conceptId];
  if (conceptCap === "UNSUPPORTED") {
    return {
      ok: false as const,
      error: `Concept ${hit.conceptId} UNSUPPORTED in ${hit.domainId}`,
      hit,
    };
  }
  const merged = { ...input, topic };
  const vin = hit.plugin.validateInput(merged);
  if (!vin.ok) return { ok: false as const, error: "validateInput failed", vin, hit };
  const model = hit.plugin.buildModel(merged);
  // Force concept id from detection when model uses defaults
  model.conceptId = hit.conceptId;
  const states = hit.plugin.generateStates(model, { stepCount: opts?.stepCount });
  const frames = hit.plugin.buildVisualization(model, states);
  const timeline = hit.plugin.buildTimeline(model, frames, opts?.durationSec ?? 55);
  const science = hit.plugin.validateScientificConsistency(model, states, frames);
  return {
    ok: science.ok,
    hit,
    model,
    states,
    frames,
    timeline,
    science,
  };
}
