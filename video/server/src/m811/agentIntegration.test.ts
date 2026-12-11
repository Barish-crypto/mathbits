/**
 * M8.11 — Canonical 9-Agent Pipeline Integration Tests
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { AGENT_CATALOG } from "../agents/agentRegistry.js";
import { M810UniversalExperienceCreator } from "../m810/index.js";
import { M811AutonomousCreatorService } from "./autonomousCreator.js";

describe("M8.11 — Canonical 9-Agent Integration", () => {
  it("executes all 9 canonical agents from AGENT_CATALOG during an M8.11 autonomous job", async () => {
    const prevAgentLlm = process.env.AGENT_LLM;
    process.env.AGENT_LLM = "off";
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-agents-test-"));

    try {
      const m810 = new M810UniversalExperienceCreator({
        storeDir: path.join(tmpDir, "m810"),
      });
      const service = new M811AutonomousCreatorService({
        storeDir: path.join(tmpDir, "m811"),
        m810Creator: m810,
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
      assert.ok((exec.storyboardSceneCount ?? 0) > 0, "StoryboardAgent scene count missing");
      assert.ok(exec.growthMetadata && exec.growthMetadata.title.length > 0, "GrowthOptimizerAgent metadata missing");
    } finally {
      if (prevAgentLlm === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prevAgentLlm;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
