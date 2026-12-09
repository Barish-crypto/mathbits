import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CREATE_ENGINE_SPECS,
  buildM43JobPayload,
  buildM45JobPayload,
  buildM6BatchPayload,
  buildM6OsJobPayload,
  buildM6WorkflowPayload,
  clampM4EvidenceDurationSec,
  clampM6DurationSec,
  getCreateEngineSpec,
  parseBatchTopics,
  recommendedDurationForEngine,
} from "./createEngineCatalog";

describe("createEngineCatalog (M4 + M6 unified /create engines)", () => {
  it("exposes all 6 M4 and M6 engines covering M4.1–M4.5 and M6.1–M6.7", () => {
    const ids = CREATE_ENGINE_SPECS.map((e) => e.id);
    assert.deepEqual(ids, [
      "free_produce",
      "m43",
      "m45",
      "m6_os",
      "m6_workflow",
      "m6_batch",
    ]);
    assert.equal(getCreateEngineSpec("m45").endpoint, "/api/m45/jobs");
    assert.equal(getCreateEngineSpec("m6_os").endpoint, "/api/m6/jobs");
    assert.equal(getCreateEngineSpec("m6_workflow").endpoint, "/api/m6/workflows/executions");
    assert.equal(getCreateEngineSpec("m6_batch").endpoint, "/api/m6/multijob/batches");
  });

  it("clamps duration windows safely per engine", () => {
    assert.equal(clampM6DurationSec(25), 45);
    assert.equal(clampM6DurationSec(52), 52);
    assert.equal(clampM6DurationSec(120), 60);
    assert.equal(clampM4EvidenceDurationSec(10), 20);
    assert.equal(clampM4EvidenceDurationSec(55), 55);
    assert.equal(recommendedDurationForEngine("m6_os", 25), 45);
    assert.equal(recommendedDurationForEngine("free_produce", 25), 25);
  });

  it("parses and deduplicates multi-line batch topics cleanly", () => {
    const topics = parseBatchTopics(
      "Binary Search tìm kiếm nhị phân\nMerge Sort chia để trị; binary search tìm kiếm nhị phân\n  \nFourier series"
    );
    assert.deepEqual(topics, [
      "Binary Search tìm kiếm nhị phân",
      "Merge Sort chia để trị",
      "Fourier series",
    ]);
  });

  it("builds valid backend payloads for M4.3, M4.5, M6.1, M6.2+M6.7, and M6.6", () => {
    const m43 = buildM43JobPayload({
      topic: "  Quang hợp ở thực vật  ",
      language: "vi",
      orientation: "landscape_16x9",
      durationTarget: 55,
      audioMode: "voice_and_music",
      executionMode: "parallel_safe",
      targetAudience: "Lớp 10",
      runMediaRender: true,
    });
    assert.equal(m43.topic, "Quang hợp ở thực vật");
    assert.equal(m43.orientation, "landscape_16x9");
    assert.equal(m43.startImmediately, true);

    const m45 = buildM45JobPayload({
      topic: "Fourier series",
      language: "en",
      orientation: "vertical_9x16",
      durationTarget: 52,
      variantTypes: [],
      enableRefinement: true,
      runMediaRender: false,
      asyncRun: true,
    });
    assert.deepEqual(m45.variantTypes, ["scientific", "cinematic"]);
    assert.equal(m45.async, true);

    const m6os = buildM6OsJobPayload({
      topic: "Electromagnetic induction",
      language: "en",
      orientation: "vertical_9x16",
      durationTarget: 25,
      priority: "high",
      runMediaRender: true,
      enableRefinement: true,
    });
    assert.equal(m6os.targetDurationSec, 45);
    assert.equal(m6os.priority, "high");

    const m6wf = buildM6WorkflowPayload({
      topic: "Neural network backpropagation",
      language: "vi",
      orientation: "landscape_16x9",
      durationTarget: 54,
      priority: "urgent",
      templateId: "wf-science-explainer",
      runMediaRender: false,
    });
    assert.equal(m6wf.templateId, "wf-science-explainer");
    assert.equal(m6wf.targetDurationSec, 54);

    const m6batch = buildM6BatchPayload({
      batchName: "Toán lớp 10",
      topics: ["Đạo hàm", "Tích phân"],
      language: "vi",
      orientation: "vertical_9x16",
      priority: "normal",
      schedulingPolicy: "FAIR_SHARE",
      failurePolicy: "CONTINUE_OTHER_JOBS",
      concurrencyLimit: 8,
      runMediaRender: false,
    });
    assert.equal(m6batch.concurrency_limit, 4);
    assert.equal(m6batch.jobs.length, 2);
    assert.equal(m6batch.scheduling_policy, "FAIR_SHARE");
  });
});
