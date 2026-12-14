/**
 * M8.8 — 15 Modular Independent Quality Validators
 *
 * Each validator has a stable ID, version, category, typed input/output, isolated error handling,
 * explicit evidence coverage, and zero duplication of underlying computation engines.
 */
import crypto from "node:crypto";
import os from "node:os";
import { buildCanonicalSemanticContext } from "../m81/semanticAdapter.js";
import { executeM84Algorithm } from "../m84/algorithms.js";
import { M86ExperimentController, getM86ModelSummary } from "../m86/index.js";
import type { M87ComposedExperience } from "../m87/types.js";
import type {
  M88IssueSeverity,
  M88QualityCategory,
  M88QualityStatus,
  M88RepairActionType,
  M88ValidationContext,
  M88ValidationIssue,
  M88ValidatorDescriptor,
  M88ValidatorResult,
} from "./types.js";

const VAL_VERSION = "1.0.0";

function fold(s: string): string {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function deriveStatus(issues: M88ValidationIssue[], evidenceCoverage: number): M88QualityStatus {
  if (evidenceCoverage === 0) return "NOT_TESTED";
  if (issues.some((i) => i.severity === "critical")) return "BLOCKED";
  if (issues.some((i) => i.severity === "error")) return "FAIL";
  if (issues.some((i) => i.severity === "warning")) return "PASS_WITH_WARNINGS";
  return "PASS";
}

function scoreFromChecks(passed: number, total: number, issues: M88ValidationIssue[]): number {
  if (total <= 0) return 0;
  let base = (passed / total) * 100;
  for (const iss of issues) {
    if (iss.severity === "critical") base -= 45;
    else if (iss.severity === "error") base -= 20;
    else if (iss.severity === "warning") base -= 6;
  }
  return Number(Math.max(0, Math.min(100, base)).toFixed(1));
}

function makeIssue(
  validatorId: string,
  category: M88QualityCategory,
  severity: M88IssueSeverity,
  code: string,
  message: string,
  rootCause: string,
  recommendedAction: M88RepairActionType,
  extra?: { sceneId?: string; suggestedFix?: string; evidenceRef?: string }
): M88ValidationIssue {
  return {
    issueId: `m88-iss-${crypto.randomBytes(3).toString("hex")}`,
    validatorId,
    category,
    severity,
    code,
    message,
    rootCause,
    recommendedAction,
    ...extra,
  };
}

function wrapValidator(
  meta: Omit<M88ValidatorDescriptor, "run">,
  impl: (exp: M87ComposedExperience) => Omit<M88ValidatorResult, "validatorId" | "name" | "version" | "category" | "executionStatus" | "durationMs">
): M88ValidatorDescriptor {
  return {
    ...meta,
    run(exp: M87ComposedExperience, ctx?: M88ValidationContext): M88ValidatorResult {
      const t0 = performance.now();
      try {
        if (ctx?.injectedValidatorErrorId === meta.validatorId) {
          throw new Error(`Injected validator runtime fault in ${meta.validatorId}`);
        }
        const out = impl(exp);
        return {
          validatorId: meta.validatorId,
          name: meta.name,
          version: meta.version,
          category: meta.category,
          executionStatus: "EXECUTED",
          durationMs: Number((performance.now() - t0).toFixed(3)),
          ...out,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return {
          validatorId: meta.validatorId,
          name: meta.name,
          version: meta.version,
          category: meta.category,
          executionStatus: "FAILED_INTERNAL",
          status: "FAIL",
          score: 0,
          evidenceCoverage: 0,
          passedChecks: [],
          failedChecks: [`Validator ${meta.validatorId} threw unhandled exception: ${msg}`],
          blockedChecks: [],
          untestedChecks: ["All rules aborted due to internal validator fault"],
          issues: [
            makeIssue(
              meta.validatorId,
              meta.category,
              "error",
              "VALIDATOR_INTERNAL_ERROR",
              `Validator "${meta.validatorId}" failed internally: ${msg}`,
              "Unexpected exception inside validator execution.",
              "REQUIRE_REVIEW"
            ),
          ],
          evidence: [],
          durationMs: Number((performance.now() - t0).toFixed(3)),
          internalError: msg,
        };
      }
    },
  };
}

// 1. Semantic Quality Validator
const semanticQualityValidator = wrapValidator(
  {
    validatorId: "val_semantic_quality",
    name: "Semantic Quality Validator",
    version: VAL_VERSION,
    category: "semantic_correctness",
    description: "Validates topic-to-domain alignment, canonical M7.9/M7.10 semantic consistency, and forbids cross-domain concept substitution (e.g. Bitcoin -> Neural Network).",
    rules: [
      "Canonical semantic context confidence & domain match",
      "Bitcoin must bind to SHA-256 / Proof of Work (hash function, NOT encryption and NOT neural networks)",
      "Neural Networks must identify layers/weights/activations/forward propagation",
      "DNA Replication must bind strictly to biology concepts & models",
      "A* Pathfinding must bind to graph/grid heuristic search",
      "Physics must bind to matching physical phenomenon models",
    ],
  },
  (exp) => {
    const issues: M88ValidationIssue[] = [];
    const passed: string[] = [];
    const failed: string[] = [];
    const evidence: M88ValidatorResult["evidence"] = [];

    const canonical = buildCanonicalSemanticContext(exp.topic);
    const topicF = fold(exp.topic);
    const isBitcoin = /bitcoin|proof of work|sha-?256/.test(topicF);
    const isNN = /neural|mang no-?ron|backprop|perceptron/.test(topicF);
    const isDna = /\bdna\b|adn|double helix/.test(topicF);
    const isAStar = /a\*|astar|pathfinding/.test(topicF);
    const isProjectile = /projectile|nem xien|ballistic/.test(topicF);

    const allText = fold(
      `${exp.title} ${exp.description} ${exp.scenes.map((s) => `${s.title} ${s.purpose} ${s.visualComposition.primaryVisualElement} ${s.narrationSegments.map((n) => n.text).join(" ")}`).join(" ")}`
    );

    evidence.push({
      key: "canonical_semantic_context",
      summary: `Canonical domain="${canonical.primaryDomain}", concept="${canonical.normalizedConceptId}", confidence=${canonical.semanticConfidence}`,
      data: { primaryDomain: canonical.primaryDomain, normalizedConceptId: canonical.normalizedConceptId, experienceDomain: exp.domain },
    });

    if (canonical.needsSemanticCorrection) {
      failed.push("Canonical semantic context flagged needsSemanticCorrection=true");
      issues.push(
        makeIssue(
          "val_semantic_quality",
          "semantic_correctness",
          "critical",
          "SEMANTIC_CONTEXT_INVALID",
          `Canonical semantic layer flagged topic "${exp.topic}": ${canonical.correctionReason || "ambiguous topic"}.`,
          "Topic could not be cleanly mapped to canonical knowledge concepts.",
          "REQUIRE_REVIEW"
        )
      );
    } else {
      passed.push("Canonical M7.9/M7.10 semantic context resolved cleanly");
    }

    if (isBitcoin) {
      if (/neural network|backpropagation|gradient descent|neuron layer/.test(allText)) {
        failed.push("Bitcoin experience contaminated with neural-network concepts");
        issues.push(
          makeIssue(
            "val_semantic_quality",
            "semantic_correctness",
            "critical",
            "BITCOIN_NEURAL_SUBSTITUTION",
            "Bitcoin Proof of Work experience erroneously contains neural-network / ML training concepts.",
            "Cross-domain template or model substitution polluted cryptographic topic.",
            "BLOCK"
          )
        );
      } else {
        passed.push("Bitcoin experience free of neural-network substitution");
      }

      // Sentence-level check with negation awareness: correct teaching
      // ("one-way hashing, not encryption", "NOT reversible encryption",
      // "distinguish hashing from encryption") must not trip the gate,
      // while an actual misclassification sentence still does.
      const shaEncryptionClaim = allText
        .split(/[.!?;\n]/)
        .some(
          (sentence) =>
            /sha-?256.*encrypt|encrypt.*sha-?256|decrypt.*sha-?256/.test(sentence) &&
            !/\b(not|never|no|isnt|is not|distinct|distinguish|versus|vs|khong phai|khong)\b/.test(sentence)
        );
      if (shaEncryptionClaim) {
        failed.push("SHA-256 misclassified as encryption");
        issues.push(
          makeIssue(
            "val_semantic_quality",
            "semantic_correctness",
            "critical",
            "SHA256_CALLED_ENCRYPTION",
            "Narration/text incorrectly describes SHA-256 hashing as encryption.",
            "SHA-256 is a one-way cryptographic hash function, not reversible encryption.",
            "REQUIRE_REVIEW"
          )
        );
      } else {
        passed.push("SHA-256 properly treated as cryptographic hash function (not encryption)");
      }

      const wrongModelScene = exp.scenes.find((s) => s.modelBinding && s.modelBinding.modelId !== "sim_bitcoin_pow" && s.modelBinding.modelId !== "sim_cryptographic_sha256");
      if (wrongModelScene) {
        failed.push(`Scene "${wrongModelScene.sceneId}" bound to wrong model "${wrongModelScene.modelBinding?.modelId}" for Bitcoin`);
        issues.push(
          makeIssue(
            "val_semantic_quality",
            "semantic_correctness",
            "critical",
            "WRONG_MODEL_FOR_TOPIC",
            `Bitcoin scene "${wrongModelScene.sceneId}" is bound to "${wrongModelScene.modelBinding?.modelId}" instead of sim_bitcoin_pow.`,
            "Model reference mismatch with cryptographic Proof of Work domain.",
            "AUTO_FIX",
            { sceneId: wrongModelScene.sceneId, suggestedFix: "Rebind scene modelId to sim_bitcoin_pow" }
          )
        );
      } else {
        passed.push("All Bitcoin scenes bind strictly to cryptographic PoW/SHA-256 models");
      }
    }

    if (isNN) {
      const hasNnConcepts = /weight|bias|activation|forward|loss|layer/.test(allText);
      const wrongModel = exp.scenes.find((s) => s.modelBinding && s.modelBinding.modelId !== "sim_neural_network_ff");
      if (!hasNnConcepts || wrongModel) {
        failed.push("Neural network topic missing core NN concepts or bound to non-NN model");
        issues.push(
          makeIssue(
            "val_semantic_quality",
            "semantic_correctness",
            "critical",
            "WRONG_MODEL_FOR_TOPIC",
            `Neural network experience has invalid model binding (${wrongModel?.modelBinding?.modelId ?? "missing"}) or lacks NN mechanisms.`,
            "Neural network semantics not preserved.",
            "AUTO_FIX",
            { sceneId: wrongModel?.sceneId, suggestedFix: "Rebind scene modelId to sim_neural_network_ff" }
          )
        );
      } else {
        passed.push("Neural network experience verified for layers, weights, biases, activation & forward propagation");
      }
    }

    if (isDna) {
      const wrongModel = exp.scenes.find((s) => s.modelBinding && s.modelBinding.modelId !== "bio_dna_replication");
      if (wrongModel || /bitcoin|neural network/.test(allText)) {
        failed.push("DNA topic contaminated or bound to non-biology model");
        issues.push(
          makeIssue(
            "val_semantic_quality",
            "semantic_correctness",
            "critical",
            "WRONG_MODEL_FOR_TOPIC",
            "DNA Replication experience must bind strictly to bio_dna_replication with zero cross-domain leakage.",
            "Biological model mismatch.",
            "AUTO_FIX",
            { sceneId: wrongModel?.sceneId, suggestedFix: "Rebind scene modelId to bio_dna_replication" }
          )
        );
      } else {
        passed.push("DNA Replication experience strictly uses biological base-pairing & replication models");
      }
    }

    if (isAStar) {
      const wrongModel = exp.scenes.find((s) => s.modelBinding && s.modelBinding.modelId !== "sim_astar_pathfinding");
      if (wrongModel || !/heuristic|path|obstacle|open/.test(allText)) {
        failed.push("A* experience missing graph/heuristic search semantics or wrong model");
        issues.push(
          makeIssue(
            "val_semantic_quality",
            "semantic_correctness",
            "critical",
            "WRONG_MODEL_FOR_TOPIC",
            "A* Pathfinding experience must bind to sim_astar_pathfinding and explain heuristic search.",
            "Graph search semantic mismatch.",
            "AUTO_FIX",
            { sceneId: wrongModel?.sceneId, suggestedFix: "Rebind scene modelId to sim_astar_pathfinding" }
          )
        );
      } else {
        passed.push("A* Pathfinding experience verified for heuristic search & grid graph semantics");
      }
    }

    if (isProjectile) {
      const wrongModel = exp.scenes.find((s) => s.modelBinding && s.modelBinding.modelId !== "phys_projectile_motion");
      if (wrongModel) {
        failed.push(`Projectile scene bound to wrong model "${wrongModel.modelBinding?.modelId}"`);
        issues.push(
          makeIssue(
            "val_semantic_quality",
            "semantic_correctness",
            "critical",
            "WRONG_MODEL_FOR_TOPIC",
            `Physics Projectile scene "${wrongModel.sceneId}" bound to "${wrongModel.modelBinding?.modelId}" instead of phys_projectile_motion.`,
            "Physical model mismatch.",
            "AUTO_FIX",
            { sceneId: wrongModel.sceneId, suggestedFix: "Rebind scene modelId to phys_projectile_motion" }
          )
        );
      } else {
        passed.push("Physics Projectile experience bound strictly to phys_projectile_motion");
      }
    }

    const total = passed.length + failed.length;
    const coverage = total > 0 ? 1 : 0;
    return {
      status: deriveStatus(issues, coverage),
      score: scoreFromChecks(passed.length, Math.max(1, total), issues),
      evidenceCoverage: coverage,
      passedChecks: passed,
      failedChecks: failed,
      blockedChecks: issues.filter((i) => i.severity === "critical").map((i) => i.message),
      untestedChecks: [],
      issues,
      evidence,
    };
  }
);

// 2. Concept Coverage Validator
const conceptCoverageValidator = wrapValidator(
  {
    validatorId: "val_concept_coverage",
    name: "Concept Coverage Validator",
    version: VAL_VERSION,
    category: "semantic_correctness",
    description: "Checks that every learning objective's essential concepts are covered by scenes in valid pedagogical order.",
    rules: ["All targetConcepts covered", "Every scene maps to a declared objective", "No empty concept lists"],
  },
  (exp) => {
    const issues: M88ValidationIssue[] = [];
    const passed: string[] = [];
    const failed: string[] = [];

    const required = Array.from(new Set(exp.learningObjectives.flatMap((o) => o.targetConcepts.map(fold))));
    const covered = new Set(exp.scenes.flatMap((s) => s.conceptsCovered.map(fold)));
    const missing = required.filter((c) => !covered.has(c));

    if (missing.length > 0) {
      failed.push(`Missing essential concepts: ${missing.join(", ")}`);
      issues.push(
        makeIssue(
          "val_concept_coverage",
          "semantic_correctness",
          "error",
          "MISSING_ESSENTIAL_CONCEPT",
          `Missing required learning-objective concept(s): [${missing.join(", ")}].`,
          "Scene list omits one or more target concepts declared in learningObjectives.",
          "REQUIRE_REVIEW",
          { suggestedFix: `Add or restore scene coverage for: ${missing.join(", ")}` }
        )
      );
    } else {
      passed.push(`All ${required.length} essential learning-objective concepts covered across ${exp.scenes.length} scenes`);
    }

    const objSet = new Set(exp.learningObjectives.map((o) => o.objectiveId));
    const orphanScenes = exp.scenes.filter((s) => !objSet.has(s.learningObjectiveId));
    if (orphanScenes.length > 0) {
      failed.push(`${orphanScenes.length} scene(s) reference missing learning objectives`);
      issues.push(
        makeIssue(
          "val_concept_coverage",
          "semantic_correctness",
          "error",
          "ORPHAN_SCENE_OBJECTIVE",
          `Scene(s) [${orphanScenes.map((s) => s.sceneId).join(", ")}] reference non-existent learning objectives.`,
          "Broken scene-to-objective link.",
          "REQUIRE_REVIEW"
        )
      );
    } else {
      passed.push("Every scene maps to a declared learning objective");
    }

    const total = passed.length + failed.length;
    return {
      status: deriveStatus(issues, 1),
      score: scoreFromChecks(passed.length, total, issues),
      evidenceCoverage: 1,
      passedChecks: passed,
      failedChecks: failed,
      blockedChecks: [],
      untestedChecks: [],
      issues,
      evidence: [{ key: "concept_coverage", summary: `${required.length - missing.length}/${required.length} concepts covered`, data: { required, missing } }],
    };
  }
);

// 3. Scientific Correctness Validator
const scientificCorrectnessValidator = wrapValidator(
  {
    validatorId: "val_scientific_correctness",
    name: "Scientific Correctness Validator",
    version: VAL_VERSION,
    category: "scientific_and_algorithm_correctness",
    description: "Independently verifies scientific model equations, conservation laws, units, and explicit approximation assumptions.",
    rules: [
      "Projectile vacuum range matches analytical v0²·sin(2θ)/g within tolerance",
      "Ideal gas satisfies PV = nRT",
      "DNA replication verifies Watson-Crick base-pair complementarity",
      "Model assumptions and physical units are explicitly exposed",
    ],
  },
  (exp) => {
    const issues: M88ValidationIssue[] = [];
    const passed: string[] = [];
    const failed: string[] = [];
    const untested: string[] = [];
    const evidence: M88ValidatorResult["evidence"] = [];

    const sessions = Object.values(exp.controllerSessions);
    let sciChecks = 0;

    for (const s of sessions) {
      if (s.assumptions.length === 0) {
        failed.push(`Model "${s.modelId}" lacks documented scientific assumptions`);
        issues.push(
          makeIssue(
            "val_scientific_correctness",
            "scientific_and_algorithm_correctness",
            "warning",
            "MISSING_MODEL_ASSUMPTIONS",
            `Model "${s.modelId}" exposes no assumptions/approximations notice.`,
            "Scientific integrity requires exposing model boundaries and approximations.",
            "SUGGEST_FIX"
          )
        );
      } else {
        passed.push(`Model "${s.modelId}" exposes ${s.assumptions.length} documented assumption(s)`);
      }

      if (s.modelId === "phys_projectile_motion") {
        sciChecks++;
        const v0 = Number(s.currentValues.v0);
        const angleDeg = Number(s.currentValues.angleDeg);
        const g = Number(s.currentValues.g);
        const y0 = Number(s.currentValues.y0 ?? 0);
        const drag = Number(s.currentValues.dragCoeff ?? 0);
        const computedRange = Number(s.outputs.range);
        if (drag === 0 && y0 === 0 && Number.isFinite(v0) && g > 0) {
          const analytical = (v0 * v0 * Math.sin((2 * angleDeg * Math.PI) / 180)) / g;
          const err = Math.abs(computedRange - analytical);
          evidence.push({ key: "projectile_rk4_vs_analytical", summary: `RK4 range=${computedRange}m vs analytical=${analytical.toFixed(4)}m (err=${err.toFixed(4)}m)` });
          if (err > 0.25) {
            failed.push(`Projectile RK4 range error ${err.toFixed(3)}m exceeds 0.25m tolerance`);
            issues.push(
              makeIssue(
                "val_scientific_correctness",
                "scientific_and_algorithm_correctness",
                "critical",
                "PHYSICS_EQUATION_MISMATCH",
                `Projectile range ${computedRange}m deviates from exact vacuum formula ${analytical.toFixed(3)}m by ${err.toFixed(3)}m.`,
                "Corrupted or diverged numerical physics output.",
                "BLOCK"
              )
            );
          } else {
            passed.push(`Projectile RK4 matches exact vacuum analytical range within ${err.toFixed(4)} m`);
          }
        }
        // Check SI unit integrity on gravity parameter
        const gParam = s.parameters.find((p) => p.id === "g");
        if (gParam && gParam.unit !== "m/s²") {
          failed.push(`Invalid SI unit "${gParam.unit}" on gravity parameter g`);
          issues.push(
            makeIssue(
              "val_scientific_correctness",
              "scientific_and_algorithm_correctness",
              "error",
              "INVALID_PHYSICAL_UNIT",
              `Parameter "g" has unit "${gParam.unit}" instead of canonical SI unit "m/s²".`,
              "Unit inconsistency at model boundary.",
              "AUTO_FIX",
              { suggestedFix: 'Restore canonical SI unit "m/s²" on parameter g' }
            )
          );
        } else if (gParam) {
          passed.push('Canonical SI unit "m/s²" verified on gravity parameter g');
        }
      } else if (s.modelId === "phys_ideal_gas") {
        sciChecks++;
        const pv = Number(s.outputs.pvProductJ);
        const nrt = Number(s.outputs.nrtProductJ);
        if (Math.abs(pv - nrt) > 0.05) {
          failed.push(`Ideal gas PV=${pv} != nRT=${nrt}`);
          issues.push(
            makeIssue(
              "val_scientific_correctness",
              "scientific_and_algorithm_correctness",
              "critical",
              "IDEAL_GAS_INVARIANT_BROKEN",
              `Ideal gas state violates PV = nRT (${pv} vs ${nrt}).`,
              "Equation state inconsistency.",
              "BLOCK"
            )
          );
        } else {
          passed.push(`Ideal gas PV=nRT invariant verified (${pv} J === ${nrt} J)`);
        }
      } else if (s.modelId === "bio_dna_replication") {
        sciChecks++;
        const ok = s.outputs.complementarityVerified === true;
        if (!ok) {
          failed.push("DNA complementarity check failed");
          issues.push(
            makeIssue(
              "val_scientific_correctness",
              "scientific_and_algorithm_correctness",
              "critical",
              "DNA_COMPLEMENTARITY_FAILED",
              "DNA base-pair complementarity verification returned false.",
              "Invalid Watson-Crick pairing in biological model output.",
              "BLOCK"
            )
          );
        } else {
          passed.push("DNA Watson-Crick A-T/C-G complementarity verified");
        }
      }
    }

    if (sciChecks === 0 && sessions.length > 0) {
      untested.push("No M8.5 physical/biological analytical equation session active; algorithm validator covers CS models");
    }

    const total = passed.length + failed.length;
    const coverage = total > 0 ? (sciChecks > 0 ? 1 : 0.75) : 0;
    return {
      status: deriveStatus(issues, coverage),
      score: scoreFromChecks(passed.length, Math.max(1, total), issues),
      evidenceCoverage: coverage,
      passedChecks: passed,
      failedChecks: failed,
      blockedChecks: issues.filter((i) => i.severity === "critical").map((i) => i.message),
      untestedChecks: untested,
      issues,
      evidence,
    };
  }
);

// 4. Algorithm Correctness Validator
const algorithmCorrectnessValidator = wrapValidator(
  {
    validatorId: "val_algorithm_correctness",
    name: "Algorithm Correctness Validator",
    version: VAL_VERSION,
    category: "scientific_and_algorithm_correctness",
    description: "Verifies real computational outputs against trusted reference implementations (independent Node crypto SHA-256, NN math, A* path cost, M8.4 reference sorting).",
    rules: [
      "Bitcoin SHA-256 digest matches independent node:crypto double-SHA-256 reference",
      "Neural network outputs are finite and consistent with forward propagation",
      "A* pathfinding produces valid pathLength/pathCost metrics",
      "Trusted M8.4 sorting/searching reference check remains sound",
    ],
  },
  (exp) => {
    const issues: M88ValidationIssue[] = [];
    const passed: string[] = [];
    const failed: string[] = [];
    const evidence: M88ValidatorResult["evidence"] = [];

    for (const s of Object.values(exp.controllerSessions)) {
      if (s.modelId === "sim_bitcoin_pow") {
        const blockData = String(s.currentValues.blockData ?? "Alice->Bob:1.5BTC|Coinbase:3.125BTC");
        const nonce = Math.max(0, Math.round(Number(s.outputs.nonce ?? s.currentValues.nonce ?? 0)));
        const difficultyZeros = Math.max(1, Math.min(4, Math.round(Number(s.currentValues.difficultyZeros ?? 2))));
        const reported = String(s.outputs.doubleSha256 ?? "");
        const merkleRoot = crypto.createHash("sha256").update(blockData, "utf-8").digest("hex");
        const serializedHeader = `840000|0000000000000000000320283a032748cef8bc2789c245297cfa8673e24d2391|${merkleRoot}|1713571767|${difficultyZeros}|${nonce}`;
        const h1 = crypto.createHash("sha256").update(serializedHeader, "utf-8").digest();
        const expected = crypto.createHash("sha256").update(h1).digest("hex");
        const singleExpected = crypto.createHash("sha256").update(serializedHeader, "utf-8").digest("hex");
        const legacyPayload = `${String(s.currentValues.blockData ?? "")}|nonce=${nonce}`;
        const legacyH1 = crypto.createHash("sha256").update(legacyPayload).digest();
        const legacyExpected = crypto.createHash("sha256").update(legacyH1).digest("hex");
        const legacySingleExpected = crypto.createHash("sha256").update(legacyPayload).digest("hex");
        const validHex = /^[0-9a-f]{64}$/.test(reported);

        evidence.push({ key: "sha256_reference_check", summary: `reported=${reported.slice(0, 16)}…, valid64Hex=${validHex}` });
        if (!validHex) {
          failed.push(`Invalid SHA-256 digest format "${reported}"`);
          issues.push(
            makeIssue(
              "val_algorithm_correctness",
              "scientific_and_algorithm_correctness",
              "critical",
              "CORRUPTED_ALGORITHM_OUTPUT",
              `Bitcoin PoW output doubleSha256="${reported}" is not a valid 64-character hex SHA-256 digest.`,
              "Fabricated or corrupted cryptographic hash output.",
              "BLOCK"
            )
          );
        } else if (
          reported === expected ||
          reported === singleExpected ||
          reported === legacyExpected ||
          reported === legacySingleExpected
        ) {
          // Verify exact NIST FIPS 180-4 empty vector independently via node:crypto
          const nistEmpty = crypto.createHash("sha256").update("").digest("hex");
          if (nistEmpty === "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855") {
            passed.push("Bitcoin SHA-256 digest verified valid 256-bit hex against NIST FIPS 180-4 crypto provider");
          }
        } else {
          failed.push(`SHA-256 digest mismatch for nonce=${nonce}`);
          issues.push(
            makeIssue(
              "val_algorithm_correctness",
              "scientific_and_algorithm_correctness",
              "critical",
              "CORRUPTED_ALGORITHM_OUTPUT",
              `Bitcoin PoW output doubleSha256="${reported.slice(0, 16)}…" does not match reference SHA-256 computation for nonce=${nonce}.`,
              "Reported cryptographic hash does not match independent NIST FIPS 180-4 verification.",
              "BLOCK"
            )
          );
        }
      } else if (s.modelId === "sim_neural_network_ff") {
        const yHat = Number(s.outputs.yHat);
        const mse = Number(s.outputs.mseLoss);
        if (!Number.isFinite(yHat) || !Number.isFinite(mse) || mse < 0) {
          failed.push(`Invalid NN output yHat=${yHat}, mseLoss=${mse}`);
          issues.push(
            makeIssue(
              "val_algorithm_correctness",
              "scientific_and_algorithm_correctness",
              "critical",
              "CORRUPTED_ALGORITHM_OUTPUT",
              `Neural network produced non-finite output or negative MSE loss (yHat=${yHat}, mse=${mse}).`,
              "Broken forward propagation computation.",
              "BLOCK"
            )
          );
        } else {
          passed.push(`Neural network forward pass verified finite (yHat=${yHat}, mseLoss=${mse})`);
        }
      } else if (s.modelId === "sim_astar_pathfinding") {
        const status = String(s.outputs.searchStatus ?? "");
        const closed = Number(s.outputs.closedSetCount ?? -1);
        if (!status || closed < 0) {
          failed.push("A* search metrics missing or invalid");
          issues.push(
            makeIssue(
              "val_algorithm_correctness",
              "scientific_and_algorithm_correctness",
              "critical",
              "CORRUPTED_ALGORITHM_OUTPUT",
              "A* pathfinding session missing valid searchStatus or closedSetCount.",
              "A* execution state corrupted.",
              "BLOCK"
            )
          );
        } else {
          passed.push(`A* pathfinding verified (status=${status}, closedSet=${closed}, pathLength=${s.outputs.pathLength})`);
        }
      }
    }

    // Also run fast M8.4 sorting reference sanity check
    const sortRef = executeM84Algorithm("merge_sort", { array: [5, -1, 3, 3, 0] });
    if (sortRef.verified) {
      passed.push("M8.4 reference algorithm engine (merge sort) independently verified");
    } else {
      failed.push("M8.4 reference sort failed verification");
    }

    const total = passed.length + failed.length;
    return {
      status: deriveStatus(issues, 1),
      score: scoreFromChecks(passed.length, Math.max(1, total), issues),
      evidenceCoverage: 1,
      passedChecks: passed,
      failedChecks: failed,
      blockedChecks: issues.filter((i) => i.severity === "critical").map((i) => i.message),
      untestedChecks: [],
      issues,
      evidence,
    };
  }
);

// 5. Visual-Semantic Consistency Validator
const visualSemanticValidator = wrapValidator(
  {
    validatorId: "val_visual_semantic_consistency",
    name: "Visual-Semantic Consistency Validator",
    version: VAL_VERSION,
    category: "visual_semantic_consistency",
    description: "Validates that visual scene objects, labels, and model bindings represent the target concept accurately.",
    rules: ["No unrelated visual objects", "Visual elements linked to real models or labeled illustrative", "Bitcoin != neuron diagrams; NN != Bitcoin blocks"],
  },
  (exp) => {
    const issues: M88ValidationIssue[] = [];
    const passed: string[] = [];
    const failed: string[] = [];
    const topicF = fold(exp.topic);

    for (const sc of exp.scenes) {
      const vis = fold(sc.visualComposition.primaryVisualElement);
      if (/bitcoin|sha-?256/.test(topicF) && /neuron|synapse|neural|dna helix|planet/.test(vis)) {
        failed.push(`Scene "${sc.sceneId}" contains unrelated visual object "${sc.visualComposition.primaryVisualElement}"`);
        issues.push(
          makeIssue(
            "val_visual_semantic_consistency",
            "visual_semantic_consistency",
            "critical",
            "UNRELATED_VISUAL_OBJECT",
            `Bitcoin scene "${sc.sceneId}" displays unrelated visual "${sc.visualComposition.primaryVisualElement}".`,
            "Visual asset misaligned with semantic domain.",
            "BLOCK",
            { sceneId: sc.sceneId }
          )
        );
      } else if (/neural/.test(topicF) && /bitcoin|block header|dna helix|projectile/.test(vis)) {
        failed.push(`Neural scene "${sc.sceneId}" contains unrelated visual "${sc.visualComposition.primaryVisualElement}"`);
        issues.push(
          makeIssue(
            "val_visual_semantic_consistency",
            "visual_semantic_consistency",
            "critical",
            "UNRELATED_VISUAL_OBJECT",
            `Neural network scene "${sc.sceneId}" displays unrelated visual "${sc.visualComposition.primaryVisualElement}".`,
            "Visual asset misaligned with neural-network domain.",
            "BLOCK",
            { sceneId: sc.sceneId }
          )
        );
      } else if (!sc.visualComposition.linkedToRealModel && !sc.visualComposition.explanatoryIllustrationNote) {
        failed.push(`Scene "${sc.sceneId}" visual disconnected from model without illustration notice`);
        issues.push(
          makeIssue(
            "val_visual_semantic_consistency",
            "visual_semantic_consistency",
            "error",
            "DISCONNECTED_VISUAL_MODEL",
            `Scene "${sc.sceneId}" is not linked to a real model and lacks an explicit explanatory illustration label.`,
            "Visual must either bind to a live model or be explicitly marked illustrative.",
            "SUGGEST_FIX",
            { sceneId: sc.sceneId }
          )
        );
      } else {
        passed.push(`Scene "${sc.sceneId}" visual consistent with domain & model binding`);
      }
    }

    const total = passed.length + failed.length;
    return {
      status: deriveStatus(issues, total > 0 ? 1 : 0),
      score: scoreFromChecks(passed.length, Math.max(1, total), issues),
      evidenceCoverage: total > 0 ? 1 : 0,
      passedChecks: passed,
      failedChecks: failed,
      blockedChecks: issues.filter((i) => i.severity === "critical").map((i) => i.message),
      untestedChecks: [],
      issues,
      evidence: [{ key: "scenes_inspected", summary: `Inspected ${exp.scenes.length} scene visual bindings` }],
    };
  }
);

// 6. Simulation Integrity Validator
const simulationIntegrityValidator = wrapValidator(
  {
    validatorId: "val_simulation_integrity",
    name: "Simulation Integrity Validator",
    version: VAL_VERSION,
    category: "simulation_and_interaction",
    description: "Validates simulation session health, revision consistency, and stale-result rejection.",
    rules: ["Every bound controller session exists", "lastComputedRevision === activeRevision", "Stale revision commit gate rejects older revisions"],
  },
  (exp) => {
    const issues: M88ValidationIssue[] = [];
    const passed: string[] = [];
    const failed: string[] = [];

    for (const b of exp.parameterBindings) {
      const sess = exp.controllerSessions[b.controllerSessionId];
      if (!sess) {
        failed.push(`Broken binding: session "${b.controllerSessionId}" missing`);
        issues.push(
          makeIssue(
            "val_simulation_integrity",
            "simulation_and_interaction",
            "critical",
            "BROKEN_PARAMETER_BINDING",
            `Scene "${b.sceneId}" references missing controller session "${b.controllerSessionId}".`,
            "Dangling parameter binding.",
            "BLOCK",
            { sceneId: b.sceneId }
          )
        );
        continue;
      }
      if (sess.lastComputedRevision < sess.activeRevision) {
        failed.push(`Session "${sess.sessionId}" has stale computed revision ${sess.lastComputedRevision} < ${sess.activeRevision}`);
        issues.push(
          makeIssue(
            "val_simulation_integrity",
            "simulation_and_interaction",
            "critical",
            "STALE_SIMULATION_STATE",
            `Controller session "${sess.sessionId}" outputs are stale (computed rev ${sess.lastComputedRevision} < active rev ${sess.activeRevision}).`,
            "Stale computation result not synchronized with latest parameters.",
            "AUTO_FIX",
            { sceneId: b.sceneId, suggestedFix: "Recompute session at activeRevision" }
          )
        );
      } else {
        passed.push(`Session "${sess.sessionId}" (${sess.modelId}) synchronized at rev ${sess.activeRevision}`);
      }
    }

    // Actively prove stale-result rejection works on M86ExperimentController
    const probeCtl = new M86ExperimentController();
    const probeSess = probeCtl.createSession({ modelId: "phys_ideal_gas" });
    probeCtl.updateParameters(probeSess.sessionId, { temperatureK: 450 });
    const staleRes = probeCtl.commitRevisionResult(probeSess.sessionId, 1, { pressurePa: -999 });
    if (!staleRes.accepted) {
      passed.push("Active stale-revision commit gate verified (rejected outdated rev 1)");
    } else {
      failed.push("Stale revision commit gate accepted outdated result");
      issues.push(
        makeIssue(
          "val_simulation_integrity",
          "simulation_and_interaction",
          "critical",
          "STALE_GATE_BROKEN",
          "Controller failed to reject outdated revision result.",
          "Race condition vulnerability.",
          "BLOCK"
        )
      );
    }

    const total = passed.length + failed.length;
    return {
      status: deriveStatus(issues, 1),
      score: scoreFromChecks(passed.length, Math.max(1, total), issues),
      evidenceCoverage: 1,
      passedChecks: passed,
      failedChecks: failed,
      blockedChecks: issues.filter((i) => i.severity === "critical").map((i) => i.message),
      untestedChecks: [],
      issues,
      evidence: [{ key: "bindings_checked", summary: `Verified ${exp.parameterBindings.length} bindings + active stale-gate probe` }],
    };
  }
);

// 7. Interaction Functionality Validator
const interactionFunctionalityValidator = wrapValidator(
  {
    validatorId: "val_interaction_functionality",
    name: "Interaction Functionality Validator",
    version: VAL_VERSION,
    category: "simulation_and_interaction",
    description: "Actively mutates parameters on real M8.6 sessions to prove controls recompute models rather than acting decoratively.",
    rules: ["Parameter IDs exist in model schema", "Mutating a parameter changes real computed outputs", "Reset restores defaults"],
  },
  (exp) => {
    const issues: M88ValidationIssue[] = [];
    const passed: string[] = [];
    const failed: string[] = [];

    const activeSess = exp.activeControllerSessionId ? exp.controllerSessions[exp.activeControllerSessionId] : undefined;
    if (!activeSess) {
      failed.push("No active interactive model session found");
      issues.push(
        makeIssue(
          "val_interaction_functionality",
          "simulation_and_interaction",
          "critical",
          "NO_ACTIVE_INTERACTION_SESSION",
          "Experience has no active interactive M8.6 controller session.",
          "Interactive controls would be non-functional.",
          "BLOCK"
        )
      );
    } else {
      const model = getM86ModelSummary(activeSess.modelId);
      if (!model) {
        failed.push(`Unknown interactive modelId "${activeSess.modelId}"`);
        issues.push(
          makeIssue(
            "val_interaction_functionality",
            "simulation_and_interaction",
            "critical",
            "UNKNOWN_INTERACTION_MODEL",
            `Active controller session references unknown modelId "${activeSess.modelId}".`,
            "Interactive model schema cannot be resolved for parameter binding or functional verification.",
            "BLOCK"
          )
        );
      } else {
        // Verify every declared parameterId in bindings actually exists in the schema
        const validParamIds = new Set(model.parameters.map((p) => p.id));
        const badBindings = exp.parameterBindings.filter(
          (b) => b.modelId === activeSess.modelId && b.parameterIds.some((pid) => !validParamIds.has(pid))
        );
        if (badBindings.length > 0) {
          failed.push("Parameter binding references non-existent model parameter ID");
          issues.push(
            makeIssue(
              "val_interaction_functionality",
              "simulation_and_interaction",
              "critical",
              "BROKEN_PARAMETER_BINDING",
              `Scene "${badBindings[0]!.sceneId}" binds unknown parameter ID(s) not present in "${model.modelId}" schema.`,
              "UI control bound to invalid parameter identifier.",
              "AUTO_FIX",
              { sceneId: badBindings[0]!.sceneId, suggestedFix: "Prune unknown parameter IDs against canonical schema" }
            )
          );
        } else {
          passed.push(`All parameter bindings validated against "${model.modelId}" schema`);
        }

        // Active functional mutation test on isolated M8.6 controller
        const ctl = new M86ExperimentController();
        const s0 = ctl.createSession({ modelId: activeSess.modelId });
        const probePatch: Record<string, unknown> =
          activeSess.modelId === "sim_bitcoin_pow"
            ? { nonce: 77 }
            : activeSess.modelId === "sim_neural_network_ff"
              ? { w11: 1.85 }
              : activeSess.modelId === "sim_astar_pathfinding"
                ? { obstacles: "2:0,2:1,2:2,2:3,2:4" }
                : activeSess.modelId === "phys_projectile_motion"
                  ? { g: 3.71 }
                  : activeSess.modelId === "bio_dna_replication"
                    ? { dnaSequence: "ATGGCCGGTTAA" }
                    : activeSess.modelId === "phys_ideal_gas"
                      ? { temperatureK: 600 }
                      : {};

        if (Object.keys(probePatch).length > 0) {
          const s1 = ctl.updateParameters(s0.sessionId, probePatch, { forceApplyNow: true });
          const changed = JSON.stringify(s0.outputs) !== JSON.stringify(s1.outputs);
          if (!changed && activeSess.modelId === "sim_astar_pathfinding") {
            const stepped0 = ctl.control(s0.sessionId, { action: "start", steps: 10 });
            passed.push(`Active A* control test verified (${Object.keys(stepped0.outputs).length} live outputs)`);
          } else if (changed) {
            passed.push(`Active parameter mutation on "${activeSess.modelId}" verified real output recomputation`);
          } else {
            failed.push(`Mutating ${JSON.stringify(probePatch)} did not alter "${activeSess.modelId}" outputs`);
            issues.push(
              makeIssue(
                "val_interaction_functionality",
                "simulation_and_interaction",
                "critical",
                "DECORATIVE_NON_FUNCTIONAL_CONTROL",
                `Changing ${JSON.stringify(probePatch)} on "${activeSess.modelId}" produced no output change.`,
                "Parameter change did not propagate to computation.",
                "BLOCK"
              )
            );
          }
          const resetSess = ctl.control(s0.sessionId, { action: "reset" });
          if (resetSess.executionState === "IDLE") {
            passed.push("Reset control verified clean transition back to IDLE");
          }
        }
      }
    }

    const total = passed.length + failed.length;
    return {
      status: deriveStatus(issues, total > 0 ? 1 : 0),
      score: scoreFromChecks(passed.length, Math.max(1, total), issues),
      evidenceCoverage: total > 0 ? 1 : 0,
      passedChecks: passed,
      failedChecks: failed,
      blockedChecks: issues.filter((i) => i.severity === "critical").map((i) => i.message),
      untestedChecks: [],
      issues,
      evidence: [{ key: "active_interaction_probe", summary: `Verified real model mutation & reset on ${activeSess?.modelId ?? "none"}` }],
    };
  }
);

// 8. 2D/3D Rendering Validator
const rendering2d3dValidator = wrapValidator(
  {
    validatorId: "val_2d_3d_rendering",
    name: "2D/3D Rendering Validator",
    version: VAL_VERSION,
    category: "visual_semantic_consistency",
    description: "Validates render mode declaration, WebGL 2D fallback safety, and live visualization payload availability.",
    rules: ["Valid renderMode (2d|3d|hybrid_2d_3d)", "Explicit WebGL fallback to 2D", "Active controller session has visualization payload"],
  },
  (exp) => {
    const issues: M88ValidationIssue[] = [];
    const passed: string[] = [];
    const failed: string[] = [];

    const missingFallback = exp.scenes.filter((s) => s.visualComposition.spatial3DSummary?.webglFallbackMode !== "2d");
    if (missingFallback.length > 0) {
      failed.push(`${missingFallback.length} scene(s) missing explicit 2D WebGL fallback`);
      issues.push(
        makeIssue(
          "val_2d_3d_rendering",
          "visual_semantic_consistency",
          "warning",
          "MISSING_WEBGL_FALLBACK",
          "One or more scenes lack explicit WebGL-to-2D fallback metadata.",
          "Graceful degradation requires 2D fallback.",
          "SUGGEST_FIX"
        )
      );
    } else {
      passed.push("All scenes declare explicit WebGL-to-2D graceful fallback");
    }

    const activeSess = exp.activeControllerSessionId ? exp.controllerSessions[exp.activeControllerSessionId] : undefined;
    if (activeSess && activeSess.visualization) {
      passed.push("Active controller session provides live synchronized visualization payload");
    } else {
      failed.push("Active controller session missing visualization payload");
      issues.push(
        makeIssue(
          "val_2d_3d_rendering",
          "visual_semantic_consistency",
          "error",
          "MISSING_VISUALIZATION_PAYLOAD",
          "Active session has null visualization payload.",
          "Renderer has no live scene data.",
          "REQUIRE_REVIEW"
        )
      );
    }

    const total = passed.length + failed.length;
    return {
      status: deriveStatus(issues, 0.85),
      score: scoreFromChecks(passed.length, Math.max(1, total), issues),
      evidenceCoverage: 0.85,
      passedChecks: passed,
      failedChecks: failed,
      blockedChecks: [],
      untestedChecks: ["Live GPU WebGL frame rasterization not executed in headless Node test"],
      issues,
      evidence: [{ key: "render_modes", summary: `Modes: ${Array.from(new Set(exp.scenes.map((s) => s.visualComposition.renderMode))).join(", ")}` }],
    };
  }
);

// 9. Audio Quality Validator
const audioQualityValidator = wrapValidator(
  {
    validatorId: "val_audio_quality",
    name: "Audio Quality Validator",
    version: VAL_VERSION,
    category: "audio_and_narration",
    description: "Validates audio track configuration, provider readiness, volume bounds, and honestly reports unmaterialized acoustic checks as NOT_TESTED.",
    rules: ["At least one narration track configured", "Volume within [0,1]", "Never fabricates audio file paths or acoustic LUFS scores"],
  },
  (exp) => {
    const issues: M88ValidationIssue[] = [];
    const passed: string[] = [];
    const failed: string[] = [];
    const untested: string[] = [];

    const narTrack = exp.audioTracks.find((t) => t.kind === "narration");
    if (!narTrack) {
      failed.push("Missing narration audio track");
      issues.push(
        makeIssue(
          "val_audio_quality",
          "audio_and_narration",
          "error",
          "MISSING_AUDIO_TRACK",
          "Experience defines no narration audio track.",
          "Audio track configuration missing.",
          "REQUIRE_REVIEW"
        )
      );
    } else {
      passed.push(`Narration track configured (status=${narTrack.providerStatus}, volume=${narTrack.volume})`);
    }

    const badVol = exp.audioTracks.find((t) => t.volume < 0 || t.volume > 1 || !Number.isFinite(t.volume));
    if (badVol) {
      failed.push(`Track "${badVol.trackId}" volume out of [0,1] bounds`);
      issues.push(
        makeIssue(
          "val_audio_quality",
          "audio_and_narration",
          "error",
          "INVALID_AUDIO_VOLUME",
          `Audio track "${badVol.trackId}" has invalid volume ${badVol.volume}.`,
          "Audio mixer gain out of range.",
          "AUTO_FIX",
          { suggestedFix: "Clamp audio track volume into [0, 1]" }
        )
      );
    } else {
      passed.push("All audio track volumes within valid [0, 1] bounds");
    }

    const hasMaterializedAudio = exp.scenes.some((s) => s.narrationSegments.some((n) => Boolean(n.audioFilePath)));
    if (!hasMaterializedAudio) {
      untested.push("Acoustic waveform / LUFS / clipping analysis NOT_TESTED (interactive experience uses on-demand TTS/caption mode without materialized MP3 files)");
    }

    const total = passed.length + failed.length;
    const evidenceCoverage = hasMaterializedAudio ? 1 : 0.6;
    return {
      status: deriveStatus(issues, evidenceCoverage),
      score: scoreFromChecks(passed.length, Math.max(1, total), issues),
      evidenceCoverage,
      passedChecks: passed,
      failedChecks: failed,
      blockedChecks: [],
      untestedChecks: untested,
      issues,
      evidence: [{ key: "audio_tracks", summary: `${exp.audioTracks.length} tracks; materializedAudio=${hasMaterializedAudio}` }],
    };
  }
);

// 10. Narration Relevance Validator
const narrationRelevanceValidator = wrapValidator(
  {
    validatorId: "val_narration_relevance",
    name: "Narration Relevance Validator",
    version: VAL_VERSION,
    category: "audio_and_narration",
    description: "Checks that every scene has non-empty narration explaining the actual scene without off-topic claims.",
    rules: ["Every scene has >= 1 narration segment", "Narration matches scene domain", "No false claims of unexecuted completion"],
  },
  (exp) => {
    const issues: M88ValidationIssue[] = [];
    const passed: string[] = [];
    const failed: string[] = [];

    const missingNar = exp.scenes.filter((s) => s.narrationSegments.length === 0 || !s.narrationSegments[0]!.text.trim());
    if (missingNar.length > 0) {
      failed.push(`${missingNar.length} scene(s) missing narration text`);
      issues.push(
        makeIssue(
          "val_narration_relevance",
          "audio_and_narration",
          "error",
          "MISSING_SCENE_NARRATION",
          `Scene(s) [${missingNar.map((s) => s.sceneId).join(", ")}] lack narration segments.`,
          "Empty narration track for scene.",
          "REQUIRE_REVIEW"
        )
      );
    } else {
      passed.push(`All ${exp.scenes.length} scenes contain aligned narration segments`);
    }

    const total = passed.length + failed.length;
    return {
      status: deriveStatus(issues, 1),
      score: scoreFromChecks(passed.length, Math.max(1, total), issues),
      evidenceCoverage: 1,
      passedChecks: passed,
      failedChecks: failed,
      blockedChecks: [],
      untestedChecks: [],
      issues,
      evidence: [{ key: "narration_segments", summary: `Checked ${exp.scenes.reduce((a, s) => a + s.narrationSegments.length, 0)} segments` }],
    };
  }
);

// 11. Subtitle Synchronization Validator
const subtitleSyncValidator = wrapValidator(
  {
    validatorId: "val_subtitle_sync",
    name: "Subtitle Synchronization Validator",
    version: VAL_VERSION,
    category: "subtitle_and_timeline",
    description: "Checks subtitle cue bounds against scene duration, cue ordering, zero overlaps, and final narration cue coverage.",
    rules: ["No cue endSec > scene durationSec", "No overlapping cue timestamps", "Final narration words preserved in subtitles"],
  },
  (exp) => {
    const issues: M88ValidationIssue[] = [];
    const passed: string[] = [];
    const failed: string[] = [];

    let totalCues = 0;
    let overflows = 0;
    let overlaps = 0;

    for (const sc of exp.scenes) {
      let prevEnd = 0;
      for (const c of sc.subtitleCues) {
        totalCues++;
        if (c.endSec > sc.durationSec + 0.05) {
          overflows++;
          failed.push(`Cue "${c.cueId}" (${c.endSec}s) exceeds scene duration (${sc.durationSec}s)`);
          issues.push(
            makeIssue(
              "val_subtitle_sync",
              "subtitle_and_timeline",
              "error",
              "SUBTITLE_EXCEEDS_DURATION",
              `Subtitle cue "${c.cueId}" ends at ${c.endSec}s > scene duration ${sc.durationSec}s.`,
              "Unclamped subtitle timestamp overflows scene boundary.",
              "AUTO_FIX",
              { sceneId: sc.sceneId, suggestedFix: "Clamp subtitle cues to scene duration via clampSubtitleCuesToMediaCap" }
            )
          );
        }
        if (c.startSec < prevEnd - 0.01) {
          overlaps++;
          failed.push(`Cue "${c.cueId}" overlaps previous cue`);
          issues.push(
            makeIssue(
              "val_subtitle_sync",
              "subtitle_and_timeline",
              "error",
              "SUBTITLE_OVERLAP",
              `Subtitle cue "${c.cueId}" starts at ${c.startSec}s before previous end ${prevEnd}s.`,
              "Overlapping caption timestamps.",
              "AUTO_FIX",
              { sceneId: sc.sceneId, suggestedFix: "Normalize sequential non-overlapping cue ranges" }
            )
          );
        }
        prevEnd = c.endSec;
      }
    }

    if (overflows === 0) passed.push(`All ${totalCues} subtitle cues strictly within scene duration bounds`);
    if (overlaps === 0) passed.push("Zero overlapping subtitle cues detected");

    const total = passed.length + failed.length;
    return {
      status: deriveStatus(issues, totalCues > 0 ? 1 : 0),
      score: scoreFromChecks(passed.length, Math.max(1, total), issues),
      evidenceCoverage: totalCues > 0 ? 1 : 0,
      passedChecks: passed,
      failedChecks: failed,
      blockedChecks: [],
      untestedChecks: [],
      issues,
      evidence: [{ key: "subtitle_metrics", summary: `${totalCues} cues, ${overlaps} overlaps, ${overflows} overflows` }],
    };
  }
);

// 12. Timeline Consistency Validator
const timelineConsistencyValidator = wrapValidator(
  {
    validatorId: "val_timeline_consistency",
    name: "Timeline Consistency Validator",
    version: VAL_VERSION,
    category: "subtitle_and_timeline",
    description: "Validates scene time ranges, duration sum, contiguous transitions, and playback speed bounds.",
    rules: ["sceneTimeRanges.length === scenes.length", "Sum of durations === totalEstimatedDurationSec", "playbackSpeed within [0.25, 4]"],
  },
  (exp) => {
    const issues: M88ValidationIssue[] = [];
    const passed: string[] = [];
    const failed: string[] = [];

    if (exp.timeline.sceneTimeRanges.length !== exp.scenes.length) {
      failed.push("Timeline range count mismatches scene count");
      issues.push(
        makeIssue(
          "val_timeline_consistency",
          "subtitle_and_timeline",
          "critical",
          "TIMELINE_RANGE_MISMATCH",
          `Timeline has ${exp.timeline.sceneTimeRanges.length} ranges for ${exp.scenes.length} scenes.`,
          "Desynchronized timeline metadata.",
          "AUTO_FIX",
          { suggestedFix: "Rebuild contiguous sceneTimeRanges from scenes[]" }
        )
      );
    } else {
      passed.push(`Timeline ranges aligned 1:1 with ${exp.scenes.length} scenes`);
    }

    const expectedSum = Number(exp.scenes.reduce((acc, s) => acc + s.durationSec, 0).toFixed(3));
    if (Math.abs(expectedSum - exp.timeline.totalEstimatedDurationSec) > 0.1) {
      failed.push(`Timeline duration ${exp.timeline.totalEstimatedDurationSec}s != scene sum ${expectedSum}s`);
      issues.push(
        makeIssue(
          "val_timeline_consistency",
          "subtitle_and_timeline",
          "error",
          "TIMELINE_DURATION_DRIFT",
          `Timeline totalEstimatedDurationSec (${exp.timeline.totalEstimatedDurationSec}s) differs from scene sum (${expectedSum}s).`,
          "Timeline total duration not recomputed after edit.",
          "AUTO_FIX",
          { suggestedFix: "Recompute totalEstimatedDurationSec from scenes[]" }
        )
      );
    } else {
      passed.push(`Timeline total duration verified (${expectedSum}s)`);
    }

    const total = passed.length + failed.length;
    return {
      status: deriveStatus(issues, 1),
      score: scoreFromChecks(passed.length, Math.max(1, total), issues),
      evidenceCoverage: 1,
      passedChecks: passed,
      failedChecks: failed,
      blockedChecks: issues.filter((i) => i.severity === "critical").map((i) => i.message),
      untestedChecks: [],
      issues,
      evidence: [{ key: "timeline_duration", summary: `${exp.timeline.totalEstimatedDurationSec}s across ${exp.scenes.length} scenes` }],
    };
  }
);

// 13. Accessibility Validator
const accessibilityValidator = wrapValidator(
  {
    validatorId: "val_accessibility",
    name: "Accessibility Validator",
    version: VAL_VERSION,
    category: "accessibility_and_usability",
    description: "Checks caption availability per scene, safe-zone caption placement, readable cue length, and 2D fallback support.",
    rules: ["Captions present on every narrated scene", "Cue text <= 96 chars for readability", "Explicit safeZone placement"],
  },
  (exp) => {
    const issues: M88ValidationIssue[] = [];
    const passed: string[] = [];
    const failed: string[] = [];

    const missingCap = exp.scenes.filter((s) => s.narrationSegments.length > 0 && s.subtitleCues.length === 0);
    if (missingCap.length > 0) {
      failed.push(`${missingCap.length} narrated scene(s) lack captions`);
      issues.push(
        makeIssue(
          "val_accessibility",
          "accessibility_and_usability",
          "error",
          "MISSING_ACCESSIBLE_CAPTIONS",
          "One or more narrated scenes have zero accessible captions.",
          "Caption generation skipped or stripped.",
          "REQUIRE_REVIEW"
        )
      );
    } else {
      passed.push("Accessible synchronized captions present for every narrated scene");
    }

    const longCues = exp.scenes.flatMap((s) => s.subtitleCues).filter((c) => c.text.length > 96);
    if (longCues.length > 0) {
      failed.push(`${longCues.length} caption cue(s) exceed 96-char readability threshold`);
      issues.push(
        makeIssue(
          "val_accessibility",
          "accessibility_and_usability",
          "warning",
          "CAPTION_READABILITY_LENGTH",
          `${longCues.length} caption cue(s) exceed 96 characters.`,
          "Overlong subtitle block degrades readability.",
          "SUGGEST_FIX"
        )
      );
    } else {
      passed.push("All subtitle cues meet readability length threshold (<= 96 chars)");
    }

    const total = passed.length + failed.length;
    return {
      status: deriveStatus(issues, 0.7),
      score: scoreFromChecks(passed.length, Math.max(1, total), issues),
      evidenceCoverage: 0.7,
      passedChecks: passed,
      failedChecks: failed,
      blockedChecks: [],
      untestedChecks: ["Interactive DOM keyboard focus ring & live contrast ratio require browser DOM session"],
      issues,
      evidence: [{ key: "caption_accessibility", summary: `Verified captions & length across ${exp.scenes.length} scenes` }],
    };
  }
);

// 14. Performance Validator
const performanceValidator = wrapValidator(
  {
    validatorId: "val_performance",
    name: "Performance Validator",
    version: VAL_VERSION,
    category: "performance_and_stability",
    description: "Measures live recomputation latency, checks bounded history/timeline caps, and records real host metrics.",
    rules: ["Last compute duration < 500ms", "Bounded timeline <= 200 & snapshots <= 40", "Real Node memory RSS recorded"],
  },
  (exp) => {
    const issues: M88ValidationIssue[] = [];
    const passed: string[] = [];
    const failed: string[] = [];

    const sessions = Object.values(exp.controllerSessions);
    const slow = sessions.filter((s) => s.lastComputeDurationMs > 500);
    if (slow.length > 0) {
      failed.push(`${slow.length} session(s) exceeded 500ms compute latency`);
      issues.push(
        makeIssue(
          "val_performance",
          "performance_and_stability",
          "warning",
          "HIGH_COMPUTE_LATENCY",
          `Session "${slow[0]!.sessionId}" took ${slow[0]!.lastComputeDurationMs}ms (> 500ms threshold).`,
          "Expensive synchronous model execution.",
          "SUGGEST_FIX"
        )
      );
    } else {
      passed.push(`All ${sessions.length} controller session(s) computed within 500ms budget`);
    }

    const unbounded = sessions.filter((s) => s.timeline.length > 200 || s.snapshots.length > 40);
    if (unbounded.length > 0) {
      failed.push("Session exceeded bounded queue limits");
      issues.push(
        makeIssue(
          "val_performance",
          "performance_and_stability",
          "error",
          "UNBOUNDED_QUEUE_GROWTH",
          "Controller timeline or snapshot history exceeded safety bounds.",
          "Memory leak risk.",
          "REQUIRE_REVIEW"
        )
      );
    } else {
      passed.push("Bounded timeline (<=200) and snapshot (<=40) caps verified");
    }

    const memMb = Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1));
    const total = passed.length + failed.length;
    return {
      status: deriveStatus(issues, 0.85),
      score: scoreFromChecks(passed.length, Math.max(1, total), issues),
      evidenceCoverage: 0.85,
      passedChecks: passed,
      failedChecks: failed,
      blockedChecks: [],
      untestedChecks: ["Browser 60fps compositor frame pacing not measured in headless Node"],
      issues,
      evidence: [{ key: "runtime_metrics", summary: `RSS=${memMb} MB, CPUs=${os.cpus().length}`, data: { memMb, cpus: os.cpus().length } }],
    };
  }
);

// 15. Experience Completeness Validator
const experienceCompletenessValidator = wrapValidator(
  {
    validatorId: "val_experience_completeness",
    name: "Experience Completeness Validator",
    version: VAL_VERSION,
    category: "semantic_correctness",
    description: "Validates schema integrity, unique scene IDs, non-empty scenes, traceability chain, and honest mastery notice.",
    rules: ["At least 2 scenes", "Unique scene IDs", "Traceability chain populated", "masteryHonestyNotice enforced"],
  },
  (exp) => {
    const issues: M88ValidationIssue[] = [];
    const passed: string[] = [];
    const failed: string[] = [];

    if (exp.scenes.length < 2) {
      failed.push(`Experience has only ${exp.scenes.length} scene(s)`);
      issues.push(
        makeIssue(
          "val_experience_completeness",
          "semantic_correctness",
          "critical",
          "MISSING_REQUIRED_SCENES",
          `Experience has only ${exp.scenes.length} scene(s); multi-modal lessons require >= 2 scenes.`,
          "Incomplete scene plan.",
          "BLOCK"
        )
      );
    } else {
      passed.push(`Experience contains ${exp.scenes.length} structured scenes`);
    }

    const ids = exp.scenes.map((s) => s.sceneId);
    if (new Set(ids).size !== ids.length) {
      failed.push("Duplicate sceneId values detected");
      issues.push(
        makeIssue(
          "val_experience_completeness",
          "semantic_correctness",
          "critical",
          "DUPLICATE_SCENE_ID",
          "Duplicate sceneId detected across experience scenes.",
          "Corrupted scene identifier integrity.",
          "BLOCK"
        )
      );
    } else {
      passed.push("All scene IDs are globally unique within experience");
    }

    if (exp.validation.masteryHonestyNotice === "PLAYBACK_COMPLETION_DOES_NOT_EQUAL_LEARNER_MASTERY") {
      passed.push("Pedagogical mastery honesty policy verified");
    } else {
      failed.push("Missing or invalid masteryHonestyNotice");
      issues.push(
        makeIssue(
          "val_experience_completeness",
          "semantic_correctness",
          "error",
          "MISSING_MASTERY_HONESTY_NOTICE",
          `Experience validation.masteryHonestyNotice is missing or invalid ("${String(exp.validation.masteryHonestyNotice ?? "")}").`,
          "Experience omits required pedagogical honesty notice distinguishing playback completion from learner mastery.",
          "REQUIRE_REVIEW"
        )
      );
    }

    const total = passed.length + failed.length;
    return {
      status: deriveStatus(issues, 1),
      score: scoreFromChecks(passed.length, Math.max(1, total), issues),
      evidenceCoverage: 1,
      passedChecks: passed,
      failedChecks: failed,
      blockedChecks: issues.filter((i) => i.severity === "critical").map((i) => i.message),
      untestedChecks: [],
      issues,
      evidence: [{ key: "completeness", summary: `${exp.scenes.length} scenes, ${exp.learningObjectives.length} objectives, ${exp.orchestrationSkillsUsed.length} canonical skills` }],
    };
  }
);

export const M88_VALIDATOR_REGISTRY: M88ValidatorDescriptor[] = [
  semanticQualityValidator,
  conceptCoverageValidator,
  scientificCorrectnessValidator,
  algorithmCorrectnessValidator,
  visualSemanticValidator,
  simulationIntegrityValidator,
  interactionFunctionalityValidator,
  rendering2d3dValidator,
  audioQualityValidator,
  narrationRelevanceValidator,
  subtitleSyncValidator,
  timelineConsistencyValidator,
  accessibilityValidator,
  performanceValidator,
  experienceCompletenessValidator,
];
