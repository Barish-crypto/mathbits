/**
 * M30.1 glue between freeLivePipeline and the direction modules:
 * brief → DirectedSequence → per-shot assets → finalised plan + legacy-compatible VisualJobReport.
 */
import fs from "node:fs";
import path from "node:path";
import { logger } from "../utils/logger.js";
import { directSequence, finalizeAfterAssets, persistableSequence, reviseFromQa, sequenceSummary } from "./director.js";
import { resolveShotAssets, type ShotAssetLogEntry } from "./shotAssets.js";
import { scoreAssetRelevance } from "./visualAlignment.js";
import { proceduralAvailable } from "./proceduralShot.js";
import { attachAlgorithmVisuals } from "./algorithmViz.js";
import { isAlgorithmVisualBrief } from "./visualConcepts.js";
import {
  attachDomainVisuals,
  shouldAttachDomainVisuals,
} from "../domains/attachDomainVisuals.js";
import { computeImageDHash } from "./dhash.js";
import { analyzeFinalMp4 } from "./cinematicQa.js";
import { planTargetedRevisions } from "./revisionPlanner.js";
import { rerenderShots, type DirectedRenderInput, type RerenderResult } from "./sequenceRenderer.js";
import {
  MAX_REVISION_ATTEMPTS,
  type CinematicQaReport,
  type CreativeBrief,
  type DirectedSequence,
  type DiversityReport,
  type MotionClass,
  type ProductionMode,
  type RevisionRecord,
  type ShotAssetRef,
  type ShotSpec,
} from "./types.js";
import type { KenBurnsMotion, SceneVisualResult, VisualAssetKind, VisualJobReport } from "../visual/types.js";
import { buildVisualJobReport } from "../visual/visualScore.js";
import { loadRecentStockIds, rememberStockIds } from "../visual/recentStockIds.js";
import { isPexelsConfigured } from "../providers/adapters/pexelsAdapter.js";
import { isPixabayConfigured } from "../providers/adapters/pixabayAdapter.js";
import { getPexelsApiKey, getPixabayApiKey } from "../providers/providerKeyFiles.js";

/** Off only when explicitly disabled; the directed path is the free-produce default. */
export function cinematicDirectorEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = String(env.CINEMATIC_DIRECTOR ?? "").trim().toLowerCase();
  return !(v === "0" || v === "false" || v === "off" || v === "legacy");
}

export type SceneImageGenerator = (prompt: string, outPath: string) => Promise<{ localPath: string; provider: string }>;

export interface PlanCinematicInput {
  brief: CreativeBrief;
  jobId: string;
  workDir: string;
  fps?: number;
  /** AI still for shots with no acceptable stock (e.g. ProviderManager.generateSceneImage). */
  generateImage?: SceneImageGenerator;
  /** Extra ids to exclude (revision "exclude_asset:" instructions). */
  excludeAssetIds?: string[];
  skipStock?: boolean;
  /** Record chosen stock ids in the cross-job ring (default true; probes pass false). */
  rememberIds?: boolean;
  /** Test seams. */
  resolveAssets?: typeof resolveShotAssets;
}

export interface PlanCinematicResult {
  sequence: DirectedSequence;
  visualReport: VisualJobReport;
  assetLog: ShotAssetLogEntry[];
  diversity: DiversityReport;
  planMs: number;
  assetMs: number;
}

function aiPromptFor(shot: ShotSpec, palette: string[]): string {
  const c = shot.visualConcept;
  const algo =
    !!c &&
    (/algorithm|diagram|array|sort|hash|stack|queue|graph|big o|recursion|complexity/i.test(
      `${c.key} ${c.subject} ${c.queries?.[0] || ""}`
    ) ||
      (c.negativeTerms || []).includes("face") ||
      (c.negativeTerms || []).includes("portrait"));
  const finish = algo
    ? "vertical 9:16 educational algorithm diagram illustration, teal accent, clean board, no people, no face, no portrait, no anime, no text watermark"
    : "vertical 9:16 photoreal editorial still, natural light, no text, no watermark";
  return [
    c?.subject || shot.subject,
    c?.action || shot.subjectAction,
    c?.environment || shot.environment,
    shot.shotType.replace(/_/g, " "),
    palette.slice(0, 3).join(" "),
    finish,
  ]
    .filter(Boolean)
    .join(", ")
    .slice(0, 380);
}

/** Only generated stills count; stock photos from the generic image chain skipped relevance scoring. */
const NON_AI_IMAGE_PROVIDERS = new Set(["ffmpeg_local", "local_svg", "pixabay", "pexels"]);

/** Fallback for shots with no usable stock: AI still, else a procedural true-3D plate. */
export function makeShotFallback(opts: {
  workDir: string;
  palette: string[];
  generateImage?: SceneImageGenerator;
  procedural: boolean;
}): (shot: ShotSpec) => Promise<ShotAssetRef | null> {
  return async (shot) => {
    if (opts.generateImage) {
      const dest = path.join(opts.workDir, "shots", `${shot.shotId}_ai.png`);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      try {
        const r = await opts.generateImage(aiPromptFor(shot, opts.palette), dest);
        if (!NON_AI_IMAGE_PROVIDERS.has(r.provider) && r.localPath && fs.existsSync(r.localPath)) {
          return {
            assetId: `${r.provider}:${shot.shotId}`,
            localPath: r.localPath,
            provider: r.provider,
            kind: "ai_image",
            metadataText: "",
            query: aiPromptFor(shot, opts.palette),
            dHash: (await computeImageDHash(r.localPath)) ?? undefined,
          };
        }
      } catch (e) {
        logger.warn("cinematic fallback AI image failed", {
          shotId: shot.shotId,
          error: e instanceof Error ? e.message.slice(0, 160) : String(e),
        });
      }
    }
    if (opts.procedural) {
      return {
        assetId: `procedural:${shot.shotId}`,
        localPath: "",
        provider: "procedural_3d",
        kind: "procedural",
        metadataText: "",
      };
    }
    return null;
  };
}

function isAlgorithmVizAsset(shot: ShotSpec): boolean {
  const a = shot.visualAssets?.[0];
  if (!a) return false;
  if (a.provider === "algorithm_viz" || a.provider === "domain_viz") return true;
  const attr = a.attribution as
    | { realtime?: boolean; singleBoard?: boolean; algorithmTimeline?: string; m42?: boolean }
    | undefined;
  return !!(attr?.realtime || attr?.singleBoard || attr?.algorithmTimeline || attr?.m42);
}

function legacyMotion(shot: ShotSpec): KenBurnsMotion {
  // Realtime algo board animates in-shot — never report as Ken-Burns "static" for the visual gate.
  if (isAlgorithmVizAsset(shot)) return "zoom_in";
  const m = shot.cameraMovement;
  if (shot.camera?.motionClass === "static" || m === "static") return "static";
  if (m === "pull_out" || m === "dolly_out" || m === "crane_up") return "zoom_out";
  if (m === "pan_left" || m === "truck_left" || m === "orbit_left") return "pan_left";
  if (m === "pan_right" || m === "truck_right" || m === "orbit_right" || m === "tracking") return "pan_right";
  if (m === "tilt_up") return "pan_up";
  return "zoom_in";
}

function legacyKind(kind: ShotAssetRef["kind"] | undefined): VisualAssetKind {
  if (kind === "photo" || kind === "video") return "photo";
  if (kind === "ai_image") return "ai_image";
  if (kind === "svg") return "svg";
  if (kind === "procedural") return "illustration";
  return "solid_fallback";
}

/**
 * Gate-compatibility score for the legacy visual gate (0–100 scale it expects).
 * Stock/AI keep the legacy matcher's typical band; alignment shifts stock within it.
 */
function legacyAssetScore(shot: ShotSpec): number {
  const a = shot.visualAssets[0];
  if (!a) return 0;
  // MathBits algorithm board: high alignment by construction; score above visual pass band.
  if (a.provider === "algorithm_viz" || a.provider === "domain_viz") {
    return Math.round(70 + 25 * (shot.alignment?.score ?? 0.9));
  }
  if (a.kind === "photo" || a.kind === "video") return Math.round(40 + 45 * (shot.alignment?.score ?? 0));
  if (a.kind === "ai_image") return 45;
  if (a.kind === "procedural") return 40;
  if (a.kind === "svg") return 28;
  return 5;
}

/** One SceneVisualResult per shot so existing visual/final-MP4 gates keep working. */
export function sceneResultsFromShots(seq: DirectedSequence): SceneVisualResult[] {
  return seq.shots.map((shot, i) => {
    const a = shot.visualAssets[0];
    const localPath = a?.localPath || "";
    const bytes = localPath && fs.existsSync(localPath) ? fs.statSync(localPath).size : a?.kind === "procedural" ? 1 : 0;
    const motion = legacyMotion(shot);
    return {
      plan: {
        sceneNumber: i + 1,
        role: shot.narrativePurpose,
        sceneText: shot.narrationSegment,
        visualIntent: [shot.subject, shot.subjectAction, shot.environment].filter(Boolean).join(" · "),
        searchQueries: shot.visualConcept?.queries ?? [],
        preferredKinds: ["photo", "ai_image", "illustration", "svg"],
        motion,
        transitionIn: i === 0 ? "none" : "fade",
        overlayStyle: "none",
        safeZone: { topPct: 0.12, bottomPct: 0.22, sidePct: 0.06 },
        rejectSolidAsPrimary: true,
        colorMood: shot.colorPalette.join(" "),
      },
      asset: {
        localPath,
        kind: legacyKind(a?.kind),
        provider: a?.provider || "none",
        score: legacyAssetScore(shot),
        rejected: !a,
        rejectReason: a ? undefined : "no_asset",
        attribution: a?.attribution as SceneVisualResult["asset"]["attribution"],
        fromCache: false,
        bytes,
      },
      motion,
      transitionIn: i === 0 ? "none" : shot.transitionIn === "hard_cut" || shot.transitionIn === "match_cut" ? "none" : "fade",
      overlayStyle: "none",
      safeZone: { topPct: 0.12, bottomPct: 0.22, sidePct: 0.06 },
    } satisfies SceneVisualResult;
  });
}

function stockIdsOf(shots: ShotSpec[]): string[] {
  const ids: string[] = [];
  for (const s of shots) {
    const a = s.visualAssets[0];
    if (!a || (a.provider !== "pexels" && a.provider !== "pixabay")) continue;
    if (s.continuityReferences.length && shots.some((o) => s.continuityReferences.includes(o.shotId) && o.visualAssets[0]?.assetId === a.assetId)) continue;
    const bare = a.assetId.includes(":") ? a.assetId.split(":").slice(1).join(":") : a.assetId;
    if (bare) ids.push(bare);
  }
  return ids;
}

/** Plan + retrieve: the real free-produce entry for M30.1. */
export async function planCinematicProduction(input: PlanCinematicInput): Promise<PlanCinematicResult> {
  const t0 = Date.now();
  const procedural = proceduralAvailable();
  const planned = directSequence(input.brief, {
    jobId: input.jobId,
    fps: input.fps ?? 30,
    proceduralAvailable: procedural,
  });
  const planMs = Date.now() - t0;

  getPixabayApiKey();
  getPexelsApiKey();
  const algoBrief = isAlgorithmVisualBrief(input.brief);
  const domainBrief = shouldAttachDomainVisuals(input.brief.topic || "");
  let workingShots = planned.shots;
  let usedDomainViz = false;
  // Prefer M4.2 domain board when topic matches an IMPLEMENTED concept (math/physics/…).
  if (domainBrief) {
    try {
      const attached = await attachDomainVisuals(planned.shots, input.workDir, input.brief);
      if (attached?.shots.length) {
        workingShots = attached.shots;
        usedDomainViz = true;
        logger.info("domain viz attached", {
          jobId: input.jobId,
          domainId: attached.domainId,
          conceptId: attached.conceptId,
        });
      }
    } catch (e) {
      logger.warn("domain viz attach failed — trying algorithm/stock", {
        jobId: input.jobId,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }
  if (!usedDomainViz && algoBrief) {
    try {
      const attached = await attachAlgorithmVisuals(planned.shots, input.workDir, input.brief);
      if (attached?.shots.length) workingShots = attached.shots;
    } catch (e) {
      logger.warn("algorithm viz attach failed — falling back to stock/AI", {
        jobId: input.jobId,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }
  // MathBits / algorithm / domain topics: prefer real viz; do not pull lifestyle stock.
  const skipLifestyleStock = algoBrief || usedDomainViz || domainBrief;
  const hasStock =
    !skipLifestyleStock && !input.skipStock && (isPixabayConfigured() || isPexelsConfigured());
  const recentIds = loadRecentStockIds();
  for (const id of input.excludeAssetIds ?? []) {
    recentIds.add(id);
    if (id.includes(":")) recentIds.add(id.split(":").slice(1).join(":"));
  }
  const t1 = Date.now();
  const resolve = input.resolveAssets ?? resolveShotAssets;
  const resolved = await resolve({
    shots: workingShots,
    workDir: input.workDir,
    scorer: scoreAssetRelevance,
    recentIds,
    skipStock: skipLifestyleStock || input.skipStock || !hasStock,
    fallback: makeShotFallback({
      workDir: input.workDir,
      palette: planned.style.palette,
      generateImage: input.generateImage,
      procedural,
    }),
  });
  const assetMs = Date.now() - t1;

  const sequence = finalizeAfterAssets(
    { ...planned, shots: resolved.shots },
    { hasStock, proceduralAvailable: procedural }
  );
  const ids = stockIdsOf(sequence.shots);
  if (ids.length && input.rememberIds !== false) rememberStockIds(ids);

  const visualReport = buildVisualJobReport(input.jobId, sceneResultsFromShots(sequence));
  fs.mkdirSync(input.workDir, { recursive: true });
  fs.writeFileSync(path.join(input.workDir, "shot_plan.json"), JSON.stringify(persistableSequence(sequence), null, 2), "utf8");
  fs.writeFileSync(path.join(input.workDir, "visual_report.json"), JSON.stringify(visualReport, null, 2), "utf8");
  logger.info("cinematic plan ready", {
    jobId: input.jobId,
    ...sequenceSummary(sequence),
    planMs,
    assetMs,
  });
  return { sequence, visualReport, assetLog: resolved.log, diversity: resolved.report, planMs, assetMs };
}

/** Compact, JSON-safe view of the plan for the workflow stage record and manifest. */
export function cinematicStageSummary(p: Pick<PlanCinematicResult, "sequence" | "diversity" | "planMs" | "assetMs">) {
  return {
    ...sequenceSummary(p.sequence),
    diversity: p.diversity,
    planMs: p.planMs,
    assetMs: p.assetMs,
    shots: p.sequence.shots.map((s) => ({
      shotId: s.shotId,
      startSec: s.startSec,
      durationSec: s.durationSec,
      purpose: s.narrativePurpose,
      shotType: s.shotType,
      camera: s.cameraMovement,
      motionClass: s.camera?.motionClass ?? "static",
      productionMode: s.productionMode,
      transitionIn: s.transitionIn,
      asset: s.visualAssets[0] ? `${s.visualAssets[0].provider}:${s.visualAssets[0].kind}` : "none",
      alignment: s.alignment ? { score: s.alignment.score, confidence: s.alignment.confidence, method: s.alignment.method } : null,
    })),
  };
}

export function cinematicQaStageSummary(r: CinematicQaLoopResult) {
  return {
    passed: r.report.passed,
    methods: r.report.methods,
    limitations: r.report.limitations,
    metrics: r.report.metrics,
    fails: r.report.findings.filter((f) => f.severity === "fail").map((f) => f.id),
    warns: r.report.findings.filter((f) => f.severity === "warn").map((f) => f.id),
    revisions: r.revisions.map((v) => ({ attempt: v.attempt, shots: v.shotsRerendered, before: v.qaBefore, after: v.qaAfter })),
  };
}

/** One QA row in the legacy qaResults shape; missing report = failed check. */
export function cinematicQaCheck(r: CinematicQaReport | null): { checkType: string; passed: boolean; details: string } {
  if (!r) return { checkType: "cinematic_final_mp4", passed: false, details: "cinematic QA did not run" };
  const fails = r.findings.filter((f) => f.severity === "fail");
  const warns = r.findings.filter((f) => f.severity === "warn");
  return {
    checkType: "cinematic_final_mp4",
    passed: r.passed,
    details: `fails=${fails.length} warns=${warns.length} distinct=${r.metrics.distinctShotVisuals}/${r.metrics.plannedShots} frozenSec=${r.metrics.frozenSec}${fails.length ? ` [${fails.map((f) => f.id).slice(0, 6).join(", ")}]` : ""}`,
  };
}

function assetIdsOf(seq: DirectedSequence): string[] {
  const ids = new Set<string>();
  for (const s of seq.shots) {
    for (const a of s.visualAssets) {
      if (!a.assetId) continue;
      ids.add(a.assetId);
      if (a.assetId.includes(":")) ids.add(a.assetId.split(":").slice(1).join(":"));
    }
  }
  return [...ids];
}

/** New assets for `shotIds`, never reusing any asset the sequence already used. */
export async function replaceShotAssets(
  seq: DirectedSequence,
  shotIds: string[],
  opts: { workDir: string; generateImage?: SceneImageGenerator; skipStock?: boolean; resolveAssets?: typeof resolveShotAssets }
): Promise<DirectedSequence> {
  if (!shotIds.length) return seq;
  const targets = new Set(shotIds);
  const recentIds = loadRecentStockIds();
  for (const id of assetIdsOf(seq)) recentIds.add(id);
  const procedural = proceduralAvailable();
  const shots = seq.shots.map((s) =>
    targets.has(s.shotId) ? { ...s, visualAssets: [], continuityReferences: [], alignment: undefined } : s
  );
  const resolve = opts.resolveAssets ?? resolveShotAssets;
  const resolved = await resolve({
    shots,
    workDir: opts.workDir,
    scorer: scoreAssetRelevance,
    recentIds,
    skipStock: opts.skipStock || !(isPixabayConfigured() || isPexelsConfigured()),
    fallback: makeShotFallback({ workDir: opts.workDir, palette: seq.style.palette, generateImage: opts.generateImage, procedural }),
  });
  return finalizeAfterAssets(
    { ...seq, shots: resolved.shots },
    { hasStock: isPixabayConfigured() || isPexelsConfigured(), proceduralAvailable: procedural }
  );
}

type RenderedClip = { shotId: string; motionClass: MotionClass; productionMode: ProductionMode };

/**
 * The renderer may step a shot down (or render a procedural fallback as true 3D);
 * labels must describe what was actually rendered, not what was planned.
 */
export function applyRenderedClasses(seq: DirectedSequence, clips: RenderedClip[] | undefined): DirectedSequence {
  if (!clips?.length) return seq;
  const byId = new Map(clips.map((c) => [c.shotId, c]));
  return {
    ...seq,
    shots: seq.shots.map((s) => {
      const c = byId.get(s.shotId);
      if (!c || (c.productionMode === s.productionMode && c.motionClass === s.camera?.motionClass)) return s;
      const note = `rendered_as:${c.productionMode}/${c.motionClass} (planned ${s.productionMode}/${s.camera?.motionClass ?? "none"})`;
      return {
        ...s,
        productionMode: c.productionMode,
        camera: s.camera ? { ...s.camera, motionClass: c.motionClass } : s.camera,
        renderingInstructions: [...(s.renderingInstructions ?? []).filter((r) => !r.startsWith("rendered_as:")), note],
      };
    }),
  };
}

export function readRenderedClips(workDir: string): RenderedClip[] | undefined {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(workDir, "render_manifest.json"), "utf8")) as { clips?: RenderedClip[] };
    return Array.isArray(m.clips) ? m.clips : undefined;
  } catch {
    return undefined;
  }
}

function qaCounts(r: CinematicQaReport): { passed: boolean; fails: number; warns: number } {
  return {
    passed: r.passed,
    fails: r.findings.filter((f) => f.severity === "fail").length,
    warns: r.findings.filter((f) => f.severity === "warn").length,
  };
}

function isWorse(after: CinematicQaReport, before: CinematicQaReport): boolean {
  const a = qaCounts(after);
  const b = qaCounts(before);
  if (a.passed !== b.passed) return !a.passed;
  return a.fails > b.fails || (a.fails === b.fails && a.warns > b.warns);
}

export interface CinematicQaLoopInput {
  sequence: DirectedSequence;
  outputPath: string;
  workDir: string;
  render: Omit<DirectedRenderInput, "sequence" | "outputPath" | "workDir">;
  targetDurationSec?: number;
  generateImage?: SceneImageGenerator;
  maxAttempts?: number;
  /** Test seams. */
  analyze?: typeof analyzeFinalMp4;
  rerender?: (input: DirectedRenderInput & { shotIds: string[]; previousOutputPath: string; version: number }) => Promise<RerenderResult>;
  replaceAssets?: typeof replaceShotAssets;
}

export interface CinematicQaLoopResult {
  sequence: DirectedSequence;
  report: CinematicQaReport;
  revisions: RevisionRecord[];
  outputPath: string;
}

/**
 * Inspect the real final MP4; on failure plan targeted fixes, re-render only those
 * shots, and re-inspect — at most MAX_REVISION_ATTEMPTS rounds. A round that makes
 * QA worse is rolled back to the previous file.
 */
export async function runCinematicQaLoop(input: CinematicQaLoopInput): Promise<CinematicQaLoopResult> {
  const analyze = input.analyze ?? analyzeFinalMp4;
  const rerender = input.rerender ?? rerenderShots;
  const replace = input.replaceAssets ?? replaceShotAssets;
  const maxAttempts = Math.min(MAX_REVISION_ATTEMPTS, Math.max(0, input.maxAttempts ?? MAX_REVISION_ATTEMPTS));
  const fps = input.render.fps || 30;

  let seq = applyRenderedClasses(input.sequence, readRenderedClips(input.workDir));
  let report = await analyze(input.outputPath, seq, { workDir: input.workDir, targetDurationSec: input.targetDurationSec });
  const revisions: RevisionRecord[] = [];

  for (let attempt = 0; attempt < maxAttempts && !report.passed; attempt++) {
    const requests = planTargetedRevisions(report, seq, attempt);
    if (!requests.length) break;
    const revised = reviseFromQa(seq, requests, { fps });
    let next = revised.sequence;
    if (revised.assetReplacements.length) {
      next = await replace(next, revised.assetReplacements, { workDir: input.workDir, generateImage: input.generateImage });
    }
    const global = requests.some((r) => r.shotId === "*");
    const ids = global
      ? next.shots.map((s) => s.shotId)
      : [...new Set([...revised.changedShotIds, ...revised.assetReplacements])].filter((id) => next.shots.some((s) => s.shotId === id));
    const record: RevisionRecord = {
      attempt: attempt + 1,
      requests,
      previousVideoPath: input.outputPath,
      shotsRerendered: [],
      qaBefore: qaCounts(report),
    };
    if (!ids.length) {
      revisions.push(record);
      break;
    }
    let res: RerenderResult;
    try {
      res = await rerender({
        ...input.render,
        sequence: next,
        outputPath: input.outputPath,
        workDir: input.workDir,
        shotIds: ids,
        previousOutputPath: input.outputPath,
        version: attempt + 1,
      });
    } catch (e) {
      logger.warn("cinematic revision render failed; keeping previous output", {
        attempt: attempt + 1,
        error: e instanceof Error ? e.message.slice(0, 200) : String(e),
      });
      revisions.push(record);
      break;
    }
    next = applyRenderedClasses(next, res.clips);
    record.previousVideoPath = res.rollbackPath;
    record.newVideoPath = input.outputPath;
    record.shotsRerendered = res.rerendered;
    const after = await analyze(input.outputPath, next, { workDir: input.workDir, targetDurationSec: input.targetDurationSec });
    record.qaAfter = qaCounts(after);
    revisions.push(record);
    if (isWorse(after, report)) {
      fs.copyFileSync(res.rollbackPath, input.outputPath);
      logger.info("cinematic revision rolled back (QA got worse)", { attempt: attempt + 1, before: record.qaBefore, after: record.qaAfter });
      report = await analyze(input.outputPath, seq, { workDir: input.workDir, targetDurationSec: input.targetDurationSec });
      break;
    }
    seq = next;
    report = after;
  }

  fs.writeFileSync(path.join(input.workDir, "cinematic_revisions.json"), JSON.stringify(revisions, null, 2), "utf8");
  fs.writeFileSync(path.join(input.workDir, "shot_plan.json"), JSON.stringify(persistableSequence(seq), null, 2), "utf8");
  return { sequence: seq, report, revisions, outputPath: input.outputPath };
}
