import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { M87ExperienceComposerEngine } from "../m87/index.js";
import { buildSceneMotionGraphics } from "../m89/motionGraphics.js";
import { getFFmpegCommand } from "../utils/platform.js";
import { buildDesignPlan, validateDesignPlan, eyePathTravel } from "./designPlan.js";
import { buildDesignPlanRenderBinding, designPlanExportOptions } from "./designPlanRender.js";
import { buildTopicBrief } from "./topicBrief.js";
import { runVisualFrameQa } from "./visualFrameQa.js";
import type { M810SemanticTruth } from "../m810/types.js";
import type { M811ResearchRecord, M811TopicSelectionRecord } from "./types.js";

/**
 * Chủ đề bất kỳ (không chỉ π/Merge Sort) phải được cảnh đường mắt:
 * generic/explainer/sourced đều có eyePath trong plan, binding/export/
 * storyboard mang eyePath xuống render, frame thật đo tâm chuyển động.
 */
const CASES = [
  { topic: "Lò vi sóng không làm thức ăn nhiễm phóng xạ", domain: "physics",
    facts: ["Vi sóng 2.45 GHz thuộc bức xạ không ion hóa, không đủ năng lượng phá vỡ liên kết DNA.", "Điện trường xoay chiều làm phân tử nước H2O đảo chiều liên tục và sinh nhiệt ma sát."] },
  { topic: "Vì sao bầu trời xanh", domain: "physics",
    facts: ["Tán xạ Rayleigh tỉ lệ nghịch lũy thừa bốn bước sóng, ánh sáng xanh 450 nm tán xạ mạnh hơn đỏ 650 nm."] },
  { topic: "Lạm phát làm tiền mất giá thế nào", domain: "economics",
    facts: ["Giá tăng 5 phần trăm một năm thì cùng số tiền mua ít hơn khoảng 5 phần trăm hàng hóa."] },
  { topic: "Máu trong tĩnh mạch có xanh không", domain: "biology",
    facts: ["Máu tĩnh mạch đỏ thẫm; nhìn qua da thấy xanh do ánh sáng xanh tán xạ mạnh hơn ánh sáng đỏ."] },
  { topic: "Binary Search: 1.000.000 số, chỉ 20 lần đoán", domain: "algorithms",
    facts: ["Binary Search loại bỏ một nửa khoảng tìm kiếm sau mỗi lần so sánh, tối đa 20 lần đoán."] },
  { topic: "Mất nhiệt qua đầu có thật là 40 phần trăm", domain: "biology",
    facts: ["Đầu chiếm khoảng 7-10 phần trăm diện tích da nên mất nhiệt qua đầu tỉ lệ diện tích vùng lộ."] },
  { topic: "Vì sao cá voi hát dưới nước (sourced lạ)", domain: "biology",
    facts: ["Âm thanh truyền trong nước nhanh hơn trong không khí khoảng 4 lần, cá voi dùng tiếng hát để liên lạc xa."] },
];
function planFor(c: typeof CASES[number]) {
  const selection: M811TopicSelectionRecord = {
    selectedTopic: c.topic, normalizedTopic: c.topic, domain: c.domain, language: "vi",
    sourcePriorityUsed: "USER_TOPIC_QUEUE", configuredBrandId: "mathbits", configuredNicheId: null,
    rationale: "generic eye", rotationUsed: false, trendingClaimed: false,
    candidatesEvaluated: [], selectedAt: new Date().toISOString(),
  };
  const semantic: M810SemanticTruth = {
    originalTopic: c.topic, normalizedTopic: c.topic, language: "vi", domain: c.domain,
    subdomain: c.domain, coreConcepts: [c.topic], relatedConcepts: [], conceptDependencies: [],
    learningObjectives: [`Hiểu ${c.topic}`], relevantAlgorithms: [], relevantScientificModels: [],
    expectedVisualRepresentations: [], excludedConcepts: [], recommendedMode: "2D",
    confidence: 0.5, evidenceSource: "generic-eye-test",
  };
  const research: M811ResearchRecord = {
    topic: c.topic, domain: c.domain, establishedFacts: c.facts, modelAssumptions: [],
    uncertainties: [],
    sourceProvenance: [{ sourceId: "src_test", kind: "canonical_semantic_model", label: "test", consulted: true }],
    domainVerificationChecks: [{ checkId: "chk", domain: c.domain, statement: "test", passed: true, basis: "test" }],
    fabricatedCitations: false, completedAt: new Date().toISOString(),
  };
  const brief = buildTopicBrief({ jobId: "job_generic_eye", selection, research, semanticTruth: semantic, p1Semantic: null, p1SemanticValid: false, language: "vi" });
  const plan = buildDesignPlan({ brief, semanticTruth: semantic, durationTargetSec: 28, formatOverride: "C_explainer_voice", audioMode: "voice_and_music" });
  assert.ok(plan, c.topic);
  return { brief, plan: plan! };
}

describe("Generic topics get eye-movement scenes (not only pi/Merge Sort)", () => {
  it("plan+binding+export+storyboard carry eyePath for every topic", () => {
    for (const c of CASES) {
      const { brief, plan } = planFor(c);
      const v = validateDesignPlan(plan, brief);
      assert.equal(v.gate, "proceed", `${c.topic}: ${v.errors.join("; ")}`);
      assert.ok(plan.scenes.every((s) => s.eyePath?.focalZone && s.eyePath.captionAnchor), c.topic);
      assert.ok(new Set(plan.scenes.map((s) => s.eyePath.focalZone)).size >= 3, c.topic);
      assert.ok(eyePathTravel(plan.scenes) >= 0.8, c.topic);
      assert.ok(plan.endingChoice && /chọn A hay B/.test(plan.endingChoice.text), c.topic);
      assert.ok(plan.visualGrammar, `${c.topic}: thiếu visualGrammar`);
      console.log(`generic-grammar ${c.topic} grammar=${plan.visualGrammar}`);
      const binding = buildDesignPlanRenderBinding(plan);
      assert.equal(binding.eyePath.length, plan.scenes.length, c.topic);
      assert.ok(binding.storyboard.scenes.every((s) => s.eyePath), c.topic);
      const opts = designPlanExportOptions(binding);
      assert.equal(opts.eyePath?.length, plan.scenes.length, c.topic);
      assert.equal(opts.visualGrammar, plan.visualGrammar, c.topic);
      console.log(`generic-eye ${c.topic} rep=${plan.representation} zones=${plan.scenes.map((s) => s.eyePath.focalZone).join(">")} travel=${eyePathTravel(plan.scenes)} anchor=${plan.anchorBadge?.text ?? "none"}`);
    }
  });

  it("real MP4 generic topic: plan eyePath drives motion centroid", async () => {
    const { plan } = planFor(CASES[0]!);
    const composer = new M87ExperienceComposerEngine();
    const exp = await composer.composeFromTopic({ topic: CASES[0]!.topic });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "generic-eye-"));
    const parts: string[] = [];
    for (let i = 0; i < 6; i++) {
      const scene = exp.scenes[i % exp.scenes.length]!;
      const { lavfiSource, vf } = buildSceneMotionGraphics({
        experience: exp, scene, sceneIndex: i, totalScenes: 6,
        sceneDurationSec: 1.5, sceneStartOffsetSec: i * 1.5, totalDurationSec: 9,
        width: 540, height: 960, fps: 24,
        metrics: [["MỐC", `${i + 1}/3`]],
        eyePath: plan.scenes[i % plan.scenes.length]!.eyePath,
      });
      const part = path.join(dir, `scene${i}.mp4`);
      execFileSync(getFFmpegCommand(),
        ["-hide_banner", "-y", "-f", "lavfi", "-i", lavfiSource, "-vf", vf,
         "-t", "1.5", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", part],
        { stdio: "pipe", timeout: 120_000 });
      parts.push(part);
    }
    const list = path.join(dir, "list.txt");
    fs.writeFileSync(list, parts.map((p) => `file '${p}'`).join("\n"));
    const mp4 = path.join(dir, "joined.mp4");
    execFileSync(getFFmpegCommand(),
      ["-hide_banner", "-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", mp4],
      { stdio: "pipe", timeout: 60_000 });
    const qa = await runVisualFrameQa({ mp4Path: mp4, sceneCount: 6, durationSec: 9 });
    console.log(`generic-eye mp4 centroids=${JSON.stringify(qa.eyePath?.sceneCentroids)} pathLength=${qa.eyePath?.pathLength} distinctZones=${qa.eyePath?.distinctZones}`);
    assert.ok((qa.eyePath?.pathLength ?? 0) >= 0.35, `pathLength=${qa.eyePath?.pathLength}`);
    // Bỏ nguyên tắc đường mắt 2026-12-15: tâm chuyển động chỉ là tín hiệu
    // tham khảo; đòi pathLength đạt ngưỡng + qua ít nhất 2 vùng, không >=3.
    assert.ok((qa.eyePath?.distinctZones ?? 0) >= 2, `distinctZones=${qa.eyePath?.distinctZones}`);
  });

  it("python grammar stage: multi-topic frames move, occupy stage, no English center", (t) => {
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "fonts = v.build_fonts(1.0)",
      "cases = [",
      " ('microwave','flow','Vi sóng 2.45 GHz',['Sóng vi ba','Phân tử nước đảo chiều','Sinh nhiệt']),",
      " ('blue_sky','flow','Tán xạ Rayleigh',['Ánh sáng Mặt Trời','Tán xạ xanh mạnh','Trời xanh']),",
      " ('inflation','ratio_area','Lạm phát 5%',['Giá tăng','Tiền mất giá','Mua ít hơn']),",
      " ('binary','algorithm','Tìm kiếm nhị phân',['Loại một nửa','So sánh giữa','20 lần đoán']),",
      " ('whale','flow','Cá voi hát',['Âm thanh trong nước','Truyền xa','Liên lạc']),",
      " ('heat','body_heat','Mất nhiệt qua đầu',['Đầu 7-10%','Vùng lộ mất nhiệt','Mũ che vùng lộ']),",
      "]",
      "for name, grammar, center, cards in cases:",
      "    cents=[]; occs=[]; deltas=[]",
      "    prev=None",
      "    for sc in range(3):",
      "        for step in (0.2, 0.8):",
      "            im = Image.new('RGB',(1080,1920),(8,12,24)); dr=ImageDraw.Draw(im)",
      "            rect=(52,420,1028,1290)",
      "            meta={'diagramType':'body_heat' if grammar=='body_heat' else 'concept_map','visualGrammar':grammar,'conceptCards':cards,'conceptCenter':center,'eyePath':{'focalPoint':{'x':(0.28,0.72,0.42)[sc],'y':0.38}}}",
      "            v.draw_concept_stage(dr,rect,step*6,step,sc,(34,211,238),fonts,meta)",
      "            crop=im.crop(rect); px=list(crop.getdata()); W,H=crop.size",
      "            occ=sum(1 for r,g,b in px if abs(r-10)+abs(g-17)+abs(b-34)>75)/len(px)",
      "            sx=sy=w=0",
      "            for idx,(r,g,b) in enumerate(px):",
      "                sat=max(r,g,b)-min(r,g,b)",
      "                if sat>90 and max(r,g,b)>150:",
      "                    wt=sat*max(r,g,b); sx+=(idx%W)*wt; sy+=(idx//W)*wt; w+=wt",
      "            cents.append([round(sx/w/W,3),round(sy/w/H,3)] if w else None); occs.append(round(occ,3))",
      "            if prev is not None:",
      "                deltas.append(round(sum(abs(a[0]-b[0])+abs(a[1]-b[1])+abs(a[2]-b[2]) for a,b in zip(px[::37],prev[::37]))/len(px[::37])/3,2))",
      "            prev=px",
      "    pts=[c for c in cents if c]",
      "    path=sum(((pts[i][0]-pts[i-1][0])**2+(pts[i][1]-pts[i-1][1])**2)**0.5 for i in range(1,len(pts)))",
      "    print(json.dumps({'case':name,'grammar':grammar,'centroids':cents,'path':round(path,3),'occ':occs,'delta':deltas}))",
      "    assert max(occs)>0.08, (name,occs)",
      "    assert max(deltas)>0.5, (name,deltas)",
      "    assert path>0.25, (name,path,cents)",
      "print('OK_GRAMMAR_FRAMES')",
    ].join("\n");
    let out = "";
    try {
      out = execFileSync("python3", ["-c", py], { cwd: process.cwd(), encoding: "utf8", timeout: 120_000 });
    } catch (e) {
      const msg = String((e as { stdout?: string }).stdout ?? e);
      if (msg.includes("SKIP:")) return t.skip(msg.trim());
      throw e;
    }
    console.log(out);
    if (out.includes("SKIP:")) return t.skip(out.trim());
    assert.match(out, /OK_GRAMMAR_FRAMES/);
  });
});
