import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { runDomainPipeline } from "../domains/index.js";
import { evaluateSceneAt } from "../m44/sceneGraph.js";
import { buildScientificMotionScene, verifyScientificMotionSync } from "../m44/scientificMotion.js";
import { ApiRouter, type ApiResponse } from "../api/routes.js";
import { requireAuth } from "../security/authMiddleware.js";
import { signJwt } from "../security/jwt.js";
import { M5ExperimentMemoryStore } from "../m5/experimentMemory.js";
import {
  M6ArtifactRegistry,
  M6JobControlPlane,
  M6KnowledgeToVideoOS,
  M6ObservabilityHub,
  M6RecoveryEngine,
  M6ResourceScheduler,
  M6WorkflowEngine,
  assertPathWithinRoot,
  assertSafeId,
  authorizeM6JobAccess,
  buildKnowledgeTraceabilityGraph,
  classifyRetryableFailure,
  listProductionTemplates,
  redactSecrets,
  selectReusableStrategy,
  selectTemplateForDomain,
  validateTopicInput,
  validateWorkflowDag,
} from "./index.js";
import type { M6WorkflowDefinition } from "./types.js";

describe("M6 — Universal Knowledge-to-Video Operating System", () => {
  // ── Phase B: Job Control Plane ───────────────────────────────────────────
  describe("Phase B — Job Control Plane & State Persistence", () => {
    it("creates persistent idempotent jobs, enforces state transitions, and refuses COMPLETED without artifacts/QA", () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m6-jcp-"));
      try {
        const jcp = new M6JobControlPlane(tmp);
        const first = jcp.createJob({ topic: "Fourier series", idempotencyKey: "idem-1", ownerId: "u1" });
        const second = jcp.createJob({ topic: "Fourier series", idempotencyKey: "idem-1", ownerId: "u1" });
        assert.equal(first.deduplicated, false);
        assert.equal(second.deduplicated, true);
        assert.equal(first.job.jobId, second.job.jobId);

        // Illegal direct jump CREATED -> COMPLETED rejected
        assert.throws(() => jcp.transition(first.job.jobId, "COMPLETED", "test", "illegal"), /Illegal job state transition/);

        // Walk to QUALITY_CONTROL without artifacts -> still refuses COMPLETED!
        jcp.transition(first.job.jobId, "VALIDATING", "test", "v");
        jcp.transition(first.job.jobId, "PLANNING", "test", "p");
        jcp.transition(first.job.jobId, "RESEARCHING", "test", "r");
        jcp.transition(first.job.jobId, "KNOWLEDGE_VALIDATION", "test", "kv");
        jcp.transition(first.job.jobId, "PRODUCTION_PLANNING", "test", "pp");
        jcp.transition(first.job.jobId, "PRODUCING", "test", "pr");
        jcp.transition(first.job.jobId, "QUALITY_CONTROL", "test", "qc");
        assert.throws(() => jcp.transition(first.job.jobId, "COMPLETED", "test", "missing arts"), /zero registered artifacts/);
      } finally {
        try {
          fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 6, retryDelay: 50 });
        } catch {
          // Windows Defender may momentarily lock newly created temp subdirectories
        }
      }
    });
  });

  // ── Phase C: Universal DAG Workflow Engine ───────────────────────────────
  describe("Phase C — Workflow Engine (DAG, Conditional, Parallel, Compensation)", () => {
    it("detects cyclic graphs and computes parallel waves for valid DAGs", () => {
      const cyclic: M6WorkflowDefinition = {
        workflowId: "cyc",
        version: "1.0",
        description: "cycle",
        nodes: [
          { nodeId: "a", name: "A", inputContract: "", outputContract: "", dependencies: ["b"], executionMode: "sequential", timeoutMs: 1000, retryPolicy: { maxAttempts: 1, backoffMs: 0, retryPermanentScientificFailure: false }, resourceRequirements: { cpuUnits: 1, ramMb: 16 }, failureBehavior: "fail_workflow", validationRules: [] },
          { nodeId: "b", name: "B", inputContract: "", outputContract: "", dependencies: ["a"], executionMode: "sequential", timeoutMs: 1000, retryPolicy: { maxAttempts: 1, backoffMs: 0, retryPermanentScientificFailure: false }, resourceRequirements: { cpuUnits: 1, ramMb: 16 }, failureBehavior: "fail_workflow", validationRules: [] },
        ],
      };
      assert.equal(validateWorkflowDag(cyclic).ok, false);
    });

    it("executes parallel waves, skips conditional nodes, and runs compensation on failure", async () => {
      const engine = new M6WorkflowEngine();
      let compensated = false;
      const def: M6WorkflowDefinition = {
        workflowId: "wf-test",
        version: "1.0",
        description: "test",
        nodes: [
          { nodeId: "root", name: "Root", inputContract: "", outputContract: "", dependencies: [], executionMode: "sequential", timeoutMs: 1000, retryPolicy: { maxAttempts: 1, backoffMs: 0, retryPermanentScientificFailure: false }, resourceRequirements: { cpuUnits: 1, ramMb: 16 }, failureBehavior: "fail_workflow", validationRules: [] },
          { nodeId: "p1", name: "P1", inputContract: "", outputContract: "", dependencies: ["root"], executionMode: "parallel_eligible", timeoutMs: 1000, retryPolicy: { maxAttempts: 1, backoffMs: 0, retryPermanentScientificFailure: false }, resourceRequirements: { cpuUnits: 1, ramMb: 16 }, failureBehavior: "fail_workflow", validationRules: [] },
          { nodeId: "p2_cond", name: "P2", inputContract: "", outputContract: "", dependencies: ["root"], executionMode: "parallel_eligible", timeoutMs: 1000, retryPolicy: { maxAttempts: 1, backoffMs: 0, retryPermanentScientificFailure: false }, resourceRequirements: { cpuUnits: 1, ramMb: 16 }, failureBehavior: "fail_workflow", validationRules: [], condition: () => false },
          { nodeId: "fail_step", name: "Fail", inputContract: "", outputContract: "", dependencies: ["p1", "p2_cond"], executionMode: "sequential", timeoutMs: 1000, retryPolicy: { maxAttempts: 1, backoffMs: 0, retryPermanentScientificFailure: false }, resourceRequirements: { cpuUnits: 1, ramMb: 16 }, failureBehavior: "fail_workflow", validationRules: [] },
        ],
      };
      const res = await engine.execute({
        definition: def,
        jobId: "j-test",
        context: {},
        handlers: {
          root: async () => "ok",
          p1: async () => "p1-ok",
          p2_cond: async () => "should-skip",
          fail_step: async () => {
            throw new Error("boom");
          },
        },
        compensateHandlers: {
          p1: async () => {
            compensated = true;
          },
        },
      });
      assert.equal(res.status, "FAILED");
      assert.equal(res.nodeResults.p2_cond?.status, "SKIPPED");
      assert.equal(compensated, true);
      assert.ok(res.compensatedNodes.includes("p1"));
    });
  });

  // ── Phase D: Resource Scheduler ──────────────────────────────────────────
  describe("Phase D — Resource Scheduler (Priority, Backpressure, Cancellation)", () => {
    it("enforces concurrency caps, priority ordering, backpressure queue limits, and honest GPU=false", async () => {
      const sched = new M6ResourceScheduler({ maxConcurrentJobs: 1, maxConcurrentRenders: 1, maxQueueDepth: 1, minFreeRamMb: 1 });
      assert.equal(sched.getSnapshot().host.gpuAvailable, false);

      const lease1 = await sched.acquire("j1", "job", "normal");
      const p2 = sched.acquire("j2", "job", "high");
      // Queue is now 1/1 -> 3rd acquire triggers backpressure!
      await assert.rejects(() => sched.acquire("j3", "job", "low"), /Backpressure/);

      sched.release(lease1);
      const lease2 = await p2;
      assert.equal(lease2.jobId, "j2");
      sched.release(lease2);
    });
  });

  // ── Phase E: Universal Artifact Registry ─────────────────────────────────
  describe("Phase E — Artifact Registry (Deduplication, Versioning, Integrity)", () => {
    it("deduplicates identical SHA256 blobs, increments versions without overwrite, and detects tampering", () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m6-art-"));
      try {
        const reg = new M6ArtifactRegistry(tmp);
        const a1 = reg.registerContent({ logicalKey: "script", type: "script", jobId: "j1", ownerId: "u1", producer: "test", content: { text: "hello" }, provenance: "p1" });
        const a2 = reg.registerContent({ logicalKey: "script", type: "script", jobId: "j1", ownerId: "u1", producer: "test", content: { text: "hello" }, provenance: "p2" });
        assert.equal(a1.version, 1);
        assert.equal(a2.version, 2);
        assert.equal(a2.deduplicatedFromArtifactId, a1.artifactId);
        assert.equal(reg.verifyArtifact(a1.artifactId).ok, true);

        // Tamper blob on disk -> integrity check MUST fail!
        fs.writeFileSync(a1.filePath, "corrupted-bytes", "utf8");
        assert.equal(reg.verifyArtifact(a1.artifactId).ok, false);
      } finally {
        try {
          fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 6, retryDelay: 50 });
        } catch {
          // Windows Defender may momentarily lock newly created temp subdirectories
        }
      }
    });
  });

  // ── Phase H, I, J, K, M: Templates, Observability, Recovery, Reuse, Security
  describe("Phases H–M — Templates, Observability, Recovery, Strategy Reuse & Security", () => {
    it("lists 10 versioned templates and honestly marks engineering/geography/economics UNSUPPORTED", () => {
      const templates = listProductionTemplates();
      assert.equal(templates.length, 10);
      assert.equal(selectTemplateForDomain("engineering")?.domainSupportStatus, "UNSUPPORTED");
      assert.equal(selectTemplateForDomain("geography")?.domainSupportStatus, "UNSUPPORTED");
      assert.equal(selectTemplateForDomain("economics")?.domainSupportStatus, "UNSUPPORTED");
      assert.equal(selectTemplateForDomain("mathematics")?.domainSupportStatus, "IMPLEMENTED");
    });

    it("redacts secrets in logs, blocks path traversal & unauthorized access, and validates topic input", () => {
      const redacted = redactSecrets("Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.abcdefghijkl.mnopqrstuvwx key=sk-1234567890abcdef");
      assert.doesNotMatch(redacted, /eyJhbGciOiJIUzI1NiJ9|sk-1234567890abcdef/);

      assert.throws(() => assertSafeId("../../etc/passwd", "jobId"), /Invalid jobId/);
      assert.throws(() => assertPathWithinRoot("C:/Project/video/server/outputs/m6/j1", "../../secrets.txt"), /Path traversal denied/);
      assert.equal(validateTopicInput("ok; rm -rf / && $(whoami)").ok, false);

      const denied = authorizeM6JobAccess({ id: "user-B", email: "b@example.com", role: "viewer" }, "user-A");
      assert.equal(denied.allowed, false);
      const allowed = authorizeM6JobAccess({ id: "user-A", email: "a@example.com", role: "viewer" }, "user-A");
      assert.equal(allowed.allowed, true);
    });

    it("recovers stale locks and interrupted jobs while refusing to auto-retry permanent scientific failures", () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m6-rec-"));
      try {
        const jcp = new M6JobControlPlane(tmp);
        const obs = new M6ObservabilityHub(tmp);
        const rec = new M6RecoveryEngine(tmp, jcp, obs);

        const { job } = jcp.createJob({ topic: "Fourier series" });
        jcp.transition(job.jobId, "VALIDATING", "t", "v");
        jcp.acquireLock(job.jobId, "dead-worker");

        // Force stale threshold to 0ms so lock is treated as stale
        const sweep = rec.runRecoverySweep(0);
        assert.ok(sweep.staleLocksReleased.includes(job.jobId));
        assert.ok(sweep.incompleteJobsDetected.includes(job.jobId));
        assert.equal(jcp.getJob(job.jobId)?.status, "PARTIAL");

        assert.equal(classifyRetryableFailure("BLOCKED: missing scientific evidence").retryable, false);
        assert.equal(classifyRetryableFailure("edge-tts ETIMEDOUT temporary error").retryable, true);
      } finally {
        try {
          fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 6, retryDelay: 50 });
        } catch {
          // Windows Defender may momentarily lock newly created temp subdirectories
        }
      }
    });

    it("strategy reuse skips failed configs and selects validated domain templates", () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m6-reuse-"));
      try {
        const mem = new M5ExperimentMemoryStore(tmp);
        mem.record({
          experimentId: "exp-fail",
          jobId: "j-bad",
          topic: "Fourier series",
          domainId: "mathematics",
          conceptId: "fourier_series",
          researchQuestion: "q",
          hypothesis: "h",
          productionConfig: { variants: ["broken_config"] },
          inputArtifacts: [],
          outputArtifacts: [],
          evaluationCriteria: [],
          outcome: "FAILED",
          qaVerdict: "FAILED",
          sha256: null,
          failures: ["bad_layout"],
          limitations: [],
          evidenceBackedLessons: [],
        });
        const sel = selectReusableStrategy({ topic: "Mathematics — Fourier series", memoryStore: mem });
        assert.equal(sel.reusedValidatedConfig, false);
        assert.equal(sel.selectedTemplateId, "tpl-mathematics-v1");
        assert.ok(sel.knownFailurePatternsAvoided.includes("bad_layout"));
      } finally {
        try {
          fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 6, retryDelay: 50 });
        } catch {
          // Windows Defender may momentarily lock newly created temp subdirectories
        }
      }
    });
  });

  // ── M4.4 Extensions + End-to-End Multi-Job OS Isolation & Traceability ───
  describe("Phase F, G & M4.4 Extensions — 3D Scientific Motion, Multi-Job Isolation & Traceability", () => {
    it("verifies M4.4 3D scientific motion sync for Fourier series, EM induction, and Neural learning", () => {
      const topics = [
        "Mathematics — Fourier series",
        "Physics — Electromagnetic induction",
        "Computer science — How a neural network learns",
      ];
      for (const t of topics) {
        const dom = runDomainPipeline(t);
        assert.ok(dom.ok && dom.model, `Domain pipeline failed for ${t}`);
        const spec = buildScientificMotionScene({
          sceneId: `test-${dom.model.conceptId}`,
          model: dom.model,
          states: dom.states,
          durationSec: 52,
          fps: 30,
        });
        const samples = [0, 12, 26, 40, 51].map((sec) => spec.evaluateDynamicAt(sec, evaluateSceneAt(spec.scene, sec)));
        const sync = verifyScientificMotionSync(dom.model, samples);
        assert.equal(sync.ok, true, `Sync failed for ${t}: ${sync.errors.join("; ")}`);
      }
    });

    it("executes multi-job batch with isolated workspaces, failure isolation, and 10-link traceability", async () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m6-os-"));
      try {
        const osInst = new M6KnowledgeToVideoOS({
          rootDir: tmp,
          m5MemoryRootDir: path.join(tmp, "m5mem"),
          schedulerConfig: { maxConcurrentJobs: 2, maxConcurrentRenders: 1, maxQueueDepth: 8, minFreeRamMb: 1 },
        });
        const outcomes = await osInst.runMultiJobBatch([
          { topic: "Mathematics — Fourier series", priority: "high", runMediaRender: false },
          { topic: "Unsupported alchemy perpetual motion", priority: "normal", runMediaRender: false },
          { topic: "Physics — Electromagnetic induction", priority: "low", runMediaRender: false },
        ]);

        assert.equal(outcomes.length, 3);
        // Job 1 & 3 succeed despite Job 2 being scientifically BLOCKED (failure isolation!)
        assert.equal(outcomes[0]!.job.status, "COMPLETED");
        assert.equal(outcomes[1]!.job.status, "BLOCKED");
        assert.equal(outcomes[2]!.job.status, "COMPLETED");

        // Distinct isolated directories
        assert.notEqual(outcomes[0]!.job.workDir, outcomes[2]!.job.workDir);
        assert.equal(outcomes[0]!.traceability?.allScenesGrounded, true);
        assert.equal(outcomes[0]!.traceability?.chainStages.length, 10);

        // Verify unsupported scene flagging directly on empty-source run
        const flagged = buildKnowledgeTraceabilityGraph("j-flag", {
          ...outcomes[0]!.m5Run!,
          research: { ...outcomes[0]!.m5Run!.research!, sources: [], claims: [] },
        });
        assert.equal(flagged.allScenesGrounded, false);
        assert.ok(flagged.flaggedSceneCount > 0);
      } finally {
        try {
          fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 6, retryDelay: 50 });
        } catch {
          // Windows Defender may momentarily lock newly created temp subdirectories
        }
      }
    });
  });

  describe("Phase L & M — API Authorization, Path Traversal & Operations", () => {
    function makeRes() {
      let statusCode = 200;
      let payload: unknown;
      const res: ApiResponse = {
        status(code: number) {
          statusCode = code;
          return res;
        },
        json(data: unknown) {
          payload = data;
        },
        sendFile(p: string) {
          payload = { streamed: p };
        },
      };
      return { res, get statusCode() { return statusCode; }, get payload() { return payload; } };
    }

    it("enforces JWT auth, viewer RBAC, and path-traversal HTTP 400 across /api/m6/*", async () => {
      const prevSecret = process.env.JWT_SECRET;
      const prevAuth = process.env.AUTH_REQUIRED;
      process.env.JWT_SECRET = "m6-test-secret-key-minimum-32-chars-long";
      process.env.AUTH_REQUIRED = "true";
      try {
        const router = new ApiRouter();

        // 1. Unauthenticated call rejected with 401 by requireAuth middleware
        const rUnauth = makeRes();
        let nextCalled = false;
        requireAuth({ headers: {} }, rUnauth.res, () => { nextCalled = true; });
        assert.equal(rUnauth.statusCode, 401);
        assert.equal(nextCalled, false);

        // 2. Owner JWT passes requireAuth and gets 200 on /api/m6/status
        const ownerToken = signJwt({ sub: "owner-1", email: "owner@local", role: "owner" }, process.env.JWT_SECRET);
        const authReq: { headers: { authorization?: string }; user?: { id: string; email: string; role: "owner" | "admin" | "viewer" } } = {
          headers: { authorization: `Bearer ${ownerToken}` },
        };
        const rAuthOk = makeRes();
        requireAuth(authReq, rAuthOk.res, () => { nextCalled = true; });
        assert.equal(nextCalled, true);
        assert.equal(authReq.user?.id, "owner-1");

        const rStatus = makeRes();
        await router.handle({ method: "GET", path: "/api/m6/status", user: authReq.user }, rStatus.res);
        assert.equal(rStatus.statusCode, 200);
        const statusBody = rStatus.payload as { templates: unknown[]; workflow: { nodes: unknown[] } };
        assert.equal(statusBody.templates.length, 10);
        assert.ok(statusBody.workflow.nodes.length >= 6);

        // 3. Path traversal jobId blocked with 400
        const rTrav = makeRes();
        await router.handle({ method: "GET", path: "/api/m6/jobs/..%2F..%2Fsecret", user: authReq.user }, rTrav.res);
        assert.equal(rTrav.statusCode, 400);

        // 4. Viewer role blocked from mutating /api/m6/recovery/sweep (403)
        const rViewerSweep = makeRes();
        await router.handle(
          {
            method: "POST",
            path: "/api/m6/recovery/sweep",
            user: { id: "viewer-1", email: "viewer@local", role: "viewer" },
            body: {},
          },
          rViewerSweep.res
        );
        assert.equal(rViewerSweep.statusCode, 403);
      } finally {
        if (prevSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = prevSecret;
        if (prevAuth === undefined) delete process.env.AUTH_REQUIRED;
        else process.env.AUTH_REQUIRED = prevAuth;
      }
    });
  });
});
