/** M30.1 shot specification helpers: validation, deterministic shot-type/lens/composition defaults. */
import type {
  CameraKeyframe,
  CameraMovement,
  FocalLengthForShot,
  NarrativePurpose,
  ShotSpec,
  ShotType,
  ShotTypeForPurpose,
  ShotValidationIssue,
  ValidateShotSpecs,
} from "./types.js";

const GAP_TOLERANCE_SEC = 0.05;
const TOTAL_TOLERANCE_SEC = 0.1;
const LONG_SHOT_SEC = 4.5;
const MIN_FOCAL_MM = 10;
const MAX_FOCAL_MM = 200;
const KEYFRAME_EPS = 1e-6;

/** [first choice, alternative] per narrative purpose. Alternative is used to avoid repeating the previous shot type. */
export const SHOT_TYPE_BY_PURPOSE: Readonly<Record<NarrativePurpose, readonly [ShotType, ShotType]>> = {
  hook: ["close_up", "extreme_close_up"],
  context: ["establishing", "wide"],
  problem: ["medium_close_up", "point_of_view"],
  explanation: ["medium", "over_the_shoulder"],
  example: ["close_up", "macro"],
  evidence: ["macro", "close_up"],
  emphasis: ["extreme_close_up", "close_up"],
  transition: ["wide", "tracking"],
  payoff: ["medium", "wide"],
  cta: ["medium_close_up", "medium"],
};

/** 35mm-equivalent focal length per shot type; the camera module maps zoom = focal / 24. */
export const FOCAL_LENGTH_BY_SHOT_TYPE: Readonly<Record<ShotType, number>> = {
  extreme_wide: 16,
  wide: 24,
  establishing: 24,
  aerial: 24,
  tracking: 28,
  point_of_view: 28,
  medium: 35,
  over_the_shoulder: 40,
  medium_close_up: 50,
  close_up: 70,
  extreme_close_up: 100,
  macro: 100,
};

/** Choose a shot type by narrative purpose; deterministic, avoids repeating `ctx.previous`. */
export const shotTypeForPurpose: ShotTypeForPurpose = (purpose, ctx) => {
  const [first, alternative] = SHOT_TYPE_BY_PURPOSE[purpose] ?? SHOT_TYPE_BY_PURPOSE.explanation;
  const opener: ShotType = purpose === "hook" && ctx.index === 0 && !ctx.literal ? "establishing" : first;
  if (opener !== ctx.previous) return opener;
  return opener === first ? alternative : first;
};

export const focalLengthForShot: FocalLengthForShot = (shotType) => FOCAL_LENGTH_BY_SHOT_TYPE[shotType] ?? 35;

export function depthOfFieldForShot(shotType: ShotType): ShotSpec["depthOfField"] {
  switch (shotType) {
    case "extreme_wide":
    case "wide":
    case "establishing":
    case "aerial":
      return "deep";
    case "close_up":
    case "extreme_close_up":
    case "macro":
      return "shallow";
    default:
      return "medium";
  }
}

function safeIndex(index: number): number {
  return Number.isFinite(index) ? Math.abs(Math.trunc(index)) : 0;
}

/** Hook/cta keep the top free for title/captions even on tight shots; ECU/macro are centred. */
export function compositionForShot(shotType: ShotType, purpose: NarrativePurpose, index: number): ShotSpec["composition"] {
  if (purpose === "hook" || purpose === "cta") return "negative_space_top";
  switch (shotType) {
    case "extreme_close_up":
    case "macro":
    case "point_of_view":
    case "wide":
      return "centered";
    case "extreme_wide":
    case "establishing":
    case "aerial":
      return "symmetrical";
    default:
      return safeIndex(index) % 2 === 0 ? "rule_of_thirds_left" : "rule_of_thirds_right";
  }
}

const MOVEMENT_BY_SHOT_TYPE: Readonly<Record<ShotType, readonly [CameraMovement, CameraMovement]>> = {
  extreme_wide: ["pan_right", "pan_left"],
  wide: ["pan_left", "pan_right"],
  establishing: ["dolly_in", "pan_right"],
  aerial: ["crane_up", "crane_down"],
  tracking: ["tracking", "truck_right"],
  point_of_view: ["handheld_drift", "dolly_in"],
  medium: ["dolly_in", "truck_left"],
  over_the_shoulder: ["truck_left", "truck_right"],
  medium_close_up: ["push_in", "truck_right"],
  close_up: ["push_in", "tilt_up"],
  extreme_close_up: ["push_in", "tilt_down"],
  macro: ["push_in", "pan_right"],
};

/** Default non-static camera movement; hook pushes in, payoff pulls out, others alternate by index. */
export function defaultMovementFor(shotType: ShotType, purpose: NarrativePurpose, index: number): CameraMovement {
  if (purpose === "hook") return "push_in";
  if (purpose === "payoff") return "pull_out";
  const pair = MOVEMENT_BY_SHOT_TYPE[shotType] ?? MOVEMENT_BY_SHOT_TYPE.medium;
  return pair[safeIndex(index) % 2];
}

type MakeShotSpecInput = Partial<ShotSpec> &
  Pick<ShotSpec, "shotId" | "sceneId" | "segmentId" | "index" | "narrativePurpose" | "subject" | "durationSec" | "startSec" | "narrationSegment">;

/** Build a ShotSpec, filling deterministic defaults for everything not provided. */
export function makeShotSpec(partial: MakeShotSpecInput): ShotSpec {
  const provided = Object.fromEntries(Object.entries(partial).filter(([, v]) => v !== undefined)) as MakeShotSpecInput;
  const { index, narrativePurpose } = provided;
  const shotType =
    provided.shotType ??
    shotTypeForPurpose(narrativePurpose, {
      index,
      total: index + 1,
      literal: provided.visualConcept?.literal ?? true,
    });
  return {
    composition: compositionForShot(shotType, narrativePurpose, index),
    cameraMovement: defaultMovementFor(shotType, narrativePurpose, index),
    focalLengthMm: focalLengthForShot(shotType),
    depthOfField: depthOfFieldForShot(shotType),
    lighting: "natural_daylight",
    colorPalette: [],
    transitionIn: "hard_cut",
    transitionOut: "hard_cut",
    visualAssets: [],
    continuityReferences: [],
    productionMode: "2d_composition",
    ...provided,
    shotType,
  };
}

function isNonEmpty(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : "?";
}

function validateCamera(shot: ShotSpec, push: (field: string, message: string) => void): void {
  const keyframes: CameraKeyframe[] | undefined = shot.camera?.keyframes;
  if (!shot.camera) return;
  if (!Array.isArray(keyframes) || keyframes.length < 2) {
    push("camera.keyframes", "camera needs at least 2 keyframes");
    return;
  }
  keyframes.forEach((kf, i) => {
    if (!Number.isFinite(kf.t) || kf.t < 0 || kf.t > 1) push("camera.keyframes", `keyframe ${i} t must be within [0,1]`);
    else if (i > 0 && Number.isFinite(keyframes[i - 1].t) && kf.t <= keyframes[i - 1].t) {
      push("camera.keyframes", `keyframe ${i} t must be strictly greater than the previous keyframe`);
    }
    if (!Number.isFinite(kf.cx) || !Number.isFinite(kf.cy)) push("camera.keyframes", `keyframe ${i} cx/cy must be finite`);
    if (!Number.isFinite(kf.zoom) || kf.zoom < 1) push("camera.keyframes", `keyframe ${i} zoom must be finite and >= 1`);
  });
  if (Math.abs(keyframes[0].t) > KEYFRAME_EPS) push("camera.keyframes", "first keyframe t must be 0");
  if (Math.abs(keyframes[keyframes.length - 1].t - 1) > KEYFRAME_EPS) push("camera.keyframes", "last keyframe t must be 1");
}

/** Validate a shot list; errors block rendering, warnings flag weak direction. */
export const validateShotSpecs: ValidateShotSpecs = (shots, opts) => {
  const issues: ShotValidationIssue[] = [];
  const list = Array.isArray(shots) ? shots : [];
  const firstIndexById = new Map<string, number>();

  list.forEach((shot, i) => {
    const id = isNonEmpty(shot.shotId) ? shot.shotId : `#${i}`;
    const add = (severity: "error" | "warning") => (field: string, message: string) => {
      issues.push({ shotId: id, field, severity, message });
    };
    const error = add("error");
    const warn = add("warning");

    if (!isNonEmpty(shot.shotId)) error("shotId", "shotId is missing");
    else if (firstIndexById.has(shot.shotId)) error("shotId", `duplicate shotId "${shot.shotId}"`);
    else firstIndexById.set(shot.shotId, i);
    if (!isNonEmpty(shot.sceneId)) error("sceneId", "sceneId is missing");
    if (!isNonEmpty(shot.segmentId)) error("segmentId", "segmentId is missing");
    if (!isNonEmpty(shot.subject)) error("subject", "subject is empty");
    if (!Number.isFinite(shot.durationSec) || shot.durationSec <= 0) error("durationSec", "durationSec must be finite and > 0");
    if (!Number.isFinite(shot.startSec) || shot.startSec < 0) error("startSec", "startSec must be finite and >= 0");
    if (!Number.isFinite(shot.focalLengthMm) || shot.focalLengthMm < MIN_FOCAL_MM || shot.focalLengthMm > MAX_FOCAL_MM) {
      error("focalLengthMm", `focalLengthMm must be within ${MIN_FOCAL_MM}-${MAX_FOCAL_MM}`);
    }

    for (const ref of shot.continuityReferences ?? []) {
      const refIndex = firstIndexById.get(ref);
      if (refIndex === undefined || refIndex >= i) {
        const known = list.some((s) => s.shotId === ref);
        error("continuityReferences", known ? `continuity reference "${ref}" points to a later or same shot` : `continuity reference "${ref}" is unknown`);
      }
    }

    validateCamera(shot, (field, message) => error(field, message));

    if (!shot.visualAssets || shot.visualAssets.length === 0) warn("visualAssets", "shot has no visual assets");
    const confidence = shot.alignment?.confidence;
    if (confidence === "low" || confidence === "uncertain") warn("alignment", `visual alignment confidence is ${confidence}`);
    if (Number.isFinite(shot.durationSec) && shot.durationSec > LONG_SHOT_SEC) {
      warn("durationSec", `shot holds ${fmt(shot.durationSec)}s (> ${LONG_SHOT_SEC}s)`);
    }

    if (i > 0) {
      const prev = list[i - 1];
      if (Number.isFinite(shot.startSec) && Number.isFinite(prev.startSec) && shot.startSec < prev.startSec) {
        error("startSec", "shots are not sorted by startSec");
      }
      const prevEnd = prev.startSec + prev.durationSec;
      const delta = shot.startSec - prevEnd;
      if (Number.isFinite(delta) && Math.abs(delta) > GAP_TOLERANCE_SEC) {
        error("startSec", delta > 0 ? `gap of ${fmt(delta)}s after ${prev.shotId}` : `overlap of ${fmt(-delta)}s with ${prev.shotId}`);
      }
    }
  });

  warnRuns(list, "shotType", "shot type", issues);
  warnRuns(list, "cameraMovement", "camera movement", issues);

  const total = opts?.totalSec;
  if (typeof total === "number" && Number.isFinite(total)) {
    const last = list[list.length - 1];
    const end = last ? last.startSec + last.durationSec : 0;
    if (!Number.isFinite(end) || Math.abs(end - total) > TOTAL_TOLERANCE_SEC) {
      issues.push({
        shotId: last?.shotId ?? "",
        field: "durationSec",
        severity: "error",
        message: `shots end at ${fmt(end)}s but total is ${fmt(total)}s`,
      });
    }
  }
  return issues;
};

/** Warn once when the same value appears 3+ times in a row (at the third shot). */
function warnRuns(list: ShotSpec[], field: "shotType" | "cameraMovement", label: string, issues: ShotValidationIssue[]): void {
  let run = 1;
  for (let i = 1; i < list.length; i++) {
    run = list[i][field] === list[i - 1][field] ? run + 1 : 1;
    if (run === 3) {
      issues.push({
        shotId: list[i].shotId,
        field,
        severity: "warning",
        message: `same ${label} "${list[i][field]}" used 3+ times in a row`,
      });
    }
  }
}

/** One line per shot for logs. */
export function summarizeShotList(shots: ShotSpec[]): string {
  return (Array.isArray(shots) ? shots : [])
    .map((s) => `${s.shotId} ${fmt(s.startSec)}-${fmt(s.startSec + s.durationSec)}s ${s.shotType} ${s.cameraMovement} ${s.subject}`)
    .join("\n");
}
