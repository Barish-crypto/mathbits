import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { closeDb, getDb } from "../db/index.js";
import { ApiRouter, type ApiRequest, type ApiResponse } from "./routes.js";

const TEST_DB = path.resolve("C:/Project/video/server/data/m8_api_test.db");

function mockResponse() {
  let statusCode = 200;
  let payload: unknown;
  let filePath: string | undefined;
  const res: ApiResponse = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: unknown) {
      payload = data;
    },
    sendFile(path: string) {
      statusCode = 200;
      filePath = path;
      payload = { streamed: path };
    },
  };
  return {
    res,
    get statusCode() {
      return statusCode;
    },
    get payload() {
      return payload;
    },
    get filePath() {
      return filePath;
    },
  };
}

async function call(router: ApiRouter, req: ApiRequest) {
  const out = mockResponse();
  await router.handle(req, out.res);
  return out;
}

describe("ApiRouter", () => {
  let router: ApiRouter;
  let previousDbPath: string | undefined;

  before(() => {
    previousDbPath = process.env.DATABASE_PATH;
    process.env.DATABASE_PATH = TEST_DB;
    closeDb();
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
    const db = getDb(TEST_DB);
    db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(
      "user-1",
      "demo@example.com",
      "Demo"
    );
    router = new ApiRouter(TEST_DB);
  });

  after(() => {
    closeDb(TEST_DB);
    if (previousDbPath === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = previousDbPath;
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
  });

  it("GET /health returns healthy status with version stamp", async () => {
    const out = await call(router, { method: "GET", path: "/health" });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      status: string;
      database: string;
      version: string;
      commit: string | null;
      commitShort: string | null;
      branch: string | null;
      startedAt: string;
      build: { version: string; commit: string | null };
    };
    assert.equal(body.database, "ok");
    assert.equal(body.status, "healthy");
    assert.ok(typeof body.version === "string" && body.version.length > 0);
    assert.ok(body.commitShort == null || /^[0-9a-f]{7}$/i.test(body.commitShort));
    assert.ok(typeof body.startedAt === "string");
    assert.equal(body.build.version, body.version);
  });

  it("GET /api/ops/resources returns real host readings (no fake gauges)", async () => {
    const out = await call(router, { method: "GET", path: "/api/ops/resources" });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      freemem: number;
      totalmem: number;
      rss: number;
      diskFreeBytes: number | null;
      diskFreeMb: number | null;
      uptime: number;
      node: string;
      gpuClaim: string;
      preflightEnabled: boolean;
      thresholds: { minFreeDiskMb: number; maxRssMb: number; memoryFailClosed: boolean };
    };
    assert.ok(Number.isFinite(body.freemem) && body.freemem >= 0);
    assert.ok(Number.isFinite(body.totalmem) && body.totalmem > 0);
    assert.ok(Number.isFinite(body.rss) && body.rss > 0);
    assert.ok(Number.isFinite(body.uptime) && body.uptime >= 0);
    assert.match(body.node, /^v\d+/);
    assert.ok(body.gpuClaim === "unproven" || body.gpuClaim === "cpu-only");
    assert.equal(typeof body.preflightEnabled, "boolean");
    assert.ok(body.thresholds.minFreeDiskMb >= 1);
    if (body.diskFreeMb != null) {
      assert.ok(Number.isFinite(body.diskFreeMb) && body.diskFreeMb >= 0);
    }
  });

  it("GET /api/stats counts free-pipeline statuses (not idle created)", async () => {
    const db = getDb(TEST_DB);
    db.prepare(
      `INSERT INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)`
    ).run("job-stats-gen", "user-1", "stats-gen", "generating_video", "faceless", "vi");
    db.prepare(
      `INSERT INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)`
    ).run("job-stats-assets", "user-1", "stats-assets", "generating_assets", "faceless", "vi");
    db.prepare(
      `INSERT INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)`
    ).run("job-stats-qa", "user-1", "stats-qa", "qa_failed", "faceless", "vi");
    db.prepare(
      `INSERT INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)`
    ).run("job-stats-created", "user-1", "stats-created", "created", "faceless", "vi");

    const out = await call(router, { method: "GET", path: "/api/stats" });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      totalVideos: number;
      inProgress: number;
      completed: number;
      failed: number;
    };
    assert.ok(body.inProgress >= 2, "generating_video + generating_assets should count as inProgress");
    assert.ok(body.failed >= 1, "qa_failed should count as failed");
    // Idle created drafts must not inflate inProgress
    const createdOnly = (
      db
        .prepare(`SELECT COUNT(*) AS c FROM video_jobs WHERE status = 'created'`)
        .get() as { c: number }
    ).c;
    assert.ok(createdOnly >= 1);
    assert.ok(body.inProgress < body.totalVideos);
  });

  it("POST /api/jobs creates a job", async () => {
    const out = await call(router, {
      method: "POST",
      path: "/api/jobs",
      body: {
        topic: "API integration topic",
        mode: "faceless",
        language: "en",
        durationTarget: 45,
      },
    });
    assert.equal(out.statusCode, 201);
    const body = out.payload as {
      jobId: string;
      status: string;
      durationTarget: number | null;
    };
    assert.ok(body.jobId.startsWith("job-"));
    assert.equal(body.status, "created");
    assert.equal(body.durationTarget, 45);

    const found = await call(router, { method: "GET", path: `/api/jobs/${body.jobId}` });
    assert.equal(found.statusCode, 200);
    assert.equal((found.payload as { duration_target: number }).duration_target, 45);
  });

  it("GET /api/jobs lists created jobs (paginated)", async () => {
    const out = await call(router, { method: "GET", path: "/api/jobs" });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      items: Array<{ topic: string }>;
      limit: number;
      total: number;
      returned: number;
      hasMore: boolean;
    };
    assert.ok(Array.isArray(body.items));
    assert.ok(body.limit >= 1);
    assert.ok(body.items.some((j) => j.topic === "API integration topic"));
  });

  it("POST /api/jobs rejects invalid body", async () => {
    const out = await call(router, {
      method: "POST",
      path: "/api/jobs",
      body: { mode: "faceless" },
    });
    assert.equal(out.statusCode, 400);
    const body = out.payload as { error: string };
    assert.match(body.error, /topic/);
  });

  it("GET /api/jobs/:id returns job or 404", async () => {
    const created = await call(router, {
      method: "POST",
      path: "/api/jobs",
      body: { topic: "lookup-me", mode: "cinematic", language: "vi" },
    });
    const jobId = (created.payload as { jobId: string }).jobId;
    const found = await call(router, { method: "GET", path: `/api/jobs/${jobId}` });
    assert.equal(found.statusCode, 200);
    assert.equal((found.payload as { topic: string }).topic, "lookup-me");

    const missing = await call(router, { method: "GET", path: "/api/jobs/does-not-exist" });
    assert.equal(missing.statusCode, 404);
  });

  it("GET /api/jobs/:id nulls non-finite production qualityScore", async () => {
    const created = await call(router, {
      method: "POST",
      path: "/api/jobs",
      body: { topic: "qa-score-nan", mode: "faceless", language: "en" },
    });
    const jobId = (created.payload as { jobId: string }).jobId;
    const userId = (created.payload as { userId: string }).userId;
    const db = getDb(TEST_DB);
    db.prepare(
      `INSERT INTO workflows (id, video_job_id, current_stage, state_json) VALUES (?, ?, ?, ?)`
    ).run(
      `wf-${jobId}`,
      jobId,
      "qa",
      JSON.stringify({
        completedStages: ["qa"],
        data: { qa: { qualityScore: Number.POSITIVE_INFINITY }, outputPath: null },
      })
    );
    void userId;
    const found = await call(router, { method: "GET", path: `/api/jobs/${jobId}` });
    assert.equal(found.statusCode, 200);
    const body = found.payload as { production?: { qualityScore: number | null } };
    assert.equal(body.production?.qualityScore, null);
  });

  it("GET /api/render-jobs returns paginated items", async () => {
    const out = await call(router, { method: "GET", path: "/api/render-jobs" });
    assert.equal(out.statusCode, 200);
    const body = out.payload as { items: unknown[]; total: number; limit: number };
    assert.ok(Array.isArray(body.items));
    assert.ok(typeof body.total === "number");
  });

  it("GET /api/ops/perf returns probed hardware + concurrency plan", async () => {
    const prev = process.env.M17_SKIP_GPU_PROBE;
    process.env.M17_SKIP_GPU_PROBE = "1";
    try {
      const out = await call(router, { method: "GET", path: "/api/ops/perf" });
      assert.equal(out.statusCode, 200);
      const body = out.payload as {
        hardware: { logicalCpus: number; totalMemGb: number; cpuModel: string };
        concurrency: { render: number; scene: number; produce: number; preferNvenc: boolean };
        renderQueue: { active: number; queued: number; concurrency: number };
        note: string;
      };
      assert.ok(body.hardware.logicalCpus >= 1);
      assert.ok(body.hardware.totalMemGb > 0);
      assert.ok(body.concurrency.render >= 1);
      assert.ok(body.renderQueue.concurrency >= 1);
      assert.match(body.note, /queued≠completed|queued/);
    } finally {
      if (prev === undefined) delete process.env.M17_SKIP_GPU_PROBE;
      else process.env.M17_SKIP_GPU_PROBE = prev;
    }
  });

  it("GET /api/render-jobs coerces non-finite progress", async () => {
    const created = await call(router, {
      method: "POST",
      path: "/api/jobs",
      body: { topic: "render-progress-nan", mode: "faceless", language: "en" },
    });
    const jobId = (created.payload as { jobId: string }).jobId;
    const db = getDb(TEST_DB);
    db.prepare(
      `INSERT INTO render_jobs (id, video_job_id, status, progress) VALUES (?, ?, ?, ?)`
    ).run(`rj-${jobId}`, jobId, "queued", Number.POSITIVE_INFINITY);
    const out = await call(router, { method: "GET", path: "/api/render-jobs" });
    assert.equal(out.statusCode, 200);
    const body = out.payload as { items: Array<{ id: string; progress: number }> };
    assert.ok(Array.isArray(body.items));
    const row = body.items.find((r) => r.id === `rj-${jobId}`);
    assert.ok(row);
    assert.equal(row!.progress, 0);
  });

  it("GET /api/qa-runs and /api/publishing-jobs return arrays", async () => {
    const qa = await call(router, { method: "GET", path: "/api/qa-runs" });
    const pub = await call(router, { method: "GET", path: "/api/publishing-jobs" });
    assert.equal(qa.statusCode, 200);
    assert.equal(pub.statusCode, 200);
    assert.ok(Array.isArray(qa.payload));
    assert.ok(Array.isArray(pub.payload));
  });

  it("GET /api/jobs list nulls non-finite duration_target", async () => {
    const created = await call(router, {
      method: "POST",
      path: "/api/jobs",
      body: { topic: "dur-target-nan", mode: "faceless", language: "en" },
    });
    const jobId = (created.payload as { jobId: string }).jobId;
    const db = getDb(TEST_DB);
    db.prepare(`UPDATE video_jobs SET duration_target = ? WHERE id = ?`).run(
      Number.POSITIVE_INFINITY,
      jobId
    );
    const out = await call(router, { method: "GET", path: "/api/jobs" });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      items: Array<{ id: string; duration_target: number | null }>;
    };
    assert.ok(Array.isArray(body.items));
    const row = body.items.find((r) => r.id === jobId);
    assert.ok(row);
    assert.equal(row!.duration_target, null);
  });

  it("GET /api/qa-runs nulls non-finite overall_score", async () => {
    const created = await call(router, {
      method: "POST",
      path: "/api/jobs",
      body: { topic: "qa-overall-nan", mode: "faceless", language: "en" },
    });
    const jobId = (created.payload as { jobId: string }).jobId;
    const db = getDb(TEST_DB);
    db.prepare(
      `INSERT INTO qa_runs (id, video_job_id, status, overall_score) VALUES (?, ?, ?, ?)`
    ).run(`qa-${jobId}`, jobId, "failed", Number.NaN);
    const out = await call(router, { method: "GET", path: "/api/qa-runs" });
    assert.equal(out.statusCode, 200);
    const rows = out.payload as Array<{ id: string; overall_score: number | null }>;
    const row = rows.find((r) => r.id === `qa-${jobId}`);
    assert.ok(row);
    assert.equal(row!.overall_score, null);
  });

  it("GET /api/analytics/recommendations returns evidence-based RECOMMEND objects", async () => {
    const out = await call(router, {
      method: "GET",
      path: "/api/analytics/recommendations",
      query: { videoJobId: "job-x" },
    });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      recommendations: Array<{ kind?: string; message: string; evidence?: string[] }>;
    };
    assert.ok(Array.isArray(body.recommendations));
    assert.ok(body.recommendations.length > 0);
    for (const r of body.recommendations) {
      assert.equal(r.kind, "RECOMMEND");
      assert.ok(Array.isArray(r.evidence) && r.evidence!.length > 0);
      assert.ok(!/increase retention by 15%/i.test(r.message));
    }
  });

  it("GET /api/analysis/status returns M15.3.2 calibrated engine", async () => {
    const out = await call(router, { method: "GET", path: "/api/analysis/status" });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      milestone: string;
      features: {
        recommendOnly?: boolean;
        performanceNotConnected?: boolean;
        noVanityDefaults?: boolean;
        forceReanalyze?: boolean;
        historyTenantScoped?: boolean;
        qualityStatusSeparateFromJob?: boolean;
      };
      liveVsMock: { performancePlatformApis?: string };
    };
    assert.ok(body.milestone === "M15.3.2" || body.milestone === "M15.3.1" || body.milestone === "M15.3");
    assert.equal(body.features.recommendOnly, true);
    assert.equal(body.features.performanceNotConnected, true);
    assert.equal(body.features.noVanityDefaults, true);
    assert.equal(body.features.forceReanalyze, true);
    assert.equal(body.features.historyTenantScoped, true);
    assert.equal(body.features.qualityStatusSeparateFromJob, true);
    assert.equal(body.liveVsMock.performancePlatformApis, "NOT_CONNECTED");
  });


  it("GET /api/visual/status returns providers and score gate", async () => {
    const out = await call(router, { method: "GET", path: "/api/visual/status" });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      visualScorePass: number;
      solidColorIsDefault: boolean;
      providers: Record<string, { configured: boolean }>;
      features: { kenBurns: boolean };
    };
    assert.ok(body.visualScorePass >= 50);
    assert.equal(body.solidColorIsDefault, false);
    assert.ok(body.providers.local_svg?.configured);
    assert.equal(body.features.kenBurns, true);
  });

  it("GET /api/audio/status returns providers and score gate", async () => {
    const out = await call(router, { method: "GET", path: "/api/audio/status" });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      audioScorePass: number;
      features: { ducking: boolean; loudnorm: boolean; epidemicMusic?: boolean };
      providers: Record<
        string,
        { blockedUnderFreeOnly?: boolean; configured?: boolean; role?: string }
      >;
    };
    assert.ok(body.audioScorePass >= 50);
    assert.equal(body.features.ducking, true);
    assert.equal(body.features.loudnorm, true);
    assert.equal(body.providers.elevenlabs?.blockedUnderFreeOnly, true);
    assert.ok(body.providers.epidemic_sound);
    assert.equal(typeof body.providers.epidemic_sound.configured, "boolean");
    assert.match(String(body.providers.epidemic_sound.role || ""), /BGM|MCP/i);
  });

  it("POST /api/audio/plan returns voice plan", async () => {
    const out = await call(router, {
      method: "POST",
      path: "/api/audio/plan",
      body: {
        topic: "WASM tips",
        script: "Ba mẹo dùng WebAssembly hiệu quả.",
        language: "vi",
        category: "tech_explainer",
      },
    });
    assert.equal(out.statusCode, 200);
    const body = out.payload as { plan: { voiceId: string; ttsText: string } };
    assert.ok(body.plan.voiceId);
    assert.ok(body.plan.ttsText.length > 0);
  });

  it("POST /api/visual/plan returns scene plans", async () => {
    const out = await call(router, {
      method: "POST",
      path: "/api/visual/plan",
      body: { topic: "Rust ownership", language: "en" },
    });
    assert.equal(out.statusCode, 200);
    const body = out.payload as { plans: Array<{ motion: string; rejectSolidAsPrimary: boolean }> };
    assert.ok(Array.isArray(body.plans));
    assert.ok(body.plans.length >= 3);
    assert.ok(body.plans[0].motion);
    assert.equal(body.plans[0].rejectSolidAsPrimary, true);
  });

  it("GET /api/content/status returns gate and safety flags", async () => {
    const out = await call(router, { method: "GET", path: "/api/content/status" });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      contentScorePass: number;
      features: { multiScriptAbc: boolean; noFabricatedTrends: boolean; scoresNotViewPredictors: boolean };
      disclaimer: string;
      history?: Array<{ overall?: number }>;
    };
    assert.ok(body.contentScorePass >= 50);
    assert.equal(body.features.multiScriptAbc, true);
    assert.equal(body.features.noFabricatedTrends, true);
    assert.equal(body.features.scoresNotViewPredictors, true);
    assert.match(body.disclaimer, /do not predict TikTok views/i);
  });

  it("GET /api/content/status omits non-finite history overall", async () => {
    const dir = path.resolve(process.cwd(), "outputs", "free", "overnight-nan-overall");
    fs.mkdirSync(dir, { recursive: true });
    const reportPath = path.join(dir, "content_report.json");
    fs.writeFileSync(
      reportPath,
      JSON.stringify({
        jobId: "overnight-nan-overall",
        selectedTopic: { title: "t" },
        contentPassed: false,
        scores: { overall: Number.POSITIVE_INFINITY },
      })
    );
    try {
      const out = await call(router, { method: "GET", path: "/api/content/status" });
      assert.equal(out.statusCode, 200);
      const body = out.payload as { history?: Array<{ jobId?: string; overall?: number }> };
      const row = (body.history || []).find((h) => h.jobId === "overnight-nan-overall");
      assert.ok(row, "history should include planted job");
      assert.equal(row!.overall, undefined);
    } finally {
      try {
        fs.unlinkSync(reportPath);
        fs.rmdirSync(dir);
      } catch {
        /* ignore */
      }
    }
  });

  it("POST /api/content/plan returns scripts hooks and scores", async () => {
    const out = await call(router, {
      method: "POST",
      path: "/api/content/plan",
      body: {
        topic: "HTTP caching basics",
        language: "en",
        category: "technology",
        durationSec: 20,
      },
    });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      durationTargetSec: number;
      report: {
        scripts: unknown[];
        selectedScript: { style: string };
        hooks: unknown[];
        scores: { overall: number; disclaimer: string };
        contentPassed: boolean;
      };
    };
    assert.equal(body.durationTargetSec, 20);
    assert.equal(body.report.scripts.length, 3);
    assert.ok(body.report.selectedScript.style);
    assert.ok(body.report.hooks.length >= 2);
    assert.ok(typeof body.report.scores.overall === "number");
    assert.match(body.report.scores.disclaimer, /do not predict/i);
  });

  it("POST /api/content/plan clamps duration aliases to 15–120", async () => {
    const out = await call(router, {
      method: "POST",
      path: "/api/content/plan",
      body: {
        topic: "duration alias clamp",
        language: "en",
        durationTarget: 999,
      },
    });
    assert.equal(out.statusCode, 200);
    const body = out.payload as { durationTargetSec: number; report: { scripts: unknown[] } };
    assert.equal(body.durationTargetSec, 120);
    assert.equal(body.report.scripts.length, 3);
  });

  it("GET /api/settings/providers and budgets return arrays", async () => {
    const providers = await call(router, { method: "GET", path: "/api/settings/providers" });
    const budgets = await call(router, { method: "GET", path: "/api/settings/budgets" });
    assert.equal(providers.statusCode, 200);
    assert.equal(budgets.statusCode, 200);
    assert.ok(Array.isArray(providers.payload));
    assert.ok(Array.isArray(budgets.payload));
  });

  it("GET /api/brands lists MathBits pack", async () => {
    const out = await call(router, { method: "GET", path: "/api/brands" });
    assert.equal(out.statusCode, 200);
    const body = out.payload as { brands: Array<{ id: string; displayName: string }> };
    assert.ok(body.brands.some((b) => b.id === "xam-nhung-co-tam" && b.displayName === "MathBits"));
  });

  it("GET /api/brands/:id returns niches hooks templates", async () => {
    const out = await call(router, {
      method: "GET",
      path: "/api/brands/xam-nhung-co-tam",
    });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      brand: {
        niches: unknown[];
        hooks: unknown[];
        scriptTemplates: unknown[];
        tagline: string;
        displayName: string;
      };
    };
    assert.ok(body.brand.niches.length >= 4);
    assert.ok(body.brand.hooks.length >= 4);
    assert.ok(body.brand.scriptTemplates.length >= 3);
    assert.equal(body.brand.displayName, "MathBits");
    assert.match(body.brand.tagline, /thuật toán|20–25|20-25|giây/i);
  });

  it("PUT /api/settings/brand persists preference", async () => {
    const put = await call(router, {
      method: "PUT",
      path: "/api/settings/brand",
      body: {
        brandId: "xam-nhung-co-tam",
        nicheId: "sorting",
        hookStyle: "doi_lap",
        scriptTemplateId: "xam-lat-tip",
      },
    });
    assert.equal(put.statusCode, 200);
    const saved = put.payload as {
      preference: { nicheId: string; hookStyle: string; scriptTemplateId: string };
    };
    assert.equal(saved.preference.nicheId, "sorting");
    assert.equal(saved.preference.hookStyle, "doi_lap");

    const get = await call(router, { method: "GET", path: "/api/settings/brand" });
    assert.equal(get.statusCode, 200);
    const body = get.payload as {
      preference: { brandId: string; nicheId: string };
      brand: { id: string } | null;
    };
    assert.equal(body.preference.brandId, "xam-nhung-co-tam");
    assert.equal(body.preference.nicheId, "sorting");
    assert.equal(body.brand?.id, "xam-nhung-co-tam");
  });

  it("POST /api/content/plan with brandId stays preview-only", async () => {
    const out = await call(router, {
      method: "POST",
      path: "/api/content/plan",
      body: {
        brandId: "xam-nhung-co-tam",
        nicheId: "sorting",
        hookStyle: "xam_mo",
        scriptTemplateId: "xam-lat-tip",
        language: "vi",
        durationTargetSec: 22,
      },
    });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      brandId: string;
      topic: string;
      note: string;
      report: { scripts: unknown[]; contentPassed: boolean };
    };
    assert.equal(body.brandId, "xam-nhung-co-tam");
    assert.ok(body.topic.length > 5);
    assert.match(body.note, /no video render/i);
    assert.equal(body.report.scripts.length, 3);
  });

  it("GET /api/stats/providers aliases provider status board", async () => {
    const out = await call(router, { method: "GET", path: "/api/stats/providers" });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      costMode: string;
      daily: { remaining: number; inFlight?: number };
      providers: unknown[];
    };
    assert.ok(body.costMode);
    assert.ok(Array.isArray(body.providers));
    assert.ok(typeof body.daily.remaining === "number");
    assert.ok(typeof body.daily.inFlight === "number");
  });

  it("GET /api/providers/catalog returns cost-mode filtered catalog", async () => {
    const out = await call(router, { method: "GET", path: "/api/providers/catalog" });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      costMode: string;
      providers: Array<{ id: string; allowedUnderCostMode?: boolean }>;
    };
    assert.ok(body.costMode);
    assert.ok(Array.isArray(body.providers));
    assert.ok(body.providers.some((p) => p.id === "pixabay"));
    assert.ok(body.providers.every((p) => typeof p.allowedUnderCostMode === "boolean"));
  });

  it("POST /api/scheduler/daily/resume coerces NaN extendBy to 0", async () => {
    const out = await call(router, {
      method: "POST",
      path: "/api/scheduler/daily/resume",
      body: { extendBy: "nope" },
    });
    assert.equal(out.statusCode, 200);
    const body = out.payload as { extendedBy: number; plan: Record<string, unknown> };
    assert.equal(body.extendedBy, 0);
    assert.ok(body.plan && typeof body.plan === "object");
  });

  it("POST /api/analysis/performance/import rejects NaN manual views", async () => {
    const out = await call(router, {
      method: "POST",
      path: "/api/analysis/performance/import",
      body: { views: "nope" },
    });
    assert.equal(out.statusCode, 400);
    const body = out.payload as { metrics?: { status?: string }; error?: string };
    assert.equal(body.metrics?.status || "NOT_CONNECTED", "NOT_CONNECTED");
    assert.equal(JSON.stringify(body).includes("NaN"), false);
  });

  it("unknown route returns 404", async () => {
    const out = await call(router, { method: "GET", path: "/api/unknown" });
    assert.equal(out.statusCode, 404);
  });

  it("registers all 7 modular legacy API sub-routers with unique IDs", async () => {
    const { LEGACY_API_SUB_ROUTERS } = await import("./routes.js");
    assert.equal(LEGACY_API_SUB_ROUTERS.length, 7);
    const ids = new Set(LEGACY_API_SUB_ROUTERS.map((r) => r.id));
    assert.equal(ids.size, 7, "Legacy API sub-router IDs must be unique");
    assert.deepEqual(
      LEGACY_API_SUB_ROUTERS.map((r) => r.domain),
      [
        "core_ops_auth_jobs_publishing",
        "m43_m45_m5_pipelines",
        "m6_control_plane_create_observability",
        "free_produce_brands_visual_audio_content",
        "knowledge_research_graph_teacher_prompts_analysis",
        "virtual_studio_qa_creative_strategy_continuity_cinematic_learning",
        "autonomous_studio_creator_distribution_bi_autopilot",
      ]
    );
  });
});
