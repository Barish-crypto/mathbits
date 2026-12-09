/**
 * M4.5 Phase F — Adaptive Scene Composer.
 *
 * Optimizes scene durations, subtitle timing, visual complexity, and information
 * density onto ONE authoritative contiguous timeline while preserving every
 * verified scientific claim reference and constraint.
 */
import type {
  M45AdaptiveComposition,
  M45CinematicPlan,
  M45ComposedScene,
  M45NarrativePlan,
  M45VariantConfig,
} from "./types.js";

function chunkSubtitleCues(
  sceneId: string,
  text: string,
  startSec: number,
  endSec: number
): Array<{ cueId: string; startSec: number; endSec: number; text: string }> {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const maxPerCue = 10;
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += maxPerCue) {
    chunks.push(words.slice(i, i + maxPerCue).join(" "));
  }
  const dur = Math.max(0.5, endSec - startSec);
  const per = dur / chunks.length;
  return chunks.map((chunk, i) => ({
    cueId: `${sceneId}-cue-${i + 1}`,
    startSec: Number((startSec + i * per).toFixed(2)),
    endSec: Number((i === chunks.length - 1 ? endSec : startSec + (i + 1) * per).toFixed(2)),
    text: chunk,
  }));
}

export function composeAdaptiveTimeline(opts: {
  compositionId: string;
  narrative: M45NarrativePlan;
  cinematic: M45CinematicPlan;
  targetDurationSec: number;
  fps: number;
  variantConfig?: Partial<M45VariantConfig>;
  simplifyVisuals?: boolean;
}): M45AdaptiveComposition {
  const opsLog: string[] = [];
  const targetDur = Math.max(20, opts.targetDurationSec);
  const fps = Math.max(15, opts.fps);
  const simplify = opts.simplifyVisuals ?? opts.variantConfig?.simplifyVisuals ?? false;
  const density = opts.variantConfig?.informationDensity ?? "medium";

  // Weight duration proportionally to narration word counts + pacing multiplier so
  // dense scenes naturally get more breathing room (without distorting audio!).
  const rawWeights = opts.narrative.scenes.map((sc) => {
    const wc = Math.max(10, sc.narrationDraft.trim().split(/\s+/).filter(Boolean).length);
    return wc;
  });
  const totalWeight = rawWeights.reduce((a, b) => a + b, 0) || 1;

  let cursor = 0;
  const preservedClaims = new Set<string>();
  const scenes: M45ComposedScene[] = opts.narrative.scenes.map((sc, i) => {
    const isLast = i === opts.narrative.scenes.length - 1;
    const rawDur = isLast ? targetDur - cursor : (targetDur * rawWeights[i]!) / totalWeight;
    const durationSec = Number(Math.max(4, rawDur).toFixed(2));
    const startSec = Number(cursor.toFixed(2));
    const endSec = isLast ? Number(targetDur.toFixed(2)) : Number((cursor + durationSec).toFixed(2));
    cursor = endSec;

    const words = sc.narrationDraft.trim().split(/\s+/).filter(Boolean);
    const wps = Number((words.length / Math.max(1, endSec - startSec)).toFixed(2));
    const ops: string[] = ["authoritative_timeline_aligned"];
    if (Math.abs(durationSec - sc.targetDurationSec) >= 0.4) {
      ops.push(`duration_adjusted:${sc.targetDurationSec.toFixed(1)}s->${durationSec.toFixed(1)}s`);
      opsLog.push(`${sc.sceneId}: retimed ${sc.targetDurationSec.toFixed(1)}s -> ${durationSec.toFixed(1)}s for balanced pacing`);
    }
    if (simplify) {
      ops.push("visual_complexity_simplified");
    }

    for (const cid of sc.claimIds) preservedClaims.add(cid);
    const shot = opts.cinematic.shots[i] ?? opts.cinematic.shots[0]!;
    const visualComplexity: "low" | "medium" | "high" = simplify
      ? "low"
      : density === "high"
        ? "high"
        : "medium";

    return {
      sceneId: sc.sceneId,
      index: i,
      startSec,
      endSec,
      durationSec: Number((endSec - startSec).toFixed(2)),
      narrationText: sc.narrationDraft,
      wordCount: words.length,
      wordsPerSec: wps,
      subtitleCues: chunkSubtitleCues(sc.sceneId, sc.narrationDraft, startSec, endSec),
      visualComplexity,
      claimIds: [...sc.claimIds],
      shot,
      operationsApplied: ops,
    };
  });

  if (simplify) {
    opsLog.push("Applied visual simplification across scenes while preserving all verified scientific claims.");
  }

  return {
    compositionId: opts.compositionId,
    totalDurationSec: Number(targetDur.toFixed(2)),
    fps,
    scenes,
    preservedClaimIds: Array.from(preservedClaims),
    operationsLog: opsLog,
  };
}

/**
 * Split an overly dense scene into two contiguous sub-scenes while preserving
 * claim references and authoritative timeline bounds.
 */
export function splitSceneInComposition(
  comp: M45AdaptiveComposition,
  sceneId: string
): M45AdaptiveComposition {
  const idx = comp.scenes.findIndex((s) => s.sceneId === sceneId);
  if (idx === -1) return comp;
  const target = comp.scenes[idx]!;
  const words = target.narrationText.trim().split(/\s+/).filter(Boolean);
  if (words.length < 8 || target.durationSec < 6) return comp;

  const midWord = Math.floor(words.length / 2);
  const midTime = Number(((target.startSec + target.endSec) / 2).toFixed(2));
  const textA = words.slice(0, midWord).join(" ");
  const textB = words.slice(midWord).join(" ");

  const partA: M45ComposedScene = {
    ...target,
    sceneId: `${target.sceneId}a`,
    endSec: midTime,
    durationSec: Number((midTime - target.startSec).toFixed(2)),
    narrationText: textA,
    wordCount: midWord,
    wordsPerSec: Number((midWord / Math.max(1, midTime - target.startSec)).toFixed(2)),
    subtitleCues: chunkSubtitleCues(`${target.sceneId}a`, textA, target.startSec, midTime),
    operationsApplied: [...target.operationsApplied, "scene_split_a"],
  };
  const partB: M45ComposedScene = {
    ...target,
    sceneId: `${target.sceneId}b`,
    startSec: midTime,
    durationSec: Number((target.endSec - midTime).toFixed(2)),
    narrationText: textB,
    wordCount: words.length - midWord,
    wordsPerSec: Number(((words.length - midWord) / Math.max(1, target.endSec - midTime)).toFixed(2)),
    subtitleCues: chunkSubtitleCues(`${target.sceneId}b`, textB, midTime, target.endSec),
    operationsApplied: [...target.operationsApplied, "scene_split_b"],
  };

  const nextScenes = [...comp.scenes.slice(0, idx), partA, partB, ...comp.scenes.slice(idx + 1)].map(
    (s, i) => ({ ...s, index: i })
  );

  return {
    ...comp,
    scenes: nextScenes,
    operationsLog: [...comp.operationsLog, `Split dense scene ${sceneId} into ${partA.sceneId} + ${partB.sceneId} preserving claims [${target.claimIds.join(",")}]`],
  };
}

export function validateCompositionIntegrity(comp: M45AdaptiveComposition): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!comp.scenes.length) {
    errors.push("Composition contains 0 scenes");
    return { ok: false, errors };
  }
  if (Math.abs(comp.scenes[0]!.startSec) > 0.05) {
    errors.push(`First scene starts at ${comp.scenes[0]!.startSec}s instead of 0s`);
  }
  for (let i = 0; i < comp.scenes.length; i++) {
    const s = comp.scenes[i]!;
    if (s.endSec <= s.startSec) {
      errors.push(`Scene ${s.sceneId} non-positive duration (${s.startSec}..${s.endSec})`);
    }
    if (i > 0) {
      const prev = comp.scenes[i - 1]!;
      if (Math.abs(s.startSec - prev.endSec) > 0.05) {
        errors.push(`Timeline discontinuity between ${prev.sceneId} (${prev.endSec}s) and ${s.sceneId} (${s.startSec}s)`);
      }
    }
    for (const cue of s.subtitleCues) {
      if (cue.startSec < s.startSec - 0.05 || cue.endSec > s.endSec + 0.05) {
        errors.push(`Subtitle cue ${cue.cueId} overflows scene ${s.sceneId} bounds`);
      }
    }
  }
  const lastEnd = comp.scenes[comp.scenes.length - 1]!.endSec;
  if (Math.abs(lastEnd - comp.totalDurationSec) > 0.1) {
    errors.push(`Final scene ends at ${lastEnd}s != totalDurationSec ${comp.totalDurationSec}s`);
  }
  return { ok: errors.length === 0, errors };
}
