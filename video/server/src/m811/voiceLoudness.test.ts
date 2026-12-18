import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  buildMeasuredLoudnormFilter,
  measureLoudnessStats,
  normalizeAudioLoudness,
  parseLoudnormStats,
} from "../audio/loudnessNormalize.js";
import {
  edgeTtsPreflight,
  resetEdgeTtsCircuit,
  resetEdgeTtsPreflightCache,
  tripEdgeTtsCircuit,
} from "../providers/adapters/edgeTtsAdapter.js";
import {
  buildDesignPlan,
  downgradeDesignPlanToMusicOnly,
  validateDesignPlan,
} from "./designPlan.js";
import { buildDesignPlanRenderBinding } from "./designPlanRender.js";
import { buildTopicBrief, type BuildTopicBriefInput } from "./topicBrief.js";
import { buildQaReport } from "./qaReport.js";
import type { M810SemanticTruth } from "../m810/types.js";
import type { M811ResearchRecord, M811TopicSelectionRecord } from "./types.js";

/**
 * Regression cho yêu cầu Abigail 2026-12-18 sau job Mpemba:
 * voice missing phải xử lý TRƯỚC render (preflight + hạ cấp C→B),
 * loudness chuẩn hoá hai lượt về −14±1 LUFS.
 */

function selection(topic: string, domain: string): M811TopicSelectionRecord {
  return {
    selectedTopic: topic,
    normalizedTopic: topic,
    domain,
    language: "vi",
    sourcePriorityUsed: "USER_TOPIC_QUEUE",
    configuredBrandId: "mathbits",
    configuredNicheId: null,
    rationale: "voice-loudness test",
    rotationUsed: false,
    trendingClaimed: false,
    candidatesEvaluated: [],
    selectedAt: new Date().toISOString(),
  };
}

function semantic(topic: string, domain: string): M810SemanticTruth {
  return {
    originalTopic: topic,
    normalizedTopic: topic,
    language: "vi",
    domain,
    subdomain: domain,
    coreConcepts: [topic],
    relatedConcepts: [],
    conceptDependencies: [],
    learningObjectives: [`Hiểu ý cốt lõi của ${topic}`],
    relevantAlgorithms: [],
    relevantScientificModels: [],
    expectedVisualRepresentations: [],
    excludedConcepts: [],
    recommendedMode: "2D",
    confidence: 0.5,
    evidenceSource: "voice-loudness-test",
  };
}

function research(topic: string, domain: string, facts: string[]): M811ResearchRecord {
  return {
    topic,
    domain,
    establishedFacts: facts,
    modelAssumptions: [],
    uncertainties: [],
    sourceProvenance: [
      { sourceId: "src_test", kind: "canonical_semantic_model", label: "test", consulted: true },
    ],
    domainVerificationChecks: [
      { checkId: "check", domain, statement: "test", passed: true, basis: "test" },
    ],
    fabricatedCitations: false,
    completedAt: new Date().toISOString(),
  };
}

function mpembaLikeBrief() {
  const topic = "Hiệu ứng Mpemba: nước ấm đông nhanh hơn";
  const sem = semantic(topic, "physics");
  const input: BuildTopicBriefInput = {
    jobId: "job_voice_loudness",
    selection: selection(topic, "physics"),
    research: research(topic, "physics", [
      "Hiệu ứng Mpemba xảy ra trong điều kiện đặc thù: bay hơi, đối lưu và siêu lạnh.",
      "Nước nóng bay hơi làm giảm khối lượng nên ít nước cần đóng băng hơn.",
      "Đối lưu mạnh đưa nước nóng lên mặt thoáng tỏa nhiệt nhanh hơn.",
    ]),
    semanticTruth: sem,
    p1Semantic: null,
    p1SemanticValid: false,
    language: "vi",
  };
  return { brief: buildTopicBrief(input), sem };
}

describe("Voice preflight + hạ cấp Format C", () => {
  it("plan C hạ cấp B music-only: giữ thời lượng/cảnh/hook, caption từ objective, QA không critical voice", () => {
    const { brief, sem } = mpembaLikeBrief();
    const planC = buildDesignPlan({
      brief,
      semanticTruth: sem,
      durationTargetSec: 90,
      audioMode: "voice_and_music",
      scriptHook: "Nước ấm đông nhanh hơn không?",
    });
    assert.ok(planC);
    assert.equal(planC!.format, "C_explainer_voice");
    assert.ok(planC!.scenes.some((s) => s.narration));

    const planB = downgradeDesignPlanToMusicOnly(planC!, { brief, semanticTruth: sem });
    assert.ok(planB);
    assert.equal(planB!.format, "B_hook_board");
    assert.equal(planB!.audio.mode, "music_only");
    assert.equal(planB!.durationTargetSec, planC!.durationTargetSec);
    assert.equal(planB!.scenes.length, planC!.scenes.length);
    assert.equal(planB!.hook.text, planC!.hook.text);
    assert.ok(planB!.scenes.every((s) => !s.narration));
    assert.ok(
      planB!.scenes.every((s) => s.captionCues.length >= 1),
      "music-only vẫn có caption từng cảnh"
    );
    const v = validateDesignPlan(planB!, brief);
    assert.equal(v.gate, "proceed", v.errors.join("; "));

    const binding = buildDesignPlanRenderBinding(planB!);
    assert.equal(binding.audioMode, "music_only");
    assert.equal(binding.narrationText, null);
    assert.ok(binding.captionCues.length >= planB!.scenes.length);

    const qa = buildQaReport({
      jobId: brief.jobId,
      round: 0,
      topicBrief: brief,
      designPlan: planB!,
      audio: {
        actualAudioMode: "music_only",
        voiceUsed: false,
        musicAvailable: true,
        fallbackReason: "EDGE_TTS_UNAVAILABLE",
        loudnormApplied: true,
        loudnessLufs: -14.1,
        truePeakDbtp: -1.5,
      },
      durationSec: 90,
      targetDurationSec: 90,
    });
    assert.ok(
      !qa.issues.some((i) => i.code === "FORMAT_C_VOICE_MISSING"),
      "hạ cấp trước render thì không còn critical voice sau render"
    );
  });

  it("preflight khi circuit mở: fail nhanh có reason, không synth", async () => {
    resetEdgeTtsCircuit();
    resetEdgeTtsPreflightCache();
    tripEdgeTtsCircuit(60_000, Date.now(), "ip_rate");
    try {
      const res = await edgeTtsPreflight("vi");
      assert.equal(res.ok, false);
      assert.equal(res.reason, "EDGE_TTS_CIRCUIT_OPEN");
      const cached = await edgeTtsPreflight("vi");
      assert.equal(cached.cached, true);
      assert.equal(cached.ok, false);
    } finally {
      resetEdgeTtsCircuit();
      resetEdgeTtsPreflightCache();
    }
  });
});

describe("Loudness hai lượt về −14±1 LUFS", () => {
  it("parse stats + filter linear khi headroom đủ, dynamic khi peak cao", () => {
    const stats = parseLoudnormStats(
      'noise {"input_i":"-23.50","input_tp":"-12.00","input_lra":"4.00","input_thresh":"-34.00","output_i":"-14.00","target_offset":"0.10"} tail'
    );
    assert.ok(stats);
    assert.equal(stats!.inputI, -23.5);
    assert.match(buildMeasuredLoudnormFilter(stats!, -14), /linear=true/);
    assert.match(buildMeasuredLoudnormFilter(stats!, -14), /measured_I=-23.50/);
    const peaky = { ...stats!, inputTp: -0.5 };
    assert.match(buildMeasuredLoudnormFilter(peaky, -14), /linear=false/);
  });

  it("fixture audio nhỏ tiếng và lớn tiếng đều vào −14±1, true peak an toàn", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "loudnorm-"));
    try {
      for (const [name, volume] of [["quiet", "0.05"], ["loud", "0.9"]] as const) {
        const input = path.join(dir, `${name}.wav`);
        const output = path.join(dir, `${name}-norm.wav`);
        // Nhạc nền giả lập: hai sóng sine chồng, 6 giây.
        execFileSync("ffmpeg", [
          "-y", "-v", "error",
          "-f", "lavfi", "-i", "sine=frequency=220:duration=6",
          "-f", "lavfi", "-i", "sine=frequency=440:duration=6",
          "-filter_complex", `[0][1]amix=inputs=2:normalize=0,volume=${volume}[a]`,
          "-map", "[a]", "-ar", "48000", "-ac", "2", input,
        ]);
        const before = await measureLoudnessStats(input);
        assert.ok(before, `${name}: đo được trước`);
        const res = await normalizeAudioLoudness({ inputPath: input, outputPath: output });
        assert.equal(res.applied, true, `${name}: ${res.skipReason ?? ""}`);
        assert.ok(res.after, `${name}: đo lại sau chuẩn hoá`);
        assert.ok(
          res.after!.loudnessLufs >= -15 && res.after!.loudnessLufs <= -13,
          `${name}: ${before!.inputI} -> ${res.after!.loudnessLufs} LUFS`
        );
        assert.ok(res.after!.truePeakDbtp <= -1, `${name}: TP ${res.after!.truePeakDbtp}`);
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("audio im lặng: không bịa gain, applied=false kèm lý do", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "loudnorm-silence-"));
    try {
      const input = path.join(dir, "silence.wav");
      const output = path.join(dir, "silence-out.wav");
      execFileSync("ffmpeg", [
        "-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
        "-t", "3", input,
      ]);
      const res = await normalizeAudioLoudness({ inputPath: input, outputPath: output });
      assert.equal(res.applied, false);
      assert.equal(res.skipReason, "AUDIO_SILENT");
      assert.ok(fs.existsSync(output));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
