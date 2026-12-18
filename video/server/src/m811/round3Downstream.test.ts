import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { execFileSync } from "node:child_process";
import {
  buildQaReport,
  payoffStatLeaks,
  planRepairActions,
  applyRepairActions,
} from "./qaReport.js";
import type { DesignPlan } from "./designPlan.js";
import {
  gateStatPillsForScene,
  planSceneIndexForComposeScene,
  resolveAnchorBadgeForScene,
  resolvePayoffStatGate,
} from "../m89/viralMotionBridge.js";
import {
  auditCaptionCueFragments,
  auditVietnameseSubtitleCues,
  expandCaptionCuesToKaraoke,
  splitKaraokeCaptionChunks,
} from "../m89/videoLocalization.js";

/**
 * Contract vòng 3 downstream: QA không còn chấm payoffEarly<=2s là PASS,
 * bridge stat pill/anchorBadge tôn trọng gate payoff, caption chunker
 * downstream không phá từ ghép plan đã bảo vệ.
 */

function lightningPlan(overrides: Partial<DesignPlan> = {}): DesignPlan {
  const scene = (
    sceneIndex: number,
    startSec: number,
    labels: string[]
  ): DesignPlan["scenes"][number] => ({
    sceneIndex,
    startSec,
    endSec: startSec + 10,
    objective: "kênh plasma sét giãn nở tạo sóng xung kích",
    claimIds: ["claim_core"],
    visual: {
      kind: "domain_simulation",
      description: "kênh plasma sét",
      onScreenText: labels,
      grammar: "force_motion",
      labels,
      layoutMode: "mechanism_full",
      mechanism: {
        primitive: "process_flow",
        claimId: "claim_core",
        elements: ["kênh plasma sét", "quang cầu Mặt Trời"],
        process: "không khí bị ion hóa giãn nở đột ngột",
      },
      textAnchors: [{
        text: "Kênh plasma sét giãn nở đột ngột",
        element: "kênh plasma sét",
        mechanism: "không khí bị ion hóa",
        claimId: "claim_core",
      }],
      events: [],
    },
    narration: null,
    captionCues: [],
    eyePath: {
      focalZone: "center", focalPoint: { x: 0.5, y: 0.44 },
      motionKind: "sweep", motionDirection: "left_to_right",
      captionAnchor: "lower_center", rationale: "Mắt bám sweep",
    },
    overlayTexts: [],
    musicCue: null,
    transition: "cut",
  });
  return {
    schemaVersion: "design-plan.v1",
    jobId: "job_round3_downstream",
    topicBriefRef: "job_round3_downstream",
    format: "B_hook_board",
    representation: "domain_simulation",
    rendererBinding: { engine: "viral", modelId: null, fallbackEngine: null },
    durationTargetSec: 30,
    hook: {
      text: "Vì sao sét nóng hơn Mặt Trời?",
      visual: "kênh plasma sét",
      claimId: "claim_core",
      promise: "so sánh nhiệt độ",
    },
    payoff: {
      text: "Kênh sét 30.000 K, quang cầu 5.772 K.",
      claimId: "claim_core",
      atSec: 20,
    },
    loopOrCommentPrompt: "Bạn đoán chênh mấy lần?",
    scenes: [
      scene(0, 0, ["Nhiệt độ kênh sét ? K"]),
      scene(1, 10, ["Nhiệt độ quang cầu ? K"]),
      scene(2, 20, ["Nhiệt độ kênh sét 30.000 K", "Nhiệt độ quang cầu 5.772 K"]),
    ],
    overlayCues: [
      { fromSec: 20, toSec: 22, text: "Kênh sét 30.000 K", role: "milestone" },
    ],
    milestones: [
      { text: "Kênh sét 30.000 K", claimId: "claim_core", atSec: 20, durationSec: 2 },
    ],
    anchorBadge: {
      text: "Kênh sét 30.000 K",
      claimId: "claim_core",
      zone: "upper_right",
      startSec: 20,
      placeholderText: "?",
    },
    payoffEarly: {
      text: "Kênh sét 30.000 K, quang cầu 5.772 K.",
      claimId: "claim_core",
      atSec: 20,
    },
    challengeEnding: { text: "Thử thách: đổi số thì sao?", claimId: "claim_core" },
    audio: { mode: "music_only", voiceId: null, musicPolicy: "local_attributed", loudnessTargetLufs: -14 },
    cover: { title: "Sét nóng cỡ nào", subtitle: null },
    captionPost: { text: "Sét nóng cỡ nào?", hashtags: ["#MathBits", "#STEM", "#Set"] },
    accuracyNotes: [],
    confidence: 0.9,
    provenance: [],
    createdAt: new Date().toISOString(),
    ...overrides,
  } as DesignPlan;
}

function gateCheck(plan: DesignPlan) {
  const report = buildQaReport({ jobId: plan.jobId, designPlan: plan });
  const check = report.dimensions
    .flatMap((d) => d.checks)
    .find((c) => c.checkId === "payoff_stat_gate");
  assert.ok(check, "payoff_stat_gate check phải tồn tại");
  return { report, check: check! };
}

describe("round3 downstream — qaReport payoff stat gate", () => {
  it("plan gate đúng: PASS, không issue PAYOFF_STAT_LEAK", () => {
    const plan = lightningPlan();
    assert.deepEqual(payoffStatLeaks(plan), []);
    const { report, check } = gateCheck(plan);
    assert.equal(check.status, "PASS", check.evidence);
    assert.ok(!report.issues.some((i) => i.code === "PAYOFF_STAT_LEAK"));
  });

  it("payoffEarly <=2s chứa stat payoff: FAIL + issue, không còn PASS như vòng cũ", () => {
    const plan = lightningPlan({
      payoffEarly: {
        text: "Kênh sét 30.000 K, quang cầu 5.772 K.",
        claimId: "claim_core",
        atSec: 1,
      },
    });
    const { report, check } = gateCheck(plan);
    assert.equal(check.status, "FAIL", check.evidence);
    const issue = report.issues.find((i) => i.code === "PAYOFF_STAT_LEAK");
    assert.ok(issue, JSON.stringify(report.issues));
    assert.equal(issue!.severity, "error");
    assert.equal(issue!.autoRepairable, true);
    assert.notEqual(report.decision, "publishable");
  });

  it("anchorBadge thiếu startSec/placeholder + nhãn scene lộ sớm: FAIL, repair mask/dời về mốc payoff", () => {
    const plan = lightningPlan({
      anchorBadge: {
        text: "Kênh sét 30.000 K",
        claimId: "claim_core",
        zone: "upper_right",
      },
    });
    plan.scenes[0]!.visual.labels = ["Nhiệt độ kênh sét 30.000 K"];
    plan.scenes[0]!.visual.onScreenText = ["Nhiệt độ kênh sét 30.000 K"];
    plan.overlayCues = [
      { fromSec: 0, toSec: 2, text: "Kênh sét 30.000 K", role: "milestone" },
    ];
    const { report, check } = gateCheck(plan);
    assert.equal(check.status, "FAIL", check.evidence);
    assert.ok(payoffStatLeaks(plan).length >= 3, payoffStatLeaks(plan).join("; "));

    const { actions } = planRepairActions(report, plan, null);
    const gateAction = actions.find((a) => a.kind === "payoff_stat_gate");
    assert.ok(gateAction, JSON.stringify(actions));
    const { plan: repaired, applied } = applyRepairActions(plan, [gateAction!], null);
    assert.equal(applied.length, 1);
    assert.deepEqual(payoffStatLeaks(repaired), []);
    assert.equal(repaired.anchorBadge!.startSec, 20);
    assert.equal(repaired.anchorBadge!.placeholderText, "?");
    assert.ok(repaired.scenes[0]!.visual.labels[0]!.includes("? K"));
    assert.ok(repaired.overlayCues[0]!.fromSec >= 20);
    assert.equal(gateCheck(repaired).check.status, "PASS");
  });
});

describe("round3 downstream — viralMotionBridge stat pill gate", () => {
  const curatedPills: Array<[string, string]> = [
    ["T SÉT", "≈ 30.000 K"],
    ["T MẶT TRỜI", "≈ 5.772 K"],
    ["ΔT", "Gấp ≈ 5×"],
  ];

  it("gate tường minh anchorBadge: pill mask ? trước startSec, hiện thật từ startSec", () => {
    const gate = resolvePayoffStatGate({
      anchorBadge: { text: "Kênh sét 30.000 K", startSec: 20, placeholderText: "?" },
      payoffText: "Kênh sét 30.000 K, quang cầu 5.772 K.",
      totalDurationSec: 30,
    });
    assert.ok(gate);
    assert.equal(gate!.gateSec, 20);
    const early = gateStatPillsForScene(curatedPills, gate, 0);
    assert.ok(!JSON.stringify(early).includes("30.000"), JSON.stringify(early));
    assert.ok(!JSON.stringify(early).includes("5.772"), JSON.stringify(early));
    assert.ok(early.some(([, v]) => v.includes("?")), JSON.stringify(early));
    const late = gateStatPillsForScene(curatedPills, gate, 20);
    assert.deepEqual(late, curatedPills);
  });

  it("caller chưa truyền timing: suy gate từ nhãn plan đã mask, không lộ frame đầu", () => {
    const gate = resolvePayoffStatGate({
      planLabelScenes: [
        ["Nhiệt độ kênh sét ? K"],
        ["Nhiệt độ quang cầu ? K"],
        ["Nhiệt độ kênh sét 30.000 K", "Nhiệt độ quang cầu 5.772 K"],
      ],
      totalDurationSec: 30,
    });
    assert.ok(gate);
    assert.equal(gate!.source, "masked_plan_labels");
    assert.equal(gate!.gateSec, 20);
    const early = gateStatPillsForScene(curatedPills, gate, 0);
    assert.ok(!JSON.stringify(early).includes("30.000"), JSON.stringify(early));
    // Nhãn đã mask giữ nguyên "?" (không bị pill curated ghi đè số thật).
    assert.deepEqual(
      gateStatPillsForScene([["SỐ LIỆU", "Nhiệt độ kênh sét ? K"]], gate, 0),
      [["SỐ LIỆU", "Nhiệt độ kênh sét ? K"]]
    );
  });

  it("anchorBadge theo scene: placeholder ? trước startSec, text thật sau; thiếu startSec vẫn gate", () => {
    const badge = {
      text: "Kênh sét 30.000 K", zone: "upper_right",
      startSec: 20, placeholderText: "?",
    };
    assert.deepEqual(resolveAnchorBadgeForScene(badge, null, 0), {
      text: "?", placeholder: true, startSec: 20, zone: "upper_right",
    });
    assert.equal(resolveAnchorBadgeForScene(badge, null, 20)!.text, badge.text);
    assert.equal(resolveAnchorBadgeForScene(badge, null, 20)!.placeholder, false);

    const gate = resolvePayoffStatGate({
      payoffAtSec: 20,
      payoffText: "Kênh sét 30.000 K.",
      totalDurationSec: 30,
    });
    const noStart = resolveAnchorBadgeForScene(
      { text: "Kênh sét 30.000 K" }, gate, 0);
    assert.equal(noStart!.text, "?");
    assert.equal(noStart!.placeholder, true);
  });

  it("resample nhãn plan theo tỉ lệ: scene compose sớm không lấy nhãn payoff cuối plan", () => {
    // Plan 5 scene, compose 15 scene: clamp cũ cho scene 4 nhãn payoff.
    assert.equal(planSceneIndexForComposeScene(4, 15, 5), 1);
    assert.equal(planSceneIndexForComposeScene(0, 15, 5), 0);
    assert.equal(planSceneIndexForComposeScene(14, 15, 5), 4);
    assert.equal(planSceneIndexForComposeScene(2, 3, 3), 2);
  });
});

describe("round3 downstream — caption chunker bảo vệ từ ghép", () => {
  it("không tách đột ngột/sóng xung kích/ion hóa, không chunk bắt đầu mảnh từ", () => {
    const chunks = splitKaraokeCaptionChunks(
      "Không khí bị ion hóa giãn nở đột ngột, tạo sóng xung kích lan ra thành tiếng sấm vang khắp bầu trời đêm"
    );
    assert.ok(chunks.length >= 2, chunks.join(" | "));
    assert.ok(chunks.some((c) => c.toLowerCase().includes("đột ngột")), chunks.join(" | "));
    assert.ok(chunks.some((c) => c.toLowerCase().includes("sóng xung kích")), chunks.join(" | "));
    assert.ok(chunks.some((c) => c.toLowerCase().includes("ion hóa")), chunks.join(" | "));
    assert.ok(!chunks.some((c) => /^(ngột|kích|hóa|trời)\b/i.test(c)), chunks.join(" | "));
    assert.equal(
      auditVietnameseSubtitleCues(chunks.map((text) => ({ text }))).passed,
      true,
      chunks.join(" | ")
    );
    assert.deepEqual(auditCaptionCueFragments(chunks.map((text) => ({ text }))), []);
  });

  it("cue đã qua chunker plan giữ nguyên biên + timing khi expand karaoke", () => {
    const planCues = [
      { startSec: 0, endSec: 2, text: "Sóng xung kích lan ra thành tiếng sấm" },
      { startSec: 2, endSec: 4, text: "Không khí bị ion hóa giãn nở" },
    ];
    assert.deepEqual(expandCaptionCuesToKaraoke(planCues), planCues);
    assert.deepEqual(
      splitKaraokeCaptionChunks("Sóng xung kích lan ra thành tiếng sấm"),
      ["Sóng xung kích lan ra thành tiếng sấm"]
    );
  });

  it("cue dài chưa chunk vẫn cắt, audit bắt chunk mảnh từ", () => {
    const chunks = splitKaraokeCaptionChunks(
      "Kênh plasma sét nóng hơn quang cầu Mặt Trời rất nhiều lần trong khoảnh khắc phóng điện cực mạnh"
    );
    assert.ok(chunks.length >= 2, chunks.join(" | "));
    assert.ok(!chunks.some((c) => /^(ngột|kích|hóa|trời)\b/i.test(c)), chunks.join(" | "));
    assert.ok(
      auditCaptionCueFragments([{ text: "Ngột tạo sóng xung" }]).length > 0);
    assert.ok(
      auditCaptionCueFragments([{ text: "Kích đó là tiếng sấm" }]).length > 0);
  });
});

describe("round3 downstream — renderer Python anchorBadge frame fixture", () => {
  it("payload/per-scene badge: placeholder ? trước startSec, text thật từ startSec trên frame tĩnh", (t) => {
    const py = [
      "import sys",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "spec = {'anchorBadge': {'text': 'Kênh sét 30.000 K', 'zone': 'upper_right',",
      "        'startSec': 20, 'placeholderText': '?'}, 'payoffGateSec': 20}",
      "scene_early = {'anchorBadge': {'text': '?', 'placeholder': True, 'startSec': 20, 'zone': 'upper_right'}}",
      "scene_late = {'anchorBadge': {'text': 'Kênh sét 30.000 K', 'placeholder': False, 'startSec': 20, 'zone': 'upper_right'}}",
      "# Resolve theo thời gian frame: ngay trước startSec vẫn placeholder.",
      "assert v.resolve_anchor_badge_display(spec, scene_early, 0)['text'] == '?'",
      "assert v.resolve_anchor_badge_display(spec, scene_early, 19.99)['placeholder'] is True",
      "assert v.resolve_anchor_badge_display(spec, scene_early, 20)['text'] == 'Kênh sét 30.000 K'",
      "# Chỉ per-scene (không payload toàn cục) vẫn hiện placeholder đã gate.",
      "assert v.resolve_anchor_badge_display({}, scene_early, 0)['text'] == '?'",
      "assert v.resolve_anchor_badge_display({}, scene_late, 25)['placeholder'] is False",
      "# Badge thiếu startSec gate theo payoffGateSec; placeholder rỗng = ẩn.",
      "gated = {'anchorBadge': {'text': 'Kênh sét 30.000 K', 'placeholderText': '?'}, 'payoffGateSec': 20}",
      "assert v.resolve_anchor_badge_display(gated, None, 0)['text'] == '?'",
      "hidden = {'anchorBadge': {'text': 'Kênh sét 30.000 K', 'startSec': 20, 'placeholderText': ''}}",
      "assert v.resolve_anchor_badge_display(hidden, None, 0) is None",
      "assert v.resolve_anchor_badge_display({}, {}, 0) is None",
      "# Frame tĩnh 1080x1920: vẽ badge trong stage, chữ đã vẽ + pixel đổi.",
      "fonts = v.build_fonts(1.0)",
      "stage = (59, 330, 988, 1184)",
      "frames = {}",
      "for label, scene, tsec in [('early', scene_early, 0), ('late', scene_late, 25)]:",
      "    v._reset_renderer_text_state()",
      "    im = Image.new('RGB', (1080, 1920), (10, 17, 34))",
      "    shown = v.draw_anchor_badge(ImageDraw.Draw(im), spec, scene, tsec, stage, fonts, (34, 211, 238))",
      "    frames[label] = (im, shown, list(v._DRAWN_TEXTS), list(v._LABEL_BOXES))",
      "assert frames['early'][1] == '?' and frames['early'][2] == ['?'], frames['early']",
      "assert frames['late'][1] == 'Kênh sét 30.000 K', frames['late']",
      "assert frames['late'][2] == ['Kênh sét 30.000 K'], frames['late']",
      "for label in ('early', 'late'):",
      "    box = frames[label][3][0]",
      "    assert stage[0] <= box[0] and box[2] <= stage[2] and stage[1] <= box[1] and box[3] <= stage[3], (label, box)",
      "# Badge thật rộng hơn placeholder và pixel vùng badge khác frame sớm.",
      "assert frames['late'][3][0][2] - frames['late'][3][0][0] > frames['early'][3][0][2] - frames['early'][3][0][0]",
      "crop_e = frames['early'][0].crop((650, 330, 988, 420))",
      "crop_l = frames['late'][0].crop((650, 330, 988, 420))",
      "assert list(crop_e.getdata()) != list(crop_l.getdata())",
      "print('OK_ANCHOR_BADGE')",
    ].join("\n");
    let out = "";
    try {
      out = execFileSync("python3", ["-c", py], {
        cwd: process.cwd(),
        encoding: "utf8",
        timeout: 120_000,
      });
    } catch (e) {
      const msg = String((e as { stdout?: string }).stdout ?? e);
      if (msg.includes("SKIP:")) return t.skip(msg.trim());
      throw e;
    }
    if (out.includes("SKIP:")) return t.skip(out.trim());
    assert.match(out, /OK_ANCHOR_BADGE/);
  });
});
