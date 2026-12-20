/**
 * Vòng 4 phần A — SAVING timeout: job thật render xong, QA 91, repair
 * vòng 1 rồi FAILED "stage timeout after 1200000ms at SAVING", video
 * trên đĩa nhưng dashboard không hiện. Các test này khóa:
 *  - bước phụ SAVING (knowledge/growth/...) chậm/lỗi → COMPLETED + warning
 *  - artifact/post_ready lộ ra trước bước phụ
 *  - stage timeout bắn trong SAVING sau QA → COMPLETED cứu hộ
 *  - job cũ FAILED sau render → video được gắn lại artifact + warning
 *  - ngân sách timeout theo stage (SAVING ngắn, RENDERING dài)
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { M810UniversalExperienceCreator } from "../m810/index.js";
import {
  M811AutonomousCreatorService,
  resolveSavingAuxBudgetMs,
  resolveStageTimeoutMs,
  runSavingAuxStep,
} from "./autonomousCreator.js";
import type { M811AutonomousJob } from "./types.js";

function tmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeService(
  dir: string,
  savingAux?: ConstructorParameters<typeof M811AutonomousCreatorService>[0] extends infer O
    ? O extends { savingAux?: infer S }
      ? S
      : never
    : never
): M811AutonomousCreatorService {
  const m810 = new M810UniversalExperienceCreator({ storeDir: path.join(dir, "m810") });
  return new M811AutonomousCreatorService({
    storeDir: path.join(dir, "m811"),
    m810Creator: m810,
    savingAux,
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("M8.11 vòng 4A — SAVING timeout & artifact không bị giấu", () => {
  it("ngân sách stage theo stage: SAVING ngắn, RENDERING dài, env override thắng", () => {
    assert.equal(resolveStageTimeoutMs("SAVING", {}), 6 * 60 * 1000);
    assert.equal(resolveStageTimeoutMs("RENDERING", {}), 30 * 60 * 1000);
    assert.equal(resolveStageTimeoutMs("EXPORTING", {}), 10 * 60 * 1000);
    assert.equal(resolveStageTimeoutMs("PLANNING", {}), 20 * 60 * 1000);
    assert.equal(
      resolveStageTimeoutMs("SAVING", { M811_STAGE_TIMEOUT_MS: "1234" }),
      1234
    );
    assert.equal(
      resolveStageTimeoutMs("SAVING", {
        M811_STAGE_TIMEOUT_MS: "1234",
        M811_STAGE_TIMEOUT_SAVING_MS: "5678",
      }),
      5678
    );
    // Chữ ký cũ resolveStageTimeoutMs(env) vẫn chạy.
    assert.equal(resolveStageTimeoutMs({ M811_STAGE_TIMEOUT_MS: "999" }), 999);
    // Tổng ngân sách phụ SAVING nằm dưới stage timeout SAVING.
    const auxTotal =
      resolveSavingAuxBudgetMs("growth_optimizer", {}) +
      resolveSavingAuxBudgetMs("tiktok_integration", {}) +
      resolveSavingAuxBudgetMs("cover", {}) +
      resolveSavingAuxBudgetMs("knowledge_learning", {}) +
      resolveSavingAuxBudgetMs("auto_publish", {});
    assert.ok(auxTotal < resolveStageTimeoutMs("SAVING", {}), `aux ${auxTotal} phải < SAVING stage`);
  });

  it("runSavingAuxStep: chậm quá ngân sách hoặc lỗi đều thành warning, không throw", async () => {
    const warnings: string[] = [];
    const slow = await runSavingAuxStep(
      "knowledge_learning",
      30,
      async () => {
        await sleep(500);
        return "late";
      },
      warnings
    );
    assert.equal(slow, null);
    assert.ok(warnings.some((w) => w.startsWith("SAVING_AUX_TIMEOUT: bước phụ knowledge_learning")));

    const failed = await runSavingAuxStep(
      "ocr",
      1000,
      async () => {
        throw new Error("tesseract treo");
      },
      warnings
    );
    assert.equal(failed, null);
    assert.ok(warnings.some((w) => w.startsWith("SAVING_AUX_FAILED: bước phụ ocr")));

    const ok = await runSavingAuxStep("cover", 1000, async () => 42, warnings);
    assert.equal(ok, 42);
  });

  it("mock knowledge chậm quá ngân sách: job COMPLETED + warning, artifact đã lộ trước bước phụ", async () => {
    const dir = tmpDir("m811-saving-slow-");
    let artifactsVisibleBeforeAux = false;
    let postReadyBeforeAux = false;
    const svc = makeService(dir, {
      budgetsMs: { knowledge_learning: 50 },
      overrides: {
        knowledge_learning: async () => {
          // Tại thời điểm bước phụ chạy, artifact + post_ready phải đã
          // ghi/persist để dashboard thấy, không chờ cuối SAVING.
          const jobs = JSON.parse(
            fs.readFileSync(path.join(dir, "m811", "m811_jobs.json"), "utf8")
          ) as M811AutonomousJob[];
          const job = jobs[0]!;
          artifactsVisibleBeforeAux = job.artifacts.some((a) => a.kind === "qa_report");
          postReadyBeforeAux = fs.existsSync(
            path.join(dir, "m811", "artifacts", job.jobId, "post_ready.txt")
          );
          await sleep(3000);
          return null;
        },
      },
    });
    const res = await svc.triggerAutonomousCreate({
      tenantId: "tenant-saving-slow",
      ownerId: "tenant-saving-slow",
      async: false,
      produceVideo: false,
      _testForceTopic: "A* Pathfinding",
    });
    assert.equal(res.job.state, "COMPLETED", JSON.stringify(res.job.error));
    assert.ok(
      res.job.warnings.some((w) => w.startsWith("SAVING_AUX_TIMEOUT: bước phụ knowledge_learning")),
      res.job.warnings.join(" | ")
    );
    assert.equal(artifactsVisibleBeforeAux, true, "qa_report artifact phải persist trước bước phụ");
    assert.equal(postReadyBeforeAux, true, "post_ready.txt phải ghi trước bước phụ");
    assert.ok(res.job.artifacts.some((a) => a.kind === "quality_report"));
    const savingMs = res.job.performance?.stageDurationsMs.SAVING ?? Infinity;
    assert.ok(savingMs < 2500, `SAVING phải bị cắt bởi ngân sách phụ, thực tế ${savingMs}ms`);
  });

  it("mock bước phụ lỗi (growth + knowledge): vẫn COMPLETED kèm warning, không FAILED", async () => {
    const dir = tmpDir("m811-saving-fail-");
    const svc = makeService(dir, {
      overrides: {
        growth_optimizer: async () => {
          throw new Error("growth LLM treo");
        },
        knowledge_learning: async () => {
          throw new Error("knowledge_graph.json hỏng");
        },
      },
    });
    const res = await svc.triggerAutonomousCreate({
      tenantId: "tenant-saving-fail",
      ownerId: "tenant-saving-fail",
      async: false,
      produceVideo: false,
      _testForceTopic: "A* Pathfinding",
    });
    assert.equal(res.job.state, "COMPLETED", JSON.stringify(res.job.error));
    assert.ok(res.job.warnings.some((w) => w.startsWith("SAVING_AUX_FAILED: bước phụ growth_optimizer")));
    assert.ok(res.job.warnings.some((w) => w.startsWith("SAVING_AUX_FAILED: bước phụ knowledge_learning")));
    assert.ok(res.job.artifacts.length > 0);
  });

  it("stage timeout bắn trong SAVING sau QA: COMPLETED cứu hộ kèm warning", async () => {
    const dir = tmpDir("m811-saving-stage-timeout-");
    const prev = process.env.M811_STAGE_TIMEOUT_SAVING_MS;
    process.env.M811_STAGE_TIMEOUT_SAVING_MS = "80";
    try {
      const svc = makeService(dir, {
        // Ngân sách phụ dài hơn stage timeout để stage timer là thứ bắn.
        budgetsMs: { knowledge_learning: 10_000 },
        overrides: {
          knowledge_learning: async () => {
            await sleep(2500);
            return null;
          },
        },
      });
      const res = await svc.triggerAutonomousCreate({
        tenantId: "tenant-saving-stage-timeout",
        ownerId: "tenant-saving-stage-timeout",
        async: false,
        produceVideo: false,
        _testForceTopic: "A* Pathfinding",
      });
      assert.equal(res.job.state, "COMPLETED", JSON.stringify(res.job.error));
      assert.ok(
        res.job.warnings.some(
          (w) => w.startsWith("SAVING_TIMEOUT_SALVAGED") || w.startsWith("SAVING_SALVAGED_COMPLETED")
        ),
        res.job.warnings.join(" | ")
      );
      assert.ok(res.job.artifacts.some((a) => a.kind === "qa_report"));
    } finally {
      if (prev === undefined) delete process.env.M811_STAGE_TIMEOUT_SAVING_MS;
      else process.env.M811_STAGE_TIMEOUT_SAVING_MS = prev;
    }
  });

  it("job cũ FAILED ở SAVING: video trên đĩa được gắn lại artifact + warning cho dashboard", () => {
    const dir = tmpDir("m811-saving-recover-");
    const storeDir = path.join(dir, "m811");
    const jobId = "m811_job_1797630177749_8d5e74";
    const artifactDir = path.join(storeDir, "artifacts", jobId);
    fs.mkdirSync(artifactDir, { recursive: true });
    const mp4Bytes = Buffer.alloc(2048, 7);
    mp4Bytes.writeUInt32BE(24, 0);
    mp4Bytes.write("ftypisom", 4, "ascii");
    fs.writeFileSync(path.join(artifactDir, "experience.mp4"), mp4Bytes);
    // File .mp4 rác/cụt (không hộp ftyp) mới hơn cũng không được gắn VALID.
    fs.writeFileSync(path.join(artifactDir, "garbage.mp4"), Buffer.alloc(4096, 9));
    fs.writeFileSync(path.join(artifactDir, "cover.png"), Buffer.alloc(512, 3));
    // Backup vòng repair không được lộ thành video chính.
    fs.writeFileSync(path.join(artifactDir, ".qa_best_round0.mp4"), Buffer.alloc(4096, 9));
    const now = new Date().toISOString();
    const failedJob = {
      schemaVersion: "m8.11.v1",
      jobId,
      tenantId: "tenant-avogadro",
      ownerId: "tenant-avogadro",
      state: "FAILED",
      outcome: "failed",
      stateHistory: [],
      warnings: [],
      topicSelection: null,
      research: null,
      m810JobId: null,
      experienceId: null,
      versionId: null,
      semanticTruth: null,
      skillRouting: [],
      modelsExecuted: [],
      sceneCount: 0,
      audioSubtitleStatus: {
        audioMode: "music_only",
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
      error: {
        code: "STAGE_TIMEOUT",
        message: "CREATE stage timeout after 1200000ms at SAVING",
        stage: "SAVING",
        recoverable: true,
      },
      createdAt: now,
      updatedAt: now,
      completedAt: now,
    } as unknown as M811AutonomousJob;
    fs.writeFileSync(path.join(storeDir, "m811_jobs.json"), JSON.stringify([failedJob]));

    const svc = makeService(dir);
    const jobs = svc.listJobs("tenant-avogadro");
    assert.equal(jobs.length, 1);
    const job = jobs[0]!;
    assert.equal(job.state, "FAILED");
    const mp4 = job.artifacts.find((a) => a.kind === "video_mp4");
    assert.ok(mp4, "video đã render phải lộ ra artifacts dù job FAILED");
    assert.equal(mp4.fileName, "experience.mp4");
    assert.equal(mp4.validationStatus, "VALID");
    assert.ok(job.artifacts.some((a) => a.kind === "cover_image"));
    assert.ok(job.warnings.some((w) => w.startsWith("RECOVERED_RENDERED_VIDEO")));
    // Đường preview/download của dashboard dùng được ngay.
    assert.equal(svc.getJobVideoArtifact(jobId, "tenant-avogadro").fileName, "experience.mp4");
  });
});
