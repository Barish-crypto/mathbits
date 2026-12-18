import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDesignPlan,
  validateDesignPlan,
  deriveSceneMechanism,
  extractClaimNounConcepts,
  chunkCaption,
  formatViNumberText,
  hasNonViNumberFormat,
  humanizeVariableLabels,
  isRawVariableLabel,
  isMechanismElementFragment,
  isCaptionChunkFragment,
  isStepLabelFragment,
  labeledNumbers,
} from "./designPlan.js";
import { buildTopicBrief } from "./topicBrief.js";
import { auditVietnameseSubtitleCues } from "../m89/videoLocalization.js";
import type { M810SemanticTruth } from "../m810/types.js";
import type { M811ResearchRecord, M811TopicSelectionRecord } from "./types.js";

const TOPIC = "Sét nóng hơn Mặt Trời?";
const FACTS = [
  "Kênh plasma sét đạt khoảng 30.000 K, nóng hơn quang cầu Mặt Trời khoảng 5.772 K, gấp khoảng 5 lần.",
  "Dòng điện cực mạnh ion hóa không khí, tạo kênh plasma sét nóng lên đột ngột.",
  "Không khí bị ion hóa giãn nở đột ngột, tạo sóng xung kích lan ra thành tiếng sấm.",
  "KEY: T_sét ≈ 30000,000 K; t_quang cầu ≈ 5,772 K; ΔT rất lớn trong khoảnh khắc phóng điện.",
];

function lightningBrief() {
  const selection: M811TopicSelectionRecord = {
    selectedTopic: TOPIC,
    normalizedTopic: TOPIC,
    domain: "physics",
    language: "vi",
    sourcePriorityUsed: "USER_TOPIC_QUEUE",
    configuredBrandId: "mathbits",
    configuredNicheId: null,
    rationale: "round3 fixture",
    rotationUsed: false,
    trendingClaimed: false,
    candidatesEvaluated: [],
    selectedAt: new Date().toISOString(),
  };
  const semantic: M810SemanticTruth = {
    originalTopic: TOPIC,
    normalizedTopic: TOPIC,
    language: "vi",
    domain: "physics",
    subdomain: "physics",
    coreConcepts: [TOPIC],
    relatedConcepts: [],
    conceptDependencies: [],
    learningObjectives: ["Hiểu vì sao kênh plasma sét nóng hơn quang cầu Mặt Trời"],
    relevantAlgorithms: [],
    relevantScientificModels: [],
    expectedVisualRepresentations: [],
    excludedConcepts: [],
    recommendedMode: "2D",
    confidence: 0.5,
    evidenceSource: "round3-fixture",
  };
  const research: M811ResearchRecord = {
    topic: TOPIC,
    domain: "physics",
    establishedFacts: FACTS,
    modelAssumptions: [],
    uncertainties: [],
    sourceProvenance: [
      { sourceId: "src_round3", kind: "canonical_semantic_model", label: "fixture", consulted: true },
    ],
    domainVerificationChecks: [
      { checkId: "round3_check", domain: "physics", statement: "fixture", passed: true, basis: "fixture" },
    ],
    fabricatedCitations: false,
    completedAt: new Date().toISOString(),
  };
  return buildTopicBrief({
    jobId: "job_round3_lightning",
    selection,
    research,
    semanticTruth: semantic,
    p1Semantic: null,
    p1SemanticValid: false,
    language: "vi",
  });
}

describe("Vòng 3: chất lượng chữ (job sét nóng hơn Mặt Trời)", () => {
  it("element là cụm danh từ trọn, mảnh job thật bị nhận diện là fragment", () => {
    for (const fragment of [
      "trời", "đốt", "trực giác", "dòng cực", "trời nhìn",
      "nhưng kênh plasma sét", "đạt nhiệt", "khi kênh plasma sét",
      "trong không khí", "để ion hóa", "vì dòng điện", "nên tiếng sấm",
    ]) {
      assert.equal(isMechanismElementFragment(fragment), true, fragment);
    }
    for (const complete of [
      "kênh plasma sét", "quang cầu Mặt Trời", "dòng điện cực mạnh",
      "không khí bị ion hóa", "sóng xung kích", "tiếng sấm",
      "cục băng", "đáy hồ", "nhiệt độ kênh sét",
    ]) {
      assert.equal(isMechanismElementFragment(complete), false, complete);
    }
    const concepts = extractClaimNounConcepts(
      "Nhưng kênh plasma sét đạt nhiệt độ rất cao, trời nhìn như đốt trực giác, " +
        "dòng điện cực mạnh ion hóa không khí quanh quang cầu Mặt Trời."
    );
    assert.ok(concepts.includes("kênh plasma sét"), concepts.join(", "));
    assert.ok(concepts.every((c) => !isMechanismElementFragment(c)), concepts.join(", "));

    const processes = new Set<string>();
    for (let sceneIndex = 0; sceneIndex < 8; sceneIndex++) {
      const mech = deriveSceneMechanism({
        claimText: FACTS[sceneIndex % FACTS.length]!,
        objective: "Cơ chế nhân quả: kênh plasma sét và sóng xung kích",
        grammar: "flow",
        claimId: "claim_1",
        boardLines: ["t_sét 30000,000 K"],
        sceneIndex,
      });
      assert.ok(mech.elements.length >= 3, mech.elements.join(", "));
      assert.ok(
        mech.elements.every((e) => !isMechanismElementFragment(e) && !isRawVariableLabel(e)),
        mech.elements.join(", ")
      );
      processes.add(mech.process);
    }
    assert.ok(processes.size >= 6, [...processes].join(" | "));
  });

  it("nhãn tiếng người thay tên biến thô, số chuẩn vi-VN nhất quán", () => {
    assert.equal(humanizeVariableLabels("KEY: T_sét"), "Nhiệt độ kênh sét");
    assert.equal(humanizeVariableLabels("t_quang cầu"), "nhiệt độ quang cầu");
    assert.equal(humanizeVariableLabels("ΔT"), "chênh lệch nhiệt độ");
    assert.equal(isRawVariableLabel("t_sét"), true);
    assert.equal(isRawVariableLabel("Nhiệt độ kênh sét (T_sét)"), false);
    assert.equal(
      formatViNumberText("20000,000 K / 30000,000 K / 5,772 K / 30000 K / 5772 K"),
      "20.000 K / 30.000 K / 5.772 K / 30.000 K / 5.772 K"
    );
    assert.equal(formatViNumberText("0.917 g/cm³ và 2.45 GHz"), "0,917 g/cm³ và 2,45 GHz");
    assert.equal(hasNonViNumberFormat("5,772 K"), true);
    assert.equal(hasNonViNumberFormat("30000,000 K"), true);
    assert.equal(hasNonViNumberFormat("30.000 K và 5.772 K"), false);
    // Số phiên bản/license không phải thập phân Anh: credit asset
    // "CC BY 4.0" trong captionPost không bị chặn/đổi thành 4,0.
    assert.equal(hasNonViNumberFormat("Ảnh: Nguyen Van A (CC BY 4.0)"), false);
    assert.equal(hasNonViNumberFormat("CC0 1.0 và CC BY-SA 3.0"), false);
    assert.equal(
      formatViNumberText("Ảnh: A (CC BY 4.0), tỉ lệ 2.45"),
      "Ảnh: A (CC BY 4.0), tỉ lệ 2,45"
    );
    assert.deepEqual(labeledNumbers(FACTS[0]!), [
      "Kênh plasma sét 30.000 K",
      "Quang cầu Mặt Trời 5.772 K",
    ]);
    assert.deepEqual(labeledNumbers(FACTS[3]!), [
      "Nhiệt độ kênh sét 30.000 K",
      "Nhiệt độ quang cầu 5.772 K",
    ]);
  });

  it("caption chunk theo cụm nghĩa, không tách từ ghép, dedupe lặp liên tiếp", () => {
    const chunks = chunkCaption(
      "Không khí bị ion hóa giãn nở đột ngột, tạo sóng xung kích lan ra thành tiếng sấm."
    );
    assert.ok(chunks.length >= 2, chunks.join(" | "));
    assert.ok(chunks.every((c) => !isCaptionChunkFragment(c)), chunks.join(" | "));
    assert.ok(chunks.some((c) => c.toLowerCase().includes("đột ngột")), chunks.join(" | "));
    assert.ok(chunks.some((c) => c.toLowerCase().includes("sóng xung kích")), chunks.join(" | "));
    assert.ok(chunks.some((c) => c.toLowerCase().includes("ion hóa")), chunks.join(" | "));
    assert.ok(!chunks.some((c) => /^(ngột|kích|hóa)\b/i.test(c)), chunks.join(" | "));

    const deduped = chunkCaption("Tiếng sấm vang lên. Tiếng sấm vang lên.");
    assert.equal(deduped.length, 1, deduped.join(" | "));

    // Cap karaoke cứng 5 từ/chunk, không vỡ từ ghép (ca dơi 9 từ do
    // greedy gộp phần còn lại + chuyển từ treo; ca π chunk 6-8 từ).
    for (const script of [
      "Hầu hết loài dơi có mắt hoạt động và nhìn được; ban đêm chúng bổ sung bằng siêu âm để định hướng trong bóng tối.",
      "Archimedes dùng đa giác đều 96 cạnh nội tiếp và ngoại tiếp đường tròn để kẹp π giữa 223/71 và 22/7.",
    ]) {
      const capped = chunkCaption(script);
      assert.ok(
        capped.every((c) => c.split(/\s+/).length <= 5),
        capped.join(" | ")
      );
      assert.ok(capped.every((c) => c.length <= 52), capped.join(" | "));
      assert.equal(
        auditVietnameseSubtitleCues(capped.map((text) => ({ text }))).passed,
        true,
        capped.join(" | ")
      );
    }
  });

  it("builder sét 90s: element trọn, nhãn sạch, stat payoff gate sau mốc payoff", () => {
    const brief = lightningBrief();
    const plan = buildDesignPlan({ brief, durationTargetSec: 90, audioMode: "voice_and_music" })!;
    assert.ok(plan);
    const v = validateDesignPlan(plan, brief);
    assert.equal(v.gate, "proceed", v.errors.join("; "));

    // Hook không lộ stat payoff; payoff chứa cặp số so sánh.
    assert.ok(!/30\.000|5\.772/.test(plan.hook.text), plan.hook.text);
    assert.ok(plan.payoff.text.includes("30.000 K"), plan.payoff.text);
    assert.ok(plan.payoff.text.includes("5.772 K"), plan.payoff.text);

    // Milestone/overlay/anchorBadge/payoffEarly chỉ hiện stat từ mốc payoff.
    assert.ok(plan.milestones!.length >= 2);
    assert.ok(
      plan.milestones!.every((m) => m.atSec >= plan.payoff.atSec),
      JSON.stringify(plan.milestones)
    );
    assert.ok(plan.overlayCues.every((c) => c.fromSec >= plan.payoff.atSec),
      JSON.stringify(plan.overlayCues));
    assert.ok(plan.anchorBadge);
    assert.ok((plan.anchorBadge!.startSec ?? -1) >= plan.payoff.atSec);
    assert.equal(plan.anchorBadge!.placeholderText, "?");
    assert.ok(plan.payoffEarly!.atSec >= plan.payoff.atSec);

    const eventLabels: string[] = [];
    const mechanismKeys = new Map<string, number>();
    for (const scene of plan.scenes) {
      const mech = scene.visual.mechanism!;
      assert.ok(mech.elements.every((e) => !isMechanismElementFragment(e)),
        `scene ${scene.sceneIndex}: ${mech.elements.join(", ")}`);
      const key = `${mech.primitive}|${mech.elements.join(",")}|${mech.process}`;
      mechanismKeys.set(key, (mechanismKeys.get(key) ?? 0) + 1);

      const displayTexts = [
        ...scene.visual.labels,
        ...scene.visual.onScreenText,
        ...(scene.visual.events ?? []).map((e) => e.label),
        ...(scene.visual.textAnchors ?? []).map((a) => a.text),
        ...scene.captionCues.map((c) => c.text),
      ];
      for (const text of displayTexts) {
        assert.ok(!isRawVariableLabel(text), `scene ${scene.sceneIndex}: ${text}`);
        assert.ok(!hasNonViNumberFormat(text), `scene ${scene.sceneIndex}: ${text}`);
      }
      // Trước mốc payoff: nhãn/stat/bar/event/anchor ẩn số payoff (dấu hỏi).
      if (scene.startSec < plan.payoff.atSec) {
        const statTexts = [
          ...scene.visual.labels,
          ...scene.visual.onScreenText,
          ...(scene.visual.events ?? []).map((e) => e.label),
          ...(scene.visual.textAnchors ?? []).map((a) => a.text),
        ];
        assert.ok(
          statTexts.every((t) => !/30\.000|5\.772/.test(t)),
          `scene ${scene.sceneIndex}: ${statTexts.join(" | ")}`
        );
      }
      for (const ev of scene.visual.events ?? []) {
        assert.ok(!isStepLabelFragment(ev.label), `scene ${scene.sceneIndex}: ${ev.label}`);
        eventLabels.push(ev.label.toLowerCase());
      }
      const captionTexts = scene.captionCues.map((c) => c.text);
      assert.ok(captionTexts.every((c) => !isCaptionChunkFragment(c)),
        `scene ${scene.sceneIndex}: ${captionTexts.join(" | ")}`);
      for (let i = 1; i < captionTexts.length; i++) {
        assert.notEqual(captionTexts[i]!.toLowerCase(), captionTexts[i - 1]!.toLowerCase());
      }
    }
    // Dedupe nhãn bước toàn plan; mechanism không giống hệt >=3 scene.
    assert.equal(new Set(eventLabels).size, eventLabels.length, eventLabels.join(" | "));
    assert.ok(Math.max(...mechanismKeys.values()) <= 2,
      [...mechanismKeys.values()].join(","));
    // Sau mốc payoff stat hiện đúng định dạng vi-VN.
    const payoffScene = plan.scenes.find((s) => s.startSec >= plan.payoff.atSec)!;
    assert.ok(payoffScene.visual.labels.some((l) => l.includes("30.000 K")),
      payoffScene.visual.labels.join(" | "));
    assert.ok(payoffScene.visual.labels.some((l) => l.includes("5.772 K")),
      payoffScene.visual.labels.join(" | "));
  });

  it("validator chặn plan mô phỏng bệnh job sét bằng mã rõ", () => {
    const brief = lightningBrief();
    const good = buildDesignPlan({ brief, durationTargetSec: 90, audioMode: "voice_and_music" })!;
    const bad = structuredClone(good);

    bad.scenes[0]!.visual.mechanism = {
      primitive: "process_flow",
      claimId: bad.scenes[0]!.claimIds[0]!,
      elements: ["trời", "đốt", "trực giác", "dòng cực", "trời nhìn", "nhưng kênh plasma sét", "đạt nhiệt"],
      process: "trời trong quá khi",
    };
    bad.scenes[0]!.visual.textAnchors = [{
      text: "t_sét 30000,000 K",
      element: "trời",
      mechanism: "trời trong quá khi",
      claimId: bad.scenes[0]!.claimIds[0]!,
    }];
    bad.scenes[1]!.visual.labels = ["t_sét 30000,000 K", "KEY: T_sét 5,772 K", "ΔT"];
    bad.scenes[1]!.visual.events = [
      { atSec: 0.2, kind: "reveal", label: "quang cầu trong quá trình" },
      { atSec: 1.6, kind: "label", label: "trời trong quá khi" },
    ];
    bad.scenes[2]!.visual.events = [
      { atSec: 0.2, kind: "reveal", label: "quang cầu trong quá trình" },
    ];
    const captionScene = bad.scenes[3]!;
    captionScene.captionCues = [
      { startSec: captionScene.startSec, endSec: captionScene.startSec + 1, text: "Ngột tạo sóng xung" },
      { startSec: captionScene.startSec + 1, endSec: captionScene.startSec + 2, text: "Kích đó là tiếng sấm" },
      { startSec: captionScene.startSec + 2, endSec: captionScene.startSec + 3, text: "Kích đó là tiếng sấm" },
    ];
    // Mechanism giống hệt 3 scene.
    for (const idx of [4, 5, 6]) {
      bad.scenes[idx]!.visual.mechanism = {
        primitive: "process_flow",
        claimId: bad.scenes[idx]!.claimIds[0]!,
        elements: ["kênh plasma sét", "quang cầu Mặt Trời"],
        process: "kênh plasma sét nóng hơn quang cầu Mặt Trời",
      };
      bad.scenes[idx]!.visual.textAnchors = [{
        text: "kênh plasma sét nóng hơn quang cầu Mặt Trời",
        element: "kênh plasma sét",
        mechanism: "kênh plasma sét nóng hơn quang cầu Mặt Trời",
        claimId: bad.scenes[idx]!.claimIds[0]!,
      }];
    }
    // Stat payoff lộ frame đầu qua mọi đường.
    bad.overlayCues = [{
      fromSec: 0, toSec: 2, role: "milestone",
      text: "Kênh plasma sét 30.000 K",
    }];
    bad.milestones = [{
      text: "Quang cầu Mặt Trời 5.772 K",
      claimId: bad.payoff.claimId, atSec: 0, durationSec: 2,
    }];
    bad.anchorBadge = {
      text: "Kênh plasma sét 30.000 K",
      claimId: bad.payoff.claimId, zone: "upper_right",
    };
    bad.payoffEarly = { text: bad.payoff.text, claimId: bad.payoff.claimId, atSec: 0 };

    const v = validateDesignPlan(bad, brief);
    assert.equal(v.gate, "blocked");
    const joined = v.errors.join("\n");
    for (const code of [
      "MECHANISM_ELEMENT_FRAGMENT",
      "RAW_VARIABLE_LABEL",
      "NUMBER_FORMAT_NOT_VI",
      "CAPTION_CHUNK_FRAGMENT",
      "CAPTION_CHUNK_REPEATED",
      "STEP_LABEL_FRAGMENT",
      "STEP_LABEL_REPEATED",
      "MECHANISM_REPEATED",
      "PAYOFF_STAT_LEAK",
    ]) {
      assert.ok(joined.includes(code), `${code} missing in:\n${joined}`);
    }
  });
});
