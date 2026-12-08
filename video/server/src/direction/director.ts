/**
 * M30.1 Creative Director (A9): turns a CreativeBrief into a DirectedSequence.
 *
 * Pure planning — no network, no ffmpeg. Assets are resolved later by the
 * pipeline (shotAssets.resolveShotAssets); finalizeAfterAssets then picks
 * production modes and approves. Alignment notes are lexical-metadata checks
 * (token overlap with asset alt/tags), never image understanding.
 */
import type {
  CameraMovement,
  CameraPath,
  CreativeBrief,
  DirectedSequence,
  DirectorNote,
  EditDecision,
  MotionClass,
  NarrationSegment,
  NarrativePurpose,
  ProductionMode,
  RevisionRequest,
  ShotSpec,
  ShotType,
  StyleProfile,
  TransitionKind,
  VisualConcept,
} from "./types.js";
import {
  SHOT_TYPE_BY_PURPOSE,
  compositionForShot,
  defaultMovementFor,
  depthOfFieldForShot,
  focalLengthForShot,
  makeShotSpec,
  shotTypeForPurpose,
  validateShotSpecs,
} from "./shotSpec.js";
import { segmentNarration } from "./narrationSegments.js";
import { explainStylePick, allowStyleTransition } from "./styleProfiles.js";
import { MIN_SHOT_SEC, planEdit, rhythmStats, snapCutsToPauses } from "./editingEngine.js";
import { cameraPathForShot } from "./virtualCamera.js";
import { chooseProductionMode } from "./sceneComposer.js";
import { detectMisalignment } from "./visualAlignment.js";
import { buildDiversityReport } from "./visualDiversity.js";

export const DEFAULT_FPS = 30;
export const SPLIT_OVER_SEC = 3.2;
export const SPLIT_OVER_PAYOFF_SEC = 4.0;
export const HOOK_MAX_SEC = 2.2;
export const HOOK_TARGET_SEC = 2.0;
export const LONG_HOLD_SEC = 3.4;
export const MIN_PAYOFF_SEC = 1.2;
export const MONOTONE_CV = 0.15;
export const MAX_SHOTS_CAP = 16;
export const SEC_PER_SHOT_BUDGET = 1.6;
export const MAX_AUTO_REVISION_ROUNDS = 2;
export const QA_REGRADE_INTENSITY = 0.8;
export const MAX_RETIME_FRACTION = 0.2;
const AUTO_FIXED = "auto-fixed";
/**
 * New photos per concept: a third clock in a 7-shot reel for "24 giờ" read as repetition;
 * longer reels get one more per 4 shots. Deliberate reframes reuse a photo and do not count.
 */
export function maxShotsPerConcept(totalShots: number): number {
  return Math.max(2, Math.ceil(totalShots / 4));
}

export interface DirectOptions {
  jobId?: string;
  fps?: number;
  maxShots?: number;
  proceduralAvailable?: boolean;
}

// ───────────────────────── Vocabulary helpers ─────────────────────────

const SHOT_TYPES: readonly ShotType[] = [
  "extreme_wide", "wide", "medium", "medium_close_up", "close_up", "extreme_close_up",
  "over_the_shoulder", "point_of_view", "establishing", "tracking", "aerial", "macro",
];

const SHOT_TYPE_ALIASES: Record<string, ShotType> = {
  ews: "extreme_wide", xws: "extreme_wide", ws: "wide", wide_shot: "wide", long_shot: "wide", ls: "wide",
  ms: "medium", mid: "medium", mid_shot: "medium", medium_shot: "medium",
  mcu: "medium_close_up", medium_closeup: "medium_close_up",
  cu: "close_up", closeup: "close_up", close: "close_up", close_up_shot: "close_up",
  ecu: "extreme_close_up", xcu: "extreme_close_up", extreme_closeup: "extreme_close_up", detail: "extreme_close_up",
  ots: "over_the_shoulder", pov: "point_of_view", establishing_shot: "establishing",
  overhead: "aerial", top_down: "aerial", drone: "aerial", birds_eye: "aerial",
};

/** StoryboardAgent free-text shot type → ShotType (undefined when it does not map). */
export function storyboardShotType(hint: string | undefined): ShotType | undefined {
  if (!hint) return undefined;
  const key = hint.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (!key) return undefined;
  if ((SHOT_TYPES as readonly string[]).includes(key)) return key as ShotType;
  return SHOT_TYPE_ALIASES[key];
}

/** Deliberate reframe of the same photo: always a tighter lens than the referenced shot. */
const TIGHTER: Record<ShotType, ShotType> = {
  extreme_wide: "medium",
  establishing: "close_up",
  aerial: "medium",
  wide: "close_up",
  tracking: "close_up",
  point_of_view: "close_up",
  medium: "close_up",
  over_the_shoulder: "close_up",
  medium_close_up: "extreme_close_up",
  close_up: "extreme_close_up",
  extreme_close_up: "macro",
  macro: "extreme_close_up",
};

const FALLBACK_MOVES: readonly CameraMovement[] = [
  "dolly_in", "pan_right", "truck_left", "tilt_up", "pull_out", "pan_left", "truck_right", "tilt_down", "handheld_drift", "push_in",
];

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : "?";
}

function splitThreshold(purpose: NarrativePurpose): number {
  return purpose === "payoff" || purpose === "cta" ? SPLIT_OVER_PAYOFF_SEC : SPLIT_OVER_SEC;
}

function defaultMaxShots(durationSec: number): number {
  return Math.max(1, Math.min(MAX_SHOTS_CAP, Math.ceil(durationSec / SEC_PER_SHOT_BUDGET)));
}

/** First movement in `candidates` that is non-static and not in `avoid`. */
function pickMovement(candidates: CameraMovement[], avoid: Array<CameraMovement | undefined>): CameraMovement {
  const blocked = new Set(avoid.filter(Boolean));
  for (const m of [...candidates, ...FALLBACK_MOVES]) {
    if (m !== "static" && !blocked.has(m)) return m;
  }
  return "push_in";
}

// ───────────────────────── Pieces (pre-shot plan) ─────────────────────────

interface Piece {
  seg: NarrationSegment;
  startSec: number;
  durationSec: number;
  purpose: NarrativePurpose;
  /** Set by assignConcepts. */
  concept?: VisualConcept;
  reframeOf?: Piece;
  shotTypeOverride?: ShotType;
  movementOverride?: CameraMovement;
}

/** Split durations: hook opener is kept ≤ HOOK_TARGET_SEC; others split evenly (or by `firstRatio`). */
function splitDurations(p: Piece, parts: number, firstRatio?: number): number[] | null {
  const dur = p.durationSec;
  let out: number[];
  if (isOpener(p)) {
    const first = Math.min(HOOK_TARGET_SEC, Math.max(MIN_PAYOFF_SEC, dur * 0.45));
    const rest = (dur - first) / (parts - 1);
    out = [first, ...Array.from({ length: parts - 1 }, () => rest)];
  } else if (firstRatio && parts === 2) {
    out = [dur * firstRatio, dur * (1 - firstRatio)];
  } else {
    out = Array.from({ length: parts }, () => dur / parts);
  }
  return out.every((d) => d >= MIN_SHOT_SEC) ? out : null;
}

function splitPiece(p: Piece, parts: number, firstRatio?: number): Piece[] {
  for (let n = parts; n >= 2; n--) {
    const durs = splitDurations(p, n, firstRatio);
    if (!durs) continue;
    let t = p.startSec;
    return durs.map((d, k) => {
      const piece: Piece = { seg: p.seg, startSec: t, durationSec: d, purpose: p.purpose };
      if (k === 0) {
        piece.shotTypeOverride = p.shotTypeOverride;
        piece.movementOverride = p.movementOverride;
      }
      t += d;
      return piece;
    });
  }
  return [p];
}

function isOpener(p: Piece): boolean {
  return p.purpose === "hook" && p.startSec <= 1e-6;
}

/** Longest hold a piece would have when cut into `n` parts. */
function holdWith(p: Piece, n: number): number {
  if (isOpener(p) && n > 1) return Math.max(HOOK_TARGET_SEC, (p.durationSec - HOOK_TARGET_SEC) / (n - 1));
  return p.durationSec / n;
}

function needsSplit(p: Piece, n: number): boolean {
  if (isOpener(p) && n === 1) return p.durationSec > HOOK_MAX_SEC;
  return holdWith(p, n) > splitThreshold(p.purpose);
}

/**
 * Spend the shot budget greedily: an over-long opener first, then always the
 * beat with the longest remaining hold (max 3 shots per beat).
 */
function initialPieces(segments: NarrationSegment[], maxShots: number): Piece[] {
  const pieces: Piece[] = segments.map((seg) => ({
    seg,
    startSec: seg.startSec,
    durationSec: seg.endSec - seg.startSec,
    purpose: seg.purpose,
  }));
  const parts = new Map<Piece, number>(pieces.map((p) => [p, 1]));
  for (let budget = maxShots - pieces.length; budget > 0; budget--) {
    const open = pieces.filter((p) => parts.get(p)! < 3 && needsSplit(p, parts.get(p)!));
    if (!open.length) break;
    const pick =
      open.find((p) => isOpener(p) && parts.get(p) === 1) ??
      open.reduce((a, b) => (holdWith(b, parts.get(b)!) > holdWith(a, parts.get(a)!) ? b : a));
    parts.set(pick, parts.get(pick)! + 1);
  }
  return pieces.flatMap((p) => (parts.get(p)! > 1 ? splitPiece(p, parts.get(p)!) : [p]));
}

/**
 * Concepts per piece. Single-piece segments take the strongest literal concept
 * that differs from the previous shot's; split segments walk concepts in
 * narration order, and fall back to a deliberate reframe of their first piece
 * when the segment has fewer concepts than pieces.
 */
function assignConcepts(pieces: Piece[]): void {
  let prevKey: string | undefined;
  const uses = new Map<string, number>();
  const cap = maxShotsPerConcept(pieces.length);
  const fresh = (c: VisualConcept) => (uses.get(c.key) ?? 0) < cap;
  const use = (c: VisualConcept | undefined) => {
    if (c) uses.set(c.key, (uses.get(c.key) ?? 0) + 1);
  };
  let i = 0;
  while (i < pieces.length) {
    const seg = pieces[i]!.seg;
    let j = i;
    while (j < pieces.length && pieces[j]!.seg === seg) j++;
    const group = pieces.slice(i, j);
    const concepts = seg.concepts.length ? [...seg.concepts] : [];
    if (group.length === 1) {
      const ranked = [...concepts].sort((a, b) => Number(b.literal) - Number(a.literal) || b.confidence - a.confidence);
      group[0]!.concept =
        ranked.find((c) => c.key !== prevKey && fresh(c)) ?? ranked.find((c) => c.key !== prevKey) ?? ranked[0];
      group[0]!.reframeOf = undefined;
      use(group[0]!.concept);
    } else {
      // Concepts already used up go last; the beat reframes its first shot rather than
      // pulling a third photo of the same subject.
      const walk = concepts.filter(fresh).sort((a, b) => Number(b.literal) - Number(a.literal));
      if (walk.length > 1 && walk[0]!.key === prevKey) walk.push(walk.shift()!);
      if (!walk.length && concepts.length) walk.push(concepts[0]!);
      group.forEach((p, k) => {
        if (k < walk.length) {
          p.concept = walk[k];
          p.reframeOf = undefined;
          use(p.concept);
        } else {
          p.concept = group[0]!.concept;
          p.reframeOf = group[0];
        }
      });
    }
    prevKey = group[group.length - 1]!.concept?.key;
    i = j;
  }
}

// ───────────────────────── Shot building ─────────────────────────

interface BuildCtx {
  brief: CreativeBrief;
  style: StyleProfile;
  fps: number;
}

function storyboardHintFor(brief: CreativeBrief, seg: NarrationSegment): ShotType | undefined {
  const board = brief.storyboard ?? [];
  const entry = board.find((b) => b.sceneNumber === seg.index + 1) ?? board[seg.index];
  return storyboardShotType(entry?.shotType);
}

const TIGHTEST: ReadonlySet<ShotType> = new Set(["extreme_close_up", "macro"]);

function chooseShotType(p: Piece, i: number, total: number, prev: ShotType | undefined, ctx: BuildCtx, refType?: ShotType, reframed = false): ShotType {
  if (refType) {
    const tight = TIGHTER[refType];
    return tight !== prev ? tight : tight === "extreme_close_up" ? "macro" : "extreme_close_up";
  }
  const literal = p.concept?.literal ?? true;
  const pair = SHOT_TYPE_BY_PURPOSE[p.purpose] ?? SHOT_TYPE_BY_PURPOSE.explanation;
  let pick: ShotType;
  if (p.shotTypeOverride && p.shotTypeOverride !== prev) {
    pick = p.shotTypeOverride;
  } else {
    pick = shotTypeForPurpose(p.purpose, { index: i, total, previous: prev, literal });
    const hint = storyboardHintFor(ctx.brief, p.seg);
    if (hint && hint !== prev && pair.includes(pick) && pair.includes(hint)) pick = hint;
  }
  // A beat that will be reframed opens looser so the reframe can tighten on the same photo.
  if (reframed && TIGHTEST.has(pick)) {
    pick = [...pair, "medium_close_up", "medium"].find((t) => !TIGHTEST.has(t as ShotType) && t !== prev) as ShotType;
  }
  return pick;
}

function buildShots(pieces: Piece[], ctx: BuildCtx): ShotSpec[] {
  assignConcepts(pieces);
  const shots: ShotSpec[] = [];
  const total = pieces.length;
  pieces.forEach((p, i) => {
    const prev = shots[i - 1];
    const refIndex = p.reframeOf ? pieces.indexOf(p.reframeOf) : -1;
    const ref = refIndex >= 0 && refIndex < i ? shots[refIndex] : undefined;
    const reframed = pieces.some((q) => q.reframeOf === p);
    const shotType = chooseShotType(p, i, total, prev?.shotType, ctx, ref?.shotType, reframed);
    const preferred = p.movementOverride ?? defaultMovementFor(shotType, p.purpose, i);
    const cameraMovement = pickMovement([preferred, defaultMovementFor(shotType, p.purpose, i + 1)], [prev?.cameraMovement, ref?.cameraMovement]);
    const concept = p.concept;
    const instructions: string[] = [];
    if (ref) instructions.push(`reframe_of:${ref.shotId}`);
    shots.push(
      makeShotSpec({
        shotId: `shot-${i + 1}`,
        sceneId: `scene-${p.seg.index + 1}`,
        segmentId: p.seg.segmentId,
        index: i,
        narrativePurpose: p.purpose,
        subject: concept?.subject || ctx.brief.topic || p.seg.text,
        subjectAction: concept?.action,
        environment: concept?.environment,
        visualConcept: concept,
        shotType,
        composition: compositionForShot(shotType, p.purpose, i),
        cameraMovement,
        focalLengthMm: focalLengthForShot(shotType),
        depthOfField: depthOfFieldForShot(shotType),
        lighting: ctx.style.id,
        colorPalette: [...ctx.style.palette],
        atmosphere: ctx.style.atmosphere,
        durationSec: round6(p.durationSec),
        startSec: round6(p.startSec),
        narrationSegment: p.seg.text,
        continuityReferences: ref ? [ref.shotId] : [],
        productionMode: "2d_composition",
        renderingInstructions: instructions,
      })
    );
  });
  return shots;
}

function wordTimings(brief: CreativeBrief): Array<{ startSec: number; endSec: number }> {
  return (brief.words ?? [])
    .filter((w) => w && Number.isFinite(w.startSec) && Number.isFinite(w.endSec) && w.endSec >= w.startSec)
    .map((w) => ({ startSec: w.startSec, endSec: w.endSec }));
}

/** planEdit + pause snapping; writes timing/transitions back and recomputes cameras. */
function timeShots(shots: ShotSpec[], ctx: BuildCtx): ShotSpec[] {
  const totalSec = ctx.brief.durationSec;
  let decisions: EditDecision[] = planEdit(
    shots.map((s) => ({
      shotId: s.shotId,
      narrativePurpose: s.narrativePurpose,
      shotType: s.shotType,
      cameraMovement: s.cameraMovement,
      durationSec: s.durationSec,
      startSec: s.startSec,
      continuityReferences: s.continuityReferences,
      segmentId: s.segmentId,
      environment: s.environment,
      subject: s.subject,
    })),
    { totalSec, fps: ctx.fps }
  );
  decisions = keepHookTight(decisions, shots, ctx.fps);
  const words = wordTimings(ctx.brief);
  if (words.length && decisions.length > 1) decisions = snapCutsToPauses(decisions, words, { fps: ctx.fps });
  if (decisions.length !== shots.length) throw new Error(`directSequence: planEdit returned ${decisions.length} decisions for ${shots.length} shots`);
  const out = shots.map((s, i) => {
    const d = decisions[i]!;
    const start = round6(d.startSec);
    const end = i + 1 < decisions.length ? round6(decisions[i + 1]!.startSec) : totalSec;
    const instructions = (s.renderingInstructions ?? []).filter((x) => !x.startsWith("transition_sec:"));
    if (d.transitionSec > 0) instructions.push(`transition_sec:${round6(d.transitionSec)}`);
    return {
      ...s,
      startSec: start,
      durationSec: round6(end - start),
      transitionIn: d.transitionIn,
      transitionOut: (decisions[i + 1]?.transitionIn ?? "hard_cut") as TransitionKind,
      renderingInstructions: instructions,
    };
  });
  return withCameras(out);
}

/**
 * planEdit applies its hook ceiling to every hook-purpose shot and lets a later
 * hook shot donate frames to the opener, which can push the opener past 2s.
 * When shot 2 belongs to the same narration segment, the cut can move freely,
 * so the excess goes back to shot 2.
 */
function keepHookTight(decisions: EditDecision[], shots: ShotSpec[], fps: number): EditDecision[] {
  if (decisions.length < 2 || shots[1]?.segmentId !== shots[0]?.segmentId) return decisions;
  const target = Math.round(HOOK_TARGET_SEC * fps);
  const f0 = Math.round(decisions[0]!.durationSec * fps);
  if (f0 <= target) return decisions;
  const excess = f0 - target;
  const out = decisions.map((d) => ({ ...d }));
  out[0]!.durationSec = target / fps;
  out[0]!.reason += `; director: hook trimmed to ${fmt(target / fps)}s`;
  out[1]!.startSec = target / fps;
  out[1]!.durationSec = (Math.round(out[1]!.durationSec * fps) + excess) / fps;
  out[1]!.reason += `; director: +${fmt(excess / fps)}s from hook`;
  return out;
}

function withCameras(shots: ShotSpec[]): ShotSpec[] {
  return shots.map((s, i) => ({ ...s, camera: cameraFor(s, i === shots.length - 1) }));
}

/**
 * The closing shot keeps moving into the last frame: an eased stop left the final
 * 0.5s below the frozen-tail threshold (cinematic QA ending:dead_tail).
 */
export function cameraFor(shot: ShotSpec, closesSequence: boolean): CameraPath {
  const path = cameraPathForShot(shot);
  if (!closesSequence || shot.cameraMovement === "static" || shot.cameraMovement === "handheld_drift") return path;
  const keyframes = path.keyframes.map((k, i) => (i === path.keyframes.length - 1 && i > 0 ? { ...k, easing: "linear" as const } : k));
  return { ...path, keyframes };
}

/** Rebuild contiguous starts from durations; last shot absorbs drift so the end is exactly totalSec. */
function retileShots(shots: ShotSpec[], totalSec: number): ShotSpec[] {
  let t = 0;
  return shots.map((s, i) => {
    const start = round6(t);
    const dur = i === shots.length - 1 ? round6(totalSec - start) : round6(s.durationSec);
    t = start + dur;
    return { ...s, startSec: start, durationSec: dur };
  });
}

function validateOrRepair(shots: ShotSpec[], totalSec: number): ShotSpec[] {
  const errorsOf = (list: ShotSpec[]) => validateShotSpecs(list, { totalSec }).filter((x) => x.severity === "error");
  if (!errorsOf(shots).length) return shots;
  const repaired = withCameras(retileShots(shots, totalSec));
  const remaining = errorsOf(repaired);
  if (remaining.length) {
    const detail = remaining.map((e) => `${e.shotId}.${e.field}: ${e.message}`).join("; ");
    throw new Error(`directSequence: shot list failed validation after retime repair — ${detail}`);
  }
  return repaired;
}

// ───────────────────────── Review ─────────────────────────

function hasAssets(seq: Pick<DirectedSequence, "shots">): boolean {
  return seq.shots.some((s) => (s.visualAssets?.length ?? 0) > 0 || !!s.alignment);
}

function payoffGroup(shots: ShotSpec[]): ShotSpec[] {
  const payoff = shots.filter((s) => s.narrativePurpose === "payoff");
  return payoff.length ? payoff : shots.filter((s) => s.narrativePurpose === "cta");
}

/** Weak-direction notes. Alignment/diversity notes only appear once assets are attached. */
export function reviewSequence(seq: DirectedSequence): DirectorNote[] {
  const notes: DirectorNote[] = [];
  const shots = seq.shots ?? [];
  if (!shots.length) return notes;

  shots.forEach((s, i) => {
    if (i === 0) return;
    const prev = shots[i - 1]!;
    if (s.shotType === prev.shotType) {
      notes.push({ shotId: s.shotId, kind: "repeated_composition", message: `${s.shotId} repeats shot type ${s.shotType} from ${prev.shotId}`, action: "change_shot_type" });
    }
    if (s.cameraMovement === prev.cameraMovement) {
      notes.push({ shotId: s.shotId, kind: "repeated_camera", message: `${s.shotId} repeats camera move ${s.cameraMovement} from ${prev.shotId}`, action: "change_camera" });
    }
  });

  if (shots.length >= 3) {
    const stats = rhythmStats(shots.map((s) => ({ shotId: s.shotId, startSec: s.startSec, durationSec: s.durationSec, transitionIn: s.transitionIn, transitionSec: 0, reason: "" })));
    if (stats.cv < MONOTONE_CV) {
      const longest = shots.reduce((a, b) => (b.durationSec > a.durationSec ? b : a));
      notes.push({ shotId: longest.shotId, kind: "monotone_rhythm", message: `shot durations too even (cv ${stats.cv.toFixed(3)} < ${MONOTONE_CV})`, action: "split_shot" });
    }
  }

  const hook = shots[0]!;
  if (hook.durationSec > HOOK_MAX_SEC + 1e-6) {
    notes.push({ shotId: hook.shotId, kind: "flat_hook", message: `hook holds ${fmt(hook.durationSec)}s (> ${HOOK_MAX_SEC}s)`, action: "split_shot" });
  }
  if (hook.cameraMovement === "static") {
    notes.push({ shotId: hook.shotId, kind: "flat_hook", message: "hook camera is static", action: "change_camera" });
  }

  const payoff = payoffGroup(shots);
  if (!payoff.length) {
    notes.push({ kind: "weak_payoff", message: "no payoff or cta shot", action: "none" });
  } else {
    for (const s of payoff) {
      if (s.narrativePurpose === "payoff" && s.durationSec < MIN_PAYOFF_SEC - 1e-6) {
        notes.push({ shotId: s.shotId, kind: "weak_payoff", message: `payoff ${s.shotId} only ${fmt(s.durationSec)}s (< ${MIN_PAYOFF_SEC}s)`, action: "merge_shot" });
      }
    }
  }

  for (const s of shots) {
    if (s.durationSec > LONG_HOLD_SEC + 1e-6) {
      notes.push({ shotId: s.shotId, kind: "too_long_hold", message: `${s.shotId} holds ${fmt(s.durationSec)}s (> ${LONG_HOLD_SEC}s)`, action: "split_shot" });
    }
  }

  const styleId = seq.style?.id;
  shots.forEach((s, i) => {
    if (!styleId || s.lighting === styleId) return;
    const prev = shots[i - 1];
    if (prev && allowStyleTransition(prev.narrativePurpose, s.narrativePurpose)) return;
    notes.push({ shotId: s.shotId, kind: "style_drift", message: `${s.shotId} lighting ${s.lighting} ≠ reel style ${styleId}`, action: "none" });
  });

  if (hasAssets(seq)) {
    for (const m of detectMisalignment(seq.segments ?? [], shots)) {
      notes.push({ shotId: m.shotId, kind: "weak_alignment", message: `${m.reason} [lexical metadata, no vision model]`, action: "replace_asset" });
    }
    const report = buildDiversityReport(shots);
    for (const pair of report.nearDuplicatePairs) {
      if (pair.intentional) continue;
      notes.push({ shotId: pair.b, kind: "repeated_asset", message: `${pair.b} near-duplicate of ${pair.a} (dHash hamming ${pair.hamming})`, action: "replace_asset" });
    }
    if (report.repeatedAssetRate > 0) {
      const seen = new Map<string, string>();
      for (const s of shots) {
        const id = s.visualAssets?.[0]?.assetId;
        if (!id) continue;
        const first = seen.get(id);
        if (first && !s.continuityReferences.includes(first) && !notes.some((n) => n.kind === "repeated_asset" && n.shotId === s.shotId)) {
          notes.push({ shotId: s.shotId, kind: "repeated_asset", message: `${s.shotId} reuses asset ${id} from ${first} without a continuity reference`, action: "replace_asset" });
        }
        if (!first) seen.set(id, s.shotId);
      }
    }
  }
  return notes;
}

// ───────────────────────── Automatic revisions ─────────────────────────

function pieceTotal(pieces: Piece[]): number {
  return pieces.length;
}

/** Apply review notes to the piece plan; returns notes describing what was changed. */
function applyAutoRevisions(pieces: Piece[], shots: ShotSpec[], notes: DirectorNote[], maxShots: number, round: number): { pieces: Piece[]; fixed: DirectorNote[] } {
  const fixed: DirectorNote[] = [];
  let next = [...pieces];
  const touched = new Set<Piece>();
  const idx = (shotId?: string) => shots.findIndex((s) => s.shotId === shotId);
  const tag = (n: DirectorNote, what: string): DirectorNote => ({ ...n, message: `${AUTO_FIXED} (round ${round}): ${n.message} → ${what}`, action: "none" });

  for (const n of notes) {
    const i = idx(n.shotId);
    const piece = i >= 0 ? pieces[i] : undefined;
    if (piece && touched.has(piece)) continue;
    if (n.action === "change_camera" && piece) {
      const s = shots[i]!;
      piece.movementOverride = pickMovement([], [s.cameraMovement, shots[i - 1]?.cameraMovement, shots[i + 1]?.cameraMovement]);
      touched.add(piece);
      fixed.push(tag(n, `camera ${piece.movementOverride}`));
    } else if (n.action === "change_shot_type" && piece && !piece.reframeOf) {
      const s = shots[i]!;
      const pair = SHOT_TYPE_BY_PURPOSE[piece.purpose] ?? SHOT_TYPE_BY_PURPOSE.explanation;
      const avoid = new Set([s.shotType, shots[i - 1]?.shotType, shots[i + 1]?.shotType]);
      const choice = [...pair, "medium", "wide", "close_up", "medium_close_up"].find((t) => !avoid.has(t as ShotType)) as ShotType;
      piece.shotTypeOverride = choice;
      touched.add(piece);
      fixed.push(tag(n, `shot type ${choice}`));
    } else if (n.action === "split_shot" && piece) {
      if (pieceTotal(next) >= maxShots) continue;
      const parts = splitPiece(piece, 2, n.kind === "monotone_rhythm" ? 0.4 : undefined);
      if (parts.length < 2) continue;
      next = next.flatMap((p) => (p === piece ? parts : [p]));
      touched.add(piece);
      fixed.push(tag(n, `split into ${parts.map((p) => fmt(p.durationSec)).join("s + ")}s`));
    } else if (n.action === "merge_shot" && piece) {
      const k = next.indexOf(piece);
      const sibling = [next[k - 1], next[k + 1]].find((p) => p && p.seg === piece.seg && !touched.has(p));
      if (sibling) {
        const first = next.indexOf(sibling) < k ? sibling : piece;
        const second = first === piece ? sibling : piece;
        first.durationSec += second.durationSec;
        first.purpose = "payoff";
        next = next.filter((p) => p !== second);
        touched.add(sibling);
        touched.add(piece);
        fixed.push(tag(n, `merged with sibling shot (${fmt(first.durationSec)}s)`));
      } else {
        const need = MIN_PAYOFF_SEC + 0.1 - piece.durationSec;
        const donor = [next[k - 1], next[k + 1]].filter((p): p is Piece => !!p).sort((a, b) => b.durationSec - a.durationSec)[0];
        if (!donor || donor.durationSec - need < MIN_PAYOFF_SEC) continue;
        donor.durationSec -= need;
        piece.durationSec += need;
        if (next.indexOf(donor) < k) piece.startSec -= need;
        else donor.startSec += need;
        touched.add(piece);
        touched.add(donor);
        fixed.push(tag(n, `borrowed ${fmt(need)}s from neighbour`));
      }
    } else if (n.kind === "weak_payoff" && !n.shotId) {
      const ctaAt = next.findIndex((p) => p.purpose === "cta");
      const target = next[(ctaAt > 0 ? ctaAt : next.length) - 1];
      if (!target || touched.has(target)) continue;
      target.purpose = "payoff";
      touched.add(target);
      fixed.push(tag(n, `promoted last beat to payoff`));
    }
  }
  return { pieces: next, fixed };
}

// ───────────────────────── directSequence ─────────────────────────

function approachLine(style: StyleProfile, rule: string, source: string, segments: NarrationSegment[], shots: ShotSpec[]): string {
  const arc = segments.map((s) => s.purpose).join("→");
  const hook = shots[0];
  const last = shots[shots.length - 1];
  return (
    `${style.label} look (style rule ${rule} via ${source}); ${shots.length} shots over ${segments.length} beats ${arc}; ` +
    `open ${hook?.shotType} ${hook?.cameraMovement}, close ${last?.shotType} ${last?.cameraMovement}`
  );
}

export function directSequence(brief: CreativeBrief, opts: DirectOptions = {}): DirectedSequence {
  if (!brief || !(brief.durationSec > 0)) throw new Error("directSequence: brief.durationSec must be > 0");
  if (!String(brief.spokenText ?? "").trim()) throw new Error("directSequence: brief.spokenText is empty");
  const fps = opts.fps && opts.fps > 0 ? opts.fps : DEFAULT_FPS;
  const maxShots = Math.max(1, Math.min(MAX_SHOTS_CAP, Math.floor(opts.maxShots ?? defaultMaxShots(brief.durationSec))));

  const pick = explainStylePick(brief);
  const style = pick.profile;
  const defaultSegCap = Math.max(1, Math.min(12, Math.ceil(brief.durationSec / 2.4)));
  const segments = segmentNarration({
    spokenText: brief.spokenText,
    totalSec: brief.durationSec,
    language: brief.language,
    phrases: brief.phrases,
    words: brief.words,
    topic: brief.topic,
    brandId: brief.brandId,
    nicheId: brief.nicheId,
    maxSegments: Math.min(defaultSegCap, maxShots),
  });
  if (!segments.length) throw new Error("directSequence: narration produced no segments");

  const ctx: BuildCtx = { brief, style, fps };
  let pieces = initialPieces(segments, maxShots);
  const build = () => validateOrRepair(timeShots(buildShots(pieces, ctx), ctx), brief.durationSec);
  let shots = build();

  const base = (list: ShotSpec[]): DirectedSequence => ({
    version: "m30.1",
    jobId: opts.jobId,
    brief: { topic: brief.topic, language: brief.language, brandId: brief.brandId, nicheId: brief.nicheId, durationSec: brief.durationSec },
    approach: approachLine(style, pick.ruleId, pick.source, segments, list),
    style,
    segments,
    shots: list,
    totalSec: brief.durationSec,
    notes: [],
    approved: false,
    revisions: 0,
    createdAt: new Date().toISOString(),
  });

  const fixedNotes: DirectorNote[] = [];
  let notes = reviewSequence(base(shots));
  for (let round = 1; round <= MAX_AUTO_REVISION_ROUNDS && notes.length; round++) {
    const { pieces: revised, fixed } = applyAutoRevisions(pieces, shots, notes, maxShots, round);
    if (!fixed.length) break;
    pieces = revised;
    shots = build();
    fixedNotes.push(...fixed);
    notes = reviewSequence(base(shots));
  }
  const seq = base(shots);
  seq.notes = [...fixedNotes, ...notes];
  return seq;
}

// ───────────────────────── After assets ─────────────────────────

export function finalizeAfterAssets(seq: DirectedSequence, resources: { hasStock: boolean; proceduralAvailable: boolean }): DirectedSequence {
  const copy = structuredClone(seq) as DirectedSequence;
  copy.shots = copy.shots.map((s) => ({ ...s, productionMode: chooseProductionMode(s, resources) }));
  const review = reviewSequence(copy);
  const blocking = review.filter((n) => {
    if (n.action !== "replace_asset" || !n.shotId) return false;
    const shot = copy.shots.find((s) => s.shotId === n.shotId);
    return (shot?.alignment?.contradictions?.length ?? 0) > 0;
  });
  copy.approved = blocking.length === 0;
  const history = (seq.notes ?? []).filter((n) => n.message.startsWith(AUTO_FIXED));
  copy.notes = [...history, ...review];
  if (copy.approved) {
    copy.notes.push({ kind: "approved", message: `approved: ${copy.shots.length} shots, ${review.length} non-blocking notes`, action: "none" });
  } else {
    copy.notes.push({ kind: "weak_alignment", message: `not approved: contradicted assets on ${blocking.map((b) => b.shotId).join(", ")}`, action: "replace_asset" });
  }
  return copy;
}

// ───────────────────────── QA revisions ─────────────────────────

function setInstruction(shot: ShotSpec, prefix: string, value: string): void {
  shot.renderingInstructions = [...(shot.renderingInstructions ?? []).filter((x) => !x.startsWith(`${prefix}:`)), `${prefix}:${value}`];
}

export function reviseFromQa(
  seq: DirectedSequence,
  requests: RevisionRequest[],
  opts: { fps?: number } = {}
): { sequence: DirectedSequence; changedShotIds: string[]; assetReplacements: string[] } {
  const fps = opts.fps && opts.fps > 0 ? opts.fps : DEFAULT_FPS;
  const copy = structuredClone(seq) as DirectedSequence;
  const shots = copy.shots;
  const changed = new Set<string>();
  const replacements: string[] = [];
  const retimed = new Set<number>();

  for (const req of requests ?? []) {
    if (req.shotId === "*") {
      if (req.action === "rerender") shots.forEach((s) => changed.add(s.shotId));
      continue;
    }
    const i = shots.findIndex((s) => s.shotId === req.shotId);
    if (i < 0) continue;
    const shot = shots[i]!;
    switch (req.action) {
      case "change_camera": {
        shot.cameraMovement = pickMovement([], [shot.cameraMovement, shots[i - 1]?.cameraMovement, shots[i + 1]?.cameraMovement]);
        shot.camera = cameraFor(shot, i === shots.length - 1);
        changed.add(shot.shotId);
        break;
      }
      case "regrade":
        setInstruction(shot, "grade_intensity", String(QA_REGRADE_INTENSITY));
        changed.add(shot.shotId);
        break;
      case "replace_asset": {
        const excluded = shot.visualAssets.map((a) => a.assetId).filter(Boolean);
        shot.renderingInstructions = [
          ...(shot.renderingInstructions ?? []).filter((x) => !x.startsWith("reframe_of:")),
          ...excluded.filter((id) => !(shot.renderingInstructions ?? []).includes(`exclude_asset:${id}`)).map((id) => `exclude_asset:${id}`),
        ];
        shot.visualAssets = [];
        shot.alignment = undefined;
        shot.continuityReferences = [];
        if (!replacements.includes(shot.shotId)) replacements.push(shot.shotId);
        changed.add(shot.shotId);
        break;
      }
      case "retime": {
        const neighbours = [i - 1, i + 1].filter((j) => j >= 0 && j < shots.length);
        if (!neighbours.length) break;
        const maxCut = Math.min(shot.durationSec * MAX_RETIME_FRACTION, shot.durationSec - MIN_SHOT_SEC);
        const cutFrames = Math.floor(maxCut * fps + 1e-9);
        if (cutFrames <= 0) break;
        const share = neighbours.map((_, k) => Math.floor(cutFrames / neighbours.length) + (k < cutFrames % neighbours.length ? 1 : 0));
        shot.durationSec = round6(shot.durationSec - cutFrames / fps);
        neighbours.forEach((j, k) => {
          shots[j]!.durationSec = round6(shots[j]!.durationSec + share[k]! / fps);
          if (share[k]! > 0) retimed.add(j);
        });
        retimed.add(i);
        break;
      }
      case "change_transition": {
        if (i === 0) break;
        shot.transitionIn = shot.transitionIn === "hard_cut" || shot.transitionIn === "match_cut" ? "crossfade" : "hard_cut";
        shots[i - 1]!.transitionOut = shot.transitionIn;
        changed.add(shot.shotId);
        break;
      }
      case "rerender":
        changed.add(shot.shotId);
        break;
    }
  }

  if (retimed.size) {
    const tiled = retileShots(shots, copy.totalSec);
    tiled.forEach((s, j) => {
      shots[j] = retimed.has(j) ? { ...s, camera: cameraFor(s, j === tiled.length - 1) } : s;
      if (retimed.has(j)) changed.add(s.shotId);
    });
  }

  copy.shots = shots;
  copy.revisions = (seq.revisions ?? 0) + 1;
  if (replacements.length) copy.approved = false;
  const order = new Map(shots.map((s, i) => [s.shotId, i]));
  const changedShotIds = [...changed].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
  return { sequence: copy, changedShotIds, assetReplacements: replacements };
}

// ───────────────────────── Persistence / logging ─────────────────────────

export function persistableSequence(seq: DirectedSequence): DirectedSequence {
  return JSON.parse(JSON.stringify(seq, (_k, v) => (typeof v === "number" && !Number.isFinite(v) ? null : v))) as DirectedSequence;
}

export interface SequenceSummary {
  shots: number;
  segments: number;
  approach: string;
  style: string;
  motionClassCounts: Partial<Record<MotionClass, number>>;
  productionModeCounts: Partial<Record<ProductionMode, number>>;
  transitions: Partial<Record<TransitionKind, number>>;
  notes: string[];
  approved: boolean;
  revisions: number;
  totalSec: number;
}

function countBy<K extends string>(values: K[]): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {};
  for (const v of values) out[v] = (out[v] ?? 0) + 1;
  return out;
}

export function sequenceSummary(seq: DirectedSequence): SequenceSummary {
  const shots = seq.shots ?? [];
  return {
    shots: shots.length,
    segments: (seq.segments ?? []).length,
    approach: seq.approach,
    style: seq.style?.id,
    motionClassCounts: countBy(shots.map((s) => s.camera?.motionClass ?? "static")),
    productionModeCounts: countBy(shots.map((s) => s.productionMode)),
    transitions: countBy(shots.slice(1).map((s) => s.transitionIn)),
    notes: (seq.notes ?? []).map((n) => `${n.kind}${n.shotId ? `@${n.shotId}` : ""}:${n.action ?? "none"}`),
    approved: seq.approved,
    revisions: seq.revisions,
    totalSec: seq.totalSec,
  };
}
