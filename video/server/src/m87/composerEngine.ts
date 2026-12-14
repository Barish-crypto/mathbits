/**
 * M8.7 — Unified Multi-Modal Experience Composer & Timeline Synchronization Engine
 *
 * Orchestrates:
 *  - Semantic planning (M7.9/M7.10/M8.1)
 *  - Real model binding & live parameter controls (M8.6 -> M8.2 / M8.4 / M8.5)
 *  - Spatial 2D/3D planning (M8.3)
 *  - Audio capability & subtitle synchronization (M7.8 + pipeline/subtitleTiming.ts)
 *  - Unified timeline playback (Play, Pause, Resume, Stop, Seek, Speed, Scrub, Scene Navigation, Restart)
 *  - Independent subsystem failure isolation & One-Click Create workflow
 */
import crypto from "node:crypto";
import { M86ExperimentController, getM86ModelSummary } from "../m86/index.js";
import {
  buildSceneNarrationAndSubtitles,
  resolveM87AudioCapability,
} from "./audioAndSubtitles.js";
import {
  M87_TEMPLATE_REGISTRY,
  buildSemanticExperiencePlan,
} from "./templatesAndPlanner.js";
import {
  M87_SCHEMA_VERSION,
  type M87ComposedExperience,
  type M87ComposedScene,
  type M87InteractionPoint,
  type M87SubsystemFailure,
  type M87TemplateDefinition,
  type M87TimelineState,
} from "./types.js";
import { validateM87Experience } from "./validator.js";
import type { P1CreativeDirection, P1SceneDirection } from "../p1/types.js";

const MAX_EXPERIENCES = 64;

const CANONICAL_SKILLS_FOR_COMPOSER = [
  "supreme-ai-orchestrator",
  "algorithm-researcher",
  "scientific-accuracy-fact-checker",
  "educational-scriptwriter",
  "storyboard-architect",
  "algorithm-animator",
  "audio-narration-engineer",
  "interactive-learning-experience-designer",
  "universal-qa-engineer",
];

function computeTimelineRanges(scenes: M87ComposedScene[]): {
  ranges: M87TimelineState["sceneTimeRanges"];
  totalDuration: number;
} {
  const ranges: M87TimelineState["sceneTimeRanges"] = [];
  let cursor = 0;
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i]!;
    const startSec = Number(cursor.toFixed(3));
    const endSec = Number((cursor + s.durationSec).toFixed(3));
    ranges.push({
      sceneId: s.sceneId,
      sceneIndex: i,
      startSec,
      endSec,
      executionPolicy: s.executionPolicy,
    });
    cursor = endSec;
  }
  return { ranges, totalDuration: Number(cursor.toFixed(3)) };
}

export function applyP1CreativeDirection(
  experience: M87ComposedExperience,
  direction: P1CreativeDirection
): M87ComposedExperience {
  const cloned = structuredClone(experience);
  cloned.creativeDirection = direction;
  cloned.scenes = cloned.scenes.map((scene, index) => {
    const base = direction.sceneDirections[index] ?? direction.sceneDirections[index % direction.sceneDirections.length];
    if (index < direction.sceneDirections.length) {
      return { ...scene, creativeDirection: base };
    }
    const extension: P1SceneDirection = {
      sceneIndex: index,
      objective: `Show ${scene.title} for ${scene.conceptsCovered.join(", ")}.`,
      visualMedium: base.visualMedium,
      visualMetaphor: `${base.visualMetaphor} (extended to ${scene.title}).`,
      camera: base.camera,
      lightingColor: base.lightingColor,
      transition: base.transition,
      pacing: base.pacing,
      rationale: `Extends the P1 creative identity to M8.7 scene ${index + 1} (${scene.title}) while keeping the same visual language and accuracy constraints.`,
    };
    return { ...scene, creativeDirection: extension };
  });
  cloned.updatedAt = new Date().toISOString();
  cloned.validation = validateM87Experience(cloned);
  return cloned;
}

export class M87ExperienceComposerEngine {
  private readonly experiences = new Map<string, M87ComposedExperience>();
  private readonly controller = new M86ExperimentController();

  public listTemplates(): M87TemplateDefinition[] {
    return Object.values(M87_TEMPLATE_REGISTRY);
  }

  public listExperiences(): Array<{
    experienceId: string;
    title: string;
    topic: string;
    domain: string;
    templateId: string;
    sceneCount: number;
    valid: boolean;
    createdAt: string;
  }> {
    return Array.from(this.experiences.values()).map((e) => ({
      experienceId: e.experienceId,
      title: e.title,
      topic: e.topic,
      domain: e.domain,
      templateId: e.templateId,
      sceneCount: e.scenes.length,
      valid: e.validation.valid,
      createdAt: e.createdAt,
    }));
  }

  public getExperience(experienceId: string): M87ComposedExperience | undefined {
    const found = this.experiences.get(experienceId);
    return found ? structuredClone(found) : undefined;
  }

  public deleteExperience(experienceId: string): boolean {
    const exp = this.experiences.get(experienceId);
    if (!exp) return false;
    for (const sid of Object.keys(exp.controllerSessions)) {
      this.controller.disposeSession(sid);
    }
    return this.experiences.delete(experienceId);
  }

  /**
   * One-Click Multi-Modal Experience Composition:
   * Topic -> M7.9/M7.10 Semantic -> Planner -> M8.6 Real Models -> M8.3 Spatial -> M7.8 Audio + Subtitles -> Validation
   */
  public async composeFromTopic(params: {
      topic: string;
      audienceLevel?: "beginner" | "intermediate" | "advanced";
      simulateAudioFailure?: boolean;
      simulateModelFailure?: boolean;
      /** P1 creative direction; when supplied, scene-level instructions are attached and revalidated. */
      creativeDirection?: P1CreativeDirection;
    }): Promise<M87ComposedExperience> {
    const rawTopic = String(params.topic || "").trim();
    if (rawTopic.length < 2) {
      throw new Error("Topic must be at least 2 characters.");
    }

    if (this.experiences.size >= MAX_EXPERIENCES) {
      const oldest = this.experiences.keys().next().value;
      if (oldest) this.deleteExperience(oldest);
    }

    const plan = buildSemanticExperiencePlan(rawTopic, {
      audienceLevel: params.audienceLevel ?? "intermediate",
    });

    const experienceId = `m87-exp-${crypto.randomBytes(5).toString("hex")}`;
    const failures: M87SubsystemFailure[] = [];

    // Resolve audio capability with honest fallback (NEVER fabricate audio files)
    const audioCap = await resolveM87AudioCapability({
      simulateAudioFailure: params.simulateAudioFailure,
      domain: plan.domain,
    });
    if (audioCap.failure) failures.push(audioCap.failure);

    const controllerSessions: M87ComposedExperience["controllerSessions"] = {};
    const parameterBindings: M87ComposedExperience["parameterBindings"] = [];
    const modelSessionByModelId = new Map<string, string>();

    const scenes: M87ComposedScene[] = [];

    for (let i = 0; i < plan.scenes.length; i++) {
      const bp = plan.scenes[i]!;
      const sceneId = `${experienceId}-sc-${i + 1}-${bp.sceneKey}`;
      const objective = plan.learningObjectives[bp.objectiveIndex] ?? plan.learningObjectives[0]!;

      // Build narration + synced subtitles
      const audioSub = buildSceneNarrationAndSubtitles({
        sceneId,
        scriptText: bp.narrationScript,
        sceneDurationSec: bp.durationSec,
        voiceProfile: audioCap.selectedVoice,
        providerName: audioCap.providerName,
        audioStatus: audioCap.audioStatus,
        fallbackReason: audioCap.fallbackReason,
      });
      failures.push(...audioSub.failures);

      // Bind real M8.6 controller session per distinct model (isolated failure handling)
      let boundSessionId: string | null = null;
      let resolvedParamIds = [...bp.interactiveParameterIds];

      if (bp.modelBinding) {
        try {
          if (params.simulateModelFailure) {
            throw new Error(`Simulated unavailable model "${bp.modelBinding.modelId}".`);
          }
          const modelSummary = getM86ModelSummary(bp.modelBinding.modelId);
          if (!modelSummary) {
            throw new Error(`Model "${bp.modelBinding.modelId}" not registered in M8.6.`);
          }
          if (resolvedParamIds.length === 0) {
            resolvedParamIds = modelSummary.parameters.slice(0, 3).map((p) => p.id);
          }

          let sid = modelSessionByModelId.get(bp.modelBinding.modelId);
          if (!sid) {
            const created = this.controller.createSession({
              modelId: bp.modelBinding.modelId,
              initialParameters: bp.modelBinding.initialParameters,
              updateMode: "live",
            });
            const finalSess =
              bp.modelBinding.recommendedSteps && bp.modelBinding.recommendedSteps > 0
                ? this.controller.control(created.sessionId, {
                    action: "start",
                    steps: bp.modelBinding.recommendedSteps,
                  })
                : created;
            sid = finalSess.sessionId;
            modelSessionByModelId.set(bp.modelBinding.modelId, sid);
            controllerSessions[sid] = finalSess;
          }
          boundSessionId = sid;
          parameterBindings.push({
            sceneId,
            modelId: bp.modelBinding.modelId,
            parameterIds: resolvedParamIds,
            controllerSessionId: sid,
          });
        } catch (err) {
          failures.push({
            failureId: `m87-fail-model-${sceneId}`,
            subsystem: "model_binding",
            sceneId,
            severity: "error",
            code: "MODEL_BINDING_UNAVAILABLE",
            message: err instanceof Error ? err.message : String(err),
            fallbackApplied: "scene_continues_with_explanation_and_captions",
            recoverable: true,
            timestamp: new Date().toISOString(),
          });
        }
      }

      const interactionPoints: M87InteractionPoint[] =
        bp.modelBinding && boundSessionId
          ? [
              {
                interactionId: `${sceneId}-int-1`,
                label: `Adjust ${resolvedParamIds.slice(0, 2).join(" & ") || "Parameters"}`,
                description: `Live M8.6 parameter control bound directly to real model ${bp.modelBinding.modelId}.`,
                modelId: bp.modelBinding.modelId,
                parameterIds: resolvedParamIds,
                actionType: "parameter_adjust",
                blocksAutoAdvance: bp.blocksAutoAdvance,
              },
            ]
          : [];

      const renderMode: M87ComposedScene["visualComposition"]["renderMode"] =
        plan.spatial3DPlan.mode === "3d"
          ? "3d"
          : plan.spatial3DPlan.mode === "hybrid_2d_3d"
            ? "hybrid_2d_3d"
            : "2d";

      scenes.push({
        sceneId,
        order: i + 1,
        title: bp.title,
        purpose: bp.purpose,
        learningObjectiveId: objective.objectiveId,
        conceptsCovered: [...bp.concepts],
        executionPolicy: bp.executionPolicy,
        durationSec: bp.durationSec,
        layout: bp.layout,
        visualComposition: {
          renderMode,
          visualizationType: plan.semanticContext.visualizationType,
          primaryVisualElement: bp.primaryVisualElement,
          linkedToRealModel: Boolean(boundSessionId),
          explanatoryIllustrationNote: boundSessionId
            ? undefined
            : "Model binding unavailable; showing explanatory context and captions without fabricated results.",
          spatial3DSummary: {
            mode: plan.spatial3DPlan.mode,
            rationale: plan.spatial3DPlan.rationale,
            webglFallbackMode: "2d",
          },
        },
        modelBinding: bp.modelBinding,
        narrationSegments: audioSub.narrationSegments,
        subtitleCues: audioSub.subtitleCues,
        interactionPoints,
        entryCondition: i === 0 ? "experience_start" : `after:${scenes[i - 1]!.sceneId}`,
        exitCondition:
          bp.executionPolicy === "user_controlled"
            ? "user_interaction_or_manual_advance"
            : bp.executionPolicy === "algorithm_driven"
              ? "algorithm_steps_completed"
              : bp.executionPolicy === "simulation_driven"
                ? "simulation_converged_or_duration_elapsed"
                : `elapsed:${bp.durationSec}s`,
        transitionIn: i === 0 ? "cut" : "crossfade",
        transitionOut: "crossfade",
      });
    }

    const { ranges, totalDuration } = computeTimelineRanges(scenes);
    const now = new Date().toISOString();
    const timeline: M87TimelineState = {
      playbackState: "IDLE",
      currentSceneIndex: 0,
      currentSceneId: scenes[0]?.sceneId ?? "",
      currentTimeSec: 0,
      totalEstimatedDurationSec: totalDuration,
      playbackSpeed: 1,
      waitingForUserInteraction: false,
      sceneTimeRanges: ranges,
      lastSyncedAt: now,
    };

    const activeControllerSessionId = Object.keys(controllerSessions)[0] ?? null;

    const exp: M87ComposedExperience = {
      schemaVersion: M87_SCHEMA_VERSION,
      experienceId,
      title: plan.title,
      description: plan.description,
      topic: rawTopic,
      domain: plan.domain,
      audienceLevel: params.audienceLevel ?? "intermediate",
      templateId: plan.templateId,
      semanticContext: plan.semanticContext,
      learningObjectives: plan.learningObjectives,
      scenes,
      timeline,
      audioTracks: audioCap.tracks,
      controllerSessions,
      activeControllerSessionId,
      parameterBindings,
      orchestrationSkillsUsed: [...CANONICAL_SKILLS_FOR_COMPOSER],
      failures,
      validation: validateM87Experience({
        topic: rawTopic,
        domain: plan.domain,
        semanticContext: plan.semanticContext,
        learningObjectives: plan.learningObjectives,
        scenes,
        timeline,
      }),
      createdAt: now,
      updatedAt: now,
    };

    this.experiences.set(experienceId, exp);
        const withCreative = params.creativeDirection
          ? applyP1CreativeDirection(exp, params.creativeDirection)
          : exp;
        this.experiences.set(experienceId, withCreative);
        return structuredClone(withCreative);
      }

      /**
       * Unified Timeline Engine Controls:
   * play, pause, resume, stop, seek, tick, next_scene, prev_scene, goto_scene, restart_scene, set_speed
   */
  public controlTimeline(
    experienceId: string,
    command: {
      action:
        | "play"
        | "pause"
        | "resume"
        | "stop"
        | "seek"
        | "tick"
        | "next_scene"
        | "prev_scene"
        | "goto_scene"
        | "restart_scene"
        | "set_speed";
      timeSec?: number;
      deltaSec?: number;
      sceneIndex?: number;
      sceneId?: string;
      playbackSpeed?: number;
      forceAdvanceUserControlled?: boolean;
    }
  ): M87ComposedExperience {
    const exp = this.experiences.get(experienceId);
    if (!exp) throw new Error(`Composed experience "${experienceId}" not found.`);
    const tl = exp.timeline;
    const syncSceneAtIndex = (idx: number) => {
      const clamped = Math.max(0, Math.min(exp.scenes.length - 1, idx));
      tl.currentSceneIndex = clamped;
      tl.currentSceneId = exp.scenes[clamped]!.sceneId;
      tl.currentTimeSec = tl.sceneTimeRanges[clamped]!.startSec;
      const binding = exp.parameterBindings.find((b) => b.sceneId === tl.currentSceneId);
      if (binding) exp.activeControllerSessionId = binding.controllerSessionId;
      tl.waitingForUserInteraction = false;
    };

    switch (command.action) {
      case "play": {
        tl.playbackState = "PLAYING";
        tl.waitingForUserInteraction = false;
        break;
      }
      case "pause": {
        if (tl.playbackState !== "PLAYING" && tl.playbackState !== "WAITING_FOR_USER") {
          throw new Error(`Cannot pause timeline from state ${tl.playbackState}.`);
        }
        tl.playbackState = "PAUSED";
        break;
      }
      case "resume": {
        if (tl.playbackState !== "PAUSED" && tl.playbackState !== "WAITING_FOR_USER") {
          throw new Error(`Cannot resume timeline from state ${tl.playbackState}.`);
        }
        tl.playbackState = "PLAYING";
        tl.waitingForUserInteraction = false;
        break;
      }
      case "stop": {
        tl.playbackState = "STOPPED";
        syncSceneAtIndex(0);
        break;
      }
      case "set_speed": {
        const sp = Number(command.playbackSpeed);
        if (!Number.isFinite(sp) || sp < 0.25 || sp > 4) {
          throw new Error("playbackSpeed must be between 0.25 and 4.");
        }
        tl.playbackSpeed = sp;
        break;
      }
      case "seek": {
        const t = Math.max(0, Math.min(tl.totalEstimatedDurationSec, Number(command.timeSec ?? 0)));
        tl.currentTimeSec = Number(t.toFixed(3));
        const hit =
          tl.sceneTimeRanges.find((r) => t >= r.startSec && t < r.endSec) ??
          tl.sceneTimeRanges[tl.sceneTimeRanges.length - 1]!;
        tl.currentSceneIndex = hit.sceneIndex;
        tl.currentSceneId = hit.sceneId;
        const binding = exp.parameterBindings.find((b) => b.sceneId === hit.sceneId);
        if (binding) exp.activeControllerSessionId = binding.controllerSessionId;
        break;
      }
      case "tick": {
        if (tl.playbackState !== "PLAYING") break;
        const dt = Math.max(0, Number(command.deltaSec ?? 1)) * tl.playbackSpeed;
        const curRange = tl.sceneTimeRanges[tl.currentSceneIndex]!;
        const curScene = exp.scenes[tl.currentSceneIndex]!;
        const nextT = Number((tl.currentTimeSec + dt).toFixed(3));

        // CRITICAL REQUIREMENT: A user_controlled scene MUST NOT auto-advance past its boundary unless explicitly allowed!
        if (
          curScene.executionPolicy === "user_controlled" &&
          nextT >= curRange.endSec &&
          !command.forceAdvanceUserControlled
        ) {
          tl.currentTimeSec = curRange.endSec;
          tl.playbackState = "WAITING_FOR_USER";
          tl.waitingForUserInteraction = true;
          break;
        }

        if (nextT >= tl.totalEstimatedDurationSec) {
          tl.currentTimeSec = tl.totalEstimatedDurationSec;
          tl.playbackState = "COMPLETED";
          tl.waitingForUserInteraction = false;
          break;
        }

        tl.currentTimeSec = nextT;
        const hit = tl.sceneTimeRanges.find((r) => nextT >= r.startSec && nextT < r.endSec);
        if (hit && hit.sceneIndex !== tl.currentSceneIndex) {
          tl.currentSceneIndex = hit.sceneIndex;
          tl.currentSceneId = hit.sceneId;
          const binding = exp.parameterBindings.find((b) => b.sceneId === hit.sceneId);
          if (binding) exp.activeControllerSessionId = binding.controllerSessionId;
        }
        break;
      }
      case "next_scene": {
        syncSceneAtIndex(tl.currentSceneIndex + 1);
        if (tl.playbackState === "WAITING_FOR_USER") tl.playbackState = "PLAYING";
        break;
      }
      case "prev_scene": {
        syncSceneAtIndex(tl.currentSceneIndex - 1);
        break;
      }
      case "goto_scene": {
        const idx =
          typeof command.sceneIndex === "number"
            ? command.sceneIndex
            : exp.scenes.findIndex((s) => s.sceneId === command.sceneId);
        if (idx < 0 || idx >= exp.scenes.length) {
          throw new Error("Requested scene index or sceneId does not exist.");
        }
        syncSceneAtIndex(idx);
        break;
      }
      case "restart_scene": {
        syncSceneAtIndex(tl.currentSceneIndex);
        break;
      }
    }

    tl.lastSyncedAt = new Date().toISOString();
    exp.updatedAt = tl.lastSyncedAt;
    return structuredClone(exp);
  }

  /**
   * Real interactive model manipulation through M8.6 controller synchronized with the composed experience!
   */
  public interactWithExperience(
    experienceId: string,
    payload: {
      sceneId?: string;
      parameters?: Record<string, unknown>;
      controlAction?: "start" | "pause" | "resume" | "stop" | "reset" | "step_forward" | "step_backward" | "restore_defaults";
      steps?: number;
      audioTrackId?: string;
      volume?: number;
      muted?: boolean;
    }
  ): M87ComposedExperience {
    const exp = this.experiences.get(experienceId);
    if (!exp) throw new Error(`Composed experience "${experienceId}" not found.`);

    // Audio track volume / mute controls
    if (payload.audioTrackId) {
      const tr = exp.audioTracks.find((t) => t.trackId === payload.audioTrackId);
      if (!tr) throw new Error(`Audio track "${payload.audioTrackId}" not found.`);
      if (typeof payload.volume === "number" && Number.isFinite(payload.volume)) {
        tr.volume = Math.max(0, Math.min(1, payload.volume));
      }
      if (typeof payload.muted === "boolean") tr.muted = payload.muted;
      exp.updatedAt = new Date().toISOString();
      return structuredClone(exp);
    }

    const targetSceneId = payload.sceneId ?? exp.timeline.currentSceneId;
    const binding =
      exp.parameterBindings.find((b) => b.sceneId === targetSceneId) ??
      (exp.activeControllerSessionId
        ? exp.parameterBindings.find((b) => b.controllerSessionId === exp.activeControllerSessionId)
        : undefined);

    if (!binding) {
      throw new Error(`No live M8.6 model binding available for scene "${targetSceneId}".`);
    }

    let updatedSession = exp.controllerSessions[binding.controllerSessionId]!;
    if (payload.parameters && Object.keys(payload.parameters).length > 0) {
      updatedSession = this.controller.updateParameters(binding.controllerSessionId, payload.parameters, {
        forceApplyNow: true,
      });
    }
    if (payload.controlAction) {
      updatedSession = this.controller.control(binding.controllerSessionId, {
        action: payload.controlAction,
        steps: payload.steps,
      });
    }

    exp.controllerSessions[binding.controllerSessionId] = updatedSession;
    exp.activeControllerSessionId = binding.controllerSessionId;
    exp.updatedAt = new Date().toISOString();
    return structuredClone(exp);
  }

  /**
   * Edit or reorder scenes while preserving stable sceneIds & model references,
   * automatically re-running full validation.
   */
  public editExperience(
    experienceId: string,
    patch: {
      reorderSceneIds?: string[];
      updateScene?: {
        sceneId: string;
        title?: string;
        durationSec?: number;
        narrationText?: string;
        layout?: M87ComposedScene["layout"];
      };
    }
  ): M87ComposedExperience {
    const exp = this.experiences.get(experienceId);
    if (!exp) throw new Error(`Composed experience "${experienceId}" not found.`);

    if (patch.reorderSceneIds) {
      if (patch.reorderSceneIds.length !== exp.scenes.length) {
        throw new Error("reorderSceneIds must contain every existing sceneId exactly once.");
      }
      const byId = new Map(exp.scenes.map((s) => [s.sceneId, s]));
      const reordered: M87ComposedScene[] = [];
      for (const sid of patch.reorderSceneIds) {
        const sc = byId.get(sid);
        if (!sc) throw new Error(`Unknown sceneId "${sid}" in reorderSceneIds.`);
        reordered.push(sc);
      }
      exp.scenes = reordered.map((s, idx) => ({
        ...s,
        order: idx + 1,
        entryCondition: idx === 0 ? "experience_start" : `after:${reordered[idx - 1].sceneId}`,
        transitionIn: idx === 0 ? "cut" : "crossfade",
      }));
    }

    if (patch.updateScene) {
      const sc = exp.scenes.find((s) => s.sceneId === patch.updateScene!.sceneId);
      if (!sc) throw new Error(`Scene "${patch.updateScene.sceneId}" not found.`);
      if (patch.updateScene.title?.trim()) sc.title = patch.updateScene.title.trim();
      if (patch.updateScene.layout) sc.layout = patch.updateScene.layout;
      let durationChanged = false;
      if (typeof patch.updateScene.durationSec === "number" && patch.updateScene.durationSec >= 2) {
        const nextDur = Math.min(120, patch.updateScene.durationSec);
        if (nextDur !== sc.durationSec) {
          sc.durationSec = nextDur;
          durationChanged = true;
        }
      }
      if (typeof patch.updateScene.narrationText === "string" || durationChanged) {
        const firstNar = sc.narrationSegments[0];
        const scriptText =
          typeof patch.updateScene.narrationText === "string"
            ? patch.updateScene.narrationText
            : sc.narrationSegments.map((seg) => seg.text).join(" ");
        const rebuilt = buildSceneNarrationAndSubtitles({
          sceneId: sc.sceneId,
          scriptText,
          sceneDurationSec: sc.durationSec,
          voiceProfile: firstNar?.voiceProfile ?? "default_explainer",
          providerName: firstNar?.providerName ?? "text_fallback",
          audioStatus: firstNar?.audioStatus ?? "fallback_text_only",
          fallbackReason: firstNar?.fallbackReason,
        });
        sc.narrationSegments = rebuilt.narrationSegments;
        sc.subtitleCues = rebuilt.subtitleCues;
      }
    }

    const { ranges, totalDuration } = computeTimelineRanges(exp.scenes);
    exp.timeline.sceneTimeRanges = ranges;
    exp.timeline.totalEstimatedDurationSec = totalDuration;
    exp.timeline.currentSceneIndex = Math.min(exp.timeline.currentSceneIndex, exp.scenes.length - 1);
    exp.timeline.currentSceneId = exp.scenes[exp.timeline.currentSceneIndex]?.sceneId ?? "";
    exp.timeline.lastSyncedAt = new Date().toISOString();

    // Always re-run validation after editing!
    exp.validation = validateM87Experience(exp);
    exp.updatedAt = new Date().toISOString();
    return structuredClone(exp);
  }
}

let sharedComposer: M87ExperienceComposerEngine | null = null;
export function getSharedM87Composer(): M87ExperienceComposerEngine {
  if (!sharedComposer) sharedComposer = new M87ExperienceComposerEngine();
  return sharedComposer;
}
