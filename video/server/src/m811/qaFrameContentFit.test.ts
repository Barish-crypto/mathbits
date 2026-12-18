import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  analyzeFrameSeries,
  sampleTimestamps1Fps,
} from "../analysis/frameSeries.js";
import { deepInspectMp4 } from "../analysis/mp4DeepInspect.js";
import {
  buildSceneTextAnchors,
  deriveSceneMechanism,
  isTruncatedText,
  shortenCompleteClause,
} from "./designPlan.js";
import { splitKaraokeCaptionChunks } from "../m89/videoLocalization.js";
import { buildQaReport } from "./qaReport.js";

/**
 * Regression cho yêu cầu Abigail 2026-12-18 sau job Mpemba:
 * QA frame 1 frame/giây + chất lượng sát nội dung + chữ phải sát visual.
 */

const W = 270;
const H = 480;
function frame(fill: number, barX = -1): Buffer {
  const buf = Buffer.alloc(W * H * 3, fill);
  if (barX >= 0) {
    // Thanh tiến trình nhỏ đổi mỗi giây trên board tĩnh.
    for (let y = H - 8; y < H; y++) {
      for (let x = 0; x < Math.min(W, barX); x++) {
        const i = (y * W + x) * 3;
        buf[i] = 250; buf[i + 1] = 204; buf[i + 2] = 21;
      }
    }
  }
  return buf;
}

describe("QA frame 1 frame/giây", () => {
  it("90 giây -> đúng 90 mốc, gồm giây đầu và gần cuối", () => {
    const stamps = sampleTimestamps1Fps(90);
    assert.equal(stamps.length, 90);
    assert.equal(stamps[0], 0.5);
    assert.equal(stamps[stamps.length - 1], 89.5);
  });

  it("freeze/black bắt đúng mốc giây; board tĩnh có thanh tiến trình không freeze oan", () => {
    const frames = [
      frame(60, 10), frame(60, 40), frame(60, 70), // board tĩnh + bar đổi
      frame(60, 70), frame(60, 70), frame(60, 70), // đứng hình thật 2s
      frame(0), frame(0), // đen
      frame(90, 10), frame(120, 20),
    ];
    const a = analyzeFrameSeries(frames, 10, W, H);
    assert.equal(a.sampledFrameCount, 10);
    assert.deepEqual(a.blackSeconds, [6.5, 7.5]);
    assert.equal(a.freezeSegments.length, 1);
    assert.equal(a.freezeSegments[0]!.startSec, 2.5);
    assert.equal(a.freezeSegments[0]!.endSec, 5.5);
    assert.equal(a.longestFreezeSec, 3);
    // 3 giây đầu bar đổi nên không duplicate dù board tĩnh.
    assert.ok(!a.duplicateSeconds.includes(1.5) && !a.duplicateSeconds.includes(2.5));
  });

  it("deepInspect fixture ngắn: đoạn đen + đứng hình bị bắt theo giây", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qa1fps-"));
    const mp4 = path.join(dir, "fixture.mp4");
    // 3s chuyển động, 3s đứng hình, 2s đen (fixture test, không phải video đăng).
    execFileSync("ffmpeg", [
      "-y", "-v", "error",
      "-f", "lavfi", "-i", "testsrc2=size=270x480:rate=10:duration=3",
      "-f", "lavfi", "-i", "color=c=blue:size=270x480:rate=10:duration=3",
      "-f", "lavfi", "-i", "color=c=black:size=270x480:rate=10:duration=2",
      "-filter_complex", "[0][1][2]concat=n=3:v=1:a=0[v]",
      "-map", "[v]", "-c:v", "libx264", "-pix_fmt", "yuv420p", mp4,
    ]);
    const report = await deepInspectMp4(mp4, path.join(dir, "frames"));
    assert.equal(report.sampledFrameCount, 8, JSON.stringify(report.envelope.warnings));
    assert.ok(report.blackSeconds.length >= 1, `black=${report.blackSeconds}`);
    assert.ok(report.freezeSegments.length >= 1, `freeze=${JSON.stringify(report.freezeSegments)}`);
    assert.ok(report.savedFramePaths.length <= 24);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe("Chữ phải sát visual / sát nội dung", () => {
  it("mechanism Mpemba-like: hai cốc + bay hơi/đối lưu, anchor neo đúng phần tử", () => {
    const mech = deriveSceneMechanism({
      claimText:
        "Nước nóng bay hơi làm giảm khối lượng, đối lưu đưa nước nóng lên mặt thoáng nên cốc nóng có thể đóng băng trước cốc lạnh trong điều kiện đặc thù.",
      objective: "Bay hơi và đối lưu ở cốc nóng",
      grammar: "comparison",
      claimId: "c1",
      boardLines: [],
    });
    assert.equal(mech.primitive, "two_state_comparison");
    assert.ok(mech.elements.includes("cốc nóng") && mech.elements.includes("cốc lạnh"));
    assert.match(mech.process, /hơi bay/);
    assert.match(mech.process, /đối lưu/);
    const anchors = buildSceneTextAnchors({
      texts: ["Bay hơi: cốc nóng mất khối lượng", "Đối lưu đưa nước nóng lên mặt"],
      mechanism: mech,
    });
    assert.ok(anchors.every((a) => mech.elements.includes(a.element)));
    assert.equal(anchors[0]!.element, "cốc nóng");
  });

  it("payoff/cover rút gọn giữ mệnh đề trọn, không cắt cụt", () => {
    const payoff = shortenCompleteClause(
      "Hiệu ứng Mpemba => Xảy ra trong điều kiện đặc thù (bay hơi, đối lưu, siêu lạnh).",
      12
    );
    assert.ok(!isTruncatedText(payoff), payoff);
    assert.ok(!/trong điều kiện$/.test(payoff), payoff);
    const cover = shortenCompleteClause("Điều này hoạt động thế nào", 5);
    assert.ok(!isTruncatedText("Nước ấm đông nhanh hơn không"));
    assert.ok(isTruncatedText("Điều này hoạt động thế"));
    assert.ok(isTruncatedText("3. ..."));
    assert.ok(cover.length > 0);
  });

  it("caption chunk không vỡ số+đơn vị và tên riêng", () => {
    const chunks = splitKaraokeCaptionChunks(
      "Đổ hai cốc nước 70 độ C và 20 độ C vào tủ đông. Hiệu ứng Mpemba không xảy ra mọi lúc.",
      4
    );
    for (const c of chunks) {
      assert.ok(!/^độ\s*[CF]\b/i.test(c.trim()), `chunk vỡ đơn vị: ${c} | ${chunks.join(" / ")}`);
      assert.ok(!/hiệu ứng$/i.test(c.trim()), `chunk vỡ tên riêng: ${c}`);
    }
    assert.ok(chunks.some((c) => c.includes("70 độ C")), chunks.join(" / "));
  });

  it("QA cổng sát nội dung: scene thiếu mechanism + chữ cụt bị chặn, điểm Hình/Chữ thấp", () => {
    const scene = (i: number, withMech: boolean) => ({
      sceneIndex: i,
      startSec: i * 6,
      endSec: i * 6 + 6,
      objective: `Ý ${i} về cơ chế`,
      claimIds: [`c${i}`],
      visual: {
        kind: "concept",
        description: "một cốc generic",
        onScreenText: [],
        grammar: "comparison",
        labels: [],
        layoutMode: "mechanism_full",
        events: [{ atSec: 1, kind: "reveal", label: "3. ..." }],
        ...(withMech
          ? {
              mechanism: {
                primitive: "two_state_comparison",
                claimId: `c${i}`,
                elements: ["cốc nóng", "cốc lạnh"],
                process: "hơi bay, mực nước giảm",
              },
              textAnchors: [
                { text: "Cốc nóng mất khối lượng", element: "cốc nóng", mechanism: "hơi bay", claimId: `c${i}` },
              ],
            }
          : {}),
      },
      narration: null,
      captionCues: [{ startSec: i * 6, endSec: i * 6 + 3, text: "Độ C và 20 độ C" }],
      overlayTexts: [],
    });
    const plan = {
      format: "C_explainer_voice",
      durationTargetSec: 36,
      hook: { text: "Điều này hoạt động thế nào?", claimId: "c0", atSec: 0 },
      payoff: { text: "Hiệu ứng Mpemba => Xảy ra trong điều kiện.", claimId: "c0", atSec: 30 },
      payoffEarly: { text: "x", claimId: "c0", atSec: 0 },
      anchorBadge: null,
      challengeEnding: true,
      cover: { title: "Điều này hoạt động thế" },
      loopOrCommentPrompt: "Bạn đoán cốc nào đóng trước?",
      captionPost: { text: "Hiệu ứng Mpemba", hashtags: ["#MathBits", "#STEM", "#hocmoingay"] },
      overlayCues: [],
      scenes: [0, 1, 2, 3, 4, 5].map((i) => scene(i, false)),
    };
    const report = buildQaReport({
      jobId: "job_mpemba_fixture",
      round: 0,
      mp4Sha256: null,
      designPlan: plan as never,
      durationSec: 36,
      targetDurationSec: 36,
      visualFrameQa: {
        status: "WARN",
        openingLuma: 45,
        openingNotBlack: true,
        avgSceneDelta: 1.2,
        scenesVisuallyDistinct: false,
        motionDelta: 1,
        motionDetected: true,
        sampledTimestampsSec: sampleTimestamps1Fps(36),
        sampledFrameCount: 36,
        blackSeconds: [],
        duplicateSeconds: [],
        lowMotionSeconds: Array.from({ length: 20 }, (_, i) => i + 0.5),
        freezeSegments: [],
        longestFreezeSec: 0,
        frozenRatio: 0,
        layoutQa: { truncatedCount: 3, truncatedSamples: ["Dừng lại đoán tr"] },
        placeholderMosaic: false,
        stageOccupancyFraction: 0.2,
        warnings: [],
        checkedAt: new Date().toISOString(),
      } as never,
    });
    const codes = report.issues.map((i) => i.code);
    for (const code of [
      "VISUAL_MECHANISM_MISSING",
      "TEXT_TRUNCATED_OR_OVERLAP",
      "CAPTION_PHRASE_SPLIT",
      "HOOK_SCRIPT_MISMATCH",
      "PAYOFF_OR_COVER_TRUNCATED",
    ]) {
      assert.ok(codes.includes(code), `${code} missing in ${codes.join(",")}`);
    }
    assert.notEqual(report.decision, "publishable");
    const visual = report.dimensions.find((c) => c.id === "visual")!;
    const text = report.dimensions.find((c) => c.id === "text")!;
    assert.ok(visual.score <= 9, `visual=${visual.score}/${visual.maxScore}`);
    assert.ok(text.score <= 9, `text=${text.score}/${text.maxScore}`);
  });
});
