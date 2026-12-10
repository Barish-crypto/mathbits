/**
 * M27 Creator Studio — unit + E2E with real packages / MP4 artifacts.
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
import { IntelligentCreativeDirector } from "../creative/intelligentCreativeDirector.js";
import { ContinuityCore } from "../continuity/continuityCore.js";
import { CinematicRenderCore } from "../cinematic/cinematicRenderCore.js";
import { ProductionQualityIntelligenceCore } from "../productionQa/productionQualityIntelligenceCore.js";
import { fixturesDir } from "../productionQa/store.js";
import {
  assertCreatorStudioNoThirteenthAgent,
  CREATOR_STUDIO_AGENT_MAP,
} from "./agentMapping.js";
import { CreatorStudioCore } from "./creatorStudioCore.js";
import { CREATOR_STUDIO_ENGINE_VERSION } from "./types.js";
import { CREATOR_STUDIO_DATA_ROOT } from "./store.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIX_MP4 = path.join(fixturesDir(), "m27_review_valid.mp4");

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
        "color=c=teal:s=360x640:d=1.5",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=1.5",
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

describe("M27 Creator Studio invariants", () => {
  it("maps onto exactly 9 agents and rejects a 10th Creator Studio BaseAgent", () => {
    assert.equal(expectedAgentCount(), 9);
    assertCreatorStudioNoThirteenthAgent();
    assert.equal(CREATOR_STUDIO_AGENT_MAP.dashboard, "ManagerAgent");
    assert.equal(CREATOR_STUDIO_AGENT_MAP.storyboard, "StoryboardAgent");
    assert.equal(CREATOR_STUDIO_AGENT_MAP.characterWorldLibrary, "StoryboardAgent");
    assert.equal(CREATOR_STUDIO_AGENT_MAP.videoReview, "QAInspectorAgent");
    assert.equal(CREATOR_STUDIO_AGENT_MAP.publish, "GrowthOptimizerAgent");
  });

  it("does not extend PIPELINE_STAGES / CHECKPOINT_STAGES", () => {
    assert.ok(!PIPELINE_STAGES.includes("creator_studio" as never));
    assert.ok(!CHECKPOINT_STAGES.includes("creator_studio" as never));
  });

  it("status is honest about free-produce and spend", () => {
    const core = new CreatorStudioCore();
    const st = core.status();
    assert.equal(st.milestone, "M27");
    assert.equal(st.engineVersion, CREATOR_STUDIO_ENGINE_VERSION);
    assert.equal(st.agentCount, expectedAgentCount());
    assert.equal(st.spendCents, 0);
    assert.equal(st.tikTokAutoPublish, false);
    assert.equal(st.fabricatedMetrics, false);
    assert.equal(st.freeProduceEntry, "/create");
    assert.equal(st.doesNotCompeteWithFreeProduce, true);
    assert.equal(st.jobsRemainsMonitor, true);
    assert.equal(st.virtualStudioSeparate, true);
    assert.equal(st.features.businessIntelligenceWorkspace, true);
    assert.ok(st.panes.includes("business-intelligence"));
    assert.equal(st.businessIntelligencePath, "/business-intelligence");
    assert.ok(st.panes.includes("autopilot"));
    assert.equal(st.autopilotPath, "/autopilot");
    assert.equal(st.features.autopilotControlCenter, true);
  });

  it("refuses secret-like project payloads", () => {
    const core = new CreatorStudioCore();
    assert.throws(
      () =>
        core.createProject({
          topic: "ok topic",
          notes: "api_key=sk-secret-should-fail",
        }),
      /secret/i
    );
  });
});

describe("M27 project / campaign / series index", () => {
  it("creates project, campaign, series with real zeros only", () => {
    const core = new CreatorStudioCore();
    const project = core.createProject({
      topic: "m27 project workspace topic",
      kind: "single",
      status: "active",
    });
    assert.equal(project.fabricatedMetrics, false);
    assert.equal(project.spendCents, 0);
    assert.ok(project.id.startsWith("proj_"));
    assert.ok(fs.existsSync(path.join(CREATOR_STUDIO_DATA_ROOT, "projects", `${project.id}.json`)));

    const campaign = core.createCampaign({
      title: "M27 campaign",
      niche: "education",
      goal: "shorts",
      projectIds: [project.id],
    });
    assert.equal(campaign.fabricatedMetrics, false);
    assert.ok(campaign.id.startsWith("camp_"));

    const series = core.createSeries({
      title: "M27 series",
      seedTopic: "everyday AI agents",
      episodes: [
        { topic: "ep1 intro", episodeIndex: 1 },
        { topic: "ep2 deepen", episodeIndex: 2 },
      ],
    });
    assert.equal(series.studioMode, "SERIES");
    assert.equal(series.episodes.length, 2);
    assert.equal(series.fabricatedMetrics, false);

    const listed = core.listProjects(20);
    assert.ok(listed.some((p) => p.id === project.id));
  });
});

describe("M27 E2E aggregation with real artifacts", () => {
  it("dashboard uses real job stats + package counts without fabricating", async () => {
    const core = new CreatorStudioCore();
    const dash = await core.buildDashboard({
      totalVideos: 3,
      inProgress: 1,
      completed: 1,
      failed: 1,
      source: "video_jobs",
    });
    assert.equal(dash.milestone, "M27");
    assert.equal(dash.fabricatedMetrics, false);
    assert.equal(dash.tikTokAutoPublish, false);
    assert.equal(dash.jobStats.totalVideos, 3);
    assert.equal(dash.jobStats.source, "video_jobs");
    assert.equal(typeof dash.packageCounts.creative, "number");
    assert.equal(dash.freeProduceEntry, "/create");
    assert.equal(dash.doesNotCompeteWithFreeProduce, true);
    assert.ok(dash.hardware.note.toLowerCase().includes("dual") || dash.hardware.note.includes("120"));
    assert.equal(dash.virtualStudio.gpuOffline, "unimplemented");
    assert.equal(dash.studioReliability.fabricated, false);
  });

  it("storyboard + library + review bind real M21/M23/M20/M24 artifacts", async () => {
    const creative = await new IntelligentCreativeDirector().compose({
      topic: "m27 storyboard desk lamp intro",
      language: "en",
      durationTargetSec: 20,
      persist: true,
      usePromptIntelligence: false,
    });
    assert.ok(creative.visualStory.length >= 3);

    const continuity = await new ContinuityCore().resolve({
      topic: "m27 library mentor world",
      language: "en",
      sceneCount: 3,
      characters: [
        {
          name: "Mentor",
          description: "calm coach in navy jacket",
          outfit: "navy jacket",
        },
      ],
      persist: true,
      usePromptIntelligence: false,
    });
    assert.ok(continuity.characters.length >= 1);

    const cinematic = await new CinematicRenderCore().compose({
      topic: "m27 review cinematic plate",
      language: "en",
      preset: "PREVIEW",
      executeRender: false,
      persist: true,
    });
    assert.ok(cinematic.id);

    const qa = new ProductionQualityIntelligenceCore();
    const report = await qa.run({
      videoPath: FIX_MP4,
      workDir: fixturesDir(),
      script: "M27 review narration for real artifact binding.",
      expectedDurationSec: 1.5,
      applySafeFixes: false,
      mocked: false,
    });
    assert.ok(report.id);
    assert.ok(fs.existsSync(FIX_MP4));

    const core = new CreatorStudioCore();
    const board = core.getStoryboard(creative.id);
    assert.equal(board.fabricated, false);
    assert.equal(board.source, "M21_creative_package");
    assert.equal(board.frames.length, creative.visualStory.length);
    assert.equal(board.virtualStudioDeepLink, "/virtual-studio");

    const library = core.getLibrary(40);
    assert.equal(library.fabricated, false);
    assert.equal(library.source, "M23_continuity");
    assert.ok(library.characters.some((c) => c.continuityPackageId === continuity.id));

    const project = core.createProject({
      topic: "m27 e2e linked project",
      kind: "campaign",
      artifacts: {
        creativePackageIds: [creative.id],
        continuityPackageIds: [continuity.id],
        cinematicPackageIds: [cinematic.id],
        productionQaReportIds: [report.id],
      },
    });
    assert.equal(project.artifacts.creativePackageIds[0], creative.id);

    const review = core.buildReview({
      videoPath: FIX_MP4,
      qaReportId: report.id,
      cinematicPackageId: cinematic.id,
      jobTopic: "m27 review",
    });
    assert.equal(review.fabricated, false);
    assert.equal(review.videoExists, true);
    assert.ok(review.videoPath && fs.existsSync(review.videoPath));
    assert.equal(review.productionQa?.reportId, report.id);
    assert.equal(review.cinematic?.packageId, cinematic.id);
    assert.match(review.honestyNote, /real media|verified/i);

    const control = await core.buildControl();
    assert.equal(control.fabricated, false);
    assert.equal(control.spendCents, 0);
    assert.ok(control.studio.modes.includes("SERIES"));
    assert.equal(control.controls.pause, "POST /api/ops/pause");
    assert.equal(control.controls.orchestrate, "POST /api/studio/orchestrate");
    assert.ok(control.virtualStudio);
    assert.equal(
      (control.virtualStudio as { honesty?: { gpuOffline?: string } }).honesty?.gpuOffline,
      "unimplemented"
    );
  });
});

describe("M27 free-produce entry preserved in source", () => {
  it("freeLivePipeline and Create route remain the produce entry", () => {
    const pipeline = fs.readFileSync(
      path.join(HERE, "../workflows/freeLivePipeline.ts"),
      "utf8"
    );
    assert.match(pipeline, /export async function runFreeLivePipeline|freeLivePipeline/);
    const routesFiles = [path.join(HERE, "../api/routes.ts")];
    const routesDir = path.join(HERE, "../api/routes");
    if (fs.existsSync(routesDir)) {
      for (const f of fs.readdirSync(routesDir).sort()) {
        if (f.endsWith(".ts")) routesFiles.push(path.join(routesDir, f));
      }
    }
    const routes = routesFiles.map((f) => fs.readFileSync(f, "utf8")).join("\n");
    assert.match(routes, /\/api\/pipeline\/free-produce/);
    assert.match(routes, /\/api\/creator-studio\/dashboard/);
    const createPages = [
      path.join(HERE, "../../../dashboard/src/app/create/page.tsx"),
      path.join(HERE, "../../../dashboard/src/app/studio/page.tsx"),
    ]
      .filter((p) => fs.existsSync(p))
      .map((p) => fs.readFileSync(p, "utf8"))
      .join("\n");
    assert.match(createPages, /free-produce|freeProduce|pipeline\/free-produce/);
    const studioPage = fs.readFileSync(
      path.join(HERE, "../../../dashboard/src/app/creator-studio/page.tsx"),
      "utf8"
    );
    assert.match(studioPage, /Free-produce entry/);
    assert.match(studioPage, /href=\"\/create\"/);
  });
});
