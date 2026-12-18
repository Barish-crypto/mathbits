import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildM810SemanticTruth } from "../m810/skillRouter.js";
import { resolveDomainTheme } from "../m89/motionGraphics.js";
import { resolveDomainCenterpieceRenderer } from "../m89/renderers/index.js";
import { splitKaraokeCaptionChunks } from "../m89/videoLocalization.js";
import { chooseVisualGrammar } from "../m89/visualGrammar.js";
import { buildDesignPlan, buildSceneVisualEvents, labeledNumbers, maxVisualEventGapSec, validateDesignPlan } from "./designPlan.js";
import { adaptGhiPackageToTopicBrief, GHI_COFER_EXAMPLE_PACKAGE } from "./ghiTopicAdapter.js";

/**
 * Hồi quy lỗi live COFER 2026-12-15 (Abigail: "bỏ cái đường mắt đi thay
 * vào đó là hình ảnh trực quan"): nhãn HÓA HỌC trên video kinh tế,
 * planning text "Thân bài cảnh..." trên màn hình, 15 cảnh timeline chấm
 * tròn, số trần ghép sai ngữ cảnh, caption vỡ cụm danh từ.
 */
describe("visual intuitive regression (COFER live)", () => {
  it("domain badge follows economics, never chemistry from 'phần trăm'", () => {
    const theme = resolveDomainTheme("economics", GHI_COFER_EXAMPLE_PACKAGE.topic, "vi");
    assert.equal(theme.badge, "KINH TẾ");
    // Kể cả khi domain truyền vào sai/trống, topic kinh tế vẫn thắng regex pH.
    assert.equal(resolveDomainTheme("", GHI_COFER_EXAMPLE_PACKAGE.topic, "vi").badge, "KINH TẾ");
    assert.equal(resolveDomainTheme("chemistry", "Thang đo pH của axit", "vi").badge, "HÓA HỌC");
  });

  it("economics theme resolves a centerpiece renderer via fallback", () => {
    const theme = resolveDomainTheme("economics", GHI_COFER_EXAMPLE_PACKAGE.topic, "vi");
    assert.equal(theme.kind, "economics");
    // No dedicated economics centerpiece yet: registry must fall back, not crash.
    assert.equal(resolveDomainCenterpieceRenderer(theme.kind).domainKind, "algorithms");
  });

  it("share claims choose ratio_area, not timeline from year mentions", () => {
    assert.equal(
      chooseVisualGrammar("Ở hằng tỷ giá, tỷ trọng đô la giảm 58,62% ở 2024Q1 xuống 56,52% ở 2026Q2"),
      "ratio_area"
    );
    assert.equal(chooseVisualGrammar("Khóa mạng lưới giữ đô la ở mức đa số"), "structure");
  });

  it("numbers carry entity + unit + time label", () => {
    const labels = labeledNumbers(
      "Đô la chiếm 56,70% dự trữ ngoại hối toàn cầu ở 2026Q2, giảm từ 57,18% ở 2026Q1; euro chiếm 20,60%."
    );
    assert.ok(labels.some((l) => /Đô la 56,70%/.test(l) && /2026Q2/.test(l)), labels.join(" | "));
    assert.ok(labels.some((l) => /Euro 20,60%/.test(l)), labels.join(" | "));
  });

  it("caption chunks never split economics noun compounds", () => {
    const chunks = splitKaraokeCaptionChunks(
      "Vì sao đô la vẫn chiếm phần lớn dự trữ ngoại hối toàn cầu nhưng tỷ trọng đang mòn dần"
    );
    const joined = chunks.join(" | ");
    assert.ok(!/(^|\| )La |(^|\| )Trữ |(^|\| )Hối /.test(joined), joined);
    assert.ok(chunks.some((c) => /đô la/i.test(c)), joined);
  });

  it("caption chunks handle a short word count that still exceeds the char limit", () => {
    // 7 words (<= cap) but > 52 chars: the boundary scorer must not read
    // past the last word (regression: Bayes Theorem job FAILED in PLANNING).
    const chunks = splitKaraokeCaptionChunks(
      "aaaaaaaaaa bbbbbbbbbb cccccccccc dddddddddd eeeeeeeeee ffffffffff gggggggggg"
    );
    assert.ok(chunks.length >= 2, chunks.join(" | "));
    assert.equal(chunks.join(" ").toLowerCase().split(/\s+/).length, 7);
  });

  it("visual events keep <=2.2s gap even in a long explicit scene", () => {
    // 60s/3 cảnh -> cảnh thân 48s: cap 16 sự kiện cũ cho gap 3s và
    // planner tự chặn LOW_VISUAL_EVENT_DENSITY.
    const events = buildSceneVisualEvents({
      spanSec: 48,
      grammar: "flow",
      labels: ["trạm ISS rơi tự do", "quỹ đạo quanh Trái Đất"],
    });
    assert.ok(maxVisualEventGapSec(48, events) <= 2.2, JSON.stringify(events));
  });

  it("COFER plan: KINH TẾ domain, no planning text, diverse mechanism grammars", () => {
    const { topicBrief } = adaptGhiPackageToTopicBrief(GHI_COFER_EXAMPLE_PACKAGE, {
      jobId: "job_cofer_visual",
      rawTopic: GHI_COFER_EXAMPLE_PACKAGE.topic,
    });
    assert.equal(topicBrief.domain, "economics");
    const truth = buildM810SemanticTruth(GHI_COFER_EXAMPLE_PACKAGE.topic, "vi");
    const plan = buildDesignPlan({
      brief: topicBrief,
      semanticTruth: truth,
      durationTargetSec: 90,
      sceneCount: 15,
      formatOverride: "C_explainer_voice",
      audioMode: "voice_and_music",
    });
    assert.ok(plan, "plan must build");
    const v = validateDesignPlan(plan!, topicBrief);
    assert.equal(v.valid, true, v.errors.join("\n"));

    const onScreen = plan!.scenes.flatMap((s) => [s.objective, ...s.visual.onScreenText]).join("\n");
    assert.ok(!/thân bài cảnh|chứng minh bằng|claim truy|dẫn mắt/i.test(onScreen), onScreen);

    const grammars = plan!.scenes.map((s) => s.visual.grammar);
    assert.ok(new Set(grammars).size >= 3, grammars.join(","));
    assert.ok(
      grammars.filter((g) => g === "timeline").length <= 5,
      `timeline chiếm quá nhiều: ${grammars.join(",")}`
    );
    assert.ok(grammars.includes("ratio_area"), grammars.join(","));
    assert.ok(grammars.includes("structure"), grammars.join(","));

    const labels = plan!.scenes.flatMap((s) => s.visual.labels);
    assert.ok(labels.some((l) => /56,70%/.test(l)), labels.join(" | "));
    assert.ok(plan!.payoff.atSec <= 80, `payoff ${plan!.payoff.atSec}`);
  });
});
