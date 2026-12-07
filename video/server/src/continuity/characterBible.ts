/**
 * CharacterBible — aggregate identity + appearance into a locked bible entry.
 */
import { CharacterIdentityEngine, type CharacterIdentityInput } from "./characterIdentity.js";
import { CharacterAppearanceEngine, type CharacterAppearanceInput } from "./characterAppearance.js";
import type { CharacterBible } from "./types.js";

export interface CharacterBibleSeed {
  name: string;
  description?: string;
  outfit?: string;
  voiceId?: string;
  role?: string;
  aliases?: string[];
  palette?: string[];
  distinguishingFeatures?: string[];
  referencePath?: string;
  seedTopic?: string;
  locked?: boolean;
}

export class CharacterBibleEngine {
  private identity = new CharacterIdentityEngine();
  private appearance = new CharacterAppearanceEngine();

  build(seed: CharacterBibleSeed): CharacterBible {
    const idInput: CharacterIdentityInput = {
      name: seed.name,
      description: seed.description,
      role: seed.role,
      voiceId: seed.voiceId,
      aliases: seed.aliases,
      seedTopic: seed.seedTopic,
    };
    const identity = this.identity.build(idInput);
    const appInput: CharacterAppearanceInput = {
      characterId: identity.characterId,
      description: seed.description || identity.name,
      outfit: seed.outfit,
      palette: seed.palette,
      distinguishingFeatures: seed.distinguishingFeatures,
      referencePath: seed.referencePath,
    };
    const appearance = this.appearance.build(appInput);
    return {
      characterId: identity.characterId,
      identity,
      appearance,
      locked: seed.locked !== false,
    };
  }

  buildMany(seeds: CharacterBibleSeed[]): CharacterBible[] {
    const out: CharacterBible[] = [];
    const seen = new Set<string>();
    for (const s of seeds) {
      const bible = this.build(s);
      if (seen.has(bible.characterId)) continue;
      seen.add(bible.characterId);
      out.push(bible);
    }
    return out;
  }
}
