/**
 * M4.3 Universal Topic-to-Video Orchestrator — Comprehensive Test Suite.
 * Covers all Phase J requirements on real SQLite + real M3 KnowledgeService + real M4.2 plugins.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { closeDb } from "../db/index.js";
import {
  M43_STAGE_DEPENDENCIES,
  M43_STAGE_ORDER,
  M43JobStore,
  M43TopicToVideoOrchestrator,
  aggregateM43Verdict,
  buildAuthoritativeTimeline,
  buildM43EducationalScript,
  buildM43Storyboard,
  buildM43VideoConcept,
  computeFileSha256,
  detectM43Domain,
  listM43DomainCapabilities,
  mapM3ClaimStatusToM43,
  normalizeTopic,
  renderSubtitlesFromTimeline,
  validateAuthoritativeTimeline,
  verifyArtifactIntegrity,
} from "./index.js";
import { ApiRouter } from "../api/routes.js";

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "m43-test-"));
const dbPath = path.join(tmpRoot, "m43_test.db");
const outDir = path.join(tmpRoot, "outputs");

after(() => {
  try {
    closeDb(dbPath);
  } catch {
    // ignore
  }
  try {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  } catch {
    // ignore
  }
});

describe("M4.3 topic normalization & domain detection", () => {
  it("normalizes whitespace and Unicode NFC", () => {
    assert.equal(normalizeTopic("   Quadratic   function   y = x² - 2x - 3  "), "Quadratic function y = x² - 2x - 3");
  });

  it("detects Mathematics, Physics, Biology via existing M4.2 DomainPlugin registry", () => {
    const math = detectM43Domain("Quadratic function y = x² - 2x - 3");
    assert.equal(math.supported, true);
    if (math.supported) {
      assert.equal(math.domainId, "mathematics");
      assert.equal(math.conceptId, "quadratic_function");
    }

    const phys = detectM43Domain("Projectile motion");
    assert.equal(phys.supported, true);
    if (phys.supported) {
      assert.equal(phys.domainId, "physics");
      assert.equal(phys.conceptId, "projectile_motion");
    }

    const bio = detectM43Domain("DNA replication");
    assert.equal(bio.supported, true);
    if (bio.supported) {
      assert.equal(bio.domainId, "biology");
      assert.equal(bio.conceptId, "dna_replication");
    }
  });

  it("returns structured unsupported result for unsupported domains and never steals", () => {
    const caps = listM43DomainCapabilities();
    assert.equal(caps.length, 10);
    assert.equal(caps.find((c) => c.domainId === "economics")?.capability, "UNSUPPORTED");
    assert.equal(caps.find((c) => c.domainId === "geography")?.capability, "UNSUPPORTED");
    assert.equal(caps.find((c) => c.domainId === "engineering")?.capability, "UNSUPPORTED");

    const unsup = detectM43Domain("Macroeconomic monetary policy inflation equilibrium");
    assert.equal(unsup.supported, false);
    if (!unsup.supported) {
      assert.ok(unsup.reason.length > 10);
      assert.ok(unsup.supportedDomains.length >= 3);
    }
  });
});

describe("M4.3 persistent job store, SHA256 integrity & versioning", () => {
  it("persists jobs in SQLite, computes SHA256, bumps versions without overwrite, and detects tampering", () => {
    const store = new M43JobStore({ dbPath, baseOutputDir: outDir });
    const job = store.createJob({
      topic: "Projectile motion",
      language: "vi",
      orientation: "vertical_9x16",
      targetDurationSec: 50,
      config: { runMediaRender: false },
    });
    assert.equal(job.status, "PENDING");
    assert.equal(Object.keys(job.stages).length, M43_STAGE_ORDER.length);

    const v1 = store.writeVersionedJsonArtifact({
      jobId: job.jobId,
      workDir: job.workDir,
      artifactId: "sample_doc",
      type: "research_report",
      producedByStage: "research_plan",
      payload: { rev: 1 },
    });
    const v2 = store.writeVersionedJsonArtifact({
      jobId: job.jobId,
      workDir: job.workDir,
      artifactId: "sample_doc",
      type: "research_report",
      producedByStage: "research_plan",
      payload: { rev: 2 },
    });
    assert.equal(v1.version, 1);
    assert.equal(v2.version, 2);
    assert.notEqual(v1.filePath, v2.filePath);
    assert.ok(fs.existsSync(v1.filePath), "v1 must not be overwritten");
    assert.equal(verifyArtifactIntegrity(v2).valid, true);
    assert.equal(computeFileSha256(v2.filePath).sha256, v2.sha256);

    // Tamper v2 on disk → integrity must fail
    fs.writeFileSync(v2.filePath, '{"rev":999}', "utf-8");
    assert.equal(verifyArtifactIntegrity(v2).valid, false);
  });
});

describe("M4.3 pipeline execution: dependency graph, parallel safety, retry, resume, cancel, unsupported", () => {
  it("executes all 16 stages in parallel_safe mode with real M3 KnowledgeService + traceability", async () => {
    const orch = new M43TopicToVideoOrchestrator({ dbPath, baseOutputDir: outDir });
    const job = orch.createJob({
      topic: "Quadratic function y = x^2 - 2x - 3",
      language: "vi",
      orientation: "vertical_9x16",
      targetDurationSec: 50,
      config: { executionMode: "parallel_safe", runMediaRender: false },
    });

    const executed: string[] = [];
    const done = await orch.runJob(job.jobId, {
      afterStage: (id) => {
        executed.push(id);
      },
    });

    assert.equal(done.status, "COMPLETED");
    assert.equal(done.domainId, "mathematics");
    assert.equal(done.conceptId, "quadratic_function");
    assert.equal(executed.length, M43_STAGE_ORDER.length);
    for (const stageId of M43_STAGE_ORDER) {
      const st = done.stages[stageId];
      assert.equal(st.status, "COMPLETED", `stage ${stageId} should be COMPLETED`);
      assert.ok(st.artifactIds.length >= 1, `stage ${stageId} must register artifact`);
      assert.ok(st.startedAt && st.endedAt);
      for (const dep of M43_STAGE_DEPENDENCIES[stageId]) {
        assert.ok(
          executed.indexOf(dep) < executed.indexOf(stageId),
          `dependency ${dep} must finish before ${stageId}`
        );
      }
    }

    // Verify traceability manifest links SOURCE → CLAIM → SCRIPT → STORYBOARD → TIMELINE
    const trArt = orch.store.getLatestArtifact(job.jobId, "traceability_manifest");
    assert.ok(trArt);
    const trace = JSON.parse(fs.readFileSync(trArt!.filePath, "utf-8"));
    assert.ok(trace.sources.length >= 1);
    assert.ok(trace.claims.length >= 3);
    assert.ok(trace.knowledgeStorePath && fs.existsSync(trace.knowledgeStorePath), "real M3 knowledge-store.json must be persisted");
    assert.ok(trace.links.every((l: { storyboardSceneId: string | null }) => Boolean(l.storyboardSceneId)));
    assert.equal(done.validationSummary.overallQcVerdict, "NOT_VERIFIED");
  });

  it("retries transient stage failure and succeeds on attempt 2", async () => {
    const orch = new M43TopicToVideoOrchestrator({ dbPath, baseOutputDir: outDir });
    const job = orch.createJob({
      topic: "Projectile motion",
      config: { executionMode: "sequential", maxRetriesPerStage: 2, runMediaRender: false },
    });

    let failOnce = true;
    const done = await orch.runJob(job.jobId, {
      beforeStage: (id) => {
        if (id === "storyboard" && failOnce) {
          failOnce = false;
          throw new Error("Simulated transient storyboard failure");
        }
      },
    });

    assert.equal(done.status, "COMPLETED");
    assert.equal(done.stages.storyboard.attempts, 2);
  });

  it("recovers from unrecoverable stage failure and resumes from last valid checkpoint without regenerating earlier artifacts", async () => {
    const orch = new M43TopicToVideoOrchestrator({ dbPath, baseOutputDir: outDir });
    const job = orch.createJob({
      topic: "DNA replication",
      config: { executionMode: "sequential", maxRetriesPerStage: 0, runMediaRender: false },
    });

    const firstRun = await orch.runJob(job.jobId, {
      beforeStage: (id) => {
        if (id === "video_rendering") throw new Error("Simulated disk full");
      },
    });
    assert.equal(firstRun.status, "FAILED");
    assert.equal(firstRun.stages.video_rendering.status, "FAILED");
    assert.equal(firstRun.stages.automated_qc.status, "SKIPPED");

    const scriptArtBefore = orch.store.getLatestArtifact(job.jobId, "script")!;
    const rerunStages: string[] = [];
    const resumed = await orch.runJob(job.jobId, {
      afterStage: (id) => {
        rerunStages.push(id);
      },
    });

    assert.equal(resumed.status, "COMPLETED");
    assert.ok(!rerunStages.includes("educational_script"), "valid checkpoint stage must not rerun");
    assert.ok(rerunStages.includes("video_rendering"));
    assert.equal(orch.store.getLatestArtifact(job.jobId, "script")!.version, scriptArtBefore.version);
  });

  it("supports cooperative cancellation and marks remaining stages CANCELLED", async () => {
    const orch = new M43TopicToVideoOrchestrator({ dbPath, baseOutputDir: outDir });
    const job = orch.createJob({
      topic: "Projectile motion",
      config: { executionMode: "sequential", runMediaRender: false },
    });

    const cancelled = await orch.runJob(job.jobId, {
      afterStage: (id) => {
        if (id === "domain_detection") {
          orch.cancelJob(job.jobId);
        }
      },
    });

    assert.equal(cancelled.status, "CANCELLED");
    assert.equal(cancelled.stages.domain_detection.status, "COMPLETED");
    assert.equal(cancelled.stages.video_rendering.status, "CANCELLED");
  });

  it("handles unsupported topics honestly without fabricating artifacts", async () => {
    const orch = new M43TopicToVideoOrchestrator({ dbPath, baseOutputDir: outDir });
    const job = orch.createJob({
      topic: "Macroeconomic supply and demand curves",
      config: { runMediaRender: false },
    });
    const done = await orch.runJob(job.jobId);
    assert.equal(done.status, "UNSUPPORTED");
    assert.equal(done.stages.video_rendering.status, "SKIPPED");
    assert.equal(done.finalVideo, null);
  });
});

describe("M4.3 timeline consistency, subtitle bounds, scientific honesty & QC aggregation", () => {
  it("enforces contiguous scenes and subtitle cues within video duration", () => {
    const det = detectM43Domain("Quadratic function y = x^2 - 2x - 3");
    assert.equal(det.supported, true);
    if (!det.supported) return;
    const model = det.plugin.buildModel({ conceptId: det.conceptId });
    const states = det.plugin.generateStates(model, { stepCount: 16 });
    const frames = det.plugin.buildVisualization(model, states);
    const domTl = det.plugin.buildTimeline(model, frames, 52);
    const concept = buildM43VideoConcept({
      topic: "Quadratic",
      domainId: det.domainId,
      conceptId: det.conceptId,
      model,
      language: "vi",
      targetAudience: "general",
      targetDurationSec: 52,
    });
    const script = buildM43EducationalScript({ jobId: "t1", concept, model, claims: [] });
    const sb = buildM43Storyboard({
      jobId: "t1",
      script,
      aspectRatio: "9:16",
      domainId: det.domainId,
      conceptId: det.conceptId,
    });
    const tl = buildAuthoritativeTimeline({
      jobId: "t1",
      language: "vi",
      fps: 30,
      script,
      storyboard: sb,
      domainTimeline: domTl,
      actualDurationSec: 52,
    });
    const val = validateAuthoritativeTimeline(tl);
    assert.equal(val.ok, true, val.errors.join("; "));
    const { srt, ass } = renderSubtitlesFromTimeline(tl);
    assert.match(srt, /-->/);
    assert.match(ass, /PlayResX: 1080/);

    // Mutate cue past duration → validator MUST fail
    const bad = structuredClone(tl);
    bad.subtitles[bad.subtitles.length - 1]!.endSec = 60;
    assert.equal(validateAuthoritativeTimeline(bad).ok, false);
  });

  it("never maps missing evidence to VERIFIED and keeps human NOT_VERIFIED visible in QC verdict", () => {
    assert.equal(mapM3ClaimStatusToM43("SUPPORTED", false), "UNVERIFIED");
    assert.equal(mapM3ClaimStatusToM43("REFUTED", true), "CONTRADICTED");
    assert.equal(mapM3ClaimStatusToM43("CONTESTED", true), "DISPUTED");

    const overall = aggregateM43Verdict([
      { id: "video_resolution", category: "video", status: "PASS", detail: "1080x1920", automated: true },
      { id: "human_voice_quality", category: "human", status: "NOT_VERIFIED", detail: "pending", automated: false },
    ]);
    assert.equal(overall, "NOT_VERIFIED");
  });
});

describe("M4.3 HTTP API routing & AuthZ smoke", () => {
  it("handles /api/m43/domains and /api/m43/jobs create/inspect/cancel through ApiRouter", async () => {
    const router = new ApiRouter(dbPath);
    const call = async (method: string, routePath: string, body?: Record<string, unknown>) => {
      let status = 200;
      let payload: unknown = null;
      await router.handle(
        { method, path: routePath, body: body || {}, query: {} },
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
      return { status, payload: payload as Record<string, unknown> };
    };

    const domRes = await call("GET", "/api/m43/domains");
    assert.equal(domRes.status, 200);
    assert.ok(Array.isArray(domRes.payload.domains));

    const badCreate = await call("POST", "/api/m43/jobs", { topic: "" });
    assert.equal(badCreate.status, 400);

    const created = await call("POST", "/api/m43/jobs", {
      topic: "Projectile motion",
      targetDurationSec: 50,
      runMediaRender: false,
    });
    assert.equal(created.status, 201);
    const jobId = String(created.payload.jobId);

    const fetched = await call("GET", `/api/m43/jobs/${jobId}`);
    assert.equal(fetched.status, 200);
    assert.equal(fetched.payload.jobId, jobId);

    const cancelled = await call("POST", `/api/m43/jobs/${jobId}/cancel`);
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.payload.status, "CANCELLED");
  });
});
