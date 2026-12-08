/**
 * M28 Distribution — unit + E2E real FFmpeg variant export.
 */
import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expectedAgentCount } from "../agents/agentRegistry.js";
import { PIPELINE_STAGES } from "../workflows/engine.js";
import { CHECKPOINT_STAGES } from "../ops/jobCheckpoints.js";
import { getFFmpegCommand } from "../utils/platform.js";
import {
  assertDistributionNoThirteenthAgent,
  DISTRIBUTION_AGENT_MAP,
} from "./agentMapping.js";
import { DistributionCore } from "./distributionCore.js";
import { probeMp4 } from "./platformAdaptationEngine.js";
import { platformCapabilityRegistry } from "./platformCapabilityRegistry.js";
import { DISTRIBUTION_ENGINE_VERSION } from "./types.js";
import { DISTRIBUTION_DATA_ROOT } from "./store.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIX_MP4 = path.join(DISTRIBUTION_DATA_ROOT, "fixtures", "m28_source.mp4");

function ensureFixtureMp4(): string {
  fs.mkdirSync(path.dirname(FIX_MP4), { recursive: true });
  if (!fs.existsSync(FIX_MP4)) {
    execFileSync(
      getFFmpegCommand(),
      [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "color=c=navy:s=720x1280:d=2",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=2",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-shortest",
        FIX_MP4,
      ],
      { stdio: "ignore" }
    );
  }
  assert.ok(fs.existsSync(FIX_MP4), "fixture mp4 missing");
  return FIX_MP4;
}

before(() => {
  ensureFixtureMp4();
});

describe("M28 Distribution invariants", () => {
  it("maps onto exactly 9 agents and rejects a 10th Distribution BaseAgent", () => {
    assert.equal(expectedAgentCount(), 9);
    assertDistributionNoThirteenthAgent();
    assert.equal(DISTRIBUTION_AGENT_MAP.publish, "GrowthOptimizerAgent");
    assert.equal(DISTRIBUTION_AGENT_MAP.adaptation, "VideoGeneratorAgent");
    assert.equal(DISTRIBUTION_AGENT_MAP.analytics, "GrowthOptimizerAgent");
  });

  it("does not extend PIPELINE_STAGES / CHECKPOINT_STAGES", () => {
    assert.ok(!PIPELINE_STAGES.includes("distribution" as never));
    assert.ok(!CHECKPOINT_STAGES.includes("distribution" as never));
  });

  it("status is honest about publishing disabled and spend", () => {
    const prev = process.env.DISTRIBUTION_AUTO_PUBLISH;
    const prevPipe = process.env.PIPELINE_AUTO_PUBLISH;
    delete process.env.DISTRIBUTION_AUTO_PUBLISH;
    delete process.env.PIPELINE_AUTO_PUBLISH;
    try {
      const core = new DistributionCore();
      const st = core.status();
      assert.equal(st.milestone, "M28");
      assert.equal(st.engineVersion, DISTRIBUTION_ENGINE_VERSION);
      assert.equal(st.agentCount, expectedAgentCount());
      assert.equal(st.spendCents, 0);
      assert.equal(st.fabricatedMetrics, false);
      assert.equal(st.publishingDisabledByDefault, true);
      assert.equal(st.publishingGloballyEnabled, false);
      assert.equal(st.freeProduceEntry, "/create");
      assert.equal(st.features.noFakePlatformSuccess, true);
    } finally {
      if (prev !== undefined) process.env.DISTRIBUTION_AUTO_PUBLISH = prev;
      else delete process.env.DISTRIBUTION_AUTO_PUBLISH;
      if (prevPipe !== undefined) process.env.PIPELINE_AUTO_PUBLISH = prevPipe;
      else delete process.env.PIPELINE_AUTO_PUBLISH;
    }
  });

  it("labels oauth platforms AUTH_REQUIRED or NOT_CONNECTED without inventing CONNECTED", () => {
    const caps = platformCapabilityRegistry.list();
    const byId = Object.fromEntries(caps.map((c) => [c.platform, c]));
    assert.ok(["AUTH_REQUIRED", "NOT_CONNECTED"].includes(byId.tiktok.connection));
    assert.ok(["AUTH_REQUIRED", "NOT_CONNECTED"].includes(byId.instagram.connection));
    assert.ok(["AUTH_REQUIRED", "NOT_CONNECTED"].includes(byId.youtube.connection));
    assert.equal(byId.facebook.connection, "NOT_CONNECTED");
    assert.equal(byId.linkedin.connection, "NOT_CONNECTED");
    assert.equal(byId.x.connection, "NOT_CONNECTED");
    assert.equal(byId.tiktok.remoteAcceptance, "UNKNOWN");
  });

  it("refuses secret-like payloads", () => {
    const core = new DistributionCore();
    assert.throws(
      () =>
        core.schedule({
          platform: "tiktok",
          scheduledAt: new Date().toISOString(),
          title: "ok",
          notes: "api_key=sk-secret-should-fail",
        }),
      /secret/i
    );
  });
});

describe("M28 E2E adaptation export", () => {
  it("creates real MP4 variants verified by ffprobe", async () => {
    const core = new DistributionCore();
    const source = ensureFixtureMp4();
    const pkg = await core.createVariants({
      sourcePath: source,
      topic: "M28 distribution e2e",
      platforms: ["tiktok", "instagram", "youtube"],
      profilesByPlatform: {
        tiktok: ["vertical_9x16"],
        instagram: ["square_1x1"],
        youtube: ["landscape_16x9"],
      },
      metadata: {
        topic: "M28 distribution e2e",
        hook: "Honest multi-platform adaptation",
        hashtags: ["m28", "distribution"],
      },
      maxDurationSec: 2,
    });

    assert.equal(pkg.variants.length, 3);
    assert.equal(pkg.publishingDisabledByDefault, true);
    assert.equal(pkg.fabricatedMetrics, false);
    assert.equal(pkg.spendCents, 0);

    for (const v of pkg.variants) {
      assert.ok(fs.existsSync(v.outputPath), `missing ${v.outputPath}`);
      assert.equal(v.verifiedByFfprobe, true);
      const probe = await probeMp4(v.outputPath);
      assert.equal(probe.width, v.width);
      assert.equal(probe.height, v.height);
      assert.ok(probe.durationSec > 0 && Number.isFinite(probe.durationSec));
      assert.ok(v.fileBytes > 0);
    }

    const tiktok = pkg.variants.find((v) => v.platform === "tiktok")!;
    assert.equal(tiktok.width, 1080);
    assert.equal(tiktok.height, 1920);
    const ig = pkg.variants.find((v) => v.platform === "instagram")!;
    assert.equal(ig.width, 1080);
    assert.equal(ig.height, 1080);
    const yt = pkg.variants.find((v) => v.platform === "youtube")!;
    assert.equal(yt.width, 1920);
    assert.equal(yt.height, 1080);

    assert.ok(pkg.metadata.length >= 3);
    assert.ok(pkg.metadata.every((m) => m.spendCents === 0));
  });

  it("calendar + approval + attemptPublish stay dry-run / not live", async () => {
    const core = new DistributionCore();
    const listed = core.listVariants(5);
    assert.ok(listed.length >= 1);
    const pkg = core.getVariantPackage(listed[0].id);
    assert.ok(pkg);
    const variant = pkg!.variants[0];

    const entry = core.schedule({
      platform: variant.platform,
      scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
      title: "M28 calendar slot",
      variantPackageId: pkg!.id,
      variantId: variant.id,
    });
    assert.equal(entry.publishedLive, false);
    assert.equal(entry.fabricatedMetrics, false);

    const approval = core.createApproval({
      variantPackageId: pkg!.id,
      variantId: variant.id,
      platform: variant.platform,
      explicitOptIn: true,
      reason: "test approval",
    });
    const decided = core.decideApproval(approval.id, "approved", "approved for dry-run");
    assert.equal(decided.decision, "approved");

    const prev = process.env.DISTRIBUTION_AUTO_PUBLISH;
    delete process.env.DISTRIBUTION_AUTO_PUBLISH;
    delete process.env.PIPELINE_AUTO_PUBLISH;
    try {
      const attempt = await core.attemptPublish({ approvalId: approval.id });
      assert.equal(attempt.publishedLive, false);
      assert.equal(attempt.success, false);
      assert.ok(["dry_run", "disabled", "auth_required", "not_connected"].includes(attempt.mode));
      assert.equal(attempt.fabricatedMetrics, false);
      assert.equal(attempt.mockDoesNotCountAsLive, true);
    } finally {
      if (prev !== undefined) process.env.DISTRIBUTION_AUTO_PUBLISH = prev;
      else delete process.env.DISTRIBUTION_AUTO_PUBLISH;
    }
  });

  it("analytics snapshots are honest nulls without fabricated metrics", () => {
    const core = new DistributionCore();
    const analytics = core.analytics(["tiktok", "facebook"]);
    assert.equal(analytics.fabricatedMetrics, false);
    assert.equal(analytics.scrapedRemote, false);
    for (const s of analytics.snapshots) {
      assert.equal(s.views, null);
      assert.equal(s.likes, null);
      assert.equal(s.fabricatedMetrics, false);
      assert.equal(s.scrapedRemote, false);
      assert.ok(["NOT_CONNECTED", "UNKNOWN", "AUTH_REQUIRED"].includes(s.connection));
    }
  });
});
