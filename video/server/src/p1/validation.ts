/**
 * P1 — runtime schema/consistency validation.
 *
 * No external schema library is introduced. These checks enforce the typed P1 contracts,
 * reference integrity, confidence bounds, and scene-to-concept relevance.
 */
import type {
  P1CreativeDirection,
  P1CreativeValidation,
  P1SemanticUnderstanding,
  P1SemanticValidation,
  P1VisualMedium,
} from "./types.js";

const VISUAL_MEDIUMS = new Set<P1VisualMedium>([
  "scientific_simulation",
  "mathematical_visualization",
  "algorithm_animation",
  "abstract_conceptual",
  "cinematic_explainer",
  "historical_documentary",
]);

function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function uniqueIds(items: Array<{ id: string }>): boolean {
  const ids = items.map((i) => i.id);
  return new Set(ids).size === ids.length;
}

export function validateP1SemanticUnderstanding(
  semantic: P1SemanticUnderstanding | null
): P1SemanticValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!semantic) {
    return { valid: false, errors: ["P1 semantic understanding is missing."], warnings };
  }

  if (semantic.schemaVersion !== "p1.semantic.v1") errors.push("Unexpected semantic schemaVersion.");
  if (!semantic.originalTopic.trim()) errors.push("originalTopic is empty.");
  if (!semantic.normalizedTopic.trim()) errors.push("normalizedTopic is empty.");
  if (!semantic.domain.trim() || !semantic.subdomain.trim()) errors.push("domain/subdomain must be non-empty.");
  if (!semantic.primarySubject.trim()) errors.push("primarySubject is empty.");

  if (semantic.coreConcepts.length < 3) errors.push("At least 3 core concepts are required.");
  if (!uniqueIds(semantic.coreConcepts)) errors.push("Core concept IDs are not unique.");
  for (const c of semantic.coreConcepts) {
    if (!c.id.trim() || !c.name.trim() || !c.definition.trim()) {
      errors.push(`Core concept ${c.id || "(no id)"} has empty id/name/definition.`);
    }
  }
  const conceptIds = new Set(semantic.coreConcepts.map((c) => c.id));

  for (const dep of semantic.conceptDependencies) {
    if (!conceptIds.has(dep.from) || !conceptIds.has(dep.to)) {
      errors.push(`Dependency references unknown concept: ${dep.from} -> ${dep.to}.`);
    }
    if (!dep.relation.trim()) errors.push(`Dependency ${dep.from}->${dep.to} has no relation.`);
  }

  if (semantic.mechanisms.length < 1) errors.push("At least one mechanism is required.");
  for (const m of semantic.mechanisms) {
    if (!m.id.trim() || !m.title.trim() || !m.description.trim()) {
      errors.push(`Mechanism ${m.id || "(no id)"} has empty id/title/description.`);
    }
    if (m.conceptIds.length === 0) errors.push(`Mechanism ${m.id} has no conceptIds.`);
    for (const cid of m.conceptIds) {
      if (!conceptIds.has(cid)) errors.push(`Mechanism ${m.id} references unknown concept ${cid}.`);
    }
    if (m.causalChain.length < 2) errors.push(`Mechanism ${m.id} causalChain needs at least 2 steps.`);
  }

  if (semantic.equationsOrAlgorithms.length < 1) {
    errors.push("At least one equation/algorithm is required.");
  }

  if (!semantic.learningObjective.trim()) errors.push("learningObjective is empty.");
  if (semantic.commonMisconceptions.length < 1) errors.push("At least one common misconception is required.");
  if (semantic.visualizableProcesses.length < 2) errors.push("At least 2 visualizable processes are required.");
  if (semantic.accuracyConstraints.length < 2) errors.push("At least 2 accuracy constraints are required.");
  if (semantic.excludedConcepts.length < 1) errors.push("At least 1 excluded concept is required.");
  if (semantic.confidence < 0.85 || semantic.confidence > 1) {
    errors.push("semantic confidence must be in [0.85, 1].");
  }
  if (semantic.needsClarification) errors.push("Curated P1 semantic result must not need clarification.");
  if (semantic.source !== "curated") errors.push("Only curated P1 semantic results are accepted by P1.");

  // Cross-domain guard: a core concept name must not be swallowed by an exclusion.
  for (const c of semantic.coreConcepts) {
    for (const ex of semantic.excludedConcepts) {
      if (fold(c.name) === fold(ex)) {
        errors.push(`Core concept "${c.name}" appears in excludedConcepts.`);
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function validateP1CreativeDirection(
  creative: P1CreativeDirection | null,
  semantic: P1SemanticUnderstanding | null
): P1CreativeValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!creative) return { valid: false, errors: ["P1 creative direction is missing."], warnings };
  if (!semantic) {
    return { valid: false, errors: ["P1 creative direction requires a semantic understanding."], warnings };
  }

  if (creative.schemaVersion !== "p1.creative.v1") errors.push("Unexpected creative schemaVersion.");
  if (!creative.creativeApproach.trim()) errors.push("creativeApproach is empty.");
  if (creative.visualIdentity.palette.length < 2) errors.push("visualIdentity.palette needs at least 2 colors.");
  if (!creative.visualIdentity.typography.trim() || !creative.visualIdentity.motif.trim()) {
    errors.push("visualIdentity.typography/motif must be non-empty.");
  }
  if (!creative.medium.trim() || !creative.cameraMovement.trim() || !creative.lighting.trim()) {
    errors.push("medium/cameraMovement/lighting must be non-empty.");
  }
  if (!creative.colorGrade.trim() || !creative.transitions.trim() || !creative.pacing.trim()) {
    errors.push("colorGrade/transitions/pacing must be non-empty.");
  }
  if (creative.sceneDirections.length < 3) errors.push("At least 3 scene directions are required.");
  if (creative.confidence < 0.9 || creative.confidence > 1) {
    errors.push("creative confidence must be in [0.9, 1].");
  }
  if (creative.accuracyNotes.length < 1) errors.push("At least 1 accuracy note is required.");

  const indices = new Set<number>();
  const conceptNames = semantic.coreConcepts.map((c) => fold(c.name));
  for (const s of creative.sceneDirections) {
    if (indices.has(s.sceneIndex)) errors.push(`Duplicate sceneIndex ${s.sceneIndex}.`);
    indices.add(s.sceneIndex);
    if (!VISUAL_MEDIUMS.has(s.visualMedium)) {
      errors.push(`Scene ${s.sceneIndex} has invalid visualMedium ${s.visualMedium}.`);
    }
    for (const field of ["objective", "visualMetaphor", "camera", "lightingColor", "transition", "pacing", "rationale"] as const) {
      if (!s[field].trim()) errors.push(`Scene ${s.sceneIndex} has empty ${field}.`);
    }
    const sceneText = fold(`${s.objective} ${s.visualMetaphor} ${s.rationale}`);
    if (!conceptNames.some((n) => sceneText.includes(n))) {
      errors.push(`Scene ${s.sceneIndex} is not tied to a core concept name: ${s.objective}`);
    }
  }

  if (new Set(creative.sceneDirections.map((s) => s.sceneIndex)).size !== creative.sceneDirections.length) {
    errors.push("Scene indices must be unique.");
  }

  return { valid: errors.length === 0, errors, warnings };
}