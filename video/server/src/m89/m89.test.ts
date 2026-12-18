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
import { pythonNumpySkipReason, resolvePythonInterpreter } from "./pythonRuntime.js";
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
      // CI load: keep the real profile/export/ffprobe path but override the
      // profile's 1080x1920@60 full-length render with the smallest legal
      // 9:16 size (validator min 240px, fps>=12) and a short target duration
      // (scene floor is 1.5s/scene). Frame-pixels drop ~36x vs the profile;
      // stream/codec/audio/subtitle verification below is unchanged.
      const vidJob = await exporter.exportExperience({
        ownerId: "user-alice",
        experience: phys,
        profileId: "prof_tiktok_vertical",
        options: { width: 360, height: 640, fps: 15, bitrateKbps: 800, targetDurationSec: 12 },
      });

      assert.equal(vidJob.status, "COMPLETED");
      assert.equal(vidJob.validation?.valid, true);
      assert.equal(vidJob.validation?.metadata.width, 360);
      assert.equal(vidJob.validation?.metadata.height, 640);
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
        // LEVEL/SCENES là metadata generic, panel số liệu cố ý lọc bỏ
        // (chỉ hiện metric phục vụ claim của cảnh); dùng metric nội dung
        // để kiểm chứng bản địa hóa nhãn/giá trị.
        metrics: [
          ["complexity", "INTERMEDIATE"],
          ["verified", "TRUE"],
        ],
      });

      const joined = res.renderedTexts.join(" ").replace(/\s+/g, " ");
      assert.ok(joined.includes("LĨNH VỰC"), `Expected LĨNH VỰC header in ${c.topic}, got: ${joined}`);
      assert.ok(joined.includes("CẢNH 1/"), `Expected CẢNH 1/N header in ${c.topic}, got: ${joined}`);
      assert.ok(joined.includes(c.expectedBadge), `Expected Vietnamese badge ${c.expectedBadge} in ${c.topic}`);
      assert.ok(joined.includes(c.expectedTitlePart), `Expected Vietnamese title part "${c.expectedTitlePart}" in ${c.topic}`);
      assert.ok(joined.includes("ĐỘ PHỨC TẠP"), `Expected localized metric label ĐỘ PHỨC TẠP in ${c.topic}`);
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
    // Hook cue separator is "-": normalizeMathGlyphs maps "·" to "-" (03e6869)
    // so the stray "|" garbage no longer appears on screen.
    assert.ok(astarText0.includes("MỞ ĐẦU - CƠ CHẾ CỐT LÕI"), `Expected Hook opener cue on Scene 0, got: ${astarText0}`);
    assert.ok(!astarText0.includes("MỞ ĐẦU |"), `Hook opener cue must not carry stray "|", got: ${astarText0}`);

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

  it("10. Drives real domain graphics & verified math/physics/bio/sorting progression for Merge Sort, Calculus, Projectile Motion & DNA", async () => {
    const composer = new M87ExperienceComposerEngine();

    // 1) Merge Sort (real M8.4 execution trace -> verified strictly sorted array)
    const msExp = await composer.composeFromTopic({ topic: "Merge Sort" });
    assert.equal(msExp.domain, "algorithms");
    assert.equal(msExp.scenes.length, 3);
    const msSnaps = buildSceneSimulationSnapshots(msExp, msExp.scenes.length);
    assert.ok(msSnaps && msSnaps.length === 3);
    assert.equal(msSnaps[0]!.sortingData?.isFinalSorted, false);
    assert.deepEqual(msSnaps[2]!.sortingData?.array, [3, 9, 10, 19, 27, 38, 43, 82]);
    assert.equal(msSnaps[2]!.sortingData?.verified, true);
    assert.ok((msSnaps[2]!.sortingData?.comparisons ?? 0) > 10);
    const msVisual = buildSceneMotionGraphics({
      experience: msExp,
      scene: msExp.scenes[2]!,
      sceneIndex: 2,
      totalScenes: 3,
      sceneDurationSec: 6,
      sceneStartOffsetSec: 12,
      totalDurationSec: 18,
      width: 720,
      height: 1280,
      fps: 30,
      metrics: [["comparisons", String(msSnaps[2]!.outputs.comparisons)]],
      simulationSnapshot: msSnaps[2],
    });
    // Centerpiece header is the short Vietnamese label (no big English center
    // text, no stray "|"); the algorithm name + verified trace stay in the
    // status line under the bars.
    const msText = msVisual.renderedTexts.join(" ");
    assert.ok(msText.includes("SẮP XẾP CHIA ĐỂ TRỊ - O(n log n)"), `Expected Merge Sort centerpiece header, got: ${msText}`);
    assert.ok(msText.includes("Merge Sort"), `Expected Merge Sort status trace, got: ${msText}`);
    assert.ok(msText.includes("ĐÃ XÁC MINH"), `Expected verified sorting trace, got: ${msText}`);

    // 2) Calculus Derivatives & Integrals (real M8.4 central-difference f'(1.5)=3.0 & Simpson ∫_0^3 x^2 dx = 9.0)
    const calcExp = await composer.composeFromTopic({ topic: "Calculus Derivatives and Integrals" });
    assert.equal(calcExp.domain, "mathematics");
    assert.equal(calcExp.scenes.length, 3);
    const calcSnaps = buildSceneSimulationSnapshots(calcExp, calcExp.scenes.length);
    assert.ok(calcSnaps && calcSnaps.length === 3);
    assert.equal(calcSnaps[0]!.mathPlot?.mode, "secant");
    assert.equal(calcSnaps[1]!.mathPlot?.mode, "tangent");
    assert.ok(Math.abs((calcSnaps[1]!.mathPlot?.derivative ?? 0) - 3.0) < 1e-3, "f'(1.5) for x^2 must equal 3.0");
    assert.equal(calcSnaps[2]!.mathPlot?.mode, "integral");
    assert.ok(Math.abs((calcSnaps[2]!.mathPlot?.integralArea ?? 0) - 9.0) < 1e-4, "Simpson ∫_0^3 x^2 dx must equal 9.0");
    const calcVisual = buildSceneMotionGraphics({
      experience: calcExp,
      scene: calcExp.scenes[2]!,
      sceneIndex: 2,
      totalScenes: 3,
      sceneDurationSec: 6,
      sceneStartOffsetSec: 12,
      totalDurationSec: 18,
      width: 720,
      height: 1280,
      fps: 30,
      metrics: [["integralArea", "9.00"]],
      simulationSnapshot: calcSnaps[2],
    });
    assert.ok(calcVisual.renderedTexts.join(" ").includes("9.0000"), "Expected exact Simpson integral 9.0000 readout");

    // 3) Physics Projectile Motion (real M8.5 RK4 across Earth vacuum, Mars gravity & Air drag)
    const physExp = await composer.composeFromTopic({ topic: "Projectile Motion" });
    const physSnaps = buildSceneSimulationSnapshots(physExp, physExp.scenes.length);
    assert.ok(physSnaps && physSnaps.length === 3);
    const earthRange = physSnaps[0]!.physicsTrajectory!.range;
    const marsRange = physSnaps[1]!.physicsTrajectory!.range;
    const dragRange = physSnaps[2]!.physicsTrajectory!.range;
    assert.ok(marsRange > earthRange * 2.5, `Mars range (${marsRange}m) must exceed 2.5x Earth range (${earthRange}m)`);
    assert.ok(dragRange < earthRange * 0.85, `Air drag range (${dragRange}m) must be significantly shorter than vacuum (${earthRange}m)`);
    assert.ok(physSnaps[0]!.physicsTrajectory!.energyDriftJ < 0.05, "Vacuum RK4 mechanical energy drift must stay minimal");
    const physVisual = buildSceneMotionGraphics({
      experience: physExp,
      scene: physExp.scenes[1]!,
      sceneIndex: 1,
      totalScenes: 3,
      sceneDurationSec: 6,
      sceneStartOffsetSec: 6,
      totalDurationSec: 18,
      width: 720,
      height: 1280,
      fps: 30,
      metrics: [["range", String(marsRange)]],
      simulationSnapshot: physSnaps[1],
    });
    assert.ok(physVisual.renderedTexts.join(" ").includes("QUỸ ĐẠO NÉM XIÊN RK4"), "Expected RK4 projectile header");

    // 4) Biology DNA Replication (real M8.5 Watson-Crick base pairing + NCBI codon translation)
    const dnaExp = await composer.composeFromTopic({ topic: "DNA Replication" });
    const dnaSnaps = buildSceneSimulationSnapshots(dnaExp, dnaExp.scenes.length);
    assert.ok(dnaSnaps && dnaSnaps.length === 3);
    assert.equal(dnaSnaps[0]!.dnaState?.stage, "helix");
    assert.equal(dnaSnaps[0]!.dnaState?.complementarityVerified, true);
    assert.equal(dnaSnaps[0]!.dnaState?.complementaryStrand, "TACCGATCGATT");
    assert.equal(dnaSnaps[1]!.dnaState?.stage, "fork");
    assert.equal(dnaSnaps[2]!.dnaState?.stage, "translation");
    assert.deepEqual(dnaSnaps[2]!.dnaState?.codons, ["AUG", "GCC", "GGU", "UAA"]);
    assert.deepEqual(dnaSnaps[2]!.dnaState?.aminoAcids, ["Met(Start)", "Ala", "Gly", "STOP"]);
    const dnaVisual = buildSceneMotionGraphics({
      experience: dnaExp,
      scene: dnaExp.scenes[2]!,
      sceneIndex: 2,
      totalScenes: 3,
      sceneDurationSec: 6,
      sceneStartOffsetSec: 12,
      totalDurationSec: 18,
      width: 720,
      height: 1280,
      fps: 30,
      metrics: [
        ["complementarityVerified", "TRUE"],
        ["gcContentPct", "50"],
      ],
      simulationSnapshot: dnaSnaps[2],
    });
    assert.ok(dnaVisual.renderedTexts.join(" ").includes("AUG"), "Expected real mRNA codon AUG on DNA translation scene");
    assert.ok(dnaVisual.renderedTexts.join(" ").includes("NHÂN ĐÔI DNA"), "Expected DNA replication centerpiece header");
    assert.ok(dnaVisual.renderedTexts.join(" ").includes("BẮT CẶP BỔ SUNG"), "Expected localized Vietnamese BẮT CẶP BỔ SUNG metric label");

    // Verify adjacent caption cues have a strict non-overlapping gap (no inclusive boundary collision)
    const cueRanges = [...msVisual.vf.matchAll(/fontcolor=0xf8fafc:enable='between\(t,([\d.]+),([\d.]+)\)'/g)].map(
      (m) => [Number(m[1]), Number(m[2])] as [number, number]
    );
    const distinctStarts = [...new Map(cueRanges.map(([s, e]) => [s, e])).entries()].sort((a, b) => a[0] - b[0]);
    for (let i = 0; i + 1 < distinctStarts.length; i++) {
      assert.ok(
        distinctStarts[i]![1] < distinctStarts[i + 1]![0],
        `Caption cue ${i} end (${distinctStarts[i]![1]}) must strictly precede next cue start (${distinctStarts[i + 1]![0]})`
      );
    }
  });

  it("11. Registers all 6 pluggable domain centerpiece renderers with unique IDs and deterministic resolution", async () => {
    const { DOMAIN_CENTERPIECE_RENDERERS, resolveDomainCenterpieceRenderer } = await import("./motionGraphics.js");
    assert.equal(DOMAIN_CENTERPIECE_RENDERERS.length, 6);
    const ids = new Set(DOMAIN_CENTERPIECE_RENDERERS.map((r) => r.id));
    assert.equal(ids.size, 6, "Domain centerpiece renderer IDs must be unique");

    const expectedKinds = ["algorithms", "mathematics", "physics", "cryptography", "ai", "biology"] as const;
    for (const kind of expectedKinds) {
      const resolved = resolveDomainCenterpieceRenderer(kind);
      assert.equal(resolved.domainKind, kind);
      assert.equal(typeof resolved.render, "function");
    }
  });

  it("12. Binary Search routes to algorithms domain with 3 curated scenes, sorted-array centerpiece & zero physics hijack", async () => {
    const composer = new M87ExperienceComposerEngine();
    const exp = await composer.composeFromTopic({ topic: "Binary Search" });
    assert.equal(exp.domain, "algorithms", "Binary Search must resolve to algorithms domain, never physics");
    assert.equal(exp.scenes.length, 3, "Binary Search must produce 3 curated scenes");

    const snaps = buildSceneSimulationSnapshots(exp, exp.scenes.length);
    assert.ok(snaps && snaps.length === 3, "Binary Search must produce 3 real per-scene snapshots");
    assert.equal(snaps[0]!.outputs["TARGET"], 31);
    assert.equal(snaps[2]!.outputs["ĐỘ PHỨC TẠP"], "O(log2 n)");

    const visual0 = buildSceneMotionGraphics({
      experience: exp,
      scene: exp.scenes[0]!,
      sceneIndex: 0,
      totalScenes: 3,
      sceneDurationSec: 6,
      sceneStartOffsetSec: 0,
      totalDurationSec: 18,
      width: 1080,
      height: 1920,
      fps: 30,
      metrics: Object.entries(snaps[0]!.outputs).map(([k, v]) => [k, String(v)]),
      simulationSnapshot: snaps[0],
    });
    const textBlob = visual0.renderedTexts.join(" ");
    assert.match(textBlob, /LĨNH VỰC[:\s-]+THUẬT TOÁN/i, "Header must show THUẬT TOÁN");
    assert.match(textBlob, /MẢNG ĐÃ SẮP XẾP|TARGET = 31/i, "Centerpiece must render Binary Search sorted array");
    assert.doesNotMatch(textBlob, /VẬT LÝ|NÉM XIÊN|TRỌNG TRƯỜNG/i, "Must never hijack Binary Search into Physics");
    // Opening scene fades in only (no fade-out on scene 0 so xfade stays ghost-free)
    assert.match(visual0.vf, /fade=t=in/);
    assert.doesNotMatch(visual0.vf, /fade=t=out/);
  });

  it("13. QuickSort uses dedicated pivot-partition blueprint (never Merge Sort claims) & Viral Motion Engine hooks/modes resolve accurately", async () => {
    const { getViralHookLines, resolveViralVisualMode } = await import("./viralMotionBridge.js");
    const composer = new M87ExperienceComposerEngine();
    const qsExp = await composer.composeFromTopic({ topic: "QuickSort" });
    assert.equal(qsExp.domain, "algorithms");
    assert.equal(qsExp.scenes.length, 3);
    assert.ok(qsExp.scenes.some((s) => /pivot/i.test(s.title) || /qs_pivot_partition/i.test(s.sceneId)));
    const allScripts = qsExp.scenes.flatMap((s) => s.narrationSegments.map((seg) => seg.text)).join(" ");
    assert.doesNotMatch(allScripts, /Merge Sort|preserves stable/i, "QuickSort must never copy Merge Sort stability claims");
    assert.match(allScripts, /O\(n squared\)|pivot/i, "QuickSort must accurately discuss pivot & worst-case O(n^2)");

    assert.deepEqual(resolveViralVisualMode("QuickSort", qsExp.title, "algorithms"), {
      visualMode: "sorting",
      sortMode: "quick_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Binary Search", "Binary Search", "algorithms"), {
      visualMode: "binary_search",
      sortMode: "merge_sort",
    });
    const qsHook = getViralHookLines("QuickSort", qsExp.title, "vi").join(" ");
    assert.match(qsHook, /QuickSort|O\(n\^2\)/i);
    const bsHook = getViralHookLines("Binary Search", "Binary Search", "vi").join(" ");
    assert.match(bsHook, /20 BƯỚC/i);

    const { splitViralVietnameseCues } = await import("./videoLocalization.js");
    const cues = splitViralVietnameseCues(
      "Vì sao cả thế giới không thể làm giả dù chỉ 1 đồng Bitcoin? Mọi giao dịch đều bị khóa cứng trong tiêu đề khối bằng hàm băm SHA-256!",
      6
    );
    assert.ok(cues.length >= 2 && cues.length <= 3, "Viral cue splitter should keep 2-3 punchy clauses per 6s scene");
    for (const c of cues) {
      const lastWord = c.text.trim().split(/\s+/).pop()?.toLowerCase() ?? "";
      assert.ok(
        !["và", "nhưng", "hoặc", "của", "với", "mỗi", "các"].includes(lastWord),
        `Cue must never end on a dangling conjunction: "${c.text}"`
      );
    }
  });

  it("14. Viral Motion Engine v2 eliminates opening black frame, separates 4 NN scenes, highlights STEM keywords naturally & prevents compound Vietnamese splits", async () => {
    const { splitViralVietnameseCues } = await import("./videoLocalization.js");
    const nnCues = splitViralVietnameseCues(
      "Vì sao AI vẽ được tranh và viết code như người thật? Tất cả bắt đầu từ 1 nơ-ron tính tổng trọng số rồi đi qua hàm kích hoạt.",
      6
    );
    for (const c of nnCues) {
      const lastWord = c.text.trim().split(/\s+/).pop()?.toLowerCase() ?? "";
      assert.ok(
        !["kích", "hàm", "trọng", "mã", "tìm", "sắp"].includes(lastWord),
        `Compound Vietnamese phrase must never split across cues: "${c.text}"`
      );
    }

    const rendererPyPath = path.join(process.cwd(), "src", "m89", "viralMotionRenderer.py");
    const pySource = fs.readFileSync(rendererPyPath, "utf8");
    // 1. No opening black fade-in from 0
    assert.doesNotMatch(pySource, /if\s+t\s*<\s*0\.25[\s\S]{0,120}alpha\s*=\s*t\s*\/\s*0\.25/);
    // 2 & 3. Distinct 4-scene Neural Network choreography (Forward -> ReLU/Sigmoid -> Error -> Backprop+MSE)
    assert.match(pySource, /if\s+scene_idx\s*==\s*0:/);
    assert.match(pySource, /elif\s+scene_idx\s*==\s*1:/);
    assert.match(pySource, /elif\s+scene_idx\s*==\s*2:/);
    assert.match(pySource, /ReLU\(z\)/);
    assert.match(pySource, /Sigmoid/);
    assert.match(pySource, /MSE LOSS/);
    // 4. Natural STEM keyword highlighter replaces per-word solid yellow jumping box
    assert.match(pySource, /def\s+draw_natural_viral_caption/);
    // 5. Bottom formula/takeaway + progress bar eliminates empty bottom void
    assert.match(pySource, /key_formula_by_mode/);
    assert.match(pySource, /KEY:/);
  });

  it("15. REGRESSION m811_job_1796913011606_69e7f8: all 8 viral visual modes pass Pillow 12 bounds stress test & Calculus cues never split 'tốc độ'/'diện tích'", async (t) => {
    const { execFileSync } = await import("node:child_process");
    const { splitViralVietnameseCues, localizeMetricLabel } = await import("./videoLocalization.js");

    // 1. Compound Vietnamese terms in Calculus never split across cue boundaries
    const c1 = splitViralVietnameseCues(
      "Độ dốc của đường tiếp tuyến f'(x) = 2x chính là tốc độ thay đổi tức thời tại đúng 1 điểm duy nhất! Tại x = 1.5, độ dốc bằng đúng 3.00.",
      6
    );
    const c2 = splitViralVietnameseCues(
      "Còn tích phân là ghép vô số dải mảnh để tính diện tích dưới đường cong: từ 0 đến 3 bằng đúng 9.00 — mảnh ghép ngược hoàn hảo của đạo hàm!",
      6
    );
    for (const c of [...c1, ...c2]) {
      const lastWord = c.text.trim().split(/\s+/).pop()?.toLowerCase().replace(/[,.;:!?]+$/, "") ?? "";
      assert.ok(
        !["tốc", "diện", "dải", "chính", "tiếp", "đạo"].includes(lastWord),
        `Calculus cue must never split compound Vietnamese term at boundary: "${c.text}"`
      );
    }
    assert.equal(localizeMetricLabel("integralArea", "vi"), "DIỆN TÍCH");

    // The Pillow/numpy stress checks below need the Python scientific stack;
    // skip explicitly (after the TS cue assertions above) when CI lacks it.
    const skipReason = pythonNumpySkipReason();
    if (skipReason) return t.skip(skipReason);

    // 2. All 10 visual modes in viralMotionRenderer.py render 0..4 scenes x edge timestamps in BOTH 9:16 & 16:9 with ZERO Pillow ValueError
    const pyCheck = [
      "import sys",
      "sys.path.insert(0, 'src/m89')",
      "import viralMotionRenderer as v",
      "from PIL import Image, ImageDraw",
      "img = Image.new('RGB', (1920, 1920), (8, 12, 24))",
      "draw = ImageDraw.Draw(img)",
      "fonts = v.build_fonts(1.0)",
      "rects = [(52, 420, 1028, 1290), (52, 230, 1200, 770)]",
      "accent = (34, 211, 238)",
      "events = v.build_sorting_events('quick_sort', [68, 22, 85, 41, 14, 93, 52, 30])",
      "for rect in rects:",
      "    for s_idx in range(5):",
      "        for tn in (0.0, 0.01, 0.5, 1.0):",
      "            t = s_idx * 6.0 + tn * 6.0",
      "            v.draw_sorting_stage(draw, rect, t, tn, tn, s_idx, 'quick_sort', events, accent, fonts)",
      "            v.draw_neural_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_binary_search_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_crypto_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_physics_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_dna_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_calculus_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_astar_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_chemistry_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_astronomy_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_genetic_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_photosynthesis_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_newton_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_fourier_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_pendulum_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_idealgas_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_blackhole_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_bayes_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_pagerank_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_dijkstra_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_fibonacci_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_crispr_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_quantum_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_doubleslit_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_transformer_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_gametheory_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_chaos_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_rsa_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_action_potential_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "            v.draw_concept_stage(draw, rect, t, tn, s_idx, accent, fonts)",
      "print('OK_ALL_30_MODES_916_169')",
    ].join("\n");
    const out = execFileSync(resolvePythonInterpreter(), ["-c", pyCheck], { cwd: process.cwd(), encoding: "utf8", timeout: 30_000 });
    assert.match(out, /OK_ALL_30_MODES_916_169/);

    // 2b. Verify fourier, pendulum, idealgas, blackhole, bayes, pagerank & dijkstra resolve accurately and exhibit strong 30fps motion delta (> 1.5)
    const { getViralHookLines, resolveViralVisualMode } = await import("./viralMotionBridge.js");
    assert.deepEqual(resolveViralVisualMode("Fourier Transform", "Fourier Transform", "mathematics"), {
      visualMode: "fourier",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Biến đổi Fourier & Phổ FFT", "Fourier", "mathematics"), {
      visualMode: "fourier",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Simple Pendulum", "Simple Pendulum", "physics"), {
      visualMode: "pendulum",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Con lắc đơn", "Dao động con lắc", "physics"), {
      visualMode: "pendulum",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Ideal Gas Law", "Ideal Gas Law", "chemistry"), {
      visualMode: "idealgas",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Định luật khí lý tưởng PV = nRT", "Khí lý tưởng", "chemistry"), {
      visualMode: "idealgas",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Black Hole Event Horizon", "Black Hole Event Horizon", "astronomy"), {
      visualMode: "blackhole",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Schwarzschild Radius", "Event Horizon", "astronomy"), {
      visualMode: "blackhole",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Hố đen & Chân trời sự kiện", "Hố đen", "astronomy"), {
      visualMode: "blackhole",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Solar System Orbits and Kepler Laws", "Solar System", "astronomy"), {
      visualMode: "astronomy",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Bayes Theorem", "Bayes Theorem", "mathematics"), {
      visualMode: "bayes",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Định lý Bayes", "Định lý Bayes", "mathematics"), {
      visualMode: "bayes",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Xác suất có điều kiện", "Xác suất", "mathematics"), {
      visualMode: "bayes",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("PageRank Algorithm", "PageRank Algorithm", "algorithms"), {
      visualMode: "pagerank",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Thuật toán Xếp hạng trang", "Xếp hạng trang", "algorithms"), {
      visualMode: "pagerank",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("How Google Search Ranks Web Pages", "Google Search", "algorithms"), {
      visualMode: "pagerank",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Dijkstra Shortest Path", "Dijkstra Shortest Path", "algorithms"), {
      visualMode: "dijkstra",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Thuật toán Dijkstra", "Dijkstra", "algorithms"), {
      visualMode: "dijkstra",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Đường đi ngắn nhất trên đồ thị", "Đường đi ngắn nhất", "algorithms"), {
      visualMode: "dijkstra",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("A* Pathfinding", "A* Pathfinding", "algorithms"), {
      visualMode: "astar",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Fibonacci and Golden Ratio", "Fibonacci", "mathematics"), {
      visualMode: "fibonacci",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Golden Ratio in Nature", "Golden Ratio", "mathematics"), {
      visualMode: "fibonacci",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Dãy Fibonacci & Tỉ lệ vàng", "Tỉ lệ vàng", "mathematics"), {
      visualMode: "fibonacci",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Xoắn ốc vàng trong tự nhiên", "Xoắn ốc vàng", "mathematics"), {
      visualMode: "fibonacci",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("CRISPR Gene Editing", "CRISPR-Cas9", "biology"), {
      visualMode: "crispr",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Cas9 DNA Cutting", "Cas9", "biology"), {
      visualMode: "crispr",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Chỉnh sửa gen bằng CRISPR", "Chỉnh sửa gen", "biology"), {
      visualMode: "crispr",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("DNA Replication", "DNA Replication", "biology"), {
      visualMode: "biology",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Quantum Entanglement", "Quantum Entanglement", "physics"), {
      visualMode: "quantum",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Bell's Inequality & Quantum Mechanics", "Quantum", "physics"), {
      visualMode: "quantum",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Vướng víu lượng tử", "Vướng víu lượng tử", "physics"), {
      visualMode: "quantum",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Cơ học lượng tử & Qubit", "Lượng tử", "physics"), {
      visualMode: "quantum",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Double Slit Experiment", "Double Slit Experiment", "physics"), {
      visualMode: "doubleslit",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Quantum Double Slit Interference", "Double Slit", "physics"), {
      visualMode: "doubleslit",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Thí nghiệm khe đôi Young", "Khe đôi", "physics"), {
      visualMode: "doubleslit",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Giao thoa sóng-hạt lượng tử", "Giao thoa", "physics"), {
      visualMode: "doubleslit",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Projectile Motion", "Projectile Motion", "physics"), {
      visualMode: "physics",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Neural Attention Transformer", "Neural Attention Transformer", "ai"), {
      visualMode: "transformer",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Self-Attention Mechanism", "Self-Attention", "ai"), {
      visualMode: "transformer",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("How LLM Models Predict Next Tokens", "LLM", "ai"), {
      visualMode: "transformer",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Cơ chế chú ý Transformer trong AI", "Cơ chế chú ý", "ai"), {
      visualMode: "transformer",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Neural Network Forward Propagation", "Neural Network", "ai"), {
      visualMode: "ai",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Game Theory Prisoner Dilemma", "Prisoner's Dilemma", "mathematics"), {
      visualMode: "gametheory",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Nash Equilibrium Strategy", "Nash Equilibrium", "mathematics"), {
      visualMode: "gametheory",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Lý thuyết trò chơi & Cân bằng Nash", "Lý thuyết trò chơi", "mathematics"), {
      visualMode: "gametheory",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Tiến thoái lưỡng nan của tù nhân", "Tiến thoái lưỡng nan", "mathematics"), {
      visualMode: "gametheory",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Calculus Derivatives and Integrals", "Calculus", "mathematics"), {
      visualMode: "mathematics",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Chaos Theory Butterfly Effect", "Chaos Theory Butterfly Effect", "physics"), {
      visualMode: "chaos",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Lorenz Attractor Strange Dynamics", "Lorenz Attractor", "mathematics"), {
      visualMode: "chaos",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Butterfly Effect Weather Prediction", "Butterfly Effect", "physics"), {
      visualMode: "chaos",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Lý thuyết Hỗn loạn & Hệ Lorenz", "Lý thuyết Hỗn loạn", "physics"), {
      visualMode: "chaos",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Hiệu ứng Cánh bướm trong dự báo thời tiết", "Cánh bướm", "physics"), {
      visualMode: "chaos",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("RSA Public Key Encryption", "RSA Public Key Encryption", "cryptography"), {
      visualMode: "rsa",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Public Key Cryptography Explained", "Public Key", "cryptography"), {
      visualMode: "rsa",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Mã hóa Khóa công khai RSA", "Khóa công khai", "cryptography"), {
      visualMode: "rsa",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Ma hoa khoa cong khai bao ve HTTPS", "Khoa cong khai", "cryptography"), {
      visualMode: "rsa",
      sortMode: "merge_sort",
    });
    assert.deepEqual(resolveViralVisualMode("Bitcoin Proof of Work", "Bitcoin Proof of Work", "cryptography"), {
      visualMode: "cryptography",
      sortMode: "merge_sort",
    });

    const motionCheck = [
      "import sys, numpy as np",
      "sys.path.insert(0, 'src/m89')",
      "import viralMotionRenderer as v",
      "from PIL import Image, ImageDraw",
      "fonts = v.build_fonts(1.0)",
      "rect = (52, 420, 1028, 1290)",
      "accent = (34, 211, 238)",
      "for fn_name in ('draw_fourier_stage', 'draw_pendulum_stage', 'draw_idealgas_stage', 'draw_blackhole_stage', 'draw_bayes_stage', 'draw_pagerank_stage', 'draw_dijkstra_stage', 'draw_fibonacci_stage', 'draw_crispr_stage', 'draw_quantum_stage', 'draw_doubleslit_stage', 'draw_transformer_stage', 'draw_gametheory_stage', 'draw_chaos_stage', 'draw_rsa_stage'):",
      "    fn = getattr(v, fn_name)",
      "    for s_idx in range(3):",
      "        frames = []",
      "        for step in (0.15, 0.45, 0.75):",
      "            im = Image.new('RGB', (1080, 1920), (8, 12, 24))",
      "            dr = ImageDraw.Draw(im)",
      "            fn(dr, rect, s_idx * 6.0 + step * 6.0, step, s_idx, accent, fonts)",
      "            crop = np.asarray(im.crop(rect), dtype=np.float32)",
      "            frames.append(crop)",
      "        d1 = float(np.mean(np.abs(frames[1] - frames[0])))",
      "        d2 = float(np.mean(np.abs(frames[2] - frames[1])))",
      "        assert max(d1, d2) > 1.5, f'{fn_name} stage {s_idx} motion delta too low: {d1:.2f}, {d2:.2f}'",
      "print('OK_FOURIER_PENDULUM_MOTION_DELTA')",
    ].join("\n");
    const motionOut = execFileSync(resolvePythonInterpreter(), ["-c", motionCheck], { cwd: process.cwd(), encoding: "utf8", timeout: 30_000 });
    assert.match(motionOut, /OK_FOURIER_PENDULUM_MOTION_DELTA/);

    // 3. Every autonomous CREATE topic must resolve to a 2-line punchy Vietnamese TikTok hook + valid visual mode
    const poolTopics: Array<[string, string]> = [
      ["Bitcoin Proof of Work", "cryptography"],
      ["Neural Network Forward Propagation", "ai"],
      ["A* Pathfinding", "algorithms"],
      ["DNA Replication", "biology"],
      ["Projectile Motion", "physics"],
      ["Genetic Algorithm", "algorithms"],
      ["Photosynthesis", "biology"],
      ["Newtonian Mechanics", "physics"],
      ["Calculus Derivatives and Integrals", "mathematics"],
      ["Merge Sort", "algorithms"],
      ["Binary Search", "algorithms"],
      ["QuickSort", "algorithms"],
      ["Atomic Structure and pH Scale", "chemistry"],
      ["Solar System Orbits and Kepler Laws", "astronomy"],
      ["Dijkstra Shortest Path", "algorithms"],
      ["Fourier Transform", "mathematics"],
      ["Ideal Gas Law", "chemistry"],
      ["Simple Pendulum", "physics"],
      ["Bayes Theorem", "mathematics"],
      ["Black Hole Event Horizon", "astronomy"],
      ["PageRank Algorithm", "algorithms"],
      ["Fibonacci and Golden Ratio", "mathematics"],
      ["CRISPR Gene Editing", "biology"],
      ["Quantum Entanglement", "physics"],
      ["Game Theory Prisoner Dilemma", "mathematics"],
      ["Double Slit Experiment", "physics"],
      ["Neural Attention Transformer", "ai"],
      ["RSA Public Key Encryption", "cryptography"],
      ["Chaos Theory Butterfly Effect", "physics"],
    ];
    for (const [topic, domain] of poolTopics) {
      const hooks = getViralHookLines(topic, topic, "vi");
      assert.equal(hooks.length, 2, `Topic "${topic}" must have a 2-line Vietnamese TikTok hook`);
      const resolved = resolveViralVisualMode(topic, topic, domain);
      assert.ok(resolved.visualMode, `Topic "${topic}" must resolve to a valid visualMode`);
    }

    // 4. Curated 3-scene Vietnamese scripts/subtitles for Wave 30 & Wave 37 STEM topics
    const { localizeSceneContent } = await import("./videoLocalization.js");
    const curatedWaveTopics: Array<{ topic: string; domain: string; expectedTokens: RegExp[] }> = [
      { topic: "Dijkstra Shortest Path", domain: "algorithms", expectedTokens: [/Dijkstra|Google Maps/i, /min-heap|nới lỏng/i, /O\(\(V\+E\) log V\)/i] },
      { topic: "Fourier Transform", domain: "mathematics", expectedTokens: [/Fourier|sóng sin/i, /tần số|phổ/i, /FFT|O\(N log N\)/i] },
      { topic: "Ideal Gas Law", domain: "chemistry", expectedTokens: [/PV = nRT/i, /áp suất|thể tích/i, /22\.4|khí thực/i] },
      { topic: "Simple Pendulum", domain: "physics", expectedTokens: [/2π|sqrt\(L\/g\)/i, /thế năng|động năng/i, /sin\(θ\)|phi tuyến/i] },
      { topic: "Bayes Theorem", domain: "mathematics", expectedTokens: [/16\.7%|tỉ lệ nền/i, /P\(A\|B\)|Bayes/i, /thư rác|AI|y khoa/i] },
      { topic: "Black Hole Event Horizon", domain: "astronomy", expectedTokens: [/Schwarzschild|Chân trời sự kiện/i, /8\.87|thời gian/i, /Spaghettification|mì Ý/i] },
      { topic: "DNA Replication", domain: "biology", expectedTokens: [/3 TỶ|A-T|C-G/i, /Helicase|DNA Polymerase/i, /mRNA|codon|protein/i] },
      { topic: "PageRank Algorithm", domain: "algorithms", expectedTokens: [/Google|PageRank|phiếu bầu/i, /0\.85|lướt web/i, /PR\(u\)|Markov|lặp lũy thừa/i] },
      { topic: "Fibonacci and Golden Ratio", domain: "mathematics", expectedTokens: [/Fibonacci|1, 1, 2/i, /1\.618|Tỷ lệ Vàng/i, /137\.5|hướng dương/i] },
      { topic: "CRISPR Gene Editing", domain: "biology", expectedTokens: [/CRISPR|RNA dẫn đường/i, /Cas9|NGG|PAM/i, /NHEJ|HDR/i] },
      { topic: "Quantum Entanglement", domain: "physics", expectedTokens: [/vướng víu lượng tử|Bell/i, /Nobel|Einstein|Bell/i, /ánh sáng|mật mã lượng tử/i] },
      { topic: "Game Theory Prisoner Dilemma", domain: "mathematics", expectedTokens: [/phản bội|im lặng|thưởng phạt/i, /Cân bằng Nash|chiến lược trội/i, /Tit-for-Tat|lặp lại/i] },
      { topic: "Double Slit Experiment", domain: "physics", expectedTokens: [/hai khe|vân.*giao thoa|d·sin/i, /\|ψ1 \+ ψ2\|²|sóng xác suất/i, /cảm biến|máy dò|2 vạch/i] },
      { topic: "Neural Attention Transformer", domain: "ai", expectedTokens: [/Transformer|Query|Key|Value/i, /softmax|√d_k|K\^T/i, /Multi-Head Attention|song song/i] },
      { topic: "RSA Public Key Encryption", domain: "cryptography", expectedTokens: [/nguyên tố|2048 bit|p·q/i, /Euler|φ\(n\)|c = m\^e mod n/i, /HTTPS|m = c\^d mod n|Shor/i] },
      { topic: "Chaos Theory Butterfly Effect", domain: "physics", expectedTokens: [/0\.0001|Cánh bướm|tất định/i, /Lorenz|σ=10|ρ=28/i, /Lyapunov|e\^\(λt\)|2 tuần/i] },
    ];
    for (const item of curatedWaveTopics) {
      const mockExp = {
        topic: item.topic,
        title: item.topic,
        domain: item.domain,
      } as any;
      for (let i = 0; i < 3; i++) {
        const mockScene = {
          sceneId: `test-sc-${i + 1}-generic`,
          title: `Step ${i + 1}`,
          purpose: "Generic purpose",
          durationSec: 6,
          conceptsCovered: [],
          subtitleCues: [],
        } as any;
        const localized = localizeSceneContent(mockScene, mockExp, i, "vi");
        assert.ok(localized.subtitleCues.length >= 2, `${item.topic} scene ${i + 1} must produce multiple Vietnamese cues`);
        const combinedText = `${localized.title} ${localized.purpose} ${localized.subtitleCues.map((c) => c.text).join(" ")}`;
        assert.match(
          combinedText,
          /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i,
          `${item.topic} scene ${i + 1} must contain Vietnamese diacritics`
        );
        assert.match(
          combinedText,
          item.expectedTokens[i]!,
          `${item.topic} scene ${i + 1} must include curated domain content, got: ${combinedText}`
        );
      }
    }
  });

  it("16. Guarantees every topic in the 66-topic autonomous catalog yields valid 2-line Vietnamese hooks (non-empty, <= 38 chars/line; Wave 50, 55 & 59 <= 34 chars/line) with zero 9:16 mobile clipping", async () => {
    const { AUTONOMOUS_CURATED_CATALOG } = await import("../m811/topicAndResearch.js");
    const { getViralHookLines, resolveViralVisualMode } = await import("./viralMotionBridge.js");

    // Regression: DNA Replication with "base" in title must route to biology (Double Helix), NEVER chemistry (Bohr atom)
    assert.equal(
      resolveViralVisualMode("DNA Replication", "3 TỶ cặp base DNA tự nhân đôi", "biology").visualMode,
      "biology"
    );

    assert.equal(AUTONOMOUS_CURATED_CATALOG.length, 66, "Autonomous curated catalog must contain 66 topics");

    const strict34Topics = new Set([
      "Fibonacci and Golden Ratio",
      "CRISPR Gene Editing",
      "Quantum Entanglement",
      "Game Theory Prisoner Dilemma",
      "Double Slit Experiment",
      "Neural Attention Transformer",
      "RSA Public Key Encryption",
      "Chaos Theory Butterfly Effect",
    ]);

    const forbiddenByDomain: Record<string, ReadonlySet<string>> = {
      biology: new Set(["chemistry", "physics", "cryptography", "astronomy", "sorting"]),
      chemistry: new Set(["biology", "cryptography", "astronomy", "sorting"]),
      cryptography: new Set(["biology", "chemistry", "physics", "astronomy"]),
      astronomy: new Set(["biology", "chemistry", "cryptography", "sorting"]),
      ai: new Set(["biology", "chemistry", "physics", "astronomy"]),
    };

    for (const entry of AUTONOMOUS_CURATED_CATALOG) {
      const hooks = getViralHookLines(entry.topic, entry.topic, "vi");
      assert.equal(
        hooks.length,
        2,
        `Catalog topic "${entry.topic}" must return exactly 2 Vietnamese hook lines, got ${JSON.stringify(hooks)}`
      );
      const { visualMode } = resolveViralVisualMode(entry.topic, hooks.join(" "), entry.domain);
      const forbidden = forbiddenByDomain[entry.domain];
      if (forbidden) {
        assert.ok(
          !forbidden.has(visualMode),
          `Domain hijack on "${entry.topic}" (domain=${entry.domain}): routed to incompatible visualMode "${visualMode}"`
        );
      }
      const maxLen = strict34Topics.has(entry.topic) ? 34 : 38;
      for (let i = 0; i < hooks.length; i++) {
        const line = hooks[i]!.trim();
        assert.ok(line.length > 0, `Catalog topic "${entry.topic}" hook line ${i + 1} must be non-empty`);
        assert.ok(
          line.length <= maxLen,
          `Catalog topic "${entry.topic}" hook line ${i + 1} exceeds ${maxLen} chars (${line.length}): "${line}"`
        );
      }
    }
  });

  it("17. Persists recent_music_tracks.json (last 12 tracks) and rotates consecutive exports across all 13 real epic tracks without back-to-back repeats", async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "m89_music_rot_"));
    try {
      const {
        RECENT_MUSIC_HISTORY_LIMIT,
        loadRecentMusicTracks,
        mergeExcludeMusicTracks,
        recordRecentMusicTrack,
      } = await import("./videoExporter.js");
      const { attributionForLocalMusic, pickLocalTrendMusic } = await import("../audio/musicLibrary.js");

      assert.equal(RECENT_MUSIC_HISTORY_LIMIT, 12);
      const historyPath = path.join(tmpRoot, "recent_music_tracks.json");
      const musicRoot = path.resolve(process.cwd(), "data", "music");

      // Missing or corrupt file gracefully returns []
      assert.deepEqual(loadRecentMusicTracks(historyPath), []);
      fs.writeFileSync(historyPath, "{not-valid-json", "utf8");
      assert.deepEqual(loadRecentMusicTracks(historyPath), []);

      // Simulate 16 consecutive exports with zero caller-supplied excludeMusicTracks
      const selectedTitles: string[] = [];
      const selectedProviders: string[] = [];
      for (let i = 0; i < 16; i++) {
        const persisted = loadRecentMusicTracks(historyPath, RECENT_MUSIC_HISTORY_LIMIT);
        const excludeTracks = mergeExcludeMusicTracks(undefined, persisted, RECENT_MUSIC_HISTORY_LIMIT);
        const picked = pickLocalTrendMusic(musicRoot, { excludeTracks });
        assert.ok(picked, `Expected a local epic track on consecutive export #${i + 1}`);
        const base = path.basename(picked!).toLowerCase();
        assert.notEqual(
          base,
          "epic_trend_mathbits.mp3",
          `Export #${i + 1} must not fall back to lavfi track while cycling 13 real epic tracks`
        );
        const attr = attributionForLocalMusic(picked!);
        const title = attr.title || path.basename(picked!);
        assert.ok(
          attr.provider === "pixabay" || attr.provider === "incompetech",
          `Export #${i + 1} expected pixabay or incompetech, got ${attr.provider}`
        );

        if (i > 0) {
          assert.notEqual(
            title,
            selectedTitles[i - 1],
            `Consecutive exports #${i} and #${i + 1} must never repeat the same track ("${title}")`
          );
        }

        selectedTitles.push(title);
        selectedProviders.push(attr.provider);
        const updated = recordRecentMusicTrack(title, historyPath, RECENT_MUSIC_HISTORY_LIMIT);
        assert.ok(updated.length <= RECENT_MUSIC_HISTORY_LIMIT);
        assert.equal(updated[0], title, "Most recently used track must be stored at index 0");
      }

      // First 13 consecutive exports must cover all 13 unique real epic tracks (3 Pixabay + 10 Incompetech)
      const firstCycle = selectedTitles.slice(0, 13);
      assert.equal(
        new Set(firstCycle).size,
        13,
        `Expected all 13 real epic tracks in first 13 exports, got ${new Set(firstCycle).size}: ${firstCycle.join(", ")}`
      );
      assert.equal(selectedProviders.slice(0, 13).filter((p) => p === "pixabay").length, 3);
      assert.equal(selectedProviders.slice(0, 13).filter((p) => p === "incompetech").length, 10);

      // Export #14 wraps cleanly back to track #1 (never repeating #13)
      assert.equal(selectedTitles[13], selectedTitles[0]);

      // Merging explicit caller excludes with persisted history keeps newest-first & caps at 12
      const persistedFinal = loadRecentMusicTracks(historyPath);
      assert.equal(persistedFinal.length, 12);
      const merged = mergeExcludeMusicTracks(["Custom Recent Track", persistedFinal[0]!], persistedFinal, 12);
      assert.equal(merged.length, 12);
      assert.equal(merged[0], "Custom Recent Track");
      assert.equal(merged[1], persistedFinal[0]);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
