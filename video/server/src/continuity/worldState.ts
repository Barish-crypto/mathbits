/**
 * WorldState — per-scene mutable snapshot for continuity tracking.
 */
import type { EvidenceStatus, WorldStateSnapshot } from "./types.js";

export interface WorldStateInput {
  worldId: string;
  episodeKey?: string;
  sceneNumber: number;
  presentCharacterIds: string[];
  locationId?: string;
  activePropIds?: string[];
  notes?: string[];
}

export class WorldStateEngine {
  snapshot(input: WorldStateInput): WorldStateSnapshot {
    const status: EvidenceStatus =
      input.presentCharacterIds.length > 0 && input.locationId
        ? "PARTIALLY_VERIFIED"
        : "ESTIMATED";
    return {
      worldId: input.worldId,
      episodeKey: (input.episodeKey || "ep1").trim(),
      sceneNumber: Math.max(1, Math.floor(input.sceneNumber || 1)),
      presentCharacterIds: [...input.presentCharacterIds],
      locationId: input.locationId,
      activePropIds: [...(input.activePropIds || [])],
      notes: [...(input.notes || [])],
      status,
    };
  }

  /** Build sequential scene states with locked character/location continuity. */
  sequence(opts: {
    worldId: string;
    episodeKey?: string;
    sceneCount: number;
    characterIds: string[];
    locationId?: string;
    propIds?: string[];
  }): WorldStateSnapshot[] {
    const n = Math.max(1, Math.min(opts.sceneCount || 1, 12));
    return Array.from({ length: n }, (_, i) =>
      this.snapshot({
        worldId: opts.worldId,
        episodeKey: opts.episodeKey,
        sceneNumber: i + 1,
        presentCharacterIds: opts.characterIds,
        locationId: opts.locationId,
        activePropIds: opts.propIds,
        notes: [`scene ${i + 1} continuity lock`],
      })
    );
  }
}
