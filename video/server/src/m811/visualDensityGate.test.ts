/**
 * Cổng QA thẩm mỹ mật độ chữ/hình (làn C): fixture mô phỏng bệnh ISS
 * (QA 95 nhưng chưa đẹp) phải bị trừ điểm rõ + đủ mã lỗi; fixture sạch qua.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateVisualDensityGate,
  estimateWrappedLines,
  isGenericLabel,
  visualDensityInputFromPlan,
  type VisualDensitySceneInput,
} from "./visualDensityGate.js";
import type { DesignPlan } from "./designPlan.js";

const NOW = new Date("2026-12-19T00:00:00.000Z");

/** Bệnh ISS: chữ dày, nhãn generic, pill lặp, headline cắt, cơ chế nhỏ. */
function issLikeScenes(): VisualDensitySceneInput[] {
  const pills: Array<[string, string]> = [
    ["ĐỘ CAO", "400 km"],
    ["TRỌNG LỰC", "8,69 m/s²"],
    ["TỐC ĐỘ", "7,66 km/s"],
  ];
  return Array.from({ length: 5 }, (_, i) => ({
    sceneIndex: i,
    headline:
      i < 2
        ? "Vì sao phi hành gia trên trạm vũ trụ quốc tế ISS lại lơ lửng nếu Trái Đất vẫn hút rất mạnh"
        : "Trạm ISS vẫn bị Trái Đất hút rất mạnh",
    subHeadline:
      "Phi hành gia lơ lửng vì cả trạm và người cùng rơi tự do quanh Trái Đất liên tục",
    labels: [
      "vật thể",
      "Trái Đất",
      "quỹ đạo ISS",
      "vận tốc quỹ đạo quanh Trái Đất 7,66 km/s",
      "lực hấp dẫn hướng về tâm",
      "rơi tự do liên tục",
    ],
    boardLines: ["g(h) ≈ 8,69 m/s² · 89% g₀", "h = 400 km · v = 7,66 km/s", "T ≈ 92 phút · 16 vòng/ngày"],
    mechanismElements: ["vật thể", "Trái Đất"],
    statPills: pills,
    captionText: "Phi hành gia lơ lửng không phải vì mất trọng lực",
    mechanismAreaFraction: 0.035,
  }));
}

/** Video sạch: hình chiếm khung, ít nhãn gọi đúng tên, pill đổi theo scene. */
function cleanScenes(): VisualDensitySceneInput[] {
  return [
    {
      sceneIndex: 0,
      headline: "Không trọng lực trên ISS? SAI!",
      subHeadline: "Trái Đất vẫn hút trạm rất mạnh",
      labels: ["trạm ISS", "Trái Đất"],
      statPills: [["TRỌNG LỰC", "89% g₀"]],
      captionText: "Không trọng lực trên ISS? Sai!",
      mechanismAreaFraction: 0.22,
    },
    {
      sceneIndex: 1,
      headline: "Cả trạm đang rơi tự do",
      labels: ["quỹ đạo cong", "lực hút về tâm"],
      statPills: [["ĐỘ CAO", "400 km"]],
      captionText: "Cả trạm và phi hành gia cùng rơi",
      mechanismAreaFraction: 0.19,
    },
    {
      sceneIndex: 2,
      headline: "Rơi mãi mà không chạm đất",
      labels: ["vận tốc ngang 7,66 km/s"],
      statPills: [["TỐC ĐỘ", "7,66 km/s"]],
      captionText: "Rơi mãi mà không chạm đất",
      mechanismAreaFraction: 0.25,
    },
  ];
}

test("fixture bệnh ISS bị trừ điểm rõ, đủ mã lỗi, cap dưới ngưỡng publish", () => {
  const result = evaluateVisualDensityGate({ scenes: issLikeScenes(), now: NOW });
  const codes = new Set(result.issues.map((i) => i.code));
  for (const code of [
    "TEXT_DENSITY_HIGH",
    "HEADLINE_TRUNCATED",
    "GENERIC_LABEL",
    "STAT_PILL_REPEATED",
    "MECHANISM_TOO_SMALL",
    "LABEL_COUNT_HIGH",
  ] as const) {
    assert.ok(codes.has(code), `thiếu mã ${code}: ${[...codes].join(",")}`);
  }
  assert.ok(result.score != null && result.score <= 60, `score=${result.score}`);
  assert.equal(result.grade, "fail");
  assert.ok(
    result.suggestedOverallCap != null && result.suggestedOverallCap <= 74,
    `cap=${result.suggestedOverallCap} phải kéo điểm giả 95 xuống dưới publish 85 rõ rệt`
  );
  assert.equal(result.summary.longestStatPillRun, 5);
  assert.ok((result.summary.maxTextAreaFraction ?? 0) > 0.22);
  assert.equal(result.summary.minMechanismAreaFraction, 0.035);
  // Mọi issue có bằng chứng số đo + đích repair.
  for (const issue of result.issues) {
    assert.ok(issue.evidence.length > 0, issue.code);
    assert.ok(issue.deduction > 0, issue.code);
  }
});

test("fixture sạch qua cổng: điểm cao, không issue, không cap", () => {
  const result = evaluateVisualDensityGate({ scenes: cleanScenes(), now: NOW });
  assert.deepEqual(result.issues, []);
  assert.equal(result.score, 100);
  assert.equal(result.grade, "pass");
  assert.equal(result.suggestedOverallCap, null);
  assert.ok((result.summary.maxTextAreaFraction ?? 1) < 0.16);
});

test("lỗi nhẹ một scene chỉ trừ ít, vẫn pass", () => {
  const scenes = cleanScenes();
  scenes[1] = { ...scenes[1]!, mechanismAreaFraction: 0.07 }; // cảnh báo, không lỗi nặng
  const result = evaluateVisualDensityGate({ scenes, now: NOW });
  assert.equal(result.issues.length, 1);
  assert.equal(result.issues[0]!.code, "MECHANISM_TOO_SMALL");
  assert.equal(result.issues[0]!.severity, "warning");
  assert.ok(result.score != null && result.score >= 90, `score=${result.score}`);
  assert.equal(result.grade, "pass");
});

test("headline ellipsis và headline tràn 2 dòng đều HEADLINE_TRUNCATED", () => {
  const ellipsis = evaluateVisualDensityGate({
    scenes: [{ sceneIndex: 0, headline: "Vì sao phi hành gia lơ lửng trên trạm…" }],
    now: NOW,
  });
  assert.ok(ellipsis.issues.some((i) => i.code === "HEADLINE_TRUNCATED"));

  const overflow = evaluateVisualDensityGate({
    scenes: [{
      sceneIndex: 0,
      headline: "Vì sao phi hành gia trên trạm vũ trụ quốc tế ISS lại lơ lửng nếu Trái Đất vẫn hút rất mạnh",
    }],
    now: NOW,
  });
  assert.ok(overflow.issues.some((i) => i.code === "HEADLINE_TRUNCATED"));
  assert.ok((overflow.scenes[0]!.headlineLinesEstimated ?? 0) > 2);

  // layout_qa xác nhận mẫu cắt trùng headline dù ước lượng chưa bắt.
  const layout = evaluateVisualDensityGate({
    scenes: [{ sceneIndex: 0, headline: "Trạm ISS vẫn bị Trái Đất hút" }],
    layoutTruncatedSamples: ["Trạm ISS vẫn bị Trái…"],
    now: NOW,
  });
  assert.ok(layout.issues.some((i) => i.code === "HEADLINE_TRUNCATED"));
});

test("nhãn generic chỉ bắt nhãn đứng một mình, không bắt nhãn có tên riêng", () => {
  assert.ok(isGenericLabel("vật thể"));
  assert.ok(isGenericLabel("Vật thể 1"));
  assert.ok(isGenericLabel("phần tử A"));
  assert.ok(isGenericLabel("object"));
  assert.ok(!isGenericLabel("vật thể rơi tự do"));
  assert.ok(!isGenericLabel("trạm ISS"));
  assert.ok(!isGenericLabel("hệ thống làm mát của ISS"));
});

test("stat pill lặp 2 scene cảnh báo, 3+ scene lỗi; pill đổi giá trị thì không lặp", () => {
  const mk = (values: string[]): VisualDensitySceneInput[] =>
    values.map((v, i) => ({ sceneIndex: i, statPills: [["ĐẾM", v]] }));
  const two = evaluateVisualDensityGate({ scenes: mk(["1", "1", "2"]), now: NOW });
  const twoIssue = two.issues.find((i) => i.code === "STAT_PILL_REPEATED");
  assert.equal(twoIssue?.severity, "warning");

  const three = evaluateVisualDensityGate({ scenes: mk(["1", "1", "1"]), now: NOW });
  assert.equal(three.issues.find((i) => i.code === "STAT_PILL_REPEATED")?.severity, "error");

  const live = evaluateVisualDensityGate({ scenes: mk(["1", "2", "3"]), now: NOW });
  assert.ok(!live.issues.some((i) => i.code === "STAT_PILL_REPEATED"));
});

test("cơ chế nhỏ: số đo thật thắng fallback occupancy; thiếu đo thì không bịa", () => {
  const measured = evaluateVisualDensityGate({
    scenes: [{ sceneIndex: 0, mechanismAreaFraction: 0.2 }],
    stageOccupancyFraction: 0.06,
    now: NOW,
  });
  assert.ok(!measured.issues.some((i) => i.code === "MECHANISM_TOO_SMALL"));
  assert.equal(measured.scenes[0]!.mechanismSource, "measured");

  // Occupancy 0.06 từng qua check cũ nhưng quy về khung chỉ ~2.5%: phải lỗi.
  const fallback = evaluateVisualDensityGate({
    scenes: [{ sceneIndex: 0 }],
    stageOccupancyFraction: 0.06,
    now: NOW,
  });
  const issue = fallback.issues.find((i) => i.code === "MECHANISM_TOO_SMALL");
  assert.equal(issue?.severity, "error");
  assert.equal(fallback.scenes[0]!.mechanismSource, "stage_occupancy_fallback");

  const unmeasured = evaluateVisualDensityGate({ scenes: [{ sceneIndex: 0 }], now: NOW });
  assert.ok(!unmeasured.issues.some((i) => i.code === "MECHANISM_TOO_SMALL"));
  assert.equal(unmeasured.scenes[0]!.mechanismAreaFraction, null);
  assert.equal(unmeasured.summary.mechanismMeasuredScenes, 0);
});

test("chữ quá nhỏ: nhãn dài phải co chữ, số đo minFontPx thắng ước lượng", () => {
  const longLabel = evaluateVisualDensityGate({
    scenes: [{
      sceneIndex: 0,
      labels: ["vận tốc quỹ đạo quanh Trái Đất ở độ cao bốn trăm ki-lô-mét"],
    }],
    now: NOW,
  });
  assert.ok(longLabel.issues.some((i) => i.code === "TEXT_TOO_SMALL"));

  const measured = evaluateVisualDensityGate({
    scenes: [{ sceneIndex: 0, labels: ["trạm ISS"], minFontPx: 14 }],
    now: NOW,
  });
  assert.equal(
    measured.issues.find((i) => i.code === "TEXT_TOO_SMALL")?.severity,
    "error"
  );
});

test("không scene nào: unavailable, score null, không cap", () => {
  const result = evaluateVisualDensityGate({ scenes: [], now: NOW });
  assert.equal(result.score, null);
  assert.equal(result.grade, "unavailable");
  assert.equal(result.suggestedOverallCap, null);
});

test("ước lượng wrap bám renderer: headline ngắn 1 dòng, dài >2 dòng", () => {
  assert.equal(estimateWrappedLines("Không trọng lực trên ISS? SAI!", 48, 929, true), 1);
  assert.ok(
    estimateWrappedLines(
      "Vì sao phi hành gia trên trạm vũ trụ quốc tế ISS lại lơ lửng nếu Trái Đất vẫn hút rất mạnh",
      48, 929, true
    ) > 2
  );
});

test("adapter DesignPlan: hook scene 0, board khi không mechanism, focalRegion là cơ chế", () => {
  const plan = {
    hook: { text: "Không trọng lực trên ISS? SAI!" },
    scenes: [
      {
        sceneIndex: 0,
        objective: "Phá lầm tưởng mất trọng lực",
        visual: {
          labels: ["trạm ISS"],
          onScreenText: ["g(h) ≈ 8,69 m/s²"],
          events: [{ atSec: 1, kind: "label", label: "vật thể" }],
          mechanism: { primitive: "orbit", claimId: "c1", elements: ["trạm ISS", "Trái Đất"], process: "rơi tự do" },
          textAnchors: [{ text: "lực hút về tâm", element: "Trái Đất", mechanism: "hút", claimId: "c1" }],
          asset: { source: "procedural", focalRegion: { x: 0.1, y: 0.2, w: 0.8, h: 0.3 } },
        },
        captionCues: [{ startSec: 0, endSec: 2, text: "Không trọng lực trên ISS? Sai!" }],
        overlayTexts: [],
      },
      {
        sceneIndex: 1,
        objective: "Số liệu độ cao",
        visual: {
          labels: [],
          onScreenText: ["h = 400 km", "v = 7,66 km/s"],
          events: [],
        },
        captionCues: [],
        overlayTexts: [],
      },
    ],
  } as unknown as DesignPlan;

  const input = visualDensityInputFromPlan({
    plan,
    statPillsPerScene: [[["TRỌNG LỰC", "89% g₀"]], [["ĐỘ CAO", "400 km"]]],
    now: NOW,
  });
  assert.equal(input.scenes[0]!.headline, "Không trọng lực trên ISS? SAI!");
  assert.deepEqual(input.scenes[0]!.boardLines, []); // có mechanism: renderer bỏ board
  assert.ok(input.scenes[0]!.labels!.includes("g(h) ≈ 8,69 m/s²"));
  assert.equal(input.scenes[0]!.mechanismAreaFraction, 0.24);
  assert.deepEqual(input.scenes[1]!.boardLines, ["h = 400 km", "v = 7,66 km/s"]);
  assert.equal(input.scenes[1]!.headline, null); // không bịa headline scene sau

  const result = evaluateVisualDensityGate(input);
  // Nhãn generic trong event vẫn bị bắt dù không tính mật độ.
  assert.ok(result.issues.some((i) => i.code === "GENERIC_LABEL" && i.sceneIndex === 0));
  assert.ok(!result.issues.some((i) => i.code === "MECHANISM_TOO_SMALL"));
});
