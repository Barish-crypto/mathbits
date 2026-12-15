import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dashboard = readFileSync(
  join(here, "../../../dashboard/src/components/M811AutonomousCreator.tsx"),
  "utf8"
);
const charter = readFileSync(join(here, "../../../docs/TEAM_CHARTER.md"), "utf8");
const agentIntegration = readFileSync(join(here, "agentIntegration.ts"), "utf8");

describe("MathBits complete-product website (Barish integrator)", () => {
  it("CREATE screen has optional topic input and defaults to voice", () => {
    assert.match(dashboard, /data-testid="m811-topic-input"/);
    assert.match(dashboard, /audioMode: "voice_and_music"/);
    assert.match(dashboard, /topic: topicInput\.trim\(\)/);
  });

  it("shows all 9 agents with per-agent status from job records", () => {
    for (const id of [
      "manager",
      "trend_hunter",
      "research",
      "scriptwriter",
      "storyboard",
      "visual_generator",
      "video_generator",
      "qa_inspector",
      "growth_optimizer",
    ]) {
      assert.match(dashboard, new RegExp(`id: "${id}"`), id);
    }
    assert.match(dashboard, /data-testid="m811-agent-board"/);
    assert.match(dashboard, /agentExecution\?\.records/);
  });

  it("agent records are truthful about fallback and gate failures", () => {
    assert.match(agentIntegration, /fallbackUsed/);
    assert.match(agentIntegration, /gateFailReasons/);
    assert.match(agentIntegration, /executedCount: executedIds\.size/);
    assert.match(dashboard, /fallback curated\/template/);
  });

  it("charter names Amani visual and complete-product goal", () => {
    assert.match(charter, /Amani/);
    assert.match(charter, /sản phẩm hoàn chỉnh/);
    assert.match(charter, /không tạo option card/);
  });
});
