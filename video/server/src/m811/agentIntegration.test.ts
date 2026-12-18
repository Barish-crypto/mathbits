/**
 * M8.11 — Canonical 9-Agent Pipeline Integration & Agent Logic Tests
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const m811Dir = path.dirname(fileURLToPath(import.meta.url));
import { AGENT_CATALOG } from "../agents/agentRegistry.js";
import {
  buildViralManagerBeatNote,
  computeSceneBudget,
  isValidTopologicalPlan,
  isViralContentFormat,
  resolveEffectiveContentFormat,
  resolveViralDurationTargetSec,
  ManagerAgent,
} from "../agents/manager.js";
import {
  classifyTopicDomain,
  TrendHunterAgent,
  buildViralTrendAngles,
} from "../agents/trendHunter.js";
import {
  ResearchAgent,
  buildCuratedViralResearchClaims,
  buildViralResearchFormatHint,
  refineResearchClaims,
  scoreClaimRelevance,
} from "../agents/research.js";
import {
  ScriptwriterAgent,
  buildCuratedViralScriptFallback,
  buildViralScriptFormatHint,
  resolveScriptPadBits,
} from "../agents/scriptwriter.js";
import {
  StoryboardAgent,
  buildCuratedViralStoryboardFallback,
  buildViralStoryboardFormatHint,
} from "../agents/storyboard.js";
import {
  QAInspectorAgent,
  buildViralFormatQaChecks,
  viralFormatHashtagPattern,
  viralNumberHookHasMagnitude,
} from "../agents/qaInspector.js";
import {
  VisualGeneratorAgent,
  applyViralVisualEnrichment,
  buildViralVisualCraftHint,
} from "../agents/visualGenerator.js";
import {
  VideoGeneratorAgent,
  resolveViralComposeProfile,
} from "../agents/videoGenerator.js";
import {
  GrowthOptimizerAgent,
  buildViralFallbackDescription,
  buildViralFallbackTitle,
  buildViralThumbnailConcept,
  resolveViralGrowthTitle,
  resolveViralThumbnailConcept,
  sanitizeHashtags,
  truncateWordBoundary,
  viralFormatHashtags,
} from "../agents/growthOptimizer.js";
import {
  auditVietnameseSubtitleCues,
  localizeTopicTitle,
  localizeViralConceptCardLine,
  localizeViralStatPillValue,
  resolveCuratedSceneKeyLine,
  repairVietnameseCueBoundaries,
  splitViralVietnameseCues,
} from "../m89/videoLocalization.js";
import { M89UniversalExperienceExporter } from "../m89/index.js";
import { M810UniversalExperienceCreator } from "../m810/index.js";
import { M811AutonomousCreatorService } from "./autonomousCreator.js";
import {
  M811AgentSession,
  buildCleanWordBoundaryTopicTag,
  buildContentFormatPromptGuidance,
  cleanGrowthHashtags,
  loadPriorLessonPatches,
} from "./agentIntegration.js";
import {
  AUTONOMOUS_CURATED_CATALOG,
  VIRAL_CURATED_TOPICS,
  resolveM811AudioMode,
  resolveM811PreferViral,
  resolveM811SceneCount,
  selectAutonomousTopic,
  viralSceneCountMismatchWarning,
  auditViralCuratedTopicRegistry,
  countViralRemainingByFormat,
} from "./topicAndResearch.js";
import { buildM810SemanticTruth } from "../m810/skillRouter.js";

describe("M8.11 — Canonical 9-Agent Integration & Logic", () => {
  it("executes all 9 canonical agents and passes all 5 cross-agent logicAudit checks", async () => {
    const prevAgentLlm = process.env.AGENT_LLM;
    process.env.AGENT_LLM = "off";
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-agents-test-"));

    try {
      const exporter = new M89UniversalExperienceExporter({
        exportRootDir: path.join(tmpDir, "m89"),
      });
      const m810 = new M810UniversalExperienceCreator({
        storeDir: path.join(tmpDir, "m810"),
        exporter,
      });
      const service = new M811AutonomousCreatorService({
        storeDir: path.join(tmpDir, "m811"),
        m810Creator: m810,
        exporter,
      });

      const res = await service.triggerAutonomousCreate({
        tenantId: "tenant-agent-test",
        ownerId: "owner-agent-test",
        topic: "Merge Sort Algorithm",
        async: false,
        produceVideo: false,
      });

      assert.equal(res.job.state, "COMPLETED", `Expected COMPLETED, got ${res.job.state}: ${res.job.error?.message ?? ""}`);
      assert.ok(res.job.agentExecution, "job.agentExecution must be populated");

      const exec = res.job.agentExecution!;
      assert.equal(exec.totalCatalogAgents, AGENT_CATALOG.length);
      assert.equal(exec.allCatalogAgentsExecuted, true);
      assert.equal(exec.executedCount, AGENT_CATALOG.length);
      assert.equal(exec.succeededCount, AGENT_CATALOG.length);
      assert.ok(exec.workflowId.length > 0);

      const executedIds = new Set(exec.records.map((r) => r.agentId));
      for (const catalogEntry of AGENT_CATALOG) {
        assert.ok(
          executedIds.has(catalogEntry.id),
          `Missing execution record for canonical agent ${catalogEntry.className} (${catalogEntry.id})`
        );
      }

      assert.ok(exec.scriptPreview && exec.scriptPreview.hook.length > 0, "ScriptwriterAgent output missing");
      assert.equal(exec.scriptPreview.language, "vi", "Canonical agents should align with Vietnamese video locale");
      assert.equal(exec.storyboardSceneCount, 15, "90s mặc định phải cho 15 cảnh ngắn");
      assert.ok(exec.growthMetadata && exec.growthMetadata.title.length > 0, "GrowthOptimizerAgent metadata missing");

      const qualityArtifact = res.job.artifacts.find((a) => a.kind === "quality_report");
      assert.ok(qualityArtifact && fs.existsSync(qualityArtifact.filePath), "quality_and_provenance.json must exist");
      const qualityJson = JSON.parse(fs.readFileSync(qualityArtifact.filePath, "utf8")) as {
        agentExecution?: { allCatalogAgentsExecuted?: boolean } | null;
        warnings?: string[];
      };
      assert.equal(qualityJson.agentExecution?.allCatalogAgentsExecuted, true);
      assert.ok(Array.isArray(qualityJson.warnings), "quality_and_provenance.json must persist warnings array");

      assert.equal(exec.logicAudit.passed, true, `Logic audit failed: ${JSON.stringify(exec.logicAudit.checks)}`);
      // Baseline was 5 core checks; CREATE_BASELINE / content-visual gates may add more.
      assert.ok(exec.logicAudit.totalChecks >= 5, `expected ≥5 logic checks, got ${exec.logicAudit.totalChecks}`);
      assert.equal(exec.logicAudit.passedCount, exec.logicAudit.totalChecks);
    } finally {
      if (prevAgentLlm === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prevAgentLlm;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("QAInspectorAgent viral gates: 90s/15 cảnh, hook, audio", async () => {
    const pass = buildViralFormatQaChecks({
      contentFormat: "myth_vs_fact",
      sceneCount: 15,
      hookText: "Không trọng lực trên ISS? SAI!",
      audioMode: "voice_and_music",
      expectedDurationSec: 90,
    });
    assert.ok(pass.every((c) => c.passed));
    assert.ok(pass.some((c) => c.checkType === "viral_scene_budget"));
    assert.ok(pass.some((c) => c.checkType === "viral_hook_shape"));

    const numberPass = buildViralFormatQaChecks({
      contentFormat: "surprising_number",
      sceneCount: 3,
      hookText: "Ánh sáng: 7,5 vòng/giây!",
      audioMode: "voice_and_music",
      expectedDurationSec: 18,
    });
    assert.ok(numberPass.every((c) => c.passed));
    assert.ok(numberPass.some((c) => c.checkType === "viral_hook_shape" && c.passed));

    const numberFail = buildViralFormatQaChecks({
      contentFormat: "surprising_number",
      sceneCount: 3,
      hookText: "Một sự thật bất ngờ về thiên nhiên",
      audioMode: "voice_and_music",
      expectedDurationSec: 18,
    });
    assert.ok(numberFail.some((c) => c.checkType === "viral_hook_shape" && !c.passed));
    assert.equal(viralNumberHookHasMagnitude("Một sự thật bất ngờ về thiên nhiên"), false);
    assert.equal(viralNumberHookHasMagnitude("Một thìa sao neutron: hàng trăm triệu tấn!"), true);
    assert.equal(viralNumberHookHasMagnitude("Xích đạo: ≈ 1.670 km/h!"), true);
    assert.equal(viralNumberHookHasMagnitude("Kênh sét ≈ 30.000 K"), true);
    assert.equal(viralNumberHookHasMagnitude("Pin đặc ≈ 400 Wh/kg"), true);
    const numberViScale = buildViralFormatQaChecks({
      contentFormat: "surprising_number",
      sceneCount: 3,
      hookText: "Một thìa sao neutron: hàng trăm triệu tấn!",
      audioMode: "voice_and_music",
      expectedDurationSec: 18,
    });
    assert.ok(numberViScale.some((c) => c.checkType === "viral_hook_shape" && c.passed));

    const fail = buildViralFormatQaChecks({
      contentFormat: "quiz_reveal",
      sceneCount: 5,
      hookText: "Dừng lại vài giây nếu bạn đang vướng chủ đề này trong cuộc sống hàng ngày",
      audioMode: "music_only",
      expectedDurationSec: 90,
    });
    assert.ok(fail.some((c) => c.checkType === "viral_scene_budget" && !c.passed));
    assert.ok(fail.some((c) => c.checkType === "viral_duration_window" && c.passed), "90s là mặc định mới");
    assert.ok(fail.some((c) => c.checkType === "viral_hook_shape" && !c.passed));
    assert.ok(fail.some((c) => c.checkType === "viral_audio_mode" && !c.passed));
    assert.equal(buildViralFormatQaChecks({ contentFormat: "explainer", sceneCount: 5 }).length, 0);

    // Infer viral format + hook from curated topic when contentFormat/hookText omitted.
    const inferred = buildViralFormatQaChecks({
      topic: "Ice Vs Water 0C Colder Quiz",
      sceneCount: 3,
      expectedDurationSec: 18,
      audioMode: "voice_and_music",
      hashtags: ["#ThuThach2Giay", "#STEMViral"],
    });
    assert.ok(inferred.some((c) => c.checkType === "viral_scene_budget" && c.passed));
    assert.ok(inferred.some((c) => c.checkType === "viral_hook_shape" && c.passed));
    assert.ok(inferred.some((c) => c.checkType === "viral_hashtag_mix" && c.passed));
    assert.equal(buildViralFormatQaChecks({ topic: "Huffman Coding Compression", sceneCount: 3 }).length, 0);

    const tilde = buildViralFormatQaChecks({
      contentFormat: "myth_vs_fact",
      hookText: "g ~9.81 m/s²? SAI!",
    });
    assert.ok(tilde.some((c) => c.checkType === "viral_vi_number_hygiene" && !c.passed));

    assert.ok(viralFormatHashtagPattern("myth_vs_fact")!.test("#LamTuongVsSuThat #STEMViral"));
    const tagPass = buildViralFormatQaChecks({
      contentFormat: "quiz_reveal",
      hashtags: ["#ThuThach2Giay", "#STEMViral", "#hocnhanh"],
    });
    assert.ok(tagPass.some((c) => c.checkType === "viral_hashtag_mix" && c.passed));
    const tagFail = buildViralFormatQaChecks({
      contentFormat: "surprising_number",
      hashtags: ["#random", "#fyp"],
    });
    assert.ok(tagFail.some((c) => c.checkType === "viral_hashtag_mix" && !c.passed));

    const agent = new QAInspectorAgent();
    const res = await agent.execute(
      {
        videoJobId: "j-qa1",
        checks: ["content_score"],
        productionSuccess: true,
        contentPassed: true,
        contentFormat: "myth_vs_fact",
        sceneCount: 3,
        hookText: "Không trọng lực trên ISS? SAI!",
        audioMode: "voice_and_music",
        expectedDurationSec: 18,
        actualDurationSec: 18,
        liveResults: [{ checkType: "pipeline_ok", passed: true, details: "ok" }],
      },
      { jobId: "j-qa1", workflowId: "w-qa1", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
    );
    assert.equal(res.success, true);
    assert.ok(res.data!.results.some((r) => r.checkType === "viral_scene_budget" && r.passed));
    assert.equal(res.data!.passed, true);
  });

  it("ManagerAgent: 90s mặc định, duration tường minh thắng, ~15 cảnh", async () => {
    assert.equal(isViralContentFormat("myth_vs_fact"), true);
    assert.equal(isViralContentFormat("explainer"), false);
    assert.equal(computeSceneBudget(90, "myth_vs_fact"), 15);
    assert.equal(computeSceneBudget(45, "quiz_reveal"), 8);
    assert.equal(computeSceneBudget(30), 5);
    assert.equal(resolveViralDurationTargetSec(90, "myth_vs_fact"), 90);
    assert.equal(resolveViralDurationTargetSec(30, "myth_vs_fact"), 30);
    assert.equal(resolveViralDurationTargetSec(15, "quiz_reveal"), 15);
    assert.equal(resolveViralDurationTargetSec(30, "explainer"), 30);
    // Infer viral format from curated topic when contentFormat omitted.
    assert.equal(resolveEffectiveContentFormat("Heat Loss Through Head Myth"), "myth_vs_fact");
    assert.equal(computeSceneBudget(90, undefined, "Heat Loss Through Head Myth"), 15);
    assert.equal(resolveViralDurationTargetSec(90, undefined, "Sneeze Speed 160 km/h Number"), 90);
    assert.match(
      buildViralManagerBeatNote(undefined, 18, true, "Salt Water Boiling Point Quiz"),
      /quiz_reveal|A-vs-B|thử thách/i
    );
    assert.match(buildViralManagerBeatNote("myth_vs_fact", 18, true), /lật lầm tưởng|myth_vs_fact/i);
    assert.match(buildViralManagerBeatNote("quiz_reveal", 18, true), /A-vs-B|thử thách/i);
    assert.match(buildViralManagerBeatNote("surprising_number", 18, false), /shocking number|formula/i);
    assert.equal(buildViralManagerBeatNote("explainer", 30, true), "");

    const prev = process.env.AGENT_LLM;
    process.env.AGENT_LLM = "off";
    try {
      const agent = new ManagerAgent();
      const myth = await agent.execute(
        {
          jobId: "j-mgr1",
          userId: "u",
          topic: "ISS Microgravity Myth",
          mode: "m811_autonomous",
          language: "vi",
          durationTargetSec: 30,
          contentFormat: "myth_vs_fact",
        },
        { jobId: "j-mgr1", workflowId: "w-mgr1", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(myth.success, true);
      assert.equal(myth.data!.sceneBudget, 5);
      assert.equal(myth.data!.durationTargetSec, 30);
      assert.match(myth.data!.rationale || "", /myth_vs_fact|3-beat/i);
      const inferred = await agent.execute(
        {
          jobId: "j-mgr-inf",
          userId: "u",
          topic: "Bats Blind Myth",
          mode: "m811_autonomous",
          language: "vi",
          durationTargetSec: 30,
        },
        { jobId: "j-mgr-inf", workflowId: "w-mgr-inf", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(inferred.success, true);
      assert.equal(inferred.data!.sceneBudget, 5);
      assert.equal(inferred.data!.durationTargetSec, 30);
      assert.match(inferred.data!.rationale || "", /myth_vs_fact|3-beat/i);
    } finally {
      if (prev === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prev;
    }
  });

  it("ManagerAgent validates topological dependency order and computes scene budgets", () => {
    const valid = AGENT_CATALOG.map((a) => a.stage);
    assert.equal(isValidTopologicalPlan(valid), true);

    // Swap script before research (dependency violation)
    const brokenOrder = [...valid];
    const rIdx = brokenOrder.indexOf("research");
    const sIdx = brokenOrder.indexOf("script");
    [brokenOrder[rIdx], brokenOrder[sIdx]] = [brokenOrder[sIdx], brokenOrder[rIdx]];
    assert.equal(isValidTopologicalPlan(brokenOrder), false);

    // Missing stage
    assert.equal(isValidTopologicalPlan(valid.slice(0, -1)), false);

    assert.equal(computeSceneBudget(15), 3);
    assert.equal(computeSceneBudget(30), 5);
    assert.equal(computeSceneBudget(45), 8);
    assert.equal(computeSceneBudget(90), 15);
  });

  it("resolveM811AudioMode defaults voice_and_music for curated Valid 9:16 CREATE topics", () => {
    assert.equal(
      resolveM811AudioMode({ topic: "ISS Microgravity Myth", envAudioMode: "" }),
      "voice_and_music"
    );
    assert.equal(
      resolveM811AudioMode({ topic: "Vacuum Fall Feather vs Hammer Quiz", envAudioMode: null }),
      "voice_and_music"
    );
    assert.equal(
      resolveM811AudioMode({ topic: "Speed of Sound 343 m/s Number", envAudioMode: "" }),
      "voice_and_music"
    );
    assert.equal(
      resolveM811AudioMode({ topic: "Huffman Coding Compression", envAudioMode: "" }),
      "music_only"
    );
    assert.equal(
      resolveM811AudioMode({
        explicit: "music_only",
        topic: "ISS Microgravity Myth",
        envAudioMode: "voice_and_music",
      }),
      "music_only"
    );
    assert.equal(
      resolveM811AudioMode({ topic: "Huffman Coding Compression", envAudioMode: "voice_and_music" }),
      "voice_and_music"
    );
    // Create pre-topic seed: viral-first defaults to voice+music (no Music Only flash).
    assert.equal(
      resolveM811AudioMode({ preferViralFormats: true, envAudioMode: "" }),
      "voice_and_music"
    );
    assert.equal(
      resolveM811AudioMode({ preferViralFormats: false, envAudioMode: "" }),
      "music_only"
    );
    assert.equal(
      resolveM811AudioMode({ preferViralFormats: true, envAudioMode: "music_only" }),
      "music_only"
    );
  });

  it("countViralRemainingByFormat matches unused VIRAL_CURATED_TOPICS by format", () => {
    const full = countViralRemainingByFormat([]);
    const audited = auditViralCuratedTopicRegistry().counts;
    assert.deepEqual(full, audited);
    const first = VIRAL_CURATED_TOPICS[0]!.topic;
    const afterOne = countViralRemainingByFormat([first.toLowerCase()]);
    const totalLeft =
      afterOne.myth_vs_fact + afterOne.quiz_reveal + afterOne.surprising_number;
    assert.equal(totalLeft, VIRAL_CURATED_TOPICS.length - 1);
  });

  it("Create pipeline preserves requestedAudioMode and preferViralFormats on later audio resolves", () => {
    const raw = fs.readFileSync(path.join(m811Dir, "autonomousCreator.ts"), "utf8");
    assert.match(
      raw,
      /\.\.\.job\.audioSubtitleStatus,[\s\S]*?requestedAudioMode:\s*voiceDowngraded\s*\?\s*\(job\.audioSubtitleStatus\.requestedAudioMode \?\? "voice_and_music"\)\s*:\s*plannedAudioMode/,
      "Mid-pipeline audioSubtitleStatus refresh must keep the original requestedAudioMode when voice preflight downgraded the plan, otherwise the planned mode"
    );
    assert.match(
      raw,
      /const resolveRenderAudioMode = \(\) =>\s*resolveM811AudioMode\(\{[\s\S]*?preferViralFormats,/,
      "resolveRenderAudioMode must pass preferViralFormats (shared by PLANNING/RENDERING voice gates)"
    );
    assert.match(
      raw,
      /let requestedAudioMode = voiceDowngraded\s*\?\s*"music_only"\s*:\s*resolveRenderAudioMode\(\);[\s\S]*?applyVoicePreflightGate\(\{[\s\S]*?audioMode: requestedAudioMode,/,
      "RENDERING must re-run the voice preflight gate with the resolved audio mode unless voice preflight downgraded to music_only"
    );
  });

  it("Create trigger option JSDoc names Valid 9:16 CREATE audio/pool honesty", () => {
    const typesSrc = fs.readFileSync(path.join(m811Dir, "types.ts"), "utf8");
    assert.match(
      typesSrc,
      /Audio policy for Valid 9:16 CREATE MP4 \(defaults voice_and_music for curated CREATE topics/
    );
    assert.match(
      typesSrc,
      /prioritize Valid 9:16 CREATE myth\/quiz\/number topics in autonomous selection/
    );
    assert.match(
      typesSrc,
      /Valid 9:16 CREATE zero-config autonomous mode picks the topic/
    );
    assert.match(
      typesSrc,
      /Production CREATE profile defaults to real vertical Valid 9:16 CREATE MP4/
    );
    assert.doesNotMatch(typesSrc, /prioritize viral myth_vs_fact \/ quiz_reveal STEM topics/);
  });

  it("Create service header JSDoc names Valid 9:16 CREATE lock/lifecycle honesty", () => {
    const creatorSrc = fs.readFileSync(path.join(m811Dir, "autonomousCreator.ts"), "utf8");
    assert.match(creatorSrc, /One-Click Valid 9:16 CREATE Service/);
    assert.match(creatorSrc, /Atomic per-tenant CREATE lock/);
    assert.match(creatorSrc, /Valid 9:16 CREATE status \+ active job \+ CREATE history/);
    assert.match(creatorSrc, /ZERO-CONFIGURATION Valid 9:16 CREATE entry point/);
    assert.doesNotMatch(creatorSrc, /Atomic per-tenant creation lock & rapid/);
  });

  it("OpenAPI Create routes document Valid 9:16 CREATE createDefaults and Voice+Music", async () => {
    const { M69_V1_ROUTE_CATALOG } = await import("../m69/openapi.js");
    const status = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "GET" && r.path === "/api/v1/autonomous-creator/status"
    );
    assert.ok(status, "Expected autonomous-creator status route in OpenAPI catalog");
    assert.match(status.summary, /Valid 9:16 CREATE/i);
    assert.match(status.summary, /createDefaults/);
    assert.match(status.summary, /format mix|pool remaining/i);
    assert.match(status.summary, /curated_rotate/);
    assert.match(status.summary, /cancelled/i);
    assert.match(status.summary, /total CREATE jobs/i);
    assert.match(status.summary, /Recent Valid 9:16 CREATE/);
    assert.match(status.summary, /recent jobs window/i);
    assert.match(status.summary, /skillsAvailableCount/);
    assert.match(status.summary, /recentHistory/);
    assert.match(status.summary, /artifacts\/warnings\/quality|warnings/);
    assert.match(status.summary, /providerPolicy/);
    assert.match(status.summary, /\$0 CREATE paid switch/);
    assert.match(status.summary, /singularity/i);
    assert.match(status.summary, /Idle\/Running\/Maintenance CREATE status|Safe Fast/i);
    assert.match(status.summary, /CREATE Safe Fast/);
    assert.match(status.summary, /CREATE High\/Medium\/Low/);
    assert.match(status.summary, /CREATE domains\/skills\/engines/);
    assert.match(status.summary, /network CREATE honesty/);
    assert.match(status.summary, /active CREATE job/);
    const createValidated = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "POST" && r.path === "/api/v1/quality/create-validated"
    );
    assert.ok(createValidated, "Expected quality create-validated route in OpenAPI catalog");
    assert.match(createValidated.summary, /Valid 9:16 CREATE workflow/);
    assert.match(createValidated.summary, /CREATE M8\.8 quality gate/);
    assert.match(createValidated.summary, /CREATE safe repair/);
    assert.match(createValidated.summary, /CREATE quality report/);
    const composerCreate = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "POST" && r.path === "/api/v1/composer/create"
    );
    assert.ok(composerCreate, "Expected composer create route in OpenAPI catalog");
    assert.match(composerCreate.summary, /Valid 9:16 CREATE compose/);
    assert.match(composerCreate.summary, /CREATE Validation/);
    const universalCreate = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "POST" && r.path === "/api/v1/universal-creator/create"
    );
    assert.ok(universalCreate, "Expected universal-creator create route in OpenAPI catalog");
    assert.match(universalCreate.summary, /Valid 9:16 CREATE end-to-end/);
    assert.match(universalCreate.summary, /CREATE Skills/);
    assert.match(universalCreate.summary, /CREATE M8\.8 Quality Gate/);
    const universalJobs = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "GET" && r.path === "/api/v1/universal-creator/jobs"
    );
    assert.ok(universalJobs);
    assert.match(universalJobs.summary, /Valid 9:16 CREATE M8\.10 jobs/);
    assert.match(universalJobs.summary, /CREATE progress/);
    const createPlan = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "POST" && r.path === "/api/v1/create/plan"
    );
    assert.ok(createPlan, "Expected create/plan route in OpenAPI catalog");
    assert.match(createPlan.summary, /Valid 9:16 CREATE CreateVideoRequest/);
    assert.match(createPlan.summary, /CREATE production plan/);
    const universalEdit = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "PATCH" && r.path === "/api/v1/universal-creator/jobs/{id}/edit"
    );
    assert.ok(universalEdit);
    assert.match(universalEdit.summary, /Valid 9:16 CREATE scene/);
    assert.match(universalEdit.summary, /CREATE M8\.8 revalidation/);
    const universalVersions = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "GET" && r.path === "/api/v1/universal-creator/versions"
    );
    assert.ok(universalVersions);
    assert.match(universalVersions.summary, /Valid 9:16 CREATE experience versions/);
    const vizCreate = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "POST" && r.path === "/api/v1/visualizations/create"
    );
    assert.ok(vizCreate);
    assert.match(vizCreate.summary, /Valid 9:16 CREATE a semantic-driven M8\.1/);
    assert.match(vizCreate.summary, /CREATE context/);
    const expCreate = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "POST" && r.path === "/api/v1/experiences/create"
    );
    assert.ok(expCreate);
    assert.match(expCreate.summary, /Valid 9:16 CREATE a semantic-driven M8\.3/);
    assert.match(expCreate.summary, /CREATE simulations/);
    const simCreate = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "POST" && r.path === "/api/v1/simulations/experiments"
    );
    assert.ok(simCreate);
    assert.match(simCreate.summary, /Valid 9:16 CREATE, execute/);
    assert.match(simCreate.summary, /CREATE simulation experiment/);
    const exportProfiles = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "POST" && r.path === "/api/v1/exports/profiles"
    );
    assert.ok(exportProfiles);
    assert.match(exportProfiles.summary, /Valid 9:16 CREATE or update/);
    assert.match(exportProfiles.summary, /CREATE export profile/);
    const create = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "POST" && r.path === "/api/v1/autonomous-creator/create"
    );
    assert.ok(create, "Expected autonomous-creator create route in OpenAPI catalog");
    assert.match(create.summary, /Valid 9:16 CREATE/i);
    assert.match(create.summary, /Valid 9:16 CREATE job/);
    assert.match(create.summary, /voice\+music/i);
    assert.match(create.summary, /createDefaults/);
    assert.match(create.summary, /success and failure/i);
    assert.match(create.summary, /ACTIVE_LOCK_DEDUP/);
    assert.match(create.summary, /IDEMPOTENCY_REPLAY/);
    assert.match(create.summary, /per-tenant CREATE lock/i);
    assert.match(create.summary, /network CREATE notices/i);
    const jobList = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "GET" && r.path === "/api/v1/autonomous-creator/jobs"
    );
    assert.ok(jobList);
    assert.match(jobList.summary, /createDefaults echo/i);
    assert.match(jobList.summary, /totals/i);
    assert.match(jobList.summary, /catalog remaining|skills/i);
    assert.match(jobList.summary, /CREATE Voice \+ Music/);
    const jobGet = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "GET" && r.path === "/api/v1/autonomous-creator/jobs/{id}"
    );
    assert.ok(jobGet);
    assert.match(jobGet.summary, /Valid 9:16 CREATE/i);
    assert.match(jobGet.summary, /music attribution/i);
    assert.match(jobGet.summary, /agentExecution/i);
    assert.match(jobGet.summary, /growth hashtags/i);
    assert.match(jobGet.summary, /logicAudit/i);
    assert.match(jobGet.summary, /unifiedVerification|layersRun/i);
    assert.match(jobGet.summary, /Vision QA/i);
    assert.match(jobGet.summary, /fabricatedCitations/i);
    assert.match(jobGet.summary, /trendingClaimed/i);
    assert.match(jobGet.summary, /performance/i);
    assert.match(jobGet.summary, /stage details/i);
    assert.match(jobGet.summary, /research facts/i);
    assert.match(jobGet.summary, /skill routing/i);
    assert.match(jobGet.summary, /domain\/subdomain|domains/i);
    assert.match(jobGet.summary, /codecs/i);
    assert.match(jobGet.summary, /music providers|music attribution provider/i);
    assert.match(jobGet.summary, /licenses|license/i);
    assert.match(jobGet.summary, /mimeType|mime/i);
    assert.match(jobGet.summary, /job states|job state/i);
    assert.match(jobGet.summary, /error codes|error\.code/i);
    assert.match(jobGet.summary, /Vision categories|findings categories/i);
    assert.match(jobGet.summary, /requiredCapability/i);
    assert.match(jobGet.summary, /coverApplied/i);
    assert.match(jobGet.summary, /CREATE job poll|CREATE release/i);
    assert.match(jobGet.summary, /network CREATE poll honesty/);
    const jobCancel = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "POST" && r.path === "/api/v1/autonomous-creator/jobs/{id}/cancel"
    );
    assert.ok(jobCancel);
    assert.match(jobCancel.summary, /Valid 9:16 CREATE/i);
    assert.match(jobCancel.summary, /CANCELLED|per-tenant/i);
    assert.match(jobCancel.summary, /Esc dismisses CREATE notices only/i);
    assert.match(jobCancel.summary, /per-tenant CREATE lock/i);
    const jobRetry = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "POST" && r.path === "/api/v1/autonomous-creator/jobs/{id}/retry"
    );
    assert.ok(jobRetry);
    assert.match(jobRetry.summary, /Valid 9:16 CREATE/i);
    assert.match(jobRetry.summary, /bounded retries|RETRY_LIMIT/i);
    assert.match(jobRetry.summary, /pressing CREATE for a fresh Valid 9:16 CREATE job/i);
    const jobVideo = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "GET" && r.path === "/api/v1/autonomous-creator/jobs/{id}/video"
    );
    assert.ok(jobVideo);
    assert.match(jobVideo.summary, /validated Valid 9:16 CREATE MP4/i);
    assert.match(jobVideo.summary, /Valid video_mp4/i);
    assert.match(jobVideo.summary, /verified CREATE preview player/);
    const jobDownload = M69_V1_ROUTE_CATALOG.find(
      (r) => r.method === "GET" && r.path === "/api/v1/autonomous-creator/jobs/{id}/download"
    );
    assert.ok(jobDownload);
    assert.match(jobDownload.summary, /Valid 9:16 CREATE artifact/i);
    assert.match(jobDownload.summary, /SHA-256/i);
    assert.match(jobDownload.summary, /rejects Invalid CREATE|artifactId/i);
    assert.match(jobDownload.summary, /marks Invalid CREATE as not downloadable/);
  });

  it("Create route echoes createDefaults on failure and uses Valid 9:16 CREATE maintenance copy", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const here = path.dirname(fileURLToPath(import.meta.url));
    const routeSrc = fs.readFileSync(
      path.join(here, "../m69/routes/experienceCreatorRoutes.ts"),
      "utf8"
    );
    assert.match(routeSrc, /TOPIC_POOL_EXHAUSTED/);
    assert.match(routeSrc, /Still echo createDefaults on failure/);
    assert.match(
      routeSrc,
      /Valid 9:16 CREATE is paused for maintenance/
    );
    assert.match(
      routeSrc,
      /Viewers cannot trigger Valid 9:16 CREATE/
    );
    assert.match(routeSrc, /Viewers cannot cancel Valid 9:16 CREATE jobs/);
    assert.match(routeSrc, /Viewers cannot retry Valid 9:16 CREATE jobs/);
  });

  it("Create status exposes totalCancelled for Valid 9:16 CREATE honesty strip", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const here = path.dirname(fileURLToPath(import.meta.url));
    const creatorSrc = fs.readFileSync(path.join(here, "autonomousCreator.ts"), "utf8");
    assert.match(
      creatorSrc,
      /totalCancelled:\s*history\.filter\(\(j\) => j\.state === "CANCELLED"\)\.length/
    );
    assert.match(creatorSrc, /skillsAvailableCount,/);
    assert.match(creatorSrc, /listCanonicalSkills\(\)/);
    assert.match(creatorSrc, /Valid 9:16 CREATE cancelled by request/);
    assert.match(creatorSrc, /Valid 9:16 CREATE cancelled while queued/);
    assert.match(creatorSrc, /Valid 9:16 CREATE safe retry attempt/);
    assert.match(creatorSrc, /Valid 9:16 CREATE lock acquired/);
    assert.match(creatorSrc, /Valid 9:16 CREATE evaluating topic sources/);
    assert.match(creatorSrc, /Valid 9:16 CREATE researching & fact-checking/);
    assert.match(creatorSrc, /Valid 9:16 CREATE evaluating mandatory M8\.8/);
    assert.match(creatorSrc, /Valid 9:16 CREATE completed "/);
    assert.match(creatorSrc, /Valid 9:16 CREATE rendering 9:16 MP4 \(Voice \+ Music/);
    assert.match(creatorSrc, /Valid 9:16 CREATE failed:/);
    assert.match(creatorSrc, /M811_RETRY_NOT_ALLOWED: Valid 9:16 CREATE job/);
    assert.match(creatorSrc, /M811_RETRY_LIMIT_EXCEEDED: Valid 9:16 CREATE job/);
    assert.match(creatorSrc, /M811_TENANT_LOCK_BUSY: Another Valid 9:16 CREATE job/);
    assert.match(creatorSrc, /M811_VIDEO_NOT_AVAILABLE: Valid 9:16 CREATE job/);
    assert.match(creatorSrc, /M811_ARTIFACT_INVALID_OR_MISSING: Valid 9:16 CREATE artifact/);
  });

  it("Create jobs list echoes createDefaults and Valid 9:16 CREATE totals", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const here = path.dirname(fileURLToPath(import.meta.url));
    const routeSrc = fs.readFileSync(
      path.join(here, "../m69/routes/experienceCreatorRoutes.ts"),
      "utf8"
    );
    assert.match(routeSrc, /autonomous-creator\/jobs/);
    assert.match(routeSrc, /createDefaults: status\.createDefaults/);
    assert.match(routeSrc, /totalCancelled: status\.totalCancelled/);
    assert.match(routeSrc, /Valid 9:16 CREATE job operation failed/);
    assert.match(routeSrc, /Valid 9:16 CREATE failed/);
    assert.match(routeSrc, /TENANT_LOCK_BUSY/);
  });

  it("resolveM811PreferViral defaults viral-first with explicit/env kill switch", () => {
    assert.equal(resolveM811PreferViral({ explicit: null, envPreferViral: "" }), true);
    assert.equal(resolveM811PreferViral({ explicit: undefined, envPreferViral: null }), true);
    assert.equal(resolveM811PreferViral({ explicit: true, envPreferViral: "0" }), true);
    assert.equal(resolveM811PreferViral({ explicit: false, envPreferViral: "1" }), false);
    assert.equal(resolveM811PreferViral({ explicit: null, envPreferViral: "0" }), false);
    assert.equal(resolveM811PreferViral({ explicit: null, envPreferViral: "false" }), false);
    assert.equal(resolveM811PreferViral({ explicit: null, envPreferViral: "1" }), true);
  });

  it("VIRAL_CURATED_TOPICS uses Hammer quiz title aligned with curated vacuum_fall match", () => {
    assert.ok(VIRAL_CURATED_TOPICS.some((t) => t.topic === "Vacuum Fall Feather vs Hammer Quiz"));
    assert.ok(!VIRAL_CURATED_TOPICS.some((t) => /vs Iron Quiz/i.test(t.topic)));
    assert.equal(
      resolveM811AudioMode({ topic: "Vacuum Fall Feather vs Hammer Quiz", envAudioMode: "" }),
      "voice_and_music"
    );
  });

  it("resolveM811SceneCount: 15 cảnh mặc định 90s, fallback tường minh thắng", () => {
    assert.equal(resolveM811SceneCount({ topic: "ISS Microgravity Myth" }), 15);
    assert.equal(resolveM811SceneCount({ topic: "Honeybee Wingbeat 230 Hz Number", fallbackSceneCount: 2 }), 2);
    assert.equal(resolveM811SceneCount({ topic: "Huffman Coding Compression", fallbackSceneCount: 5 }), 5);
    assert.equal(resolveM811SceneCount({ fallbackSceneCount: 4 }), 4);
    assert.equal(viralSceneCountMismatchWarning("ISS Microgravity Myth", 15), null);
    assert.match(
      viralSceneCountMismatchWarning("ISS Microgravity Myth", 5) || "",
      /viral_scene_count_mismatch.*got=5/
    );
    assert.equal(viralSceneCountMismatchWarning("Huffman Coding Compression", 5), null);
  });

  it("resolveViralCoverTitle prefers curated ≤2s hooks for Valid 9:16 CREATE topics", async () => {
    const { resolveViralCoverTitle } = await import("./visualFrameQa.js");
    assert.equal(
      resolveViralCoverTitle("ISS Microgravity Myth", "Some long localized title"),
      "Không trọng lực trên ISS? SAI!"
    );
    assert.match(resolveViralCoverTitle("Honeybee Wingbeat 230 Hz Number", "Bee"), /230/);
    assert.equal(
      resolveViralCoverTitle("Huffman Coding Compression", "Huffman Coding Compression"),
      "Huffman Coding Compression"
    );
    assert.equal(resolveViralCoverTitle(undefined, ""), "MathBits");
  });

  it("buildViralPostReadyCopy seeds caption with curated hook + viral hashtags", async () => {
    const { buildViralPostReadyCopy } = await import("./autonomousCreator.js");
    const myth = buildViralPostReadyCopy({
      topic: "ISS Microgravity Myth",
      fallbackTitle: "ISS Microgravity",
      language: "vi",
    });
    assert.match(myth.title, /Không trọng lực trên ISS\? SAI!/i);
    assert.match(myth.hashtagLine, /LamTuongVsSuThat|#STEMViral|#MathBits/i);
    assert.match(myth.captionBody, /Không trọng lực/);
    assert.match(myth.description, /Không trọng lực trên ISS\? SAI!/i);

    const drifted = buildViralPostReadyCopy({
      topic: "ISS Microgravity Myth",
      tiktokTitle: "Video khoa học thú vị về ISS",
      tiktokDescription: "Video khoa học thú vị về không gian và ISS.",
      language: "vi",
    });
    assert.match(drifted.title, /Không trọng lực trên ISS\? SAI!/i);
    assert.match(drifted.description, /Không trọng lực trên ISS\? SAI!/i);
    assert.ok(!drifted.captionBody.startsWith("Video khoa học"));

    const explicit = buildViralPostReadyCopy({
      topic: "ISS Microgravity Myth",
      tiktokTitle: "Không trọng lực trên ISS? SAI! — custom",
      tiktokHashtags: ["#Custom"],
      language: "vi",
    });
    assert.match(explicit.title, /Không trọng lực trên ISS\? SAI!/i);
    assert.match(explicit.hashtagLine, /#Custom/);
  });

  it("auditViralCuratedTopicRegistry: all 39 viral topics resolve curated 3-beat formats", () => {
    const audit = auditViralCuratedTopicRegistry();
    assert.equal(audit.ok, true, `Viral registry failures: ${audit.failures.join("; ")}`);
    assert.equal(audit.counts.myth_vs_fact, 16);
    assert.equal(audit.counts.quiz_reveal, 11);
    assert.equal(audit.counts.surprising_number, 12);
    assert.equal(
      audit.counts.myth_vs_fact + audit.counts.quiz_reveal + audit.counts.surprising_number,
      VIRAL_CURATED_TOPICS.length
    );
  });

  it("VideoGeneratorAgent resolves viral compose profile voice_and_music + 3-beat SFX", async () => {
    const profile = resolveViralComposeProfile({
      topic: "ISS Microgravity Myth",
      contentFormat: "myth_vs_fact",
      durationTargetSec: 30,
    });
    assert.ok(profile);
    assert.equal(profile!.audioMode, "voice_and_music");
    // 90s mặc định: explicit 30s thắng, không khóa viral 3 cảnh/18s nữa
    assert.equal(profile!.sceneCount, 5);
    assert.equal(profile!.targetDurationSec, 30);
    assert.equal(profile!.aspectRatio, "9:16");
    assert.equal(profile!.sfxBeats.length, 3);
    assert.deepEqual(profile!.sfxBeats, ["whoosh", "impact", "ding"]);
    const quizProfile = resolveViralComposeProfile({
      topic: "Vacuum Fall Feather vs Hammer Quiz",
      contentFormat: "quiz_reveal",
    });
    assert.deepEqual(quizProfile!.sfxBeats, ["whoosh", "reveal", "ding"]);
    const numberProfile = resolveViralComposeProfile({
      topic: "Neutron Star Teaspoon 110 Mt Number",
      contentFormat: "surprising_number",
    });
    assert.deepEqual(numberProfile!.sfxBeats, ["impact", "whoosh", "ding"]);
    assert.equal(resolveViralComposeProfile({ topic: "Huffman Coding Compression" }), null);

    const agent = new VideoGeneratorAgent();
    const res = await agent.execute(
      {
        assets: [
          { sceneNumber: 1, url: "mock://a.png" },
          { sceneNumber: 2, url: "mock://b.png" },
        ],
        topic: "Vacuum Fall Feather vs Hammer Quiz",
        contentFormat: "quiz_reveal",
        durationTargetSec: 30,
        audioMode: "music_only",
      },
      { jobId: "j-vd1", workflowId: "w-vd1", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
    );
    assert.equal(res.success, true);
    assert.ok(res.data!.composeProfile);
    assert.equal(res.data!.composeProfile!.contentFormat, "quiz_reveal");
    assert.equal(res.data!.composeProfile!.audioMode, "voice_and_music");
    assert.deepEqual(res.data!.composeProfile!.sfxBeats, ["whoosh", "reveal", "ding"]);
    assert.equal(res.data!.clips.length, 5); // 30s explicit -> 5 cảnh, không khóa 3
    assert.ok(res.data!.clips.every((c) => c.provider === "mock_viral_compose"));
  });

  it("VisualGeneratorAgent enriches myth/quiz scenes with curated viral visual craft", async () => {
    const prev = process.env.AGENT_LLM;
    process.env.AGENT_LLM = "off";
    try {
      const craft = buildViralVisualCraftHint("ISS Microgravity Myth", "myth_vs_fact", 1);
      assert.ok(craft);
      assert.match(craft!, /STEM viral myth_vs_fact/i);
      assert.match(craft!, /myth bust|diagram:/i);
      const boardCraft = buildViralVisualCraftHint("ISS Microgravity Myth", "myth_vs_fact");
      assert.match(boardCraft!, /3-beat myth|bust → mechanism/i);
      assert.match(
        buildViralVisualCraftHint("Vacuum Fall Feather vs Hammer Quiz", "quiz_reveal")!,
        /3-beat quiz|bet → reveal/i
      );
      assert.match(
        buildViralVisualCraftHint("Neutron Star Teaspoon 110 Mt Number", "surprising_number")!,
        /3-beat number|magnitude hero/i
      );
      assert.match(
        buildViralVisualCraftHint("Earth Equator Spin 1670 km/h Number", "surprising_number", 1)!,
        /hero magnitude|1[,.]?670|v XÍCH ĐẠO/i
      );
      assert.match(
        buildViralVisualCraftHint("Lightning Hotter Than Sun Quiz", "quiz_reveal", 1)!,
        /quiz prompt:|Sét nóng hơn Mặt Trời\?/i
      );
      assert.match(
        buildViralVisualCraftHint("Chameleon Camouflage Myth", "myth_vs_fact", 1)!,
        /myth bust hook:|Đổi màu để ẩn\? SAI!/i
      );

      const enriched = applyViralVisualEnrichment(
        [
          { sceneNumber: 1, visualPrompt: "orbital station" },
          { sceneNumber: 2, visualPrompt: "free fall" },
          { sceneNumber: 3, visualPrompt: "earth" },
        ],
        "ISS Microgravity Myth",
        "myth_vs_fact"
      );
      assert.match(enriched[0].visualPrompt, /STEM viral myth_vs_fact/i);
      assert.equal(
        applyViralVisualEnrichment([{ sceneNumber: 1, visualPrompt: "x" }], "Huffman Coding", "explainer")[0]
          .visualPrompt,
        "x"
      );

      const agent = new VisualGeneratorAgent();
      const res = await agent.execute(
        {
          scenes: [
            { sceneNumber: 1, visualPrompt: "ISS cabin" },
            { sceneNumber: 2, visualPrompt: "orbit diagram" },
            { sceneNumber: 3, visualPrompt: "earth view" },
          ],
          topic: "ISS Microgravity Myth",
          language: "vi",
          contentFormat: "myth_vs_fact",
        },
        { jobId: "j-vg1", workflowId: "w-vg1", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(res.success, true);
      assert.equal(res.data!.assets.length, 3);
      assert.ok(res.data!.assets.every((a) => /STEM viral myth_vs_fact/i.test(a.prompt)));
    } finally {
      if (prev === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prev;
    }
  });

  it("TrendHunterAgent seeds curated myth/quiz viral angles at top rank", async () => {
    const prev = process.env.AGENT_LLM;
    const prevViral = process.env.M811_PREFER_VIRAL;
    process.env.AGENT_LLM = "off";
    delete process.env.M811_PREFER_VIRAL;
    try {
      const built = buildViralTrendAngles("ISS Microgravity Myth", "vi", "myth_vs_fact");
      assert.ok(built.length >= 3);
      assert.match(built[0].topic, /Không trọng lực trên ISS\? SAI!/i);
      assert.equal(built[0].metadata.contentFormat, "myth_vs_fact");
      assert.ok(built[0].confidence >= 0.9);

      const hunter = new TrendHunterAgent();
      const myth = await hunter.execute(
        {
          topic: "ISS Microgravity Myth",
          language: "vi",
          contentFormat: "myth_vs_fact",
          preferViralFormats: true,
        },
        { jobId: "j-th1", workflowId: "w-th1", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(myth.success, true);
      assert.match(myth.data!.trends[0].topic, /Không trọng lực trên ISS\? SAI!/i);
      assert.equal(myth.data!.trends[0].metadata.contentFormat, "myth_vs_fact");
      assert.ok(myth.data!.trends[0].confidence >= myth.data!.trends[1].confidence);

      const quiz = await hunter.execute(
        {
          topic: "Vacuum Fall Feather vs Hammer Quiz",
          language: "vi",
          contentFormat: "quiz_reveal",
          preferViralFormats: true,
        },
        { jobId: "j-th2", workflowId: "w-th2", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(quiz.success, true);
      assert.equal(quiz.data!.trends[0].metadata.contentFormat, "quiz_reveal");
      assert.ok(/quiz|đoán|\?/i.test(quiz.data!.trends[0].topic));

      const numberAngles = buildViralTrendAngles(
        "Neutron Star Teaspoon 110 Mt Number",
        "vi",
        "surprising_number"
      );
      assert.ok(numberAngles.length >= 3);
      assert.match(numberAngles[0].topic, /110|thìa|neutron/i);
      assert.equal(numberAngles[0].metadata.hookStyle, "number");
      assert.equal(numberAngles[0].metadata.contentFormat, "surprising_number");
      assert.match(numberAngles[1].topic, /công thức|con số sốc/i);

      const number = await hunter.execute(
        {
          topic: "Neutron Star Teaspoon 110 Mt Number",
          language: "vi",
          contentFormat: "surprising_number",
          preferViralFormats: true,
        },
        { jobId: "j-th3", workflowId: "w-th3", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(number.success, true);
      assert.equal(number.data!.trends[0].metadata.contentFormat, "surprising_number");
      assert.equal(number.data!.trends[0].metadata.hookStyle, "number");
    } finally {
      if (prev === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prev;
      if (prevViral === undefined) delete process.env.M811_PREFER_VIRAL;
      else process.env.M811_PREFER_VIRAL = prevViral;
    }
  });

  it("TrendHunterAgent classifies STEM domains and ranks deduplicated angles", async () => {
    const prev = process.env.AGENT_LLM;
    process.env.AGENT_LLM = "off";
    try {
      assert.equal(classifyTopicDomain("Merge Sort Algorithm"), "algorithm_cs");
      assert.equal(classifyTopicDomain("Black Hole Event Horizon"), "physics_astro");
      assert.equal(classifyTopicDomain("Fourier Transform"), "mathematics");
      assert.equal(classifyTopicDomain("Chameleon Camouflage Myth"), "biology");
      assert.equal(classifyTopicDomain("Nerve Signal 100 m/s Number"), "biology");
      assert.equal(classifyTopicDomain("Lightning Hotter Than Sun Quiz"), "physics_astro");
      assert.equal(classifyTopicDomain("Earth Equator Spin 1670 km/h Number"), "physics_astro");
      assert.equal(classifyTopicDomain("Blood Blue Veins Myth"), "biology");

      const hunter = new TrendHunterAgent();
      const res = await hunter.execute(
        { topic: "Dijkstra Shortest Path Algorithm", language: "vi" },
        { jobId: "j1", workflowId: "w1", userId: "u1", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(res.success, true);
      const trends = res.data!.trends;
      assert.ok(trends.length >= 3);
      assert.ok(trends[0].confidence >= trends[1].confidence);
      assert.equal(trends[0].metadata.domain, "algorithm_cs");
      assert.ok(!trends[0].topic.includes("3 mẹo nhanh"), "STEM topic should not use generic tips template");
    } finally {
      if (prev === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prev;
    }
  });

  it("ResearchAgent deduplicates claims and ranks topic-grounded claims higher", () => {
    const topic = "Merge Sort Algorithm";
    assert.ok(scoreClaimRelevance("Merge Sort uses divide and conquer in O(n log n)", topic) > 0);
    assert.equal(scoreClaimRelevance("Bananas grow in tropical climates", topic), 0);

    const refined = refineResearchClaims(
      [
        { claim: "Bananas grow in tropical climates", verified: true, confidence: 0.8, sources: ["test"] },
        { claim: "Merge Sort Algorithm splits arrays and merges in O(n log n)", verified: true, confidence: 0.8, sources: ["test"] },
        { claim: "Merge Sort Algorithm splits arrays and merges in O(n log n)", verified: true, confidence: 0.8, sources: ["test"] },
      ],
      topic
    );
    assert.equal(refined.length, 2, "Duplicate claim must be removed");
    assert.ok(refined[0].claim.includes("Merge Sort"), "Topic-grounded claim must rank first");
    assert.ok(refined[0].confidence > refined[1].confidence);
  });

  it("ResearchAgent seeds curated myth_vs_fact / quiz_reveal claims instead of generic niche tips", async () => {
    const prev = process.env.AGENT_LLM;
    process.env.AGENT_LLM = "off";
    try {
      const seeded = buildCuratedViralResearchClaims("ISS Microgravity Myth");
      assert.ok(seeded.length >= 2, `Expected curated viral claims, got ${seeded.length}`);
      assert.ok(
        seeded.some((c) => /89%|8\.69|vi trọng lực|rơi tự do|không trọng lực/i.test(c.claim)),
        `Expected ISS microgravity science claim, got: ${seeded.map((c) => c.claim).join(" | ")}`
      );
      assert.ok(seeded.every((c) => c.sources.some((s) => s.startsWith("curated_stem:"))));
      assert.deepEqual(buildCuratedViralResearchClaims("Huffman Coding Compression"), []);

      const numberSeeded = buildCuratedViralResearchClaims("Light Travels Earth 7.5 Laps Number");
      assert.ok(numberSeeded.length >= 2);
      assert.ok(
        numberSeeded.some((c) => /7[,.]?5|299|c\s*≈|vòng/i.test(c.claim)),
        `Expected light-speed magnitude claim, got: ${numberSeeded.map((c) => c.claim).join(" | ")}`
      );
      const earthSpinSeeded = buildCuratedViralResearchClaims("Earth Equator Spin 1670 km/h Number");
      assert.ok(
        earthSpinSeeded.some((c) => /1[,.]?670|v XÍCH ĐẠO|465/i.test(c.claim)),
        `Expected equator spin pill/magnitude claim, got: ${earthSpinSeeded.map((c) => c.claim).join(" | ")}`
      );
      const chameleonSeeded = buildCuratedViralResearchClaims("Chameleon Camouflage Myth");
      assert.ok(
        chameleonSeeded.some((c) => /ngụy trang|tàng hình|tín hiệu xã hội|Lầm tưởng/i.test(c.claim)),
        `Expected chameleon scene-1 card claim, got: ${chameleonSeeded.map((c) => c.claim).join(" | ")}`
      );
      const lightningQuizSeeded = buildCuratedViralResearchClaims("Lightning Hotter Than Sun Quiz");
      assert.ok(
        lightningQuizSeeded.some((c) => /5[,.]?772|Quang cầu|Sét:|đoán/i.test(c.claim)),
        `Expected lightning quiz scene-1 card claim, got: ${lightningQuizSeeded.map((c) => c.claim).join(" | ")}`
      );

      assert.match(buildViralResearchFormatHint("ISS Microgravity Myth", "myth_vs_fact"), /myth_vs_fact|misconception/i);
      assert.match(buildViralResearchFormatHint("Vacuum Fall Feather vs Hammer Quiz", "quiz_reveal"), /quiz_reveal|A-vs-B|bet/i);
      assert.match(
        buildViralResearchFormatHint("Honeybee Wingbeat 230 Hz Number", "surprising_number"),
        /surprising_number|shocking magnitude/i
      );
      assert.equal(buildViralResearchFormatHint("Huffman Coding Compression", "explainer"), "");

      const agent = new ResearchAgent();
      const myth = await agent.execute(
        { topic: "ISS Microgravity Myth", language: "vi", contentFormat: "myth_vs_fact" },
        { jobId: "j-r1", workflowId: "w-r1", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(myth.success, true);
      assert.ok(myth.data!.claims.length >= 2);
      assert.ok(
        myth.data!.claims.some((c) => /89%|8\.69|rơi tự do|vi trọng lực/i.test(c.claim)),
        `ResearchAgent fallback must use curated ISS facts, got: ${myth.data!.claims.map((c) => c.claim).join(" | ")}`
      );

      const quiz = await agent.execute(
        { topic: "Vacuum Fall Feather vs Hammer Quiz", language: "vi", contentFormat: "quiz_reveal" },
        { jobId: "j-r2", workflowId: "w-r2", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(quiz.success, true);
      assert.ok(quiz.data!.claims.length >= 2);
      assert.ok(
        quiz.data!.claims.some((c) => /chân không|rơi|Galile|cùng lúc|không khí/i.test(c.claim)),
        `ResearchAgent quiz fallback must use curated vacuum-fall facts, got: ${quiz.data!.claims.map((c) => c.claim).join(" | ")}`
      );

      const number = await agent.execute(
        {
          topic: "Honeybee Wingbeat 230 Hz Number",
          language: "vi",
          contentFormat: "surprising_number",
        },
        { jobId: "j-r3", workflowId: "w-r3", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(number.success, true);
      assert.ok(number.data!.claims.length >= 2);
      assert.ok(
        number.data!.claims.some((c) => /230|Hz|cánh|4[,.]?3\s*ms/i.test(c.claim)),
        `ResearchAgent number fallback must use curated wingbeat facts, got: ${number.data!.claims.map((c) => c.claim).join(" | ")}`
      );
    } finally {
      if (prev === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prev;
    }
  });

  it("ScriptwriterAgent viral fallback uses curated myth/quiz hooks instead of generic self-help tips", async () => {
    const prev = process.env.AGENT_LLM;
    process.env.AGENT_LLM = "off";
    try {
      const built = buildCuratedViralScriptFallback("ISS Microgravity Myth", "vi", "g(h)≈8.69 m/s²", 18);
      assert.ok(built);
      assert.match(built!.hook, /Không trọng lực trên ISS\? SAI!/i);
      assert.ok(!/trì hoãn|mẹo tiếp theo|5 phút/i.test(built!.body));
      assert.ok(/8\.69|rơi tự do|89%/i.test(built!.body));
      assert.equal(buildCuratedViralScriptFallback("Huffman Coding Compression", "vi", "", 18), null);
      assert.match(buildViralScriptFormatHint("ISS Microgravity Myth", "myth_vs_fact"), /myth_vs_fact|SAI!/i);
      assert.match(buildViralScriptFormatHint("Vacuum Fall Feather vs Hammer Quiz", "quiz_reveal"), /quiz_reveal|A-vs-B/i);
      assert.match(
        buildViralScriptFormatHint("Neutron Star Teaspoon 110 Mt Number", "surprising_number"),
        /surprising_number|shocking magnitude/i
      );
      const numberScript = buildCuratedViralScriptFallback(
        "Earth Equator Spin 1670 km/h Number",
        "vi",
        "GENERIC RESEARCH FILLER SHOULD NOT LEAD THE BODY",
        18
      );
      assert.ok(numberScript);
      assert.match(numberScript!.hook, /1[,.]?670/i);
      assert.match(numberScript!.cta, /con số sốc|shocking number/i);
      assert.ok(!/lầm tưởng/i.test(numberScript!.cta), "surprising_number CTA must not reuse myth CTA");
      assert.match(numberScript!.body, /^Xích đạo:/i);
      assert.ok(
        !numberScript!.body.startsWith("GENERIC RESEARCH"),
        "curated scene scripts must lead body before research filler"
      );
      assert.equal(buildViralScriptFormatHint("Huffman Coding Compression", "explainer"), "");
      const viralPads = resolveScriptPadBits("Sneeze Speed 160 km/h Number", true, "v≈160 km/h");
      assert.ok(viralPads.some((p) => /SI|≈|công thức/i.test(p)));
      assert.ok(!viralPads.some((p) => /năm phút|thói quen rõ ràng|lặp lại ngày mai/i.test(p)));
      const explainerPads = resolveScriptPadBits("Huffman Coding Compression", true, "");
      assert.ok(explainerPads.some((p) => /năm phút|thói quen/i.test(p)));

      const agent = new ScriptwriterAgent();
      const myth = await agent.execute(
        {
          topic: "ISS Microgravity Myth",
          research: "g(h)≈8.69 m/s² ≈ 89% g₀; ISS rơi tự do liên tục",
          language: "vi",
          mode: "m811_autonomous",
          durationTargetSec: 18,
          contentFormat: "myth_vs_fact",
        },
        { jobId: "j-sw1", workflowId: "w-sw1", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(myth.success, true);
      assert.match(myth.data!.script.hook, /Không trọng lực trên ISS\? SAI!/i);
      assert.ok(!/Dừng lại vài giây nếu bạn đang vướng/i.test(myth.data!.script.hook));

      const quiz = await agent.execute(
        {
          topic: "Vacuum Fall Feather vs Hammer Quiz",
          research: "Trong chân không a = g = 9.81 m/s²",
          language: "vi",
          mode: "m811_autonomous",
          durationTargetSec: 18,
          contentFormat: "quiz_reveal",
        },
        { jobId: "j-sw2", workflowId: "w-sw2", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(quiz.success, true);
      assert.match(quiz.data!.script.hook, /Bi sắt hay lông rơi trước/i);
      assert.ok(/CÙNG LÚC|9\.81|chân không/i.test(quiz.data!.script.body));
    } finally {
      if (prev === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prev;
    }
  });

  it("StoryboardAgent viral fallback uses curated 3-beat myth/quiz scenes", async () => {
    const prev = process.env.AGENT_LLM;
    process.env.AGENT_LLM = "off";
    try {
      const built = buildCuratedViralStoryboardFallback("ISS Microgravity Myth", "vi", 18);
      assert.ok(built);
      assert.equal(built!.scenes.length, 3);
      assert.match(built!.scenes[0].description, /Myth|myth|Lầm|ISS|trọng lực/i);
      assert.ok(built!.scenes[0].audioCue.length > 10);
      assert.equal(buildCuratedViralStoryboardFallback("Huffman Coding Compression", "vi", 18), null);
      assert.match(buildViralStoryboardFormatHint("ISS Microgravity Myth", "myth_vs_fact"), /myth bust|exactly 3/i);
      assert.match(buildViralStoryboardFormatHint("Vacuum Fall Feather vs Hammer Quiz", "quiz_reveal"), /A-vs-B|quiz_reveal/i);
      assert.match(
        buildViralStoryboardFormatHint("Neutron Star Teaspoon 110 Mt Number", "surprising_number"),
        /shocking magnitude|surprising_number/i
      );
      const numberBoard = buildCuratedViralStoryboardFallback(
        "Earth Equator Spin 1670 km/h Number",
        "vi",
        18
      );
      assert.ok(numberBoard);
      assert.match(
        numberBoard!.scenes[0].visualPrompt,
        /hero magnitude|1[,.]?670|v XÍCH ĐẠO/i
      );
      const quizBoard = buildCuratedViralStoryboardFallback(
        "Lightning Hotter Than Sun Quiz",
        "vi",
        18
      );
      assert.match(quizBoard!.scenes[0].visualPrompt, /quiz prompt:|Sét nóng hơn Mặt Trời\?/i);
      const mythBoard = buildCuratedViralStoryboardFallback("Chameleon Camouflage Myth", "vi", 18);
      assert.match(mythBoard!.scenes[0].visualPrompt, /myth bust hook:|Đổi màu để ẩn\? SAI!/i);
      assert.equal(buildViralStoryboardFormatHint("Huffman Coding Compression", "explainer"), "");

      const agent = new StoryboardAgent();
      const myth = await agent.execute(
        {
          script: "Không trọng lực trên ISS? SAI! g≈8.69. Follow STEM.",
          durationTarget: 18,
          topic: "ISS Microgravity Myth",
          language: "vi",
          contentFormat: "myth_vs_fact",
        },
        { jobId: "j-sb1", workflowId: "w-sb1", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(myth.success, true);
      assert.equal(myth.data!.storyboard.scenes.length, 3);
      assert.ok(myth.data!.storyboard.scenes.every((s) => s.visualPrompt.includes("STEM myth_vs_fact") || s.audioCue.length > 0));
      assert.match(myth.data!.storyboard.scenes.map((s) => s.audioCue).join(" "), /8\.69|rơi tự do|89%/i);

      // Infer viral 3-beat lock when contentFormat/sceneCount omitted on curated topic.
      const inferred = await agent.execute(
        {
          script: "Kim loại lạnh hơn gỗ? Cùng T — dẫn nhiệt khác.",
          durationTarget: 30,
          topic: "Metal Feels Colder Than Wood Quiz",
          language: "vi",
          sceneCount: 5,
        },
        { jobId: "j-sb-inf", workflowId: "w-sb-inf", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(inferred.success, true);
      assert.equal(inferred.data!.storyboard.scenes.length, 5);
      assert.equal(inferred.data!.storyboard.totalDurationSec, 30);

      const quiz = await agent.execute(
        {
          script: "Bi sắt hay lông? Cùng lúc. a=g.",
          durationTarget: 18,
          topic: "Vacuum Fall Feather vs Hammer Quiz",
          language: "vi",
          contentFormat: "quiz_reveal",
        },
        { jobId: "j-sb2", workflowId: "w-sb2", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(quiz.success, true);
      assert.equal(quiz.data!.storyboard.scenes.length, 3);
      assert.match(quiz.data!.storyboard.scenes.map((s) => `${s.description} ${s.audioCue}`).join(" "), /quiz|CÙNG|9\.81|chân không|Feather|Hammer/i);
    } finally {
      if (prev === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prev;
    }
  });

  it("GrowthOptimizerAgent sanitizes hashtags, infers domain tags, and truncates titles cleanly", async () => {
    const prev = process.env.AGENT_LLM;
    process.env.AGENT_LLM = "off";
    try {
      const tags = sanitizeHashtags(["#A*Pathfinding:O(E)!", "#algorithms", "#ALGORITHMS", "###"], ["#MathBits"]);
      assert.ok(tags.every((t) => /^#[\p{L}\p{N}_]{2,28}$/u.test(t)));
      assert.equal(new Set(tags.map((t) => t.toLowerCase())).size, tags.length);

      const truncated = truncateWordBoundary("Understanding Quantum Entanglement and Bell Inequality in Modern Physics", 40);
      assert.ok(truncated.length <= 40);
      assert.ok(!truncated.endsWith(" "));

      const growth = new GrowthOptimizerAgent();
      const res = await growth.execute(
        { topic: "A* Pathfinding: O(E log V)!", script: "A* finds shortest paths using heuristics.", platform: "tiktok", language: "vi" },
        { jobId: "j2", workflowId: "w2", userId: "u2", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(res.success, true);
      const meta = res.data!.metadata;
      assert.ok(meta.title.length <= 70);
      assert.ok(meta.hashtags.includes("#thuattoan"), "Expected CS domain hashtag");
      assert.ok(meta.hashtags.every((t) => /^#[\p{L}\p{N}_]{2,28}$/u.test(t)));

      assert.ok(viralFormatHashtags("myth_vs_fact", true).includes("#LamTuongVsSuThat"));
      assert.ok(viralFormatHashtags("quiz_reveal", true).includes("#ThuThach2Giay"));
      assert.ok(viralFormatHashtags("surprising_number", true).includes("#MotConSo"));
      assert.ok(viralFormatHashtags("surprising_number", true).includes("#STEMViral"));
      assert.match(buildViralFallbackTitle("ISS Microgravity Myth", "myth_vs_fact", true), /Không trọng lực trên ISS\? SAI!/i);
      assert.match(buildViralFallbackTitle("Honeybee Wingbeat 230 Hz Number", "surprising_number", true), /230/);
      assert.match(buildViralFallbackTitle("Vacuum Fall Feather vs Hammer Quiz", "quiz_reveal", true), /\?|Bi sắt|lông/i);
      // Curated viral topics still resolve hooks when format arg is omitted.
      assert.match(buildViralFallbackTitle("Ice Vs Water 0C Colder Quiz", undefined, true), /Đá 0°C lạnh hơn nước\?/i);
      assert.match(buildViralFallbackTitle("Human Blink 15-20 per Minute Number", undefined, true), /15–20|15-20/i);
      // executeInternal also infers format from curated topic (not just helpers).
      const bats = await growth.execute(
        {
          topic: "Bats Blind Myth",
          script: "Dơi bị mù? SAI! Chúng thấy và dùng siêu âm.",
          platform: "tiktok",
          language: "vi",
        },
        { jobId: "j-bats", workflowId: "w-bats", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(bats.success, true);
      assert.match(bats.data!.metadata.title, /Dơi bị mù\? SAI!/i);
      assert.ok(
        bats.data!.metadata.hashtags.some((t) => /LamTuongVsSuThat|STEMViral/i.test(t)),
        "expected myth viral hashtags when contentFormat omitted"
      );
      assert.match(
        buildViralFallbackDescription("ISS Microgravity Myth", "myth_vs_fact", true),
        /Không trọng lực trên ISS\? SAI!/i
      );
      assert.ok(
        !/~(?=\s*\d)/.test(buildViralFallbackDescription("ISS Microgravity Myth", "myth_vs_fact", true)),
        "viral fallback description must not use ASCII ~ before numbers"
      );
      assert.match(
        buildViralFallbackDescription("Honeybee Wingbeat 230 Hz Number", "surprising_number", true),
        /230|con số|STEM/i
      );
      assert.match(
        buildViralFallbackDescription("Human Blink 15-20 per Minute Number", "surprising_number", true),
        /15–20|15-20|lần mỗi phút/i
      );
      assert.match(
        buildViralFallbackDescription("Chameleon Camouflage Myth", "myth_vs_fact", true),
        /Đổi màu để ẩn\? SAI!/i
      );
      assert.match(
        buildViralFallbackDescription("Chameleon Camouflage Myth", "myth_vs_fact", true),
        /SAI — để giao tiếp!/i
      );
      assert.equal(buildViralFallbackDescription("Huffman Coding", "explainer", true), "");
      assert.match(
        resolveViralGrowthTitle("ISS Microgravity Myth", "myth_vs_fact", true, "Video khoa học về ISS"),
        /Không trọng lực trên ISS\? SAI!/i
      );
      assert.match(
        resolveViralGrowthTitle("Blood Blue Veins Myth", "myth_vs_fact", true, "Video về máu"),
        /Máu tĩnh mạch xanh\? SAI!/i
      );
      assert.match(
        resolveViralGrowthTitle(
          "ISS Microgravity Myth",
          "myth_vs_fact",
          true,
          "Không trọng lực trên ISS? SAI! — xem ngay"
        ),
        /Không trọng lực trên ISS\? SAI!/i
      );
      assert.equal(resolveViralGrowthTitle("Huffman Coding", "explainer", true, "Huffman Coding 30s"), "Huffman Coding 30s");
      assert.match(buildViralThumbnailConcept("ISS Microgravity Myth", "myth_vs_fact", true), /myth|sự thật|9:16/i);
      assert.match(buildViralThumbnailConcept("Honeybee Wingbeat 230 Hz Number", "surprising_number", true), /số sốc|9:16/i);
      // Infer thumbnail format from curated topic when contentFormat omitted.
      assert.match(buildViralThumbnailConcept("Salt Water Boiling Point Quiz", undefined, true), /thử thách|9:16/i);
      assert.match(
        resolveViralThumbnailConcept(
          "Bats Blind Myth",
          undefined,
          true,
          "Bright colorful thumbnail of animals"
        ),
        /9:16|myth|sự thật/i
      );
      assert.match(
        resolveViralThumbnailConcept(
          "ISS Microgravity Myth",
          "myth_vs_fact",
          true,
          "Bright colorful thumbnail of space"
        ),
        /9:16|myth|sự thật/i
      );
      assert.match(
        resolveViralThumbnailConcept(
          "ISS Microgravity Myth",
          "myth_vs_fact",
          true,
          "9:16 myth vs sự thật contrast cover"
        ),
        /9:16 myth vs sự thật/i
      );

      const myth = await growth.execute(
        {
          topic: "ISS Microgravity Myth",
          script: "Không trọng lực trên ISS? SAI! Trái Đất vẫn hút mạnh tới 89%.",
          platform: "tiktok",
          language: "vi",
          contentFormat: "myth_vs_fact",
        },
        { jobId: "j2b", workflowId: "w2b", userId: "u2", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(myth.success, true);
      assert.match(myth.data!.metadata.title, /Không trọng lực trên ISS\? SAI!|lầm tưởng|18s/i);
      assert.match(myth.data!.metadata.description, /Không trọng lực trên ISS\? SAI!/i);
      assert.ok(
        myth.data!.metadata.hashtags.some((t) => /LamTuongVsSuThat|SuThatNguoc|STEMViral/i.test(t)),
        `Expected viral myth hashtag, got ${myth.data!.metadata.hashtags.join(",")}`
      );

      const quiz = await growth.execute(
        {
          topic: "Vacuum Fall Feather vs Hammer Quiz",
          script: "Bi sắt và lông vũ trong chân không — vật nào rơi trước?",
          platform: "tiktok",
          language: "vi",
          contentFormat: "quiz_reveal",
        },
        { jobId: "j2c", workflowId: "w2c", userId: "u2", budgetCents: 0, spentCents: 0, logger: () => {} }
      );
      assert.equal(quiz.success, true);
      assert.match(quiz.data!.metadata.title, /Bi sắt|lông|thử thách|2 giây|đáp án|\?/i);
      assert.ok(
        quiz.data!.metadata.hashtags.some((t) => /ThuThach2Giay|DoanDapAn|STEMViral/i.test(t)),
        `Expected viral quiz hashtag, got ${quiz.data!.metadata.hashtags.join(",")}`
      );
    } finally {
      if (prev === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prev;
    }
  });

  it("repairVietnameseCueBoundaries keeps 'kết tụ' in one cue (CMB scene 3 narration)", () => {
    const cues = [
      { text: "nhưng chính chúng là hạt giống hấp dẫn kết" },
      { text: "tụ thành mọi ngôi sao và dải Ngân Hà!" },
    ];
    const repaired = repairVietnameseCueBoundaries(cues);
    assert.equal(repaired.repairs.length, 1);
    assert.equal(auditVietnameseSubtitleCues(cues).passed, true);
    assert.match(cues[1]!.text, /^kết tụ/);
  });

  it("localizeViralStatPillValue replaces leading tilde with ≈ for Vietnamese pills", () => {
    assert.match(localizeViralStatPillValue("~150 TRIỆU °C", "vi"), /^≈\s*150/);
    assert.match(localizeViralStatPillValue("Lệch ~(N-1)/N", "vi"), /≈\(N-1\)\/N|≈\(N/);
    assert.match(localizeViralStatPillValue("(~10⁸–10¹⁵ Gauss)", "vi"), /\(≈10/);
    assert.equal(localizeViralStatPillValue("~50% BIT ĐẢO", "en"), "~50% BIT ĐẢO");
    assert.equal(localizeViralStatPillValue("-70 mV", "vi"), "-70 mV");
  });

  it("resolveCuratedSceneKeyLine rotates pipe-separated KEY takeaways per scene", () => {
    const key = "KEY: A -> B  |  E = mc²  |  Q > 1";
    assert.equal(resolveCuratedSceneKeyLine(key, 0), "KEY: A -> B");
    assert.equal(resolveCuratedSceneKeyLine(key, 1), "E = mc²");
    assert.equal(resolveCuratedSceneKeyLine(key, 2), "Q > 1");
    assert.equal(resolveCuratedSceneKeyLine("KEY: solo", 4), "KEY: solo");
  });

  it("localizeViralConceptCardLine strips English STEM labels for Vietnamese on-screen cards", () => {
    const raw = "Tái kết hợp (Recombination): Plasma đục -> Khí Hydro trong suốt";
    const vi = localizeViralConceptCardLine(raw, "vi");
    assert.doesNotMatch(vi, /Recombination/i);
    assert.match(vi, /Tái kết hợp/i);
    assert.match(
      localizeViralConceptCardLine("Nung Plasma ~150 triệu °C (Tokamak ITER)", "vi"),
      /≈150/
    );
    assert.match(localizeViralConceptCardLine("Cột mốc: NIF (2022) đạt Q > 1", "vi"), /NIF \(laser Mỹ\)/);
    assert.equal(localizeViralConceptCardLine("Photon escapes", "en"), "Photon escapes");
    const cmbTitle = localizeTopicTitle("Cosmic Microwave Background Big Bang", "Cosmic Microwave Background Big Bang", "vi");
    assert.match(cmbTitle, /Bức xạ/i);
    assert.doesNotMatch(cmbTitle, /Cosmic Microwave/i);
  });

  it("splitViralVietnameseCues + auditVietnameseSubtitleCues never splits Vietnamese compound words like 'phát hiện'", () => {
    const script =
      "Pulsar mili-giây phát nhịp đều đặn, chính xác chẳng kém đồng hồ nguyên tử, giúp NASA định vị tàu vũ trụ và phát hiện sóng hấp dẫn nền của vũ trụ!";
    const cues = splitViralVietnameseCues(script, 6, 48);
    assert.ok(cues.length >= 2);
    const audit = auditVietnameseSubtitleCues(cues);
    assert.equal(audit.passed, true, `Unexpected split compounds: ${audit.splitPairs.join(", ")}`);

    // Verify audit catches a bad manual split
    const badAudit = auditVietnameseSubtitleCues([
      { text: "giúp NASA định vị tàu vũ trụ và phát" },
      { text: "hiện sóng hấp dẫn nền của vũ trụ!" },
    ]);
    assert.equal(badAudit.passed, false);
    assert.ok(badAudit.splitPairs.includes("phát | hiện"));
  });

  it("auto-repairs split Vietnamese compounds, persists to M8.10 cues, and records a self-improve lesson", async () => {
    const prevAgentLlm = process.env.AGENT_LLM;
    const prevLessonPath = process.env.M811_LESSON_STORE_PATH;
    process.env.AGENT_LLM = "off";
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-repair-test-"));
    const lessonPath = path.join(tmpDir, "agent_lessons.json");
    process.env.M811_LESSON_STORE_PATH = lessonPath;

    try {
      // Pure repair: moves the compound's first word back across the boundary
      const cues = [
        { text: "giúp NASA định vị tàu vũ trụ và phát" },
        { text: "hiện sóng hấp dẫn nền của vũ trụ!" },
      ];
      const repaired = repairVietnameseCueBoundaries(cues);
      assert.equal(repaired.repairs.length, 1);
      assert.equal(repaired.unresolved.length, 0);
      assert.equal(cues[0]!.text, "giúp NASA định vị tàu vũ trụ và");
      assert.equal(cues[1]!.text, "phát hiện sóng hấp dẫn nền của vũ trụ!");
      assert.equal(auditVietnameseSubtitleCues(cues).passed, true);

      // Single-word left cue cannot be repaired -> reported as unresolved
      const hard = [{ text: "phát" }, { text: "hiện sóng" }];
      const hardResult = repairVietnameseCueBoundaries(hard);
      assert.equal(hardResult.unresolved.length, 1);

      // M8.10 persistence: repair mutates the live experience cues, visible via getJob
      const exporter = new M89UniversalExperienceExporter({ exportRootDir: path.join(tmpDir, "m89") });
      const m810 = new M810UniversalExperienceCreator({ storeDir: path.join(tmpDir, "m810"), exporter });
      const service = new M811AutonomousCreatorService({
        storeDir: path.join(tmpDir, "m811"),
        m810Creator: m810,
        exporter,
      });
      const res = await service.triggerAutonomousCreate({
        tenantId: "tenant-repair-test",
        ownerId: "owner-repair-test",
        topic: "Merge Sort Algorithm",
        async: false,
        produceVideo: false,
      });
      const actor = { id: "tenant-repair-test", role: "owner" };
      const m810JobId = res.job.m810JobId!;
      const before = m810.getJob(m810JobId, actor)!;
      const firstCueBefore = before.experience!.scenes[0]!.subtitleCues[0]!.text;
      m810.repairExperienceSubtitleCues({
        jobId: m810JobId,
        actor,
        repair: (refs) => {
          refs[0]!.text = `${refs[0]!.text} [repaired]`;
          return { repairs: ["test"], unresolved: [] };
        },
      });
      const after = m810.getJob(m810JobId, actor)!;
      assert.equal(after.experience!.scenes[0]!.subtitleCues[0]!.text, `${firstCueBefore} [repaired]`);

      // Lesson recording + loading back into ScriptwriterAgent patches
      const session = new M811AgentSession({
        jobId: "job-lesson-test",
        userId: "owner-lesson-test",
        warnings: [],
        lessonStorePath: lessonPath,
      });
      const report = session.recordSubtitleRepairLesson({
        jobId: "job-lesson-test",
        splitPairs: ["phát | hiện"],
        repairNotes: ['cue 1→2: moved "phát"'],
      });
      assert.equal(report.lessonsAdded, 1);
      const patches = loadPriorLessonPatches("ScriptwriterAgent", lessonPath);
      assert.ok(patches.some((p) => p.includes("Vietnamese compound")), `Missing compound lesson patch: ${patches.join(" | ")}`);
    } finally {
      if (prevAgentLlm === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prevAgentLlm;
      if (prevLessonPath === undefined) delete process.env.M811_LESSON_STORE_PATH;
      else process.env.M811_LESSON_STORE_PATH = prevLessonPath;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("loadPriorLessonPatches appends dynamic learned rules and runQaInspector runs scientific fact-check", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-learned-sci-test-"));
    const lessonPath = path.join(tmpDir, "agent_lessons.json");
    const learnedPath = path.join(tmpDir, "learned_rules.json");

    try {
      fs.writeFileSync(
        learnedPath,
        JSON.stringify(
          {
            version: 1,
            updatedAt: new Date().toISOString(),
            viCompoundPairs: ["kết tụ", "sóng hấp dẫn"],
            labelTranslations: { Recombination: "Tái kết hợp", "Event Horizon": "Chân trời sự kiện" },
          },
          null,
          2
        ),
        "utf8"
      );

      const patches = loadPriorLessonPatches("StoryboardAgent", lessonPath, learnedPath);
      assert.ok(
        patches.some((p) => p.includes("[learned:vi_compounds]") && p.includes("kết tụ")),
        `Expected learned vi_compounds patch, got: ${patches.join(" | ")}`
      );
      assert.ok(
        patches.some((p) => p.includes("[learned:label_translations]") && p.includes("Recombination -> Tái kết hợp")),
        `Expected learned label_translations patch, got: ${patches.join(" | ")}`
      );

      const warnings: string[] = [];
      const session = new M811AgentSession({
        jobId: "job-sci-qa-test",
        userId: "owner-sci-qa-test",
        warnings,
        lessonStorePath: lessonPath,
      });
      await session.runQaInspector({
        language: "vi",
        productionSuccess: true,
        liveResults: [],
        narrationTexts: ["Nhiệt độ đạt -10 K thấp hơn không độ tuyệt đối."],
        claims: ["Absolute zero is 0 K."],
      });

      const summary = session.buildSummary();
      const qaRecord = summary.records.find((r) => r.agentId === "qa_inspector");
      assert.ok(qaRecord, "Expected qa_inspector execution record");
      assert.match(qaRecord.outputSummary, /sciIssues=1 \(High=1\)/);
      assert.ok(
        warnings.some((w) => w.includes("Scientific Fact-Check [High]") && w.includes("negative Kelvin")),
        `Expected scientific warning, got: ${warnings.join(" | ")}`
      );
      const sciCheck = summary.logicAudit.checks.find((c) => c.checkId === "scientific_fact_check");
      assert.ok(sciCheck, "Expected scientific_fact_check in logicAudit when High issue occurs");
      assert.equal(sciCheck.passed, false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("selectAutonomousTopic attaches curated contentFormat for Valid 9:16 CREATE topics", async () => {
    const { selectAutonomousTopic } = await import("./topicAndResearch.js");
    const os = await import("node:os");
    const path = await import("node:path");
    const fs = await import("node:fs");
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m811-create-fmt-"));
    try {
      const queuePath = path.join(tmp, "queue.json");
      const viral = selectAutonomousTopic({
        queuePath,
        producedTopics: [],
        forceTopic: "Metal Feels Colder Than Wood Quiz",
        preferViralFormats: true,
      });
      assert.equal(viral.contentFormat, "quiz_reveal");
      const myth = selectAutonomousTopic({
        queuePath,
        producedTopics: [],
        topic: "Heat Loss Through Head Myth",
        preferViralFormats: true,
      });
      assert.equal(myth.contentFormat, "myth_vs_fact");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("supports optional custom topic override on Create while preserving autonomous catalog selection when omitted", async () => {
    const prevAgentLlm = process.env.AGENT_LLM;
    process.env.AGENT_LLM = "off";
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-custom-topic-test-"));
    const queuePath = path.join(tmpDir, "topic_queue.json");

    try {
      // 1. Unit-level topic selector: explicit trimmed topic vs omitted / blank
      const customSel = selectAutonomousTopic({
        queuePath,
        producedTopics: [],
        topic: "   Bayes Theorem   ",
      });
      assert.equal(customSel.selectedTopic, "Bayes Theorem");
      assert.equal(customSel.domain, "mathematics");
      assert.equal(customSel.sourcePriorityUsed, "USER_TOPIC_QUEUE");
      assert.equal(customSel.rotationUsed, false);
      assert.equal(customSel.trendingClaimed, false);

      const defaultSel = selectAutonomousTopic({
        queuePath,
        producedTopics: [],
      });
      assert.equal(defaultSel.sourcePriorityUsed, "AUTONOMOUS_CURATED_CATALOG");
      assert.equal(defaultSel.trendingClaimed, false);
      assert.ok(
        AUTONOMOUS_CURATED_CATALOG.some((c) => c.topic === defaultSel.selectedTopic),
        `Expected autonomous catalog topic, got "${defaultSel.selectedTopic}"`
      );

      const blankSel = selectAutonomousTopic({
        queuePath,
        producedTopics: [],
        topic: "   ",
      });
      assert.equal(blankSel.sourcePriorityUsed, "AUTONOMOUS_CURATED_CATALOG");

      // 2. End-to-end M8.11 Create: custom topic runs honest domain classification & research
      const exporter = new M89UniversalExperienceExporter({ exportRootDir: path.join(tmpDir, "m89") });
      const m810 = new M810UniversalExperienceCreator({ storeDir: path.join(tmpDir, "m810"), exporter });
      const service = new M811AutonomousCreatorService({
        storeDir: path.join(tmpDir, "m811"),
        m810Creator: m810,
        exporter,
      });

      const customJob = await service.triggerAutonomousCreate({
        tenantId: "tenant-custom-topic",
        ownerId: "owner-custom-topic",
        topic: "  Bayes Theorem  ",
        async: false,
        produceVideo: false,
      });
      assert.equal(customJob.job.state, "COMPLETED");
      assert.equal(customJob.job.topicSelection?.selectedTopic, "Bayes Theorem");
      assert.equal(customJob.job.topicSelection?.domain, "mathematics");
      assert.equal(customJob.job.topicSelection?.trendingClaimed, false);
      assert.equal(customJob.job.research?.fabricatedCitations, false);
      assert.ok((customJob.job.research?.establishedFacts.length ?? 0) >= 1);

      // 3. End-to-end M8.11 Create with omitted topic preserves autonomous catalog selection
      // (explicit preferViralFormats:false — factory default is viral-first via resolveM811PreferViral)
      const autoJob = await service.triggerAutonomousCreate({
        tenantId: "tenant-custom-topic",
        ownerId: "owner-custom-topic",
        async: false,
        produceVideo: false,
        preferViralFormats: false,
      });
      assert.equal(autoJob.job.state, "COMPLETED");
      assert.equal(autoJob.job.topicSelection?.sourcePriorityUsed, "AUTONOMOUS_CURATED_CATALOG");
      assert.notEqual(autoJob.job.topicSelection?.selectedTopic, "Bayes Theorem");
    } finally {
      if (prevAgentLlm === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prevAgentLlm;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("ensures growth hashtags are clean word-boundary tags (never mid-word truncated like #ElectrolysisSplittingWat)", async () => {
    const prev = process.env.AGENT_LLM;
    process.env.AGENT_LLM = "off";
    try {
      const longTopic = "Electrolysis Splitting Water into Hydrogen and Oxygen";
      assert.equal(buildCleanWordBoundaryTopicTag(longTopic), "#ElectrolysisSplitting");

      const cleaned = cleanGrowthHashtags(
        ["#ElectrolysisSplittingWat", "#hoahoc", "#khoahoc", "#MathBits"],
        longTopic
      );
      assert.ok(cleaned.includes("#ElectrolysisSplitting"));
      assert.ok(!cleaned.includes("#ElectrolysisSplittingWat"));

      const session = new M811AgentSession({
        jobId: "job-hashtag-boundary-test",
        userId: "owner-hashtag-boundary-test",
        warnings: [],
      });
      await session.runGrowthOptimizer({ topic: longTopic, language: "vi" });
      const tags = session.buildSummary().growthMetadata?.hashtags ?? [];
      assert.ok(tags.length >= 3);
      assert.ok(!tags.includes("#ElectrolysisSplittingWat"), `Mid-word truncated hashtag leaked: ${tags.join(", ")}`);
      assert.ok(tags.includes("#ElectrolysisSplitting"), `Expected clean word-boundary tag, got: ${tags.join(", ")}`);
    } finally {
      if (prev === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prev;
    }
  });

  it("M811AgentSession growth keeps viral format hashtags without hashtag-mix warnings", async () => {
    const prev = process.env.AGENT_LLM;
    process.env.AGENT_LLM = "off";
    const warnings: string[] = [];
    try {
      const session = new M811AgentSession({
        jobId: "job-viral-tag-audit",
        userId: "owner-viral-tag-audit",
        warnings,
      });
      await session.runManager({
        topic: "ISS Microgravity Myth",
        language: "vi",
        durationTargetSec: 18,
      });
      await session.runGrowthOptimizer({ topic: "ISS Microgravity Myth", language: "vi" });
      const tags = session.buildSummary().growthMetadata?.hashtags ?? [];
      assert.ok(tags.some((t) => /LamTuongVsSuThat|STEMViral/i.test(t)), `Expected viral myth tags, got ${tags.join(",")}`);
      assert.ok(
        !warnings.some((w) => /Viral hashtag mix/i.test(w)),
        `Unexpected hashtag-mix warning: ${warnings.join(" | ")}`
      );
      const audit = session.buildSummary().logicAudit;
      const mix = audit?.checks.find((c) => c.checkId === "viral_hashtag_mix");
      assert.ok(mix, "Expected viral_hashtag_mix in logic audit after growth");
      assert.equal(mix!.passed, true, mix!.details);
    } finally {
      if (prev === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prev;
    }
  });

  it("recordGrokVisionQa deduplicates repeated High/Medium findings in shared warnings", () => {
    const warnings: string[] = [];
    const session = new M811AgentSession({
      jobId: "job-grok-dedupe-test",
      userId: "owner-grok-dedupe-test",
      warnings,
    });
    const qaResult = {
      status: "WARN" as const,
      model: "grok-4.3",
      provider: "xai" as const,
      framesReviewed: ["t_0_15s.jpg", "t_17_65s.jpg"],
      findings: [
        {
          severity: "Medium" as const,
          category: "layout" as const,
          location: "Cảnh 3 / frame t_17_65s.jpg",
          finding: "Thanh tiến trình bị lặp chữ",
        },
        {
          severity: "Low" as const,
          category: "localization" as const,
          location: "Cảnh 1 / frame t_0_15s.jpg",
          finding: "Thiếu dấu nhẹ",
        },
      ],
      highCount: 0,
      mediumCount: 1,
      lowCount: 1,
      reviewerSummary: "1 medium, 1 low",
      checkedAt: new Date().toISOString(),
    };
    session.recordGrokVisionQa(qaResult);
    session.recordGrokVisionQa(qaResult);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0]!, /Grok Vision QA \[Medium\] layout \(Cảnh 3 \/ frame t_17_65s\.jpg\): Thanh tiến trình bị lặp chữ/);
  });

  it("buildContentFormatPromptGuidance injects myth_vs_fact hook/storyboard prompts for myth topics and stays empty for standard explainers", () => {
    const scriptGuidance = buildContentFormatPromptGuidance("ISS Microgravity Myth", "ScriptwriterAgent");
    assert.equal(scriptGuidance.contentFormat, "myth_vs_fact");
    assert.ok(scriptGuidance.hookHint && /<=2s/.test(scriptGuidance.hookHint));
    assert.ok(scriptGuidance.patches.some((p) => p.includes("[format:myth_vs_fact]")));
    assert.ok(scriptGuidance.patches.some((p) => p.includes("ASCII '~'")));

    const storyGuidance = buildContentFormatPromptGuidance("ISS Microgravity Myth", "StoryboardAgent");
    assert.equal(storyGuidance.contentFormat, "myth_vs_fact");
    assert.ok(storyGuidance.storyboardHint && /90s/.test(storyGuidance.storyboardHint));
    assert.ok(storyGuidance.patches.some((p) => p.includes("[format:myth_vs_fact]")));

    const explainerGuidance = buildContentFormatPromptGuidance("Huffman Coding Compression", "ScriptwriterAgent");
    assert.equal(explainerGuidance.contentFormat, "explainer");
    assert.deepEqual(explainerGuidance.patches, []);

    const quizScriptGuidance = buildContentFormatPromptGuidance("Paper Fold 42 Times to Moon Quiz", "ScriptwriterAgent");
    assert.equal(quizScriptGuidance.contentFormat, "quiz_reveal");
    assert.ok(quizScriptGuidance.hookHint && /<=2s/.test(quizScriptGuidance.hookHint));
    assert.ok(quizScriptGuidance.patches.some((p) => p.includes("[format:quiz_reveal]")));

    const growthMyth = buildContentFormatPromptGuidance("ISS Microgravity Myth", "GrowthOptimizerAgent");
    assert.equal(growthMyth.contentFormat, "myth_vs_fact");
    assert.ok(growthMyth.patches.some((p) => /LamTuongVsSuThat|STEMViral/.test(p)));

    const growthQuiz = buildContentFormatPromptGuidance("Paper Fold 42 Times to Moon Quiz", "GrowthOptimizerAgent");
    assert.equal(growthQuiz.contentFormat, "quiz_reveal");
    assert.ok(growthQuiz.patches.some((p) => /ThuThach2Giay|STEMViral/.test(p)));

    const tmpQueue = path.join(os.tmpdir(), `m811-viral-queue-${Date.now()}.json`);
    const viralPick = selectAutonomousTopic({
      queuePath: tmpQueue,
      producedTopics: [],
      preferViralFormats: true,
    });
    assert.equal(VIRAL_CURATED_TOPICS.length, 39);
    assert.ok(
      VIRAL_CURATED_TOPICS.some((v) => v.topic === viralPick.selectedTopic),
      `Expected preferViralFormats to select from VIRAL_CURATED_TOPICS, got "${viralPick.selectedTopic}"`
    );

    const numberScript = buildContentFormatPromptGuidance(
      "Light Travels Earth 7.5 Laps Number",
      "ScriptwriterAgent"
    );
    assert.equal(numberScript.contentFormat, "surprising_number");
    assert.ok(numberScript.hookHint && /Surprising-Number|<=2s/i.test(numberScript.hookHint));
    assert.ok(numberScript.patches.some((p) => p.includes("[format:surprising_number]")));

    const numberGrowth = buildContentFormatPromptGuidance(
      "Honeybee Wingbeat 230 Hz Number",
      "GrowthOptimizerAgent"
    );
    assert.equal(numberGrowth.contentFormat, "surprising_number");
    assert.ok(numberGrowth.patches.some((p) => /MotConSo|STEMShock|STEMViral/.test(p)));

    const numberStory = buildContentFormatPromptGuidance(
      "Human Body 7e27 Atoms Number",
      "StoryboardAgent"
    );
    assert.equal(numberStory.contentFormat, "surprising_number");
    assert.ok(numberStory.storyboardHint && /90s/i.test(numberStory.storyboardHint));

    // Valid 9:16 CREATE rotates instead of TOPIC_POOL_EXHAUSTED when curated pool is fully used.
    const producedAll = VIRAL_CURATED_TOPICS.map((v) => {
      const truth = buildM810SemanticTruth(v.topic);
      return {
        topic: v.topic,
        normalizedTopic: truth.normalizedTopic,
        domain: truth.domain,
      };
    });
    const rotated = selectAutonomousTopic({
      queuePath: path.join(os.tmpdir(), `m811-viral-rotate-${Date.now()}.json`),
      producedTopics: producedAll,
      preferViralFormats: true,
    });
    assert.equal(rotated.rotationUsed, true);
    assert.ok(
      VIRAL_CURATED_TOPICS.some((v) => v.topic === rotated.selectedTopic),
      `Expected Valid 9:16 CREATE rotation to stay in curated pool, got "${rotated.selectedTopic}"`
    );
    assert.match(rotated.rationale, /Valid 9:16 CREATE pool exhausted/i);
  });
});
