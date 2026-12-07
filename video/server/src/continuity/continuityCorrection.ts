/**
 * ContinuityCorrection — deterministic remaps / prompt patches (no vision).
 */
import type {
  CharacterBible,
  ContinuityCorrectionResult,
  ContinuityFinding,
  ContinuityValidationReport,
  WorldBible,
  WorldStateSnapshot,
} from "./types.js";

export interface CorrectInput {
  characters: CharacterBible[];
  worldBible: WorldBible;
  worldStates: WorldStateSnapshot[];
  validation: ContinuityValidationReport;
}

export interface CorrectOutput {
  characters: CharacterBible[];
  worldBible: WorldBible;
  worldStates: WorldStateSnapshot[];
  correction: ContinuityCorrectionResult;
}

export class ContinuityCorrectionEngine {
  correct(input: CorrectInput): CorrectOutput {
    const remaps: ContinuityCorrectionResult["remaps"] = [];
    const promptPatches: ContinuityCorrectionResult["promptPatches"] = [];
    const findingsResolved: string[] = [];

    let characters = input.characters.map((c) => ({
      ...c,
      identity: { ...c.identity },
      appearance: { ...c.appearance },
    }));
    let worldBible: WorldBible = {
      world: { ...input.worldBible.world, rules: [...input.worldBible.world.rules] },
      locations: input.worldBible.locations.map((l) => ({
        ...l,
        m19LayerIds: [...l.m19LayerIds],
        m19ObjectIds: [...l.m19ObjectIds],
      })),
      props: input.worldBible.props.map((p) => ({ ...p })),
      relationships: input.worldBible.relationships.map((r) => ({ ...r })),
    };
    let worldStates = input.worldStates.map((s) => ({
      ...s,
      presentCharacterIds: [...s.presentCharacterIds],
      activePropIds: [...s.activePropIds],
      notes: [...s.notes],
    }));

    const findings = input.validation.findings;

    for (const f of findings) {
      if (f.code === "FABRICATED_SIMILARITY" || f.code === "VISION_STATUS_HONESTY") {
        characters = characters.map((c) => {
          if (f.entityIds.length && !f.entityIds.includes(c.characterId)) return c;
          return {
            ...c,
            appearance: {
              ...c.appearance,
              visualSimilarityScore: null,
              visualSimilarityStatus: "UNAVAILABLE",
              sources: [...c.appearance.sources, "corrected_no_vision"],
            },
          };
        });
        findingsResolved.push(f.code);
      }

      if (f.code === "CHARACTER_DROP_ACROSS_SCENES") {
        const id = f.entityIds[0];
        if (id) {
          worldStates = worldStates.map((s) => {
            if (s.presentCharacterIds.includes(id)) return s;
            return {
              ...s,
              presentCharacterIds: [...s.presentCharacterIds, id],
              notes: [...s.notes, `corrected: restored ${id}`],
            };
          });
          remaps.push({ from: "missing", to: id, reason: "restore character across scenes" });
          findingsResolved.push(f.code);
        }
      }

      if (f.code === "LOCATION_DRIFT") {
        const locked = worldStates[0]?.locationId;
        if (locked) {
          worldStates = worldStates.map((s) => ({
            ...s,
            locationId: locked,
            notes: [...s.notes, `corrected: location → ${locked}`],
          }));
          remaps.push({ from: "drift", to: locked, reason: "lock locationId across scenes" });
          findingsResolved.push(f.code);
        }
      }

      if (f.code === "RELATIONSHIP_DANGLING") {
        const known = new Set<string>();
        for (const c of characters) known.add(c.characterId);
        for (const loc of worldBible.locations) known.add(loc.locationId);
        for (const prop of worldBible.props) known.add(prop.propId);
        known.add(worldBible.world.worldId);
        const before = worldBible.relationships.length;
        worldBible = {
          ...worldBible,
          relationships: worldBible.relationships.filter(
            (r) => known.has(r.fromId) && known.has(r.toId)
          ),
        };
        if (worldBible.relationships.length < before) {
          remaps.push({
            from: `edges:${before}`,
            to: `edges:${worldBible.relationships.length}`,
            reason: "drop dangling relationship edges",
          });
          findingsResolved.push(f.code);
        }
      }

      if (f.code === "WEAK_APPEARANCE_HASH") {
        for (const id of f.entityIds) {
          const c = characters.find((x) => x.characterId === id);
          if (!c) continue;
          promptPatches.push({
            entityId: id,
            field: "description",
            value: c.appearance.description,
          });
          findingsResolved.push(f.code);
        }
      }
    }

    // Faceless: ensure brand-only continuity note
    if (characters.length === 0) {
      promptPatches.push({
        entityId: worldBible.world.worldId,
        field: "faceless_brand",
        value: "palette/tone continuity only — no on-camera identity",
      });
    }

    const uniqueResolved = [...new Set(findingsResolved)];
    const correction: ContinuityCorrectionResult = {
      applied: remaps.length > 0 || promptPatches.length > 0 || uniqueResolved.length > 0,
      remaps,
      promptPatches,
      findingsResolved: uniqueResolved,
      status: uniqueResolved.length ? "PARTIALLY_VERIFIED" : "INSUFFICIENT_EVIDENCE",
    };

    return { characters, worldBible, worldStates, correction };
  }

  /** Apply prompt fragment locks from character bibles. */
  promptLocks(characters: CharacterBible[]): Array<{ entityId: string; field: string; value: string }> {
    return characters.map((c) => ({
      entityId: c.characterId,
      field: "continuity_prompt",
      value: [
        `characterId=${c.characterId}`,
        c.identity.name,
        c.appearance.description,
        c.appearance.outfit ? `outfit=${c.appearance.outfit}` : "",
        `appearanceHash=${c.appearance.appearanceHash}`,
      ]
        .filter(Boolean)
        .join("; "),
    }));
  }

  summarizeFindings(findings: ContinuityFinding[]): string {
    if (!findings.length) return "no findings";
    return findings.map((f) => `${f.severity}:${f.code}`).join(", ");
  }
}
