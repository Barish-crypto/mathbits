/**
 * M30.1 visual diversity — anti-repetition accounting for directed shot lists.
 * Asset reuse is "intentional" only when the later shot names the earlier one
 * in continuityReferences (e.g. a wide → close-up reframe of one photo).
 */
import type { BuildDiversityReport, DiversityReport, ShotAssetRef, ShotSpec } from "./types.js";
import { hammingHex } from "./dhash.js";

/** dHash bit distance at or below which two stills count as near duplicates. */
export const NEAR_DUPLICATE_HAMMING = 8;

function primaryAsset(shot: ShotSpec): ShotAssetRef | undefined {
  return shot.visualAssets?.[0];
}

function refersTo(later: ShotSpec, earlier: ShotSpec): boolean {
  return (later.continuityReferences || []).includes(earlier.shotId);
}

export const buildDiversityReport: BuildDiversityReport = (shots: ShotSpec[]): DiversityReport => {
  const list = Array.isArray(shots) ? shots : [];
  const total = list.length;
  const unique = new Set<string>();
  let intentionalReuse = 0;
  let unintendedReuse = 0;
  let repeatedCompositions = 0;
  let repeatedCameraMoves = 0;

  list.forEach((shot, i) => {
    const id = primaryAsset(shot)?.assetId;
    if (id) {
      if (unique.has(id)) {
        const earlier = list.slice(0, i).filter((s) => primaryAsset(s)?.assetId === id);
        if (earlier.some((e) => refersTo(shot, e))) intentionalReuse++;
        else unintendedReuse++;
      }
      unique.add(id);
    }
    if (i > 0) {
      const prev = list[i - 1]!;
      if (shot.composition && shot.composition === prev.composition) repeatedCompositions++;
      if (shot.cameraMovement && shot.cameraMovement === prev.cameraMovement) repeatedCameraMoves++;
    }
  });

  const nearDuplicatePairs: DiversityReport["nearDuplicatePairs"] = [];
  for (let i = 0; i < total; i++) {
    const ha = primaryAsset(list[i]!)?.dHash;
    if (!ha) continue;
    for (let j = i + 1; j < total; j++) {
      const hb = primaryAsset(list[j]!)?.dHash;
      if (!hb) continue;
      const hamming = hammingHex(ha, hb);
      if (hamming <= NEAR_DUPLICATE_HAMMING) {
        nearDuplicatePairs.push({
          a: list[i]!.shotId,
          b: list[j]!.shotId,
          hamming,
          intentional: refersTo(list[j]!, list[i]!),
        });
      }
    }
  }

  const shotTypes = new Set(list.map((s) => s.shotType).filter(Boolean));
  return {
    uniqueAssets: unique.size,
    totalShots: total,
    repeatedAssetRate: total > 0 ? unintendedReuse / total : 0,
    intentionalReuse,
    repeatedCompositions,
    repeatedCameraMoves,
    shotTypeVariety: total > 0 ? shotTypes.size / total : 0,
    nearDuplicatePairs,
  };
};

export interface NearDuplicateMatch {
  shotId: string;
  assetId: string;
  hamming: number;
}

/** Incremental registry used while assets are being chosen shot by shot. */
export class DiversityTracker {
  private readonly byAsset = new Map<string, string[]>();
  private readonly hashes: Array<{ shotId: string; assetId: string; dHash: string }> = [];

  register(shot: Pick<ShotSpec, "shotId">, asset: Pick<ShotAssetRef, "assetId" | "dHash">): void {
    const shots = this.byAsset.get(asset.assetId) || [];
    if (!shots.includes(shot.shotId)) shots.push(shot.shotId);
    this.byAsset.set(asset.assetId, shots);
    if (asset.dHash) this.hashes.push({ shotId: shot.shotId, assetId: asset.assetId, dHash: asset.dHash });
  }

  isUsed(assetId: string): boolean {
    return this.byAsset.has(assetId);
  }

  /** Shots currently using assetId (registration order). */
  shotsUsing(assetId: string): string[] {
    return [...(this.byAsset.get(assetId) || [])];
  }

  /** Closest registered asset within NEAR_DUPLICATE_HAMMING, ignoring exceptShotIds. */
  nearDuplicateOf(dHash: string | null | undefined, exceptShotIds?: Iterable<string>): NearDuplicateMatch | null {
    if (!dHash) return null;
    const except = new Set(exceptShotIds || []);
    let best: NearDuplicateMatch | null = null;
    for (const h of this.hashes) {
      if (except.has(h.shotId)) continue;
      const hamming = hammingHex(dHash, h.dHash);
      if (hamming <= NEAR_DUPLICATE_HAMMING && (!best || hamming < best.hamming)) {
        best = { shotId: h.shotId, assetId: h.assetId, hamming };
      }
    }
    return best;
  }
}
