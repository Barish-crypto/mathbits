import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  M811AutonomousCreatorService,
  applyPinnedTopicSelection,
  normalizePinnedTopicKey,
  resolvePinnedTopic,
  setSharedM811AutonomousCreatorForTests,
} from "./autonomousCreator.js";
import { selectAutonomousTopic, VIRAL_CURATED_TOPICS } from "./topicAndResearch.js";
import { handleExperienceCreatorRoutes } from "../m69/routes/experienceCreatorRoutes.js";
import type { M811AutonomousJob } from "./types.js";

/**
 * pinnedTopic: ghim đúng topic catalog cho vòng sửa CREATE — bỏ qua
 * rotation/dedupe, rationale ghi rõ PINNED; tên lạ thì lỗi fail-loud
 * trước khi tạo job, không fallback xoay topic. Không ghim thì
 * rotation/dedupe cũ nguyên vẹn.
 */

const VACUUM = "Vacuum Fall Feather vs Hammer Quiz";
const GOLDFISH = "Goldfish Memory 3 Seconds Myth";

function tmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function emptyQueuePath(dir: string): string {
  return path.join(dir, "queue.json");
}

describe("pinnedTopic resolve (normalized matching)", () => {
  it("matches exact canonical names", () => {
    assert.equal(resolvePinnedTopic(VACUUM).canonicalTopic, VACUUM);
    assert.equal(resolvePinnedTopic(GOLDFISH).canonicalTopic, GOLDFISH);
  });

  it("matches case/punctuation/extra-space variants to the canonical name", () => {
    assert.equal(
      resolvePinnedTopic("  vacuum fall feather vs hammer quiz? ").canonicalTopic,
      VACUUM
    );
    assert.equal(
      resolvePinnedTopic("GOLDFISH   memory 3-seconds myth").canonicalTopic,
      GOLDFISH
    );
    assert.equal(resolvePinnedTopic("iss microgravity myth").canonicalTopic, "ISS Microgravity Myth");
  });

  it("normalizePinnedTopicKey strips Vietnamese diacritics", () => {
    assert.equal(normalizePinnedTopicKey("Cá vàng — trí nhớ 3 giây!"), "ca vang tri nho 3 giay");
  });

  it("unknown pinned topic throws fail-loud instead of falling back to rotation", () => {
    assert.throws(
      () => resolvePinnedTopic("Topic Khong Ton Tai XYZ 123"),
      /M811_PINNED_TOPIC_NOT_FOUND/
    );
    assert.throws(() => resolvePinnedTopic("   "), /M811_PINNED_TOPIC_NOT_FOUND/);
  });
});

describe("pinnedTopic selection vs rotation", () => {
  it("without pin, dedupe/rotation behavior is unchanged", () => {
    const dir = tmpDir("m811-pin-rotation-");
    const first = selectAutonomousTopic({
      queuePath: emptyQueuePath(dir),
      producedTopics: [],
      preferViralFormats: true,
    });
    assert.equal(first.pinned, undefined);
    const second = selectAutonomousTopic({
      queuePath: emptyQueuePath(dir),
      producedTopics: [
        { topic: first.selectedTopic, normalizedTopic: first.normalizedTopic, domain: first.domain },
      ],
      preferViralFormats: true,
    });
    assert.notEqual(second.selectedTopic, first.selectedTopic, "dedupe must move off produced topic");
    assert.equal(second.rotationUsed, false);
  });

  it("pinned canonical topic is selected even when already produced, rationale says PINNED", () => {
    const dir = tmpDir("m811-pin-dedupe-");
    const pinned = resolvePinnedTopic("vacuum fall feather vs hammer quiz");
    const selection = selectAutonomousTopic({
      queuePath: emptyQueuePath(dir),
      producedTopics: [{ topic: VACUUM, normalizedTopic: VACUUM, domain: "physics" }],
      topic: pinned.canonicalTopic,
      preferViralFormats: true,
      allowTopicRepeat: true,
    });
    applyPinnedTopicSelection(selection, pinned);
    assert.equal(selection.selectedTopic, VACUUM);
    assert.equal(selection.pinned, true);
    assert.equal(selection.pinnedTopicRequest, "vacuum fall feather vs hammer quiz");
    assert.equal(selection.rotationUsed, false);
    assert.match(selection.rationale, /^PINNED:/);
    assert.match(selection.rationale, /bỏ qua rotation\/dedupe/);
  });

  it("every viral catalog topic is pinnable by its exact name", () => {
    for (const entry of VIRAL_CURATED_TOPICS) {
      assert.equal(resolvePinnedTopic(entry.topic).canonicalTopic, entry.topic);
    }
  });
});

describe("pinnedTopic trigger validation (before job creation)", () => {
  it("unknown pinned topic rejects and creates no job", async () => {
    const svc = new M811AutonomousCreatorService({ storeDir: tmpDir("m811-pin-unknown-") });
    await assert.rejects(
      svc.triggerAutonomousCreate({
        tenantId: "tenant-pin",
        ownerId: "tenant-pin",
        pinnedTopic: "Topic La Hoac XYZ",
        async: true,
        produceVideo: false,
      }),
      /M811_PINNED_TOPIC_NOT_FOUND/
    );
    const status = svc.getStatus("tenant-pin");
    assert.equal(status.activeJob, null);
    assert.equal(status.recentHistory.length, 0);
  });

  it("pinnedTopic conflicting with topic rejects; matching topic is accepted by validation", async () => {
    const svc = new M811AutonomousCreatorService({ storeDir: tmpDir("m811-pin-conflict-") });
    await assert.rejects(
      svc.triggerAutonomousCreate({
        tenantId: "tenant-pin",
        ownerId: "tenant-pin",
        pinnedTopic: VACUUM,
        topic: GOLDFISH,
        async: true,
        produceVideo: false,
      }),
      /M811_PINNED_TOPIC_CONFLICT/
    );
    assert.equal(svc.getStatus("tenant-pin").recentHistory.length, 0);
  });

  it("non-string pinnedTopic rejects with M811_INVALID_PINNED_TOPIC", async () => {
    const svc = new M811AutonomousCreatorService({ storeDir: tmpDir("m811-pin-type-") });
    await assert.rejects(
      svc.triggerAutonomousCreate({
        tenantId: "tenant-pin",
        ownerId: "tenant-pin",
        pinnedTopic: 42 as unknown as string,
        async: true,
        produceVideo: false,
      }),
      /M811_INVALID_PINNED_TOPIC/
    );
  });

  it("pinned CREATE selects exactly the pinned topic despite a completed job of it", async () => {
    const dir = tmpDir("m811-pin-e2e-");
    const now = new Date().toISOString();
    const seed = {
      schemaVersion: "m8.11-autonomous-creator.v1",
      jobId: "m811_job_seed_pin",
      tenantId: "tenant-pin",
      ownerId: "tenant-pin",
      state: "COMPLETED",
      outcome: "publishable",
      stateHistory: [],
      warnings: [],
      topicSelection: {
        selectedTopic: VACUUM,
        normalizedTopic: VACUUM,
        domain: "physics",
        language: "vi",
        sourcePriorityUsed: "CONFIGURED_SERIES",
        configuredBrandId: "test",
        configuredNicheId: null,
        rationale: "seed",
        rotationUsed: false,
        trendingClaimed: false,
        candidatesEvaluated: [],
        selectedAt: now,
      },
      research: null,
      designPlan: null,
      m810JobId: null,
      experienceId: null,
      versionId: null,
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
      createdAt: now,
      updatedAt: now,
      completedAt: now,
    } as unknown as M811AutonomousJob;
    fs.writeFileSync(path.join(dir, "m811_jobs.json"), JSON.stringify([seed], null, 2), "utf8");

    const svc = new M811AutonomousCreatorService({ storeDir: dir });
    const { job } = await svc.triggerAutonomousCreate({
      tenantId: "tenant-pin",
      ownerId: "tenant-pin",
      pinnedTopic: "vacuum fall feather vs hammer quiz",
      async: true,
      produceVideo: false,
    });
    assert.equal(job.requestOptions?.pinnedTopic, "vacuum fall feather vs hammer quiz");
    assert.equal(job.requestOptions?.topic, VACUUM);
    assert.ok(job.warnings.some((w) => w.startsWith("PINNED_TOPIC:")), job.warnings.join(" | "));

    const deadline = Date.now() + 15_000;
    while (!job.topicSelection && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 25));
    }
    assert.ok(job.topicSelection, "topicSelection must be set");
    assert.equal(job.topicSelection.selectedTopic, VACUUM);
    assert.equal(job.topicSelection.pinned, true);
    assert.equal(job.topicSelection.rotationUsed, false);
    assert.match(job.topicSelection.rationale, /^PINNED:/);

    svc.cancelJob(job.jobId, "tenant-pin");
    await svc.waitForJob(job.jobId);
  });
});

describe("pinnedTopic route POST /api/v1/autonomous-creator/create", () => {
  async function callRoute(body: Record<string, unknown>) {
    const captured: Array<Record<string, unknown>> = [];
    const fake = {
      triggerAutonomousCreate: async (opts: Record<string, unknown>) => {
        captured.push({ ...opts });
        if (opts.pinnedTopic === "Topic La XYZ") {
          throw new Error("M811_PINNED_TOPIC_NOT_FOUND: pinnedTopic \"Topic La XYZ\" không khớp");
        }
        return {
          job: { jobId: "m811_job_fake", warnings: [] },
          deduplicated: false,
          reason: "CREATED",
        };
      },
      getStatus: () => ({ createDefaults: { preferViralFormats: true } }),
    };
    setSharedM811AutonomousCreatorForTests(
      fake as unknown as M811AutonomousCreatorService
    );
    const result: {
      ok: { data: unknown; status?: number } | null;
      err: { code: string; message: string } | null;
    } = { ok: null, err: null };
    try {
      const handled = await handleExperienceCreatorRoutes({
        req: { method: "POST", path: "/api/v1/autonomous-creator/create", body, headers: {} },
        res: {} as never,
        path: "/api/v1/autonomous-creator/create",
        method: "POST",
        user: { id: "owner-pin", email: "o@test.local", role: "owner" },
        query: {},
        sendOk: (data: unknown, opts?: { status?: number }) => {
          result.ok = { data, status: opts?.status };
        },
        sendErr: (code: string, message: string) => {
          result.err = { code, message };
        },
      } as never);
      assert.equal(handled, true);
    } finally {
      setSharedM811AutonomousCreatorForTests(null);
    }
    return { captured, ok: result.ok, err: result.err };
  }

  it("forwards pinnedTopic to the creator", async () => {
    const { captured, ok, err } = await callRoute({ pinnedTopic: VACUUM, produceVideo: false });
    assert.equal(err, null);
    assert.ok(ok);
    assert.equal(captured.length, 1);
    assert.equal(captured[0]!.pinnedTopic, VACUUM);
  });

  it("omits pinnedTopic when not sent (rotation default untouched)", async () => {
    const { captured, err } = await callRoute({ produceVideo: false });
    assert.equal(err, null);
    assert.equal("pinnedTopic" in captured[0]!, false);
  });

  it("maps unknown pinned topic to VALIDATION_ERROR", async () => {
    const { err } = await callRoute({ pinnedTopic: "Topic La XYZ" });
    assert.equal(err?.code, "VALIDATION_ERROR");
    assert.match(err?.message ?? "", /M811_PINNED_TOPIC_NOT_FOUND/);
  });

  it("rejects non-string pinnedTopic before reaching the creator", async () => {
    const { captured, err } = await callRoute({ pinnedTopic: 42 });
    assert.equal(captured.length, 0);
    assert.equal(err?.code, "VALIDATION_ERROR");
    assert.match(err?.message ?? "", /M811_INVALID_PINNED_TOPIC/);
  });
});
