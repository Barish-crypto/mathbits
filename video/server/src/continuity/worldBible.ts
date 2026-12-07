/**
 * WorldBible — aggregate world + locations + props + relationships.
 */
import { WorldIdentityEngine, type WorldIdentityInput } from "./worldIdentity.js";
import { LocationContinuityEngine } from "./locationContinuity.js";
import { PropAndAssetContinuityEngine } from "./propAndAssetContinuity.js";
import { RelationshipGraphEngine } from "./relationshipGraph.js";
import type { RelationshipKind, WorldBible } from "./types.js";

export interface WorldBibleSeed {
  seedTopic: string;
  worldName?: string;
  theme?: string;
  era?: string;
  tone?: string;
  rules?: string[];
  locationName?: string;
  locationDescription?: string;
  props?: Array<{
    name: string;
    description?: string;
    m13CacheKey?: string;
    m19AssetId?: string;
    ownerCharacterId?: string;
  }>;
  characterIds?: string[];
  relationships?: Array<{
    fromId: string;
    toId: string;
    kind: RelationshipKind;
    note?: string;
  }>;
}

export class WorldBibleEngine {
  private world = new WorldIdentityEngine();
  private locations = new LocationContinuityEngine();
  private props = new PropAndAssetContinuityEngine();
  private relationships = new RelationshipGraphEngine();

  build(seed: WorldBibleSeed): WorldBible {
    const worldInput: WorldIdentityInput = {
      seedTopic: seed.seedTopic,
      name: seed.worldName,
      theme: seed.theme,
      era: seed.era,
      tone: seed.tone,
      rules: seed.rules,
    };
    const world = this.world.build(worldInput);
    const location = this.locations.build({
      worldId: world.worldId,
      name: seed.locationName || `${world.theme} primary set`,
      description: seed.locationDescription,
    });

    const props = (seed.props || [{ name: "accent", m19AssetId: "prim-box" }]).map((p) =>
      this.props.build(p)
    );

    const edgeInputs = [...(seed.relationships || [])];
    const primaryChar = seed.characterIds?.[0];
    if (primaryChar) {
      edgeInputs.push({
        fromId: primaryChar,
        toId: location.locationId,
        kind: "at_location",
        note: "primary character at locked location",
      });
      if (props[0]) {
        edgeInputs.push({
          fromId: primaryChar,
          toId: props[0].propId,
          kind: "owns_prop",
          note: "primary prop binding",
        });
      }
    }

    return {
      world,
      locations: [location],
      props,
      relationships: this.relationships.buildGraph(edgeInputs),
    };
  }
}
