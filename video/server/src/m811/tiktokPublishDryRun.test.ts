import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { buildTikTokDryRunPlan } from "./tiktokPublishDryRun.js";

const ARTIFACTS = "C:/Project/video/server/data/m811_autonomous/artifacts";
const UPLOAD = path.join(ARTIFACTS, "m811_job_1797105371126_f606ba", "tiktok_upload.mp4");
const COVER = path.join(ARTIFACTS, "m811_job_1797105371126_f606ba", "cover.png");

describe("M8.11 tiktok publish dry-run", () => {
  it("builds a safe plan without any network/publish call", async (t) => {
    if (!fs.existsSync(UPLOAD)) {
      t.skip("upload artifact not present");
      return;
    }
    const prevPrivacy = process.env.TIKTOK_PRIVACY_LEVEL;
    process.env.TIKTOK_PRIVACY_LEVEL = "SELF_ONLY";
    const originalFetch = globalThis.fetch;
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      throw new Error("dry-run must not call fetch");
    }) as typeof fetch;
    try {
      const plan = await buildTikTokDryRunPlan({
        videoPath: UPLOAD,
        title: "Merge Sort — dry run",
        description: "No publish",
        hashtags: ["math", "algorithms"],
        coverPath: COVER,
        privacyLevel: "SELF_ONLY",
      });
      assert.equal(plan.dryRun, true);
      assert.equal(plan.publishCalled, false);
      assert.equal(fetchCalls, 0);
      assert.equal(plan.ok, true, plan.blockers.join("; "));
      assert.equal(plan.privacyLevel, "SELF_ONLY");
      assert.equal(plan.cover.exists, true);
      assert.equal(plan.payload.videoPath, UPLOAD);
      assert.equal(plan.payload.privacyLevel, "SELF_ONLY");
      assert.match(plan.video.sha256, /^[0-9a-f]{64}$/);
      assert.ok(plan.video.durationSec !== null && plan.video.durationSec > 0);
      assert.ok(plan.checks.some((c) => c.startsWith("readiness=")));
    } finally {
      globalThis.fetch = originalFetch;
      if (prevPrivacy === undefined) delete process.env.TIKTOK_PRIVACY_LEVEL;
      else process.env.TIKTOK_PRIVACY_LEVEL = prevPrivacy;
    }
  });
});