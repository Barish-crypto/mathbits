/**
 * M8.1 — Semantic Accuracy Validator Gate.
 *
 * Reuses M7.9 severity & defect gate semantics (CRITICAL blocks acceptance;
 * a visually appealing but scientifically wrong visualization MUST fail).
 */
import {
  M81_SCHEMA_VERSION,
  type M81SceneGraph,
  type M81SemanticContext,
  type M81SemanticValidationReport,
  type M81ValidationIssue,
} from "./types.js";
import { getM81VisualizationTypeSpec } from "./typeRegistry.js";

function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function validateM81Visualization(
  semantic: M81SemanticContext,
  scene: M81SceneGraph
): M81SemanticValidationReport {
  const issues: M81ValidationIssue[] = [];
  const checkedDimensions = [
    "domain",
    "concept",
    "objects",
    "relationships",
    "mechanism",
    "terminology",
    "interaction",
    "semantic_consistency",
  ];

  // 1. Canonical semantic completeness / contradiction check
  if (semantic.needsSemanticCorrection || semantic.semanticConfidence < 0.4 || semantic.primaryDomain === "unknown") {
    issues.push({
      code: "M81_SEMANTIC_INCOMPLETE_OR_CONTRADICTORY",
      severity: "CRITICAL",
      dimension: "semantic_consistency",
      message: semantic.correctionReason ?? "Canonical semantic context is incomplete or contradictory — correction required from M7.9.",
    });
  }

  // 2. Concept alignment
  if (scene.conceptId !== semantic.normalizedConceptId) {
    issues.push({
      code: "M81_CONCEPT_MISMATCH",
      severity: "CRITICAL",
      dimension: "concept",
      message: `Scene concept (${scene.conceptId}) does not match canonical semantic concept (${semantic.normalizedConceptId}).`,
    });
  }

  // 3. Visualization type alignment
  if (scene.visualizationType !== semantic.visualizationType) {
    issues.push({
      code: "M81_VISUALIZATION_TYPE_MISMATCH",
      severity: "CRITICAL",
      dimension: "domain",
      message: `Scene visualization type (${scene.visualizationType}) contradicts canonical type (${semantic.visualizationType}).`,
    });
  }

  // 4. Forbidden concept exclusion (CRITICAL: e.g., Bitcoin MUST NEVER contain neural network concepts)
  const fullSceneText = fold(
    [
      scene.title,
      scene.summary,
      ...scene.objects.flatMap((o) => [o.label, o.subtitle ?? "", o.explanation, o.conceptRef, o.kind]),
      ...scene.relationships.flatMap((r) => [r.label, r.mechanism, r.relationshipKind]),
      ...scene.educationalExplanations,
    ].join(" ")
  );

  for (const forbidden of semantic.excludedConcepts) {
    const f = fold(forbidden);
    if (f.length >= 3 && fullSceneText.includes(f)) {
      issues.push({
        code: "M81_FORBIDDEN_CONCEPT_LEAK",
        severity: "CRITICAL",
        dimension: "terminology",
        message: `Scene contains excluded/forbidden concept "${forbidden}" for topic "${semantic.originalTopic}".`,
        evidence: forbidden,
      });
    }
  }

  // 5. Required concept coverage
  const missingConcepts = semantic.knowledgeConcepts.filter((c) => !fullSceneText.includes(fold(c)));
  if (missingConcepts.length > 0) {
    issues.push({
      code: "M81_MISSING_REQUIRED_CONCEPTS",
      severity: missingConcepts.length >= Math.ceil(semantic.knowledgeConcepts.length / 2) ? "CRITICAL" : "MAJOR",
      dimension: "concept",
      message: `Scene is missing canonical knowledge concepts: ${missingConcepts.join(", ")}`,
      evidence: missingConcepts.join(", "),
    });
  }

  // 6. Object & Relationship integrity (no dangling connections or meaningless links)
  const objectIds = new Set(scene.objects.map((o) => o.id));
  if (scene.objects.length === 0) {
    issues.push({
      code: "M81_EMPTY_SCENE_OBJECTS",
      severity: "CRITICAL",
      dimension: "objects",
      message: "Visualization scene contains zero objects.",
    });
  }
  for (const rel of scene.relationships) {
    if (!objectIds.has(rel.fromObjectId) || !objectIds.has(rel.toObjectId)) {
      issues.push({
        code: "M81_DANGLING_RELATIONSHIP",
        severity: "CRITICAL",
        dimension: "relationships",
        message: `Relationship ${rel.id} references missing object (${rel.fromObjectId} -> ${rel.toObjectId}).`,
      });
    }
    if (!rel.mechanism || rel.mechanism.trim().length < 6) {
      issues.push({
        code: "M81_DECORATIVE_RELATIONSHIP",
        severity: "MAJOR",
        dimension: "mechanism",
        message: `Relationship ${rel.id} lacks a meaningful educational mechanism description.`,
      });
    }
  }

  // 7. Interaction contract check
  const typeSpec = getM81VisualizationTypeSpec(scene.visualizationType);
  if (scene.interactions.length === 0) {
    issues.push({
      code: "M81_NO_INTERACTIONS",
      severity: "MAJOR",
      dimension: "interaction",
      message: `Interactive visualization of type ${typeSpec.type} exposes zero interactions.`,
    });
  }

  const hasCritical = issues.some((i) => i.severity === "CRITICAL");
  const hasMajor = issues.some((i) => i.severity === "MAJOR");
  const status = hasCritical ? "REJECTED" : hasMajor ? "VALID_WITH_WARNINGS" : "VALID";

  return {
    schemaVersion: M81_SCHEMA_VERSION,
    passed: !hasCritical,
    status,
    reusedM79GateRules: true,
    checkedDimensions,
    issues,
    summary: hasCritical
      ? `REJECTED: ${issues.filter((i) => i.severity === "CRITICAL").length} critical semantic defect(s) detected.`
      : hasMajor
        ? `VALID_WITH_WARNINGS: ${issues.length} non-blocking warning(s).`
        : `VALID: All 8 semantic accuracy dimensions verified for "${semantic.originalTopic}".`,
  };
}
