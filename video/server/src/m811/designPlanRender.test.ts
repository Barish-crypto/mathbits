/**
 * Golden tests lát cắt 4: DesignPlan lái render/packaging thật.
 * Binary Search "1.000.000 số, chỉ 20 lần đoán" làm mẫu chuẩn A/B/C.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { DesignPlan } from "./designPlan.js";
import {
  buildDesignPlanRenderBinding,
  designPlanExportOptions,
  resolveDesignPlanPackaging,
} from "./designPlanRender.js";
import { applyRepairActions } from "./qaReport.js";
import { matchExpectedTexts } from "./ocrEvidence.js";
import {
  buildCaptionCuesSrt,
  parseLoudnormAnalysis,
  resampleSceneDurationProfile,
  resolveExportSceneDurations,
} from "../m89/renderBindingHelpers.js";
import type { M87ComposedExperience } from "../m87/types.js";
import { resolveMechanismForRender } from "../m89/viralMotionBridge.js";

function plan(format: DesignPlan["format"]): DesignPlan {
  const duration = 90; // mặc định 90s mọi format (Abigail 2026-12-15)
  const payoffAt = duration - 5;
  const isC = format === "C_explainer_voice";
  return {
    schemaVersion: "design-plan.v1",
    jobId: "job_golden",
    topicBriefRef: "job_golden",
    format,
    representation: "algorithm_board",
    rendererBinding: { engine: "binary_search", modelId: "binary_search", fallbackEngine: null },
    durationTargetSec: duration,
    hook: { text: "1.000.000 số. 20 lần đoán.", visual: "dải ô", claimId: "claim_core", promise: "20 lần đoán" },
    payoff: { text: "20 lần đoán. Hết.", claimId: "claim_core", atSec: payoffAt },
    loopOrCommentPrompt: "Số của bạn cần mấy lần đoán?",
    scenes: [
      {
        sceneIndex: 0, startSec: 0, endSec: 2, objective: "hook", claimIds: ["claim_core"],
        visual: { kind: "algorithm_board", description: "board", onScreenText: [], grammar: "algorithm", labels: ["1.000.000 số"] },
        narration: isC ? "Một triệu số, chỉ hai mươi lần đoán." : null,
        captionCues: isC ? [{ startSec: 0, endSec: 2, text: "Một triệu số, 20 lần đoán" }] : [],
        eyePath: { focalZone: "upper_left", focalPoint: { x: 0.3, y: 0.3 }, motionKind: "sweep", motionDirection: "left_to_right", captionAnchor: "lower_right", rationale: "Mắt bám sweep" },
        overlayTexts: format === "A_music_only" ? [] : [
          { role: "hook", text: "1.000.000 số. 20 lần đoán.", startSec: 0, endSec: 2, safeZone: "top", claimId: "claim_core" },
        ],
        musicCue: null, transition: "cut",
      },
      {
        sceneIndex: 1, startSec: 2, endSec: payoffAt, objective: "loại nửa", claimIds: ["claim_core"],
        visual: { kind: "algorithm_board", description: "board", onScreenText: [], grammar: "algorithm", labels: ["loại một nửa"] },
        narration: isC ? "Mỗi lần đoán loại bỏ một nửa còn lại." : null,
        captionCues: isC ? [{ startSec: 2, endSec: 6, text: "Mỗi lần đoán loại một nửa" }] : [],
        eyePath: { focalZone: "upper_left", focalPoint: { x: 0.3, y: 0.3 }, motionKind: "sweep", motionDirection: "left_to_right", captionAnchor: "lower_right", rationale: "Mắt bám sweep" },
        overlayTexts: [], musicCue: null, transition: "cut",
      },
      {
        sceneIndex: 2, startSec: payoffAt, endSec: duration - 3, objective: "payoff", claimIds: ["claim_core"],
        visual: { kind: "algorithm_board", description: "board", onScreenText: [], grammar: "algorithm", labels: ["2^20 > 1.000.000"] },
        narration: isC ? "Hai mũ hai mươi lớn hơn một triệu." : null,
        captionCues: isC ? [{ startSec: payoffAt, endSec: payoffAt + 2, text: "2^20 > 1.000.000" }] : [],
        eyePath: { focalZone: "upper_left", focalPoint: { x: 0.3, y: 0.3 }, motionKind: "sweep", motionDirection: "left_to_right", captionAnchor: "lower_right", rationale: "Mắt bám sweep" },
        overlayTexts: format === "A_music_only" ? [] : [
          { role: "payoff", text: "20 lần đoán. Hết.", startSec: payoffAt, endSec: duration - 3, safeZone: "center", claimId: "claim_core" },
        ],
        musicCue: null, transition: "cut",
      },
      {
        sceneIndex: 3, startSec: duration - 3, endSec: duration, objective: "comment", claimIds: [],
        visual: { kind: "algorithm_board", description: "board", onScreenText: [], grammar: "algorithm", labels: ["20 lần đoán"] },
        narration: isC ? "Số của bạn cần mấy lần đoán?" : null,
        captionCues: isC ? [{ startSec: duration - 3, endSec: duration, text: "Số của bạn cần mấy lần?" }] : [],
        eyePath: { focalZone: "upper_left", focalPoint: { x: 0.3, y: 0.3 }, motionKind: "sweep", motionDirection: "left_to_right", captionAnchor: "lower_right", rationale: "Mắt bám sweep" },
        overlayTexts: format === "A_music_only" ? [] : [
          { role: "comment_prompt", text: "Số của bạn cần mấy lần đoán?", startSec: duration - 3, endSec: duration, safeZone: "bottom", claimId: null },
        ],
        musicCue: null, transition: "cut",
      },
    ],
    overlayCues: format === "A_music_only" ? [] : [
      { fromSec: 0, toSec: 2, text: "1.000.000 số. 20 lần đoán.", role: "hook" },
      { fromSec: payoffAt, toSec: duration - 3, text: "20 lần đoán. Hết.", role: "payoff" },
      { fromSec: duration - 3, toSec: duration, text: "Số của bạn cần mấy lần đoán?", role: "comment" },
    ],
    audio: {
      mode: isC ? "voice_and_music" : "music_only",
      voiceId: isC ? "vi-VN-HoaiMyNeural" : null,
      musicPolicy: "local_attributed",
      loudnessTargetLufs: -14,
    },
    cover: { title: "20 lần đoán", subtitle: null },
    captionPost: { text: "1.000.000 số, 20 lần đoán?", hashtags: ["#MathBits", "#STEM", "#BinarySearch"] },
    accuracyNotes: [],
    confidence: 0.9,
    provenance: [],
    createdAt: new Date().toISOString(),
  };
}

describe("designPlanRender golden (lát 4)", () => {
  it("format A/B/C lái duration, audio, overlay, narration/caption khác nhau thật", () => {
    const a = buildDesignPlanRenderBinding(plan("A_music_only"));
    const b = buildDesignPlanRenderBinding(plan("B_hook_board"));
    const c = buildDesignPlanRenderBinding(plan("C_explainer_voice"));
    assert.equal(a.durationTargetSec, 90);
    assert.equal(b.durationTargetSec, 90);
    assert.equal(c.durationTargetSec, 90);
    assert.equal(a.audioMode, "music_only");
    assert.equal(c.audioMode, "voice_and_music");
    assert.deepEqual(a.overlayCues, []);
    assert.deepEqual(b.overlayCues, [], "hook/payoff/comment chữ lớn giữa khung bị gỡ khi render");
    assert.equal(a.narrationText, null);
    assert.ok(c.narrationText?.includes("hai mươi lần đoán"));
    assert.ok(c.captionCues.length >= 4);
    assert.equal(a.experienceType, "guided_simulation");
    const optsC = designPlanExportOptions(c);
    assert.equal(optsC.narrationText, c.narrationText);
    assert.deepEqual(optsC.sceneDurationsSec, [2, 83, 2, 3]);
    const optsA = designPlanExportOptions(a);
    assert.equal(optsA.textOverlay, undefined);
    assert.equal(optsA.captionCues, undefined);
  });

  it("overlay tường minh của người dùng vẫn thắng plan", () => {
    const binding = buildDesignPlanRenderBinding(plan("B_hook_board"), {
      explicitTextOverlay: [{ fromSec: 0, toSec: 1, text: "Của tôi", role: "hook" }],
    });
    assert.equal(binding.overlayCues[0]?.text, "Của tôi");
  });

  it("scene duration profile resample giữ nhịp hook ngắn/body dài khi compose lệch số scene", () => {
    const resampled = resampleSceneDurationProfile([2, 17, 2, 3], 3);
    assert.equal(resampled.length, 3);
    assert.ok(resampled[1]! > resampled[0]!, JSON.stringify(resampled));
    const exp = {
      scenes: [{ durationSec: 6 }, { durationSec: 6 }, { durationSec: 6 }],
    } as unknown as M87ComposedExperience;
    const durations = resolveExportSceneDurations(exp, {
      targetDurationSec: 24,
      sceneDurationsSec: [2, 17, 2, 3],
    });
    assert.equal(durations.length, 3);
    assert.ok(Math.abs(durations.reduce((x, y) => x + y, 0) - 24) < 0.05, JSON.stringify(durations));
    assert.ok(durations[1]! > durations[0]! * 2, JSON.stringify(durations));
    // Không có profile: hành vi cũ nguyên vẹn (scale authored).
    const legacy = resolveExportSceneDurations(exp, { targetDurationSec: 24 });
    assert.deepEqual(legacy, [8, 8, 8]);
  });

  it("caption cues DesignPlan thành SRT đúng timeline", () => {
    const srt = buildCaptionCuesSrt([
      { startSec: 2, endSec: 6, text: "Mỗi lần đoán loại một nửa" },
      { startSec: 0, endSec: 2, text: "Một triệu số" },
    ]);
    assert.ok(srt.indexOf("Một triệu số") < srt.indexOf("Mỗi lần đoán"));
    assert.ok(srt.includes("00:00:02,000 --> 00:00:06,000"));
  });

  it("packaging: cover/captionPost của plan thắng legacy, plan hỏng thì fallback", () => {
    const fallback = {
      title: "Tiêu đề cũ dài",
      description: "mô tả cũ",
      hashtagLine: "#Cu",
      captionBody: "mô tả cũ\n#Cu",
    };
    const good = resolveDesignPlanPackaging(plan("B_hook_board"), fallback);
    assert.equal(good.source, "design_plan");
    assert.equal(good.title, "20 lần đoán");
    assert.ok(good.captionBody.includes("#BinarySearch"));
    const broken = plan("B_hook_board");
    broken.cover.title = "Tiêu đề này dài hơn năm từ chắc chắn";
    assert.equal(resolveDesignPlanPackaging(broken, fallback).source, "legacy");
    assert.equal(resolveDesignPlanPackaging(null, fallback).source, "legacy");
  });

  it("repair payoff dịch cue + biên scene thật, không chỉ đổi atSec", () => {
    const before = plan("B_hook_board");
    const { plan: repaired, applied } = applyRepairActions(before, [
      {
        actionId: "r1", jobId: "job_test", round: 1, issueId: "issue_payoff_late",
        kind: "scene_duration", target: "payoff.atSec",
        before: String(before.payoff.atSec), after: "15",
        appliedBy: "deterministic", applied: false, revalidated: false,
        resolved: false, scoreBefore: 80, scoreAfter: null,
        createdAt: new Date().toISOString(),
      },
    ], null);
    assert.equal(applied.length, 1);
    assert.equal(repaired.payoff.atSec, 15);
    const payoffCue = repaired.overlayCues.find((c) => c.role === "payoff");
    assert.equal(payoffCue?.fromSec, 15);
    const binding = buildDesignPlanRenderBinding(repaired);
    assert.ok(binding.sceneDurationsSec[1]! < buildDesignPlanRenderBinding(before).sceneDurationsSec[1]!);
  });

  it("loudnorm parser + OCR matcher không bịa bằng chứng", () => {
    const parsed = parseLoudnormAnalysis(
      'ffmpeg log\n{\n\t"input_i" : "-14.20",\n\t"input_tp" : "-1.50",\n\t"input_lra" : "5.10"\n}\n'
    );
    assert.deepEqual(parsed, { loudnessLufs: -14.2, truePeakDbtp: -1.5, loudnessRangeLu: 5.1 });
    assert.equal(parseLoudnormAnalysis("no json here"), null);
    const matched = matchExpectedTexts(
      ["20 lần đoán. Hết.", "Không có trên hình này"],
      "20 lan doan het"
    );
    assert.deepEqual(matched.found, ["20 lần đoán. Hết."]);
    assert.equal(matched.missing.length, 1);
  });
});

describe("designPlanRender mechanism binding (M8.11 vòng 2)", () => {
  it("primitive mới truyền nguyên vẹn mechanism/anchors, không warning", () => {
    const p = plan("B_hook_board");
    const prims = ["buoyancy_density", "molecular_lattice", "stratified_layers"] as const;
    prims.forEach((primitive, i) => {
      // DesignPlan type phía designPlan.ts có thể chưa khai primitive mới;
      // binding phải truyền nguyên vẹn bất kể.
      (p.scenes[i]!.visual as { mechanism?: unknown }).mechanism = {
        primitive,
        claimId: "claim_core",
        elements: ["Cục băng", "Mặt nước"],
        process: "Băng nổi trên mặt nước",
      };
      (p.scenes[i]!.visual as { textAnchors?: unknown }).textAnchors = [
        { text: "0,92 g/cm³", element: "Cục băng", mechanism: "nhẹ hơn nước", claimId: "claim_core" },
      ];
    });
    const binding = buildDesignPlanRenderBinding(p);
    assert.deepEqual(binding.visualMechanisms.slice(0, 3).map((m) => m?.primitive), [...prims]);
    assert.deepEqual(binding.visualMechanisms[0]?.elements, ["Cục băng", "Mặt nước"]);
    assert.equal(binding.visualMechanisms[0]?.process, "Băng nổi trên mặt nước");
    assert.deepEqual(binding.visualTextAnchors[0], [
      { text: "0,92 g/cm³", element: "Cục băng", mechanism: "nhẹ hơn nước" },
    ]);
    assert.deepEqual(binding.visualMechanismWarnings, []);
    const opts = designPlanExportOptions(binding);
    assert.deepEqual(opts.visualMechanisms?.slice(0, 3).map((m) => m?.primitive), [...prims]);
  });

  it("primitive lạ -> text_board_fallback + warning metadata, elements/process giữ nguyên", () => {
    const p = plan("B_hook_board");
    (p.scenes[0]!.visual as { mechanism?: unknown }).mechanism = {
      primitive: "quantum_foam_v9",
      claimId: "claim_core",
      elements: ["0,92 < 1,00"],
      process: "Băng nhẹ hơn nước",
    };
    const binding = buildDesignPlanRenderBinding(p);
    assert.equal(binding.visualMechanisms[0]?.primitive, "text_board_fallback");
    assert.deepEqual(binding.visualMechanisms[0]?.elements, ["0,92 < 1,00"]);
    assert.equal(binding.visualMechanisms[0]?.process, "Băng nhẹ hơn nước");
    assert.equal(binding.visualMechanismWarnings.length, 1);
    assert.match(binding.visualMechanismWarnings[0]!, /quantum_foam_v9/);
    assert.ok(binding.notes.some((n) => n.includes("quantum_foam_v9")));
    const opts = designPlanExportOptions(binding);
    assert.deepEqual(opts.visualMechanismWarnings, binding.visualMechanismWarnings);
  });
});

describe("scene graph qua binding/bridge (scene-graph.v1)", () => {
  const goodGraph = {
    version: "scene-graph.v1",
    seed: 7,
    nodes: [
      { id: "ice", kind: "solid_block", label: "Cục băng", state: { ratio: 0.92, tone: "cold" }, values: [0.92] },
      { id: "water", kind: "liquid", label: "Mặt nước" },
    ],
    edges: [{ from: "ice", to: "water", relation: "above" }],
  };
  const emptyGraph = { version: "scene-graph.v1", seed: 7, nodes: [], edges: [] };
  const undrawableGraph = {
    version: "scene-graph.v1",
    seed: 7,
    nodes: [{ id: "x", kind: "hologram_unicorn", label: "Cục băng" }],
    edges: [],
  };
  function planWithMechanism(primitive: string, graph?: unknown): DesignPlan {
    const p = plan("B_hook_board");
    (p.scenes[0]!.visual as { mechanism?: unknown }).mechanism = {
      primitive,
      claimId: "claim_core",
      elements: ["Cục băng", "Mặt nước"],
      process: "Băng nổi trên mặt nước",
      ...(graph !== undefined ? { graph } : {}),
    };
    return p;
  }

  it("binding: primitive quen mang graph nguyên vẹn xuống export options, không warning", () => {
    const binding = buildDesignPlanRenderBinding(planWithMechanism("buoyancy_density", goodGraph));
    assert.equal(binding.visualMechanisms[0]?.primitive, "buoyancy_density");
    assert.deepEqual(binding.visualMechanisms[0]?.graph, goodGraph);
    assert.deepEqual(binding.visualMechanismWarnings, []);
    const opts = designPlanExportOptions(binding);
    assert.deepEqual(opts.visualMechanisms?.[0]?.graph, goodGraph);
  });

  it("binding: primitive lạ + graph hợp lệ -> text_board_fallback nhưng graph vẫn giữ + warning rõ", () => {
    const binding = buildDesignPlanRenderBinding(planWithMechanism("quantum_foam_v9", goodGraph));
    assert.equal(binding.visualMechanisms[0]?.primitive, "text_board_fallback");
    assert.deepEqual(binding.visualMechanisms[0]?.graph, goodGraph);
    assert.equal(binding.visualMechanismWarnings.length, 1);
    assert.match(binding.visualMechanismWarnings[0]!, /quantum_foam_v9/);
    assert.match(binding.visualMechanismWarnings[0]!, /scene graph hợp lệ.*giữ nguyên/);
  });

  it("binding: graph hỏng (rỗng/kind lạ toàn bộ) bị bỏ + warning, primitive quen vẫn giữ", () => {
    for (const graph of [emptyGraph, undrawableGraph]) {
      const binding = buildDesignPlanRenderBinding(planWithMechanism("buoyancy_density", graph));
      assert.equal(binding.visualMechanisms[0]?.primitive, "buoyancy_density");
      assert.equal(binding.visualMechanisms[0]?.graph, undefined);
      assert.equal(binding.visualMechanismWarnings.length, 1);
      assert.match(binding.visualMechanismWarnings[0]!, /scene graph.*đã bị bỏ/);
    }
    const binding = buildDesignPlanRenderBinding(planWithMechanism("quantum_foam_v9", emptyGraph));
    assert.equal(binding.visualMechanisms[0]?.primitive, "text_board_fallback");
    assert.equal(binding.visualMechanisms[0]?.graph, undefined);
    assert.match(binding.visualMechanismWarnings[0]!, /quantum_foam_v9/);
    assert.match(binding.visualMechanismWarnings[0]!, /scene graph rỗng.*đã bị bỏ/);
  });

  it("bridge resolveMechanismForRender giữ graph qua resolve mọi nhánh", () => {
    const known = resolveMechanismForRender(
      { primitive: "buoyancy_density", elements: ["Cục băng", "Mặt nước"], process: "Băng nổi", graph: goodGraph as never },
      0
    );
    assert.equal(known.mechanism?.primitive, "buoyancy_density");
    assert.deepEqual(known.mechanism?.graph, goodGraph);
    assert.equal(known.warning, null);

    const unknownValid = resolveMechanismForRender(
      { primitive: "quantum_foam_v9", elements: ["Cục băng"], process: "Băng nổi", graph: goodGraph as never },
      1
    );
    assert.equal(unknownValid.mechanism?.primitive, "text_board_fallback");
    assert.deepEqual(unknownValid.mechanism?.graph, goodGraph);
    assert.match(unknownValid.warning ?? "", /primitive lạ 'quantum_foam_v9'/);
    assert.match(unknownValid.warning ?? "", /scene graph hợp lệ.*giữ nguyên.*renderer vẽ graph/);

    for (const graph of [emptyGraph, undrawableGraph]) {
      const broken = resolveMechanismForRender(
        { primitive: "quantum_foam_v9", elements: ["Cục băng"], process: "Băng nổi", graph: graph as never },
        2
      );
      assert.equal(broken.mechanism?.primitive, "text_board_fallback");
      assert.equal(broken.mechanism?.graph, undefined);
      assert.match(broken.warning ?? "", /scene graph.*đã bị bỏ/);
    }

    // Graph một phần kind lạ: phần vẽ được vẫn giữ nguyên, warning ghi rõ.
    const partialGraph = {
      version: "scene-graph.v1", seed: 7,
      nodes: [...goodGraph.nodes, { id: "ghost", kind: "hologram_unicorn", label: "Bóng ma" }],
      edges: goodGraph.edges,
    };
    const partial = resolveMechanismForRender(
      { primitive: "buoyancy_density", elements: ["Cục băng", "Mặt nước"], process: "Băng nổi", graph: partialGraph as never },
      3
    );
    assert.deepEqual(partial.mechanism?.graph, partialGraph);
    assert.match(partial.warning ?? "", /2\/3 node vẽ được/);

    // Không graph: hành vi cũ nguyên vẹn.
    const legacy = resolveMechanismForRender(
      { primitive: "quantum_foam_v9", elements: ["Cục băng"], process: "Băng nổi" },
      4
    );
    assert.equal(legacy.mechanism?.graph, undefined);
    assert.equal(
      legacy.warning,
      "scene 4: primitive lạ 'quantum_foam_v9' -> text_board_fallback (board chữ/số sạch)");
  });
});

describe("designPlanRender anchorBadge/payoff gate (vòng 3)", () => {
  it("binding + export options truyền anchorBadge/payoffAtSec/payoffText xuống exporter", () => {
    const p = plan("B_hook_board");
    p.anchorBadge = {
      text: "20 lần đoán",
      claimId: "claim_core",
      zone: "upper_right",
      startSec: 85,
      placeholderText: "?",
    };
    const binding = buildDesignPlanRenderBinding(p);
    assert.deepEqual(binding.anchorBadge, {
      text: "20 lần đoán",
      claimId: "claim_core",
      zone: "upper_right",
      startSec: 85,
      placeholderText: "?",
    });
    assert.equal(binding.payoffAtSec, p.payoff.atSec);
    assert.equal(binding.payoffText, p.payoff.text);
    const opts = designPlanExportOptions(binding);
    assert.deepEqual(opts.anchorBadge, binding.anchorBadge);
    assert.equal(opts.payoffAtSec, p.payoff.atSec);
    assert.equal(opts.payoffText, p.payoff.text);
  });

  it("badge thiếu startSec/placeholder được gate theo payoff; không badge vẫn truyền payoff", () => {
    const p = plan("B_hook_board");
    p.anchorBadge = { text: "20 lần đoán", claimId: "claim_core", zone: "upper_right" };
    const binding = buildDesignPlanRenderBinding(p);
    assert.equal(binding.anchorBadge!.startSec, p.payoff.atSec);
    assert.equal(binding.anchorBadge!.placeholderText, "?");

    const noBadge = buildDesignPlanRenderBinding(plan("B_hook_board"));
    assert.equal(noBadge.anchorBadge, null);
    const opts = designPlanExportOptions(noBadge);
    assert.equal("anchorBadge" in opts, false);
    assert.equal(opts.payoffAtSec, noBadge.payoffAtSec);
    assert.equal(opts.payoffText, noBadge.payoffText);
  });
});
