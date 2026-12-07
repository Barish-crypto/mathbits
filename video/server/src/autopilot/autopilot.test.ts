/**
 * M30 Creative Autopilot — honesty + 12-agent + ASSISTED E2E.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fs from "node:fs";
import { expectedAgentCount } from "../agents/agentRegistry.js";
import { PIPELINE_STAGES } from "../workflows/engine.js";
import { CHECKPOINT_STAGES } from "../ops/jobCheckpoints.js";
import {
  AUTOPILOT_AGENT_MAP,
  AUTOPILOT_DATA_ROOT,
  assertAutopilotNoThirteenthAgent,
  autopilotCore,
  autonomyPermissionGovernor,
  contentDiversityGovernor,
  continuousProductionLoop,
} from "./index.js";

describe("M30 agents invariant", () => {
  it("maps onto exactly 12 agents and rejects a 13th Autopilot BaseAgent", () => {
    assert.equal(expectedAgentCount(), 12);
    assertAutopilotNoThirteenthAgent();
    assert.equal(AUTOPILOT_AGENT_MAP.creativeDirector, "ScriptwriterAgent");
    assert.equal(AUTOPILOT_AGENT_MAP.m28DistributionGovernance, "PublisherAgent");
    assert.equal(Object.keys(AUTOPILOT_AGENT_MAP).length, 12);
  });

  it("does not extend PIPELINE_STAGES / CHECKPOINT_STAGES", () => {
    assert.ok(!PIPELINE_STAGES.includes("autopilot" as never));
    assert.ok(!(CHECKPOINT_STAGES as readonly string[]).includes("autopilot"));
  });
});

describe("M30 permission policy", () => {
  it("defaults to ASSISTED with publish/finance disabled and $0", () => {
    autonomyPermissionGovernor.setMode("ASSISTED");
    const policy = autonomyPermissionGovernor.snapshot();
    assert.equal(policy.mode, "ASSISTED");
    assert.equal(policy.defaultMode, "ASSISTED");
    assert.equal(policy.publishingDisabled, true);
    assert.equal(policy.financialOpsDisabled, true);
    assert.equal(policy.spendCents, 0);
    assert.equal(policy.dailyTargetIsClaim, false);
    assert.equal(policy.agentCount, 12);
    assert.match(policy.dailyTargetHonesty, /not a sustained/i);
  });

  it("denies live publish and financial mutate always", () => {
    const pub = autonomyPermissionGovernor.authorize("publish_live", { mode: "AUTONOMOUS" });
    const fin = autonomyPermissionGovernor.authorize("financial_mutate", { mode: "AUTONOMOUS" });
    assert.equal(pub.allowed, false);
    assert.equal(fin.allowed, false);
  });

  it("ASSISTED requires approve for orchestrate_dispatch", () => {
    const denied = autonomyPermissionGovernor.authorize("orchestrate_dispatch", {
      mode: "ASSISTED",
      approve: false,
    });
    const allowed = autonomyPermissionGovernor.authorize("orchestrate_dispatch", {
      mode: "ASSISTED",
      approve: true,
    });
    assert.equal(denied.allowed, false);
    assert.equal(allowed.allowed, true);
  });
});

describe("M30 governors", () => {
  it("diversity blocks empty topic and allows unique topic", () => {
    const empty = contentDiversityGovernor.evaluate("");
    assert.equal(empty.decision, "block");
    const unique = contentDiversityGovernor.evaluate(
      `unique auroras over iceland fjords ${Date.now()}`,
      "nature"
    );
    assert.equal(unique.decision, "allow");
    assert.equal(unique.fabricatedMetrics, false);
  });
});

describe("M30 core status / workspace", () => {
  it("status exposes features and hard safety flags", () => {
    const st = autopilotCore.status();
    assert.equal(st.milestone, "M30");
    assert.equal(st.agentCount, 12);
    assert.equal(st.publishingDisabled, true);
    assert.equal(st.financialOpsDisabled, true);
    assert.equal(st.spendCents, 0);
    assert.equal(st.fabricatedMetrics, false);
    assert.equal(st.defaultMode, "ASSISTED");
    assert.equal(st.features.autonomousCreativeDirector, true);
    assert.equal(st.features.continuousProductionLoop, true);
    assert.equal(st.features.noFabricatedThroughputClaim, true);
    assert.equal(st.freeProduceEntry, "/create");
  });

  it("workspace never claims sustained throughput", async () => {
    const ws = await autopilotCore.workspace();
    assert.equal(ws.publishingDisabled, true);
    assert.equal(ws.financialOpsDisabled, true);
    assert.equal(ws.policy.dailyTargetIsClaim, false);
    assert.match(ws.dailyTargetHonesty, /not a sustained/i);
    assert.equal(ws.fabricatedMetrics, false);
  });
});

describe("M30 E2E ASSISTED tick", () => {
  it("plans and ticks under ASSISTED without live publish", async () => {
    autonomyPermissionGovernor.setMode("ASSISTED");
    continuousProductionLoop.stop();
    const topic = `m30 e2e mossy stone lantern ${Date.now()}`;
    const plan = await autopilotCore.plan({ topic, niche: "travel", mode: "ASSISTED" });
    assert.ok(plan.slots.length >= 1);
    assert.equal(plan.dailyTargetIsClaim, false);
    assert.equal(plan.fabricatedMetrics, false);

    const tickNoApprove = await autopilotCore.tick({
      topic: `${topic} plan-only`,
      mode: "ASSISTED",
      approve: false,
      composeCreative: true,
      runStudio: true,
      dryRunStudio: true,
      runBiFeedback: false,
      persist: true,
      fixture: true,
    });
    assert.equal(tickNoApprove.mode, "ASSISTED");
    assert.equal(tickNoApprove.distributionGovernance.publishingDisabled, true);
    assert.equal(tickNoApprove.distributionGovernance.publishedLive, false);
    assert.equal(tickNoApprove.fabricatedThroughputClaim, false);
    assert.equal(tickNoApprove.spendCents, 0);
    // Without approve, dispatch is denied but plan-only studio may still await approval
    assert.ok(
      tickNoApprove.studioStatus === "awaiting_approval" ||
        tickNoApprove.permission.requiresApprove === true ||
        tickNoApprove.creative?.creativePackageId
    );

    const tickApprove = await autopilotCore.tick({
      topic: `${topic} approved-dispatch`,
      mode: "ASSISTED",
      approve: true,
      composeCreative: true,
      runStudio: true,
      dryRunStudio: true,
      runBiFeedback: false,
      persist: true,
      fixture: true,
    });
    assert.equal(tickApprove.approved, true);
    assert.equal(tickApprove.distributionGovernance.publishedLive, false);
    assert.ok(fs.existsSync(AUTOPILOT_DATA_ROOT));
    assert.ok(autopilotCore.listPackages(5).length >= 1);
  });
});

describe("M30 secret refusal", () => {
  it("tick rejects api_key payloads", async () => {
    await assert.rejects(
      () =>
        autopilotCore.tick({
          topic: "x",
          // @ts-expect-error intentional secret-like field
          api_key: "sk-test-should-refuse",
        } as never),
      /secret/i
    );
  });
});

describe("M30 free-produce preserved in source", () => {
  it("status keeps /create entry and does not compete", () => {
    const st = autopilotCore.status();
    assert.equal(st.freeProduceEntry, "/create");
    assert.equal(st.doesNotCompeteWithFreeProduce, true);
  });
});
