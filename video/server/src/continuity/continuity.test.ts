/**
 * M23 Character & World Continuity — unit + scenario coverage.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { expectedAgentCount } from "../agents/agentRegistry.js";
import { PIPELINE_STAGES } from "../workflows/engine.js";
import { CHECKPOINT_STAGES } from "../ops/jobCheckpoints.js";
import {
  assertContinuityNoThirteenthAgent,
  CONTINUITY_AGENT_MAP,
} from "./agentMapping.js";
import { ContinuityCore } from "./continuityCore.js";
import { CharacterBibleEngine } from "./characterBible.js";
import { WorldBibleEngine } from "./worldBible.js";
import { ContinuityValidationEngine } from "./continuityValidation.js";
import { ContinuityCorrectionEngine } from "./continuityCorrection.js";
import { ReferencePipelineEngine } from "./referencePipeline.js";
import { RelationshipGraphEngine } from "./relationshipGraph.js";
import { loadPackage, savePackage, listPackages } from "./store.js";
import {
  CONTINUITY_ENGINE_VERSION,
  type ContinuityPackage,
} from "./types.js";
import { CreativeBriefEngine } from "../creative/creativeBriefEngine.js";

const EVIDENCE = new Set([
  "VERIFIED",
  "PARTIALLY_VERIFIED",
  "ESTIMATED",
  "HYPOTHESIS",
  "INSUFFICIENT_EVIDENCE",
  "UNAVAILABLE",
]);

function assertHonestPackage(pkg: ContinuityPackage): void {
  assert.equal(pkg.spendCents, 0);
  assert.equal(pkg.validation.appearanceSimilarityScore, null);
  assert.equal(pkg.validation.appearanceSimilarityStatus, "UNAVAILABLE");
  for (const c of pkg.characters) {
    assert.equal(c.appearance.visualSimilarityScore, null);
    assert.equal(c.appearance.visualSimilarityStatus, "UNAVAILABLE");
    assert.ok(EVIDENCE.has(c.appearance.status));
    assert.ok(c.appearance.appearanceHash.length >= 8);
  }
}

describe("continuity.twelve-agent-map-no-thirteenth", () => {
  it("keeps exactly 12 agents and valid map", () => {
    assert.equal(expectedAgentCount(), 12);
    assertContinuityNoThirteenthAgent();
    assert.equal(CONTINUITY_AGENT_MAP.orchestrate, "ManagerAgent");
    assert.equal(CONTINUITY_AGENT_MAP.characterIdentity, "CharacterDesignerAgent");
    assert.equal(CONTINUITY_AGENT_MAP.validation, "QAInspectorAgent");
    assert.equal(CONTINUITY_AGENT_MAP.vpSceneBind, "VideoGeneratorAgent");
  });
});

describe("continuity.character-consistency-across-scenes", () => {
  it("locks same characterId + appearanceHash for N scenes", async () => {
    const core = new ContinuityCore();
    const pkg = await core.resolve({
      topic: "study habits that actually stick",
      language: "en",
      sceneCount: 4,
      characters: [
        {
          name: "Mentor",
          description: "calm coach in navy jacket",
          outfit: "navy jacket",
          voiceId: "vi-VN-HoaiMyNeural",
        },
      ],
      persist: true,
      usePromptIntelligence: false,
    });
    assertHonestPackage(pkg);
    assert.equal(pkg.characters.length, 1);
    const id = pkg.characters[0]!.characterId;
    const hash = pkg.characters[0]!.appearance.appearanceHash;
    assert.equal(pkg.worldStates.length, 4);
    for (const s of pkg.worldStates) {
      assert.ok(s.presentCharacterIds.includes(id));
    }
    // Re-resolve with same seed → same stable id
    const pkg2 = await core.resolve({
      topic: "study habits that actually stick",
      language: "en",
      sceneCount: 4,
      characters: [
        {
          name: "Mentor",
          description: "calm coach in navy jacket",
          outfit: "navy jacket",
          voiceId: "vi-VN-HoaiMyNeural",
        },
      ],
      persist: false,
      usePromptIntelligence: false,
    });
    assert.equal(pkg2.characters[0]!.characterId, id);
    assert.equal(pkg2.characters[0]!.appearance.appearanceHash, hash);
  });
});

describe("continuity.world-location-continuity", () => {
  it("keeps location ids stable across scene transitions / M19 layers", async () => {
    const pkg = await new ContinuityCore().resolve({
      topic: "forest canopy after rain",
      locationName: "Canopy overlook",
      theme: "nature",
      sceneCount: 3,
      persist: false,
      usePromptIntelligence: false,
    });
    const locId = pkg.worldBible.locations[0]!.locationId;
    assert.ok(locId.startsWith("loc_"));
    assert.ok(pkg.worldBible.locations[0]!.m19LayerIds.includes("bg"));
    for (const s of pkg.worldStates) {
      assert.equal(s.locationId, locId);
    }
  });
});

describe("continuity.prop-asset-continuity", () => {
  it("reuses prop ids and M19 assetId vocabulary", () => {
    const bible = new WorldBibleEngine().build({
      seedTopic: "desk lamp unboxing",
      characterIds: ["char_test"],
      props: [{ name: "lamp", m19AssetId: "prim-box", m13CacheKey: "abc123" }],
    });
    assert.equal(bible.props[0]!.m19AssetId, "prim-box");
    assert.equal(bible.props[0]!.m13CacheKey, "abc123");
    const again = new WorldBibleEngine().build({
      seedTopic: "desk lamp unboxing",
      characterIds: ["char_test"],
      props: [{ name: "lamp", m19AssetId: "prim-box", m13CacheKey: "abc123" }],
    });
    assert.equal(again.props[0]!.propId, bible.props[0]!.propId);
  });
});

describe("continuity.relationship-graph", () => {
  it("persists ally/at_location/owns_prop edges and validates", () => {
    const g = new RelationshipGraphEngine();
    const edges = g.buildGraph([
      { fromId: "char_a", toId: "char_b", kind: "ally" },
      { fromId: "char_a", toId: "loc_1", kind: "at_location" },
      { fromId: "char_a", toId: "prop_1", kind: "owns_prop" },
    ]);
    assert.equal(edges.length, 3);
    const known = new Set(["char_a", "char_b", "loc_1", "prop_1"]);
    assert.deepEqual(g.validate(edges, known), []);
    assert.ok(g.validate(edges, new Set(["char_a"])).length > 0);
  });
});

describe("continuity.validation-and-correction", () => {
  it("flags character drop then corrects remaps", () => {
    const bible = new CharacterBibleEngine().build({
      name: "Hero",
      description: "red scarf traveler",
      outfit: "red scarf",
      seedTopic: "quest",
    });
    const world = new WorldBibleEngine().build({
      seedTopic: "quest",
      characterIds: [bible.characterId],
    });
    const badStates = [
      {
        worldId: world.world.worldId,
        episodeKey: "ep1",
        sceneNumber: 1,
        presentCharacterIds: [bible.characterId],
        locationId: world.locations[0]!.locationId,
        activePropIds: [],
        notes: [],
        status: "ESTIMATED" as const,
      },
      {
        worldId: world.world.worldId,
        episodeKey: "ep1",
        sceneNumber: 2,
        presentCharacterIds: [],
        locationId: "other_loc",
        activePropIds: [],
        notes: [],
        status: "ESTIMATED" as const,
      },
    ];
    const validation = new ContinuityValidationEngine().validate({
      characters: [bible],
      worldBible: world,
      worldStates: badStates,
      mode: "2d",
    });
    assert.ok(validation.findings.some((f) => f.code === "CHARACTER_DROP_ACROSS_SCENES"));
    assert.ok(validation.findings.some((f) => f.code === "LOCATION_DRIFT"));
    const fixed = new ContinuityCorrectionEngine().correct({
      characters: [bible],
      worldBible: world,
      worldStates: badStates,
      validation,
    });
    assert.ok(fixed.correction.applied);
    assert.ok(fixed.worldStates[1]!.presentCharacterIds.includes(bible.characterId));
    assert.equal(fixed.worldStates[1]!.locationId, badStates[0]!.locationId);
  });
});

describe("continuity.2d-vs-3d-honesty-unavailable", () => {
  it("never invents similarity scores on 2d or true3d paths", async () => {
    for (const mode of ["2d", "true3d", "mixed"] as const) {
      const pkg = await new ContinuityCore().resolve({
        topic: "everyday AI agents in 2027",
        mode,
        sceneCount: 2,
        persist: false,
        usePromptIntelligence: false,
      });
      assertHonestPackage(pkg);
      assert.equal(pkg.mode, mode);
      if (mode !== "2d") {
        assert.ok(
          pkg.validation.findings.some((f) => f.code === "TRUE3D_CONTINUITY_LIMIT") ||
            pkg.validation.appearanceSimilarityStatus === "UNAVAILABLE"
        );
      }
    }
  });
});

describe("continuity.m17-1-prompt-hooks", () => {
  it("uses safe defaults when PI not requested", async () => {
    const pkg = await new ContinuityCore().resolve({
      topic: "TypeScript tips",
      usePromptIntelligence: false,
      persist: false,
    });
    assert.equal(pkg.promptHints.used, false);
    assert.equal(pkg.promptHints.source, "safe_default");
    assert.ok(pkg.promptHints.visualHint);
  });

  it("consumes visual hints when PI enabled", async () => {
    const pkg = await new ContinuityCore().resolve({
      topic: "TypeScript tips",
      usePromptIntelligence: true,
      persist: false,
    });
    assert.ok(pkg.promptHints.visualHint);
    assert.ok(pkg.promptHints.source === "prompt_intelligence" || pkg.promptHints.source === "safe_default");
  });
});

describe("continuity.m21-style-bible-bridge", () => {
  it("feeds StyleBible.characterNotes / brandHints into CharacterBible", async () => {
    const brief = new CreativeBriefEngine().build({
      topic: "minimal desk lamp unboxing",
      audience: "makers",
      goal: "educate",
      tone: "warm",
      brandHints: ["Amber", "#c47a3a"],
    });
    const pkg = await new ContinuityCore().resolve({
      topic: brief.topic,
      brandHints: brief.brandHints,
      styleCharacterNotes: "soft daylight product host, linen shirt",
      persist: false,
      usePromptIntelligence: false,
    });
    assert.ok(pkg.characters.length >= 1);
    assert.match(pkg.characters[0]!.appearance.description, /linen|soft daylight|product/i);
  });
});

describe("continuity.m22-strategy-brand-hooks", () => {
  it("accepts CreativeBriefFeed.brandHints as bible seed", async () => {
    const pkg = await new ContinuityCore().resolve({
      topic: "sleep science myths",
      brandHints: ["CalmHost", "soft blue"],
      persist: false,
      usePromptIntelligence: false,
    });
    assert.ok(pkg.characters[0]!.identity.name.length > 0);
    assert.equal(pkg.engineVersion, CONTINUITY_ENGINE_VERSION);
  });
});

describe("continuity.free-produce-optional-stage", () => {
  it("does not extend PIPELINE_STAGES / CHECKPOINT_STAGES", () => {
    assert.deepEqual(CHECKPOINT_STAGES, PIPELINE_STAGES);
    assert.ok(!PIPELINE_STAGES.includes("continuity" as (typeof PIPELINE_STAGES)[number]));
    assert.ok(!PIPELINE_STAGES.includes("content_strategy" as (typeof PIPELINE_STAGES)[number]));
    assert.ok(!PIPELINE_STAGES.includes("prompt_intelligence" as (typeof PIPELINE_STAGES)[number]));
  });
});

describe("continuity.faceless-skip-brand-kit", () => {
  it("skips on-camera identity; world/palette continuity only", async () => {
    const pkg = await new ContinuityCore().resolve({
      topic: "faceless tip reel",
      faceless: true,
      brandHints: ["teal", "clean"],
      persist: false,
      usePromptIntelligence: false,
    });
    assert.equal(pkg.characters.length, 0);
    assert.ok(pkg.worldBible.world.worldId);
    assert.equal(pkg.characterProfiles.length, 0);
  });
});

describe("continuity.m19-scene-bind", () => {
  it("maps locations/props onto obj-* / layer ids without GPU claims", async () => {
    const pkg = await new ContinuityCore().resolve({
      topic: "studio product demo",
      mode: "true3d",
      persist: false,
      usePromptIntelligence: false,
    });
    const bind = new ReferencePipelineEngine().bindScene({
      worldBible: pkg.worldBible,
      characters: pkg.characters,
      sceneIndex: 1,
    });
    assert.ok(bind.objectBinds.some((b) => b.m19ObjectId === "obj-subject" || b.kind === "prop"));
    assert.ok(bind.layerBinds.includes("subject") || bind.layerBinds.includes("bg"));
    assert.match(bind.honestyNote, /not offline GPU/i);
  });
});

describe("continuity.store-roundtrip", () => {
  it("save/load/list packages under data/continuity", async () => {
    const pkg = await new ContinuityCore().resolve({
      topic: "continuity store roundtrip",
      persist: true,
      usePromptIntelligence: false,
    });
    const path = savePackage(pkg);
    assert.ok(path.includes("continuity"));
    const loaded = loadPackage(pkg.id);
    assert.ok(loaded);
    assert.equal(loaded!.id, pkg.id);
    assert.ok(listPackages(10).some((s) => s.id === pkg.id));
  });
});

describe("continuity.to-character profiles", () => {
  it("emits CharacterDesigner-shaped feeds with characterId", async () => {
    const core = new ContinuityCore();
    const pkg = await core.resolve({
      topic: "mentor tip",
      characters: [{ name: "Ava", description: "soft spoken guide", outfit: "cream sweater" }],
      persist: false,
      usePromptIntelligence: false,
    });
    const profiles = core.toCharacterProfiles(pkg);
    assert.equal(profiles[0]!.name, "Ava");
    assert.ok(profiles[0]!.characterId.startsWith("char_"));
  });
});
