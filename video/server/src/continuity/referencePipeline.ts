/**
 * ReferencePipeline — wire VisualGenerator / M19 scene object binds (character design outside spine).
 * Metadata + prompt fragments only; no fabricated vision scores.
 */
import type {
  CharacterBible,
  ContinuityMode,
  EvidenceStatus,
  ReferenceBinding,
  WorldBible,
} from "./types.js";

export interface ReferencePipelineInput {
  characters: CharacterBible[];
  worldBible: WorldBible;
  sceneCount: number;
  mode: ContinuityMode;
}

export interface SceneBindResult {
  sceneIdHint: string;
  objectBinds: Array<{
    continuityId: string;
    m19ObjectId: string;
    m19AssetId?: string;
    kind: "character" | "location" | "prop";
  }>;
  layerBinds: string[];
  honestyNote: string;
}

export class ReferencePipelineEngine {
  buildBindings(input: ReferencePipelineInput): ReferenceBinding[] {
    const n = Math.max(1, Math.min(input.sceneCount || 1, 12));
    const bindings: ReferenceBinding[] = [];
    const loc = input.worldBible.locations[0];
    const prop = input.worldBible.props[0];

    for (let i = 1; i <= n; i++) {
      for (const c of input.characters) {
        bindings.push({
          characterId: c.characterId,
          sceneNumber: i,
          promptFragment: [
            `Keep identity ${c.characterId} (${c.identity.name})`,
            c.appearance.outfit ? `outfit:${c.appearance.outfit}` : "",
            `hash:${c.appearance.appearanceHash}`,
            "visualSimilarity:UNAVAILABLE",
          ]
            .filter(Boolean)
            .join(" | "),
          m19ObjectId: "obj-subject",
          m13Hint: c.appearance.referenceHash
            ? `refHash:${c.appearance.referenceHash}`
            : `appearanceHash:${c.appearance.appearanceHash}`,
          status: "ESTIMATED" as EvidenceStatus,
        });
      }
      if (loc) {
        bindings.push({
          locationId: loc.locationId,
          sceneNumber: i,
          promptFragment: `location ${loc.locationId} (${loc.name}); layers=${loc.m19LayerIds.join(",")}`,
          m19ObjectId: loc.m19ObjectIds[0] || "obj-backdrop",
          status: "PARTIALLY_VERIFIED",
        });
      }
      if (prop) {
        bindings.push({
          propId: prop.propId,
          sceneNumber: i,
          promptFragment: `prop ${prop.propId} (${prop.name}) asset=${prop.m19AssetId || "prim-box"}`,
          m19ObjectId: "obj-accent",
          m13Hint: prop.m13CacheKey,
          status: prop.m13CacheKey ? "PARTIALLY_VERIFIED" : "ESTIMATED",
        });
      }
    }
    return bindings;
  }

  /** Map continuity IDs onto M19 VirtualScene object/asset vocabulary without GPU claims. */
  bindScene(opts: {
    worldBible: WorldBible;
    characters: CharacterBible[];
    sceneIndex?: number;
  }): SceneBindResult {
    const loc = opts.worldBible.locations[0];
    const objectBinds: SceneBindResult["objectBinds"] = [];
    for (const c of opts.characters) {
      objectBinds.push({
        continuityId: c.characterId,
        m19ObjectId: "obj-subject",
        kind: "character",
      });
    }
    if (loc) {
      for (const oid of loc.m19ObjectIds) {
        objectBinds.push({
          continuityId: loc.locationId,
          m19ObjectId: oid,
          kind: "location",
        });
      }
    }
    for (const prop of opts.worldBible.props) {
      objectBinds.push({
        continuityId: prop.propId,
        m19ObjectId: "obj-accent",
        m19AssetId: prop.m19AssetId || "prim-box",
        kind: "prop",
      });
    }
    return {
      sceneIdHint: `scene-bind-${opts.sceneIndex || 1}`,
      objectBinds,
      layerBinds: loc?.m19LayerIds || ["bg", "mid", "fg", "subject"],
      honestyNote:
        "M19 binds are ID vocabulary only — not offline GPU/3D appearance continuity proof.",
    };
  }
}
