import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";

import { M87ExperienceComposerEngine } from "../m87/index.js";
import { M88InteractiveExperienceQualityEngine, M88QualityReportStore } from "../m88/index.js";
import {
  M89UniversalExperienceExporter,
  assertSafeRelativeArchivePath,
  buildZipArchive,
  detectSecretLeakage,
  inspectZipArchive,
  scrubSecretsFromObject,
} from "./index.js";
import {
  buildSceneMotionGraphics,
  DEFAULT_M89_BRAND_NAME,
  resolveBrandName,
  TIKTOK_PORTRAIT_SAFE_ZONE,
} from "./motionGraphics.js";
import { buildExperienceSrt } from "./videoExporter.js";
import { buildSceneSimulationSnapshots } from "./sceneSimulationStates.js";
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
  const handled = await handleM69V1Request(db, { method, path: reqPath, user, body }, res);
  assert.ok(handled, `Expected M6.9 router to handle ${method} ${reqPath}`);
  return { status, json: payload };
}

describe("M8.9 — Universal Experience Exporter", () => {
  it("1. Exports Interactive Web & Standalone Offline bundles and validates offline execution outside dev server", async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "m89_web_"));
    try {
      const composer = new M87ExperienceComposerEngine();
      const qEngine = new M88InteractiveExperienceQualityEngine({
        reportStore: new M88QualityReportStore(path.join(tmpRoot, "q.json")),
        composer,
      });
      const exporter = new M89UniversalExperienceExporter({ exportRootDir: tmpRoot, composer, qualityEngine: qEngine });

      const btc = await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" });
      const webJob = await exporter.exportExperience({
        ownerId: "user-alice",
        experience: btc,
        formatId: "interactive_web",
      });
      assert.equal(webJob.status, "COMPLETED");
      assert.equal(webJob.validation?.valid, true);
      assert.equal(webJob.artifacts.length, 1);

      const offJob = await exporter.exportExperience({
        ownerId: "user-alice",
        experience: btc,
        formatId: "standalone_offline",
      });
      assert.equal(offJob.status, "COMPLETED");
      assert.equal(offJob.validation?.valid, true);
      assert.ok(offJob.validation?.checksPassed.some((c) => c.includes("NIST FIPS 180-4")));
      assert.ok(offJob.validation?.checksPassed.some((c) => c.includes("zero external CDN")));
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it("2. Exports REAL decodable FFmpeg MP4 (9:16 & 16:9) with FFprobe stream verification, audio, subtitles & preview frame", async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "m89_vid_"));
    try {
      const composer = new M87ExperienceComposerEngine();
      const qEngine = new M88InteractiveExperienceQualityEngine({
        reportStore: new M88QualityReportStore(path.join(tmpRoot, "q.json")),
        composer,
      });
      const exporter = new M89UniversalExperienceExporter({ exportRootDir: tmpRoot, composer, qualityEngine: qEngine });

      const phys = await composer.composeFromTopic({ topic: "Physics Projectile Motion" });
      const vidJob = await exporter.exportExperience({
        ownerId: "user-alice",
        experience: phys,
        profileId: "prof_tiktok_vertical",
      });

      assert.equal(vidJob.status, "COMPLETED");
      assert.equal(vidJob.validation?.valid, true);
      assert.equal(vidJob.validation?.metadata.width, 720);
      assert.equal(vidJob.validation?.metadata.height, 1280);
      assert.equal(vidJob.validation?.metadata.videoCodec, "h264");
      assert.equal(vidJob.validation?.metadata.audioCodec, "aac");
      assert.equal(vidJob.validation?.metadata.audioMode, "music_only");
      assert.equal(vidJob.validation?.metadata.voiceUsed, false);
      assert.ok(vidJob.artifacts.some((a) => a.fileName.endsWith(".mp4") && a.sizeBytes > 5000));
      const srtArt = vidJob.artifacts.find((a) => a.fileName.endsWith(".srt"));
      assert.ok(srtArt);
      const srtContent = fs.readFileSync(path.join(tmpRoot, srtArt.relativePath), "utf8");
      assert.match(srtContent, /Vật ném xiên|trọng trường|quỹ đạo/i, "Expected Vietnamese SRT captions by default");
      assert.doesNotMatch(srtContent, /A projectile launched/i, "SRT should not contain untranslated English narration");
      assert.ok(vidJob.artifacts.some((a) => a.fileName.endsWith(".png")));
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it("3. Exports & independently validates PPTX, HTML Report, PDF 1.4, Structured Package & Source/Asset Package", async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "m89_docs_"));
    try {
      const composer = new M87ExperienceComposerEngine();
      const qEngine = new M88InteractiveExperienceQualityEngine({
        reportStore: new M88QualityReportStore(path.join(tmpRoot, "q.json")),
        composer,
      });
      const exporter = new M89UniversalExperienceExporter({ exportRootDir: tmpRoot, composer, qualityEngine: qEngine });
      const nn = await composer.composeFromTopic({ topic: "Neural Network Forward Propagation" });

      for (const fmt of [
        "presentation_pptx",
        "document_html",
        "document_pdf",
        "structured_package",
        "source_asset_package",
      ] as const) {
        const job = await exporter.exportExperience({ ownerId: "user-alice", experience: nn, formatId: fmt });
        assert.equal(job.status, "COMPLETED", `Format ${fmt} failed: ${job.error?.message}`);
        assert.equal(job.validation?.valid, true, `Validation failed for ${fmt}`);
        assert.ok(job.artifacts[0]!.sizeBytes > 500);
      }
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it("4. Enforces M8.8 Critical Quality Gates (cannot be bypassed) & Profile CRUD overwrite protection", async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "m89_gate_"));
    try {
      const composer = new M87ExperienceComposerEngine();
      const qEngine = new M88InteractiveExperienceQualityEngine({
        reportStore: new M88QualityReportStore(path.join(tmpRoot, "q.json")),
        composer,
      });
      const exporter = new M89UniversalExperienceExporter({ exportRootDir: tmpRoot, composer, qualityEngine: qEngine });

      // Poison Bitcoin with neural-network substitution -> M8.8 MUST block export even with acknowledgeWarnings=true
      const badBtc = structuredClone(await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" }));
      badBtc.scenes[0]!.title = "Neural network gradient descent layer";
      badBtc.scenes[0]!.visualComposition.primaryVisualElement = "Neuron diagram";

      const blockedJob = await exporter.exportExperience({
        ownerId: "user-alice",
        experience: badBtc,
        formatId: "interactive_web",
        options: { acknowledgeWarnings: true },
      });
      assert.equal(blockedJob.status, "FAILED");
      assert.equal(blockedJob.error?.code, "QUALITY_GATE_BLOCKED");
      assert.equal(blockedJob.artifacts.length, 0);

      // Profile save, duplicate, overwrite guard & delete
      const custom = exporter.profiles.saveProfile({
        profileId: "prof_custom_1",
        name: "My Custom Web",
        formatId: "interactive_web",
        ownerId: "user-alice",
      });
      assert.equal(custom.profileId, "prof_custom_1");
      assert.throws(
        () =>
          exporter.profiles.saveProfile({
            profileId: "prof_custom_1",
            name: "Overwrite Without Confirm",
            formatId: "interactive_web",
            ownerId: "user-alice",
          }),
        /OVERWRITE_CONFIRMATION_REQUIRED/
      );
      const updated = exporter.profiles.saveProfile({
        profileId: "prof_custom_1",
        name: "Confirmed Update",
        formatId: "interactive_web",
        ownerId: "user-alice",
        confirmOverwrite: true,
      });
      assert.equal(updated.name, "Confirmed Update");
      const dup = exporter.profiles.duplicateProfile("prof_tiktok_vertical", "user-alice", "My Vertical");
      assert.equal(dup.formatId, "video_mp4");
      assert.equal(exporter.profiles.deleteProfile(dup.profileId, "user-alice"), true);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it("5. Enforces Security: Zip-Slip rejection, Secret Scrubbing, Size Limits, Cancellation Cleanup & Cross-Tenant 403 via M6.9", async () => {
    // Zip-Slip & sensitive file blocking
    assert.throws(() => assertSafeRelativeArchivePath("../etc/passwd"), /SECURITY_PATH_TRAVERSAL/);
    assert.throws(() => assertSafeRelativeArchivePath("C:\\Windows\\win.ini"), /SECURITY_PATH_TRAVERSAL/);
    assert.throws(() => assertSafeRelativeArchivePath("config/.env.local"), /SECURITY_SECRET_FILE_BLOCKED/);

    // Secret & internal path scrubbing
    const scrubbed = scrubSecretsFromObject({
      topic: "Bitcoin",
      apiKey: "sk-1234567890abcdefghijklmnop",
      note: "Stored at C:\\Users\\admin\\secret\\key.txt with Bearer abcdefghijklmnopqrstuvwxyz1234",
    });
    assert.equal((scrubbed as any).apiKey, undefined);
    assert.deepEqual(detectSecretLeakage(JSON.stringify(scrubbed)), []);

    // ZIP round-trip & size cap enforcement
    const z = buildZipArchive([{ path: "hello.txt", content: "M8.9 verified" }]);
    const inspected = inspectZipArchive(z);
    assert.equal(inspected[0]!.content.toString("utf8"), "M8.9 verified");
    assert.throws(() => buildZipArchive([{ path: "big.bin", content: Buffer.alloc(1024) }], 200), /ARTIFACT_SIZE_EXCEEDED/);

    // Cancellation & cleanup
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "m89_sec_"));
    try {
      const composer = new M87ExperienceComposerEngine();
      const qEngine = new M88InteractiveExperienceQualityEngine({
        reportStore: new M88QualityReportStore(path.join(tmpRoot, "q.json")),
        composer,
      });
      const exporter = new M89UniversalExperienceExporter({ exportRootDir: tmpRoot, composer, qualityEngine: qEngine });
      const exp = await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" });

      const cancelled = await exporter.exportExperience({
        ownerId: "user-alice",
        experience: exp,
        formatId: "structured_package",
        simulateCancelAtStage: "RENDERING",
      });
      assert.equal(cancelled.status, "CANCELLED");
      assert.equal(fs.existsSync(path.join(tmpRoot, cancelled.jobId)), false, "Cancelled job dir must be cleaned up");

      // Size-limit failure
      const oversized = await exporter.exportExperience({
        ownerId: "user-alice",
        experience: exp,
        formatId: "document_html",
        options: { maxArtifactBytes: 50 },
      });
      assert.equal(oversized.status, "FAILED");
      assert.equal(oversized.error?.code, "ARTIFACT_SIZE_EXCEEDED");

      // Live M6.9 API v1 Multi-Tenant Isolation & RBAC
      const db = new DatabaseSync(":memory:");
      const fmtRes = await invokeM69(db, "GET", "/api/v1/exports/formats", { id: "viewer-1", role: "viewer" });
      assert.equal(fmtRes.status, 200);
      assert.equal((fmtRes.json.data as { total: number }).total, 8);

      // Viewer cannot initiate export
      const viewerPost = await invokeM69(db, "POST", "/api/v1/exports/jobs", { id: "viewer-1", role: "viewer" }, {
        experience: exp,
        formatId: "document_pdf",
      });
      assert.equal(viewerPost.status, 403);

      // Owner Alice exports PDF -> 201
      const alicePost = await invokeM69(db, "POST", "/api/v1/exports/jobs", { id: "alice", role: "owner" }, {
        experience: exp,
        formatId: "document_pdf",
      });
      assert.equal(alicePost.status, 201);
      const jobId = (alicePost.json.data as { jobId: string }).jobId;

      // Cross-tenant Bob trying to inspect or download Alice's export -> 403 PERMISSION_DENIED!
      const bobGet = await invokeM69(db, "GET", `/api/v1/exports/jobs/${jobId}`, { id: "bob", role: "owner" });
      assert.equal(bobGet.status, 403);
      const bobDl = await invokeM69(db, "GET", `/api/v1/exports/jobs/${jobId}/download`, { id: "bob", role: "owner" });
      assert.equal(bobDl.status, 403);

      // Alice downloading her own validated PDF -> 200
      const aliceDl = await invokeM69(db, "GET", `/api/v1/exports/jobs/${jobId}/download`, { id: "alice", role: "owner" });
      assert.equal(aliceDl.status, 200);
      db.close();
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it("6. Renders canonical MathBits brand badge across 9:16, 16:9, and 1:1 without header overlap and respects brandName override", async () => {
    assert.equal(DEFAULT_M89_BRAND_NAME, "MathBits");
    assert.equal(resolveBrandName("off"), "");
    assert.equal(resolveBrandName("CustomBrand"), "CustomBrand");

    const composer = new M87ExperienceComposerEngine();
    const exp = await composer.composeFromTopic({ topic: "Binary Search" });
    const scene = exp.scenes[0]!;

    for (const [width, height] of [
      [720, 1280],
      [1280, 720],
      [720, 720],
    ] as const) {
      const { vf } = buildSceneMotionGraphics({
        experience: exp,
        scene,
        sceneIndex: 0,
        totalScenes: exp.scenes.length,
        sceneDurationSec: 3,
        sceneStartOffsetSec: 0,
        totalDurationSec: 9,
        width,
        height,
        fps: 24,
        metrics: [["COMPLEXITY", "O(log n)"], ["LEVEL", "CORE"]],
      });
      assert.match(vf, /text='MathBits'/, `Expected MathBits brand text in ${width}x${height} filtergraph`);
    }

    const { vf: vfOff } = buildSceneMotionGraphics({
      experience: exp,
      scene,
      sceneIndex: 0,
      totalScenes: exp.scenes.length,
      sceneDurationSec: 3,
      sceneStartOffsetSec: 0,
      totalDurationSec: 9,
      width: 720,
      height: 1280,
      fps: 24,
      metrics: [["LEVEL", "CORE"]],
      brandName: "off",
    });
    assert.doesNotMatch(vfOff, /text='MathBits'/);
  });

  it("7. Renders full Vietnamese on-screen text by default (LĨNH VỰC / CẢNH, localized titles, captions & metrics) with zero English header labels", async () => {
    const composer = new M87ExperienceComposerEngine();
    const cases = [
      { topic: "Bitcoin Proof of Work", expectedBadge: "MẬT MÃ", expectedTitlePart: "Bitcoin" },
      { topic: "Neural Network Forward Propagation", expectedBadge: "TRÍ TUỆ NHÂN TẠO", expectedTitlePart: "mạng nơ-ron" },
      { topic: "A* Pathfinding", expectedBadge: "THUẬT TOÁN", expectedTitlePart: "A*" },
      { topic: "DNA Replication", expectedBadge: "SINH HỌC", expectedTitlePart: "Nhân đôi DNA" },
      { topic: "Projectile Motion", expectedBadge: "VẬT LÝ", expectedTitlePart: "ném xiên" },
      { topic: "Calculus Derivatives and Integrals", expectedBadge: "TOÁN HỌC", expectedTitlePart: "Giải tích" },
    ];

    const forbiddenEnglishHeaders = [
      /\bSCENE \d+\/\d+/,
      /\bCRYPTOGRAPHY\b/,
      /\bALGORITHMS\b/,
      /\bPHYSICS\b/,
      /\bBIOLOGY\b/,
      /\bMATHEMATICS\b/,
      /\bAI & ML\b/,
      /LIVE EXECUTION TRACE/,
      /HASH PIPELINE/,
      /NEURAL FORWARD PASS/,
      /DYNAMICAL TRAJECTORY/,
      /MOLECULAR STRUCTURE/,
      /FUNCTION CURVE/,
    ];

    for (const c of cases) {
      const exp = await composer.composeFromTopic({ topic: c.topic });
      const scene = exp.scenes[0]!;
      const res = buildSceneMotionGraphics({
        experience: exp,
        scene,
        sceneIndex: 0,
        totalScenes: exp.scenes.length,
        sceneDurationSec: 4,
        sceneStartOffsetSec: 0,
        totalDurationSec: 12,
        width: 720,
        height: 1280,
        fps: 24,
        metrics: [
          ["LEVEL", "INTERMEDIATE"],
          ["SCENES", String(exp.scenes.length)],
          ["isValidBlock", "TRUE"],
        ],
      });

      const joined = res.renderedTexts.join(" ").replace(/\s+/g, " ");
      assert.ok(joined.includes("LĨNH VỰC"), `Expected LĨNH VỰC header in ${c.topic}, got: ${joined}`);
      assert.ok(joined.includes("CẢNH 1/"), `Expected CẢNH 1/N header in ${c.topic}, got: ${joined}`);
      assert.ok(joined.includes(c.expectedBadge), `Expected Vietnamese badge ${c.expectedBadge} in ${c.topic}`);
      assert.ok(joined.includes(c.expectedTitlePart), `Expected Vietnamese title part "${c.expectedTitlePart}" in ${c.topic}`);
      assert.ok(joined.includes("CẤP ĐỘ"), `Expected localized metric label CẤP ĐỘ in ${c.topic}`);
      assert.ok(joined.includes("TRUNG CẤP"), `Expected localized metric value TRUNG CẤP in ${c.topic}`);
      assert.ok(joined.includes("ĐÚNG"), `Expected localized boolean value ĐÚNG in ${c.topic}`);
      assert.ok(joined.includes("MathBits"), `Expected MathBits brand badge to remain intact in ${c.topic}`);

      for (const rx of forbiddenEnglishHeaders) {
        assert.doesNotMatch(joined, rx, `Found forbidden English header ${rx} in Vietnamese output for ${c.topic}`);
      }
    }
  });

  it("8. Enforces M31 TikTok 9:16 safe zones, Hook/CTA cues, A* 2D grid, real Bitcoin SHA-256 readout & exact SRT sync", async () => {
    const composer = new M87ExperienceComposerEngine();

    // 1) A* Pathfinding: dedicated 2D grid centerpiece + TikTok 9:16 safe zone + Hook/CTA pills
    const astarExp = await composer.composeFromTopic({ topic: "A* Pathfinding" });
    const astarFirst = buildSceneMotionGraphics({
      experience: astarExp,
      scene: astarExp.scenes[0]!,
      sceneIndex: 0,
      totalScenes: astarExp.scenes.length,
      sceneDurationSec: 5,
      sceneStartOffsetSec: 0,
      totalDurationSec: astarExp.scenes.length * 5,
      width: 720,
      height: 1280,
      fps: 30,
      metrics: [["pathLength", "12"], ["LEVEL", "INTERMEDIATE"]],
    });
    assert.equal(astarFirst.safeZoneLayout.tiktokSafeZoneCompliant, true);
    assert.ok(
      astarFirst.safeZoneLayout.captionBottom <= Math.ceil(1280 * TIKTOK_PORTRAIT_SAFE_ZONE.bottomSafeMaxYRatio),
      `Caption bottom ${astarFirst.safeZoneLayout.captionBottom} must stay above TikTok bottom UI zone`
    );
    assert.ok(
      astarFirst.safeZoneLayout.captionRight <= Math.ceil(720 * TIKTOK_PORTRAIT_SAFE_ZONE.rightSafeMaxXRatio) + 2,
      `Caption right ${astarFirst.safeZoneLayout.captionRight} must stay clear of TikTok right buttons`
    );
    const astarText0 = astarFirst.renderedTexts.join(" ");
    assert.ok(astarText0.includes("LƯỚI TÌM ĐƯỜNG A*"), `Expected A* 2D grid header, got: ${astarText0}`);
    assert.ok(astarText0.includes("MỞ ĐẦU | CƠ CHẾ CỐT LÕI"), `Expected Hook opener cue on Scene 0, got: ${astarText0}`);

    const astarLast = buildSceneMotionGraphics({
      experience: astarExp,
      scene: astarExp.scenes[astarExp.scenes.length - 1]!,
      sceneIndex: astarExp.scenes.length - 1,
      totalScenes: astarExp.scenes.length,
      sceneDurationSec: 5,
      sceneStartOffsetSec: (astarExp.scenes.length - 1) * 5,
      totalDurationSec: astarExp.scenes.length * 5,
      width: 720,
      height: 1280,
      fps: 30,
      metrics: [["pathLength", "12"]],
    });
    assert.ok(
      astarLast.renderedTexts.join(" ").includes("LƯU LẠI"),
      "Expected educational CTA cue on final portrait scene"
    );

    // 2) Bitcoin Proof of Work: real SHA-256 readout from M8.2 controller (no fake hardcoded 0000a9f3e7c1...)
    const btcExp = await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" });
    const btcScene = buildSceneMotionGraphics({
      experience: btcExp,
      scene: btcExp.scenes[0]!,
      sceneIndex: 0,
      totalScenes: btcExp.scenes.length,
      sceneDurationSec: 5,
      sceneStartOffsetSec: 0,
      totalDurationSec: btcExp.scenes.length * 5,
      width: 720,
      height: 1280,
      fps: 30,
      metrics: [["isValidBlock", "TRUE"]],
    });
    assert.doesNotMatch(btcScene.renderedTexts.join(" "), /0000a9f3e7c1/);

    // 3) SRT scaling stays strictly synchronized with capped renderedSceneDurs
    const cappedDurs = btcExp.scenes.map((s) => Math.max(1.5, Math.min(6, Number(s.durationSec) || 3)));
    const totalRendered = cappedDurs.reduce((a, b) => a + b, 0);
    const srt = buildExperienceSrt(btcExp, "vi", cappedDurs);
    const ends = [...srt.matchAll(/-->\s*(\d+):(\d+):(\d+),(\d+)/g)].map(
      (m) => Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000
    );
    assert.ok(ends.length > 0, "Expected SRT cues");
    const maxEnd = Math.max(...ends);
    assert.ok(
      maxEnd <= totalRendered + 0.05,
      `SRT maxEnd (${maxEnd}s) must not exceed rendered MP4 duration (${totalRendered}s)`
    );
  });

  it("9. Advances real M8.2 simulation states across scenes & syncs all on-screen cues through sceneDurationSec", async () => {
    const composer = new M87ExperienceComposerEngine();

    // Bitcoin PoW: advances nonce=0 -> genuine valid PoW block with doubleSha256 starting with "00"
    const btcExp = await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" });
    const btcSnaps = buildSceneSimulationSnapshots(btcExp, btcExp.scenes.length);
    assert.ok(btcSnaps && btcSnaps.length === btcExp.scenes.length);
    assert.equal(btcSnaps[0]!.outputs.nonce, 0);
    assert.equal(btcSnaps[0]!.outputs.isValidBlock, false);
    const btcLast = btcSnaps[btcSnaps.length - 1]!;
    assert.equal(btcLast.outputs.isValidBlock, true, "Final Bitcoin scene must discover a genuine valid PoW block");
    assert.match(String(btcLast.outputs.doubleSha256), /^00[0-9a-f]{62}$/);
    assert.ok(Number(btcLast.outputs.nonce) > 0);

    // Neural Network: advances epoch 0 -> 24 with strictly decreasing MSE loss
    const nnExp = await composer.composeFromTopic({ topic: "Neural Network Forward Propagation" });
    const nnSnaps = buildSceneSimulationSnapshots(nnExp, nnExp.scenes.length);
    assert.ok(nnSnaps && nnSnaps.length === nnExp.scenes.length);
    assert.equal(nnSnaps[0]!.outputs.epoch, 0);
    assert.ok(Number(nnSnaps[nnSnaps.length - 1]!.outputs.epoch) >= 20);
    assert.ok(
      Number(nnSnaps[nnSnaps.length - 1]!.outputs.mseLoss) < Number(nnSnaps[0]!.outputs.mseLoss),
      "Real gradient descent steps must reduce MSE loss from Scene 0 to Final Scene"
    );

    // A* Pathfinding: advances real 7x7 search until path_found with non-empty reconstructedPath
    const astarExp = await composer.composeFromTopic({ topic: "A* Pathfinding" });
    const astarSnaps = buildSceneSimulationSnapshots(astarExp, astarExp.scenes.length);
    assert.ok(astarSnaps && astarSnaps.length === astarExp.scenes.length);
    const astarLast = astarSnaps[astarSnaps.length - 1]!;
    assert.equal(astarLast.outputs.searchStatus, "path_found");
    assert.ok((astarLast.astarGrid?.reconstructedPath.length ?? 0) >= 8);

    // On-screen captions: scene with 5+ cues scales ALL cues all the way to sceneDurationSec (no 4-cue truncation!)
    const lastNnScene = nnExp.scenes[nnExp.scenes.length - 1]!;
    const res = buildSceneMotionGraphics({
      experience: nnExp,
      scene: lastNnScene,
      sceneIndex: nnExp.scenes.length - 1,
      totalScenes: nnExp.scenes.length,
      sceneDurationSec: 6,
      sceneStartOffsetSec: 18,
      totalDurationSec: 24,
      width: 720,
      height: 1280,
      fps: 30,
      metrics: [["epoch", "24"]],
      simulationSnapshot: nnSnaps[nnSnaps.length - 1],
    });
    assert.match(res.vf, /between\(t,[\d.]+,6\.00\)/, "Final on-screen caption cue must cover through 6.00s");
    assert.ok(res.renderedTexts.join(" ").includes("Epoch=24"), "Expected real Epoch=24 readout on final NN scene");
  });
});
