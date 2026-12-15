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

  it("GHI package input nối API có sẵn, lỗi tiếng người", () => {
    assert.match(dashboard, /data-testid="m811-ghi-input"/);
    assert.match(dashboard, /ghiPackage/);
    assert.match(dashboard, /ghi-topic-package\.v1/);
    assert.match(dashboard, /data-testid="m811-ghi-error"/);
    assert.match(dashboard, /GHI_PACKAGE_INVALID/);
  });

  it("retry/cancel/copy caption/history mở lại job cũ", () => {
    assert.match(dashboard, /data-testid="m811-cancel-job"/);
    assert.match(dashboard, /data-testid="m811-retry-job"/);
    assert.match(dashboard, /autonomous-creator\/jobs\/\$\{encodeURIComponent\(jobId\)\}\/\$\{action\}/);
    assert.match(dashboard, /data-testid="m811-copy-caption"/);
    assert.match(dashboard, /navigator\.clipboard\.writeText/);
    assert.match(dashboard, /data-testid="m811-history-open"/);
    assert.match(dashboard, /openHistoryJob/);
  });

  it("debug dump sau dev toggle, mặt chính là luồng sản phẩm", () => {
    assert.match(dashboard, /data-testid="m811-dev-details"/);
    assert.match(dashboard, /data-testid="m811-system-dev-details"/);
    // revenue strip nằm trong details (sau summary, trước topic input)
    const devIdx = dashboard.indexOf('data-testid="m811-dev-details"');
    const revIdx = dashboard.indexOf('data-testid="m811-revenue-strip"');
    const topicIdx = dashboard.indexOf('data-testid="m811-topic-input"');
    assert.ok(devIdx > 0 && devIdx < revIdx && revIdx < topicIdx);
  });

  it("Manager JobPlan + RenderReceipt hiện trên bảng 9 agent", () => {
    assert.match(dashboard, /data-testid="m811-manager-job-plan"/);
    assert.match(dashboard, /data-testid="m811-render-receipt"/);
    assert.match(agentIntegration, /getManagerJobPlan/);
    assert.match(agentIntegration, /RENDER_RECEIPT_MISMATCH/);
  });

  it("charter names Amani visual and complete-product goal", () => {
    assert.match(charter, /Amani/);
    assert.match(charter, /sản phẩm hoàn chỉnh/);
    assert.match(charter, /không tạo option card/);
  });
});
