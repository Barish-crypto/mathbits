/**
 * LocationContinuity — location entities + optional M19 layer/object binds.
 */
import { createHash } from "node:crypto";
import type { EvidenceStatus, LocationEntity } from "./types.js";

export interface LocationInput {
  worldId: string;
  name: string;
  description?: string;
  m19LayerIds?: string[];
  m19ObjectIds?: string[];
}

export function stableLocationId(worldId: string, name: string): string {
  const key = `${worldId}|${name.trim().toLowerCase()}`;
  return `loc_${createHash("sha256").update(key).digest("hex").slice(0, 12)}`;
}

/** Default M19 layer vocabulary from VirtualWorld / scene defaults. */
export const DEFAULT_M19_LAYERS = ["bg", "mid", "fg", "subject"] as const;

export class LocationContinuityEngine {
  build(input: LocationInput): LocationEntity {
    const name = (input.name || "primary location").trim();
    const locationId = stableLocationId(input.worldId, name);
    const layers = (input.m19LayerIds || [...DEFAULT_M19_LAYERS]).map(String);
    const objects = (input.m19ObjectIds || ["obj-backdrop", "obj-floor"]).map(String);
    const status: EvidenceStatus =
      input.m19LayerIds?.length || input.m19ObjectIds?.length
        ? "PARTIALLY_VERIFIED"
        : "ESTIMATED";
    return {
      locationId,
      worldId: input.worldId,
      name,
      description: (input.description || `${name} in world ${input.worldId}`).trim(),
      m19LayerIds: layers,
      m19ObjectIds: objects,
      status,
      sources: ["location_continuity_engine", "m19_id_vocabulary"],
    };
  }

  /** Ensure same locationId across N scene transitions. */
  lockAcrossScenes(location: LocationEntity, sceneCount: number): LocationEntity[] {
    const n = Math.max(1, Math.min(sceneCount || 1, 12));
    return Array.from({ length: n }, () => ({ ...location }));
  }
}
