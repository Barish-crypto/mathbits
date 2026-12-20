/**
 * Goldfish-memory làn A: pictogram cá vàng/bể/não/lịch, primitive
 * goldfish_memory sân khấu sáng hình chính lớn thắng node-graph rác,
 * cover hero có hình cá/bể/não/lịch thay vì chỉ chữ nền tối.
 * Artifact bệnh: m811_job_1797645963461_74f882.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { generateTikTokCoverImage } from "../m811/visualFrameQa.js";
import { M89_KNOWN_MECHANISM_PRIMITIVES } from "./types.js";

function runPython(lines: string[], t: { skip: (msg?: string) => void }): string | null {
  let out = "";
  try {
    out = execFileSync("python3", ["-c", lines.join("\n")], {
      cwd: process.cwd(),
      encoding: "utf8",
      timeout: 120_000,
    });
  } catch (e) {
    const msg = String((e as { stdout?: string }).stdout ?? e);
    if (msg.includes("SKIP:")) {
      t.skip(msg.trim());
      return null;
    }
    throw e;
  }
  if (out.includes("SKIP:")) {
    t.skip(out.trim());
    return null;
  }
  return out;
}

describe("goldfish-memory renderer (python)", () => {
  it("primitive đăng ký ở TS + python", () => {
    assert.ok(M89_KNOWN_MECHANISM_PRIMITIVES.has("goldfish_memory"));
  });

  it("pictogram fish/goldfish/fishbowl/brain/calendar map đúng, stage sáng thắng graph rác", (t) => {
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    import scene_graph_renderer as sg",
      "    import pictogram_library as p",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "assert 'goldfish_memory' in v.KNOWN_MECHANISM_PRIMITIVES",
      "CASES = {'cá vàng':'goldfish','bể cá':'fishbowl','bể cá vàng':'fishbowl',",
      " 'lịch':'calendar','lịch tháng':'calendar','não cá':'brain',",
      " 'vùng não tương đương':'brain','con cá':'fish','ca vang':'goldfish',",
      " 'be ca':'fishbowl','lich thang':'calendar'}",
      "for label, want in CASES.items():",
      "    assert sg.icon_for_element(label) == want, (label, sg.icon_for_element(label))",
      "    assert p.icon_for_element_extra(label) == want, (label, p.icon_for_element_extra(label))",
      "for label in ['lịch sử','cá nhân','tất cả','cá mau']:",
      "    assert sg.icon_for_element(label) is None, label",
      "    assert p.icon_for_element_extra(label) is None, label",
      "assert {'fish','goldfish','fishbowl','brain','calendar'} <= sg.PICTOGRAM_CATALOG",
      "for icon in ('fish','goldfish','fishbowl','brain','calendar'):",
      "    im = Image.new('RGB',(240,240),(224,242,254)); dr = ImageDraw.Draw(im)",
      "    assert sg.draw_pictogram(dr, icon, (20,20,220,220), 1.3, icon), icon",
      "    px = list(im.getdata())",
      "    assert sum(1 for c in px if c != (224,242,254)) / len(px) > 0.05, icon",
      "# nhận diện họ: cá chung dưới băng không bị hijack",
      "assert v.is_goldfish_memory_scene('concept_map', ['Cá vàng nhớ 3 giây? SAI!'])",
      "assert v.is_goldfish_memory_scene('concept_map', [], 'goldfish_memory')",
      "assert not v.is_goldfish_memory_scene('stratified_layers', ['Cá sống dưới lớp băng mặt hồ'])",
      "assert not v.is_goldfish_memory_scene('concept_map', ['Vì sao băng nổi trên nước'])",
      "# stage thắng graph rác của artifact bệnh; sân khấu sáng, cá cam lớn, nhãn ít/lớn",
      "fonts = v.build_fonts(1.0)",
      "results = {}",
      "for name, tn in [('hook', 0.1), ('lever', 0.55), ('payoff', 0.95)]:",
      "    v._reset_renderer_text_state()",
      "    im = Image.new('RGB',(1080,1100),(8,12,24)); dr = ImageDraw.Draw(im)",
      "    meta = {'diagramType':'concept_map','conceptCards':['Lầm tưởng: Cá vàng bơi một vòng là quên sạch?'],",
      "            'conceptCenter':'','title':'Cá vàng nhớ 3 giây? SAI!',",
      "            'mechanism':{'primitive':'text_board_fallback','elements':['điều kiện','ghi nhớ','màu sắc'],",
      "              'process':'ghi nhớ không gian & màu sắc nhiều tháng',",
      "              'graph':{'version':'scene-graph.v1','nodes':[{'id':'1','kind':'concept_node','label':'điều kiện'}],'edges':[]}},",
      "            'visualEvents':[{'atSec':0,'kind':'label','label':'x'}],",
      "            'layoutMode':'mechanism_full','durationSec':6}",
      "    v.draw_concept_stage(dr,(40,40,1040,1060),3.0,tn,0,(34,211,238),fonts,meta)",
      "    px = list(im.crop((64,64,1016,954)).getdata())",
      "    bright = sum(1 for r,g,b in px if r+g+b > 520) / len(px)",
      "    orange = sum(1 for r,g,b in px if r > 200 and 70 < g < 170 and b < 90) / len(px)",
      "    results[name] = {'drawn': list(v._DRAWN_TEXTS), 'bright': round(bright,3), 'orange': round(orange,4)}",
      "    assert bright > 0.45, (name, bright)  # sân khấu sáng, không frame xanh tối chấm nhỏ",
      "    assert orange > 0.015, (name, orange)  # cá vàng cam hình chính lớn",
      "assert '3 GIÂY? SAI' in results['hook']['drawn']",
      "assert 'NHIỀU THÁNG' in results['hook']['drawn']",
      "assert 'Ấn cần: có thức ăn' in results['lever']['drawn']",
      "assert 'Không phải 3 giây — nhớ nhiều tháng!' in results['payoff']['drawn']",
      "assert len(results['hook']['drawn']) <= 6, results",
      "print(json.dumps(results, ensure_ascii=False))",
      "print('OK_GOLDFISH_STAGE')",
    ];
    const out = runPython(py, t);
    if (out) assert.match(out, /OK_GOLDFISH_STAGE/);
  });

  it("cover goldfish có hình bể/cá/não/lịch trên sân khấu sáng", async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "goldfish-cover-"));
    try {
      const out = path.join(dir, "cover.png");
      assert.equal(await generateTikTokCoverImage("", out, "Cá vàng nhớ 3 giây?", "biology"), true);
      const head = fs.readFileSync(out);
      assert.equal(head.readUInt32BE(16), 1080);
      assert.equal(head.readUInt32BE(20), 1920);
      assert.ok(head.length > 40_000, `cover quá nhẹ: ${head.length}`);
      const py = [
        "import sys",
        "try:",
        "    from PIL import Image",
        "except Exception as e:",
        "    print('SKIP:' + str(e)); sys.exit(0)",
        `im = Image.open(${JSON.stringify(out)}).convert('RGB')`,
        "px = list(im.getdata())",
        "bright = sum(1 for r,g,b in px if r+g+b > 520) / len(px)",
        "orange = sum(1 for r,g,b in px if r > 200 and 70 < g < 170 and b < 90) / len(px)",
        "pink = sum(1 for r,g,b in px if r > 200 and 120 < g < 200 and b > 150) / len(px)",
        "red = sum(1 for r,g,b in px if r > 180 and g < 90 and b < 90) / len(px)",
        "assert bright > 0.45, bright  # sân khấu sáng, không nền tối chữ trần",
        "assert orange > 0.02, orange  # cá vàng hero lớn",
        "assert pink > 0.003, pink     # não hồng trong bong bóng",
        "assert red > 0.01, red        # pill sai + đầu lịch đỏ",
        "print('OK_COVER', round(bright,3), round(orange,4), round(pink,4), round(red,4))",
      ];
      const res = runPython(py, t);
      if (res) assert.match(res, /OK_COVER/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
