/**
 * M8.3 — Automatic 2D/3D Semantic Spatial Mode Planner
 *
 * Decides between 2D, 3D, and Hybrid 2D/3D strictly from pedagogical and spatial requirements —
 * NEVER picking 3D merely because it looks impressive.
 */
import type { M81SemanticContext } from "../m81/types.js";
import type { M83ModeDecision } from "./types.js";

export function planM83RenderMode(
  semantic: M81SemanticContext,
  opts?: { prefer3D?: boolean; webglAvailable?: boolean; hasAnatomicalModelData?: boolean }
): M83ModeDecision {
  const webglAvailable = opts?.webglAvailable !== false;
  const concept = semantic.normalizedConceptId;

  // 1. BITCOIN / SHA-256 / MINING -> Prefer 2D computational flow; optional 3D mining view when requested
  if (concept === "bitcoin_proof_of_work") {
    const use3D = Boolean(opts?.prefer3D) && webglAvailable;
    return {
      recommendedMode: "hybrid_2d_3d",
      defaultActiveRenderer: use3D ? "3d" : "2d",
      fallbackMode: "2d",
      criteriaScores: {
        conceptComplexity: 0.78,
        spatialCharacteristics: 0.35,
        educationalObjective: 0.92,
        depthRequirement: 0.25,
        physicalMovement: 0.2,
        structuralInspection: 0.65,
        interactiveManipulation: 0.95,
        renderingCost: 0.2,
        semanticAccuracy: 0.98,
      },
      rationale: [
        "SHA-256 hashing, Nonce iteration, and Difficulty Target comparison are fundamentally computational data-flow steps best read clearly in 2D.",
        "Optional 3D spatial block-chain mode is supported to illustrate cryptographic block chaining & mining attempts without sacrificing hash readability.",
      ],
      explicitScaleDisclaimer:
        "Simplified educational Proof-of-Work target (1–4 leading hex zeros) rather than live Bitcoin mainnet difficulty (~19+ leading hex zeros).",
    };
  }

  // 2. A* PATHFINDING -> Prefer 2D grid visualization
  if (concept === "a_star_pathfinding") {
    return {
      recommendedMode: "2d",
      defaultActiveRenderer: "2d",
      fallbackMode: "2d",
      criteriaScores: {
        conceptComplexity: 0.72,
        spatialCharacteristics: 0.6,
        educationalObjective: 0.95,
        depthRequirement: 0.1,
        physicalMovement: 0.4,
        structuralInspection: 0.85,
        interactiveManipulation: 0.95,
        renderingCost: 0.15,
        semanticAccuracy: 0.98,
      },
      rationale: [
        "A* pathfinding operates on a discrete 2D grid where exact g(n), h(n), and f(n) cell scores are maximally legible in 2D orthographic view.",
        "3D perspective distortion would obscure obstacle adjacency and heuristic grid distances.",
      ],
    };
  }

  // 3. NEURAL NETWORK -> Hybrid 2D/3D (default 3D layered spatial architecture when WebGL available, clean 2D fallback)
  if (concept === "artificial_neural_network") {
    return {
      recommendedMode: "hybrid_2d_3d",
      defaultActiveRenderer: webglAvailable ? "3d" : "2d",
      fallbackMode: "2d",
      criteriaScores: {
        conceptComplexity: 0.82,
        spatialCharacteristics: 0.75,
        educationalObjective: 0.9,
        depthRequirement: 0.68,
        physicalMovement: 0.55,
        structuralInspection: 0.88,
        interactiveManipulation: 0.92,
        renderingCost: 0.45,
        semanticAccuracy: 0.96,
      },
      rationale: [
        "Layered neural topology benefits from 3D depth separation across Input, Hidden, and Output planes to prevent dense synapse overlap.",
        "2D layered view remains instantaneously available for crisp numerical weight inspection and WebGL fallback.",
      ],
    };
  }

  // 4. DNA DOUBLE HELIX -> 3D spatial molecular structure (graceful 2D ladder fallback if WebGL unavailable)
  if (concept === "dna_double_helix") {
    return {
      recommendedMode: "3d",
      defaultActiveRenderer: webglAvailable ? "3d" : "2d",
      fallbackMode: "2d",
      criteriaScores: {
        conceptComplexity: 0.86,
        spatialCharacteristics: 0.98,
        educationalObjective: 0.96,
        depthRequirement: 0.97,
        physicalMovement: 0.7,
        structuralInspection: 0.96,
        interactiveManipulation: 0.9,
        renderingCost: 0.55,
        semanticAccuracy: 0.98,
      },
      rationale: [
        "DNA's right-handed helical twist, major/minor grooves, and antiparallel backbone polarity are inherently 3D geometric properties.",
        "Orbiting and section-clipping in 3D makes complementary A–T and G–C hydrogen-bond bridges directly inspectable.",
      ],
    };
  }

  // 5. SOLAR SYSTEM -> 3D orbital visualization with explicit scale disclaimer
  if (concept === "solar_system_orbital") {
    return {
      recommendedMode: "3d",
      defaultActiveRenderer: webglAvailable ? "3d" : "2d",
      fallbackMode: "2d",
      criteriaScores: {
        conceptComplexity: 0.75,
        spatialCharacteristics: 0.96,
        educationalObjective: 0.94,
        depthRequirement: 0.92,
        physicalMovement: 0.98,
        structuralInspection: 0.85,
        interactiveManipulation: 0.9,
        renderingCost: 0.5,
        semanticAccuracy: 0.95,
      },
      rationale: [
        "Planetary revolution around the Sun, ecliptic plane orientation, and Kepler orbital period ordering are best grasped in 3D orbital space.",
        "Top-down orthographic preset and explicit scale disclaimer preserve astronomical honesty.",
      ],
      explicitScaleDisclaimer:
        "NOT TO LINEAR SCALE: Planet diameters and orbital radii are compressed logarithmically so inner rocky planets and outer gas giants remain simultaneously visible. Relative orbital speed order follows Kepler's Third Law (inner planets orbit faster).",
    };
  }

  // 6. HUMAN HEART -> Only use 3D anatomical mesh when real anatomical source data exists
  if (/heart|tim nguoi|cardiac|anatomy/.test(semantic.originalTopic.toLowerCase())) {
    const hasData = Boolean(opts?.hasAnatomicalModelData);
    return {
      recommendedMode: hasData ? "3d" : "2d",
      defaultActiveRenderer: hasData && webglAvailable ? "3d" : "2d",
      fallbackMode: "2d",
      criteriaScores: {
        conceptComplexity: 0.9,
        spatialCharacteristics: 0.95,
        educationalObjective: 0.92,
        depthRequirement: 0.92,
        physicalMovement: 0.85,
        structuralInspection: 0.95,
        interactiveManipulation: 0.8,
        renderingCost: 0.7,
        semanticAccuracy: hasData ? 0.94 : 0.72,
      },
      rationale: hasData
        ? ["Verified 3D anatomical chamber data is available; rendering 3D heart cutaway."]
        : [
            "3D anatomical heart model source data is not loaded in this local workspace; falling back honestly to 2D schematic diagram instead of fabricating inaccurate 3D anatomy.",
          ],
      dataAvailabilityNotice: hasData
        ? undefined
        : "3D anatomical mesh data not installed locally — schematic 2D fallback active.",
    };
  }

  // Default: 2D clear educational schematic unless explicit 3D physics/biology domain
  const spatialDomain = semantic.visualizationType === "biological" || semantic.visualizationType === "physics";
  return {
    recommendedMode: spatialDomain ? "hybrid_2d_3d" : "2d",
    defaultActiveRenderer: spatialDomain && webglAvailable ? "3d" : "2d",
    fallbackMode: "2d",
    criteriaScores: {
      conceptComplexity: 0.65,
      spatialCharacteristics: spatialDomain ? 0.75 : 0.35,
      educationalObjective: 0.85,
      depthRequirement: spatialDomain ? 0.65 : 0.25,
      physicalMovement: spatialDomain ? 0.7 : 0.3,
      structuralInspection: 0.7,
      interactiveManipulation: 0.8,
      renderingCost: 0.3,
      semanticAccuracy: 0.88,
    },
    rationale: [
      spatialDomain
        ? "Spatial physical/biological domain supports optional 3D exploration with full 2D fallback."
        : "2D diagram prioritizes conceptual clarity and zero depth distortion for abstract/computational topics.",
    ],
  };
}
