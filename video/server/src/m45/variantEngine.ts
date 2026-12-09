/**
 * M4.5 Phase G — Multi-Variant Video Generation Configuration Engine.
 *
 * Produces deterministic, meaningfully different variant configurations
 * (scientific, cinematic, conceptual, technical, documentary) that share the
 * EXACT same verified scientific model & claims while differing in narrative
 * structure, visual parameters, camera intensity, pacing, and complexity.
 */
import type { DomainId } from "../domains/types.js";
import { selectNarrativeStructure } from "./narrativeEngine.js";
import type { M45VariantConfig, M45VariantType } from "./types.js";

const VARIANT_TEMPLATES: Record<
  M45VariantType,
  {
    label: string;
    pacingMultiplier: number;
    informationDensity: "low" | "medium" | "high";
    cameraIntensity: number;
    simplifyVisuals: boolean;
    cameraZoomScale: number;
    motionBoost: number;
    seed: number;
  }
> = {
  scientific: {
    label: "Scientific — Precise formulas, clear coordinate diagrams & stable analytical framing",
    pacingMultiplier: 1.0,
    informationDensity: "high",
    cameraIntensity: 0.72,
    simplifyVisuals: false,
    cameraZoomScale: 0.96,
    motionBoost: 1.0,
    seed: 101,
  },
  cinematic: {
    label: "Cinematic — Discovery arc, dynamic camera tracking & progressive visual drama",
    pacingMultiplier: 1.06,
    informationDensity: "medium",
    cameraIntensity: 1.18,
    simplifyVisuals: false,
    cameraZoomScale: 1.08,
    motionBoost: 1.25,
    seed: 202,
  },
  conceptual: {
    label: "Conceptual — Intuitive analogies, simplified visual clutter & gentle pacing",
    pacingMultiplier: 0.92,
    informationDensity: "low",
    cameraIntensity: 0.85,
    simplifyVisuals: true,
    cameraZoomScale: 0.94,
    motionBoost: 1.08,
    seed: 303,
  },
  technical: {
    label: "Technical — Mechanism-first breakdown, dense formal terminology & repeated proof sweeps",
    pacingMultiplier: 1.08,
    informationDensity: "high",
    cameraIntensity: 0.8,
    simplifyVisuals: false,
    cameraZoomScale: 1.02,
    motionBoost: 1.15,
    seed: 404,
  },
  documentary: {
    label: "Documentary — Historical evolution, evidence framing & sweeping contextual views",
    pacingMultiplier: 0.98,
    informationDensity: "medium",
    cameraIntensity: 1.05,
    simplifyVisuals: false,
    cameraZoomScale: 1.04,
    motionBoost: 1.12,
    seed: 505,
  },
};

export function buildVariantConfigs(opts: {
  domainId: DomainId;
  conceptId: string;
  requestedTypes: M45VariantType[];
  maxVariants: number;
}): M45VariantConfig[] {
  const unique = Array.from(new Set(opts.requestedTypes)).slice(0, Math.max(1, opts.maxVariants));
  return unique.map((vt, idx) => {
    const tpl = VARIANT_TEMPLATES[vt];
    return {
      variantId: `var-${idx + 1}-${vt}`,
      variantType: vt,
      label: tpl.label,
      narrativeStructure: selectNarrativeStructure(opts.domainId, opts.conceptId, vt),
      pacingMultiplier: tpl.pacingMultiplier,
      informationDensity: tpl.informationDensity,
      cameraIntensity: tpl.cameraIntensity,
      simplifyVisuals: tpl.simplifyVisuals,
      directorOverrides: {
        variantStyle: vt,
        cameraZoomScale: tpl.cameraZoomScale,
        motionBoost: tpl.motionBoost,
        simplifyVisuals: tpl.simplifyVisuals,
      },
      seed: tpl.seed,
    };
  });
}

/**
 * Verifies that generated variants are NOT identical copies with renamed IDs.
 * Each pair of variants must differ in at least 2 meaningful director dimensions.
 */
export function verifyVariantsDifferMeaningfully(configs: M45VariantConfig[]): {
  ok: boolean;
  pairDiffs: Array<{ a: string; b: string; diffDimensions: string[] }>;
} {
  const pairDiffs: Array<{ a: string; b: string; diffDimensions: string[] }> = [];
  let ok = true;
  for (let i = 0; i < configs.length; i++) {
    for (let j = i + 1; j < configs.length; j++) {
      const a = configs[i]!;
      const b = configs[j]!;
      const diffs: string[] = [];
      if (a.narrativeStructure !== b.narrativeStructure) diffs.push("narrativeStructure");
      if (a.informationDensity !== b.informationDensity) diffs.push("informationDensity");
      if (Math.abs(a.cameraIntensity - b.cameraIntensity) >= 0.1) diffs.push("cameraIntensity");
      if (a.simplifyVisuals !== b.simplifyVisuals) diffs.push("simplifyVisuals");
      if (Math.abs(a.pacingMultiplier - b.pacingMultiplier) >= 0.04) diffs.push("pacingMultiplier");
      if (a.directorOverrides.variantStyle !== b.directorOverrides.variantStyle) diffs.push("visualPaletteAndMotion");
      if (diffs.length < 2) ok = false;
      pairDiffs.push({ a: a.variantId, b: b.variantId, diffDimensions: diffs });
    }
  }
  return { ok, pairDiffs };
}
