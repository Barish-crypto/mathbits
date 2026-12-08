import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { expectedAgentCount } from "../agents/agentRegistry.js";
import { PIPELINE_STAGES } from "../workflows/engine.js";
import { CHECKPOINT_STAGES } from "../ops/jobCheckpoints.js";
import { assertStudioNoThirteenthAgent, STUDIO_AGENT_MAP, GROUP_OWNER_AGENT } from "./agentMapping.js";
import { RequestUnderstanding } from "./requestUnderstanding.js";
import { ProductionPlanning } from "./productionPlanning.js";
import { StudioAgentRegistry } from "./agentRegistry.js";
import { MasterOrchestrator } from "./masterOrchestrator.js";
import { ResultValidation } from "./resultValidation.js";
import { AgentReliability } from "./agentReliability.js";
import { attemptStudioRecovery } from "./recoveryHooks.js";
import { STUDIO_DATA_ROOT, listProductions, loadProduction } from "./store.js";
import type { StudioProduction } from "./types.js";

describe("M26 Autonomous Studio", () => {
  before(() => {
    process.env.AGENT_LLM = "off";
    // Isolate studio persist root via cwd-relative data — store uses module path.
    fs.mkdirSync(STUDIO_DATA_ROOT, { recursive: true });
  });

  it("maps onto exactly 9 agents and rejects a 10th studio BaseAgent", () => {
    assert.equal(expectedAgentCount(), 9);
    assertStudioNoThirteenthAgent();
    assert.equal(STUDIO_AGENT_MAP.orchestrate, "ManagerAgent");
    assert.equal(GROUP_OWNER_AGENT.research, "ResearchAgent");
    assert.equal(GROUP_OWNER_AGENT.qa_recovery, "QAInspectorAgent");
    assert.equal(new StudioAgentRegistry().count(), expectedAgentCount());
  });

  it("RequestUnderstanding parses brief without inventing engagement", () => {
    const u = new RequestUnderstanding().understand({
      topic: "desk lamp tips",
      niche: "product_tools",
      goal: "educate",
      count: 3,
      language: "en",
      durationTargetSec: 45,
    });
    assert.equal(u.normalizedTopic, "desk lamp tips");
    assert.equal(u.episodeCount, 3);
    assert.equal(u.durationTargetSec, 45);
    assert.equal(u.spendCents, 0);
    assert.ok(u.confidence > 0.5);
  });

  it("ProductionPlanning builds a persistent DAG", () => {
    const request = new RequestUnderstanding().understand({ topic: "forest walk" });
    const dag = new ProductionPlanning().plan({ request, mode: "AUTONOMOUS" });
    assert.equal(dag.persistent, true);
    assert.ok(dag.nodes.length >= 6);
    assert.ok(dag.edges.length > 0);
    const research = dag.nodes.find((n) => n.group === "research");
    assert.equal(research?.status, "ready");
  });

  it("MANUAL mode plans only — no fabricated completion", async () => {
    const orch = new MasterOrchestrator();
    const prod = (await orch.orchestrate({
      brief: { topic: "manual plan only topic" },
      mode: "MANUAL",
      persist: true,
    })) as StudioProduction;
    assert.equal(prod.mode, "MANUAL");
    assert.equal(prod.status, "planned");
    assert.equal(prod.fabricatedStatus, false);
    assert.equal(prod.tikTokAutoPublish, false);
    assert.equal(prod.spendCents, 0);
    assert.ok(prod.dag.nodes.every((n) => n.status === "pending"));
    assert.ok(loadProduction(prod.id));
  });

  it("ASSISTED awaits approval then can dispatch", async () => {
    const orch = new MasterOrchestrator();
    const waiting = (await orch.orchestrate({
      brief: { topic: "assisted approval topic" },
      mode: "ASSISTED",
      persist: true,
    })) as StudioProduction;
    assert.equal(waiting.status, "awaiting_approval");
    assert.ok(waiting.dag.nodes.every((n) => n.status === "awaiting_approval"));

    const resumed = (await orch.orchestrate({
      brief: { topic: "assisted approval topic" },
      mode: "ASSISTED",
      productionId: waiting.id,
      approve: true,
      dispatch: { dryRun: true },
      persist: true,
    })) as StudioProduction;
    assert.ok(
      resumed.dag.nodes.every(
        (n) => n.status === "skipped" || n.status === "completed" || n.status === "failed"
      )
    );
    assert.equal(resumed.fabricatedStatus, false);
  });

  it("AUTONOMOUS dryRun skips groups without fabricating success", async () => {
    const orch = new MasterOrchestrator();
    const prod = (await orch.orchestrate({
      brief: { topic: "autonomous dry run", niche: "education", durationTargetSec: 30 },
      mode: "AUTONOMOUS",
      dispatch: { dryRun: true },
      persist: true,
    })) as StudioProduction;
    assert.ok(prod.dag.nodes.every((n) => n.status === "skipped"));
    assert.equal(prod.completion?.fabricatedStatus, false);
    assert.equal(prod.tikTokAutoPublish, false);
  });

  it("AUTONOMOUS live dispatch produces real package ids", async () => {
    const orch = new MasterOrchestrator();
    const prod = (await orch.orchestrate({
      brief: { topic: "m26 live orchestrate e2e", language: "en", durationTargetSec: 30 },
      mode: "AUTONOMOUS",
      persist: true,
    })) as StudioProduction;
    assert.ok(["completed", "partial", "failed"].includes(prod.status), prod.status);
    const completed = prod.dag.nodes.filter((n) => n.status === "completed");
    assert.ok(completed.length >= 1, "expected at least one completed group");
    assert.ok(completed.every((n) => !!n.packageId));
    assert.equal(prod.spendCents, 0);
    assert.equal(prod.fabricatedStatus, false);
    assert.ok(prod.messages.some((m) => m.kind === "orchestration_complete"));
    assert.ok(fs.existsSync(path.join(STUDIO_DATA_ROOT, "productions", `${prod.id}.json`)));
  });

  it("SERIES runs ordered episodes", async () => {
    const orch = new MasterOrchestrator();
    const batch = await orch.orchestrate({
      brief: { topic: "series tip", count: 2, seriesTitle: "Series Tip" },
      mode: "SERIES",
      dispatch: { dryRun: true },
      persist: true,
    });
    assert.ok("productions" in batch);
    assert.equal(batch.mode, "SERIES");
    assert.equal(batch.productions.length, 2);
    assert.equal(batch.productions[0].seriesIndex, 0);
    assert.equal(batch.productions[1].seriesIndex, 1);
  });

  it("refuses secret-like payloads", async () => {
    const orch = new MasterOrchestrator();
    await assert.rejects(
      () =>
        orch.orchestrate({
          brief: { topic: "x", notes: "api_key=sk-abc123secret" },
          mode: "MANUAL",
        }),
      /secret/i
    );
  });

  it("ResultValidation never marks fabricatedStatus", () => {
    const request = new RequestUnderstanding().understand({ topic: "validate" });
    const dag = new ProductionPlanning().plan({ request, mode: "MANUAL" });
    const fake = {
      id: "studio-test",
      mode: "MANUAL" as const,
      status: "planned" as const,
      dag,
      messages: [],
      memory: [],
      conflicts: [],
      groupPackages: {},
      limitations: [],
    } as unknown as StudioProduction;
    const report = new ResultValidation().validate(fake);
    assert.equal(report.fabricatedStatus, false);
    assert.equal(report.spendCents, 0);
  });

  it("M18 recovery hook record_only without jobId", async () => {
    const heal = await attemptStudioRecovery({
      trigger: "manual",
      productionId: "studio-test",
      reason: "unit",
    });
    assert.equal(heal.action, "record_only");
    assert.equal(heal.mocked, false);
  });

  it("AgentReliability honesty note present", () => {
    const snap = new AgentReliability().snapshot();
    assert.equal(snap.fabricated, false);
    assert.ok(snap.honestyNote.length > 10);
  });

  it("does not extend PIPELINE_STAGES / CHECKPOINT_STAGES", () => {
    assert.deepEqual(CHECKPOINT_STAGES, PIPELINE_STAGES);
    assert.ok(!PIPELINE_STAGES.includes("autonomous_studio" as (typeof PIPELINE_STAGES)[number]));
    assert.ok(!PIPELINE_STAGES.includes("adaptive_learning" as (typeof PIPELINE_STAGES)[number]));
  });

  it("listProductions returns persisted index", () => {
    const list = listProductions(5);
    assert.ok(Array.isArray(list));
  });
});

describe("M26 free-produce optional stage wiring", () => {
  it("freeLivePipeline references MasterOrchestrator stage", () => {
    const file = path.join(process.cwd(), "src/workflows/freeLivePipeline.ts");
    const text = fs.readFileSync(file, "utf8");
    assert.match(text, /enableAutonomousStudio/);
    assert.match(text, /MasterOrchestrator/);
    assert.match(text, /autonomous_studio/);
  });
});
