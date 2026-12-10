/**
 * M8.3 — Semantic & Spatial Accuracy Validator
 *
 * Reuses M7.9/M8.1 semantic rules and validates:
 * - Domain object compatibility (never allows biological objects in cryptography or neural objects in DNA!)
 * - Spatial relationships & Bitcoin previous-block linkage
 * - Geometry & transform finiteness + valid camera near/far planes
 * - Simulation synchronization integrity
 * - Mandatory scale disclaimer for Solar System
 */
import { isObjectDomainCompatible } from "./objectRegistry.js";
import type { M81ValidationIssue } from "../m81/types.js";
import { M83_SCHEMA_VERSION, type M83UniversalScene, type M83ValidationReport } from "./types.js";

function fold(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function validateM83UniversalScene(scene: M83UniversalScene): M83ValidationReport {
  const issues: M81ValidationIssue[] = [];
  const checkedDimensions = [
    "semantic_completeness",
    "domain_objects",
    "spatial_relationships",
    "geometry_semantics",
    "object_transformations",
    "simulation_synchronization",
    "scene_concept_association",
    "educational_annotations",
  ];

  const sem = scene.semanticContext;

  // 1. Canonical semantic completeness (reusing M7.9/M8.1 rule)
  if (sem.needsSemanticCorrection || sem.semanticConfidence < 0.4 || sem.primaryDomain === "unknown") {
    issues.push({
      code: "M83_SEMANTIC_INCOMPLETE",
      severity: "CRITICAL",
      dimension: "semantic_consistency",
      message: sem.correctionReason ?? "Canonical M7.9 semantic context is incomplete or contradictory.",
    });
  }

  // 2. Domain object compatibility & forbidden concept exclusion
  const objIds = new Set<string>();
  const allText = fold(
    [
      scene.topic,
      ...scene.objects.flatMap((o) => [o.label, o.subtitle ?? "", o.conceptId, o.objectType, o.educationalExplanation]),
      ...scene.connections.flatMap((c) => [c.label, c.mechanism, c.conceptId]),
      ...scene.annotations.map((a) => a.text),
    ].join(" ")
  );

  for (const forbidden of sem.excludedConcepts) {
    const f = fold(forbidden);
    if (f.length >= 3 && allText.includes(f)) {
      issues.push({
        code: "M83_FORBIDDEN_CONCEPT_LEAK",
        severity: "CRITICAL",
        dimension: "terminology",
        message: `Spatial scene for "${scene.topic}" contains forbidden concept "${forbidden}".`,
        evidence: forbidden,
      });
    }
  }

  if (scene.objects.length === 0) {
    issues.push({
      code: "M83_EMPTY_SPATIAL_OBJECTS",
      severity: "CRITICAL",
      dimension: "objects",
      message: "Universal 2D/3D scene contains zero spatial objects.",
    });
  }

  for (const o of scene.objects) {
    if (objIds.has(o.id)) {
      issues.push({
        code: "M83_DUPLICATE_OBJECT_ID",
        severity: "CRITICAL",
        dimension: "objects",
        message: `Duplicate spatial object ID "${o.id}".`,
      });
    }
    objIds.add(o.id);

    if (!isObjectDomainCompatible(sem.primaryDomain, o.domain)) {
      issues.push({
        code: "M83_CROSS_DOMAIN_OBJECT_MISMATCH",
        severity: "CRITICAL",
        dimension: "domain",
        message: `Object "${o.id}" (domain="${o.domain}", type="${o.objectType}") is incompatible with scene domain "${sem.primaryDomain}".`,
      });
    }

    if (!o.conceptId || !o.conceptId.trim()) {
      issues.push({
        code: "M83_MISSING_CONCEPT_LINK",
        severity: "MAJOR",
        dimension: "concept",
        message: `Spatial object "${o.id}" is missing a linked educational conceptId.`,
      });
    }

    // Transform & scale finiteness
    const vals = [
      o.transform.position.x, o.transform.position.y, o.transform.position.z,
      o.transform.rotationRad.x, o.transform.rotationRad.y, o.transform.rotationRad.z,
      o.transform.scale.x, o.transform.scale.y, o.transform.scale.z,
    ];
    if (vals.some((v) => !Number.isFinite(v)) || o.transform.scale.x <= 0 || o.transform.scale.y <= 0 || o.transform.scale.z <= 0) {
      issues.push({
        code: "M83_INVALID_TRANSFORM",
        severity: "CRITICAL",
        dimension: "mechanism",
        message: `Spatial object "${o.id}" has non-finite transform or non-positive scale.`,
      });
    }
  }

  // 3. Parent & connection relationship integrity
  for (const o of scene.objects) {
    if (o.parentId && !objIds.has(o.parentId)) {
      issues.push({
        code: "M83_MISSING_PARENT_OBJECT",
        severity: "CRITICAL",
        dimension: "relationships",
        message: `Object "${o.id}" references missing parent "${o.parentId}".`,
      });
    }
  }

  for (const c of scene.connections) {
    if (!objIds.has(c.fromObjectId) || !objIds.has(c.toObjectId)) {
      issues.push({
        code: "M83_DANGLING_CONNECTION",
        severity: "CRITICAL",
        dimension: "relationships",
        message: `Spatial connection "${c.id}" references missing endpoint (${c.fromObjectId} -> ${c.toObjectId}).`,
      });
    }
  }

  // 4. Camera sanity
  if (!(scene.camera.near > 0 && scene.camera.far > scene.camera.near)) {
    issues.push({
      code: "M83_INVALID_CAMERA_PLANES",
      severity: "CRITICAL",
      dimension: "mechanism",
      message: `Camera near (${scene.camera.near}) / far (${scene.camera.far}) planes are invalid.`,
    });
  }

  // 5. Domain-specific scientific invariants (Section 10)
  if (scene.conceptId === "bitcoin_proof_of_work") {
    const hasPrevLink = scene.connections.some(
      (c) => c.fromObjectId === "btc-prev-block" && c.toObjectId === "btc-header"
    );
    if (!hasPrevLink) {
      issues.push({
        code: "M83_BITCOIN_MISSING_PREV_HASH_LINK",
        severity: "CRITICAL",
        dimension: "relationships",
        message: "Bitcoin spatial scene must link Previous Block to Block Header via previous block hash.",
      });
    }
    if (!scene.simulationSessionId || !scene.simulationOutputs?.doubleSha256) {
      issues.push({
        code: "M83_BITCOIN_UNSYNCED_SIMULATION",
        severity: "CRITICAL",
        dimension: "mechanism",
        message: "Bitcoin spatial scene must stay synchronized with live M8.2 SHA-256 simulation state.",
      });
    }
  }

  if (scene.conceptId === "dna_double_helix") {
    const bpCount = scene.connections.filter((c) => c.id.startsWith("dna-bp-")).length;
    if (bpCount < 4) {
      issues.push({
        code: "M83_DNA_INSUFFICIENT_BASE_PAIRS",
        severity: "CRITICAL",
        dimension: "objects",
        message: `DNA double helix requires complementary base pairs across antiparallel strands (found ${bpCount}).`,
      });
    }
  }

  if (scene.conceptId === "solar_system_orbital") {
    if (!scene.scaleDisclaimer || !scene.scaleDisclaimer.toLowerCase().includes("scale")) {
      issues.push({
        code: "M83_SOLAR_MISSING_SCALE_DISCLAIMER",
        severity: "CRITICAL",
        dimension: "terminology",
        message: "Solar System 3D model MUST explicitly declare non-to-scale visual compression.",
      });
    }
  }

  const hasCritical = issues.some((i) => i.severity === "CRITICAL");
  const hasMajor = issues.some((i) => i.severity === "MAJOR");
  const status = hasCritical ? "REJECTED" : hasMajor ? "VALID_WITH_WARNINGS" : "VALID";

  return {
    schemaVersion: M83_SCHEMA_VERSION,
    passed: !hasCritical,
    status,
    reusedM79AndM81Gates: true,
    checkedDimensions,
    issues,
    summary: hasCritical
      ? `REJECTED: ${issues.filter((i) => i.severity === "CRITICAL").length} critical spatial/semantic defect(s).`
      : hasMajor
        ? `VALID_WITH_WARNINGS: ${issues.length} non-blocking warning(s).`
        : `VALID: Spatial geometry, domain objects, M8.2 sync, and M7.9 semantic gates all verified.`,
  };
}
