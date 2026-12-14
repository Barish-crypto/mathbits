import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";

import { M87ExperienceComposerEngine } from "../m87/index.js";
import { M88InteractiveExperienceQualityEngine, M88QualityReportStore } from "../m88/index.js";
import { M89UniversalExperienceExporter } from "../m89/index.js";
import {
  M810UniversalExperienceCreator,
  buildM810SemanticTruth,
  buildTraceableRoutingPlan,
  inspectCanonical17SkillsOnDisk,
} from "./index.js";
import { handleM69V1Request, type M69ApiResponse } from "../m69/router.js";

async function invokeM69(
  db: DatabaseSync,
  method: string,
  reqPath: string,
  user: { id: string; role: "admin" | "owner" | "viewer" },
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
  const handled = await handleM69V1Request(db, { method, path: reqPath, user: { ...user, email: `${user.id}@local` }, body }, res);
  assert.ok(handled, `Expected M6.9 router to handle ${method} ${reqPath}`);
  return { status, json: payload };
}

describe("M8.10 — One-Click Universal Experience Creator", () => {
  it("1. Semantic Truth & 17-Skill Routing: protects 'Thuật toán Bitcoin' from neural substitution & routes dynamically per domain", () => {
    const skills = inspectCanonical17SkillsOnDisk();
    assert.equal(skills.length, 17);
    // .cursor/skills is a host-local directory (not in the repo): on the
    // operator machine all 17 SKILL.md files must exist; on CI the honest
    // report is skillFileExists=false for every skill, never fabricated.
    const present = skills.filter((s) => s.skillFileExists).length;
    assert.ok(
      present === 0 || present === 17,
      `canonical skills must be all present or all absent, got ${present}/17`
    );

    // Critical Vietnamese Bitcoin regression
    const btcVi = buildM810SemanticTruth("Thuật toán Bitcoin");
    assert.equal(btcVi.domain, "cryptography");
    assert.equal(btcVi.language, "vi");
    assert.ok(btcVi.coreConcepts.some((c) => c.includes("SHA-256")));
    assert.ok(btcVi.excludedConcepts.includes("neural networks"));
    assert.ok(btcVi.excludedConcepts.includes("gradient descent"));

    // Dynamic routing differs by domain & output format
    const btcRoute = buildTraceableRoutingPlan(btcVi, "none").map((r) => r.selectedSkillId);
    assert.ok(btcRoute.includes("algorithm-animator"));
    assert.ok(!btcRoute.includes("ai-visualization-engineer"));
    assert.ok(!btcRoute.includes("video-rendering-engineer"));

    const nnTruth = buildM810SemanticTruth("Neural Network Forward Propagation");
    assert.equal(nnTruth.domain, "ai");
    const nnRoute = buildTraceableRoutingPlan(nnTruth, "video_mp4").map((r) => r.selectedSkillId);
    assert.ok(nnRoute.includes("ai-visualization-engineer"));
    assert.ok(nnRoute.includes("3d-motion-designer"));
    assert.ok(nnRoute.includes("video-rendering-engineer"));

    // Validate all required domains
    assert.equal(buildM810SemanticTruth("Genetic Algorithm").domain, "algorithms");
    assert.equal(buildM810SemanticTruth("A* Pathfinding").domain, "algorithms");
    assert.equal(buildM810SemanticTruth("DNA Replication").domain, "biology");
    assert.equal(buildM810SemanticTruth("Photosynthesis").domain, "biology");
    assert.equal(buildM810SemanticTruth("Newtonian Mechanics").domain, "physics");
    assert.equal(buildM810SemanticTruth("Calculus").domain, "mathematics");
    assert.equal(buildM810SemanticTruth("Quantum Physics").domain, "physics");
  });

  it("2. Executes full One-Click Creation (topic only!) across all 11 stages, parallel wave, caching, and immediate export", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m810_oneclick_"));
    try {
      const composer = new M87ExperienceComposerEngine();
      const qEngine = new M88InteractiveExperienceQualityEngine({
        reportStore: new M88QualityReportStore(path.join(tmp, "q.json")),
        composer,
      });
      const exporter = new M89UniversalExperienceExporter({ exportRootDir: path.join(tmp, "exp"), composer, qualityEngine: qEngine });
      const creator = new M810UniversalExperienceCreator({ storeDir: tmp, composer, qualityEngine: qEngine, exporter });

      // First run with topic + immediate standalone_offline export
      const job1 = await creator.createOneClick({
        ownerId: "alice",
        request: { topic: "Genetic Algorithm", outputFormat: "standalone_offline" },
      });
      assert.equal(job1.status, "COMPLETED");
      assert.equal(job1.completedStageCount, 11);
      assert.equal(job1.qualityReport?.releaseGate.decision, "APPROVED");
      assert.ok(job1.experience?.scenes.every((s) => s.modelBinding?.modelId === "sim_genetic_algorithm"));
      assert.equal(job1.exportJobs.length, 1);
      assert.equal(job1.exportJobs[0]!.status, "COMPLETED");
      assert.equal(job1.exportJobs[0]!.validation?.valid, true);
      assert.equal(job1.performance.externalPaidApiCalls, 0);

      // Second identical run hits verified cache safely
      const job2 = await creator.createOneClick({
        ownerId: "alice",
        request: { topic: "Genetic Algorithm" },
      });
      assert.equal(job2.status, "COMPLETED");
      assert.equal(job2.performance.cacheHits, 1);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("3. Enforces Failure Recovery: optional audio degrades cleanly, core failure fails job, M8.8 repairs safe defects & blocks poison", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m810_rec_"));
    try {
      const composer = new M87ExperienceComposerEngine();
      const qEngine = new M88InteractiveExperienceQualityEngine({
        reportStore: new M88QualityReportStore(path.join(tmp, "q.json")),
        composer,
      });
      const exporter = new M89UniversalExperienceExporter({ exportRootDir: path.join(tmp, "exp"), composer, qualityEngine: qEngine });
      const creator = new M810UniversalExperienceCreator({ storeDir: tmp, composer, qualityEngine: qEngine, exporter });

      // A. Optional audio failure -> experience completes with visible warning
      const audioDegraded = await creator.createOneClick({
        ownerId: "alice",
        request: { topic: "A* Pathfinding", options: { simulateAudioFailure: true } },
      });
      assert.equal(audioDegraded.status, "COMPLETED");
      assert.ok(audioDegraded.warnings.some((w) => w.includes("Audio narration degraded")));

      // B. Core model failure -> job FAILS (never false completion)
      const coreFail = await creator.createOneClick({
        ownerId: "alice",
        request: { topic: "A* Pathfinding", options: { simulateCoreModelFailure: true } },
      });
      assert.equal(coreFail.status, "FAILED");
      assert.equal(coreFail.versionId, undefined);

      // C. Controlled defect 1: Bitcoin neural poison -> HARD BLOCKED
      const poisoned = await creator.createOneClick({
        ownerId: "alice",
        request: { topic: "Thuật toán Bitcoin", options: { injectDefectForTest: "bitcoin_neural_poison" } },
      });
      assert.equal(poisoned.status, "BLOCKED");
      assert.equal(poisoned.error?.code, "QUALITY_GATE_BLOCKED");
      assert.ok(poisoned.availableExportFormats.every((f) => f.ready === false));

      // D. Controlled defect 2: Subtitle overflow -> SAFE AUTO_FIX -> Revalidated COMPLETED!
      const fixedSub = await creator.createOneClick({
        ownerId: "alice",
        request: { topic: "DNA Replication", options: { injectDefectForTest: "subtitle_overflow" } },
      });
      assert.equal(fixedSub.status, "COMPLETED");
      assert.ok(fixedSub.repairAppliedCount >= 1);

      // E. Controlled defect 3: Invalid SI unit -> SAFE AUTO_FIX -> Revalidated COMPLETED!
      const fixedUnit = await creator.createOneClick({
        ownerId: "alice",
        request: { topic: "Projectile Motion", options: { injectDefectForTest: "invalid_si_unit" } },
      });
      assert.equal(fixedUnit.status, "COMPLETED");
      assert.ok(fixedUnit.repairAppliedCount >= 1);

      // F. Cancellation mid-stage
      const cancelled = await creator.createOneClick({
        ownerId: "alice",
        request: { topic: "Projectile Motion", options: { simulateCancelAtStage: "scene_composition" } },
      });
      assert.equal(cancelled.status, "CANCELLED");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("4. Unified Editing, Immutable Versioning (Save/Duplicate/Compare/Restore) & Multi-Tenant Security via Live M6.9 API v1", async () => {
    const db = new DatabaseSync(":memory:");
    const skillsRes = await invokeM69(db, "GET", "/api/v1/universal-creator/skills", { id: "viewer-1", role: "viewer" });
    assert.equal(skillsRes.status, 200);
    assert.equal((skillsRes.json.data as { total: number }).total, 17);

    // Viewer blocked from creating
    const viewerCreate = await invokeM69(db, "POST", "/api/v1/universal-creator/create", { id: "viewer-1", role: "viewer" }, {
      topic: "Bitcoin Proof of Work",
    });
    assert.equal(viewerCreate.status, 403);

    // Alice creates via one-click API
    const aliceCreate = await invokeM69(db, "POST", "/api/v1/universal-creator/create", { id: "alice", role: "owner" }, {
      topic: "Bitcoin Proof of Work",
    });
    assert.equal(aliceCreate.status, 201);
    const createdJob = aliceCreate.json.data as {
      jobId: string;
      versionId: string;
      experience: { scenes: Array<{ sceneId: string }> };
    };

    // Bob (cross-tenant) cannot inspect, edit, or export Alice's job -> 403
    const bobGet = await invokeM69(db, "GET", `/api/v1/universal-creator/jobs/${createdJob.jobId}`, { id: "bob", role: "owner" });
    assert.equal(bobGet.status, 403);
    const bobVer = await invokeM69(db, "GET", `/api/v1/universal-creator/versions/${createdJob.versionId}`, { id: "bob", role: "owner" });
    assert.equal(bobVer.status, 403);

    // Alice edits a scene -> creates NEW immutable version without overwriting v1!
    const editRes = await invokeM69(
      db,
      "PATCH",
      `/api/v1/universal-creator/jobs/${createdJob.jobId}/edit`,
      { id: "alice", role: "owner" },
      { sceneId: createdJob.experience.scenes[0]!.sceneId, title: "1. Bitcoin Block Header & SHA-256 Hashing" }
    );
    assert.equal(editRes.status, 200);
    const v2Id = (editRes.json.data as { versionId: string }).versionId;
    assert.notEqual(v2Id, createdJob.versionId);

    // Compare v1 vs v2
    const cmpRes = await invokeM69(
      db,
      "POST",
      "/api/v1/universal-creator/versions/compare",
      { id: "alice", role: "owner" },
      { versionIdA: createdJob.versionId, versionIdB: v2Id }
    );
    assert.equal(cmpRes.status, 200);
    assert.equal((cmpRes.json.data as { sceneTitleDiffs: Array<{ changed: boolean }> }).sceneTitleDiffs[0]!.changed, true);

    // Duplicate & Restore
    const dupRes = await invokeM69(
      db,
      "POST",
      `/api/v1/universal-creator/versions/${createdJob.versionId}/duplicate`,
      { id: "alice", role: "owner" }
    );
    assert.equal(dupRes.status, 201);
    const restRes = await invokeM69(
      db,
      "POST",
      `/api/v1/universal-creator/versions/${createdJob.versionId}/restore`,
      { id: "alice", role: "owner" }
    );
    assert.equal(restRes.status, 201);

    // Export from completed creation job
    const expRes = await invokeM69(
      db,
      "POST",
      `/api/v1/universal-creator/jobs/${createdJob.jobId}/export`,
      { id: "alice", role: "owner" },
      { formatId: "document_pdf" }
    );
    assert.equal(expRes.status, 201);
    db.close();
  });
});
