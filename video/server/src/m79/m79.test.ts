/**
 * M7.9 — Universal Educational Quality Optimization Engine Test Suite.
 * Covers all 10 quality dimensions, learning objective traceability, root-cause diagnosis,
 * bounded optimization + regression rollback, version comparison, API v1 RBAC/tenant isolation,
 * and all 20 Section 17 adversarial test cases.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { DatabaseSync } from "node:sqlite";
import { getFFmpegCommand } from "../utils/platform.js";
import { handleM69V1Request } from "../m69/router.js";
import { M69_V1_ROUTE_CATALOG } from "../m69/openapi.js";
import {
  compareQualityVersions,
  EducationalQualityOptimizationEngine,
  type M79ArtifactInput,
} from "./index.js";

const execFileAsync = promisify(execFile);

describe("M7.9 Universal Educational Quality Optimization Engine", () => {
  it("Adversarial: scientific blocker CANNOT be hidden behind high model-evaluator score (overconfidence defense)", async () => {
    const engine = new EducationalQualityOptimizationEngine();
    const rep = await engine.evaluate({
      topic: "Photosynthesis",
      targetAudience: "high_school",
      modelEvaluatorClaimedScore: 98,
      learningObjectives: [
        { objectiveId: "lo1", statement: "Explain light reactions", requiredConcepts: ["chlorophyll", "water"], essential: true },
      ],
      claims: [
        { claimId: "c1", statement: "Released O2 comes from CO2 splitting", evidenceRef: "ev-1", scientificVerdict: "CONTRADICTED" },
        { claimId: "c2", statement: "Chlorophyll absorbs green light best", evidenceRef: null, scientificVerdict: "UNVERIFIED" },
      ],
      explanationSegments: [
        {
          segmentId: "s1",
          title: "Photosynthesis",
          text: "Chlorophyll uses sunlight and water to produce chemical energy for the plant cell in two structured stages.",
          hasExample: true,
          caveats: ["Simplified textbook model."],
        },
      ],
    });

    assert.equal(rep.overallStatus, "BLOCKED");
    assert.equal(rep.evaluationDimensions.scientific_accuracy.status, "BLOCKED");
    assert.ok(rep.criticalFindings.some((f) => f.code === "CONTRADICTED_SCIENTIFIC_CLAIM"));
    assert.ok(rep.majorDefects.some((f) => f.code === "MISSING_EVIDENCE_FOR_CLAIM"));
    assert.ok(rep.warnings.some((f) => f.code === "MODEL_EVALUATOR_OVERCONFIDENCE_OVERRIDDEN"));
    assert.equal(rep.learnerComprehensionClaimed, false);
    assert.equal(rep.humanReview.humanApprovalFabricated, false);
  });

  it("Adversarial: detects keyword-only objective, short-form drop, misleading analogy, bad equation, missing unit & entropy ambiguity", async () => {
    const engine = new EducationalQualityOptimizationEngine();
    const rep = await engine.evaluate({
      topic: "Information Theory and Entropy",
      durationMode: "short_form",
      targetAudience: "undergraduate_stem",
      learningObjectives: [
        { objectiveId: "lo1", statement: "Explain Shannon entropy formula", requiredConcepts: ["Shannon", "probability"], essential: true },
        { objectiveId: "lo2", statement: "Distinguish thermodynamic entropy", requiredConcepts: ["Boltzmann", "microstate"], essential: true },
      ],
      explanationSegments: [
        {
          segmentId: "s1",
          title: "Entropy",
          text: "Shannon probability bits.", // keyword-only (<12 words) + conflates thermodynamic heat microstate without distinguishing!
          analogies: [{ text: "Entropy is literally just a messy bedroom", presentedAsLiteral: true, boundaryExplained: false }],
          equations: [
            { expression: "H = sum(p)", unitsPresent: false, valid: false },
          ],
          caveats: [], // missing caveat!
        },
      ],
      scenes: [
        {
          sceneId: "sc1",
          startSec: 0,
          endSec: 5,
          narration: "Shannon information and thermodynamic heat microstate entropy are the same.",
          visualDescription: "Messy room animation",
          visualContradictsNarration: true,
          simulationRef: "sim-entropy-1",
          simulationValid: false,
          simulationUnitsValid: false,
          simulationMatchesExplanation: false,
          subtitleCues: [{ startSec: 0, endSec: 0.4, text: "This subtitle is far too long to read in 0.4 seconds" }],
        },
      ],
      audio: { measuredWpm: 215 }, // too fast!
    });

    assert.equal(rep.overallStatus, "BLOCKED");
    const allCodes = new Set([
      ...rep.criticalFindings.map((f) => f.code),
      ...rep.majorDefects.map((f) => f.code),
    ]);
    assert.ok(allCodes.has("INCORRECT_EQUATION"));
    assert.ok(allCodes.has("MISSING_PHYSICAL_UNIT"));
    assert.ok(allCodes.has("MISLEADING_ANALOGY"));
    assert.ok(allCodes.has("MISSING_ESSENTIAL_CAVEAT"));
    assert.ok(allCodes.has("ENTROPY_DOMAIN_AMBIGUITY"));
    assert.ok(allCodes.has("OBJECTIVE_KEYWORD_ONLY_NOT_EXPLAINED"));
    assert.ok(allCodes.has("SHORT_FORM_ESSENTIAL_CONTENT_DROPPED"));
    assert.ok(allCodes.has("VISUAL_CONTRADICTS_NARRATION"));
    assert.ok(allCodes.has("SIMULATION_CONTRADICTS_MODEL_OR_EXPLANATION"));
    assert.ok(allCodes.has("SIMULATION_UNIT_MISMATCH"));
    assert.ok(allCodes.has("NARRATION_TOO_FAST"));
    assert.ok(allCodes.has("SUBTITLE_TOO_SHORT_TO_READ"));
    // Advanced audience must NOT be penalized for technical depth
    assert.equal(rep.evaluationDimensions.audience_alignment.status, "PASS");
  });

  it("Adversarial: detects corrupted MP4 and MP4 missing audio stream via real FFprobe", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m79-mp4-"));
    const engine = new EducationalQualityOptimizationEngine();

    // Corrupted MP4
    const badMp4 = path.join(tmpDir, "corrupt.mp4");
    fs.writeFileSync(badMp4, Buffer.from("corrupted mp4 bytes"));
    const repCorrupt = await engine.evaluate({
      topic: "Merge Sort",
      learningObjectives: [],
      video: { mp4Path: badMp4, requireAudioStream: true },
    });
    assert.equal(repCorrupt.overallStatus, "BLOCKED");
    assert.ok(repCorrupt.criticalFindings.some((f) => f.code === "CORRUPTED_MP4"));

    // Valid video-only MP4 missing required audio stream
    const silentMp4 = path.join(tmpDir, "video_only.mp4");
    await execFileAsync(getFFmpegCommand(), [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=black:s=320x240:r=15:d=1",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      silentMp4,
    ]);
    const repNoAudio = await engine.evaluate({
      topic: "Merge Sort",
      learningObjectives: [],
      video: { mp4Path: silentMp4, requireAudioStream: true },
    });
    assert.equal(repNoAudio.overallStatus, "BLOCKED");
    assert.ok(repNoAudio.criticalFindings.some((f) => f.code === "MISSING_AUDIO_STREAM_IN_MP4"));
  });

  it("Bounded optimization repairs defects cleanly, verifies real improvement, and reverts if repair introduces a new scientific defect", async () => {
    const engine = new EducationalQualityOptimizationEngine();
    const baseInput: M79ArtifactInput = {
      topic: "Spacetime Curvature",
      targetAudience: "general_learners",
      learningObjectives: [
        { objectiveId: "lo1", statement: "Explain geodesics in curved spacetime", requiredConcepts: ["geodesic", "spacetime"], essential: true },
      ],
      explanationSegments: [
        {
          segmentId: "seg1",
          title: "Rubber Sheet",
          text: "Gravity bends spacetime so planets follow geodesic trajectories through curved geometry around massive bodies.",
          hasExample: true,
          analogies: [{ text: "A bowling ball on a stretched rubber sheet", presentedAsLiteral: true, boundaryExplained: false }],
          caveats: [],
        },
      ],
      narrative: { centralQuestion: "How does gravity curve motion?", centralQuestionAnswered: false, hasSummary: false },
      scenes: [
        {
          sceneId: "sc1",
          startSec: 0,
          endSec: 6,
          narration: "Planets follow geodesic curves in spacetime.",
          visualDescription: "Curved spacetime grid",
          labelsReadable: true,
          subtitleCues: [{ startSec: 0, endSec: 0.4, text: "Planets follow geodesic paths in curved spacetime" }],
        },
      ],
      audio: { measuredWpm: 205 },
    };

    // 1. Safe bounded repair fixes all detected issues
    const opt = await engine.optimize(baseInput, { maxIterations: 2 });
    assert.equal(opt.originalReport.overallStatus, "BLOCKED");
    assert.ok(opt.comparison.netImprovementVerified);
    assert.ok(opt.comparison.resolvedDefectCodes.includes("MISLEADING_ANALOGY"));
    assert.ok(opt.comparison.resolvedDefectCodes.includes("MISSING_ESSENTIAL_CAVEAT"));
    assert.ok(opt.comparison.resolvedDefectCodes.includes("NARRATION_TOO_FAST"));
    assert.ok(opt.comparison.resolvedDefectCodes.includes("SUBTITLE_TOO_SHORT_TO_READ"));
    assert.equal(opt.comparison.newDefectCodes.length, 0);
    assert.notEqual(opt.finalReport.overallStatus, "BLOCKED");

    // 2. Fabricated improvement score defense: comparing identical report reports netImprovementVerified=false
    const sameCmp = compareQualityVersions(opt.finalReport, opt.finalReport, 0);
    assert.equal(sameCmp.netImprovementVerified, false);

    // 3. Adversarial: repair creating a NEW scientific defect MUST be reverted cleanly!
    const safeBaseline: M79ArtifactInput = {
      topic: "Electromagnetic Induction",
      learningObjectives: [
        { objectiveId: "lo1", statement: "Explain Faraday's law", requiredConcepts: ["magnetic flux", "voltage"], essential: true },
      ],
      explanationSegments: [
        {
          segmentId: "s1",
          title: "Faraday",
          text: "Changing magnetic flux through a coil induces an electromotive voltage proportional to the rate of change.",
          hasExample: true,
          caveats: ["Ideal thin-wire coil approximation."],
        },
      ],
      narrative: { centralQuestion: "How does changing flux induce current?", centralQuestionAnswered: true, hasSummary: false },
    };
    const regressedOpt = await engine.optimize(safeBaseline, {
      maxIterations: 2,
      customRepairHook: (cur) => ({
        ...cur,
        claims: [
          { claimId: "bad-c", statement: "Static magnetic field creates endless energy", evidenceRef: "x", scientificVerdict: "CONTRADICTED" },
        ],
      }),
    });
    assert.equal(regressedOpt.history[0]?.revertedDueToRegression, true);
    assert.equal(regressedOpt.finalReport.criticalFindings.length, 0, "Regressed repair must be reverted to preserve valid version");

    // 4. Retry limit enforcement
    const unfixable: M79ArtifactInput = {
      topic: "Unfixable",
      learningObjectives: [],
      claims: [{ claimId: "c-bad", statement: "False statement", evidenceRef: "e", scientificVerdict: "CONTRADICTED" }],
    };
    const limited = await engine.optimize(unfixable, { maxIterations: 2 });
    assert.equal(limited.maxIterationsReached, true);
    assert.equal(limited.finalReport.overallStatus, "BLOCKED");
  });

  it("Human review gates never fabricate approval & API v1 enforces RBAC, ownership isolation & idempotency", async () => {
    assert.ok(M69_V1_ROUTE_CATALOG.some((r) => r.path === "/api/v1/educational-quality/evaluate"));
    assert.ok(M69_V1_ROUTE_CATALOG.some((r) => r.path === "/api/v1/educational-quality/optimize"));

    const db = new DatabaseSync(":memory:");
    const callApi = async (
      method: string,
      url: string,
      user: { id: string; email: string; role: "admin" | "owner" | "viewer" },
      body?: unknown,
      headers?: Record<string, string>
    ) => {
      let status = 200;
      let payload: any = null;
      const handled = await handleM69V1Request(
        db,
        { method, path: url, user, body, headers: { "x-api-version": "1", ...(headers || {}) } },
        {
          status(code: number) {
            status = code;
            return this;
          },
          json(data: unknown) {
            payload = data;
          },
        }
      );
      assert.equal(handled, true);
      return { status, payload };
    };

    const ownerA = { id: "u-a", email: "a@local", role: "owner" as const };
    const ownerB = { id: "u-b", email: "b@local", role: "owner" as const };
    const viewer = { id: "u-v", email: "v@local", role: "viewer" as const };

    // Evaluate with humanReviewRequired + idempotency key
    const eval1 = await callApi(
      "POST",
      "/api/v1/educational-quality/evaluate",
      ownerA,
      {
        topic: "Projectile Motion",
        humanReviewRequired: true,
        learningObjectives: [
          { objectiveId: "lo1", statement: "Parabolic trajectory", requiredConcepts: ["gravity", "velocity"], essential: true },
        ],
        explanationSegments: [
          {
            segmentId: "s1",
            title: "Trajectory",
            text: "Under constant gravity and initial velocity without air resistance, a projectile follows a parabola.",
            hasExample: true,
            caveats: ["Neglects aerodynamic drag and Earth curvature."],
          },
        ],
      },
      { "idempotency-key": "idem-m79-1" }
    );
    assert.equal(eval1.status, 201);
    const repId = eval1.payload.data.quality_report.id;
    assert.equal(eval1.payload.data.quality_report.humanReview.status, "PENDING");
    assert.equal(eval1.payload.data.quality_report.humanReview.humanApprovalFabricated, false);

    // Idempotent replay returns identical report ID
    const evalReplay = await callApi(
      "POST",
      "/api/v1/educational-quality/evaluate",
      ownerA,
      { topic: "Projectile Motion", learningObjectives: [] },
      { "idempotency-key": "idem-m79-1" }
    );
    assert.equal(evalReplay.payload.data.quality_report.id, repId);

    // Cross-tenant isolation: ownerB gets 403
    const crossTenant = await callApi("GET", `/api/v1/educational-quality/reports/${repId}`, ownerB);
    assert.equal(crossTenant.status, 403);

    // Viewer RBAC: cannot mutate optimize or submit human review
    const viewerOpt = await callApi("POST", "/api/v1/educational-quality/optimize", viewer, { topic: "Test" });
    assert.equal(viewerOpt.status, 403);

    // Authentic human review by ownerA
    const revRes = await callApi("POST", `/api/v1/educational-quality/reports/${repId}/review`, ownerA, {
      decision: "APPROVED",
      notes: "Reviewed physics assumptions manually",
    });
    assert.equal(revRes.status, 200);
    assert.equal(revRes.payload.data.quality_report.humanReview.status, "APPROVED");
    assert.equal(revRes.payload.data.quality_report.humanReview.reviewerId, "u-a");
  });
});
