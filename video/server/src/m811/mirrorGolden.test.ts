/** Ca thật Abigail 2026-12-15: job Mirror 18s/3 cảnh, eye path tĩnh 0.056,
 * QA repair no_improvement giữ 87 decision=repair. Golden này khóa: mặc định
 * 90s/15 cảnh, archetype gương thật, frame đo đường mắt đạt ngưỡng, repair
 * EYE_PATH_STATIC đổi visual grammar thật. */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { buildDesignPlan, validateDesignPlan } from "./designPlan.js";
import { buildTopicBrief } from "./topicBrief.js";
import { normalizeM811CreateOptions } from "./createOptions.js";
import { findCuratedStemSpec, resolveCuratedDiagramType } from "../m87/curatedStemRegistry.js";
import { buildQaReport, planRepairActions, applyRepairActions } from "./qaReport.js";

const TOPIC = "Mirror Left Right Flip Quiz";
function brief() {
  const sem: any = {
    originalTopic: TOPIC, normalizedTopic: TOPIC, language: "vi", domain: "physics",
    subdomain: "optics", coreConcepts: [TOPIC], relatedConcepts: [], conceptDependencies: [],
    learningObjectives: ["Hiểu gương phẳng đảo trước-sau chứ không đảo trái-phải"],
    relevantAlgorithms: [], relevantScientificModels: [],
    expectedVisualRepresentations: [], excludedConcepts: ["gương cầu"],
    recommendedMode: "2D", confidence: 0.9, evidenceSource: "golden",
  };
  const b = buildTopicBrief({
    jobId: "job_mirror",
    selection: { selectedTopic: TOPIC, normalizedTopic: TOPIC, domain: "physics", language: "vi", sourcePriorityUsed: "USER_TOPIC_QUEUE", configuredBrandId: "mathbits", configuredNicheId: null, rationale: "golden", rotationUsed: false, trendingClaimed: false, candidatesEvaluated: [], selectedAt: new Date().toISOString() } as any,
    research: { topic: TOPIC, domain: "physics", establishedFacts: [
      "Gương phẳng đảo thành phần vuông góc với mặt gương: tọa độ trước-sau z thành -z, còn trục đứng và trục ngang song song mặt gương được bảo toàn.",
      "Ảnh trong gương phẳng là ảnh ảo đối xứng qua mặt gương, khoảng cách ảnh bằng khoảng cách vật, góc tới bằng góc phản xạ.",
    ], modelAssumptions: [], uncertainties: [], sourceProvenance: [{ sourceId: "src", kind: "canonical_semantic_model", label: "golden", consulted: true }], domainVerificationChecks: [{ checkId: "c", domain: "physics", statement: "golden", passed: true, basis: "golden" }], fabricatedCitations: false, completedAt: new Date().toISOString() } as any,
    semanticTruth: sem, p1Semantic: null, p1SemanticValid: false, language: "vi",
  });
  return { b, sem };
}

describe("mirror golden: 90s + cảnh gương + repair eye", () => {
  it("mặc định 90s/15 cảnh, archetype mirror_reflection", () => {
    assert.equal(normalizeM811CreateOptions({}).durationTargetSec, 90);
    assert.equal(normalizeM811CreateOptions({}).sceneCount, 15);
    const spec = findCuratedStemSpec(TOPIC);
    assert.ok(spec, "mirror spec phải khớp curated");
    assert.equal(resolveCuratedDiagramType(spec!), "mirror_reflection");
    const { b, sem } = brief();
    const plan = buildDesignPlan({ brief: b, semanticTruth: sem })!;
    assert.equal(plan.durationTargetSec, 90);
    assert.equal(plan.scenes.length, 15);
    assert.equal(validateDesignPlan(plan, b).gate, "proceed");
  });

  it("frame gương thật: tâm chuyển động qua trục, path đạt ngưỡng", (t) => {
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "fonts = v.build_fonts(1.0)",
      "cents=[]; occs=[]",
      "for sc in range(6):",
      "    for step in (0.15, 0.85):",
      "        im = Image.new('RGB',(1080,1920),(8,12,24)); dr=ImageDraw.Draw(im)",
      "        rect=(52,420,1028,1290)",
      "        meta={'diagramType':'mirror_reflection','conceptCards':['Tay phải','Trục gương','Ảnh ảo'],'conceptCenter':'Gương đảo trước-sau'}",
      "        v.draw_concept_stage(dr,rect,step*6,step,sc,(34,211,238),fonts,meta)",
      "        crop=im.crop(rect); px=list(crop.getdata()); W,H=crop.size",
      "        occ=sum(1 for r,g,b in px if abs(r-9)+abs(g-15)+abs(b-32)>75)/len(px)",
      "        occs.append(round(occ,3))",
      "        sx=sy=w=0",
      "        for idx,(r,g,b) in enumerate(px):",
      "            sat=max(r,g,b)-min(r,g,b); bright=max(r,g,b)",
      "            if sat>90 and bright>150:",
      "                wt=sat*bright*(12 if r>200 and g>160 and b<110 else 1)",
      "                sx+=(idx%W)*wt; sy+=(idx//W)*wt; w+=wt",
      "        cents.append([round(sx/w/W,3),round(sy/w/H,3)] if w else None)",
      "pts=[c for c in cents if c]",
      "path=sum(((pts[i][0]-pts[i-1][0])**2+(pts[i][1]-pts[i-1][1])**2)**0.5 for i in range(1,len(pts)))",
      "zones=len(set((int(c[0]*3),int(c[1]*3)) for c in pts))",
      "print(json.dumps({'centroids':cents,'path':round(path,3),'zones':zones,'occ':occs}))",
      "assert path>=0.35, (path,cents)",
      "assert zones>=2, (zones,cents)",
      "assert max(occs)>0.08, occs",
      "print('OK_MIRROR_FRAMES')",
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
    assert.match(out, /OK_MIRROR_FRAMES/);
  });

  it("QA repair EYE_PATH_STATIC đổi visual grammar + focal thật", () => {
    const { b, sem } = brief();
    const plan = buildDesignPlan({ brief: b, semanticTruth: sem })!;
    const report = buildQaReport({
      jobId: "job_mirror", designPlan: plan, topicBrief: b,
      visualFrameQa: {
        status: "PASSED", openingNotBlack: true, openingLuma: 60,
        scenesVisuallyDistinct: true, avgSceneDelta: 5, placeholderMosaic: false,
        saturatedBoardFraction: 0.2, stageOccupancyFraction: 0.2,
        motionDetected: true, motionDelta: 5,
        eyePath: { pathLength: 0.056, distinctZones: 1, sceneCentroids: [{ x: 0.5, y: 0.4 }] },
      } as any,
    } as any);
    const eye = report.issues.find((i) => i.code === "EYE_PATH_STATIC");
    assert.ok(eye, "phải có EYE_PATH_STATIC");
    assert.equal(eye!.repairKind, "visual_grammar");
    if (report.overallScore >= 85) assert.match(report.decisionReason, /0 error/);
    const { actions } = planRepairActions(report, plan, b);
    const { plan: repaired, applied } = applyRepairActions(plan, actions, b);
    assert.ok(applied.some((a) => a.kind === "visual_grammar"));
    assert.notEqual(repaired.visualGrammar, plan.visualGrammar);
    assert.notDeepEqual(
      repaired.scenes.map((s) => s.eyePath.focalZone),
      plan.scenes.map((s) => s.eyePath.focalZone),
    );
  });

  it("birthday: archetype riêng, 23 người/253 cặp/50.7% trong frame", (t) => {
    const spec = findCuratedStemSpec("Birthday Paradox 23 People Quiz");
    assert.ok(spec);
    assert.equal(resolveCuratedDiagramType(spec!), "birthday_pairs");
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "fonts = v.build_fonts(1.0)",
      "cents=[]; occs=[]",
      // Tiến triển 15 cảnh: cảnh 0 mới 2 người (thưa có chủ đích), cảnh 8
      // là mốc 23 người/253 cặp/50.7%, cảnh 13 là 70 người. Lấy mẫu 3 mốc
      // này thay 3 cảnh đầu của arc cũ.
      "for sc in (0, 8, 13):",
      "    for step in (0.1, 0.55, 1.0):",
      "        im = Image.new('RGB',(1080,1920),(8,12,24)); dr=ImageDraw.Draw(im)",
      "        rect=(52,420,1028,1290)",
      "        meta={'diagramType':'birthday_pairs','conceptCards':['23 người','253 cặp','50.7%'],'conceptCenter':'Nghịch lý sinh nhật'}",
      "        v.draw_concept_stage(dr,rect,step*6,step,sc,(34,211,238),fonts,meta)",
      "        crop=im.crop(rect); px=list(crop.getdata()); W,H=crop.size",
      "        occs.append(round(sum(1 for r,g,b in px if abs(r-10)+abs(g-14)+abs(b-34)>75)/len(px),3))",
      "        sx=sy=w=0",
      "        for idx,(r,g,b) in enumerate(px):",
      "            sat=max(r,g,b)-min(r,g,b); bright=max(r,g,b)",
      "            if sat>90 and bright>150:",
      "                wt=sat*bright*(12 if r>200 and g>160 and b<110 else 1)",
      "                sx+=(idx%W)*wt; sy+=(idx//W)*wt; w+=wt",
      "        cents.append([round(sx/w/W,3),round(sy/w/H,3)] if w else None)",
      "pts=[c for c in cents if c]",
      "path=sum(((pts[i][0]-pts[i-1][0])**2+(pts[i][1]-pts[i-1][1])**2)**0.5 for i in range(1,len(pts)))",
      "zones=len(set((int(c[0]*3),int(c[1]*3)) for c in pts))",
      "print(json.dumps({'centroids':cents,'path':round(path,3),'zones':zones,'occ':occs}))",
      "assert path>=0.35, (path,cents)",
      "assert max(occs)>0.08, occs",
      "print('OK_BIRTHDAY_FRAMES')",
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
    assert.match(out, /OK_BIRTHDAY_FRAMES/);
  });
});
