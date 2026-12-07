/**
 * PropAndAssetContinuity — props ↔ optional M13 cache keys / M19 assetIds.
 */
import { createHash } from "node:crypto";
import type { EvidenceStatus, PropEntity } from "./types.js";

export interface PropInput {
  name: string;
  description?: string;
  m13CacheKey?: string;
  m19AssetId?: string;
  ownerCharacterId?: string;
}

export function stablePropId(name: string, ownerCharacterId = ""): string {
  const key = `${name.trim().toLowerCase()}|${ownerCharacterId}`;
  return `prop_${createHash("sha256").update(key).digest("hex").slice(0, 12)}`;
}

export class PropAndAssetContinuityEngine {
  build(input: PropInput): PropEntity {
    const name = (input.name || "accent prop").trim();
    const propId = stablePropId(name, input.ownerCharacterId || "");
    const hasBind = Boolean(input.m13CacheKey || input.m19AssetId);
    const status: EvidenceStatus = hasBind ? "PARTIALLY_VERIFIED" : "ESTIMATED";
    return {
      propId,
      name,
      description: (input.description || name).trim(),
      m13CacheKey: input.m13CacheKey?.trim() || undefined,
      m19AssetId: input.m19AssetId?.trim() || "prim-box",
      ownerCharacterId: input.ownerCharacterId?.trim() || undefined,
      status,
      sources: ["prop_asset_continuity_engine", "m13_m19_bind_optional"],
    };
  }

  /** Reuse the same propId when the name+owner match. */
  reuseOrCreate(existing: PropEntity[], input: PropInput): PropEntity {
    const id = stablePropId(input.name, input.ownerCharacterId || "");
    const hit = existing.find((p) => p.propId === id);
    if (hit) return { ...hit, status: "VERIFIED", sources: [...hit.sources, "reused"] };
    return this.build(input);
  }
}
