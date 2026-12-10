import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";

import { M87ExperienceComposerEngine } from "../m87/index.js";
import {
  M88InteractiveExperienceQualityEngine,
  M88QualityReportStore,
  M88_VALIDATOR_REGISTRY,
  normalizeM88Weights,
} from "./index.js";
import { handleM69V1Request, type M69ApiResponse } from "../m69/router.js";

async function invokeM69(
  db: DatabaseSync,
  method: string,
  reqPath: string,
  body?: Record<string, unknown>
): Promise<{ status: number; json: Record<string, unknown> }> {
  let status = 200;
  let payload: Record<string, unknown> = {};
  const res: M69ApiResponse = {
    status(s: number) {
      status = s;
      return this;
    },
    json(j: unknown) {
      payload = (j ?? {}) as Record<string, unknown>;
    },
  };
  const handled = await handleM69V1Request(
    db,
    { method, path: reqPath, user: { id: "m88-tester", email: "m88@local", role: "admin" as const }, body },
    res
  );
  assert.ok(handled, `Expected M6.9 router to handle ${method} ${reqPath}`);
  return { status, json: payload };
}

describe("M8.8 — Interactive Experience Quality Engine", () => {
  describe("1. Modular 15-Validator Architecture & Fault Isolation", () => {
    it("registers all 15 required modular validators with unique IDs and isolates internal validator exceptions", async () => {
      assert.equal(M88_VALIDATOR_REGISTRY.length, 15);
      const ids = M88_VALIDATOR_REGISTRY.map((v) => v.validatorId);
      assert.equal(new Set(ids).size, 15);

      const composer = new M87ExperienceComposerEngine();
      const exp = await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" });
      const engine = new M88InteractiveExperienceQualityEngine({
        reportStore: new M88QualityReportStore(path.join(os.tmpdir(), `m88_rep_${Date.now()}.json`)),
      });

      // Inject fault into one validator -> other 14 still execute cleanly and fault is captured
      const faultReport = engine.evaluateExperience(exp, {
        validationContext: { injectedValidatorErrorId: "val_accessibility" },
        persist: false,
      });
      const failedVal = faultReport.validatorResults.find((v) => v.validatorId === "val_accessibility")!;
      assert.equal(failedVal.executionStatus, "FAILED_INTERNAL");
      assert.equal(failedVal.status, "FAIL");
      assert.equal(faultReport.validatorResults.filter((v) => v.executionStatus === "EXECUTED").length, 14);
    });
  });

  describe("2. Quality Scoring, Evidence Separation & Configurable Weights", () => {
    it("separates quality score from evidence coverage and normalizes configurable weights", async () => {
      const composer = new M87ExperienceComposerEngine();
      const exp = await composer.composeFromTopic({ topic: "Physics Projectile Motion" });
      const engine = new M88InteractiveExperienceQualityEngine();

      const norm = normalizeM88Weights({ semantic_correctness: 0.5, scientific_and_algorithm_correctness: 0.5 });
      const sum = Object.values(norm).reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(sum - 1) < 0.01);

      const report = engine.evaluateExperience(exp, {
        validationContext: { customWeights: { semantic_correctness: 0.35 } },
        persist: false,
      });
      assert.equal(report.overallStatus, "PASS");
      assert.equal(report.releaseGate.decision, "APPROVED");
      // Audio acoustic analysis is untested (no materialized MP3) -> evidenceCoverage < 1.0, score capped <= 95 on audio!
      const audioCat = report.categoryScores.find((c) => c.category === "audio_and_narration")!;
      assert.ok(audioCat.evidenceCoverage < 1, "Untested acoustic checks must reflect < 1.0 evidenceCoverage");
      assert.ok(audioCat.score <= 95, "Incomplete evidence must NOT receive a perfect 100 score");
    });
  });

  describe("3. Critical Release Gates & Controlled Defect Detection (8 Defect Classes)", () => {
    it("blocks Bitcoin->Neural substitution, SHA-256-as-encryption, unrelated visuals & corrupted algorithm output", async () => {
      const composer = new M87ExperienceComposerEngine();
      const engine = new M88InteractiveExperienceQualityEngine();
      const btc = await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" });

      // Defect A: Bitcoin -> Neural Network substitution + SHA-256 called encryption + unrelated visual object
      const poisonedBtc = structuredClone(btc);
      poisonedBtc.scenes[0]!.title = "Neural network backpropagation layer";
      poisonedBtc.scenes[0]!.visualComposition.primaryVisualElement = "3D Neuron Synapse Diagram";
      poisonedBtc.scenes[1]!.narrationSegments[0]!.text = "SHA-256 encrypts and decrypts the Bitcoin block header.";
      poisonedBtc.controllerSessions[poisonedBtc.activeControllerSessionId!]!.outputs.doubleSha256 = "not-a-real-sha256";

      const rep = engine.evaluateExperience(poisonedBtc, { persist: false });
      assert.equal(rep.overallStatus, "BLOCKED");
      assert.equal(rep.releaseGate.decision, "BLOCKED");
      assert.equal(rep.releaseGate.overridePermitted, false);

      const codes = new Set(rep.criticalIssues.map((i) => i.code));
      assert.ok(codes.has("BITCOIN_NEURAL_SUBSTITUTION"));
      assert.ok(codes.has("SHA256_CALLED_ENCRYPTION"));
      assert.ok(codes.has("UNRELATED_VISUAL_OBJECT"));
      assert.ok(codes.has("CORRUPTED_ALGORITHM_OUTPUT"));
    });

    it("detects and safely AUTO_FIXes wrong model ref, broken param binding, subtitle overflow, invalid SI unit & stale state", async () => {
      const composer = new M87ExperienceComposerEngine();
      const engine = new M88InteractiveExperienceQualityEngine();
      const phys = await composer.composeFromTopic({ topic: "Physics Projectile Motion" });

      // Inject 5 controlled auto-fixable defects simultaneously
      const defective = structuredClone(phys);
      defective.scenes[0]!.modelBinding!.modelId = "sim_bitcoin_pow"; // Wrong model ref
      defective.parameterBindings[0]!.parameterIds.push("fakeNonexistentParam"); // Broken parameter binding
      defective.scenes[0]!.subtitleCues[0]!.endSec = defective.scenes[0]!.durationSec + 12; // Subtitle overflow
      const sess = defective.controllerSessions[defective.activeControllerSessionId!]!;
      sess.parameters.find((p) => p.id === "g")!.unit = "bananas"; // Invalid unit
      sess.activeRevision += 3; // Stale simulation state (lastComputedRevision < activeRevision)

      const repaired = engine.validateAndRepair(defective, { maxIterations: 3, persist: false });

      // Original experience must remain preserved untouched
      assert.equal(repaired.originalExperience.scenes[0]!.modelBinding!.modelId, "sim_bitcoin_pow");
      assert.equal(repaired.beforeReport.releaseGate.decision, "BLOCKED");

      const beforeCodes = new Set(
        repaired.beforeReport.validatorResults.flatMap((v) => v.issues).map((i) => i.code)
      );
      assert.ok(beforeCodes.has("WRONG_MODEL_FOR_TOPIC"));
      assert.ok(beforeCodes.has("BROKEN_PARAMETER_BINDING"));
      assert.ok(beforeCodes.has("SUBTITLE_EXCEEDS_DURATION"));
      assert.ok(beforeCodes.has("INVALID_PHYSICAL_UNIT"));
      assert.ok(beforeCodes.has("STALE_SIMULATION_STATE"));

      // After bounded repair + revalidation -> ALL 5 resolved and release gate APPROVED!
      assert.ok(repaired.afterReport.repairHistory.length >= 5);
      assert.ok(repaired.afterReport.repairHistory.every((r) => r.resolved));
      assert.equal(repaired.afterReport.overallStatus, "PASS");
      assert.equal(repaired.afterReport.releaseGate.decision, "APPROVED");
    });

    it("detects missing essential learning concept and routes to REQUIRE_REVIEW without silently altering objectives", async () => {
      const composer = new M87ExperienceComposerEngine();
      const engine = new M88InteractiveExperienceQualityEngine();
      const dna = await composer.composeFromTopic({ topic: "DNA Replication" });

      const missingConcept = structuredClone(dna);
      missingConcept.scenes[0]!.conceptsCovered = [];

      const outcome = engine.validateAndRepair(missingConcept, { maxIterations: 2, persist: false });
      const issues = outcome.afterReport.validatorResults.flatMap((v) => v.issues);
      const missingIss = issues.find((i) => i.code === "MISSING_ESSENTIAL_CONCEPT");
      assert.ok(missingIss, "Expected MISSING_ESSENTIAL_CONCEPT to be detected");
      assert.equal(missingIss.recommendedAction, "REQUIRE_REVIEW");
      assert.equal(outcome.finalExperience.learningObjectives.length, dna.learningObjectives.length);
    });
  });

  describe("4. Append-Only Report Persistence & Live M6.9 API v1 /api/v1/quality/* Integration", () => {
    it("preserves append-only report history and serves one-click validated creation via M6.9 router", async () => {
      const tmpPath = path.join(os.tmpdir(), `m88_history_${Date.now()}.json`);
      const store = new M88QualityReportStore(tmpPath);
      const engine = new M88InteractiveExperienceQualityEngine({ reportStore: store });
      try {
        const r1 = await engine.createValidatedExperience({ topic: "A* Pathfinding" });
        const r2 = await engine.createValidatedExperience({ topic: "Neural Network Forward Propagation" });
        assert.equal(r1.blockedByReleaseGate, false);
        assert.equal(r2.blockedByReleaseGate, false);
        assert.ok(store.list().length >= 2, "Earlier reports must never be overwritten");
        assert.ok(store.get(r1.qualityReport.reportId));
      } finally {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      }

      const db = new DatabaseSync(":memory:");
      const valRes = await invokeM69(db, "GET", "/api/v1/quality/validators");
      assert.equal(valRes.status, 200);
      assert.equal((valRes.json.data as { total: number }).total, 15);

      const createRes = await invokeM69(db, "POST", "/api/v1/quality/create-validated", {
        topic: "Bitcoin Proof of Work",
        autoRepair: true,
      });
      assert.equal(createRes.status, 201);
      const createdData = createRes.json.data as { qualityReport: { reportId: string; releaseGate: { decision: string } } };
      assert.equal(createdData.qualityReport.releaseGate.decision, "APPROVED");

      const repRes = await invokeM69(db, "GET", `/api/v1/quality/reports/${createdData.qualityReport.reportId}`);
      assert.equal(repRes.status, 200);
      db.close();
    });
  });
});
