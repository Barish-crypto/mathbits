/**
 * Vacuum beauty gate (QA/audit lane, read-mostly): regression cho job
 * m811_job_1797648244023_ea1066 (42s, 8 scene, QA repair 88/100, 4 error).
 *
 * Bệnh đã audit trên artifact đó:
 * - SCENE_GRAPH_LABEL_UNANCHORED x3: node "mặt đất" ở scene 1/5/7 không
 *   nằm trong mechanism.elements của scene.
 * - STEP_LABEL_TEMPLATE_REPEATED: lõi nhãn bước lặp x3-x5 sau khi bỏ tiền
 *   tố pha ("Khi biến đổi tiếp diễn:" / "Khi trạng thái rõ dần:" /
 *   "Khi đối chiếu kết quả:").
 * - Payoff lộ sớm: payoff.atSec=32 nhưng scene 1 (2-8s) đã caption/
 *   objective/event "Khối lượng tự triệt tiêu" — lõi payoff xuất hiện
 *   ngay sau hook, QA payoff_timing vẫn PASS vì chỉ xét atSec.
 * - Caption fragment/lặp: cue "Khối lượng tự triệt tiêu" lặp scene 1+5;
 *   payoff scene 6 vỡ thành "Lông vũ, búa" + "Chạm đất cùng lúc";
 *   post_ready.txt caption cụt "Thử thách ." (captionPost trong plan
 *   vốn trọn "Thử thách rơi trong chân không.").
 * - Cover: design_plan có cover.hero (feather/iron_ball/hammer/moon,
 *   textOnly=false, hookText) nhưng cover.png render text-only — test
 *   này chỉ ghim hero ở tầng plan; renderer vẽ hero là việc làn renderer.
 *
 * Test có thể FAIL cho tới khi làn builder/renderer sửa xong; đó là chủ
 * đích regression, không nới assert để xanh giả.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildDesignPlan } from "./designPlan.js";
import { validateSceneGraph } from "./sceneGraph.js";
import { buildPostReadyText } from "./postPackage.js";
import { auditCaptionCueFragments } from "../m89/videoLocalization.js";

const CLAIMS = [
  "F = m·g = m·a  =>  a = g = 9.81 m/s² (Khối lượng m tự triệt tiêu!).",
  "Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí. (Trực giác hằng ngày: vật nặng hơn luôn rơi nhanh hơn vật nhẹ; Lý do trên Trái Đất: không khí đẩy ngược lên lông vũ rất mạnh).",
  "Trong định luật II Newton, khối lượng m xuất hiện ở cả hai vế nên bị triệt tiêu hoàn toàn. (Phương trình chuyển động: m · a = m · g => a = g = 9.81 m/s²; Vật nặng hơn bị hút mạnh hơn 1000 lần nhưng cũng khó đẩy hơn 1000 lần).",
  "Phi hành gia David Scott (Apollo 15) đã thả búa và lông chim ưng ngay trên Mặt Trăng. (Galileo phát hiện từ thế kỷ 17, Einstein nâng thành Tương đương; Mặt Trăng không có không khí nên không tồn tại lực cản khí động).",
];

function vacuumPlan(): any {
  const brief: any = {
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
    createdAt: "2026-12-19T02:44:04.199Z",
  };
  const plan = buildDesignPlan({
    brief,
    durationTargetSec: 42,
    formatOverride: "B_hook_board",
    scriptHook: "Bi sắt hay lông rơi trước?",
  } as any);
  assert.ok(plan, "buildDesignPlan phải trả plan cho fixture vacuum");
  return plan;
}

const fold = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").trim();

describe("vacuum beauty gate (job 1797648244023)", () => {
  it("không lộ payoff ở scene đầu (trước 8s), payoff.atSec sau hook", () => {
    const plan = vacuumPlan();
    assert.ok(plan.payoff.atSec > 8, `payoff.atSec=${plan.payoff.atSec}`);
    const payoffCores = ["khối lượng tự triệt tiêu", "chạm đất cùng lúc", "a = g"];
    for (const scene of plan.scenes.filter((s: any) => s.startSec < 8)) {
      const surface = fold(
        [
          scene.objective,
          ...scene.captionCues.map((c: any) => c.text),
          ...(scene.visual.events ?? []).map((e: any) => e.label),
          ...(scene.visual.textAnchors ?? []).map((a: any) => a.text),
        ].join(" | ")
      );
      for (const core of payoffCores) {
        assert.ok(
          !surface.includes(fold(core)),
          `scene ${scene.sceneIndex} (${scene.startSec}-${scene.endSec}s) lộ payoff "${core}": ${surface}`
        );
      }
    }
  });

  it("caption chunk trọn cụm: không fragment, không cue lặp nguyên văn", () => {
    const plan = vacuumPlan();
    const allCues = plan.scenes.flatMap((s: any) =>
      s.captionCues.map((c: any) => ({ scene: s.sceneIndex, text: c.text }))
    );
    assert.deepEqual(
      auditCaptionCueFragments(allCues.map((c: any) => ({ text: c.text }))),
      [],
      allCues.map((c: any) => c.text).join(" | ")
    );
    const issues: string[] = [];
    for (const cue of allCues) {
      if (/,\s*$/.test(cue.text.trim()))
        issues.push(`scene ${cue.scene} cue cụt dấu phẩy: "${cue.text}"`);
      // Cụm danh từ trần không động từ kiểu "Lông vũ, búa" là mảnh vỡ
      // của câu payoff, không phải caption trọn nghĩa.
      if (
        /^[^.!?]+,\s*[^.!?]+$/.test(cue.text.trim()) &&
        !/(rơi|chạm|cản|triệt|đoán|chọn|trước|hơn)/i.test(cue.text)
      )
        issues.push(`scene ${cue.scene} cue fragment danh từ: "${cue.text}"`);
    }
    const counts = new Map<string, number>();
    for (const cue of allCues) counts.set(fold(cue.text), (counts.get(fold(cue.text)) ?? 0) + 1);
    for (const [core, n] of counts) if (n > 1) issues.push(`caption cue lặp "${core}" x${n}`);
    // Caption đăng bài không cụt kiểu "Thử thách ." của post_ready.txt.
    if (/\s\.(?:\s|$)/.test(plan.captionPost.text))
      issues.push(`captionPost cụt: "${plan.captionPost.text}"`);
    const postReady = buildPostReadyText({
      title: plan.cover.title,
      domain: "physics",
      caption: plan.captionPost.text,
      hashtags: plan.captionPost.hashtags,
      payoffText: plan.payoff.text,
      hook: plan.hook.text,
      topic: "Vacuum Fall Feather vs Hammer Quiz",
    });
    if (/Thử thách\s*\./.test(postReady) || /\s\.(?:\s|$)/m.test(postReady))
      issues.push(`post_ready caption cụt "Thử thách .": ${postReady.split("\n").slice(0, 12).join(" / ")}`);
    assert.deepEqual(issues, [], issues.join("; "));
  });

  it("cover hero present ở tầng plan (pictogram + hookText, không text-only)", () => {
    const plan = vacuumPlan();
    assert.ok(plan.cover.title.trim(), "cover.title rỗng");
    assert.ok((plan.cover.subtitle ?? "").trim(), "cover.subtitle rỗng");
    const hero = plan.cover.hero;
    assert.ok(hero, "cover.hero thiếu — renderer không có gì để vẽ ngoài chữ");
    assert.equal(hero.textOnly, false);
    const icons = (hero.pictograms ?? []).map((p: any) => p.icon);
    assert.ok(icons.includes("feather"), `hero icons=${icons.join(",")}`);
    assert.ok(
      icons.includes("hammer") || icons.includes("iron_ball"),
      `hero icons=${icons.join(",")}`
    );
    for (const p of hero.pictograms ?? []) {
      assert.ok(p.element?.trim() && p.label?.trim(), JSON.stringify(p));
    }
    assert.equal(hero.hookText, plan.hook.text);
  });

  it("step label unique: lõi nhãn sau bỏ tiền tố pha không lặp >=3", () => {
    const plan = vacuumPlan();
    const stripPhase = (label: string) =>
      fold(label.replace(/^khi[^:]{0,40}:\s*/i, ""));
    const counts = new Map<string, number>();
    for (const scene of plan.scenes) {
      for (const e of scene.visual.events ?? []) {
        const core = stripPhase(e.label ?? "");
        if (core) counts.set(core, (counts.get(core) ?? 0) + 1);
      }
    }
    const repeated = [...counts.entries()].filter(([, n]) => n >= 3);
    assert.deepEqual(
      repeated,
      [],
      `STEP_LABEL_TEMPLATE_REPEATED: ${repeated.map(([c, n]) => `"${c}" x${n}`).join("; ")}`
    );
  });

  it("mọi nhãn node graph neo mechanism.elements (không UNANCHORED)", () => {
    const plan = vacuumPlan();
    for (const scene of plan.scenes) {
      const mech = scene.visual.mechanism;
      assert.ok(mech?.graph, `scene ${scene.sceneIndex} thiếu mechanism.graph`);
      const errors = validateSceneGraph(mech.graph, mech.elements, {
        objective: scene.objective,
        process: mech.process,
      });
      assert.deepEqual(
        errors.filter((e: string) => e.includes("SCENE_GRAPH_LABEL_UNANCHORED")),
        [],
        `scene ${scene.sceneIndex} elements=[${mech.elements.join(", ")}]: ${errors.join("; ")}`
      );
    }
  });
});
