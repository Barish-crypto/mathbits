/**
 * M4.4 Phase F — Camera & Cinematic Storytelling Language.
 *
 * Implements the 7-beat educational visual storytelling pattern,
 * domain-aware shot selection, and safe keyframed camera tracks
 * prioritizing scientific clarity over decorative effects.
 */
import type { DomainId } from "../domains/types.js";
import type {
  M44AnimationTrack,
  M44CameraMove,
  M44Keyframe,
  M44SceneSegment,
  M44ShotType,
  M44StoryBeat,
} from "./types.js";

export const M44_STORYTELLING_BEATS: readonly M44StoryBeat[] = [
  "introduce_question",
  "establish_context",
  "reveal_mechanism",
  "visualize_difficult_concept",
  "show_transformation",
  "explain_result",
  "summarize_insight",
] as const;

export interface M44CompositionChoice {
  beat: M44StoryBeat;
  shotType: M44ShotType;
  cameraMove: M44CameraMove;
  zoomTarget: number;
  panOffsetX: number;
  panOffsetY: number;
  educationalPurpose: string;
}

/**
 * Select camera shot & composition based on domain + educational beat.
 * Clarity takes priority over decoration; zoom stays safely bounded [0.95, 1.24].
 */
export function selectVisualComposition(
  domainId: DomainId,
  beat: M44StoryBeat
): M44CompositionChoice {
  switch (beat) {
    case "introduce_question":
      return {
        beat,
        shotType: "establishing",
        cameraMove: "zoom_in",
        zoomTarget: 1.0,
        panOffsetX: 0,
        panOffsetY: 0,
        educationalPurpose: "Frame the core question cleanly within full canvas.",
      };
    case "establish_context":
      return {
        beat,
        shotType: "wide",
        cameraMove: "static",
        zoomTarget: 1.0,
        panOffsetX: 0,
        panOffsetY: 0,
        educationalPurpose:
          domainId === "mathematics"
            ? "Establish coordinate axes, scale, and domain bounds."
            : domainId === "physics"
              ? "Establish spatial reference frame, ground plane, and gravity vector."
              : "Establish structural overview and key components.",
      };
    case "reveal_mechanism":
      return {
        beat,
        shotType: "medium",
        cameraMove: domainId === "physics" || domainId === "biology" ? "orbit" : "pan",
        zoomTarget: 1.06,
        panOffsetX: 0,
        panOffsetY: -10,
        educationalPurpose: "Draw attention to the underlying physical/mathematical mechanism.",
      };
    case "visualize_difficult_concept":
      return {
        beat,
        shotType: "close_up",
        cameraMove: "focus_shift",
        zoomTarget: 1.14,
        panOffsetX: 0,
        panOffsetY: -18,
        educationalPurpose:
          domainId === "mathematics"
            ? "Close-up on vertex, roots, and instantaneous tangent slope."
            : domainId === "biology"
              ? "Close-up on replication fork strand separation and A-T / C-G pairing."
              : "Close-up on vector decomposition and critical transition state.",
      };
    case "show_transformation":
      return {
        beat,
        shotType: "tracking",
        cameraMove: "dolly",
        zoomTarget: 1.08,
        panOffsetX: 0,
        panOffsetY: -8,
        educationalPurpose: "Track dynamic state evolution smoothly across timeline.",
      };
    case "explain_result":
      return {
        beat,
        shotType: "medium",
        cameraMove: "zoom_out",
        zoomTarget: 1.03,
        panOffsetX: 0,
        panOffsetY: 0,
        educationalPurpose: "Connect quantitative result back to equations and model invariants.",
      };
    case "summarize_insight":
    default:
      return {
        beat: "summarize_insight",
        shotType: "wide",
        cameraMove: "static",
        zoomTarget: 1.0,
        panOffsetX: 0,
        panOffsetY: 0,
        educationalPurpose: "Return to full overview so viewer retains the complete mental model.",
      };
  }
}

/**
 * Distribute 7 contiguous educational beats across `durationSec` cleanly with zero gaps.
 */
export function buildSevenBeatSegments(opts: {
  domainId: DomainId;
  durationSec: number;
  titles: Record<M44StoryBeat, { title: string; subtitle: string; equationLines?: string[]; highlight?: number }>;
}): M44SceneSegment[] {
  const weights = [0.11, 0.13, 0.16, 0.19, 0.17, 0.13, 0.11];
  const segments: M44SceneSegment[] = [];
  let cursor = 0;
  for (let i = 0; i < M44_STORYTELLING_BEATS.length; i++) {
    const beat = M44_STORYTELLING_BEATS[i]!;
    const comp = selectVisualComposition(opts.domainId, beat);
    const isLast = i === M44_STORYTELLING_BEATS.length - 1;
    const dur = isLast
      ? Number((opts.durationSec - cursor).toFixed(3))
      : Number((opts.durationSec * (weights[i] ?? 0.14)).toFixed(3));
    const startSec = Number(cursor.toFixed(3));
    const endSec = isLast ? opts.durationSec : Number((cursor + dur).toFixed(3));
    cursor = endSec;
    const copy = opts.titles[beat];
    segments.push({
      segmentId: `seg-${i + 1}-${beat}`,
      beat,
      startSec,
      endSec,
      shotType: comp.shotType,
      cameraMove: comp.cameraMove,
      title: copy.title,
      subtitle: copy.subtitle,
      equationLines: copy.equationLines,
      highlightEquationLine: copy.highlight,
      transitionIn: i === 0 ? { kind: "fade", durationSec: 0.45 } : { kind: "none", durationSec: 0 },
      transitionOut: isLast ? { kind: "fade", durationSec: 0.45 } : { kind: "none", durationSec: 0 },
    });
  }
  return segments;
}

/**
 * Build gentle, clarity-preserving 2D camera tracks from segment compositions.
 */
export function buildCamera2DTracks(
  domainId: DomainId,
  segments: M44SceneSegment[]
): M44AnimationTrack[] {
  const zoomKfs: M44Keyframe[] = segments.map((s) => ({
    tSec: Number(((s.startSec + s.endSec) * 0.5).toFixed(3)),
    value: selectVisualComposition(domainId, s.beat).zoomTarget,
    easing: "easeInOutCubic",
  }));
  const panYKfs: M44Keyframe[] = segments.map((s) => ({
    tSec: Number(((s.startSec + s.endSec) * 0.5).toFixed(3)),
    value: selectVisualComposition(domainId, s.beat).panOffsetY,
    easing: "easeInOutQuad",
  }));

  if (zoomKfs.length) {
    zoomKfs.unshift({ tSec: 0, value: 1.0, easing: "linear" });
    zoomKfs.push({ tSec: segments[segments.length - 1]!.endSec, value: 1.0, easing: "easeOutCubic" });
  }
  if (panYKfs.length) {
    panYKfs.unshift({ tSec: 0, value: 0, easing: "linear" });
    panYKfs.push({ tSec: segments[segments.length - 1]!.endSec, value: 0, easing: "easeOutCubic" });
  }

  return [
    { id: "cam2d-zoom", targetId: "camera2D", property: "cameraZoom", keyframes: zoomKfs },
    { id: "cam2d-y", targetId: "camera2D", property: "cameraY", keyframes: panYKfs },
  ];
}
