/**
 * M8.11 — Zero-Configuration One-Click Autonomous Creator Automated Test Suite
 *
 * Covers:
 *  - 15-state Job State Machine transitions
 *  - Autonomous topic source priority, Jaccard deduplication & cross-domain diversity
 *  - Autonomous research & domain fact verification (zero fabricated citations)
 *  - Single-click zero-config execution with real models, M8.8 gate, and real FFmpeg MP4 + FFprobe
 *  - Atomic creation lock (rapid duplicate-click protection), Idempotency-Key replay, cancellation, retry
 *  - Backend restart crash recovery
 *  - Quality / self-repair / critical block / optional audio degradation / core model failure
 *  - M6.9 API v1 endpoints, viewer RBAC 403, cross-tenant 403 isolation & local/free provider policy
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import { handleM69V1Request } from "../m69/router.js";
import { M810UniversalExperienceCreator } from "../m810/index.js";
import {
  loadLearningDomainStats,
  loadProducedTopicsFromKnowledgeGraph,
  pruneStaleTempExports,
  recordJobToKnowledgeAndLearning,
} from "./knowledgeAndLearningBridge.js";
import {
  assertValidM811Transition,
  AUTONOMOUS_CURATED_CATALOG,
  buildMusicAttribution,
  conductAutonomousResearch,
  isValidM811Transition,
    M811AutonomousCreatorService,
    resolveTikTokDomainHashtag,
  runM31TikTokIntegration,
  saveTopicQueueFile,
  selectAutonomousTopic,
  type M811AutonomousJob,
  type M811MusicAttribution,
} from "./index.js";
import type { M87ComposedExperience } from "../m87/types.js";
import { buildM810SemanticTruth } from "../m810/skillRouter.js";
import { resolveCoverAccentColor } from "./visualFrameQa.js";
import { normalizeM811CreateOptions } from "./createOptions.js";
import { resolveM811RenderFps, setSharedM811AutonomousCreatorForTests } from "./autonomousCreator.js";

function tmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

// Giảm tải render như singularitySmoke (30fps + ultrafast qua env vận
// hành): job thật vẫn render MP4 1080x1920 đầy đủ, chỉ bớt số frame/preset
// encode trên runner chậm. Mặc định production 60fps kiểm chứng riêng
// bằng resolveM811RenderFps({}) ở test 4.
function reduceRenderLoad(): () => void {
  const prevFps = process.env.M811_RENDER_FPS;
  const prevPreset = process.env.M89_X264_PRESET;
  process.env.M811_RENDER_FPS = "30";
  process.env.M89_X264_PRESET = "ultrafast";
  return () => {
    if (prevFps === undefined) delete process.env.M811_RENDER_FPS;
    else process.env.M811_RENDER_FPS = prevFps;
    if (prevPreset === undefined) delete process.env.M89_X264_PRESET;
    else process.env.M89_X264_PRESET = prevPreset;
  };
}

function makeService(dir: string): M811AutonomousCreatorService {
  const m810 = new M810UniversalExperienceCreator({ storeDir: path.join(dir, "m810") });
  return new M811AutonomousCreatorService({ storeDir: path.join(dir, "m811"), m810Creator: m810 });
}

describe("M8.11 — Zero-Configuration One-Click Autonomous Creator", () => {
  it("1. Enforces valid 15-state Job State Machine transitions and rejects illegal jumps", () => {
    assert.equal(isValidM811Transition("IDLE", "QUEUED"), true);
    assert.equal(isValidM811Transition("QUEUED", "SELECTING_TOPIC"), true);
    assert.equal(isValidM811Transition("SELECTING_TOPIC", "RESEARCHING"), true);
    assert.equal(isValidM811Transition("RESEARCHING", "PLANNING"), true);
    assert.equal(isValidM811Transition("PLANNING", "GENERATING"), true);
    assert.equal(isValidM811Transition("GENERATING", "COMPOSING"), true);
    assert.equal(isValidM811Transition("COMPOSING", "VALIDATING"), true);
    assert.equal(isValidM811Transition("VALIDATING", "REPAIRING"), true);
    assert.equal(isValidM811Transition("REPAIRING", "VALIDATING"), true);
    assert.equal(isValidM811Transition("VALIDATING", "RENDERING"), true);
    assert.equal(isValidM811Transition("RENDERING", "EXPORTING"), true);
    assert.equal(isValidM811Transition("EXPORTING", "SAVING"), true);
    assert.equal(isValidM811Transition("SAVING", "COMPLETED"), true);
    assert.equal(isValidM811Transition("FAILED", "QUEUED"), true);

    assert.equal(isValidM811Transition("IDLE", "COMPLETED"), false);
    assert.equal(isValidM811Transition("COMPLETED", "QUEUED"), false);
    assert.equal(isValidM811Transition("SELECTING_TOPIC", "RENDERING"), false);
    assert.throws(() => assertValidM811Transition("IDLE", "COMPLETED"), /INVALID_M811_STATE_TRANSITION/);
  });

  it("2. Autonomous topic selector prioritizes user queue, filters duplicates, spans 5 domains, and never claims trending", () => {
    const dir = tmpDir("m811-topic-");
    const queuePath = path.join(dir, "queue.json");
    saveTopicQueueFile(queuePath, {
      userQueue: ["Quantum Physics Wave-Particle Duality"],
      savedBacklog: [],
      configuredSeries: [],
    });

    const fromQueue = selectAutonomousTopic({ queuePath, producedTopics: [] });
    assert.equal(fromQueue.sourcePriorityUsed, "USER_TOPIC_QUEUE");
    assert.equal(fromQueue.trendingClaimed, false);
    assert.match(fromQueue.selectedTopic, /Quantum Physics/i);

    // Queue is now empty -> consecutive autonomous runs span 5 distinct domains without duplicates
    const produced: Array<{ topic: string; normalizedTopic: string; domain: string }> = [];
    const domainsPicked: string[] = [];
    for (let i = 0; i < 5; i++) {
      const sel = selectAutonomousTopic({ queuePath, producedTopics: produced });
      assert.equal(sel.trendingClaimed, false);
      assert.ok(
        !produced.some((p) => p.normalizedTopic.toLowerCase() === sel.normalizedTopic.toLowerCase()),
        `Duplicate topic picked: ${sel.normalizedTopic}`
      );
      produced.push({ topic: sel.selectedTopic, normalizedTopic: sel.normalizedTopic, domain: sel.domain });
      domainsPicked.push(sel.domain);
    }

    assert.equal(new Set(domainsPicked).size, 5, `Expected 5 distinct domains, got: ${domainsPicked.join(", ")}`);
    assert.ok(domainsPicked.includes("cryptography"));
    assert.ok(domainsPicked.includes("ai"));
    assert.ok(domainsPicked.includes("algorithms"));
    assert.ok(domainsPicked.includes("biology"));
    assert.ok(domainsPicked.includes("physics"));
  });

  it("3. Autonomous research verifies domain facts honestly without fabricated citations", () => {
    const btcSemantic = buildM810SemanticTruth("Thuật toán Bitcoin", "vi");
    const btcResearch = conductAutonomousResearch(btcSemantic);
    assert.equal(btcResearch.domain, "cryptography");
    assert.equal(btcResearch.fabricatedCitations, false);
    assert.ok(btcResearch.establishedFacts.some((f) => /SHA-256/i.test(f)));
    assert.ok(btcResearch.establishedFacts.some((f) => /NOT reversible encryption/i.test(f)));
    assert.ok(btcResearch.domainVerificationChecks.every((c) => c.passed));

    const physSemantic = buildM810SemanticTruth("Projectile Motion", "en");
    const physResearch = conductAutonomousResearch(physSemantic);
    assert.equal(physResearch.domain, "physics");
    assert.equal(physResearch.fabricatedCitations, false);
    assert.ok(physResearch.domainVerificationChecks.every((c) => c.passed));
  });

  it("4. Single-click zero-config execution produces real validated FFmpeg MP4 + standalone experience + SHA-256 artifacts", async () => {
    const dir = tmpDir("m811-e2e-");
    const svc = makeService(dir);

    assert.equal(resolveM811RenderFps({}), 60, "mặc định production vẫn 60fps");
    const restoreRenderLoad = reduceRenderLoad();
    let res;
    try {
      res = await svc.triggerAutonomousCreate({
        tenantId: "tenant-alpha",
        ownerId: "tenant-alpha",
        async: false,
        produceVideo: true,
      });
    } finally {
      restoreRenderLoad();
    }

    assert.equal(res.deduplicated, false);
    assert.equal(res.job.state, "COMPLETED");
    assert.ok(res.job.topicSelection);
    assert.ok(res.job.research);
    assert.ok(res.job.semanticTruth);
    assert.ok(res.job.skillRouting.length >= 4);
    assert.ok(res.job.modelsExecuted.length >= 1);
    assert.ok(res.job.sceneCount >= 2);
    // Voice preflight trước render: TTS không dùng được thì Format C hạ
    // cấp có chủ đích xuống B music-only (plan/QA nhất quán, không còn
    // critical FORMAT_C_VOICE_MISSING sau render dài — job Mpemba
    // 2026-12-18). Có thoại thật thì plan giữ C và approved/warning.
    const voiceDowngraded = res.job.audioSubtitleStatus.voicePreflight?.downgraded === true;
    if (voiceDowngraded) {
      assert.equal(res.job.designPlan?.format, "B_hook_board");
      assert.equal(res.job.audioSubtitleStatus.voiceUsed, false);
      assert.ok(
        !res.job.qaReports?.some((q) =>
          q.issues.some((i) => i.code === "FORMAT_C_VOICE_MISSING")
        ),
        "Downgraded plan must not carry FORMAT_C_VOICE_MISSING"
      );
      assert.ok(
        res.job.warnings.some((w) => /voice_preflight_downgrade/.test(w)),
        "Expected voice_preflight_downgrade warning"
      );
    } else if (
      res.job.designPlan?.format === "C_explainer_voice" &&
      res.job.audioSubtitleStatus.voiceUsed === false
    ) {
      // Preflight qua nhưng synth thật vẫn hỏng giữa chừng: QA critical
      // trung thực, không fake approved.
      assert.equal(res.job.quality?.releaseDecision, "BLOCKED");
      assert.ok(
        res.job.qaReports?.some((q) =>
          q.issues.some((i) => i.code === "FORMAT_C_VOICE_MISSING")
        ),
        "Expected FORMAT_C_VOICE_MISSING in QAReport"
      );
    } else {
      assert.ok(
        ["APPROVED", "APPROVED_WITH_WARNINGS"].includes(res.job.quality?.releaseDecision ?? ""),
        `Expected approved/warning-only quality, got ${res.job.quality?.releaseDecision}`
      );
      assert.equal(res.job.quality?.criticalFailureCount, 0);
    }
    assert.equal(res.job.performance?.externalPaidApiCalls, 0);
    assert.equal(res.job.performance?.providerPolicy, "LOCAL_FREE_PREFERRED_NO_PAID_SWITCH");
    assert.equal(res.job.audioSubtitleStatus.audioMode, "music_only");
    assert.equal(res.job.audioSubtitleStatus.voiceUsed, false);
    assert.equal(res.job.audioSubtitleStatus.narrationTracks, 0);
    // Viral-first Create requests voice; when TTS is unavailable the honest status is degraded.
    assert.ok(
      res.job.audioSubtitleStatus.status === "MUSIC_ONLY" ||
        res.job.audioSubtitleStatus.status === "DEGRADED_OPTIONAL_AUDIO",
      `unexpected audio status ${res.job.audioSubtitleStatus.status}`
    );
    if (res.job.audioSubtitleStatus.requestedAudioMode === "voice_and_music") {
      assert.equal(res.job.audioSubtitleStatus.status, "DEGRADED_OPTIONAL_AUDIO");
      assert.ok(
        res.job.warnings.some((w) => /create_voice_fallback|voice_preflight_downgrade/.test(w)),
        "Expected voice fallback/downgrade warning when voice was requested but unused"
      );
    }
    assert.ok(res.job.audioSubtitleStatus.musicTrackTitle);

    const mp4 = res.job.artifacts.find((a) => a.kind === "video_mp4");
    assert.ok(mp4, "Expected real validated video_mp4 artifact");
    assert.equal(mp4.validationStatus, "VALID");
    assert.ok(mp4.bytes > 10_000, `MP4 too small: ${mp4.bytes}`);
    assert.equal(mp4.mediaDetails?.width, 1080);
    assert.equal(mp4.mediaDetails?.height, 1920);
    assert.equal(mp4.mediaDetails?.fps, 30); // env giảm tải test; mặc định 60 đã assert ở trên
    assert.equal(mp4.mediaDetails?.loudnormApplied, true);
    assert.equal(mp4.mediaDetails?.loudnormTargetLufs, -14);
    assert.equal(mp4.mediaDetails?.tiktokSafeZoneCompliant, true);
    assert.ok((mp4.mediaDetails?.durationSec ?? 0) >= 3);
    assert.equal(mp4.mediaDetails?.frameDecoded, true);
    assert.equal(mp4.mediaDetails?.audioMode, "music_only");
    assert.equal(mp4.mediaDetails?.voiceUsed, false);
    assert.ok(mp4.mediaDetails?.musicTrackTitle);
    assert.ok(fs.existsSync(mp4.filePath));
    assert.equal(mp4.jobId, res.job.jobId);

    const cover = res.job.artifacts.find((a) => a.kind === "cover_image");
    assert.ok(cover, "Expected cover_image artifact in job.artifacts");
    assert.equal(cover.kind, "cover_image");
    assert.equal(cover.fileName, "cover.png");
    assert.equal(cover.mimeType, "image/png");
    assert.equal(cover.validationStatus, "VALID");
    assert.equal(path.dirname(cover.filePath), path.dirname(mp4.filePath));
    assert.ok(fs.existsSync(cover.filePath), "Expected cover.png to exist on disk");
    const coverSize = fs.statSync(cover.filePath).size;
    assert.ok(coverSize > 5_000, `Expected cover.png size > 5,000 bytes, got ${coverSize}`);
    const coverHead = fs.readFileSync(cover.filePath).subarray(0, 24);
    assert.ok(
      coverHead.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
      "Expected valid PNG magic bytes in cover.png"
    );
    assert.equal(coverHead.readUInt32BE(16), 1080, "Expected 1080px width on 9:16 minimalist cover.png");
    assert.equal(coverHead.readUInt32BE(20), 1920, "Expected 1920px height on 9:16 minimalist cover.png");
    assert.equal(
      fs.readdirSync(path.dirname(mp4.filePath)).filter((f) => f.includes(".tmp.")).length,
      0,
      "Expected temporary cover candidate files to be cleaned up"
    );

    const offline = res.job.artifacts.find((a) => a.kind === "standalone_offline");
    assert.ok(offline && offline.validationStatus === "VALID");

    const qualityReportArt = res.job.artifacts.find((a) => a.kind === "quality_report");
    assert.ok(qualityReportArt && fs.existsSync(qualityReportArt.filePath), "Expected quality_and_provenance.json artifact");
    assert.equal(path.dirname(qualityReportArt.filePath), path.dirname(mp4.filePath));
    const provenanceJson = JSON.parse(fs.readFileSync(qualityReportArt.filePath, "utf8")) as {
      musicAttribution?: M811MusicAttribution | null;
    };
    assert.ok(provenanceJson.musicAttribution, "Expected musicAttribution in quality_and_provenance.json");
    assert.deepEqual(res.job.musicAttribution, provenanceJson.musicAttribution, "Expected musicAttribution exposed directly on M811AutonomousJob");
    assert.equal(provenanceJson.musicAttribution.title, res.job.audioSubtitleStatus.musicTrackTitle);
    assert.equal(provenanceJson.musicAttribution.provider, res.job.audioSubtitleStatus.musicProvider);
    assert.ok(provenanceJson.musicAttribution.license.length > 0, "Expected non-empty musicAttribution.license");
    if (provenanceJson.musicAttribution.provider === "incompetech") {
      assert.equal(
        provenanceJson.musicAttribution.creditLine,
        `Music: ${provenanceJson.musicAttribution.title} by Kevin MacLeod (incompetech.com) — CC BY 4.0`
      );
    }

    const srt = res.job.artifacts.find((a) => a.kind === "subtitle_srt");
    assert.ok(srt && fs.existsSync(srt.filePath), "Expected validated subtitle_srt artifact");
    const srtText = fs.readFileSync(srt.filePath, "utf8");
    assert.match(srtText, /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i, "Expected Vietnamese diacritics in autonomous video SRT");
    assert.doesNotMatch(srtText, /\bSCENE \d+\/\d+\b/, "No English SCENE header labels allowed");

    // M31 integration: M15 Content Intelligence, M14 Audio Gates, M15.3 Deep MP4 & Subtitle Sync, M28 Packaging, M29/M30 honesty
    assert.ok(res.job.tiktokIntegration, "Expected M31 TikTok integration summary on completed job");
    assert.ok(res.job.tiktokIntegration.contentIntelligence.selectedHook.length > 5);
    assert.ok(res.job.tiktokIntegration.contentIntelligence.overallHeuristicScore > 0);
    assert.ok(res.job.tiktokIntegration.mediaVerification, "Expected real M14/M15.3 media verification");
    assert.equal(res.job.tiktokIntegration.mediaVerification.audioGates.loudnormApplied, true);
    assert.equal(res.job.tiktokIntegration.mediaVerification.audioGates.loudnormTargetLufs, -14);
    assert.equal(res.job.tiktokIntegration.mediaVerification.subtitleSync.cuePastMediaDuration, false);
    assert.equal(res.job.tiktokIntegration.mediaVerification.tiktokSafeZoneCompliant, true);
    assert.equal(res.job.tiktokIntegration.distribution.platform, "tiktok");
    assert.equal(res.job.tiktokIntegration.distribution.publishingDisabled, true);
    assert.equal(res.job.tiktokIntegration.distribution.publishedLive, false);
    assert.equal(res.job.tiktokIntegration.distribution.accountAuthStatus, "NOT_CONNECTED");
    assert.equal(res.job.tiktokIntegration.analyticsAndAutopilot.m29BusinessIntelligence.tiktokPerformanceStatus, "NOT_CONNECTED");
    assert.equal(res.job.tiktokIntegration.analyticsAndAutopilot.m29BusinessIntelligence.views, null);
        assert.equal(res.job.tiktokIntegration.analyticsAndAutopilot.m30Autopilot.publishingDisabled, true);
      });

      it("22. Real 60-second MP4 smoke: completed, 60.0s duration, and release-gated (no High quality issues)", async () => {
        const dir = tmpDir("m811-e2e-60s-");
        const svc = makeService(dir);

        const restoreRenderLoad = reduceRenderLoad();
        let res;
        try {
          res = await svc.triggerAutonomousCreate({
          tenantId: "tenant-alpha",
          ownerId: "tenant-alpha",
          async: false,
          produceVideo: true,
          durationTargetSec: 60,
                language: "vi",
                sceneCount: 3,
                audioMode: "music_only",
                // Overlay nhãn ngắn tránh vòng repair render lại toàn bộ
                // (như singularitySmoke); duration 60s vẫn kiểm chứng thật.
                textOverlay: [
                  { role: "label", text: "Mở đầu", fromSec: 0, toSec: 3 },
                  { role: "label", text: "Cơ chế", fromSec: 30, toSec: 33 },
                ],
          });
        } finally {
          restoreRenderLoad();
        }

        assert.equal(res.job.state, "COMPLETED");
        assert.equal(res.job.audioSubtitleStatus.audioMode, "music_only");
        assert.ok(
          ["APPROVED", "APPROVED_WITH_WARNINGS"].includes(res.job.quality?.releaseDecision ?? ""),
          `Expected approved/warning-only quality for 60s, got ${res.job.quality?.releaseDecision}`
        );
        assert.equal(res.job.quality?.criticalFailureCount, 0);

        const mp4 = res.job.artifacts.find((a) => a.kind === "video_mp4");
        assert.ok(mp4, "Expected real validated 60s video_mp4 artifact");
        assert.equal(mp4.validationStatus, "VALID");
        assert.ok(mp4.mediaDetails, "Expected media details for 60s MP4");
        assert.ok(
          Math.abs((mp4.mediaDetails?.durationSec ?? 0) - 60) <= 1.0,
                `Expected ~60.0s MP4, got ${mp4.mediaDetails?.durationSec}s`
        );
        assert.equal(mp4.mediaDetails?.width, 1080);
        assert.equal(mp4.mediaDetails?.height, 1920);
      });

      it("5. Atomic creation lock prevents duplicate jobs on rapid double-clicks & Idempotency-Key replays cleanly", async () => {
          const dir = tmpDir("m811-lock-");
          const svc = makeService(dir);

          const first = await svc.triggerAutonomousCreate({
      tenantId: "tenant-lock",
      ownerId: "tenant-lock",
      idempotencyKey: "click-key-1",
      async: true,
      produceVideo: false,
    });
    assert.equal(first.deduplicated, false);
    // Create viral-first seed: UI must not flash Music Only before topic select.
    assert.equal(first.job.audioSubtitleStatus.audioMode, "voice_and_music");
    assert.equal(first.job.audioSubtitleStatus.requestedAudioMode, "voice_and_music");

    // Immediate rapid second click while first is active -> deduplicated by atomic tenant lock!
    const rapidSecond = await svc.triggerAutonomousCreate({
      tenantId: "tenant-lock",
      ownerId: "tenant-lock",
      idempotencyKey: "click-key-2",
      async: true,
      produceVideo: false,
    });
    assert.equal(rapidSecond.deduplicated, true);
    assert.equal(rapidSecond.reason, "ACTIVE_LOCK_DEDUP");
    assert.equal(rapidSecond.job.jobId, first.job.jobId);

    const done = await svc.waitForJob(first.job.jobId);
    assert.equal(done.state, "COMPLETED");

    // Replaying same idempotency key after completion -> returns original job without running again
    const replay = await svc.triggerAutonomousCreate({
      tenantId: "tenant-lock",
      ownerId: "tenant-lock",
      idempotencyKey: "click-key-1",
      async: false,
      produceVideo: false,
    });
    assert.equal(replay.deduplicated, true);
    assert.equal(replay.reason, "IDEMPOTENCY_REPLAY");
    assert.equal(replay.job.jobId, first.job.jobId);
    assert.equal(svc.listJobs("tenant-lock").length, 1);
  });

  it("6. Handles cancellation, backend restart crash recovery, and safe bounded retry", async () => {
    const dir = tmpDir("m811-recover-");
    const svc = makeService(dir);

    // Cancel active queued job
    const started = await svc.triggerAutonomousCreate({
      tenantId: "tenant-cancel",
      ownerId: "tenant-cancel",
      async: true,
      produceVideo: false,
    });
    const cancelled = svc.cancelJob(started.job.jobId, "tenant-cancel");
    await svc.waitForJob(started.job.jobId);
    assert.equal(cancelled.state, "CANCELLED");

    // Simulate backend crash while a job was stuck in RENDERING on disk
    const jobsPath = path.join(dir, "m811", "m811_jobs.json");
    const crashedJob: M811AutonomousJob = {
      schemaVersion: "m8.11.v1",
      jobId: "m811_job_crashed_1",
      tenantId: "tenant-restart",
      ownerId: "tenant-restart",
      idempotencyKey: null,
      state: "RENDERING",
      stateHistory: [{ from: "IDLE", to: "QUEUED", at: new Date().toISOString(), durationMs: 1 }],
      warnings: [],
      topicSelection: {
        selectedTopic: "A* Pathfinding",
        normalizedTopic: "A* Pathfinding",
        domain: "algorithms",
        language: "en",
        sourcePriorityUsed: "AUTONOMOUS_CURATED_CATALOG",
        configuredBrandId: "xam-nhung-co-tam",
        configuredNicheId: "sorting",
        rationale: "persisted prior to simulated crash",
        rotationUsed: false,
        trendingClaimed: false,
        candidatesEvaluated: [],
        selectedAt: new Date().toISOString(),
      },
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
      error: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      completedAt: null,
    };
    fs.writeFileSync(jobsPath, JSON.stringify([crashedJob], null, 2), "utf8");

    // Reboot service -> crash recovery automatically marks stuck job FAILED with RECOVERY_BACKEND_RESTART
    const rebooted = makeService(dir);
    const recovered = rebooted.getJob("m811_job_crashed_1", "tenant-restart");
    assert.equal(recovered.state, "FAILED");
    assert.equal(recovered.error?.code, "RECOVERY_BACKEND_RESTART");
    assert.equal(recovered.error?.recoverable, true);
    assert.match(recovered.error?.message || "", /Valid 9:16 CREATE interrupted/i);
    assert.match(
      String(recovered.stateHistory?.at(-1)?.detail || ""),
      /Valid 9:16 CREATE recovered after backend restart/i
    );

    // Safe retry brings recovered job to COMPLETED
    const retried = await rebooted.retryJob("m811_job_crashed_1", "tenant-restart", {
      async: false,
      produceVideo: false,
    });
    assert.equal(retried.state, "COMPLETED");
  });

  it("7. Enforces M8.8 quality blocking on critical Bitcoin semantic poison & self-repairs safe defects", async () => {
    const dir = tmpDir("m811-quality-");
    const svc = makeService(dir);

    // Critical defect: Bitcoin neural poison -> BLOCKED / FAILED (never false COMPLETED!)
    const poisoned = await svc.triggerAutonomousCreate({
      tenantId: "tenant-qa",
      ownerId: "tenant-qa",
      async: false,
      produceVideo: false,
      _testForceTopic: "Thuật toán Bitcoin",
      _testDefect: "bitcoin_neural_poison",
    });
    assert.equal(poisoned.job.state, "FAILED");
    assert.equal(poisoned.job.error?.code, "QUALITY_GATE_BLOCKED");
    assert.equal(poisoned.job.quality?.releaseDecision, "BLOCKED");
    assert.equal(poisoned.job.artifacts.length, 0);

    // Safe defect 1: Subtitle overflow -> enters REPAIRING -> revalidated -> COMPLETED
    const subFixed = await svc.triggerAutonomousCreate({
      tenantId: "tenant-qa",
      ownerId: "tenant-qa",
      async: false,
      produceVideo: false,
      _testForceTopic: "DNA Replication",
      _testDefect: "subtitle_overflow",
    });
    assert.equal(subFixed.job.state, "COMPLETED");
    assert.ok((subFixed.job.quality?.repairsApplied ?? 0) >= 1);
    assert.ok(subFixed.job.stateHistory.some((h) => h.to === "REPAIRING"));

    // Safe defect 2: Invalid SI unit -> enters REPAIRING -> revalidated -> COMPLETED
    const unitFixed = await svc.triggerAutonomousCreate({
      tenantId: "tenant-qa",
      ownerId: "tenant-qa",
      async: false,
      produceVideo: false,
      _testForceTopic: "Projectile Motion",
      _testDefect: "invalid_si_unit",
    });
    assert.equal(unitFixed.job.state, "COMPLETED");
    assert.ok((unitFixed.job.quality?.repairsApplied ?? 0) >= 1);

    // Optional audio failure degrades gracefully with visible warning
    const audioDegraded = await svc.triggerAutonomousCreate({
      tenantId: "tenant-qa",
      ownerId: "tenant-qa",
      async: false,
      produceVideo: false,
      _testForceTopic: "A* Pathfinding",
      _testDefect: "audio_failure",
    });
    assert.equal(audioDegraded.job.state, "COMPLETED");
    assert.equal(audioDegraded.job.audioSubtitleStatus.status, "DEGRADED_OPTIONAL_AUDIO");

    // Core model failure terminates as FAILED
    const coreFail = await svc.triggerAutonomousCreate({
      tenantId: "tenant-qa",
      ownerId: "tenant-qa",
      async: false,
      produceVideo: false,
      _testForceTopic: "Genetic Algorithm",
      _testDefect: "core_model_failure",
    });
    assert.equal(coreFail.job.state, "FAILED");
  });

  it("8. Exposes M6.9 API v1 routes with RBAC viewer 403 and strict cross-tenant 403 isolation", async () => {
    // Isolated store: the shared service must not read the real job history (where the topic pool may be exhausted).
    const apiStore = tmpDir("m811-api-");
    setSharedM811AutonomousCreatorForTests(makeService(apiStore));
    const db = new DatabaseSync(":memory:");
    const callApi = async (opts: {
      method: string;
      path: string;
      body?: unknown;
      user: { id: string; email: string; role: "owner" | "admin" | "viewer" };
      headers?: Record<string, string>;
    }) => {
      let status = 200;
      let payload: unknown = null;
      const res = {
        status(code: number) {
          status = code;
          return this;
        },
        json(data: unknown) {
          payload = data;
        },
      };
      const handled = await handleM69V1Request(
        db,
        { method: opts.method, path: opts.path, body: opts.body, headers: opts.headers, user: opts.user },
        res
      );
      return { handled, status, payload: payload as { success: boolean; data?: Record<string, unknown>; error?: { code: string } } };
    };

    // Viewer blocked from POST /create (403)
    const viewerRes = await callApi({
      method: "POST",
      path: "/api/v1/autonomous-creator/create",
      body: { sync: true, produceVideo: false },
      user: { id: "viewer-1", email: "viewer@test.local", role: "viewer" },
    });
    assert.equal(viewerRes.handled, true);
    assert.equal(viewerRes.status, 403);

    // Owner triggers zero-config creation with empty body + Idempotency-Key
    const ownerCreate = await callApi({
      method: "POST",
      path: "/api/v1/autonomous-creator/create",
      body: { sync: true, produceVideo: false },
      headers: { "idempotency-key": `api-test-${Date.now()}` },
      user: { id: "owner-m811-a", email: "a@test.local", role: "owner" },
    });
    assert.equal(ownerCreate.status, 202);
    const createdJob = (ownerCreate.payload.data as { job: M811AutonomousJob }).job;
    assert.equal(createdJob.state, "COMPLETED");
    const createEcho = (ownerCreate.payload.data as { createDefaults?: { preferViralFormats: boolean; defaultAudioMode: string } })
      .createDefaults;
    assert.ok(createEcho, "CREATE response must echo createDefaults for /create pool pills");
    assert.equal(createEcho.preferViralFormats, true);
    assert.equal(createEcho.defaultAudioMode, "voice_and_music");

    // Cross-tenant GET job returns 403
    const crossTenant = await callApi({
      method: "GET",
      path: `/api/v1/autonomous-creator/jobs/${createdJob.jobId}`,
      user: { id: "owner-m811-b", email: "b@test.local", role: "owner" },
    });
    assert.equal(crossTenant.status, 403);
    assert.equal(crossTenant.payload.error?.code, "PERMISSION_DENIED");

    // Owner GET status returns completed count & history
    const statusRes = await callApi({
      method: "GET",
      path: "/api/v1/autonomous-creator/status",
      user: { id: "owner-m811-a", email: "a@test.local", role: "owner" },
    });
    assert.equal(statusRes.status, 200);
    assert.ok(Number(statusRes.payload.data?.totalCompleted ?? 0) >= 1);
    const createDefaults = (statusRes.payload.data as { createDefaults?: {
      preferViralFormats: boolean;
      defaultAudioMode: string;
      viralTopicsCount: number;
      viralRemainingTopicsCount: number;
      viralFormatCounts: { myth_vs_fact: number; quiz_reveal: number; surprising_number: number };
      viralRemainingFormatCounts: { myth_vs_fact: number; quiz_reveal: number; surprising_number: number };
    } } | undefined)?.createDefaults;
    assert.ok(createDefaults, "Expected createDefaults on Create status for idle /create strip");
    assert.equal(createDefaults.preferViralFormats, true);
    assert.equal(createDefaults.defaultAudioMode, "voice_and_music");
    assert.equal(
      (createDefaults as { viralPoolMode?: string }).viralPoolMode,
      "curated_rotate",
      "Valid 9:16 CREATE must advertise curated_rotate pool mode"
    );
    assert.ok(createDefaults.viralTopicsCount >= 15);
    assert.ok(
      typeof createDefaults.viralRemainingTopicsCount === "number" &&
        createDefaults.viralRemainingTopicsCount >= 0 &&
        createDefaults.viralRemainingTopicsCount <= createDefaults.viralTopicsCount,
      "Expected viralRemainingTopicsCount within viral pool size"
    );
    assert.ok(createDefaults.viralFormatCounts, "Expected viralFormatCounts on Create status");
    assert.equal(
      createDefaults.viralFormatCounts.myth_vs_fact +
        createDefaults.viralFormatCounts.quiz_reveal +
        createDefaults.viralFormatCounts.surprising_number,
      createDefaults.viralTopicsCount
    );
    assert.ok(
      createDefaults.viralRemainingFormatCounts,
      "Expected viralRemainingFormatCounts on Create status"
    );
    assert.equal(
      createDefaults.viralRemainingFormatCounts.myth_vs_fact +
        createDefaults.viralRemainingFormatCounts.quiz_reveal +
        createDefaults.viralRemainingFormatCounts.surprising_number,
      createDefaults.viralRemainingTopicsCount
    );
    setSharedM811AutonomousCreatorForTests(null);
  });

  it("9. Verifies Chemistry & Astronomy ontology/research + Knowledge Graph & Learning Memory feedback loop", () => {
    const chemTruth = buildM810SemanticTruth("Atomic Structure and pH Scale", "en");
    assert.equal(chemTruth.domain, "chemistry");
    const chemResearch = conductAutonomousResearch(chemTruth);
    assert.equal(chemResearch.fabricatedCitations, false);
    assert.ok(chemResearch.domainVerificationChecks.some((c) => c.checkId === "chem_bohr_ph_stoichiometry" && c.passed));

    const astroTruth = buildM810SemanticTruth("Solar System Orbits and Kepler Laws", "en");
    assert.equal(astroTruth.domain, "astronomy");
    const astroResearch = conductAutonomousResearch(astroTruth);
    assert.equal(astroResearch.fabricatedCitations, false);
    assert.ok(astroResearch.domainVerificationChecks.some((c) => c.checkId === "astro_kepler_escape_velocity" && c.passed));

    const tmpStore = fs.mkdtempSync(path.join(os.tmpdir(), "m811-kg-learn-"));
    const stats = recordJobToKnowledgeAndLearning({
      storeDir: tmpStore,
      jobId: "test_job_chem_1",
      topic: chemTruth.normalizedTopic,
      domain: chemTruth.domain,
      coreConcepts: chemResearch.establishedFacts,
      overallScore: 93.5,
      sceneCount: 3,
      totalDurationMs: 14200,
      visualFrameQa: {
        status: "PASSED",
        openingLuma: 34.5,
        openingNotBlack: true,
        avgSceneDelta: 18.2,
        scenesVisuallyDistinct: true,
        motionDelta: 4.1,
        motionDetected: true,
        sampledTimestampsSec: [0, 1, 2.2, 3, 9, 15],
        warnings: [],
        checkedAt: new Date().toISOString(),
      },
    });
    assert.ok(stats.knowledgeNodesCount >= 4);
    assert.ok(stats.knowledgeEdgesCount >= 3);
    assert.equal(stats.learningEntriesCount, 1);

    const loadedStats = loadLearningDomainStats(tmpStore);
    assert.equal(loadedStats.chemistry?.runs, 1);
    assert.equal(loadedStats.chemistry?.avgScore, 93.5);
    assert.equal(loadedStats.chemistry?.visualQaPassRate, 1);

    const sel = selectAutonomousTopic({
      queuePath: path.join(tmpStore, "queue.json"),
      producedTopics: [{ topic: chemTruth.normalizedTopic, normalizedTopic: chemTruth.normalizedTopic, domain: "chemistry" }],
      learningDomainStats: loadedStats,
    });
    assert.notEqual(sel.domain, "chemistry", "Learning-guided diversity rotates away from just-produced chemistry domain");
  });

  it("10. Verifies autonomous research domain facts for Wave 30 STEM topics (Dijkstra, Fourier, Ideal Gas Law, Simple Pendulum)", () => {
    const cases: Array<{
      topic: string;
      expectedDomain: string;
      expectedCheckId: string;
      factPattern: RegExp;
    }> = [
      {
        topic: "Dijkstra Shortest Path",
        expectedDomain: "algorithms",
        expectedCheckId: "algo_dijkstra_non_negative_weights",
        factPattern: /O\(\(V \+ E\) log V\)|non-negative/i,
      },
      {
        topic: "Fourier Transform",
        expectedDomain: "mathematics",
        expectedCheckId: "math_fourier_fft_nyquist",
        factPattern: /FFT|Nyquist/i,
      },
      {
        topic: "Ideal Gas Law",
        expectedDomain: "chemistry",
        expectedCheckId: "chem_ideal_gas_pv_nrt",
        factPattern: /PV = nRT|8\.314462618/i,
      },
      {
        topic: "Simple Pendulum",
        expectedDomain: "physics",
        expectedCheckId: "phys_pendulum_period_energy",
        factPattern: /2\*pi\*sqrt\(L\/g\)|mechanical energy/i,
      },
    ];

    for (const c of cases) {
      const truth = buildM810SemanticTruth(c.topic, "en");
      assert.equal(truth.domain, c.expectedDomain, `Expected ${c.topic} domain to be ${c.expectedDomain}`);
      const research = conductAutonomousResearch(truth);
      assert.equal(research.domain, c.expectedDomain);
      assert.equal(research.fabricatedCitations, false);
      assert.ok(research.establishedFacts.length >= 3, `Expected >= 3 verified facts for ${c.topic}`);
      assert.ok(
        research.establishedFacts.some((f) => c.factPattern.test(f)),
        `Expected verified fact matching ${c.factPattern} for ${c.topic}`
      );
      assert.ok(
        research.domainVerificationChecks.some((chk) => chk.checkId === c.expectedCheckId && chk.passed),
        `Expected passing check ${c.expectedCheckId} for ${c.topic}`
      );
      assert.ok(research.domainVerificationChecks.every((chk) => chk.passed));
    }
  });

  it("11. Produces 66 consecutive unique autonomous topics with zero duplicates and honors Knowledge Graph deduplication when job history is empty", () => {
    const dir = tmpDir("m811-66-unique-");
    const queuePath = path.join(dir, "queue.json");
    const storeDir = path.join(dir, "kg-store");

    const selectedNormalized: string[] = [];
    const selectedRaw: string[] = [];

    for (let i = 0; i < 66; i++) {
      // Simulate empty job history (previouslyProduced = []) so deduplication relies solely on knowledge_graph.json
      const kgProduced = loadProducedTopicsFromKnowledgeGraph(storeDir);
      const sel = selectAutonomousTopic({
        queuePath,
        producedTopics: kgProduced,
      });

      assert.equal(sel.trendingClaimed, false);
      assert.equal(sel.rotationUsed, false, `Unexpected rotation on run ${i + 1}/66 (selected "${sel.normalizedTopic}")`);
      assert.ok(
        !selectedNormalized.includes(sel.normalizedTopic.toLowerCase()),
        `Duplicate normalized topic "${sel.normalizedTopic}" selected on run ${i + 1}/66`
      );

      selectedNormalized.push(sel.normalizedTopic.toLowerCase());
      selectedRaw.push(sel.selectedTopic);

      // Persist the selected topic into knowledge_graph.json as a completed job would
      recordJobToKnowledgeAndLearning({
        storeDir,
        jobId: `sim_job_${i + 1}`,
        topic: sel.normalizedTopic,
        domain: sel.domain,
        coreConcepts: [`concept_${i + 1}`],
        overallScore: 92,
        sceneCount: 3,
        totalDurationMs: 12000,
        visualFrameQa: null,
      });
    }

    assert.equal(selectedNormalized.length, 66);
    assert.equal(new Set(selectedNormalized).size, 66, `Expected 66/66 unique topics, got: ${selectedRaw.join(", ")}`);

    // Explicitly verify loadProducedTopicsFromKnowledgeGraph prevents repeating a topic even when previouslyProduced is empty
    const isolatedStore = path.join(dir, "kg-isolated");
    const firstPick = selectAutonomousTopic({
      queuePath: path.join(dir, "queue-isolated.json"),
      producedTopics: [],
    });
    recordJobToKnowledgeAndLearning({
      storeDir: isolatedStore,
      jobId: "kg_only_job_1",
      topic: firstPick.normalizedTopic,
      domain: firstPick.domain,
      coreConcepts: ["core_concept_1"],
      overallScore: 90,
      sceneCount: 3,
      totalDurationMs: 10000,
      visualFrameQa: null,
    });

    const kgOnlyProduced = loadProducedTopicsFromKnowledgeGraph(isolatedStore);
    assert.ok(
      kgOnlyProduced.some((p) => p.normalizedTopic.toLowerCase() === firstPick.normalizedTopic.toLowerCase()),
      "Expected persisted topic to be loaded from knowledge_graph.json"
    );

    const secondPick = selectAutonomousTopic({
      queuePath: path.join(dir, "queue-isolated.json"),
      producedTopics: [...[], ...kgOnlyProduced],
    });
    assert.notEqual(
      secondPick.normalizedTopic.toLowerCase(),
      firstPick.normalizedTopic.toLowerCase(),
      "Expected loadProducedTopicsFromKnowledgeGraph to prevent repeating topic when job history is empty"
    );
  });

  it("12. Verifies semantic routing & autonomous research domain facts for Wave 37 STEM topics (Bayes Theorem, Black Hole Event Horizon, DNA Replication, PageRank Algorithm)", () => {
    const cases: Array<{
      topic: string;
      expectedNormalized: string;
      expectedDomain: string;
      expectedCheckId: string;
      factPattern: RegExp;
    }> = [
      {
        topic: "Bayes Theorem",
        expectedNormalized: "Bayes Theorem",
        expectedDomain: "mathematics",
        expectedCheckId: "math_bayes_posterior_base_rate",
        factPattern: /P\(A\|B\)|16\.7%/i,
      },
      {
        topic: "Black Hole Event Horizon",
        expectedNormalized: "Black Hole Event Horizon",
        expectedDomain: "astronomy",
        expectedCheckId: "astro_black_hole_schwarzschild",
        factPattern: /Schwarzschild|2GM \/ c\^2|8\.87 mm/i,
      },
      {
        topic: "DNA Replication",
        expectedNormalized: "DNA Replication",
        expectedDomain: "biology",
        expectedCheckId: "bio_base_pairing_polarity",
        factPattern: /semi-conservative|5' to 3'|Okazaki/i,
      },
      {
        topic: "PageRank Algorithm",
        expectedNormalized: "PageRank Algorithm",
        expectedDomain: "algorithms",
        expectedCheckId: "algo_pagerank_markov_damping",
        factPattern: /d = 0\.85|Markov chain|PR\(u\)/i,
      },
      {
        topic: "Fibonacci and Golden Ratio",
        expectedNormalized: "Fibonacci and Golden Ratio",
        expectedDomain: "mathematics",
        expectedCheckId: "math_fibonacci_golden_ratio",
        factPattern: /1\.618033|137\.508|F\(n-1\) \+ F\(n-2\)/i,
      },
      {
        topic: "CRISPR Gene Editing",
        expectedNormalized: "CRISPR Gene Editing",
        expectedDomain: "biology",
        expectedCheckId: "bio_crispr_cas9_pam_repair",
        factPattern: /5'-NGG-3'|Cas9|NHEJ/i,
      },
      {
        topic: "Quantum Entanglement",
        expectedNormalized: "Quantum Entanglement",
        expectedDomain: "physics",
        expectedCheckId: "phys_quantum_entanglement_bell_no_ftl",
        factPattern: /Bell state|2\.828|No-Communication Theorem/i,
      },
      {
        topic: "Game Theory Prisoner Dilemma",
        expectedNormalized: "Game Theory Prisoner Dilemma",
        expectedDomain: "mathematics",
        expectedCheckId: "math_game_theory_nash_equilibrium",
        factPattern: /Nash Equilibrium|Tit-for-Tat|dominant strategy/i,
      },
      {
        topic: "Double Slit Experiment",
        expectedNormalized: "Double Slit Experiment",
        expectedDomain: "physics",
        expectedCheckId: "phys_double_slit_interference_duality",
        factPattern: /d \* sin\(theta\) = m \* lambda|psi_1 \+ psi_2|decoherence/i,
      },
      {
        topic: "Neural Attention Transformer",
        expectedNormalized: "Neural Attention Transformer",
        expectedDomain: "ai",
        expectedCheckId: "ai_transformer_scaled_dot_product_attention",
        factPattern: /softmax\(\(Q K\^T\) \/ sqrt\(d_k\)\)|Multi-Head Attention/i,
      },
      {
        topic: "RSA Public Key Encryption",
        expectedNormalized: "RSA Public Key Encryption",
        expectedDomain: "cryptography",
        expectedCheckId: "crypto_rsa_prime_factorization_modular",
        factPattern: /phi\(n\) = \(p - 1\)\(q - 1\)|c = m\^e mod n|factorization/i,
      },
      {
        topic: "Chaos Theory Butterfly Effect",
        expectedNormalized: "Chaos Theory Butterfly Effect",
        expectedDomain: "physics",
        expectedCheckId: "phys_chaos_lorenz_lyapunov",
        factPattern: /Lorenz|sigma = 10|Lyapunov|Butterfly Effect/i,
      },
    ];

    for (const c of cases) {
      const truth = buildM810SemanticTruth(c.topic, "en");
      assert.equal(truth.normalizedTopic, c.expectedNormalized, `Expected ${c.topic} normalizedTopic to be ${c.expectedNormalized}`);
      assert.equal(truth.domain, c.expectedDomain, `Expected ${c.topic} domain to be ${c.expectedDomain}`);
      const research = conductAutonomousResearch(truth);
      assert.equal(research.domain, c.expectedDomain);
      assert.equal(research.fabricatedCitations, false);
      assert.ok(research.establishedFacts.length >= 3, `Expected >= 3 verified facts for ${c.topic}`);
      assert.ok(
        research.establishedFacts.some((f) => c.factPattern.test(f)),
        `Expected verified fact matching ${c.factPattern} for ${c.topic}`
      );
      assert.ok(
        research.domainVerificationChecks.some((chk) => chk.checkId === c.expectedCheckId && chk.passed),
        `Expected passing check ${c.expectedCheckId} for ${c.topic}`
      );
      assert.ok(research.domainVerificationChecks.every((chk) => chk.passed));
    }
  });

  it("13. Generates non-empty Vietnamese TikTok metadata with #MathBits, core tags, and domain hashtags for all 66 curated catalog topics", async () => {
    assert.equal(AUTONOMOUS_CURATED_CATALOG.length, 66, "Expected 66 topics in AUTONOMOUS_CURATED_CATALOG");

    const expectedDomainTag: Record<string, string> = {
      cryptography: "Bitcoin",
      ai: "TriTueNhanTao",
      algorithms: "ThuatToan",
      biology: "SinhHoc",
      physics: "VatLy",
      mathematics: "ToanHoc",
      chemistry: "HoaHoc",
      astronomy: "ThienVanHoc",
    };

    const topicSpecificDescriptionChecks: Record<string, RegExp> = {
      "Bayes Theorem": /Bayes/i,
      "Black Hole Event Horizon": /Hố Đen|Schwarzschild/i,
      "PageRank Algorithm": /PageRank/i,
      "Fourier Transform": /Fourier/i,
      "Ideal Gas Law": /PV = nRT|khí lý tưởng/i,
      "Simple Pendulum": /con lắc/i,
      "Dijkstra Shortest Path": /Dijkstra/i,
      "Newtonian Mechanics": /Newton/i,
      "Atomic Structure and pH Scale": /pH|Bohr|Carbon/i,
      "Solar System Orbits and Kepler Laws": /Hệ Mặt Trời|Kepler|Sao Mộc/i,
      "Fibonacci and Golden Ratio": /Fibonacci|1\.618|Tỷ lệ Vàng/i,
      "CRISPR Gene Editing": /CRISPR|Cas9|PAM/i,
      "Quantum Entanglement": /Vướng víu Lượng tử|Bell/i,
      "Game Theory Prisoner Dilemma": /Lý thuyết Trò chơi|Cân bằng Nash|Tù nhân/i,
      "Double Slit Experiment": /Thí nghiệm Hai Khe|giao thoa|sóng-hạt/i,
      "Neural Attention Transformer": /Transformer|Self-Attention|Multi-Head/i,
      "RSA Public Key Encryption": /RSA|số nguyên tố|m\^e mod n/i,
      "Chaos Theory Butterfly Effect": /Hiệu ứng Cánh bướm|Lorenz|Lyapunov/i,
    };

    const viDiacriticRe = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

    for (const entry of AUTONOMOUS_CURATED_CATALOG) {
      const truth = buildM810SemanticTruth(entry.topic, entry.language);
      const research = conductAutonomousResearch(truth);
      const mockExperience = {
        title: entry.topic,
        topic: entry.topic,
        domain: entry.domain,
        scenes: [
          {
            sceneId: "scene_1",
            title: entry.topic,
            purpose: `Explain ${entry.topic}`,
            durationSec: 8,
            subtitleCues: [],
            narration: { text: `Explain ${entry.topic}` },
          },
          {
            sceneId: "scene_2",
            title: `${entry.topic} mechanism`,
            purpose: `Mechanism of ${entry.topic}`,
            durationSec: 8,
            subtitleCues: [],
            narration: { text: `Mechanism of ${entry.topic}` },
          },
          {
            sceneId: "scene_3",
            title: `${entry.topic} summary`,
            purpose: `Summary of ${entry.topic}`,
            durationSec: 8,
            subtitleCues: [],
            narration: { text: `Summary of ${entry.topic}` },
          },
        ],
        timeline: { totalEstimatedDurationSec: 24 },
      } as unknown as M87ComposedExperience;

      const integration = await runM31TikTokIntegration({
        experience: mockExperience,
        research,
        locale: "vi",
      });

      const meta = integration.distribution.tiktokMetadata;
      const expectedTag =
        entry.domain === "cryptography" && !/bitcoin/i.test(entry.topic)
          ? "MatMaHoc"
          : expectedDomainTag[entry.domain];
      assert.ok(expectedTag, `Missing expected domain tag mapping for domain "${entry.domain}"`);
      assert.equal(
        resolveTikTokDomainHashtag(entry.domain, entry.topic, "vi"),
        expectedTag,
        `Unexpected resolved domain tag for "${entry.topic}" (${entry.domain})`
      );

      assert.equal(meta.status, "DERIVED", `Expected DERIVED TikTok metadata for "${entry.topic}"`);
      assert.ok(meta.title.trim().length > 0 && meta.title.includes("MathBits"), `Invalid title for "${entry.topic}": ${meta.title}`);
      assert.ok(meta.description.trim().length > 20, `Empty/short description for "${entry.topic}": ${meta.description}`);
      assert.match(meta.description, viDiacriticRe, `Expected Vietnamese diacritics in description for "${entry.topic}"`);

      assert.ok(meta.hashtags.includes("MathBits"), `Missing #MathBits for "${entry.topic}"`);
      assert.ok(meta.hashtags.includes("HocCungTikTok"), `Missing #HocCungTikTok for "${entry.topic}"`);
      assert.ok(meta.hashtags.includes("KienThucThuVi"), `Missing #KienThucThuVi for "${entry.topic}"`);
      assert.ok(meta.hashtags.includes("STEM"), `Missing #STEM for "${entry.topic}"`);
      assert.ok(
        meta.hashtags.includes(expectedTag),
        `Missing domain hashtag #${expectedTag} for "${entry.topic}" (got: ${meta.hashtags.join(", ")})`
      );

      const descPattern = topicSpecificDescriptionChecks[entry.topic];
      if (descPattern) {
        assert.match(
          meta.description,
          descPattern,
          `Expected topic-specific Vietnamese description matching ${descPattern} for "${entry.topic}", got: ${meta.description}`
        );
      }
    }
  });

  it("13. resolveCoverAccentColor maps STEM domains cleanly to minimalist cover accent colors", () => {
    assert.equal(resolveCoverAccentColor("astronomy"), "#F59E0B");
    assert.equal(resolveCoverAccentColor("cryptography"), "#F59E0B");
    assert.equal(resolveCoverAccentColor("biology"), "#10B981");
    assert.equal(resolveCoverAccentColor("chemistry"), "#FB7185");
    assert.equal(resolveCoverAccentColor("ai"), "#A78BFA");
    assert.equal(resolveCoverAccentColor("machine_learning"), "#A78BFA");
    assert.equal(resolveCoverAccentColor("Machine Learning"), "#A78BFA");
    assert.equal(resolveCoverAccentColor("mathematics"), "#A78BFA");
    assert.equal(resolveCoverAccentColor("algorithms"), "#38BDF8");
    assert.equal(resolveCoverAccentColor("physics"), "#38BDF8");
    assert.equal(resolveCoverAccentColor(undefined), "#38BDF8");
    assert.equal(resolveCoverAccentColor("unknown_domain"), "#38BDF8");
  });

  it("14. buildMusicAttribution formats CC BY 4.0 creditLine for Incompetech and metadata for other providers", () => {
    const incomp = buildMusicAttribution({
      title: "Volatile Reaction",
      provider: "incompetech",
      author: "Kevin MacLeod (incompetech.com)",
      license: "Creative Commons Attribution 4.0 International (CC BY 4.0)",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      sourceUrl: "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400039",
    });
    assert.ok(incomp);
    assert.equal(incomp.title, "Volatile Reaction");
    assert.equal(incomp.provider, "incompetech");
    assert.match(incomp.license, /CC BY 4\.0/);
    assert.equal(
      incomp.sourceUrl,
      "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400039"
    );
    assert.equal(
      incomp.creditLine,
      "Music: Volatile Reaction by Kevin MacLeod (incompetech.com) — CC BY 4.0"
    );

    const incompDefaultLicense = buildMusicAttribution({
      title: "Clash Defiant",
      provider: "incompetech",
    });
    assert.ok(incompDefaultLicense);
    assert.equal(incompDefaultLicense.license, "CC BY 4.0");
    assert.equal(
      incompDefaultLicense.creditLine,
      "Music: Clash Defiant by Kevin MacLeod (incompetech.com) — CC BY 4.0"
    );

    const pixabay = buildMusicAttribution({
      title: "Distant",
      provider: "pixabay",
      author: "UNIVERSEHERO",
      license: "Pixabay Content License",
      sourceUrl: "https://pixabay.com/music/cinematic-distant-110409/",
    });
    assert.ok(pixabay);
    assert.equal(pixabay.title, "Distant");
    assert.equal(pixabay.provider, "pixabay");
    assert.equal(pixabay.license, "Pixabay Content License");
    assert.equal(pixabay.creditLine, null);

    assert.equal(buildMusicAttribution({}), null);
  });

  it("15. pruneStaleTempExports only removes stale m89_export_* dirs and preserves valid artifacts/<jobId> outputs", () => {
    const root = tmpDir("m811-prune-");
    const storeDir = path.join(root, "m811_autonomous");
    const m89ExportsDir = path.join(root, "m89_exports");

    // Missing m89_exports returns 0 safely
    fs.mkdirSync(storeDir, { recursive: true });
    assert.equal(pruneStaleTempExports(storeDir, 60_000), 0);

    // Create valid job artifacts in storeDir/artifacts/<jobId>/ with old timestamps
    const jobArtifactDir = path.join(storeDir, "artifacts", "m811_job_valid_1");
    fs.mkdirSync(jobArtifactDir, { recursive: true });
    const artifactFiles = [
      path.join(jobArtifactDir, "experience.mp4"),
      path.join(jobArtifactDir, "cover.png"),
      path.join(jobArtifactDir, "quality_and_provenance.json"),
    ];
    const oldTime = new Date(Date.now() - 5 * 60 * 60 * 1000);
    for (const f of artifactFiles) {
      fs.writeFileSync(f, "valid-artifact", "utf8");
      fs.utimesSync(f, oldTime, oldTime);
    }
    fs.utimesSync(jobArtifactDir, oldTime, oldTime);

    // Populate sibling m89_exports with stale temp dir, fresh temp dir, non-temp dir, and JSON state files
    const staleTempDir = path.join(m89ExportsDir, "m89_export_stale_1");
    const freshTempDir = path.join(m89ExportsDir, "m89_export_fresh_1");
    const otherDir = path.join(m89ExportsDir, "custom_keep_dir");
    const historyFile = path.join(m89ExportsDir, "m89_export_history.json");
    const profilesFile = path.join(m89ExportsDir, "m89_export_profiles.json");

    fs.mkdirSync(staleTempDir, { recursive: true });
    fs.writeFileSync(path.join(staleTempDir, "temp.mp4"), "stale", "utf8");
    fs.utimesSync(staleTempDir, oldTime, oldTime);

    fs.mkdirSync(freshTempDir, { recursive: true });
    fs.writeFileSync(path.join(freshTempDir, "temp.mp4"), "fresh", "utf8");

    fs.mkdirSync(otherDir, { recursive: true });
    fs.utimesSync(otherDir, oldTime, oldTime);

    fs.writeFileSync(historyFile, "[]", "utf8");
    fs.utimesSync(historyFile, oldTime, oldTime);
    fs.writeFileSync(profilesFile, "[]", "utf8");
    fs.utimesSync(profilesFile, oldTime, oldTime);

    const removed = pruneStaleTempExports(storeDir, 2 * 60 * 60 * 1000);
    assert.equal(removed, 1, "Expected exactly 1 stale m89_export_* directory to be pruned");
    assert.equal(fs.existsSync(staleTempDir), false, "Expected stale m89_export_* directory to be removed");
    assert.equal(fs.existsSync(freshTempDir), true, "Expected fresh m89_export_* directory to be preserved");
    assert.equal(fs.existsSync(otherDir), true, "Expected non-m89_export_* directory to be preserved");
    assert.equal(fs.existsSync(historyFile), true, "Expected m89_export_history.json file to be preserved");
    assert.equal(fs.existsSync(profilesFile), true, "Expected m89_export_profiles.json file to be preserved");

    for (const f of artifactFiles) {
      assert.equal(fs.existsSync(f), true, `Expected valid artifact ${path.basename(f)} to be preserved`);
    }
  });

  it("16. Pool exhaustion never repeats a produced topic and fails loudly with TopicPoolExhaustedError", () => {
    const dir = tmpDir("m811-pool-exhaust-");
    const queuePath = path.join(dir, "queue.json");
    const produced: Array<{ topic: string; normalizedTopic: string; domain: string }> = [];
    const seen: string[] = [];
    let thrown: unknown = null;

    for (let i = 0; i < 100 && thrown === null; i++) {
      let sel: ReturnType<typeof selectAutonomousTopic> | null = null;
      try {
        sel = selectAutonomousTopic({ queuePath, producedTopics: produced });
      } catch (err) {
        thrown = err;
        break;
      }
      assert.equal(sel.rotationUsed, false, `Rotation must never be used (pick ${i + 1})`);
      assert.ok(
        !seen.includes(sel.normalizedTopic.toLowerCase()),
        `Duplicate topic "${sel.normalizedTopic}" selected on pick ${i + 1}`
      );
      seen.push(sel.normalizedTopic.toLowerCase());
      produced.push({ topic: sel.selectedTopic, normalizedTopic: sel.normalizedTopic, domain: sel.domain });
    }

    assert.ok(thrown instanceof Error, "Expected selection to throw once every candidate was already produced");
    assert.equal((thrown as Error).name, "TopicPoolExhaustedError");
    assert.match((thrown as Error).message, /TOPIC_POOL_EXHAUSTED/);
    assert.ok(seen.length >= 66, `Expected at least 66 unique topics before exhaustion, got ${seen.length}`);
    assert.equal(new Set(seen).size, seen.length, "Every pick before exhaustion must be unique");
  });

  it("17. Website create route forwards audioMode & preferViralFormats and rejects invalid audioMode", async () => {
    const apiStore = tmpDir("m811-route-opts-");
    const service = makeService(apiStore);
    setSharedM811AutonomousCreatorForTests(service);
    const captured: Array<Record<string, unknown>> = [];
    const original = service.triggerAutonomousCreate.bind(service);
    service.triggerAutonomousCreate = async (opts) => {
      captured.push({ ...opts });
      return original({ ...opts, produceVideo: false, async: false });
    };
    const db = new DatabaseSync(":memory:");
    const owner = { id: "owner-route-opts", email: "o@test.local", role: "owner" as const };
    const call = async (body: unknown) => {
      let status = 200;
      let payload: unknown = null;
      const res = {
        status(code: number) {
          status = code;
          return this;
        },
        json(data: unknown) {
          payload = data;
        },
      };
      const handled = await handleM69V1Request(
        db,
        {
          method: "POST",
          path: "/api/v1/autonomous-creator/create",
          body,
          headers: { "idempotency-key": `route-opts-${Math.random().toString(36).slice(2)}` },
          user: owner,
        },
        res
      );
      assert.equal(handled, true);
      return {
        status,
        payload: payload as {
          success: boolean;
          error?: { code: string };
          data?: { createDefaults?: { preferViralFormats: boolean; defaultAudioMode: string } };
        },
      };
    };

    const bad = await call({ sync: true, produceVideo: false, audioMode: "surround_sound" });
    assert.equal(bad.status, 400);
    assert.equal(bad.payload.success, false);
    assert.equal(bad.payload.error?.code, "VALIDATION_ERROR");
    assert.equal(captured.length, 0, "Invalid audioMode must not reach the creator");

    const ok = await call({ sync: true, produceVideo: false, audioMode: "voice_and_music", preferViralFormats: true });
    assert.equal(ok.payload.success, true);
    assert.equal(captured.length, 1);
    assert.equal(captured[0].audioMode, "voice_and_music");
    assert.equal(captured[0].preferViralFormats, true);
    assert.ok(ok.payload.data?.createDefaults, "Expected createDefaults echo on CREATE");
    assert.equal(ok.payload.data?.createDefaults?.preferViralFormats, true);

    const defaults = await call({ sync: true, produceVideo: false });
            assert.equal(defaults.payload.success, true);
            assert.equal(captured[1].audioMode, undefined);
            assert.equal(captured[1].preferViralFormats, undefined);
            assert.ok(defaults.payload.data?.createDefaults, "Empty-body CREATE must still echo createDefaults");

            const extended = await call({
              sync: true,
              produceVideo: false,
              durationTargetSec: 40,
              language: "en",
              sceneCount: 3,
              audioMode: "voice_only",
              preferViralFormats: false,
            });
            assert.equal(extended.payload.success, true);
            assert.equal(captured[2].durationTargetSec, 40);
            assert.equal(captured[2].language, "en");
            assert.equal(captured[2].sceneCount, 3);
            assert.equal(captured[2].audioMode, "voice_only");
            assert.equal(captured[2].preferViralFormats, false);

            const invalidDuration = await call({ sync: true, produceVideo: false, durationTargetSec: 8, sceneCount: 8 });
            assert.equal(invalidDuration.status, 400);
            assert.equal(invalidDuration.payload.error?.code, "VALIDATION_ERROR");
            assert.equal(captured.length, 3, "Invalid duration/scene combo must not reach the creator");
          });

      it("18. M8.11 production options are persisted and propagated through M8.10 (40s/English/music-only/3 scenes)", async () => {
        const dir = tmpDir("m811-options-");
        const service = makeService(dir);
        const res = await service.triggerAutonomousCreate({
          tenantId: "tenant-options",
          ownerId: "owner-options",
          topic: "Merge Sort Algorithm",
          async: false,
          produceVideo: false,
          durationTargetSec: 40,
          language: "en",
          sceneCount: 3,
          audioMode: "music_only",
          preferViralFormats: true,
        });

        assert.equal(res.job.state, "COMPLETED", `Expected completed job, got ${res.job.state}: ${res.job.error?.message}`);
        assert.equal(res.job.requestOptions?.durationTargetSec, 40);
        assert.equal(res.job.requestOptions?.language, "en");
        assert.equal(res.job.requestOptions?.sceneCount, 3);
        assert.equal(res.job.requestOptions?.audioMode, "music_only");
        assert.equal(res.job.requestOptions?.preferViralFormats, true);
        assert.equal(res.job.sceneCount, 3);
        assert.equal(res.job.audioSubtitleStatus.requestedAudioMode, "music_only");
        assert.equal(res.job.audioSubtitleStatus.audioMode, "music_only");
        assert.equal(res.job.audioSubtitleStatus.status, "MUSIC_ONLY");
      });

      it("19. M8.11 rejects invalid/missing-option combinations without silently substituting defaults", async () => {
        const dir = tmpDir("m811-invalid-options-");
        const service = makeService(dir);
        const base = {
          tenantId: "tenant-invalid-options",
          ownerId: "owner-invalid-options",
          topic: "Merge Sort Algorithm",
          async: false,
          produceVideo: false,
        };

        await assert.rejects(
          () => service.triggerAutonomousCreate({ ...base, durationTargetSec: 8, sceneCount: 8 }),
          /M811_SCENE_DURATION_CONSTRAINT/
        );
        await assert.rejects(
          () => service.triggerAutonomousCreate({ ...base, language: "fr" }),
          /M811_INVALID_LANGUAGE/
        );
        await assert.rejects(
          () => service.triggerAutonomousCreate({ ...base, audioMode: "surround_sound" }),
          /M811_INVALID_AUDIO_MODE/
        );
        await assert.rejects(
          () => service.triggerAutonomousCreate({ ...base, sceneCount: "2.5" }),
          /M811_INVALID_SCENE_COUNT/
        );

        const defaults = normalizeM811CreateOptions({});
            assert.equal(defaults.durationTargetSec, 90); // mặc định 90s (Abigail 2026-12-15), không còn 18s
            assert.equal(defaults.durationExplicit, false);
            assert.equal(defaults.sceneCountExplicit, false);
            assert.equal(normalizeM811CreateOptions({ durationTargetSec: 30 }).durationExplicit, true);
            assert.equal(defaults.language, "vi");
            assert.equal(defaults.sceneCount, 15);
            assert.equal(defaults.durationTargetSec / defaults.sceneCount, 6);

            for (const duration of [18, 40, 60]) {
              const normalized = normalizeM811CreateOptions({
                durationTargetSec: duration,
                language: "en",
                sceneCount: 3,
                audioMode: "music_only",
              });
              assert.equal(normalized.durationTargetSec, duration);
              assert.equal(normalized.language, "en");
              assert.equal(normalized.sceneCount, 3);
              assert.equal(normalized.audioMode, "music_only");
              assert.ok(normalized.durationTargetSec / normalized.sceneCount >= 1.5);
            }
          });

          it("20. M8.11 explicit sceneCount is honored or explicitly warned, never silently dropped", async () => {
            const dir = tmpDir("m811-scene-count-");
            const service = makeService(dir);
            const res = await service.triggerAutonomousCreate({
              tenantId: "tenant-scene-count",
              ownerId: "owner-scene-count",
              topic: "Merge Sort Algorithm",
              async: false,
              produceVideo: false,
              durationTargetSec: 40,
              language: "vi",
              sceneCount: 5,
              audioMode: "music_only",
            });

            assert.equal(res.job.state, "COMPLETED");
                        if (res.job.sceneCount !== 5) {
                          assert.ok(
                            res.job.warnings.some((w) => w.includes("SCENE_COUNT_MISMATCH")),
                            `Expected explicit SCENE_COUNT_MISMATCH warning when M8.10 cannot honor sceneCount=5, got: ${JSON.stringify(res.job.warnings)}`
                          );
                        }
                      });

                      it("21. VOICE_ONLY fails explicitly when TTS is unavailable and records the unsatisfied audio state", async () => {
                        const dir = tmpDir("m811-voice-only-tts-");
                        const service = makeService(dir);
                        const restoreRenderLoad = reduceRenderLoad();
                        let res;
                        try {
                          res = await service.triggerAutonomousCreate({
                          tenantId: "tenant-voice-only-tts",
                          ownerId: "owner-voice-only-tts",
                          topic: "Merge Sort Algorithm",
                          async: false,
                          produceVideo: true,
                          durationTargetSec: 18,
                          language: "en",
                          sceneCount: 3,
                          audioMode: "voice_only",
                          _testTtsUnavailable: true,
                          });
                        } finally {
                          restoreRenderLoad();
                        }

                        assert.equal(res.job.state, "FAILED");
                        assert.match(res.job.error?.message ?? "", /AUDIO_MODE_UNSATISFIABLE/);
                        assert.equal(res.job.audioSubtitleStatus.status, "AUDIO_MODE_UNSATISFIABLE");
                        assert.equal(res.job.audioSubtitleStatus.actualAudioMode, null);
                        assert.equal(res.job.audioSubtitleStatus.voiceUsed, false);
                        assert.equal(res.job.audioSubtitleStatus.narrationTracks, 0);
                        assert.equal(res.job.audioSubtitleStatus.audioValidation?.satisfied, false);
                        assert.equal(res.job.audioSubtitleStatus.audioValidation?.degraded, true);
                        assert.equal(res.job.audioSubtitleStatus.audioValidation?.actualMode, null);
            assert.equal(res.job.audioSubtitleStatus.fallbackReason, "AUDIO_MODE_UNSATISFIABLE");
            assert.equal(res.job.audioSubtitleStatus.audioValidation?.fallbackReason, "AUDIO_MODE_UNSATISFIABLE");
                        assert.ok(
                          res.job.warnings.some((w) => w.includes("AUDIO_MODE_UNSATISFIABLE")),
                          `Expected explicit audio-unsatisfiable warning, got: ${JSON.stringify(res.job.warnings)}`
                        );
                      });
                    });
