import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import {
  runScientificFactCheck,
  runUnifiedContentVerification,
} from "./unifiedContentVerifier.js";
import type { M811VisualFrameQaResult } from "./visualFrameQa.js";
import type { M811GrokVisionQaResult } from "./grokVisionQa.js";

describe("M8.11 Unified Content Verifier", () => {
  it("catches -150 TRIỆU °C as a High scientific_fact_check issue and blocks TikTok auto-publish", () => {
    const report = runUnifiedContentVerification({
      topic: "Phản ứng nhiệt hạch Tokamak",
      domain: "physics",
      statPills: ["-150 TRIỆU °C"],
      narrationTexts: ["Lò Tokamak nung plasma lên tới 150 triệu °C để kích hoạt phản ứng nhiệt hạch."],
      claims: ["Phản ứng nhiệt hạch D-T trong lò Tokamak cần nhiệt độ khoảng 150 triệu °C."],
      subtitleCues: [{ text: "Lò Tokamak nung plasma đạt 150 triệu độ C." }],
    });

    assert.equal(report.status, "BLOCKED");
    assert.equal(report.shouldAutoPublishToTikTok, false);
    assert.ok(report.highCount >= 1);
    assert.ok(
      report.issues.some(
        (i) =>
          i.layer === "scientific_fact_check" &&
          i.severity === "High" &&
          i.message.includes("-150 TRIỆU °C")
      ),
      `Expected High scientific_fact_check issue for -150 TRIỆU °C, got: ${JSON.stringify(report.issues)}`
    );
    // Also detects contradictory sign between statPill (-150 TRIỆU °C) and narration (150 triệu °C)
    assert.ok(
      report.issues.some(
        (i) =>
          i.layer === "scientific_fact_check" &&
          i.severity === "High" &&
          /contradictory sign/i.test(i.message)
      ),
      `Expected contradictory sign issue, got: ${JSON.stringify(report.issues)}`
    );
  });

  it("catches negative Kelvin (-5 K) as High", () => {
    const issues = runScientificFactCheck({
      topic: "Nhiệt độ không tuyệt đối",
      domain: "physics",
      narrationTexts: ["Vật thể được làm lạnh xuống -5 K trong thí nghiệm."],
      claims: ["Không độ tuyệt đối là 0 K."],
    });

    assert.ok(
      issues.some(
        (i) =>
          i.layer === "scientific_fact_check" &&
          i.severity === "High" &&
          /-5 K/i.test(i.message)
      ),
      `Expected High negative Kelvin issue, got: ${JSON.stringify(issues)}`
    );

    const report = runUnifiedContentVerification({
      topic: "Nhiệt độ không tuyệt đối",
      domain: "physics",
      statPills: [{ label: "T", value: "-5 K" }],
      claims: ["Không độ tuyệt đối là 0 K."],
    });
    assert.equal(report.status, "BLOCKED");
    assert.equal(report.shouldAutoPublishToTikTok, false);
  });

  it("catches invalid percentage > 100% for probability/composition and allows relative growth > 100%", () => {
    const invalidIssues = runScientificFactCheck({
      topic: "Xác suất Bayes",
      domain: "mathematics",
      narrationTexts: ["Xác suất mắc bệnh thật sự đạt tới 125% sau xét nghiệm."],
      claims: ["Định lý Bayes cập nhật xác suất hậu nghiệm."],
    });
    assert.ok(
      invalidIssues.some((i) => i.severity === "High" && i.message.includes("125%")),
      `Expected High invalid percentage issue, got: ${JSON.stringify(invalidIssues)}`
    );

    const growthIssues = runScientificFactCheck({
      topic: "Tăng trưởng hàm mũ",
      domain: "mathematics",
      narrationTexts: ["Tốc độ xử lý tăng 250% so với thuật toán cũ."],
      claims: ["Thuật toán mới cải thiện hiệu năng rõ rệt."],
    });
    assert.equal(growthIssues.length, 0);
  });

  it("flags empty/missing scientific claims as Medium (WARN)", () => {
    const report = runUnifiedContentVerification({
      topic: "Hố Đen Schwarzschild",
      domain: "astronomy",
      narrationTexts: ["Tại bán kính Schwarzschild, ánh sáng không thể thoát ra."],
      claims: [],
    });
    assert.equal(report.status, "WARN");
    assert.equal(report.shouldAutoPublishToTikTok, true);
    assert.equal(report.mediumCount, 1);
    assert.ok(report.issues.some((i) => i.layer === "scientific_fact_check" && i.severity === "Medium"));
  });

  it("catches split Vietnamese compound (kết | tụ) via subtitle_localization", () => {
    const report = runUnifiedContentVerification({
      topic: "Hình thành sao",
      domain: "astronomy",
      subtitleCues: [
        { text: "Đám mây khí hydro bắt đầu kết" },
        { text: "tụ dưới tác dụng của trọng lực." },
      ],
      claims: ["Sao hình thành từ sự co sụp hấp dẫn của đám mây khí hydro."],
    });

    assert.equal(report.status, "BLOCKED");
    assert.equal(report.shouldAutoPublishToTikTok, false);
    assert.ok(report.layersRun.includes("subtitle_localization"));
    assert.ok(
      report.issues.some(
        (i) =>
          i.layer === "subtitle_localization" &&
          i.severity === "High" &&
          i.message.includes("kết | tụ") &&
          i.autoRepairable === true
      ),
      `Expected High subtitle_localization issue for kết | tụ, got: ${JSON.stringify(report.issues)}`
    );
  });

  it("folds in Grok Vision QA High finding and sets status=BLOCKED, shouldAutoPublishToTikTok=false", () => {
    const grokQa: M811GrokVisionQaResult = {
      status: "WARN",
      model: "grok-4.3",
      provider: "xai",
      framesReviewed: ["t_0s.jpg", "t_6s.jpg"],
      findings: [
        {
          severity: "High",
          category: "diagram",
          location: "Cảnh 2 / t_6s.jpg",
          finding: "English label 'Hydrogen Bonding' left untranslated in Vietnamese UI",
        },
      ],
      highCount: 1,
      mediumCount: 0,
      lowCount: 0,
      reviewerSummary: "Found untranslated English diagram label.",
      checkedAt: new Date().toISOString(),
    };

    const report = runUnifiedContentVerification({
      topic: "Liên kết hydro trong nước",
      domain: "chemistry",
      claims: ["Liên kết hydro tạo nên sức căng bề mặt cao của nước."],
      subtitleCues: [{ text: "Liên kết hydro giúp phân tử nước gắn kết chặt chẽ." }],
      grokVisionQa: grokQa,
    });

    assert.equal(report.status, "BLOCKED");
    assert.equal(report.shouldAutoPublishToTikTok, false);
    assert.equal(report.highCount, 1);
    assert.ok(report.layersRun.includes("grok_vision_qa"));
    assert.ok(
      report.issues.some(
        (i) =>
          i.layer === "grok_vision_qa" &&
          i.severity === "High" &&
          i.message.includes("Hydrogen Bonding")
      )
    );
  });

  it("folds in Visual Frame QA failures (black opening frame / identical scenes)", () => {
    const vqa: M811VisualFrameQaResult = {
      status: "WARN",
      openingLuma: 3.2,
      openingNotBlack: false,
      avgSceneDelta: 1.1,
      scenesVisuallyDistinct: false,
      motionDelta: 0.8,
      motionDetected: true,
      sampledTimestampsSec: [0, 1, 2.2, 3, 9, 15],
      warnings: [
        "Visual Frame QA: Opening frame at 0.0s is too dark (luma=3.2)",
        "Visual Frame QA: Consecutive scenes look too similar (avgSceneDelta=1.1)",
      ],
      checkedAt: new Date().toISOString(),
    };

    const report = runUnifiedContentVerification({
      topic: "Thuật toán tìm đường A*",
      domain: "algorithms",
      claims: ["A* đánh giá nút theo f(n) = g(n) + h(n)."],
      visualFrameQa: vqa,
    });

    assert.equal(report.status, "BLOCKED");
    assert.equal(report.shouldAutoPublishToTikTok, false);
    assert.equal(report.highCount, 2);
    assert.ok(report.layersRun.includes("visual_frame_qa"));
  });

  it("returns PASS and shouldAutoPublishToTikTok=true on clean content across all layers", () => {
    const vqa: M811VisualFrameQaResult = {
      status: "PASSED",
      openingLuma: 32.5,
      openingNotBlack: true,
      avgSceneDelta: 18.4,
      scenesVisuallyDistinct: true,
      motionDelta: 4.2,
      motionDetected: true,
      sampledTimestampsSec: [0, 1, 2.2, 3, 9, 15],
      warnings: [],
      checkedAt: new Date().toISOString(),
    };

    const grokQa: M811GrokVisionQaResult = {
      status: "PASSED",
      model: "grok-4.3",
      provider: "xai",
      framesReviewed: ["t_0s.jpg", "t_6s.jpg", "t_12s.jpg"],
      findings: [],
      highCount: 0,
      mediumCount: 0,
      lowCount: 0,
      reviewerSummary: "All frames and subtitles are crisp and scientifically accurate.",
      checkedAt: new Date().toISOString(),
    };

    const report = runUnifiedContentVerification({
      topic: "Điện thế hoạt động nơ-ron",
      domain: "biology",
      statPills: [{ label: "Điện thế nghỉ", value: "-70 mV" }, { label: "Đỉnh khử cực", value: "+40 mV" }],
      narrationTexts: [
        "Khi nghỉ, màng nơ-ron giữ mức âm 70 milivôn.",
        "Kênh Na+ mở ra kéo điện thế vọt lên dương 40 milivôn.",
      ],
      claims: [
        "Điện thế nghỉ của màng nơ-ron khoảng -70 mV.",
        "Khử cực đạt đỉnh khoảng +40 mV khi ion Na+ đi vào tế bào.",
      ],
      subtitleCues: [
        { text: "Khi nghỉ, màng nơ-ron giữ mức âm 70 milivôn." },
        { text: "Kênh Na+ mở ra kéo điện thế vọt lên dương 40 milivôn." },
      ],
      visualFrameQa: vqa,
      grokVisionQa: grokQa,
    });

    assert.equal(report.status, "PASS");
    assert.equal(report.shouldAutoPublishToTikTok, true);
    assert.equal(report.highCount, 0);
    assert.equal(report.mediumCount, 0);
    assert.equal(report.lowCount, 0);
    assert.equal(report.issues.length, 0);
    assert.deepEqual(report.layersRun, [
      "scientific_fact_check",
      "subtitle_localization",
      "visual_frame_qa",
      "grok_vision_qa",
    ]);
    assert.ok(report.checkedAt.length > 0);
    assert.match(report.summary, /PASS/);
  });

  it("flags mixed alkaline (OH-) and acidic (H+) electrolysis half-reactions as High unless neutral water balance is mentioned", () => {
    const blocked = runUnifiedContentVerification({
      topic: "Điện phân nước tách Hydro và Oxy",
      domain: "chemistry",
      statPills: ["Catot: 2H₂O + 2e⁻ → H₂ + 2OH⁻", "Anot: 2H₂O → O₂ + 4H⁺ + 4e⁻"],
      narrationTexts: ["Ở catot tạo khí H2 và ion OH-, còn ở anot tạo O2 và ion H+."],
      claims: ["Điện phân nước phân tách H2O thành H2 và O2 theo tỉ lệ 2:1."],
    });
    assert.equal(blocked.status, "BLOCKED");
    assert.equal(blocked.shouldAutoPublishToTikTok, false);
    assert.ok(
      blocked.issues.some(
        (i) =>
          i.layer === "scientific_fact_check" &&
          i.severity === "High" &&
          /OH-.*H\+|alkaline.*acidic/i.test(i.message)
      ),
      `Expected High pH mismatch issue, got: ${JSON.stringify(blocked.issues)}`
    );

    const balanced = runScientificFactCheck({
      topic: "Điện phân nước",
      domain: "chemistry",
      narrationTexts: [
        "Catot tạo OH⁻ và anot tạo H⁺, sau đó H⁺ + OH⁻ → H₂O giữ cân bằng nước trung tính.",
      ],
      claims: ["H+ + OH- -> H2O duy trì trung hòa trong nước tinh khiết."],
    });
    assert.equal(balanced.length, 0, `Expected 0 issues when neutral water balance is explained, got: ${JSON.stringify(balanced)}`);
  });

  it("flags mp4DeepInspect freezeEvents >= 6 or duplicatePairs >= 7 as High blocking visual_frame_qa issues", () => {
      const freezeReport = runUnifiedContentVerification({
        topic: "Điện phân nước",
        domain: "chemistry",
        claims: ["Điện phân nước tạo H2 và O2 theo tỉ lệ thể tích 2:1."],
        mp4DeepInspect: { freezeEvents: 6, duplicatePairs: 2 },
            });
            assert.equal(freezeReport.status, "BLOCKED");
            assert.equal(freezeReport.shouldAutoPublishToTikTok, false);
            assert.equal(freezeReport.highCount, 1);
            assert.ok(freezeReport.layersRun.includes("visual_frame_qa"));
            assert.ok(
              freezeReport.issues.some(
                (i) =>
                  i.layer === "visual_frame_qa" &&
                  i.severity === "High" &&
                  /freezeEvents=6/.test(i.message)
              ),
              `Expected High visual_frame_qa freeze issue, got: ${JSON.stringify(freezeReport.issues)}`
            );

            const dupReport = runUnifiedContentVerification({
              topic: "Điện phân nước",
              domain: "chemistry",
              claims: ["Điện phân nước tạo H2 và O2 theo tỉ lệ thể tích 2:1."],
              mp4DeepInspect: { freezeEvents: 1, duplicatePairs: 7 },
            });
      assert.equal(dupReport.status, "BLOCKED");
      assert.equal(dupReport.highCount, 1);
      assert.ok(
        dupReport.issues.some(
          (i) =>
            i.layer === "visual_frame_qa" &&
            i.severity === "High" &&
            /duplicatePairs=7/.test(i.message)
        )
      );

      const cleanReport = runUnifiedContentVerification({
            topic: "Điện phân nước",
            domain: "chemistry",
            claims: ["Điện phân nước tạo H2 và O2 theo tỉ lệ thể tích 2:1."],
            mp4DeepInspect: { freezeEvents: 0, duplicatePairs: 0 },
          });
          assert.equal(cleanReport.status, "PASS");
          assert.equal(cleanReport.issues.length, 0);

          const borderlineReport = runUnifiedContentVerification({
            topic: "Điện phân nước",
            domain: "chemistry",
            claims: ["Điện phân nước tạo H2 và O2 theo tỉ lệ thể tích 2:1."],
            mp4DeepInspect: { freezeEvents: 2, duplicatePairs: 3 },
          });
          assert.equal(borderlineReport.status, "WARN");
          assert.equal(borderlineReport.shouldAutoPublishToTikTok, true);
          assert.equal(borderlineReport.mediumCount, 1);
          assert.ok(
                      borderlineReport.issues.some(
                        (i) =>
                          i.layer === "visual_frame_qa" &&
                          i.severity === "Medium" &&
                          /freezeEvents=2, duplicatePairs=3/.test(i.message)
                      )
                    );

                    const legacy5_6Report = runUnifiedContentVerification({
                      topic: "Điện phân nước",
                      domain: "chemistry",
                      claims: ["Điện phân nước tạo H2 và O2 theo tỉ lệ thể tích 2:1."],
                      mp4DeepInspect: { freezeEvents: 5, duplicatePairs: 6 },
                    });
                    assert.equal(legacy5_6Report.status, "WARN");
                    assert.equal(legacy5_6Report.shouldAutoPublishToTikTok, true);
                    assert.equal(legacy5_6Report.mediumCount, 1);
              });

  it("flags visualFrameQa.layoutQa.truncatedCount > 0 as Medium visual_frame_qa issue listing samples", () => {
    const vqa: M811VisualFrameQaResult = {
      status: "WARN",
      openingLuma: 34.0,
      openingNotBlack: true,
      avgSceneDelta: 15.2,
      scenesVisuallyDistinct: true,
      motionDelta: 3.1,
      motionDetected: true,
      sampledTimestampsSec: [0, 1, 2.2, 3, 9, 15],
      layoutQa: {
        truncatedCount: 2,
        truncatedSamples: ["Phản ứng phân hạch dây chuyền trong lò", "Năng lượng liên kết riêng cực đại"],
      },
      warnings: ["Visual Frame QA: Render-time text truncation detected (2 sample(s))"],
      checkedAt: new Date().toISOString(),
    };

    const report = runUnifiedContentVerification({
      topic: "Phản ứng phân hạch hạt nhân",
      domain: "physics",
      claims: ["Phân hạch U-235 giải phóng năng lượng khoảng 200 MeV mỗi hạt nhân."],
      visualFrameQa: vqa,
    });

    assert.equal(report.status, "WARN");
    assert.equal(report.shouldAutoPublishToTikTok, true);
    assert.equal(report.mediumCount, 1);
    assert.ok(
          report.issues.some(
            (i) =>
              i.layer === "visual_frame_qa" &&
              i.severity === "Medium" &&
              i.message.includes("Phản ứng phân hạch dây chuyền trong lò") &&
              i.message.includes("Năng lượng liên kết riêng cực đại")
          ),
          `Expected Medium visual_frame_qa truncation issue with samples, got: ${JSON.stringify(report.issues)}`
        );
      });

      it("blocks VOICE_ONLY when audio fell back to music_only and records voice_and_music degradation as a warning", () => {
        const voiceOnly = runUnifiedContentVerification({
          topic: "Điện phân nước",
          domain: "chemistry",
          claims: ["Điện phân nước tạo H2 và O2 theo tỉ lệ thể tích 2:1."],
          audio: {
            requestedAudioMode: "voice_only",
            actualAudioMode: "music_only",
            voiceUsed: false,
            voiceAvailable: false,
            musicAvailable: true,
            narrationTracks: 0,
            musicTracks: 1,
            fallbackReason: "VOICE_UNAVAILABLE",
          },
        });
        assert.equal(voiceOnly.status, "BLOCKED");
        assert.equal(voiceOnly.shouldAutoPublishToTikTok, false);
        assert.ok(
          voiceOnly.issues.some(
            (i) =>
              i.layer === "audio_truthfulness" &&
              i.severity === "High" &&
              /VOICE_ONLY/.test(i.message)
          ),
          `Expected blocking audio_truthfulness issue, got: ${JSON.stringify(voiceOnly.issues)}`
        );

        const degraded = runUnifiedContentVerification({
          topic: "Điện phân nước",
          domain: "chemistry",
          claims: ["Điện phân nước tạo H2 và O2 theo tỉ lệ thể tích 2:1."],
          audio: {
            requestedAudioMode: "voice_and_music",
            actualAudioMode: "music_only",
            voiceUsed: false,
            voiceAvailable: false,
            musicAvailable: true,
            narrationTracks: 0,
            musicTracks: 1,
            fallbackReason: "VOICE_UNAVAILABLE",
          },
        });
        assert.equal(degraded.status, "WARN");
        assert.equal(degraded.shouldAutoPublishToTikTok, true);
        assert.ok(
          degraded.issues.some(
            (i) =>
              i.layer === "audio_truthfulness" &&
              i.severity === "Medium" &&
              /voice_and_music/.test(i.message) &&
              /music_only/.test(i.message)
          ),
          `Expected non-blocking audio degradation issue, got: ${JSON.stringify(degraded.issues)}`
        );
      });

      it("blocks invalid subtitle timing, duration mismatch, missing artifacts, and M8.8 critical failures", () => {
        const base = {
          topic: "Điện phân nước",
          domain: "chemistry",
          claims: ["Điện phân nước tạo H2 và O2 theo tỉ lệ thể tích 2:1."],
        };

        const badSubtitle = runUnifiedContentVerification({
          ...base,
          subtitleTiming: {
            cueCount: 1,
            malformedCues: 0,
            emptyCues: 0,
            lastCueEndSec: 41,
            expectedDurationSec: 40,
            actualDurationSec: 40,
            cuesPastDuration: true,
          },
        });
        assert.equal(badSubtitle.status, "BLOCKED");
        assert.ok(
          badSubtitle.issues.some(
            (i) => i.layer === "subtitle_timing" && i.severity === "High" && /Invalid subtitle timing/.test(i.message)
          ),
          `Expected blocking subtitle_timing issue, got: ${JSON.stringify(badSubtitle.issues)}`
        );

        const badDuration = runUnifiedContentVerification({
          ...base,
          durationSec: 38,
          expectedDurationSec: 40,
        });
        assert.equal(badDuration.status, "BLOCKED");
        assert.ok(
          badDuration.issues.some(
            (i) => i.layer === "duration_match" && i.severity === "High" && /Duration mismatch/.test(i.message)
          ),
          `Expected blocking duration_match issue, got: ${JSON.stringify(badDuration.issues)}`
        );

        const missingArtifact = runUnifiedContentVerification({
          ...base,
          expectedArtifacts: [
            { path: path.join(process.cwd(), "package.json"), required: true },
            { path: "/tmp/m811-definitely-missing-artifact.mp4", required: true },
          ],
        });
        assert.equal(missingArtifact.status, "BLOCKED");
        assert.ok(
          missingArtifact.issues.some(
            (i) => i.layer === "artifact_presence" && i.severity === "High" && /Missing expected artifact/.test(i.message)
          ),
          `Expected blocking artifact_presence issue, got: ${JSON.stringify(missingArtifact.issues)}`
        );

        const blockedM88 = runUnifiedContentVerification({
          ...base,
          m88QualityReport: {
            criticalIssues: [{ code: "M88_FAKE_CRITICAL" }],
            releaseGate: { decision: "BLOCKED" },
          },
        });
        assert.equal(blockedM88.status, "BLOCKED");
        assert.ok(
          blockedM88.issues.some(
            (i) => i.layer === "m88_quality_gate" && i.severity === "High"
          ),
          `Expected blocking m88_quality_gate issue, got: ${JSON.stringify(blockedM88.issues)}`
        );
      });
    });
