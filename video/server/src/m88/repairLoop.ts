/**
 * M8.8 — Controlled, Bounded Automatic Issue Detection & Repair Loop
 *
 * Rules:
 *  - Preserves original experience untouched.
 *  - Bounded iterations (default 3, hard cap 5) — prevents infinite repair loops.
 *  - Only applies safe deterministic AUTO_FIX actions; never silently alters user topic or learning objectives.
 *  - Revalidates after every repair attempt — NEVER claims an issue is resolved unless revalidation confirms it.
 */
import { clampSubtitleCuesToMediaCap } from "../pipeline/subtitleTiming.js";
import { M86ExperimentController, getM86ModelSummary } from "../m86/index.js";
import type { M87ComposedExperience } from "../m87/types.js";
import { computeM88QualityScoreAndGates } from "./scoringAndGates.js";
import type {
  M88RepairAttempt,
  M88ValidationContext,
  M88ValidationIssue,
} from "./types.js";
import { M88_VALIDATOR_REGISTRY } from "./validators.js";

function inferCanonicalModelId(topic: string): string | null {
  const f = topic.toLowerCase();
  if (/bitcoin|proof of work|sha-?256/.test(f)) return "sim_bitcoin_pow";
  if (/neural|backprop|perceptron/.test(f)) return "sim_neural_network_ff";
  if (/a\*|astar|pathfinding/.test(f)) return "sim_astar_pathfinding";
  if (/\bdna\b|adn|double helix/.test(f)) return "bio_dna_replication";
  if (/projectile|ballistic/.test(f)) return "phys_projectile_motion";
  return null;
}

function applySafeAutoFix(exp: M87ComposedExperience, issue: M88ValidationIssue): { applied: boolean; description: string } {
  switch (issue.code) {
    case "SUBTITLE_EXCEEDS_DURATION":
    case "SUBTITLE_OVERLAP": {
      for (const sc of exp.scenes) {
        if (issue.sceneId && sc.sceneId !== issue.sceneId) continue;
        const clamped = clampSubtitleCuesToMediaCap(sc.subtitleCues, sc.durationSec);
        let prevEnd = 0;
        sc.subtitleCues = clamped.map((c, idx) => {
          const start = Number(Math.max(prevEnd, c.startSec).toFixed(3));
          const end = Number(Math.min(sc.durationSec, Math.max(start + 0.1, c.endSec)).toFixed(3));
          prevEnd = end;
          return {
            cueId: `${sc.sceneId}-cue-${idx + 1}`,
            sceneId: sc.sceneId,
            segmentId: sc.narrationSegments[0]?.segmentId ?? `${sc.sceneId}-nar-1`,
            text: c.text,
            startSec: start,
            endSec: end,
            safeZone: "bottom_center",
            preservesNotation: true,
          };
        });
      }
      return { applied: true, description: `Clamped and normalized subtitle cues for ${issue.sceneId ?? "all scenes"}.` };
    }

    case "TIMELINE_RANGE_MISMATCH":
    case "TIMELINE_DURATION_DRIFT": {
      let cursor = 0;
      exp.timeline.sceneTimeRanges = exp.scenes.map((s, idx) => {
        const startSec = Number(cursor.toFixed(3));
        const endSec = Number((cursor + s.durationSec).toFixed(3));
        cursor = endSec;
        return { sceneId: s.sceneId, sceneIndex: idx, startSec, endSec, executionPolicy: s.executionPolicy };
      });
      exp.timeline.totalEstimatedDurationSec = Number(cursor.toFixed(3));
      return { applied: true, description: `Rebuilt contiguous timeline ranges (total=${exp.timeline.totalEstimatedDurationSec}s).` };
    }

    case "INVALID_AUDIO_VOLUME": {
      for (const tr of exp.audioTracks) {
        tr.volume = Number.isFinite(tr.volume) ? Math.max(0, Math.min(1, tr.volume)) : 0.8;
      }
      return { applied: true, description: "Clamped all audio track volumes into valid [0, 1] range." };
    }

    case "INVALID_PHYSICAL_UNIT": {
      for (const sess of Object.values(exp.controllerSessions)) {
        if (sess.modelId === "phys_projectile_motion") {
          const gp = sess.parameters.find((p) => p.id === "g");
          if (gp) gp.unit = "m/s²";
        }
      }
      return { applied: true, description: 'Restored canonical SI unit "m/s²" on gravity parameter g.' };
    }

    case "BROKEN_PARAMETER_BINDING": {
      for (const b of exp.parameterBindings) {
        const summary = getM86ModelSummary(b.modelId);
        if (!summary) continue;
        const allowed = new Set(summary.parameters.map((p) => p.id));
        b.parameterIds = b.parameterIds.filter((pid) => allowed.has(pid));
      }
      return { applied: true, description: "Pruned invalid parameter IDs from bindings against canonical model schema." };
    }

    case "STALE_SIMULATION_STATE": {
      const ctl = new M86ExperimentController();
      for (const [sid, sess] of Object.entries(exp.controllerSessions)) {
        if (sess.lastComputedRevision < sess.activeRevision) {
          const fresh = ctl.createSession({ modelId: sess.modelId, initialParameters: sess.currentValues, seed: sess.seed });
          sess.outputs = fresh.outputs;
          sess.visualization = fresh.visualization;
          sess.lastComputedRevision = sess.activeRevision;
          exp.controllerSessions[sid] = sess;
        }
      }
      return { applied: true, description: "Recomputed stale controller session at activeRevision using real M8.6 engine." };
    }

    case "WRONG_MODEL_FOR_TOPIC": {
      const canonicalModelId = inferCanonicalModelId(exp.topic);
      if (!canonicalModelId) {
        return { applied: false, description: "No unambiguous canonical model ID; requires human review." };
      }
      for (const sc of exp.scenes) {
        if (issue.sceneId && sc.sceneId !== issue.sceneId) continue;
        if (sc.modelBinding) sc.modelBinding.modelId = canonicalModelId;
      }
      return { applied: true, description: `Rebound scene ${issue.sceneId ?? "all"} modelId to canonical "${canonicalModelId}".` };
    }

    default:
      return { applied: false, description: `Issue "${issue.code}" requires ${issue.recommendedAction} (automatic modification not permitted).` };
  }
}

export function runControlledM88RepairLoop(
  originalExperience: M87ComposedExperience,
  options?: { maxIterations?: number; validationContext?: M88ValidationContext }
): {
  originalExperience: M87ComposedExperience;
  repairedExperience: M87ComposedExperience;
  repairHistory: M88RepairAttempt[];
} {
  const maxIter = Math.max(1, Math.min(5, options?.maxIterations ?? 3));
  const preservedOriginal = structuredClone(originalExperience);
  const working = structuredClone(originalExperience);
  const repairHistory: M88RepairAttempt[] = [];

  for (let iter = 1; iter <= maxIter; iter++) {
    const valResults = M88_VALIDATOR_REGISTRY.map((v) => v.run(working, options?.validationContext));
    const allIssues = valResults.flatMap((v) => v.issues);
    const autoFixable = allIssues.filter((i) => i.recommendedAction === "AUTO_FIX");
    if (autoFixable.length === 0) break;

    let anyApplied = false;
    for (const issue of autoFixable) {
      const res = applySafeAutoFix(working, issue);
      if (res.applied) anyApplied = true;
      // Revalidate immediately after applying fix
      const afterVals = M88_VALIDATOR_REGISTRY.map((v) => v.run(working, options?.validationContext));
      const afterScored = computeM88QualityScoreAndGates(afterVals, options?.validationContext?.customWeights);
      const stillPresent = afterVals
        .flatMap((v) => v.issues)
        .some((i) => i.code === issue.code && i.sceneId === issue.sceneId);

      repairHistory.push({
        iteration: iter,
        issueCode: issue.code,
        sceneId: issue.sceneId,
        actionType: issue.recommendedAction,
        applied: res.applied,
        description: res.description,
        revalidatedStatus: afterScored.overallStatus,
        resolved: res.applied && !stillPresent,
        timestamp: new Date().toISOString(),
      });
    }
    if (!anyApplied) break;
  }

  working.updatedAt = new Date().toISOString();
  return {
    originalExperience: preservedOriginal,
    repairedExperience: working,
    repairHistory,
  };
}
