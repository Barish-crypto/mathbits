/**
 * Attach M4.2 domain educational clip to free-produce cinematic shots.
 * Parallel to attachAlgorithmVisuals — used when topic matches an IMPLEMENTED domain concept
 * outside the algorithms plugin (Create can produce math/physics/bio/… boards).
 */
import fs from "node:fs";
import path from "node:path";
import type { CreativeBrief, ShotAssetRef, ShotSpec } from "../direction/types.js";
import { detectAlgorithmVizKind } from "../direction/algorithmViz.js";
import { detectDomain, runDomainPipeline } from "./registry.js";
import { renderDomainClipMp4 } from "./render/domainClip.js";

const DOMAIN_CREATE_IDS = new Set([
  "mathematics",
  "physics",
  "chemistry",
  "biology",
  "astronomy",
  "computer_science",
]);

/** CS concepts that should stay on algorithm_viz / algorithms plugin — not domain lavfi. */
const CS_DEFER_TO_ALGO = new Set(["algorithms_delegate"]);

/** True when Create should use M4.2 domain board instead of algorithm / stock. */
export function shouldAttachDomainVisuals(topic: string): boolean {
  const t = topic || "";
  // Proven algorithm boards win over CS "algorithms_delegate" catch-all.
  const algoKind = detectAlgorithmVizKind(t);
  if (algoKind !== "generic") return false;

  const hit = detectDomain(t);
  if (!hit.plugin || !hit.conceptId || !hit.domainId) return false;
  if (!DOMAIN_CREATE_IDS.has(hit.domainId)) return false;
  if (CS_DEFER_TO_ALGO.has(hit.conceptId)) return false;
  const cap = hit.plugin.conceptStatus[hit.conceptId];
  return cap === "IMPLEMENTED";
}

export async function attachDomainVisuals(
  shots: ShotSpec[],
  workDir: string,
  brief: Pick<CreativeBrief, "topic" | "brandId" | "nicheId">
): Promise<{
  shots: ShotSpec[];
  domainId: string;
  conceptId: string;
  mp4Path: string;
} | null> {
  const topic = String(brief.topic || "").trim();
  if (!topic || !shots.length || !shouldAttachDomainVisuals(topic)) return null;

  const requestedDur = Math.max(
    8,
    Math.min(
      25,
      shots.reduce((acc, s) => acc + Math.max(0.6, Number(s.durationSec) || 2), 0)
    )
  );
  // Product Create target ~20–25s music_only.
  const durationSec = Math.max(20, Math.min(25, requestedDur >= 18 ? requestedDur : 22));

  const pipe = runDomainPipeline(topic, {}, { durationSec, stepCount: 16 });
  if (!pipe.ok || !pipe.frames?.length || !pipe.hit?.domainId || !pipe.hit.conceptId) {
    return null;
  }

  const dir = path.join(workDir, "shots");
  fs.mkdirSync(dir, { recursive: true });
  const mp4Path = path.join(dir, `domain_${pipe.hit.domainId}_${pipe.hit.conceptId}.mp4`);
  await renderDomainClipMp4(mp4Path, pipe.frames, {
    width: 1080,
    height: 1920,
    durationSec,
    motionFps: 12,
    outFps: 30,
  });

  const poster = mp4Path.replace(/\.mp4$/i, "_poster.png");
  const seed = shots[0]!;
  const asset: ShotAssetRef = {
    assetId: `domain_viz:${pipe.hit.domainId}:${pipe.hit.conceptId}`,
    localPath: mp4Path,
    provider: "domain_viz",
    kind: "video",
    width: 1080,
    height: 1920,
    metadataText: `${pipe.hit.domainId}/${pipe.hit.conceptId} domain board durationSec=${durationSec}`,
    query: `${topic} educational domain visualization`,
    attribution: {
      domainId: pipe.hit.domainId,
      conceptId: pipe.hit.conceptId,
      posterPng: fs.existsSync(poster) ? poster : undefined,
      singleBoard: true,
      realtime: false,
      m42: true,
    },
  };

  const single: ShotSpec = {
    ...seed,
    shotId: seed.shotId || "shot-1",
    index: 0,
    startSec: 0,
    durationSec,
    narrativePurpose: "explanation",
    shotType: "wide",
    cameraMovement: "static",
    subject: `${pipe.hit.domainId} visualization`,
    subjectAction: pipe.hit.conceptId,
    environment: "educational domain diagram board",
    composition: "centered",
    transitionIn: "hard_cut",
    renderingInstructions: ["grade_intensity:0", "mathbits_domain_board"],
    visualConcept: {
      key: pipe.hit.conceptId,
      subject: `${pipe.hit.domainId} ${pipe.hit.conceptId}`,
      action: "continuous domain simulation",
      environment: "dark educational board",
      negativeTerms: ["person", "face", "portrait", "lifestyle"],
      queries: [`${topic} domain visualization`],
      literal: true,
      confidence: 0.92,
      source: "lexicon",
    },
    visualAssets: [asset],
    continuityReferences: [],
    alignment: {
      score: 0.92,
      confidence: "high",
      method: "procedural_by_construction",
      matchedTerms: [pipe.hit.domainId, pipe.hit.conceptId],
      contradictions: [],
      note: `m42:${pipe.hit.domainId}:${pipe.hit.conceptId}`,
    },
    productionMode: "stock_composite",
  };

  fs.writeFileSync(
    path.join(workDir, "domain_viz.json"),
    JSON.stringify(
      {
        domainId: pipe.hit.domainId,
        conceptId: pipe.hit.conceptId,
        durationSec,
        frames: pipe.frames.length,
        scienceOk: pipe.science?.ok ?? null,
        mp4Path,
        singleBoard: true,
        audioExpect: "music_only",
      },
      null,
      2
    ),
    "utf8"
  );

  return {
    shots: [single],
    domainId: pipe.hit.domainId,
    conceptId: pipe.hit.conceptId,
    mp4Path,
  };
}
