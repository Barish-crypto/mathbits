import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDesignPlan,
  validateDesignPlan,
  deriveSceneMechanism,
  chunkCaption,
  isGenericFragmentLabel,
  isGenericMechanismLabel,
  isNonPhysicalMechanismElement,
  labeledNumbers,
} from "./designPlan.js";
import {
  deriveSceneGraph,
  validateSceneGraph,
  isGenericGraphLabel,
} from "./sceneGraph.js";
import { buildTopicBrief } from "./topicBrief.js";
import {
  splitKaraokeCaptionChunks,
  auditCaptionCueFragments,
} from "../m89/videoLocalization.js";
import type { M810SemanticTruth } from "../m810/types.js";
import type { M811ResearchRecord, M811TopicSelectionRecord } from "./types.js";

const TOPIC = "Vì sao trạm ISS không rơi xuống Trái Đất?";
const FACTS = [
  "Trạm ISS bay quanh Trái Đất ở độ cao khoảng 400 km với vận tốc ngang khoảng 7,66 km/s, nên luôn rơi tự do quanh Trái Đất mà không chạm mặt đất.",
  "Lực hấp dẫn của Trái Đất kéo trạm ISS xuống, nhưng vận tốc ngang đủ lớn khiến mặt đất cong đi xa dần bên dưới trạm.",
  "Ở độ cao 400 km vẫn còn lực hấp dẫn mạnh, khoảng 90% trọng lực ở mặt đất, nên phi hành gia lơ lửng vì đang rơi tự do cùng trạm ISS.",
  "Quỹ đạo của trạm ISS khép kín quanh Trái Đất, trạm hoàn thành một vòng quỹ đạo trong khoảng 93 phút.",
];

function issBrief() {
  const selection: M811TopicSelectionRecord = {
    selectedTopic: TOPIC,
    normalizedTopic: TOPIC,
    domain: "physics",
    language: "vi",
    sourcePriorityUsed: "USER_TOPIC_QUEUE",
    configuredBrandId: "mathbits",
    configuredNicheId: null,
    rationale: "iss fixture",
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
    learningObjectives: [
      "Hiểu vì sao trạm ISS rơi tự do quanh Trái Đất mà không chạm mặt đất",
    ],
    relevantAlgorithms: [],
    relevantScientificModels: [],
    expectedVisualRepresentations: [],
    excludedConcepts: [],
    recommendedMode: "2D",
    confidence: 0.5,
    evidenceSource: "iss-fixture",
  };
  const research: M811ResearchRecord = {
    topic: TOPIC,
    domain: "physics",
    establishedFacts: FACTS,
    modelAssumptions: [],
    uncertainties: [],
    sourceProvenance: [
      { sourceId: "src_iss", kind: "canonical_semantic_model", label: "fixture", consulted: true },
    ],
    domainVerificationChecks: [
      { checkId: "iss_check", domain: "physics", statement: "fixture", passed: true, basis: "fixture" },
    ],
    fabricatedCitations: false,
    completedAt: new Date().toISOString(),
  };
  return {
    brief: buildTopicBrief({
      jobId: "job_iss_orbit",
      selection,
      research,
      semanticTruth: semantic,
      p1Semantic: null,
      p1SemanticValid: false,
      language: "vi",
    }),
    semantic,
  };
}

describe("Làn B: tầng plan/text họ quỹ đạo ISS", () => {
  it("cấm element/label generic vật thể và mảnh ghép X lực/dẫn Y", () => {
    for (const bad of [
      "vật thể",
      "vật thể trên quỹ đạo quay",
      "trạm ISS lực",
      "dẫn Trái Đất",
      "tốc quỹ đạo",
      "tốc ngang",
      "phi hành",
      "lực hấp",
    ]) {
      assert.equal(isGenericFragmentLabel(bad), true, bad);
      assert.equal(isGenericMechanismLabel(bad), true, bad);
      assert.equal(isNonPhysicalMechanismElement(bad), true, bad);
      assert.equal(isGenericGraphLabel(bad), true, bad);
    }
    for (const good of [
      "trạm ISS",
      "Trái Đất",
      "quỹ đạo",
      "vận tốc ngang",
      "lực hấp dẫn",
      "trọng lực",
      "tốc độ quỹ đạo",
      "độ cao quỹ đạo",
      "dẫn nhiệt",
    ]) {
      assert.equal(isGenericFragmentLabel(good), false, good);
      assert.equal(isNonPhysicalMechanismElement(good), false, good);
    }
  });

  it("họ orbit sinh element thật + primitive orbit_mechanism + graph orbit", () => {
    for (let sceneIndex = 0; sceneIndex < 8; sceneIndex++) {
      const mech = deriveSceneMechanism({
        claimText: FACTS[sceneIndex % FACTS.length]!,
        objective: "Cơ chế nhân quả: trạm ISS quanh Trái Đất",
        grammar: "force_motion",
        claimId: "claim_1",
        boardLines: [],
        sceneIndex,
      });
      assert.equal(mech.primitive, "orbit_mechanism", mech.process);
      assert.ok(mech.elements.includes("trạm ISS"), mech.elements.join(","));
      assert.ok(mech.elements.includes("Trái Đất"), mech.elements.join(","));
      assert.ok(mech.elements.includes("quỹ đạo"), mech.elements.join(","));
      assert.ok(
        mech.elements.every((e) => !isNonPhysicalMechanismElement(e)),
        mech.elements.join(",")
      );
      const graph = mech.graph!;
      assert.ok(graph.nodes.some((n) => n.kind === "orbit"));
      assert.ok(graph.nodes.some((n) => n.role === "orbit_center"));
      assert.ok(graph.nodes.some((n) => n.role === "tangential_velocity"));
      assert.ok(graph.nodes.some((n) => n.role === "gravity_pull"));
      assert.ok(
        graph.nodes.every((n) => !isGenericGraphLabel(n.label)),
        graph.nodes.map((n) => n.label).join(" | ")
      );
      assert.deepEqual(
        validateSceneGraph(graph, mech.elements, {
          claimText: FACTS[sceneIndex % FACTS.length]!,
          objective: "trạm ISS quanh Trái Đất",
          process: mech.process,
        }),
        []
      );
    }
    // Graph khai tay nhãn generic bị validator chặn.
    const bad = deriveSceneGraph({
      claimText: FACTS[0]!,
      objective: "quỹ đạo trạm ISS",
      mechanism: {
        primitive: "orbit_mechanism",
        elements: ["vật thể", "dẫn Trái Đất"],
        process: "vật thể quay quanh Trái Đất",
      },
      sceneIndex: 0,
    });
    assert.ok(
      bad.nodes.every((n) => !/vật thể|dẫn Trái Đất/.test(n.label)),
      bad.nodes.map((n) => n.label).join(" | ")
    );
  });

  it("stat pill neo đối tượng thật: vận tốc ngang 7,66 km/s, độ cao 400 km", () => {
    const labels = labeledNumbers(FACTS[0]!);
    assert.ok(labels.includes("Vận tốc ngang 7,66 km/s"), labels.join(" | "));
    assert.ok(labels.includes("Độ cao 400 km"), labels.join(" | "));
  });

  it("caption bỏ tiền tố số thứ tự và chunk trọn nghĩa", () => {
    const chunks = chunkCaption(
      "1. Trạm ISS bay quanh Trái Đất ở độ cao khoảng 400 km với vận tốc ngang khoảng 7,66 km/s."
    );
    assert.ok(chunks.every((c) => !/^\d+[.)]\s/.test(c)), chunks.join(" | "));
    assert.ok(
      chunks.some((c) => c.includes("7,66 km/s")),
      chunks.join(" | ")
    );
    assert.ok(
      !chunks.some((c) => /^7,66/.test(c)),
      `số tách khỏi cụm: ${chunks.join(" | ")}`
    );
    const karaoke = splitKaraokeCaptionChunks(
      "1. Lực hấp dẫn kéo trạm ISS xuống nhưng vận tốc ngang giữ trạm trên quỹ đạo quanh Trái Đất."
    );
    assert.ok(karaoke.every((c) => !/^\d+[.)]\s/.test(c)), karaoke.join(" | "));
    assert.ok(
      auditCaptionCueFragments([{ text: "1. Trạm ISS bay" }]).length > 0
    );
  });

  it("plan ISS: headline <=7 từ, cover trọn, pill theo scene, chữ có trần", () => {
    const { brief, semantic } = issBrief();
    for (const formatOverride of [undefined, "C_explainer_voice"] as const) {
      const plan = buildDesignPlan({
        brief,
        semanticTruth: semantic,
        durationTargetSec: 60,
        ...(formatOverride ? { formatOverride } : {}),
      });
      assert.ok(plan);
      const v = validateDesignPlan(plan!, brief);
      assert.equal(v.gate, "proceed", v.errors.join("; "));
      assert.equal(plan!.cover.title, "Trạm ISS quanh Trái Đất");
      assert.ok(!/ở độ$|với vận$/.test(plan!.cover.subtitle ?? ""), plan!.cover.subtitle ?? "");
      assert.ok(plan!.payoff.text.includes("400 km"), plan!.payoff.text);
      assert.ok(plan!.payoff.text.includes("7,66 km/s"), plan!.payoff.text);
      for (const scene of plan!.scenes) {
        const headline = scene.objective.includes(": ")
          ? scene.objective.slice(scene.objective.indexOf(": ") + 2)
          : scene.objective;
        if (scene.objective.includes(": ")) {
          assert.ok(
            headline.split(/\s+/).length <= 7,
            `scene ${scene.sceneIndex} headline "${headline}"`
          );
        }
        assert.equal(scene.visual.mechanism?.primitive, "orbit_mechanism");
        assert.ok(
          scene.visual.mechanism!.elements.every(
            (e) => !isNonPhysicalMechanismElement(e)
          ),
          scene.visual.mechanism!.elements.join(",")
        );
        assert.ok(scene.visual.labels.length <= 2);
        for (const pill of scene.visual.statPills ?? []) {
          assert.equal(pill.relevant, true);
          const mentioned =
            `${scene.narration ?? ""} ${scene.objective}`.includes(
              pill.text.match(/\d[\d.,]*/)?.[0] ?? ""
            );
          assert.ok(
            mentioned || pill.reason === "payoff",
            `scene ${scene.sceneIndex} pill "${pill.text}" không được nhắc`
          );
        }
        assert.ok(
          scene.captionCues.every((c) => !/^\d+[.)]\s/.test(c.text)),
          scene.captionCues.map((c) => c.text).join(" | ")
        );
        assert.ok(
          (scene.visual.events ?? []).every(
            (e) => e.label.split(/\s+/).length <= 10
          ),
          (scene.visual.events ?? []).map((e) => e.label).join(" | ")
        );
      }
      // Pill không lặp mọi scene: chỉ scene payoff/nhắc số mới có label.
      const scenesWithPills = plan!.scenes.filter(
        (s) => s.visual.labels.length > 0
      ).length;
      assert.ok(
        scenesWithPills < plan!.scenes.length,
        `pill lặp ${scenesWithPills}/${plan!.scenes.length} scene`
      );
      if (plan!.anchorBadge) {
        assert.ok(
          (plan!.anchorBadge.relevantSceneIndexes ?? []).length <
            plan!.scenes.length,
          "anchorBadge phải gắn cờ scene liên quan"
        );
      }
    }
  });

  it("validator chặn plan mô phỏng bệnh ISS", () => {
    const { brief, semantic } = issBrief();
    const plan = buildDesignPlan({ brief, semanticTruth: semantic, durationTargetSec: 60 })!;
    const sick = structuredClone(plan);
    sick.cover.title = "Tốc quỹ đạo";
    sick.scenes[1]!.objective =
      "Hiểu lầm thường gặp: Trạm ISS bay quanh Trái Đất ở độ cao khoảng bốn trăm";
    sick.scenes[1]!.visual.mechanism!.elements = ["vật thể", "dẫn Trái Đất"];
    sick.scenes[1]!.captionCues = [
      { startSec: sick.scenes[1]!.startSec, endSec: sick.scenes[1]!.startSec + 2, text: "1. Trạm ISS bay" },
    ];
    sick.scenes[1]!.visual.labels = ["A 1 km", "B 2 km", "C 3 km"];
    const v = validateDesignPlan(sick, brief);
    assert.equal(v.gate, "blocked");
    for (const code of [
      "COVER_TITLE_FRAGMENT",
      "HEADLINE_TOO_LONG",
      "CAPTION_ENUMERATION_PREFIX",
      "ON_SCREEN_TEXT_OVERLOAD",
    ]) {
      assert.ok(v.errors.some((e) => e.includes(code)), `${code}: ${v.errors.join("; ")}`);
    }
    assert.ok(
      v.errors.some((e) => /vật thể|dẫn Trái Đất/.test(e)),
      v.errors.join("; ")
    );
  });
});
