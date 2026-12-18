/**
 * M8.11 asset composite: DesignPlan scene.visual.asset truyền nguyên vẹn
 * binding -> export options -> bridge payload; renderer Python composite
 * ảnh local cover-crop + gradient, nhãn neo anchorRegions kẹp vùng an
 * toàn, fallback procedural + warning ASSET_* khi thiếu/hỏng/url-only.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import type { DesignPlan } from "../m811/designPlan.js";
import {
  buildDesignPlanRenderBinding,
  designPlanExportOptions,
} from "../m811/designPlanRender.js";

const ASSET = {
  source: "licensed_stock",
  path: "/tmp/ice.jpg",
  url: "https://example.invalid/ice.jpg",
  license: "Pexels",
  attribution: "Fixture Photographer",
  sourceUrl: "https://example.invalid/photo/1",
  mechanismElements: ["Cục băng", "Mặt nước"],
  focalRegion: { x: 0.38, y: 0.55, w: 0.25, h: 0.25 },
  anchorRegions: {
    "Cục băng": { x: 0.32, y: 0.4, w: 0.36, h: 0.1 },
    "Mặt nước": { x: 0.1, y: 0.52, w: 0.3, h: 0.08 },
  },
};

function planWithAsset(withAsset: boolean): DesignPlan {
  const scene = (sceneIndex: number, asset?: unknown) =>
    ({
      sceneIndex,
      startSec: sceneIndex * 5,
      endSec: sceneIndex * 5 + 5,
      objective: "băng nổi",
      claimIds: ["claim_core"],
      visual: {
        kind: "visual_explainer",
        description: "hồ băng",
        onScreenText: ["0,92 < 1,00"],
        grammar: "comparison",
        labels: ["băng 0,92 g/cm³"],
        layoutMode: "mechanism_full",
        events: [{ atSec: 0.2, kind: "label", label: "92% chìm" }],
        mechanism: {
          primitive: "buoyancy_density",
          claimId: "claim_core",
          elements: ["Cục băng", "Mặt nước"],
          process: "Băng nổi trên mặt nước",
        },
        textAnchors: [
          { text: "92% chìm", element: "Cục băng", mechanism: "nổi", claimId: "claim_core" },
        ],
        ...(asset ? { asset } : {}),
      },
      narration: null,
      captionCues: [],
      eyePath: {
        focalZone: "center",
        focalPoint: { x: 0.5, y: 0.45 },
        motionKind: "sweep",
        motionDirection: "left_to_right",
        captionAnchor: "lower_center",
        rationale: "Mắt bám cục băng",
      },
      overlayTexts: [],
      musicCue: null,
      transition: "cut",
    }) as unknown as DesignPlan["scenes"][number];
  return {
    schemaVersion: "design-plan.v1",
    jobId: "job_asset",
    topicBriefRef: "job_asset",
    format: "B_hook_board",
    representation: "visual_explainer",
    rendererBinding: { engine: "concept", modelId: null, fallbackEngine: null },
    durationTargetSec: 10,
    hook: { text: "Vì sao băng nổi?", visual: "hồ", claimId: "claim_core", promise: "92% chìm" },
    payoff: { text: "92% chìm", claimId: "claim_core", atSec: 8 },
    loopOrCommentPrompt: "Bạn đoán bao nhiêu?",
    scenes: [scene(0, withAsset ? ASSET : undefined), scene(1)],
    overlayCues: [],
    audio: { mode: "music_only", voiceId: null, musicPolicy: "local_attributed", loudnessTargetLufs: -14 },
    cover: { title: "Băng nổi", subtitle: null },
    captionPost: { text: "Vì sao băng nổi", hashtags: ["#vatly", "#bang", "#khoahoc"] },
  } as unknown as DesignPlan;
}

describe("asset binding (TS)", () => {
  it("visual.asset truyền nguyên vẹn binding -> export options, scene không asset là null", () => {
    const binding = buildDesignPlanRenderBinding(planWithAsset(true));
    assert.deepEqual(binding.visualAssets, [ASSET, null]);
    const opts = designPlanExportOptions(binding);
    assert.deepEqual(opts.visualAssets, [ASSET, null]);
    assert.ok(binding.notes.some((n) => n.includes("Ảnh asset")));
  });

  it("plan không asset: visualAssets toàn null, export options không mang field (payload cũ nguyên trạng)", () => {
    const binding = buildDesignPlanRenderBinding(planWithAsset(false));
    assert.deepEqual(binding.visualAssets, [null, null]);
    assert.equal("visualAssets" in designPlanExportOptions(binding), false);
  });
});

describe("asset composite (python)", () => {
  it("cover-crop focal, gradient, anchor kẹp vùng an toàn, fallback + warning ASSET_*", (t) => {
    const py = [
      "import sys, json, os, tempfile, random",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "tmp = tempfile.mkdtemp(prefix='asset_test_')",
      "random.seed(3)",
      "# ảnh sáng nhiều chi tiết: gradient trời + khối màu + nhiễu",
      "im = Image.new('RGB', (1600, 1200))",
      "dr = ImageDraw.Draw(im)",
      "for y in range(1200):",
      "    dr.line([(0,y),(1600,y)], fill=(120+int(100*y/1200), 190, 235))",
      "dr.ellipse([1150,90,1420,360], fill=(255,236,150))",
      "dr.polygon([(0,760),(420,330),(840,760)], fill=(90,120,160))",
      "dr.rectangle([0,760,1600,1200], fill=(70,160,205))",
      "for _ in range(800):",
      "    x,y = random.randrange(1600), random.randrange(1200)",
      "    dr.rectangle([x,y,x+8,y+3], fill=(240,250,255))",
      "good = os.path.join(tmp,'good.jpg'); im.save(good, quality=90)",
      "blank = os.path.join(tmp,'blank.png'); Image.new('RGB',(800,1000),(252,252,252)).save(blank)",
      "dark = os.path.join(tmp,'dark.png')",
      "dim = Image.new('RGB',(400,400))",
      "for yy in range(400):",
      "    for xx in range(400):",
      "        dim.putpixel((xx,yy),(19,19,19) if (xx//8+yy//8)%2 else (0,0,0))",
      "dim.save(dark)",
      "broken = os.path.join(tmp,'broken.jpg'); open(broken,'wb').write(b'not an image')",
      "def prep(asset, idx=0):",
      "    v._reset_renderer_text_state()",
      "    bg, st = v.prepare_scene_asset_backdrop(asset, 1080, 1920, idx, base_dir=tmp)",
      "    return bg, st",
      "# ảnh tốt: composite đúng 1080x1920, gradient đậm trên (hook) hơn giữa",
      "bg, st = prep({'source':'licensed_stock','path':good,'focalRegion':{'x':0.38,'y':0.55,'width':0.25,'height':0.25}})",
      "assert st['used'] and bg.size == (1080,1920) and not st['warnings'], st",
      "top = v.asset_image_stats(bg.crop((0,0,1080,240)))[0]",
      "mid = v.asset_image_stats(bg.crop((0,760,1080,1160)))[0]",
      "assert top < mid, (top, mid)",
      "# focalRegion lái crop: nửa trái đỏ nửa phải xanh",
      "half = Image.new('RGB',(1600,900),(220,40,40)); ImageDraw.Draw(half).rectangle([800,0,1600,900],fill=(40,60,220))",
      "c_right = v.cover_crop_asset_image(half,1080,1920,{'x':0.75,'y':0.4,'width':0.2,'height':0.2}).getpixel((540,960))",
      "c_left = v.cover_crop_asset_image(half,1080,1920,{'x':0.05,'y':0.4,'width':0.2,'height':0.2}).getpixel((540,960))",
      "assert c_right[2] > 150 and c_left[0] > 150, (c_left, c_right)",
      "# fallback: thiếu file / hỏng / url-only / path là URL / source lạ",
      "cases = [",
      " ({'source':'generated','path':os.path.join(tmp,'nope.png')}, 'ASSET_FILE_MISSING'),",
      " ({'source':'generated','path':broken}, 'ASSET_IMAGE_UNREADABLE'),",
      " ({'source':'licensed_stock','url':'https://example.invalid/x.jpg'}, 'ASSET_URL_ONLY_NO_LOCAL_PATH'),",
      " ({'source':'licensed_stock','path':'https://example.invalid/x.jpg'}, 'ASSET_URL_ONLY_NO_LOCAL_PATH'),",
      " ({'source':'pexels','path':good}, 'ASSET_SOURCE_UNSUPPORTED'),",
      " ({'source':'generated'}, 'ASSET_PATH_MISSING'),",
      "]",
      "for asset, code in cases:",
      "    bg, st = prep(asset, 2)",
      "    assert bg is None and not st['used'], (code, st)",
      "    assert any(code in w for w in st['warnings']), (code, st)",
      "    assert any(code in w for w in v._RENDERER_WARNINGS), (code, v._RENDERER_WARNINGS)",
      "# procedural / không asset: fallback lặng, không warning",
      "for asset in [None, {}, {'source':'procedural','path':good}]:",
      "    bg, st = prep(asset)",
      "    assert bg is None and not st['warnings'], st",
      "# trống/sáng: vẫn composite nhưng warning; tối: warning tương đương",
      "bg, st = prep({'source':'generated','path':blank})",
      "assert st['used'] and any('ASSET_IMAGE_BLANK' in w for w in st['warnings']), st",
      "bg, st = prep({'source':'generated','path':dark})",
      "assert st['used'] and any('ASSET_IMAGE_TOO_DARK' in w for w in st['warnings']), st",
      "# nhãn neo: anchor trong vùng hook bị kẹp vào safe_rect, không lặp nhãn đã vẽ",
      "fonts = v.build_fonts(1.0)",
      "v._reset_renderer_text_state()",
      "frame = Image.new('RGB',(1080,1920),(8,12,24)); fdr = ImageDraw.Draw(frame)",
      "v._record_drawn_text('Cục băng')",
      "safe = (59, 330, 988, 1184)",
      "asset = {'source':'licensed_stock','path':good,'mechanismElements':['Cục băng','Mặt nước'],",
      " 'anchorRegions':[{'label':'Cục băng','x':0.3,'y':0.02,'width':0.3,'height':0.05},",
      "                  {'label':'Đỉnh núi tuyết','x':0.7,'y':0.03,'width':0.2,'height':0.05},",
      "                  {'label':'Mặt nước','x':0.1,'y':0.9,'width':0.3,'height':0.05}]}",
      "chips = v.draw_asset_anchor_labels(fdr, asset, safe, 1080, 1920, fonts, (34,211,238))",
      "assert chips == 2, (chips, v._DRAWN_TEXTS)",
      "assert v._DRAWN_TEXTS.count('Cục băng') == 1, v._DRAWN_TEXTS",
      "for box in v._LABEL_BOXES:",
      "    assert box[0] >= safe[0] and box[1] >= safe[1] and box[2] <= safe[2] and box[3] <= safe[3], (box, safe)",
      "# anchorRegions dạng Record {element: {x,y,w,h}} theo contract phần 1",
      "v._reset_renderer_text_state()",
      "frame3 = Image.new('RGB',(1080,1920),(8,12,24)); fdr3 = ImageDraw.Draw(frame3)",
      "chips3 = v.draw_asset_anchor_labels(fdr3, {'source':'generated','path':good,'mechanismElements':['Cục băng','Mặt nước'],'anchorRegions':{'Cục băng':{'x':0.32,'y':0.4,'w':0.36,'h':0.1},'Mặt nước':{'x':0.1,'y':0.52,'w':0.3,'h':0.08}}}, safe, 1080, 1920, fonts, (34,211,238))",
      "assert chips3 == 2, (chips3, v._DRAWN_TEXTS)",
      "# không anchorRegions: nhãn phần tử ở vị trí an toàn mặc định trong stage",
      "v._reset_renderer_text_state()",
      "frame2 = Image.new('RGB',(1080,1920),(8,12,24)); fdr2 = ImageDraw.Draw(frame2)",
      "chips2 = v.draw_asset_anchor_labels(fdr2, {'source':'generated','path':good,'mechanismElements':['Cục băng','Mặt nước']}, safe, 1080, 1920, fonts, (34,211,238))",
      "assert chips2 == 2, (chips2, v._DRAWN_TEXTS)",
      "for box in v._LABEL_BOXES:",
      "    assert safe[1] <= box[1] and box[3] <= safe[3], (box, safe)",
      "print('OK_ASSET')",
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
    assert.match(out, /OK_ASSET/);
  });
});
