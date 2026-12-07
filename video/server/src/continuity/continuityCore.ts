/**
 * ContinuityCore — orchestrates M23 continuity engines into one package.
 * Functionally owned by ManagerAgent — NOT a 13th BaseAgent.
 */
import { randomUUID } from "node:crypto";
import {
  assertContinuityNoThirteenthAgent,
  continuityAgentMappingRecord,
} from "./agentMapping.js";
import { CharacterBibleEngine, type CharacterBibleSeed } from "./characterBible.js";
import { WorldBibleEngine } from "./worldBible.js";
import { WorldStateEngine } from "./worldState.js";
import { ContinuityValidationEngine } from "./continuityValidation.js";
import { ContinuityCorrectionEngine } from "./continuityCorrection.js";
import { ReferencePipelineEngine } from "./referencePipeline.js";
import {
  CONTINUITY_ENGINE_VERSION,
  CONTINUITY_PACKAGE_VERSION,
  type CharacterProfileFeed,
  type ContinuityMode,
  type ContinuityPackage,
  type PromptContinuityHints,
} from "./types.js";
import { savePackage } from "./store.js";

export interface ContinuityResolveInput {
  topic: string;
  language?: string;
  mode?: ContinuityMode;
  faceless?: boolean;
  sceneCount?: number;
  characters?: Array<{
    name: string;
    description?: string;
    outfit?: string;
    voiceId?: string;
    role?: string;
    palette?: string[];
    distinguishingFeatures?: string[];
    referencePath?: string;
  }>;
  brandHints?: string[];
  styleCharacterNotes?: string;
  locationName?: string;
  theme?: string;
  tone?: string;
  promptHints?: PromptContinuityHints;
  usePromptIntelligence?: boolean;
  autoCorrect?: boolean;
  persist?: boolean;
  episodeKey?: string;
}

function defaultPromptHints(language: string): PromptContinuityHints {
  const vi = language.toLowerCase().startsWith("vi");
  return {
    used: false,
    source: "safe_default",
    visualHint: vi
      ? "Giữ outfit/palette ổn định; không bịa điểm similarity."
      : "Keep outfit/palette stable; never invent similarity scores.",
    storyboardHint: vi
      ? "Location/prop IDs khóa xuyên cảnh."
      : "Lock location/prop IDs across scenes.",
    characterHint: vi
      ? "Dùng characterId ổn định; hash metadata thôi."
      : "Use stable characterId; metadata hash only.",
  };
}

function seedFromTopic(topic: string, brandHints?: string[], styleNotes?: string): CharacterBibleSeed {
  const name =
    brandHints?.[0]?.trim() ||
    (/host|guide|mentor|hero/i.exec(topic)?.[0]
      ? topic.match(/host|guide|mentor|hero/i)![0]
      : "Subject");
  const description =
    (styleNotes || "").trim() ||
    `On-theme subject for: ${topic.slice(0, 120)}`;
  return {
    name: name.length > 48 ? "Subject" : name,
    description,
    outfit: brandHints?.[1],
    palette: brandHints?.filter((h) => /^#|[a-z]+$/i.test(h)).slice(0, 4),
    distinguishingFeatures: brandHints?.slice(0, 2),
    seedTopic: topic,
    role: "subject",
    locked: true,
  };
}

export class ContinuityCore {
  private characterBible = new CharacterBibleEngine();
  private worldBible = new WorldBibleEngine();
  private worldState = new WorldStateEngine();
  private validation = new ContinuityValidationEngine();
  private correction = new ContinuityCorrectionEngine();
  private references = new ReferencePipelineEngine();

  async resolve(input: ContinuityResolveInput): Promise<ContinuityPackage> {
    assertContinuityNoThirteenthAgent();

    const seedTopic = (input.topic || "").trim() || "untitled topic";
    const language = (input.language || "en").trim() || "en";
    const mode: ContinuityMode = input.mode || "2d";
    const faceless = input.faceless === true;
    const sceneCount = Math.max(1, Math.min(input.sceneCount || 3, 12));

    let promptHints = input.promptHints || defaultPromptHints(language);
    if (input.usePromptIntelligence && !input.promptHints) {
      try {
        const { getPromptHintsForAgents } = await import("../prompts/promptIntelligence.js");
        const hints = await getPromptHintsForAgents({
          topic: seedTopic,
          language,
          role: "visual",
        });
        promptHints = {
          used: true,
          source: "prompt_intelligence",
          visualHint: hints?.visualHint || defaultPromptHints(language).visualHint,
          storyboardHint: hints?.storyboardHint || defaultPromptHints(language).storyboardHint,
          characterHint: defaultPromptHints(language).characterHint,
        };
      } catch {
        promptHints = defaultPromptHints(language);
      }
    }

    let characters = faceless
      ? []
      : this.characterBible.buildMany(
          (input.characters?.length
            ? input.characters.map((c) => ({
                ...c,
                seedTopic,
                palette: c.palette,
              }))
            : [seedFromTopic(seedTopic, input.brandHints, input.styleCharacterNotes)]
          ) as CharacterBibleSeed[]
        );

    const worldBible = this.worldBible.build({
      seedTopic,
      theme: input.theme,
      tone: input.tone,
      locationName: input.locationName,
      characterIds: characters.map((c) => c.characterId),
      props: [
        {
          name: "accent",
          description: "series accent prop",
          m19AssetId: "prim-box",
          ownerCharacterId: characters[0]?.characterId,
        },
      ],
    });

    let worldStates = this.worldState.sequence({
      worldId: worldBible.world.worldId,
      episodeKey: input.episodeKey || "ep1",
      sceneCount,
      characterIds: characters.map((c) => c.characterId),
      locationId: worldBible.locations[0]?.locationId,
      propIds: worldBible.props.map((p) => p.propId),
    });

    let validation = this.validation.validate({
      characters,
      worldBible,
      worldStates,
      mode,
      faceless,
    });

    let correction = undefined;
    if (input.autoCorrect !== false) {
      const fixed = this.correction.correct({
        characters,
        worldBible,
        worldStates,
        validation,
      });
      characters = fixed.characters;
      worldStates = fixed.worldStates;
      // worldBible relationships may have been pruned
      Object.assign(worldBible, fixed.worldBible);
      correction = fixed.correction;
      validation = this.validation.validate({
        characters,
        worldBible,
        worldStates,
        mode,
        faceless,
      });
    }

    const references = this.references.buildBindings({
      characters,
      worldBible,
      sceneCount,
      mode,
    });

    const characterProfiles: CharacterProfileFeed[] = characters.map((c) => ({
      name: c.identity.name,
      description: c.appearance.description,
      outfit: c.appearance.outfit,
      voiceId: c.identity.voiceId,
      visualReferenceUrl: c.appearance.referencePath,
      characterId: c.characterId,
    }));

    const limitations = [
      "No vision/embedding provider — visualSimilarityStatus=UNAVAILABLE; score=null",
      "2D reference images are not 3D continuity proofs",
      "M19 binds use scene-local object/asset vocabulary only",
      "Faceless mode locks brand/palette continuity without on-camera identity",
      "$0 local-first — no paid similarity APIs",
    ];

    const pkg: ContinuityPackage = {
      id: `cont_${randomUUID().slice(0, 12)}`,
      version: CONTINUITY_PACKAGE_VERSION,
      engineVersion: CONTINUITY_ENGINE_VERSION,
      createdAt: new Date().toISOString(),
      seedTopic,
      language,
      mode,
      faceless,
      characters,
      worldBible,
      worldStates,
      references,
      validation: {
        ...validation,
        appearanceSimilarityScore: null,
        appearanceSimilarityStatus: "UNAVAILABLE",
      },
      correction,
      promptHints,
      characterProfiles,
      agentMapping: continuityAgentMappingRecord(),
      limitations,
      spendCents: 0,
    };

    if (input.persist !== false) {
      savePackage(pkg);
    }
    return pkg;
  }

  validatePackage(pkg: ContinuityPackage) {
    return this.validation.validate({
      characters: pkg.characters,
      worldBible: pkg.worldBible,
      worldStates: pkg.worldStates,
      mode: pkg.mode,
      faceless: pkg.faceless,
    });
  }

  correctPackage(pkg: ContinuityPackage): ContinuityPackage {
    const fixed = this.correction.correct({
      characters: pkg.characters,
      worldBible: pkg.worldBible,
      worldStates: pkg.worldStates,
      validation: pkg.validation,
    });
    const validation = this.validation.validate({
      characters: fixed.characters,
      worldBible: fixed.worldBible,
      worldStates: fixed.worldStates,
      mode: pkg.mode,
      faceless: pkg.faceless,
    });
    const next: ContinuityPackage = {
      ...pkg,
      characters: fixed.characters,
      worldBible: fixed.worldBible,
      worldStates: fixed.worldStates,
      validation: {
        ...validation,
        appearanceSimilarityScore: null,
        appearanceSimilarityStatus: "UNAVAILABLE",
      },
      correction: fixed.correction,
      characterProfiles: fixed.characters.map((c) => ({
        name: c.identity.name,
        description: c.appearance.description,
        outfit: c.appearance.outfit,
        voiceId: c.identity.voiceId,
        visualReferenceUrl: c.appearance.referencePath,
        characterId: c.characterId,
      })),
      spendCents: 0,
    };
    savePackage(next);
    return next;
  }

  toCharacterProfiles(pkg: ContinuityPackage): CharacterProfileFeed[] {
    return pkg.characterProfiles.map((p) => ({ ...p }));
  }

  bindScene(pkg: ContinuityPackage, sceneIndex = 1) {
    return this.references.bindScene({
      worldBible: pkg.worldBible,
      characters: pkg.characters,
      sceneIndex,
    });
  }
}
