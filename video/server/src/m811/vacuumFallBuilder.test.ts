/**
 * Vòng đẹp Vacuum, làn B builder/plan: fixture đúng TopicBrief của job
 * m811_job_1797642402883_5c2c94 (payoff fragment "Đặt câu hỏi ngược trực
 * giác đời thường khi loại bỏ hoàn toàn lực." không trả lời hook, element
 * generic "nội dung của chủ đề/câu hỏi ngược/einstein nâng/cả hai",
 * caption chunk vỡ nghĩa). Builder họ vacuum-fall/free-fall phải sinh
 * payoff mệnh đề trả lời hook, element thật, primitive vacuum_fall,
 * headline một ý ngắn, caption trọn cụm nghĩa, cover trọn nghĩa và
 * validator proceed.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDesignPlan,
  chunkCaption,
  deriveSceneMechanism,
  isNonPhysicalMechanismElement,
  isPayoffProposition,
  payoffPropositionIssues,
  sceneGraphSignature,
  validateDesignPlan,
} from "./designPlan.js";
import {
  isGenericGraphLabel,
  isVacuumFallRelevant,
  validateSceneGraph,
  VACUUM_FALL_ROLES,
} from "./sceneGraph.js";
import {
  auditCaptionCueFragments,
  auditVietnameseSubtitleCues,
  splitKaraokeCaptionChunks,
} from "../m89/videoLocalization.js";

const CLAIMS = [
  "F = m·g = m·a  =>  a = g = 9.81 m/s² (Khối lượng m tự triệt tiêu!).",
  "Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí. (Trực giác hằng ngày: vật nặng hơn luôn rơi nhanh hơn vật nhẹ; Lý do trên Trái Đất: không khí đẩy ngược lên lông vũ rất mạnh).",
  "Trong định luật II Newton, khối lượng m xuất hiện ở cả hai vế nên bị triệt tiêu hoàn toàn. (Phương trình chuyển động: m · a = m · g => a = g = 9.81 m/s²; Vật nặng hơn bị hút mạnh hơn 1000 lần nhưng cũng khó đẩy hơn 1000 lần).",
  "Phi hành gia David Scott (Apollo 15) đã thả búa và lông chim ưng ngay trên Mặt Trăng. (Galileo phát hiện từ thế kỷ 17, Einstein nâng thành Tương đương; Mặt Trăng không có không khí nên không tồn tại lực cản khí động).",
];

function vacuumBrief(): any {
  return {
    schemaVersion: "topic-brief.v1",
    jobId: "m811_job_1797642402883_5c2c94",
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
    createdAt: "2026-12-19T01:06:43.102Z",
  };
}

const GENERIC_ELEMENTS = [
  "nội dung của chủ đề",
  "câu hỏi ngược",
  "einstein nâng",
  "cả hai",
  "tương đương",
];

describe("vacuum-fall builder (làn B)", () => {
  it("payoff mệnh đề a = g qua cổng proposition, fragment cũ bị chặn", () => {
    const payoff =
      "Trong chân không, lông vũ và búa chạm đất cùng lúc vì a = g, khối lượng tự triệt tiêu.";
    assert.deepEqual(payoffPropositionIssues(payoff, CLAIMS[0]), []);
    assert.ok(isPayoffProposition(payoff, CLAIMS[0]));
    assert.ok(
      payoffPropositionIssues(
        "Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực.",
        CLAIMS[0]
      ).length > 0,
      "payoff fragment của job bệnh phải bị chặn"
    );
    for (const generic of GENERIC_ELEMENTS) {
      assert.ok(isNonPhysicalMechanismElement(generic), generic);
      assert.ok(isGenericGraphLabel(generic), generic);
    }
  });

  it("họ vacuum-fall: primitive vacuum_fall + element thật + graph vai riêng", () => {
    for (let sceneIndex = 0; sceneIndex < 8; sceneIndex++) {
      const claimText = CLAIMS[sceneIndex % CLAIMS.length]!;
      const mech = deriveSceneMechanism({
        claimText,
        objective: "Cơ chế nhân quả: không khí cản lông vũ",
        grammar: "comparison",
        claimId: `claim_${(sceneIndex % CLAIMS.length) + 1}`,
        boardLines: [],
        sceneIndex,
      });
      assert.equal(mech.primitive, "vacuum_fall", mech.process);
      assert.ok(mech.elements.includes("lông vũ"), mech.elements.join(","));
      assert.ok(
        mech.elements.some((e) => ["búa", "bi sắt"].includes(e)),
        mech.elements.join(",")
      );
      assert.ok(
        mech.elements.every((e) => !GENERIC_ELEMENTS.includes(e.toLowerCase())),
        mech.elements.join(",")
      );
      assert.ok(
        mech.elements.every((e) => !isNonPhysicalMechanismElement(e)),
        mech.elements.join(",")
      );
      const graph = mech.graph!;
      assert.ok(
        graph.nodes.some((n) =>
          (VACUUM_FALL_ROLES as readonly string[]).includes(n.role ?? "")
        ),
        graph.nodes.map((n) => `${n.kind}/${n.role}:${n.label}`).join(" | ")
      );
      assert.ok(
        graph.nodes.every((n) => !isGenericGraphLabel(n.label)),
        graph.nodes.map((n) => n.label).join(" | ")
      );
      assert.deepEqual(
        validateSceneGraph(graph, mech.elements, {
          claimText,
          objective: "không khí cản lông vũ",
          process: mech.process,
        }),
        []
      );
    }
    assert.ok(isVacuumFallRelevant("long vu va bua trong chan khong cham dat cung luc"));
    assert.ok(!isVacuumFallRelevant("tram iss bay quanh trai dat tren quy dao"));
  });

  it("caption chunk trọn cụm nghĩa, không tách số+đơn vị", () => {
    const payoffChunks = chunkCaption(
      "Trong chân không, lông vũ và búa chạm đất cùng lúc vì khối lượng tự triệt tiêu."
    );
    assert.ok(
      payoffChunks.every((c) => !/^(vũ|sắt|đất|lúc|tiêu)\b/i.test(c)),
      payoffChunks.join(" | ")
    );
    assert.ok(
      !payoffChunks.some((c) => /(lông|bi|chân|chạm|cùng|triệt)$/i.test(c.trim())),
      payoffChunks.join(" | ")
    );
    const statChunks = chunkCaption(
      "Gia tốc trọng trường bằng 9,81 m/s² cho cả lông vũ và búa trong chân không."
    );
    assert.ok(
      statChunks.some((c) => c.includes("9,81 m/s²")),
      statChunks.join(" | ")
    );
    assert.ok(
      !statChunks.some((c) => /^m\/s/.test(c.trim())),
      statChunks.join(" | ")
    );
    const karaoke = splitKaraokeCaptionChunks(
      "Trong chân không lông vũ và búa chạm đất cùng lúc với gia tốc 9,81 m/s² vì khối lượng tự triệt tiêu hoàn toàn."
    );
    assert.ok(karaoke.some((c) => c.includes("9,81 m/s²")), karaoke.join(" | "));
    assert.deepEqual(
      auditVietnameseSubtitleCues(karaoke.map((text) => ({ text }))).splitPairs,
      [],
      karaoke.join(" | ")
    );
    assert.deepEqual(
      auditCaptionCueFragments(karaoke.map((text) => ({ text }))),
      [],
      karaoke.join(" | ")
    );
  });

  it("fixture Vacuum: validator proceed, payoff/element/headline/cover trọn nghĩa", () => {
    const brief = vacuumBrief();
    for (const formatOverride of ["B_hook_board", "C_explainer_voice"] as const) {
      const plan = buildDesignPlan({
        brief,
        durationTargetSec: 42,
        formatOverride,
        scriptHook: "Búa hay lông rơi trước?",
      } as any);
      assert.ok(plan, formatOverride);
      const v = validateDesignPlan(plan!, brief);
      assert.equal(v.gate, "proceed", `${formatOverride}: ${v.errors.join("; ")}`);
      assert.equal(plan!.hook.text, "Búa hay lông rơi trước?");
      assert.equal(
        plan!.payoff.text,
        "Trong chân không, lông vũ và búa chạm đất cùng lúc vì a = g, khối lượng tự triệt tiêu."
      );
      assert.equal(plan!.payoffEarly?.text, plan!.payoff.text);
      assert.ok(
        !/đặt câu hỏi ngược|trực giác đời/.test(
          `${plan!.payoff.text} ${plan!.cover.title} ${plan!.cover.subtitle ?? ""} ${plan!.captionPost.text}`.toLowerCase()
        ),
        `${plan!.cover.title} / ${plan!.cover.subtitle} / ${plan!.captionPost.text}`
      );
      // Cover/caption/hashtag qua buildPostPackage một điểm nối (làn 10):
      // title ≤5 từ trọn nghĩa, hero pictogram feather+hammer, caption
      // không lặp tiêu đề/không placeholder/số vi-VN, hashtag 3-5 Việt.
      assert.ok(plan!.cover.title.split(/\s+/).length <= 5, plan!.cover.title);
      assert.ok(/chân không|lông vũ|búa|bi sắt/i.test(plan!.cover.title), plan!.cover.title);
      assert.equal(plan!.cover.subtitle, "Lông vũ và búa trong chân không");
      const heroIcons = (plan!.cover.hero?.pictograms ?? []).map((p: any) => p.icon);
      assert.ok(heroIcons.includes("feather") && heroIcons.includes("hammer"),
        heroIcons.join(","));
      assert.equal(plan!.cover.hero?.textOnly, false);
      assert.equal(plan!.cover.hero?.hookText, "Búa hay lông rơi trước?");
      assert.ok(!plan!.captionPost.text.toLowerCase().startsWith(plan!.cover.title.toLowerCase()),
        plan!.captionPost.text);
      assert.ok(!/9\.81|placeholder|M811_|chưa gắn/i.test(plan!.captionPost.text),
        plan!.captionPost.text);
      assert.ok(plan!.captionPost.hashtags.length >= 3 && plan!.captionPost.hashtags.length <= 5,
        plan!.captionPost.hashtags.join(" "));
      assert.ok(!plan!.captionPost.hashtags.some((h: string) =>
        ["#physics", "#science", "#stem", "#quiz"].includes(h.toLowerCase())),
        plan!.captionPost.hashtags.join(" "));
      assert.ok(
        !(plan!.milestones ?? []).some((m) => /1\.000 lần/.test(m.text)),
        (plan!.milestones ?? []).map((m) => m.text).join(" | ")
      );
      for (const scene of plan!.scenes) {
        const mech = scene.visual.mechanism!;
        assert.equal(
          mech.primitive,
          "vacuum_fall",
          `scene ${scene.sceneIndex}: ${mech.primitive} ${mech.process}`
        );
        assert.ok(
          mech.elements.every((e) => !GENERIC_ELEMENTS.includes(e.toLowerCase())),
          `scene ${scene.sceneIndex}: ${mech.elements.join(",")}`
        );
        assert.ok(
          mech.elements.every((e) => !isNonPhysicalMechanismElement(e)),
          `scene ${scene.sceneIndex}: ${mech.elements.join(",")}`
        );
        assert.ok(
          (mech.graph?.nodes ?? []).every(
            (n) => !GENERIC_ELEMENTS.includes(n.label.toLowerCase()) &&
              !isGenericGraphLabel(n.label)
          ),
          `scene ${scene.sceneIndex}: ${(mech.graph?.nodes ?? []).map((n) => n.label).join(" | ")}`
        );
        const headline = scene.objective.includes(": ")
          ? scene.objective.slice(scene.objective.indexOf(": ") + 2)
          : scene.objective;
        assert.ok(
          headline.split(/\s+/).length <= 7 ||
            scene.sceneIndex === plan!.scenes.length - 1,
          `scene ${scene.sceneIndex} headline "${headline}"`
        );
        assert.ok(
          !/(trực giác đời|hoàn toàn lực|đã thả|bị hút mạnh)$/i.test(headline.trim()),
          `scene ${scene.sceneIndex} headline cụt "${headline}"`
        );
        const cues = scene.captionCues.map((c) => c.text);
        assert.ok(
          cues.every((c) => !/^(vũ|sắt|đất|lúc|tiêu|m\/s)/i.test(c.trim())),
          `scene ${scene.sceneIndex} captions=${cues.join(" | ")}`
        );
        assert.ok(
          cues.every((c) => !/(lông|bi|chân|chạm|cùng|triệt|9,81)$/i.test(c.trim())),
          `scene ${scene.sceneIndex} captions=${cues.join(" | ")}`
        );
        assert.deepEqual(
          auditVietnameseSubtitleCues(scene.captionCues).splitPairs,
          [],
          `scene ${scene.sceneIndex} captions=${cues.join(" | ")}`
        );
      }
      const allElements = plan!.scenes.flatMap((s) => s.visual.mechanism!.elements);
      for (const real of ["lông vũ", "búa", "không khí", "mặt đất Mặt Trăng"]) {
        assert.ok(allElements.includes(real), `thiếu element ${real}: ${allElements.join(",")}`);
      }
    }
  });

  it("plan ghim Vacuum 90s: cap myth đơn giản có thoại 35-45s/8 scene, không VISUAL_REPEATED/SCENE_REPEATED", () => {
    const brief = vacuumBrief();
    const plan = buildDesignPlan({
      brief,
      durationTargetSec: 90,
      formatOverride: "C_explainer_voice",
      scriptHook: "Búa hay lông rơi trước?",
    } as any)!;
    assert.ok(plan.durationTargetSec >= 35 && plan.durationTargetSec <= 45,
      `duration=${plan.durationTargetSec}`);
    assert.equal(plan.scenes.length, 8);
    const v = validateDesignPlan(plan, brief);
    assert.equal(v.gate, "proceed", v.errors.join("; "));
    assert.ok(!v.errors.some((e) => /VISUAL_REPEATED|SCENE_REPEATED/.test(e)));
    const narrations = plan.scenes.map((sc) => sc.narration).filter(Boolean);
    assert.equal(new Set(narrations).size, narrations.length, narrations.join(" | "));
    const sigCounts = new Map<string, number>();
    for (const sc of plan.scenes) {
      const sig = sceneGraphSignature(sc.visual.mechanism!.graph!);
      sigCounts.set(sig, (sigCounts.get(sig) ?? 0) + 1);
    }
    assert.ok(Math.max(...sigCounts.values()) < 3,
      [...sigCounts.values()].join(","));
    const processes = new Set(plan.scenes.map((sc) => sc.visual.mechanism!.process));
    assert.ok(processes.size >= 8, [...processes].join(" | "));
  });

  it("v3 làn A: narration câu ngắn <=8 từ một cue, không 'cùng lúc' trước payoff, objective cuối không A/B trần", () => {
    const plan = buildDesignPlan({
      brief: vacuumBrief(),
      durationTargetSec: 90,
      formatOverride: "C_explainer_voice",
      scriptHook: "Búa hay lông rơi trước?",
    } as any)!;
    const payoffIdx = plan.scenes.length - 3;
    for (const scene of plan.scenes) {
      for (const sentence of (scene.narration ?? "").split(/(?<=[.!?])\s+/).filter(Boolean)) {
        assert.ok(sentence.split(/\s+/).length <= 8,
          `scene ${scene.sceneIndex} narration >8 từ: ${sentence}`);
      }
      // Re-chunk narration phải khớp caption đáy: mỗi câu trọn một cue.
      assert.deepEqual(scene.captionCues.map((c) => c.text),
        chunkCaption(scene.narration ?? ""),
        `scene ${scene.sceneIndex} caption lệch re-chunk`);
    }
    for (const scene of plan.scenes.slice(0, payoffIdx)) {
      const shown = [scene.objective, scene.narration ?? "",
        ...scene.captionCues.map((c) => c.text)].join(" | ");
      assert.ok(!/cùng lúc/i.test(shown),
        `scene ${scene.sceneIndex} lộ 'cùng lúc' trước payoff: ${shown}`);
    }
    assert.match(plan.scenes[payoffIdx]!.narration ?? "", /chạm đất cùng lúc/);
    const last = plan.scenes[plan.scenes.length - 1]!;
    assert.equal(last.objective, "Bạn đoán đúng không? Comment kết quả nhé");
    assert.ok(!/\bA hay B\b/.test(last.objective), last.objective);
  });
});
