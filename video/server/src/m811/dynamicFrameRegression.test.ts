import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildM810SemanticTruth } from "../m810/skillRouter.js";
import { buildSceneMotionGraphics } from "../m89/motionGraphics.js";
import {
  auditVietnameseSubtitleCues,
  curatedBeatForScene,
  localizeSceneContent,
  splitKaraokeCaptionChunks,
} from "../m89/videoLocalization.js";
import {
  buildDesignPlan,
  maxVisualEventGapSec,
  validateDesignPlan,
  type DesignPlan,
} from "./designPlan.js";
import { adaptGhiPackageToTopicBrief, GHI_COFER_EXAMPLE_PACKAGE } from "./ghiTopicAdapter.js";
import { applyRepairActions, buildQaReport, planRepairActions } from "./qaReport.js";
import { buildTopicBrief } from "./topicBrief.js";
import type { M87ComposedExperience, M87ComposedScene } from "../m87/types.js";

/**
 * Hồi quy khung hình cứng (Abigail 2026-12-15 tối, video dơi 85s):
 * 15 cảnh nhưng 3 beat curated quay vòng 5 lần, panel gen/phân tử không
 * liên quan, caption vỡ cụm ("bổ / Sung"), renderer Python crash ở cảnh
 * >=4 (body_sense index tuple 3 phần tử) nên rơi xuống fallback tĩnh.
 * Chuẩn mới: sub-beat sự kiện hình mỗi ~1.2-2s, bố cục luân phiên >=3
 * mode, caption cụm nghĩa, QA chặn static/repeat/irrelevant.
 */

function batBrief() {
  const topic = "Dơi bị mù hoàn toàn? Echolocation và thị giác của dơi";
  const brief = buildTopicBrief({
    jobId: "job_bat_dynamic",
    selection: {
      selectedTopic: topic,
      normalizedTopic: topic,
      domain: "biology",
      language: "vi",
      sourcePriorityUsed: "USER_TOPIC_QUEUE",
      configuredBrandId: "mathbits",
      configuredNicheId: null,
      rationale: "dynamic frame regression",
      rotationUsed: false,
      trendingClaimed: false,
      candidatesEvaluated: [],
      selectedAt: new Date().toISOString(),
    },
    research: {
      topic,
      domain: "biology",
      establishedFacts: [
        "Hầu hết loài dơi có mắt hoạt động và nhìn được; ban đêm chúng bổ sung bằng siêu âm để định hướng trong bóng tối.",
        "Dơi phát sóng siêu âm, nghe echo dội lại từ vật cản và con mồi để suy ra khoảng cách cùng hình dạng, như một sonar sống.",
        "Sonar nhạy giúp dơi né vật thể rất nhỏ khi bay đêm; thành ngữ mù như dơi là sai về mặt sinh học.",
      ],
      modelAssumptions: [],
      uncertainties: [],
      sourceProvenance: [
        { sourceId: "src_bat", kind: "canonical_semantic_model", label: "bat", consulted: true },
      ],
      domainVerificationChecks: [
        { checkId: "bat_check", domain: "biology", statement: "echolocation", passed: true, basis: "canonical" },
      ],
      fabricatedCitations: false,
      completedAt: new Date().toISOString(),
    },
    semanticTruth: buildM810SemanticTruth(topic, "vi"),
    p1Semantic: null,
    p1SemanticValid: false,
    language: "vi",
  });
  return brief;
}

function batPlan(): { plan: DesignPlan; brief: ReturnType<typeof batBrief> } {
  const brief = batBrief();
  const plan = buildDesignPlan({
    brief,
    semanticTruth: buildM810SemanticTruth(brief.normalizedTopic, "vi"),
    durationTargetSec: 90,
    sceneCount: 15,
    formatOverride: "C_explainer_voice",
    audioMode: "voice_and_music",
  });
  assert.ok(plan, "bat plan must build");
  return { plan: plan!, brief };
}

describe("dynamic frame regression (bat live)", () => {
  it("caption cụm nghĩa không cắt bổ sung/hoạt động/vật thể/sinh học", () => {
    const scripts = [
      "Dơi bị mù? SAI! Chúng có mắt và nhìn được; ban đêm chúng bổ sung bằng siêu âm để nhìn không gian trong bóng tối!",
      "Chúng kêu siêu âm, nghe echo dội lại để biết khoảng cách và hình dạng. Mắt vẫn hoạt động, đặc biệt với loài dơi ăn quả!",
      "Sonar cực nhạy giúp chúng né vật thể nhỏ hơn sợi tóc. Thành ngữ sai, sinh học đúng!",
    ];
    for (const script of scripts) {
      const chunks = splitKaraokeCaptionChunks(script);
      const audit = auditVietnameseSubtitleCues(chunks.map((text) => ({ text })));
      assert.equal(audit.passed, true, `${chunks.join(" | ")} :: ${audit.splitPairs.join(",")}`);
      for (const chunk of chunks) {
        assert.ok(chunk.split(/\s+/).length >= 3, `mảnh cụt: "${chunk}"`);
        assert.ok(chunk.length <= 52, `caption tràn khung: "${chunk}"`);
      }
    }
  });

  it("curated beat tiến triển theo đoạn, không quay vòng 1-2-3 năm lần", () => {
    const beats = Array.from({ length: 15 }, (_, i) => curatedBeatForScene(i, 15, 3).beat);
    assert.deepEqual(beats, [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2]);
    const subs = Array.from({ length: 15 }, (_, i) => curatedBeatForScene(i, 15, 3).subBeat);
    assert.deepEqual(subs, [0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 0, 1, 2, 3, 4]);
  });

  it("localizeSceneContent 15 cảnh dơi: title/script tiến triển, không lặp beat", () => {
    const scenes = Array.from({ length: 15 }, (_, i) => ({
      sceneId: `scene-${i}`,
      title: `Scene ${i}`,
      purpose: "",
      durationSec: 6,
      conceptsCovered: [],
      narrationSegments: [],
      subtitleCues: [],
    })) as unknown as M87ComposedScene[];
    const experience = {
      topic: "Bats are blind myth echolocation",
      title: "Bats Blind Myth",
      domain: "biology",
      scenes,
    } as unknown as M87ComposedExperience;
    const localized = scenes.map((scene, i) => localizeSceneContent(scene, experience, i, "vi"));
    const titles = localized.map((l) => l.title);
    assert.equal(new Set(titles).size, 15, titles.join(" | "));
    const scripts = localized.map((l) => l.subtitleCues.map((c) => c.text).join(" "));
    assert.equal(new Set(scripts).size, 15, scripts.join(" || "));
    // Beat 1 (lầm tưởng) chỉ ở đoạn đầu, beat 3 (đời thường) chỉ ở đoạn cuối.
    assert.ok(/lầm tưởng/i.test(titles[0]!), titles[0]);
    assert.ok(!/lầm tưởng/i.test(titles[14]!), titles[14]);
  });

  it("planner: sub-beat events <=2.2s, >=3 layout, narration không lặp", () => {
    const { plan, brief } = batPlan();
    const v = validateDesignPlan(plan, brief);
    assert.equal(v.valid, true, v.errors.join("\n"));
    assert.ok(new Set(plan.scenes.map((s) => s.visual.layoutMode)).size >= 3);
    for (const scene of plan.scenes) {
      const span = scene.endSec - scene.startSec;
      assert.ok((scene.visual.events ?? []).length >= (span >= 3.5 ? 3 : 2), `scene ${scene.sceneIndex} thiếu events`);
      assert.ok(
        maxVisualEventGapSec(span, scene.visual.events) <= 2.2,
        `scene ${scene.sceneIndex} trống sự kiện ${maxVisualEventGapSec(span, scene.visual.events)}s`
      );
      for (const ev of scene.visual.events ?? []) assert.ok(ev.label.trim(), "event thiếu nhãn");
    }
    const narrations = plan.scenes.map((s) => s.narration ?? "").filter(Boolean);
    assert.equal(new Set(narrations).size, narrations.length, narrations.join(" || "));
    const captions = plan.scenes.flatMap((s) => s.captionCues);
    assert.equal(auditVietnameseSubtitleCues(captions).passed, true);
  });

  it("COFER generic vẫn có events/layout theo claim, không panel tĩnh", () => {
    const { topicBrief } = adaptGhiPackageToTopicBrief(GHI_COFER_EXAMPLE_PACKAGE, {
      jobId: "job_cofer_dynamic",
      rawTopic: GHI_COFER_EXAMPLE_PACKAGE.topic,
    });
    const plan = buildDesignPlan({
      brief: topicBrief,
      semanticTruth: buildM810SemanticTruth(GHI_COFER_EXAMPLE_PACKAGE.topic, "vi"),
      durationTargetSec: 90,
      sceneCount: 15,
      formatOverride: "C_explainer_voice",
      audioMode: "voice_and_music",
    });
    assert.ok(plan);
    assert.equal(validateDesignPlan(plan!, topicBrief).valid, true);
    assert.ok(new Set(plan!.scenes.map((s) => s.visual.layoutMode)).size >= 3);
    assert.ok(plan!.scenes.every((s) => (s.visual.events ?? []).length >= (s.endSec - s.startSec >= 3.5 ? 3 : 2)));
    const eventLabels = plan!.scenes.flatMap((s) => (s.visual.events ?? []).map((e) => e.label));
    assert.ok(eventLabels.some((l) => /56,70%|đô la/i.test(l)), eventLabels.join(" | "));
  });

  it("QA chặn static layout/event thưa/panel generic và repair sửa thật", () => {
    const { plan, brief } = batPlan();
    const broken: DesignPlan = structuredClone(plan);
    for (const scene of broken.scenes) {
      scene.visual.layoutMode = "mechanism_full";
      scene.visual.events = [];
      scene.visual.labels = ["THẾ HỆ 0", "THÍCH NGHI MAX 66.70"];
    }
    const qa = buildQaReport({ jobId: brief.jobId, topicBrief: brief, designPlan: broken });
    const codes = qa.issues.map((i) => i.code);
    assert.ok(codes.includes("STATIC_LAYOUT"), codes.join(","));
    assert.ok(codes.includes("LOW_VISUAL_EVENT_DENSITY"), codes.join(","));
    assert.ok(codes.includes("IRRELEVANT_GENERIC_LABEL"), codes.join(","));
    assert.notEqual(qa.decision, "publishable");

    const repair = planRepairActions(qa, broken, brief);
    const { plan: fixed, applied } = applyRepairActions(broken, repair.actions, brief);
    assert.ok(applied.length > 0, "repair phải áp được");
    assert.ok(new Set(fixed.scenes.map((s) => s.visual.layoutMode)).size >= 3);
    assert.ok(fixed.scenes.every((s) =>
      maxVisualEventGapSec(s.endSec - s.startSec, s.visual.events) <= 2.2));
    assert.ok(!fixed.scenes.some((s) => s.visual.labels.some((l) => /THẾ HỆ|THÍCH NGHI/.test(l))));
  });

  it("fallback lavfi: panel gen bị gỡ khỏi video dơi, header đúng echolocation", () => {
    const scene = {
      sceneId: "bat-scene-1",
      title: "Cơ chế echolocation",
      purpose: "Dơi phát sóng siêu âm và nghe echo",
      durationSec: 6,
      conceptsCovered: ["echolocation"],
      narrationSegments: [],
      subtitleCues: [{ cueId: "c1", sceneId: "bat-scene-1", segmentId: "n1", text: "Dơi phát sóng siêu âm", startSec: 0, endSec: 6, safeZone: "bottom_center", preservesNotation: true }],
      visualComposition: { visualizationType: "concept_explainer", primaryVisualElement: "bat" },
      interactionPoints: [],
      modelBinding: null,
    } as unknown as M87ComposedScene;
    const experience = {
      topic: "Bats are blind myth echolocation",
      title: "Bats Blind Myth",
      domain: "biology",
      scenes: [scene],
      controllerSessions: {},
      activeControllerSessionId: null,
    } as unknown as M87ComposedExperience;
    const graph = buildSceneMotionGraphics({
      experience,
      scene,
      sceneIndex: 4,
      totalScenes: 15,
      sceneDurationSec: 6,
      sceneStartOffsetSec: 24,
      totalDurationSec: 90,
      width: 1080,
      height: 1920,
      fps: 30,
      metrics: [["generation", "0"], ["bestFitness", "66.70"], ["averageFitness", "50"], ["bestBits", "110101"]],
      locale: "vi",
      visualLayout: "comparison_split",
      visualEvents: [
        { atSec: 0.2, kind: "reveal", label: "Mắt vẫn hoạt động" },
        { atSec: 1.7, kind: "wave", label: "Phát sóng siêu âm" },
        { atSec: 3.2, kind: "highlight", label: "Chạm vật cản" },
        { atSec: 4.7, kind: "arrow", label: "Echo dội lại tai" },
      ],
    });
    const texts = graph.renderedTexts.join(" | ");
    assert.ok(!/THẾ HỆ|THÍCH NGHI|CHUỖI GEN|CẤU TRÚC PHÂN TỬ/.test(texts), texts);
    assert.ok(/ECHOLOCATION|TRỌNG TÂM|Phát sóng siêu âm/.test(texts), texts);
  });

  it("renderer Python: sân khấu dơi + layout đổi hình thật theo pha/cảnh", (t) => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const renderer = path.resolve(here, "../m89/viralMotionRenderer.py");
    const script = `
import importlib.util, sys
spec = importlib.util.spec_from_file_location("vmr", ${JSON.stringify(renderer)})
mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
from PIL import Image, ImageDraw
fonts = mod.build_fonts(0.5)
def frame(scene_idx, t_norm, layout, diagram="body_sense", grammar="flow"):
    img = Image.new("RGB", (540, 760), (5, 8, 20))
    draw = ImageDraw.Draw(img)
    meta = {
        "conceptCards": ["Echolocation: phát sóng", "Mắt vẫn hoạt động", "Né vật thể nhỏ"],
        "conceptCenter": "Dơi + siêu âm",
        "diagramType": diagram,
        "visualGrammar": grammar,
        "visualLabels": [],
        "eyePath": None,
        "layoutMode": layout,
        "durationSec": 6,
        "visualEvents": [
            {"atSec": 0.2, "kind": "reveal", "label": "Mắt vẫn hoạt động"},
            {"atSec": 1.7, "kind": "wave", "label": "Phát sóng siêu âm"},
            {"atSec": 3.2, "kind": "highlight", "label": "Chạm vật cản"},
            {"atSec": 4.7, "kind": "arrow", "label": "Echo dội lại"},
        ],
    }
    mod.draw_concept_stage(draw, (20, 20, 520, 740), t_norm * 6, t_norm, scene_idx, (56, 189, 248), fonts, meta)
    return img
def diff(a, b):
    pa, pb = list(a.getdata()), list(b.getdata())
    return sum(1 for x, y in zip(pa, pb) if x != y) / len(pa)
# Cảnh >=4 không crash (bug tuple index ca dơi) và pha cơ chế đổi hình.
early = frame(4, 0.08, "mechanism_full")
mid = frame(4, 0.55, "mechanism_full")
late = frame(14, 0.92, "mechanism_full")
assert diff(early, mid) > 0.01, diff(early, mid)
assert diff(mid, late) > 0.01, diff(mid, late)
# Layout đổi composition thật.
split = frame(5, 0.55, "comparison_split")
steps = frame(6, 0.55, "step_build")
zoom = frame(7, 0.92, "zoom_callout")
assert diff(mid, split) > 0.02, diff(mid, split)
assert diff(mid, steps) > 0.02, diff(mid, steps)
assert diff(late, zoom) > 0.005, diff(late, zoom)
# Generic COFER ratio: cột + nhãn claim, không số bịa 58,62.
img = Image.new("RGB", (540, 760), (5, 8, 20)); draw = ImageDraw.Draw(img)
mod._draw_generic_grammar_stage(draw, (20, 20, 520, 740), 3.0, 0.6, 2, fonts,
    "ratio_area", ["Tỷ trọng đô la"], "Đô la", None, ["Đô la 56,70% · 2026Q2", "Euro 20,60%"])
print("renderer-probe-ok")
`;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dynamic-frame-"));
    const scriptPath = path.join(tmp, "probe.py");
    fs.writeFileSync(scriptPath, script, "utf8");
    try {
      const out = execFileSync("python3", [scriptPath], { encoding: "utf8", timeout: 60_000 });
      assert.ok(out.includes("renderer-probe-ok"), out);
    } catch (err) {
      const msg = String((err as { stdout?: string; stderr?: string }).stderr ?? err);
      if (/No module named '(PIL|numpy)'/.test(msg)) {
        t.skip("PIL/numpy không có trong môi trường test này");
        return;
      }
      throw new Error(`renderer probe failed: ${msg}`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
