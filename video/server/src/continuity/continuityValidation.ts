/**
 * ContinuityValidation — cross-scene checks; vision dims → UNAVAILABLE.
 */
import type {
  CharacterBible,
  ContinuityFinding,
  ContinuityMode,
  ContinuityValidationReport,
  RelationshipEdge,
  WorldBible,
  WorldStateSnapshot,
} from "./types.js";
import { RelationshipGraphEngine } from "./relationshipGraph.js";

export interface ValidateInput {
  characters: CharacterBible[];
  worldBible: WorldBible;
  worldStates: WorldStateSnapshot[];
  mode: ContinuityMode;
  faceless?: boolean;
}

export class ContinuityValidationEngine {
  private relationships = new RelationshipGraphEngine();

  validate(input: ValidateInput): ContinuityValidationReport {
    const findings: ContinuityFinding[] = [];
    const mode = input.mode;

    if (!input.faceless && input.characters.length === 0) {
      findings.push({
        code: "NO_CHARACTERS",
        severity: "warn",
        message: "No character bibles; identity continuity empty",
        entityIds: [],
        status: "INSUFFICIENT_EVIDENCE",
        suggestedFix: "Provide character seeds or disable faceless-only path",
      });
    }

    // Character ID + appearance hash lock across scenes
    for (const bible of input.characters) {
      if (!bible.identity.characterId) {
        findings.push({
          code: "MISSING_CHARACTER_ID",
          severity: "error",
          message: `Character ${bible.identity.name} missing stable characterId`,
          entityIds: [],
          status: "INSUFFICIENT_EVIDENCE",
          suggestedFix: "Rebuild identity via CharacterIdentityEngine",
        });
      }
      if (bible.appearance.visualSimilarityScore !== null) {
        findings.push({
          code: "FABRICATED_SIMILARITY",
          severity: "error",
          message: "visualSimilarityScore must be null without a vision provider",
          entityIds: [bible.characterId],
          status: "UNAVAILABLE",
          suggestedFix: "Set visualSimilarityScore=null and status=UNAVAILABLE",
        });
      }
      if (bible.appearance.visualSimilarityStatus !== "UNAVAILABLE") {
        findings.push({
          code: "VISION_STATUS_HONESTY",
          severity: "error",
          message: "Without vision/embeddings, visualSimilarityStatus must be UNAVAILABLE",
          entityIds: [bible.characterId],
          status: "UNAVAILABLE",
          suggestedFix: "Force visualSimilarityStatus=UNAVAILABLE",
        });
      }
      // Appearance hash must be stable string
      if (!bible.appearance.appearanceHash || bible.appearance.appearanceHash.length < 8) {
        findings.push({
          code: "WEAK_APPEARANCE_HASH",
          severity: "warn",
          message: "Appearance hash missing or too short",
          entityIds: [bible.characterId],
          status: "INSUFFICIENT_EVIDENCE",
        });
      }
    }

    // Cross-scene character presence consistency
    if (input.worldStates.length >= 2 && input.characters.length > 0) {
      const locked = new Set(input.characters.map((c) => c.characterId));
      for (const state of input.worldStates) {
        for (const id of locked) {
          if (!state.presentCharacterIds.includes(id) && !input.faceless) {
            findings.push({
              code: "CHARACTER_DROP_ACROSS_SCENES",
              severity: "warn",
              message: `Character ${id} missing from scene ${state.sceneNumber}`,
              entityIds: [id],
              status: "PARTIALLY_VERIFIED",
              suggestedFix: "Re-add characterId to world state presentCharacterIds",
            });
          }
        }
        if (input.worldStates[0]?.locationId && state.locationId !== input.worldStates[0].locationId) {
          findings.push({
            code: "LOCATION_DRIFT",
            severity: "warn",
            message: `Location drifted at scene ${state.sceneNumber}`,
            entityIds: [state.locationId || "", input.worldStates[0].locationId],
            status: "PARTIALLY_VERIFIED",
            suggestedFix: "Restore locked locationId",
          });
        }
      }
    }

    // Relationship graph integrity
    const known = new Set<string>();
    for (const c of input.characters) known.add(c.characterId);
    for (const loc of input.worldBible.locations) known.add(loc.locationId);
    for (const prop of input.worldBible.props) known.add(prop.propId);
    known.add(input.worldBible.world.worldId);
    const relProblems = this.relationships.validate(input.worldBible.relationships, known);
    for (const p of relProblems) {
      findings.push({
        code: "RELATIONSHIP_DANGLING",
        severity: "error",
        message: p,
        entityIds: [],
        status: "INSUFFICIENT_EVIDENCE",
        suggestedFix: "Remove edge or add missing entity",
      });
    }

    // 2D vs 3D honesty
    if (mode === "true3d" || mode === "mixed") {
      findings.push({
        code: "TRUE3D_CONTINUITY_LIMIT",
        severity: "info",
        message:
          "M19 scene IDs can bind; offline GPU/true-3D appearance continuity is not proven — do not treat 2D refs as 3D proof",
        entityIds: [input.worldBible.world.worldId],
        status: "UNAVAILABLE",
      });
    }

    const errors = findings.filter((f) => f.severity === "error");
    return {
      ok: errors.length === 0,
      findings,
      appearanceSimilarityStatus: "UNAVAILABLE",
      appearanceSimilarityScore: null,
      mode,
      honestyNote:
        "No vision/embedding provider wired — appearance similarity is UNAVAILABLE; metadata/hash only.",
    };
  }

  /** Quick helper used by correction to re-check edges. */
  checkRelationships(edges: RelationshipEdge[], knownIds: Set<string>): string[] {
    return this.relationships.validate(edges, knownIds);
  }
}
