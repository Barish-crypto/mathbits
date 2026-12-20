/**
 * Vòng đẹp Vacuum, làn builder/text (job m811_job_1797648244023_ea1066):
 * caption đáy vỡ nghĩa ("15 thả cùng lúc một cây", "Với m hai chữ m
 * tự triệt tiêu"), payoff lộ/lặp từ scene thân đầu, caption copy cụt
 * "Thử thách .", SCENE_GRAPH_LABEL_UNANCHORED x3 (mặt đất không neo
 * elements), STEP_LABEL_TEMPLATE_REPEATED (lõi nhãn lặp qua tiền tố
 * pha). Builder phải sinh caption trọn cụm nghĩa, payoff chỉ ở scene
 * payoff, nhãn graph neo elements, nhãn bước distinct từng scene và
 * validator chặn cứng các dạng bệnh trên.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDesignPlan,
  chunkCaption,
  containsVacuumPayoffPhrase,
  deriveSceneMechanism,
  isCaptionChunkFragment,
  validateDesignPlan,
} from "./designPlan.js";

const CLAIMS = [
  "F = m·g = m·a  =>  a = g = 9.81 m/s² (Khối lượng m tự triệt tiêu!).",
  "Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí. (Trực giác hằng ngày: vật nặng hơn luôn rơi nhanh hơn vật nhẹ; Lý do trên Trái Đất: không khí đẩy ngược lên lông vũ rất mạnh).",
  "Trong định luật II Newton, khối lượng m xuất hiện ở cả hai vế nên bị triệt tiêu hoàn toàn. (Phương trình chuyển động: m · a = m · g => a = g = 9.81 m/s²; Vật nặng hơn bị hút mạnh hơn 1000 lần nhưng cũng khó đẩy hơn 1000 lần).",
  "Phi hành gia David Scott (Apollo 15) đã thả búa và lông chim ưng ngay trên Mặt Trăng. (Galileo phát hiện từ thế kỷ 17, Einstein nâng thành Tương đương; Mặt Trăng không có không khí nên không tồn tại lực cản khí động).",
];

function vacuumBrief(): any {
  return {
    schemaVersion: "topic-brief.v1",
    jobId: "m811_job_1797648244023_ea1066",
    rawTopic: "Vacuum Fall Feather vs Hammer Quiz",
    normalizedTopic: "Vacuum Fall Feather vs Hammer Quiz",
    language: "vi",
    intent: "quiz",
    domain: "physics",
    subdomain: "vacuum_fall_quiz",
    audience: { level: "general", assumedKnowledge: [] },
    learningObjective:
      "1. Thử thách 2 giây: Bi sắt 10 kg hay lông vũ rơi trước?: Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí.",
    coreIdea: CLAIMS[0],
    claims: CLAIMS.map((text, i) => ({
      claimId: `claim_${i + 1}`,
      text,
      kind: i % 2 === 0 ? "quantity" : "mechanism",
      verifiability: "canonical",
      evidenceRef: "research_checks:curated_stem_vacuum_fall_quiz_verified",
      confidence: 0.84,
      mustShowOnScreen: i === 0,
    })),
    misconceptions: ["Bi sắt & lông vũ trong chân không:"],
    excludedConcepts: ["bitcoin", "projectile motion"],
    ambiguities: [],
    representationCandidates: [
      { kind: "concept_explainer", feasibility: 0.6, reason: "Explainer thoại + caption" },
    ],
    coverage: {
      mode: "canonical_semantic",
      confidence: 0.82,
      downgrade: "explainer_only",
      downgradeReason:
        "Ngoài curated/thuật toán executable: chỉ làm explainer dựa trên claim canonical đã qua domain check, không khẳng định số liệu ngoài bằng chứng.",
    },
    provenance: [],
    createdAt: "2026-12-19T02:44:00.000Z",
  };
}

const fold = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
const eventCore = (label: string) =>
  fold(label)
    .replace(/^(luc bat dau|khi bien doi tiep dien|khi trang thai ro dan|o diem can bang|khi doi chieu ket qua|o trang thai cuoi|khi kiem chung lai|o moc tiep theo):\s*/, "")
    .replace(/\s*\(buoc [a-z]{2}\)$/, "")
    .trim();

function buildVacuum(cfg: Record<string, unknown>): any {
  const brief = vacuumBrief();
  const plan = buildDesignPlan({
    brief,
    scriptHook: "Búa hay lông rơi trước?",
    ...cfg,
  } as any);
  assert.ok(plan, JSON.stringify(cfg));
  return { brief, plan };
}

describe("vacuum beauty builder/text lane", () => {
  it("caption chunk trọn nghĩa: không tách Apollo 15, công thức, hai chữ m", () => {
    const apollo = chunkCaption(
      "Năm 1971, phi hành gia Apollo 15 thả cùng lúc một cây búa và lông chim ưng ngay trên Mặt Trăng không khí quyển — cả hai chạm cát cùng một tích tắc."
    );
    assert.ok(
      apollo.some((c) => c.includes("Apollo 15")),
      apollo.join(" | ")
    );
    assert.ok(
      !apollo.some((c) => isCaptionChunkFragment(c)),
      apollo.join(" | ")
    );
    assert.ok(
      !apollo.some((c) => /^15\b/.test(c.trim()) || /một cây$/.test(c.trim())),
      apollo.join(" | ")
    );
    const formula = chunkCaption(
      "Vì trọng lực F = m·g tỷ lệ với khối lượng, nhưng quán tính chống gia tốc cũng tỷ lệ với m — hai chữ m tự triệt tiêu!"
    );
    assert.ok(
      formula.some((c) => c.includes("F = m·g")),
      formula.join(" | ")
    );
    assert.ok(
      formula.some((c) => /hai chữ m tự triệt tiêu/i.test(c)),
      formula.join(" | ")
    );
    assert.ok(
      !formula.some((c) =>
        isCaptionChunkFragment(c) || /^với m\b/i.test(c.trim()) ||
        /tỷ$|tỉ$/.test(c.trim())),
      formula.join(" | ")
    );
    // Biên câu là biên cứng: hai câu không dính vào một chunk đáy.
    const twoSentences = chunkCaption(
      "Khối lượng tự triệt tiêu. Trên Mặt Trăng, búa và lông chim ưng cũng chạm đất cùng lúc."
    );
    assert.ok(
      !twoSentences.some((c) => /[.!?]\s+\S/.test(c)),
      twoSentences.join(" | ")
    );
    assert.ok(isCaptionChunkFragment("15 thả cùng lúc một cây"));
    assert.ok(isCaptionChunkFragment("Lệ với khối lượng"));
    assert.ok(isCaptionChunkFragment("= m·g tỷ lệ với khối lượng"));
    assert.ok(!isCaptionChunkFragment("9,81 m/s² cho cả hai vật"));
  });

  it("plan vacuum: payoff chỉ ở scene payoff, graph neo, nhãn bước distinct", () => {
    for (const cfg of [
      { durationTargetSec: 42, formatOverride: "B_hook_board" },
      { durationTargetSec: 42, formatOverride: "C_explainer_voice" },
      { durationTargetSec: 42, formatOverride: "B_hook_board", sceneCount: 8 },
      { durationTargetSec: 90, formatOverride: "C_explainer_voice" },
    ]) {
      const { brief, plan } = buildVacuum(cfg);
      const v = validateDesignPlan(plan, brief);
      assert.equal(v.gate, "proceed", `${JSON.stringify(cfg)}: ${v.errors.join("; ")}`);
      // Caption copy câu trọn, không cụt "Thử thách .".
      assert.ok(!/Thử thách\s*\./.test(plan.captionPost.text), plan.captionPost.text);
      // Làn B: câu thân caption trọn vị ngữ, không nhãn fragment
      // "Thử thách rơi trong chân không." (artifact d4131d).
      assert.ok(
        plan.captionPost.text.includes(
          "Lông vũ và búa thả trong chân không."
        ),
        plan.captionPost.text
      );
      const payoffScene = plan.scenes.find(
        (s: any) => plan.payoff.atSec >= s.startSec && plan.payoff.atSec < s.endSec
      );
      assert.ok(payoffScene, "có scene payoff");
      const cores = new Map<string, number>();
      for (const scene of plan.scenes) {
        const mech = scene.visual.mechanism;
        // Mọi nhãn node graph neo mechanism.elements (luật QA
        // SCENE_GRAPH_LABEL_UNANCHORED), mặt đất cũng phải neo.
        const elements = mech.elements.map(fold);
        for (const node of mech.graph?.nodes ?? []) {
          const label = fold(node.label);
          assert.ok(
            elements.some((el: string) => label.includes(el) || el.includes(label)),
            `scene ${scene.sceneIndex}: nhãn "${node.label}" không neo elements ${mech.elements.join(", ")}`
          );
        }
        for (const ev of scene.visual.events) {
          cores.set(eventCore(ev.label), (cores.get(eventCore(ev.label)) ?? 0) + 1);
        }
        // Payoff không lộ trước mốc; scene giải thích ngay sau kết
        // quả được chứa a = g/triệt tiêu nhưng không lặp chạm đất
        // cùng lúc; scene khác không mệnh đề payoff nào.
        const isExplanation =
          scene.sceneIndex === payoffScene.sceneIndex + 1 &&
          scene.sceneIndex < plan.scenes.length - 1;
        if (scene.sceneIndex === payoffScene.sceneIndex) {
          const resultTexts = [
            scene.objective, scene.narration ?? "", mech.process,
            ...scene.captionCues.map((c: any) => c.text),
          ];
          assert.ok(
            !resultTexts.some((t: string) => /a = g|tự triệt tiêu/.test(t)),
            `scene kết quả chứa a = g trước chạm đất: ${resultTexts.join(" | ")}`
          );
        }
        if (scene.sceneIndex !== payoffScene.sceneIndex) {
          const texts = [
            scene.objective,
            scene.narration ?? "",
            mech.process,
            ...scene.captionCues.map((c: any) => c.text),
            ...scene.visual.events.map((e: any) => e.label),
            ...(mech.graph?.nodes ?? []).map((n: any) => n.label),
          ];
          for (const text of texts) {
            if (isExplanation &&
                !/chạm đất cùng lúc|chạm mặt đất cùng|rơi song song|rơi cùng nhịp/i.test(text)) {
              continue;
            }
            assert.ok(
              !containsVacuumPayoffPhrase(text),
              `scene ${scene.sceneIndex} chứa mệnh đề payoff ngoài scene payoff: "${text}"`
            );
          }
        }
        for (const cue of scene.captionCues) {
          assert.ok(!isCaptionChunkFragment(cue.text), cue.text);
        }
      }
      // Không lõi nhãn bước nào lặp template (>=3) toàn plan.
      for (const [core, count] of cores) {
        assert.ok(count < 3, `lõi nhãn "${core}" lặp x${count}`);
      }
    }
  });

  it("deriveSceneMechanism stage: setup không payoff, payoff stage mới có đáp án", () => {
    const base = {
      claimText: CLAIMS[0]!,
      grammar: "comparison" as const,
      claimId: "claim_1",
      boardLines: [] as string[],
    };
    for (let stageIndex = 0; stageIndex < 10; stageIndex++) {
      const mech = deriveSceneMechanism({
        ...base, objective: "Không khí cản lông vũ", sceneIndex: stageIndex, stageIndex,
      });
      assert.equal(mech.primitive, "vacuum_fall");
      assert.ok(mech.elements.includes("mặt đất"), mech.elements.join(", "));
      assert.ok(
        !containsVacuumPayoffPhrase(mech.process),
        `stage ${stageIndex}: ${mech.process}`
      );
      for (const node of mech.graph?.nodes ?? []) {
        assert.ok(
          !containsVacuumPayoffPhrase(node.label),
          `stage ${stageIndex} node "${node.label}"`
        );
      }
    }
    const payoffMech = deriveSceneMechanism({
      ...base, objective: "Lông vũ, búa chạm đất cùng lúc", sceneIndex: 5, stageIndex: -1,
    });
    assert.ok(containsVacuumPayoffPhrase(payoffMech.process));
    // Repair không truyền stageIndex: suy từ objective.
    const repairSetup = deriveSceneMechanism({
      ...base, objective: "Cơ chế nhân quả: Không khí cản lông vũ", sceneIndex: 1,
    });
    assert.ok(!containsVacuumPayoffPhrase(repairSetup.process), repairSetup.process);
    const repairPayoff = deriveSceneMechanism({
      ...base, objective: "Lông vũ, búa chạm đất cùng lúc", sceneIndex: 5,
    });
    assert.ok(containsVacuumPayoffPhrase(repairPayoff.process));
  });

  it("validator chặn payoff lộ sớm, lõi nhãn lặp, caption copy cụt", () => {
    const { brief, plan } = buildVacuum({
      durationTargetSec: 42, formatOverride: "B_hook_board", sceneCount: 8,
    });
    const early = structuredClone(plan);
    early.scenes[1].objective = "Kiểm chứng lại: Khối lượng tự triệt tiêu";
    assert.ok(
      validateDesignPlan(early, brief).errors.some((e: string) =>
        e.startsWith("PAYOFF_REVEALED_EARLY")),
      validateDesignPlan(early, brief).errors.join("; ")
    );
    const repeated = structuredClone(plan);
    repeated.scenes[repeated.scenes.length - 1].visual.events[0].label =
      "Khối lượng tự triệt tiêu";
    assert.ok(
      validateDesignPlan(repeated, brief).errors.some((e: string) =>
        e.startsWith("PAYOFF_REPEATED_AFTER_SCENE")),
      validateDesignPlan(repeated, brief).errors.join("; ")
    );
    const template = structuredClone(plan);
    template.scenes[1].visual.events = [
      { atSec: 0.2, kind: "reveal", label: "Khối lượng ở cả hai vế" },
      { atSec: 1.5, kind: "bar", label: "Khi biến đổi tiếp diễn: khối lượng ở cả hai vế" },
      { atSec: 3, kind: "label", label: "Khi trạng thái rõ dần: khối lượng ở cả hai vế" },
      { atSec: 4.5, kind: "bar", label: "Khi đối chiếu kết quả: khối lượng ở cả hai vế" },
    ];
    assert.ok(
      validateDesignPlan(template, brief).errors.some((e: string) =>
        e.startsWith("STEP_LABEL_TEMPLATE_REPEATED")),
      validateDesignPlan(template, brief).errors.join("; ")
    );
    const truncated = structuredClone(plan);
    truncated.captionPost.text =
      "Búa hay lông rơi trước? Thử thách . Đáp án của bạn là gì? Comment nhé";
    assert.ok(
      validateDesignPlan(truncated, brief).errors.some((e: string) =>
        e.startsWith("CAPTION_COPY_TRUNCATED")),
      validateDesignPlan(truncated, brief).errors.join("; ")
    );
    const fragment = structuredClone(plan);
    fragment.scenes[1].captionCues[0].text = "15 thả cùng lúc một cây";
    assert.ok(
      validateDesignPlan(fragment, brief).errors.some((e: string) =>
        e.startsWith("CAPTION_CHUNK_FRAGMENT")),
      validateDesignPlan(fragment, brief).errors.join("; ")
    );
  });
});
