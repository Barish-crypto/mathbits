import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { M87ExperienceComposerEngine } from "../m87/index.js";
import { buildSceneMotionGraphics } from "../m89/motionGraphics.js";
import { M811AutonomousCreatorService } from "./autonomousCreator.js";
import type { M811AutonomousJob } from "./types.js";

/**
 * Regression cho luồng tạo tay M8.11 (Abigail nhấn nút CREATE trong
 * dashboard): fallback lavfi phải nhận hook/board của DesignPlan, job
 * không kẹt active khi handler lỗi, restart giữ lock clarification và
 * store hỏng không bị nuốt im lặng.
 */

function tmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function seedJob(overrides: Partial<M811AutonomousJob>): M811AutonomousJob {
  const now = new Date().toISOString();
  return {
    schemaVersion: "m8.11-autonomous-creator.v1",
    jobId: "m811_job_seed_1",
    tenantId: "tenant-manual",
    ownerId: "tenant-manual",
    state: "AWAITING_CLARIFICATION",
    outcome: null,
    stateHistory: [],
    warnings: [],
    topicSelection: null,
    research: null,
    clarification: {
      status: "pending",
      question: "Bạn muốn góc nào?",
      originalTopic: "dãy số",
      answer: null,
      answeredAt: null,
      clarifiedTopic: null,
      resumeCount: 0,
      askedAt: now,
    },
    designPlan: null,
    designPlanValidation: null,
    m810JobId: null,
    experienceId: null,
    versionId: null,
    skillRouting: [],
    modelsExecuted: [],
    sceneCount: 0,
    audioSubtitleStatus: {
      audioMode: "music_only",
      requestedAudioMode: "music_only",
      voiceUsed: false,
      musicTrackTitle: null,
      musicProvider: null,
      narrationTracks: 0,
      subtitleCues: 0,
      status: "NOT_GENERATED",
    },
    quality: null,
    artifacts: [],
    performance: null,
    error: null,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    ...overrides,
  } as M811AutonomousJob;
}

describe("M8.11 manual CREATE flow regressions", () => {
  it("lavfi fallback renders plan hook verbatim on scene 0 and board lines as panel", async () => {
    const composer = new M87ExperienceComposerEngine();
    const exp = await composer.composeFromTopic({ topic: "Counting Sort" });
    const hook = "Xếp số mà không so sánh?";
    const { renderedTexts } = buildSceneMotionGraphics({
      experience: exp,
      scene: exp.scenes[0]!,
      sceneIndex: 0,
      totalScenes: exp.scenes.length,
      sceneDurationSec: 3,
      sceneStartOffsetSec: 0,
      totalDurationSec: 9,
      width: 1080,
      height: 1920,
      fps: 30,
      metrics: [["LEVEL", "CORE"]],
      hookText: hook,
      boardLines: ["3 1 4 1 5 2 4", "2 1 1 2 1"],
      visualLabels: ["đếm tần suất"],
    });
    assert.ok(
      renderedTexts.some((t) => t.includes(hook)),
      `hook nguyên văn phải có trong renderedTexts: ${renderedTexts.join(" / ")}`
    );
    assert.ok(renderedTexts.some((t) => t.includes("3 1 4 1 5 2 4")), "board line 1 thiếu");
    assert.ok(renderedTexts.some((t) => t.includes("2 1 1 2 1")), "board line 2 thiếu");
    assert.ok(renderedTexts.some((t) => t.includes("đếm tần suất")), "visual label thiếu");
  });

  it("lifecycle guard forces FAILED with visible error instead of rejecting/stuck active", async () => {
    const dir = tmpDir("m811-guard-");
    const svc = new M811AutonomousCreatorService({ storeDir: dir });
    const job = seedJob({ state: "RENDERING", clarification: null });
    const anySvc = svc as unknown as {
      executeJobLifecycle: () => Promise<never>;
      runLifecycleGuarded: (
        j: M811AutonomousJob,
        o: Record<string, unknown>
      ) => Promise<M811AutonomousJob>;
    };
    anySvc.executeJobLifecycle = async () => {
      throw new Error("persistStore: ENOSPC no space left on device");
    };
    const result = await anySvc.runLifecycleGuarded(job, {
      tenantId: job.tenantId,
      ownerId: job.ownerId,
    });
    assert.equal(result.state, "FAILED");
    assert.equal(result.outcome, "failed");
    assert.equal(result.error?.code, "LIFECYCLE_UNHANDLED");
    assert.match(result.error?.message || "", /ENOSPC/);
    assert.equal(result.stateHistory.at(-1)?.to, "FAILED");
  });

  it("restart restores tenant lock for AWAITING_CLARIFICATION job", async () => {
    const dir = tmpDir("m811-clarify-lock-");
    fs.writeFileSync(
      path.join(dir, "m811_jobs.json"),
      JSON.stringify([seedJob({})], null, 2),
      "utf8"
    );
    const svc = new M811AutonomousCreatorService({ storeDir: dir });
    const status = svc.getStatus("tenant-manual");
    assert.equal(status.activeJob?.jobId, "m811_job_seed_1");
    // CREATE mới phải dedup về job đang chờ, không chạy song song.
    const created = await svc.triggerAutonomousCreate({
      tenantId: "tenant-manual",
      ownerId: "tenant-manual",
      async: true,
      produceVideo: false,
    });
    assert.equal(created.deduplicated, true);
    assert.equal(created.job.jobId, "m811_job_seed_1");
  });

  it("corrupt job store is preserved aside and service still starts", () => {
    const dir = tmpDir("m811-corrupt-");
    fs.writeFileSync(path.join(dir, "m811_jobs.json"), "{not json", "utf8");
    const svc = new M811AutonomousCreatorService({ storeDir: dir });
    assert.equal(svc.getStatus("tenant-manual").activeJob, null);
    const preserved = fs
      .readdirSync(dir)
      .filter((f) => f.startsWith("m811_jobs.json.corrupt-"));
    assert.equal(preserved.length, 1, `file hỏng phải được giữ lại: ${fs.readdirSync(dir)}`);
  });
});
