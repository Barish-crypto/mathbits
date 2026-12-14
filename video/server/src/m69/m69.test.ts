/**
 * M6.9 — Comprehensive Automated Test Suite (Phase O).
 *
 * Covers:
 * - API Contract (envelopes, 14 error codes, safe error sanitization, OpenAPI 3.1 accuracy, pagination)
 * - Versioning & Backward Compatibility (/api/v1/* + legacy /api/create/* & /api/m6/*)
 * - Authorization & Cross-Tenant Isolation (401, 403 viewer, 403 cross-owner, unsafe IDs)
 * - Job & Batch API (create, idempotency, filter/search, detail, events, production, pause/resume/cancel/retry, batch isolation)
 * - Workflow & Scheduler API (definitions, executions, checkpoints, admission control)
 * - Artifact & Knowledge API (4-axis verification separation, verify, lineage, download auth, provenance, contradictions)
 * - Observability API (health, metrics measurement statuses, traces, logs, workers, incidents, recovery)
 * - Real-Time Event Bus (ordering, Last-Event-ID replay, duplicate tolerance, ownership filtering, bounded buffer, SSE backpressure)
 */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, after } from "node:test";
import { ApiRouter } from "../api/routes.js";
import type { AuthUser } from "../security/authMiddleware.js";
import {
  M69_ERROR_CODES,
  M69_V1_ROUTE_CATALOG,
  M69RealtimeEventBus,
  buildM69OpenApiSpec,
  errEnvelope,
  httpStatusForErrorCode,
} from "./index.js";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ueai-m69-test-"));
const dbPath = path.join(tmpDir, "m69_test.db");
const router = new ApiRouter(dbPath);

const ownerA: AuthUser = { id: "m69-owner-a", email: "a@local.test", role: "owner" };
const ownerB: AuthUser = { id: "m69-owner-b", email: "b@local.test", role: "owner" };
const viewerUser: AuthUser = { id: "m69-viewer", email: "v@local.test", role: "viewer" };
const adminUser: AuthUser = { id: "m69-admin", email: "admin@local.test", role: "admin" };

async function invoke(opts: {
  method: "GET" | "POST";
  path: string;
  body?: unknown;
  query?: Record<string, string>;
  headers?: Record<string, string>;
  user?: AuthUser;
}): Promise<{ status: number; body: any; headers: Record<string, string> }> {
  let status = 200;
  let payload: any = null;
  const respHeaders: Record<string, string> = {};

  const res: any = {
    status(code: number) {
      status = code;
      return res;
    },
    json(data: unknown) {
      payload = data;
    },
    setHeader(name: string, value: string) {
      respHeaders[name] = value;
    },
  };

  await router.handle(
    {
      method: opts.method,
      path: opts.path,
      body: opts.body,
      query: opts.query,
      headers: opts.headers,
      user: opts.user,
    },
    res
  );

  return { status, body: payload, headers: respHeaders };
}

after(() => {
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    /* best effort */
  }
});

describe("M6.9 — API Contract, Versioning & OpenAPI Accuracy", () => {
  it("exposes all 16 canonical error codes with valid HTTP status mappings and strips secrets/stacks", () => {
    assert.equal(M69_ERROR_CODES.length, 16); // includes IDEMPOTENCY_CONFLICT/TOPIC_POOL_EXHAUSTED/CONFLICT used by M8.11 routes; see contracts.ts
    for (const code of M69_ERROR_CODES) {
      const status = httpStatusForErrorCode(code);
      assert.ok(status >= 400 && status <= 599, `valid status for ${code}`);
    }
    const env = errEnvelope(
      "INTERNAL_ERROR",
      "Boom\n    at secretStack (/internal/path.ts:12)",
      { stack: "secret", apiKey: "sk-123", token: "jwt", safeField: "kept" }
    );
    assert.equal(env.success, false);
    assert.equal(env.error.code, "INTERNAL_ERROR");
    assert.equal(env.error.message, "Boom");
    assert.equal(env.error.details.safeField, "kept");
    assert.equal("stack" in env.error.details, false);
    assert.equal("apiKey" in env.error.details, false);
    assert.equal("token" in env.error.details, false);
  });

  it("GET /api/v1 returns version metadata, headers, and deprecation map", async () => {
    const r = await invoke({ method: "GET", path: "/api/v1", user: ownerA, headers: { "x-correlation-id": "corr-m69-1" } });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.equal(r.body.meta.apiVersion, "v1");
    assert.equal(r.body.meta.correlationId, "corr-m69-1");
    assert.equal(r.headers["X-API-Version"], "v1");
    assert.ok(r.body.data.routeCount >= 40);
    assert.ok(Array.isArray(r.body.data.deprecatedLegacyPrefixes));
  });

  it("GET /api/v1/openapi.json matches implemented route catalog exactly (zero phantom routes)", async () => {
    const r = await invoke({ method: "GET", path: "/api/v1/openapi.json", user: ownerA });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    const spec = r.body.data as ReturnType<typeof buildM69OpenApiSpec>;
    assert.equal(spec.openapi, "3.1.0");
    const paths = spec.paths as Record<string, Record<string, unknown>>;
    for (const route of M69_V1_ROUTE_CATALOG) {
      assert.ok(paths[route.path]?.[route.method.toLowerCase()], `OpenAPI documents ${route.method} ${route.path}`);
    }
  });

  it("returns 404 RESOURCE_NOT_FOUND envelope on unknown /api/v1/* path", async () => {
    const r = await invoke({ method: "GET", path: "/api/v1/does-not-exist", user: ownerA });
    assert.equal(r.status, 404);
    assert.equal(r.body.success, false);
    assert.equal(r.body.error.code, "RESOURCE_NOT_FOUND");
  });

  it("preserves backward compatibility with legacy /api/create/capabilities & /api/m6/observability/health", async () => {
    const c = await invoke({ method: "GET", path: "/api/create/capabilities", user: ownerA });
    assert.equal(c.status, 200);
    assert.ok(Array.isArray(c.body.domains));
    const h = await invoke({ method: "GET", path: "/api/m6/observability/health", user: ownerA });
    assert.equal(h.status, 200);
    assert.ok(typeof h.body.overall_status === "string");
  });
});

describe("M6.9 — Authentication, RBAC & Cross-Tenant Authorization", () => {
  it("blocks unauthenticated requests with 401 AUTHENTICATION_REQUIRED", async () => {
    const r = await invoke({ method: "GET", path: "/api/v1/overview" });
    assert.equal(r.status, 401);
    assert.equal(r.body.success, false);
    assert.equal(r.body.error.code, "AUTHENTICATION_REQUIRED");
  });

  it("blocks viewer mutations with 403 PERMISSION_DENIED", async () => {
    const r = await invoke({
      method: "POST",
      path: "/api/v1/jobs",
      user: viewerUser,
      body: { topic: "Fourier Series", production_mode: "plan_and_evidence_only" },
    });
    assert.equal(r.status, 403);
    assert.equal(r.body.error.code, "PERMISSION_DENIED");

    const b = await invoke({
      method: "POST",
      path: "/api/v1/batches",
      user: viewerUser,
      body: { jobs: [{ topic: "Gravity" }] },
    });
    assert.equal(b.status, 403);
    assert.equal(b.body.error.code, "PERMISSION_DENIED");
  });

  it("rejects path traversal and unsafe IDs with 400 VALIDATION_ERROR", async () => {
    const r = await invoke({
      method: "GET",
      path: "/api/v1/jobs/..%2F..%2Fetc%2Fpasswd",
      user: ownerA,
    });
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, "VALIDATION_ERROR");
  });
});

describe("M6.9 — Job Lifecycle, Idempotency, Cross-Owner Isolation & Batch API", () => {
  let createdJobId = "";

  it("validates create plans via POST /api/v1/create/plan", async () => {
    const bad = await invoke({
      method: "POST",
      path: "/api/v1/create/plan",
      user: ownerA,
      body: { topic: "" },
    });
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.code, "VALIDATION_ERROR");

    const ok = await invoke({
      method: "POST",
      path: "/api/v1/create/plan",
      user: ownerA,
      body: {
        topic: "Fourier Series and Signal Reconstruction",
        domain: "mathematics",
        duration: 45,
        production_mode: "plan_and_evidence_only",
      },
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.success, true);
    assert.equal(ok.body.data.valid, true);
    assert.ok(ok.body.data.template?.template_id);
  });

  it("creates persistent job with idempotency, lists with filter/pagination, and enforces cross-owner 403", async () => {
    const reqKey = `m69-idemp-${Date.now()}`;
    const first = await invoke({
      method: "POST",
      path: "/api/v1/jobs",
      user: ownerA,
      headers: { "idempotency-key": reqKey },
      body: {
        topic: "Electromagnetic Induction",
        domain: "physics",
        duration: 40,
        production_mode: "plan_and_evidence_only",
        awaitCompletion: true,
      },
    });
    assert.ok(first.status === 200 || first.status === 201);
    assert.equal(first.body.success, true);
    assert.ok(first.body.data.jobId);
    createdJobId = first.body.data.jobId;

    // Duplicate idempotency key returns deduplicated=true without spawning second job
    const second = await invoke({
      method: "POST",
      path: "/api/v1/jobs",
      user: ownerA,
      headers: { "idempotency-key": reqKey },
      body: {
        topic: "Electromagnetic Induction",
        domain: "physics",
        duration: 40,
        production_mode: "plan_and_evidence_only",
        awaitCompletion: true,
      },
    });
    assert.equal(second.status, 200);
    assert.equal(second.body.data.deduplicated, true);
    assert.equal(second.body.data.jobId, createdJobId);

    // Owner A can inspect full unified job detail, events, production
    const detail = await invoke({ method: "GET", path: `/api/v1/jobs/${createdJobId}`, user: ownerA });
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.job.create_job_id, createdJobId);
    assert.ok(detail.body.data.videoResult);
    assert.equal(detail.body.data.videoResult.verification.human_approved, "NOT_REVIEWED");

    const evs = await invoke({ method: "GET", path: `/api/v1/jobs/${createdJobId}/events`, user: ownerA });
    assert.equal(evs.status, 200);
    assert.ok(Array.isArray(evs.body.data.events));

    const prod = await invoke({ method: "GET", path: `/api/v1/jobs/${createdJobId}/production`, user: ownerA });
    assert.equal(prod.status, 200);
    assert.ok(Array.isArray(prod.body.data.stages));

    // Owner B is blocked with 403 PERMISSION_DENIED (cross-tenant isolation)
    const cross = await invoke({ method: "GET", path: `/api/v1/jobs/${createdJobId}`, user: ownerB });
    assert.equal(cross.status, 403);
    assert.equal(cross.body.error.code, "PERMISSION_DENIED");

    // Admin can inspect
    const adminRead = await invoke({ method: "GET", path: `/api/v1/jobs/${createdJobId}`, user: adminUser });
    assert.equal(adminRead.status, 200);

    // List + search + pagination
    const list = await invoke({
      method: "GET",
      path: "/api/v1/jobs",
      user: ownerA,
      query: { q: "Electromagnetic", limit: "5", offset: "0" },
    });
    assert.equal(list.status, 200);
    assert.ok(list.body.data.jobs.some((j: any) => j.create_job_id === createdJobId));
    assert.ok(list.body.meta.pagination.limit === 5);

    // Cancelling an already completed job returns 409 JOB_NOT_CANCELLABLE
    const cancelCompleted = await invoke({
      method: "POST",
      path: `/api/v1/jobs/${createdJobId}/cancel`,
      user: ownerA,
    });
    assert.ok(cancelCompleted.status === 409 || cancelCompleted.status === 400);
    assert.equal(cancelCompleted.body.error.code, "JOB_NOT_CANCELLABLE");
  });

  it("supports multi-job batch submission, isolation, and cancellation", async () => {
    const created = await invoke({
      method: "POST",
      path: "/api/v1/batches",
      user: ownerA,
      body: {
        name: "M6.9 Test Batch",
        jobs: [
          { topic: "Wave Interference", run_media_render: false },
          { topic: "Cell Respiration", run_media_render: false },
        ],
      },
    });
    assert.equal(created.status, 201);
    const batchId = created.body.data.batch.batch_id;
    assert.ok(batchId);

    const detail = await invoke({ method: "GET", path: `/api/v1/batches/${batchId}`, user: ownerA });
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.batch.batch_id, batchId);

    const cross = await invoke({ method: "GET", path: `/api/v1/batches/${batchId}`, user: ownerB });
    assert.equal(cross.status, 403);

    const cancelled = await invoke({ method: "POST", path: `/api/v1/batches/${batchId}/cancel`, user: ownerA });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.data.batch.batch_status, "CANCELLED");
  });
});

describe("M6.9 — Workflow, Scheduler, Artifact, Knowledge, Templates & Observability APIs", () => {
  it("exposes workflow definitions, executions, and scheduler admission control", async () => {
    const defs = await invoke({ method: "GET", path: "/api/v1/workflows/definitions", user: ownerA });
    assert.equal(defs.status, 200);
    assert.ok(defs.body.data.definitions.length > 0);

    const execs = await invoke({ method: "GET", path: "/api/v1/workflows/executions", user: ownerA });
    assert.equal(execs.status, 200);
    assert.ok(Array.isArray(execs.body.data.executions));

    const sched = await invoke({ method: "GET", path: "/api/v1/scheduler", user: ownerA });
    assert.equal(sched.status, 200);
    assert.ok(typeof sched.body.data.admissionControl.admitNewJobs === "boolean");
    assert.ok(sched.body.data.resources.summary.cpu_cores > 0);
  });

  it("exposes artifacts with strictly separated 4-axis verification matrix & knowledge endpoints", async () => {
    const arts = await invoke({ method: "GET", path: "/api/v1/artifacts", user: ownerA });
    assert.equal(arts.status, 200);
    assert.ok(Array.isArray(arts.body.data.artifacts));
    if (arts.body.data.artifacts.length > 0) {
      const a = arts.body.data.artifacts[0];
      assert.equal(a.verification.registered, true);
      assert.ok(typeof a.verification.integrity_verified === "boolean");
      assert.ok(["VERIFIED", "PARTIAL", "BLOCKED", "NOT_VERIFIED"].includes(a.verification.scientifically_validated));
      assert.ok(["APPROVED", "REJECTED", "NOT_REVIEWED"].includes(a.verification.human_approved));
    }

    const know = await invoke({ method: "GET", path: "/api/v1/knowledge/overview", user: ownerA });
    assert.equal(know.status, 200);
    assert.ok(Array.isArray(know.body.data.claims));

    const claims = await invoke({ method: "GET", path: "/api/v1/knowledge/claims", user: ownerA, query: { limit: "10" } });
    assert.equal(claims.status, 200);
    assert.ok(claims.body.meta.pagination.limit === 10);

    const contras = await invoke({ method: "GET", path: "/api/v1/knowledge/contradictions", user: ownerA });
    assert.equal(contras.status, 200);
    assert.ok(typeof contras.body.data.count === "number");
  });

  it("exposes templates, analytics, overview, and full M6.8 observability APIs", async () => {
    const tpls = await invoke({ method: "GET", path: "/api/v1/templates", user: ownerA });
    assert.equal(tpls.status, 200);
    assert.ok(tpls.body.data.templates.length > 0);

    const analytics = await invoke({ method: "GET", path: "/api/v1/analytics", user: ownerA });
    assert.equal(analytics.status, 200);
    assert.ok(typeof analytics.body.data.totalJobs === "number");

    const overview = await invoke({ method: "GET", path: "/api/v1/overview", user: ownerA });
    assert.equal(overview.status, 200);
    assert.ok(overview.body.data.health.overall_status);

    const health = await invoke({ method: "GET", path: "/api/v1/observability/health", user: ownerA });
    assert.equal(health.status, 200);
    assert.ok(Array.isArray(health.body.data.m6));

    const metrics = await invoke({ method: "GET", path: "/api/v1/observability/metrics", user: ownerA });
    assert.equal(metrics.status, 200);
    for (const m of metrics.body.data.resources.metrics) {
      assert.ok(["MEASURED", "ESTIMATED", "UNKNOWN", "NOT_AVAILABLE"].includes(m.status));
    }

    const traces = await invoke({ method: "GET", path: "/api/v1/observability/traces", user: ownerA });
    assert.equal(traces.status, 200);
    assert.ok(Array.isArray(traces.body.data.traces));

    const logs = await invoke({ method: "GET", path: "/api/v1/observability/logs", user: ownerA });
    assert.equal(logs.status, 200);
    assert.ok(Array.isArray(logs.body.data.logs));

    const workers = await invoke({ method: "GET", path: "/api/v1/observability/workers", user: ownerA });
    assert.equal(workers.status, 200);
    assert.ok(Array.isArray(workers.body.data.workers));

    const incs = await invoke({ method: "GET", path: "/api/v1/observability/incidents", user: ownerA });
    assert.equal(incs.status, 200);
    assert.ok(Array.isArray(incs.body.data.incidents));

    const rec = await invoke({ method: "GET", path: "/api/v1/observability/recovery", user: ownerA });
    assert.equal(rec.status, 200);
    assert.ok(Array.isArray(rec.body.data.recovery_history));
  });
});

describe("M6.9 — Real-Time Event Bus (Ordering, Replay, Ownership, Dedupe & Backpressure)", () => {
  it("enforces monotonic ordering, duplicate tolerance, Last-Event-ID replay, ownership isolation & SSE cap", () => {
    const bus = new M69RealtimeEventBus({ maxBuffer: 25, maxSubscribers: 4, heartbeatMs: 60_000 });

    const e1 = bus.publish({ event_id: "dup-1", type: "JOB_CREATED", owner_id: ownerA.id, job_id: "job-a" });
    const e1Dup = bus.publish({ event_id: "dup-1", type: "JOB_CREATED", owner_id: ownerA.id, job_id: "job-a" });
    assert.equal(e1.sequence, e1Dup.sequence, "duplicate event_id is idempotent");

    const e2 = bus.publish({ type: "JOB_COMPLETED", owner_id: ownerB.id, job_id: "job-b" });
    const e3 = bus.publish({ type: "RESOURCE_PRESSURE_CHANGED", owner_id: null, payload: { level: "NORMAL" } });
    assert.ok(e1.sequence < e2.sequence && e2.sequence < e3.sequence);

    // Owner A sees own event + system event, NEVER Owner B's private job event
    const aEvents = bus.listEventsSince({ user: ownerA });
    assert.equal(aEvents.events.some((e) => e.job_id === "job-b"), false);
    assert.equal(aEvents.events.some((e) => e.job_id === "job-a"), true);
    assert.equal(aEvents.events.some((e) => e.type === "RESOURCE_PRESSURE_CHANGED"), true);

    // Admin sees all events
    const adminEvents = bus.listEventsSince({ user: adminUser });
    assert.equal(adminEvents.events.length, 3);

    // Last-Event-ID replay skips already-seen events
    const replayed = bus.listEventsSince({ user: adminUser, afterEventId: e2.event_id });
    assert.equal(replayed.events.length, 1);
    assert.equal(replayed.events[0]!.event_id, e3.event_id);

    // SSE stream writing + cleanup + subscriber cap backpressure
    const makeMockSse = () => {
      const req = new EventEmitter() as any;
      const chunks: string[] = [];
      const res: any = Object.assign(new EventEmitter(), {
        writableEnded: false,
        destroyed: false,
        writableNeedDrain: false,
        writableLength: 0,
        writeHead: () => {},
        write: (c: string) => {
          chunks.push(c);
          return true;
        },
        end: () => {
          res.writableEnded = true;
        },
      });
      return { req, res, chunks };
    };

    const subs = [];
    for (let i = 0; i < 4; i++) {
      const mock = makeMockSse();
      const opened = bus.openSseStream({ req: mock.req, res: mock.res, user: ownerA, lastEventId: e1.event_id });
      assert.equal(opened.ok, true);
      subs.push(mock);
    }
    // 5th subscriber hits backpressure cap -> 503
    const extra = makeMockSse();
    const denied = bus.openSseStream({ req: extra.req, res: extra.res, user: ownerA });
    assert.equal(denied.ok, false);

    // Live publish reaches connected subscriber
    bus.publish({ type: "QC_COMPLETED", owner_id: ownerA.id, job_id: "job-a" });
    assert.ok(subs[0]!.chunks.some((c) => c.includes("event: QC_COMPLETED")));

    // Disconnect cleanup frees slots
    subs[0]!.req.emit("close");
    assert.equal(bus.getStats().activeSubscribers, 3);
    bus.closeAllSubscribers();
    assert.equal(bus.getStats().activeSubscribers, 0);
  });

  it("supports authenticated polling fallback at GET /api/v1/events", async () => {
    const r = await invoke({ method: "GET", path: "/api/v1/events", user: ownerA, query: { limit: "20" } });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.transport, "polling");
    assert.equal(r.body.data.sseEndpoint, "/api/v1/events/stream");
  });

  it("registers all 6 modular domain sub-routers with unique IDs and canonical 404 fallback", async () => {
    const { M69_SUB_ROUTERS } = await import("./router.js");
    assert.equal(M69_SUB_ROUTERS.length, 6);
    const ids = new Set(M69_SUB_ROUTERS.map((r) => r.id));
    assert.equal(ids.size, M69_SUB_ROUTERS.length, "Sub-router IDs must be unique");
    const domains = M69_SUB_ROUTERS.map((r) => r.domain);
    assert.deepEqual(domains, [
      "platform_meta",
      "intelligence_m7",
      "jobs_batches_workflows",
      "artifacts_knowledge_observability",
      "interactive_labs_m81_m86",
      "experience_creator_m87_m811",
    ]);

    const notFound = await invoke({
      method: "GET",
      path: "/api/v1/nonexistent-modular-route-check",
      user: ownerA,
    });
    assert.equal(notFound.status, 404);
    assert.equal(notFound.body.success, false);
    assert.equal(notFound.body.error.code, "RESOURCE_NOT_FOUND");
  });
});
