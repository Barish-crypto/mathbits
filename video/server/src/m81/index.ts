/**
 * M8.1 — Interactive Visualization Engine Public Facade & Cache Controller.
 *
 * Additive layer integrating M7.9 Semantic Intelligence, M7.10 Production Intelligence,
 * and Skill 15 (supreme-ai-orchestrator) without modifying existing video generation.
 */
import crypto from "node:crypto";
import { buildCanonicalSemanticContext } from "./semanticAdapter.js";
import { buildM81SceneGraph } from "./sceneBuilder.js";
import { validateM81Visualization } from "./validator.js";
import { listM81VisualizationTypes, getM81VisualizationTypeSpec } from "./typeRegistry.js";
import {
  computeBitcoinPowState,
  computeGeneticAlgorithmState,
  computeNeuralNetworkState,
  mineNextValidBitcoinNonce,
  type BitcoinPowParams,
  type GeneticAlgorithmParams,
  type NeuralNetworkParams,
} from "./demos.js";
import {
  M81_SCHEMA_VERSION,
  type M81InteractionCommand,
  type M81SceneGraph,
  type M81SemanticContext,
  type M81VisualizationExperience,
} from "./types.js";

export * from "./types.js";
export * from "./typeRegistry.js";
export * from "./semanticAdapter.js";
export * from "./demos.js";
export * from "./sceneBuilder.js";
export * from "./validator.js";

const MAX_CACHE_ENTRIES = 64;

export class M81InteractiveVisualizationEngine {
  private readonly cache = new Map<string, M81VisualizationExperience>();

  private cacheKey(topic: string, params?: Record<string, unknown>, semanticVersion = "m7.9_m8.1.v1"): string {
    const raw = JSON.stringify({ topic: topic.trim().toLowerCase(), params: params ?? {}, semanticVersion });
    return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24);
  }

  public createExperience(opts: {
    topic: string;
    params?: Record<string, unknown>;
    semanticContext?: Partial<M81SemanticContext>;
    bypassCache?: boolean;
  }): M81VisualizationExperience {
    const t0 = performance.now();
    const key = this.cacheKey(opts.topic, opts.params, opts.semanticContext?.schemaVersion);
    if (!opts.bypassCache && !opts.semanticContext && this.cache.has(key)) {
      const cached = this.cache.get(key)!;
      return {
        ...cached,
        cacheHit: true,
        computeDurationMs: Number((performance.now() - t0).toFixed(3)),
      };
    }

    const semanticContext = buildCanonicalSemanticContext(opts.topic, opts.semanticContext);
    const scene = buildM81SceneGraph(semanticContext, opts.params);
    const validation = validateM81Visualization(semanticContext, scene);

    const exp: M81VisualizationExperience = {
      schemaVersion: M81_SCHEMA_VERSION,
      experienceId: `m81-exp-${key}`,
      semanticContext,
      scene,
      validation,
      cacheHit: false,
      computeDurationMs: Number((performance.now() - t0).toFixed(3)),
      reusedModules: [
        "m7.9_semantic_validation_rules",
        "m7.10_production_intelligence_context",
        "skill_15_supreme_ai_orchestrator",
        "m6.9_api_v1_router",
      ],
    };

    if (!opts.semanticContext && validation.passed) {
      if (this.cache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey) this.cache.delete(oldestKey);
      }
      this.cache.set(key, exp);
    }

    return exp;
  }

  public applyInteraction(
    experience: M81VisualizationExperience,
    command: M81InteractionCommand
  ): M81VisualizationExperience {
    const t0 = performance.now();
    const { semanticContext } = experience;
    let scene: M81SceneGraph = structuredClone(experience.scene);
    const prevSnapshot = scene.afterSnapshot ? { ...scene.afterSnapshot } : undefined;

    switch (command.action) {
      case "step_next": {
        const maxIdx = Math.max(0, scene.animations.steps.length - 1);
        scene.animations.currentStepIndex = Math.min(maxIdx, scene.animations.currentStepIndex + 1);
        const step = scene.animations.steps[scene.animations.currentStepIndex];
        if (step) {
          scene.objects = scene.objects.map((o) => ({
            ...o,
            highlighted: step.highlightedObjectIds.includes(o.id),
          }));
          scene.relationships = scene.relationships.map((r) => ({
            ...r,
            active: step.highlightedRelationshipIds.includes(r.id),
          }));
        }
        break;
      }
      case "step_prev": {
        scene.animations.currentStepIndex = Math.max(0, scene.animations.currentStepIndex - 1);
        const step = scene.animations.steps[scene.animations.currentStepIndex];
        if (step) {
          scene.objects = scene.objects.map((o) => ({
            ...o,
            highlighted: step.highlightedObjectIds.includes(o.id),
          }));
        }
        break;
      }
      case "play": {
        scene.animations.playing = true;
        break;
      }
      case "pause": {
        scene.animations.playing = false;
        break;
      }
      case "reset": {
        scene = buildM81SceneGraph(semanticContext, undefined);
        break;
      }
      case "inspect_object": {
        scene.objects = scene.objects.map((o) => ({
          ...o,
          highlighted: o.id === command.objectId,
        }));
        break;
      }
      case "highlight_concept": {
        const target = String(command.concept ?? "").toLowerCase();
        scene.objects = scene.objects.map((o) => ({
          ...o,
          highlighted: o.conceptRef.toLowerCase().includes(target) || o.label.toLowerCase().includes(target),
        }));
        break;
      }
      case "zoom_pan": {
        scene.camera = {
          ...scene.camera,
          x: command.camera?.x ?? scene.camera.x,
          y: command.camera?.y ?? scene.camera.y,
          zoom: Math.max(0.5, Math.min(2.5, command.camera?.zoom ?? scene.camera.zoom)),
        };
        break;
      }
      case "update_parameter": {
        const currentParams: Record<string, unknown> = {};
        for (const p of scene.parameters) currentParams[p.key] = p.value;
        if (command.parameterKey) {
          currentParams[command.parameterKey] = command.parameterValue;
        }
        scene = buildM81SceneGraph(semanticContext, currentParams, prevSnapshot);
        break;
      }
      case "mine_next_valid_nonce": {
        if (semanticContext.normalizedConceptId === "bitcoin_proof_of_work") {
          const cur = (scene.engineState as { params?: Partial<BitcoinPowParams> }).params ?? {};
          const mined = mineNextValidBitcoinNonce(cur);
          scene = buildM81SceneGraph(semanticContext, mined.params as unknown as Record<string, unknown>, prevSnapshot);
          scene.engineState = mined as unknown as Record<string, unknown>;
        }
        break;
      }
      case "run_next_generation": {
        if (semanticContext.normalizedConceptId === "genetic_algorithm") {
          const cur = (scene.engineState as { params?: Partial<GeneticAlgorithmParams> }).params ?? {};
          const nextParams: Partial<GeneticAlgorithmParams> = {
            ...cur,
            generation: Math.min(30, Number(cur.generation ?? 0) + 1),
          };
          scene = buildM81SceneGraph(semanticContext, nextParams as unknown as Record<string, unknown>, prevSnapshot);
        }
        break;
      }
    }

    const validation = validateM81Visualization(semanticContext, scene);
    return {
      ...experience,
      scene,
      validation,
      cacheHit: false,
      computeDurationMs: Number((performance.now() - t0).toFixed(3)),
    };
  }

  public getCacheSize(): number {
    return this.cache.size;
  }

  public clearCache(): void {
    this.cache.clear();
  }
}

let sharedM81: M81InteractiveVisualizationEngine | null = null;
export function getSharedM81Engine(): M81InteractiveVisualizationEngine {
  if (!sharedM81) sharedM81 = new M81InteractiveVisualizationEngine();
  return sharedM81;
}

export { listM81VisualizationTypes, getM81VisualizationTypeSpec, computeBitcoinPowState, computeNeuralNetworkState, computeGeneticAlgorithmState };
