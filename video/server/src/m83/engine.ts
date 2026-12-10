/**
 * M8.3 — Universal 2D/3D Experience Engine Controller
 *
 * Orchestrates:
 * - M7.9/M8.1 canonical semantic context
 * - Automatic 2D/3D selection with transparent rationale
 * - Live M8.2 simulation synchronization (Bitcoin real SHA-256, Neural Net forward+train, etc.)
 * - Orbit / Pan / Zoom / Focus / Presets / Projection / Section Clipping / Exploded View
 * - Animation timeline (Play / Pause / Resume / Step / Reset / Replay / Speed / Reduced Motion)
 * - Graceful 2D fallback when WebGL is unavailable
 * - Shared Geometry Cache + Explicit Resource Disposal (Zero Memory Leaks)
 */
import crypto from "node:crypto";
import { buildCanonicalSemanticContext } from "../m81/semanticAdapter.js";
import type { M81SemanticContext } from "../m81/types.js";
import { getSharedM82Runtime, type BitcoinSimState, type NeuralSimState } from "../m82/index.js";
import { planM83RenderMode } from "./modePlanner.js";
import {
  M83GeometryCache,
  exportM83ForVideoPipeline,
  renderM83SceneTo2DSvg,
  renderM83SceneTo3DPng,
} from "./renderer.js";
import {
  buildBitcoinSpatialScene,
  buildDnaSpatialScene,
  buildGenericSpatialScene,
  buildNeuralSpatialScene,
  buildSolarSystemSpatialScene,
  computeOrbitCameraPosition,
} from "./sceneBuilders.js";
import { validateM83UniversalScene } from "./validator.js";
import {
  M83_SCHEMA_VERSION,
  type M83ControlCommand,
  type M83UniversalScene,
} from "./types.js";

const MAX_EXPERIENCES = 64;

interface StoredExperience {
  initialScene: M83UniversalScene;
  scene: M83UniversalScene;
}

export class M83UniversalExperienceEngine {
  private readonly store = new Map<string, StoredExperience>();
  public readonly geometryCache = new M83GeometryCache();
  private disposedExperiencesCount = 0;

  public createExperience(opts: {
    topic: string;
    prefer3D?: boolean;
    webglAvailable?: boolean;
    reducedMotion?: boolean;
    width?: number;
    height?: number;
    simParameters?: Record<string, number | string | boolean>;
    semanticContext?: Partial<M81SemanticContext>;
  }): M83UniversalScene {
    const t0 = performance.now();
    const semantic = buildCanonicalSemanticContext(opts.topic, opts.semanticContext);
    const webglAvailable = opts.webglAvailable !== false;
    const modeDecision = planM83RenderMode(semantic, {
      prefer3D: opts.prefer3D,
      webglAvailable,
    });

    const m82 = getSharedM82Runtime();
    let simulationSessionId: string | undefined;
    let simulationOutputs: Record<string, string | number | boolean> | undefined;
    let payload;

    if (semantic.normalizedConceptId === "bitcoin_proof_of_work") {
      const sim = m82.createSession({ topic: opts.topic, parameters: opts.simParameters });
      simulationSessionId = sim.sessionId;
      simulationOutputs = sim.observableOutputs;
      payload = buildBitcoinSpatialScene(sim.currentState as unknown as BitcoinSimState);
    } else if (semantic.normalizedConceptId === "artificial_neural_network") {
      const sim = m82.createSession({ topic: opts.topic, parameters: opts.simParameters });
      simulationSessionId = sim.sessionId;
      simulationOutputs = sim.observableOutputs;
      payload = buildNeuralSpatialScene(sim.currentState as unknown as NeuralSimState);
    } else if (semantic.normalizedConceptId === "dna_double_helix") {
      payload = buildDnaSpatialScene();
    } else if (semantic.normalizedConceptId === "solar_system_orbital") {
      payload = buildSolarSystemSpatialScene(0);
    } else {
      payload = buildGenericSpatialScene(semantic, modeDecision);
    }

    const experienceId = `m83-exp-${crypto.randomBytes(6).toString("hex")}`;
    const fallbackActive = !webglAvailable && modeDecision.recommendedMode !== "2d";

    const scene: M83UniversalScene = {
      schemaVersion: M83_SCHEMA_VERSION,
      experienceId,
      sceneId: `scene-${experienceId}`,
      topic: semantic.originalTopic,
      conceptId: semantic.normalizedConceptId,
      primaryDomain: semantic.primaryDomain,
      modeDecision,
      activeRenderer: fallbackActive ? "2d" : modeDecision.defaultActiveRenderer,
      fallbackActive,
      fallbackReason: fallbackActive ? "WebGL unavailable on client device — graceful 2D renderer activated automatically." : undefined,
      semanticContext: semantic,
      simulationSessionId,
      simulationOutputs,
      width: Math.max(320, Math.min(1280, Math.round(opts.width ?? 760))),
      height: Math.max(240, Math.min(720, Math.round(opts.height ?? 440))),
      backgroundTop: payload.backgroundTop,
      backgroundBottom: payload.backgroundBottom,
      camera: payload.camera,
      lights: payload.lights,
      objects: payload.objects,
      connections: payload.connections,
      animations: payload.animations,
      playback: {
        playing: false,
        currentTimeMs: 0,
        durationMs: 12000,
        speed: 1,
        explodedFactor: 0,
        reducedMotion: Boolean(opts.reducedMotion),
      },
      annotations: payload.annotations,
      scaleDisclaimer: payload.scaleDisclaimer ?? modeDecision.explicitScaleDisclaimer,
      videoCompatible: true,
      validation: {
        schemaVersion: M83_SCHEMA_VERSION,
        passed: true,
        status: "VALID",
        reusedM79AndM81Gates: true,
        checkedDimensions: [],
        issues: [],
        summary: "",
      },
      performance: {
        buildMs: 0,
        objectCount: payload.objects.length,
        connectionCount: payload.connections.length,
        geometryCacheHits: this.geometryCache.hits,
        disposedResources: this.geometryCache.disposedCount,
      },
      reusedModules: [
        "m4.4_engine3d_software_rasterizer",
        "m4.4_engine2d_canvas_buffer",
        "m8.1_semantic_adapter",
        "m8.2_simulation_runtime",
        "m7.9_semantic_validation_gates",
        "m6.9_api_v1_router",
      ],
    };

    scene.validation = validateM83UniversalScene(scene);
    scene.performance.buildMs = Number((performance.now() - t0).toFixed(3));

    if (this.store.size >= MAX_EXPERIENCES) {
      const oldest = this.store.keys().next().value;
      if (oldest) this.store.delete(oldest);
    }

    this.store.set(experienceId, {
      initialScene: structuredClone(scene),
      scene,
    });
    return structuredClone(scene);
  }

  public getExperience(experienceId: string): M83UniversalScene | null {
    const rec = this.store.get(experienceId);
    return rec ? structuredClone(rec.scene) : null;
  }

  public controlExperience(experienceId: string, cmd: M83ControlCommand): M83UniversalScene {
    const rec = this.store.get(experienceId);
    if (!rec) throw new Error(`Experience "${experienceId}" not found.`);
    const t0 = performance.now();
    const s = rec.scene;

    switch (cmd.action) {
      case "orbit": {
        s.camera.orbitAzimuthDeg = (s.camera.orbitAzimuthDeg + Number(cmd.deltaAzimuthDeg ?? 15)) % 360;
        s.camera.orbitElevationDeg = Math.max(-80, Math.min(80, s.camera.orbitElevationDeg + Number(cmd.deltaElevationDeg ?? 0)));
        s.camera.position = computeOrbitCameraPosition(
          s.camera.target,
          s.camera.orbitAzimuthDeg,
          s.camera.orbitElevationDeg,
          s.camera.orbitDistance
        );
        break;
      }
      case "pan": {
        s.camera.target.x = Number((s.camera.target.x + Number(cmd.deltaX ?? 0)).toFixed(3));
        s.camera.target.y = Number((s.camera.target.y + Number(cmd.deltaY ?? 0)).toFixed(3));
        s.camera.position = computeOrbitCameraPosition(
          s.camera.target,
          s.camera.orbitAzimuthDeg,
          s.camera.orbitElevationDeg,
          s.camera.orbitDistance
        );
        break;
      }
      case "zoom": {
        const factor = Math.max(0.4, Math.min(2.5, Number(cmd.zoomFactor ?? 0.9)));
        s.camera.orbitDistance = Number(Math.max(3, Math.min(45, s.camera.orbitDistance * factor)).toFixed(3));
        s.camera.orthoScale = Number(Math.max(2, Math.min(20, s.camera.orthoScale * factor)).toFixed(3));
        s.camera.position = computeOrbitCameraPosition(
          s.camera.target,
          s.camera.orbitAzimuthDeg,
          s.camera.orbitElevationDeg,
          s.camera.orbitDistance
        );
        break;
      }
      case "focus_object": {
        const targetObj = s.objects.find((o) => o.id === cmd.objectId);
        if (targetObj) {
          s.objects = s.objects.map((o) => ({ ...o, highlighted: o.id === targetObj.id }));
          s.camera.target = { ...targetObj.transform.position };
          s.camera.orbitDistance = Math.min(s.camera.orbitDistance, 8.5);
          s.camera.position = computeOrbitCameraPosition(
            s.camera.target,
            s.camera.orbitAzimuthDeg,
            s.camera.orbitElevationDeg,
            s.camera.orbitDistance
          );
        }
        break;
      }
      case "apply_preset": {
        const preset = s.camera.presets.find((p) => p.id === cmd.presetId);
        if (preset) {
          s.camera.orbitAzimuthDeg = preset.orbitAzimuthDeg;
          s.camera.orbitElevationDeg = preset.orbitElevationDeg;
          s.camera.orbitDistance = preset.orbitDistance;
          s.camera.target = { ...preset.target };
          s.camera.projection = preset.projection;
          s.camera.position = computeOrbitCameraPosition(
            preset.target,
            preset.orbitAzimuthDeg,
            preset.orbitElevationDeg,
            preset.orbitDistance
          );
        }
        break;
      }
      case "reset_camera": {
        s.camera = structuredClone(rec.initialScene.camera);
        break;
      }
      case "set_projection": {
        if (cmd.projection === "perspective" || cmd.projection === "orthographic") {
          s.camera.projection = cmd.projection;
        }
        break;
      }
      case "set_section_clip": {
        s.camera.sectionClipY =
          cmd.sectionClipY === null || cmd.sectionClipY === undefined
            ? null
            : Math.max(-5, Math.min(5, Number(cmd.sectionClipY)));
        break;
      }
      case "set_renderer": {
        if (cmd.renderer === "2d" || cmd.renderer === "3d") {
          s.activeRenderer = cmd.renderer;
          s.fallbackActive = false;
          s.fallbackReason = undefined;
        }
        break;
      }
      case "trigger_2d_fallback": {
        s.activeRenderer = "2d";
        s.fallbackActive = true;
        s.fallbackReason = cmd.fallbackReason ?? "WebGL context unavailable — switched gracefully to 2D renderer.";
        break;
      }
      case "play": {
        s.playback.playing = !s.playback.reducedMotion;
        break;
      }
      case "pause": {
        s.playback.playing = false;
        break;
      }
      case "resume": {
        s.playback.playing = !s.playback.reducedMotion;
        break;
      }
      case "set_speed": {
        s.playback.speed = Math.max(0.25, Math.min(4, Number(cmd.speed ?? 1)));
        break;
      }
      case "set_exploded": {
        s.playback.explodedFactor = Math.max(0, Math.min(1, Number(cmd.explodedFactor ?? 0)));
        break;
      }
      case "set_reduced_motion": {
        s.playback.reducedMotion = Boolean(cmd.reducedMotion);
        if (s.playback.reducedMotion) s.playback.playing = false;
        break;
      }
      case "step": {
        const dt = Math.max(50, Math.min(5000, Number(cmd.stepMs ?? 500))) * s.playback.speed;
        s.playback.currentTimeMs = (s.playback.currentTimeMs + dt) % s.playback.durationMs;
        this.applySpatialAnimationAtTime(s);
        break;
      }
      case "replay": {
        s.playback.currentTimeMs = 0;
        s.playback.playing = !s.playback.reducedMotion;
        this.applySpatialAnimationAtTime(s);
        break;
      }
      case "reset": {
        rec.scene = structuredClone(rec.initialScene);
        return structuredClone(rec.scene);
      }
      case "sync_simulation_step":
      case "update_simulation_param": {
        if (s.simulationSessionId) {
          const m82 = getSharedM82Runtime();
          const updatedSim =
            cmd.action === "update_simulation_param"
              ? m82.controlSession(s.simulationSessionId, {
                  action: "update_parameters",
                  parameters: cmd.simParameters ?? {},
                })
              : m82.controlSession(s.simulationSessionId, {
                  action: cmd.simSteps && cmd.simSteps > 1 ? "run_steps" : "step_forward",
                  steps: cmd.simSteps ?? 1,
                });

          s.simulationOutputs = updatedSim.observableOutputs;
          if (s.conceptId === "bitcoin_proof_of_work") {
            const rebuilt = buildBitcoinSpatialScene(updatedSim.currentState as unknown as BitcoinSimState);
            s.objects = rebuilt.objects;
            s.connections = rebuilt.connections;
            s.annotations = rebuilt.annotations;
          } else if (s.conceptId === "artificial_neural_network") {
            const rebuilt = buildNeuralSpatialScene(updatedSim.currentState as unknown as NeuralSimState);
            s.objects = rebuilt.objects;
            s.connections = rebuilt.connections;
            s.annotations = rebuilt.annotations;
          }
        }
        break;
      }
    }

    s.validation = validateM83UniversalScene(s);
    s.performance.buildMs = Number((performance.now() - t0).toFixed(3));
    s.performance.geometryCacheHits = this.geometryCache.hits;
    s.performance.disposedResources = this.geometryCache.disposedCount;
    return structuredClone(s);
  }

  private applySpatialAnimationAtTime(scene: M83UniversalScene): void {
    const tSec = scene.playback.currentTimeMs / 1000;
    if (scene.conceptId === "solar_system_orbital") {
      const rebuilt = buildSolarSystemSpatialScene(scene.playback.currentTimeMs);
      scene.objects = rebuilt.objects;
      scene.connections = rebuilt.connections;
      return;
    }
    if (scene.conceptId === "dna_double_helix") {
      // Rotate DNA helix gently around Y axis by updating camera azimuth or strand coordinates
      const angle = tSec * 0.65;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const base = buildDnaSpatialScene();
      scene.objects = base.objects.map((o) => {
        const { x, y, z } = o.transform.position;
        return {
          ...o,
          transform: {
            ...o.transform,
            position: {
              x: Number((x * cos - z * sin).toFixed(3)),
              y,
              z: Number((x * sin + z * cos).toFixed(3)),
            },
          },
        };
      });
      return;
    }
    for (const track of scene.animations) {
      if (track.kind === "rotate") {
        const obj = scene.objects.find((o) => o.id === track.targetObjectId);
        if (obj) {
          obj.transform.rotationRad.y = Number((tSec * Number(track.params.speedRadPerSec ?? 1)).toFixed(3));
        }
      }
    }
  }

  public renderArtifact(
    experienceId: string,
    format: "svg" | "png" | "video_adapter"
  ): {
    format: string;
    contentType: string;
    svg?: string;
    pngBase64?: string;
    pngBytes?: number;
    trianglesRasterized?: number;
    videoAdapter?: ReturnType<typeof exportM83ForVideoPipeline>;
    durationMs: number;
  } {
    const rec = this.store.get(experienceId);
    if (!rec) throw new Error(`Experience "${experienceId}" not found.`);
    const s = rec.scene;

    if (format === "svg" || s.activeRenderer === "2d") {
      const out = renderM83SceneTo2DSvg(s);
      return { format: "svg", contentType: "image/svg+xml", svg: out.svg, durationMs: out.durationMs };
    }
    if (format === "video_adapter") {
      const t0 = performance.now();
      return {
        format: "video_adapter",
        contentType: "application/json",
        videoAdapter: exportM83ForVideoPipeline(s, this.geometryCache),
        durationMs: Number((performance.now() - t0).toFixed(3)),
      };
    }
    const out = renderM83SceneTo3DPng(s, this.geometryCache);
    return {
      format: "png",
      contentType: "image/png",
      pngBase64: out.png.toString("base64"),
      pngBytes: out.png.length,
      trianglesRasterized: out.trianglesRasterized,
      durationMs: out.durationMs,
    };
  }

  public disposeExperience(experienceId: string): {
    disposed: boolean;
    remainingExperiences: number;
    geometryCacheDisposed: number;
  } {
    const existed = this.store.delete(experienceId);
    if (existed) this.disposedExperiencesCount += 1;
    const geometryCacheDisposed = this.store.size === 0 ? this.geometryCache.disposeAll() : 0;
    return {
      disposed: existed,
      remainingExperiences: this.store.size,
      geometryCacheDisposed,
    };
  }

  public getResourceStats() {
    return {
      activeExperiences: this.store.size,
      disposedExperiences: this.disposedExperiencesCount,
      cachedGeometries: this.geometryCache.size(),
      geometryCacheHits: this.geometryCache.hits,
      geometryCacheDisposed: this.geometryCache.disposedCount,
    };
  }
}

let sharedM83: M83UniversalExperienceEngine | null = null;
export function getSharedM83Engine(): M83UniversalExperienceEngine {
  if (!sharedM83) sharedM83 = new M83UniversalExperienceEngine();
  return sharedM83;
}
