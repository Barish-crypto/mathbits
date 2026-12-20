/**
 * Vòng đẹp Vacuum làn A: primitive vacuum-fall hình chính lớn (lông vũ +
 * búa/bi sắt, 2 trạng thái không khí vs chân không/Mặt Trăng), pictogram
 * làn 7 nối vào scene-graph, caption đáy chunk trọn cụm trong safe zone,
 * cover có hình cơ chế. Fixture thẩm mỹ: lane7 vacuum-stage-t{0,1,2}.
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

describe("vacuum-fall renderer (python)", () => {
  it("primitive đăng ký ở TS + python", () => {
    assert.ok(M89_KNOWN_MECHANISM_PRIMITIVES.has("vacuum_fall"));
  });

  it("pictogram lông/búa/bi nối scene-graph, layout theo giai đoạn cảnh, payoff che tới cảnh đối chiếu", (t) => {
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    import scene_graph_renderer as sg",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "assert 'vacuum_fall' in v.KNOWN_MECHANISM_PRIMITIVES",
      "# pictogram làn 7 qua scene-graph (không vẽ lại trùng)",
      "assert sg.icon_for_element('lông vũ') == 'feather'",
      "assert sg.icon_for_element('búa') == 'hammer'",
      "assert sg.icon_for_element('bi sắt 10 kg') == 'iron_ball'",
      "assert sg.icon_for_element('buồng chân không') == 'vacuum_chamber'",
      "assert sg.icon_for_element('Mặt Trăng') == 'moon'",
      "assert {'feather','hammer','iron_ball','vacuum_chamber'} <= sg.PICTOGRAM_CATALOG",
      "for icon in ('feather','hammer','iron_ball','vacuum_chamber'):",
      "    im = Image.new('RGB',(240,240),(186,230,253)); dr = ImageDraw.Draw(im)",
      "    assert sg.draw_pictogram(dr, icon, (20,20,220,220), 1.0, icon), icon",
      "    px = list(im.getdata())",
      "    assert sum(1 for c in px if c != (186,230,253)) / len(px) > 0.05, icon",
      "# nhận diện họ + vật lý rơi",
      "assert v.is_vacuum_fall_scene('concept_map', ['Bi sắt hay lông rơi trước?'])",
      "assert v.is_vacuum_fall_scene('concept_map', ['David Scott thả búa và lông chim ưng trên Mặt Trăng'])",
      "assert not v.is_vacuum_fall_scene('concept_map', ['Vì sao băng nổi trên nước'])",
      "mid = v.vacuum_fall_positions(0.55)",
      "assert mid['vacuum_feather'] == mid['vacuum_heavy'], mid",
      "assert mid['air_heavy'] == 1.0 and mid['air_feather'] < 0.3, mid",
      "end = v.vacuum_fall_positions(1.0)",
      "assert end['vacuum_landed'] and end['vacuum_feather'] == end['vacuum_heavy'] == 1.0",
      "assert end['air_feather'] < 0.5, end",
      "# layout variety theo giai đoạn: 8 cảnh 8 bố cục, không lặp 2 panel 42s",
      "fonts = v.build_fonts(1.0)",
      "stages = [v.vacuum_stage_for_scene(i) for i in range(8)]",
      "assert stages == ['wide_drop','air_closeup','vacuum_chamber','heavy_closeup','falling_suspense','comparison_payoff','formula','comment_choice'], stages",
      "results = {}",
      "crops = {}",
      "for idx in range(8):",
      "    v._reset_renderer_text_state()",
      "    im = Image.new('RGB',(1080,1100),(8,12,24)); dr = ImageDraw.Draw(im)",
      "    tn = 1.0 if idx == 5 else 0.62",
      "    meta = {'diagramType':'concept_map','conceptCards':['Bi sắt hay lông rơi trước?','Búa và lông vũ trên Mặt Trăng'],'conceptCenter':'',",
      "            'mechanism':{'primitive':'vacuum_fall','elements':['lông vũ','bi sắt','búa','mặt đất Mặt Trăng'],",
      "              'process':'lông vũ và bi sắt rơi trong chân không',",
      "              'graph':{'version':'scene-graph.v1','nodes':[{'id':'1','kind':'concept_node','label':'rác'}],'edges':[]}},",
      "            'title':'Bi sắt hay lông rơi trước?','visualEvents':[],",
      "            'layoutMode':'comparison_split','durationSec':6}",
      "    v.draw_concept_stage(dr,(40,40,1040,1060),3.0,tn,idx,(34,211,238),fonts,meta)",
      "    px = list(im.crop((64,64,1016,954)).getdata())",
      "    bright = sum(1 for r,g,b in px if r+g+b > 520) / len(px)",
      "    results[idx] = {'stage': stages[idx], 'drawn': list(v._DRAWN_TEXTS), 'bright': round(bright,3)}",
      "    crops[idx] = im.crop((64,64,1016,954)).resize((96,90))",
      "    assert len(results[idx]['drawn']) <= 7, results[idx]  # nhãn ít",
      "# sân khấu sáng trừ cảnh Mặt Trăng/kết luận (trời vũ trụ tối có chủ đích)",
      "for idx in range(8):",
      "    assert results[idx]['bright'] > 0.45, results[idx]",
      "v._reset_renderer_text_state()",
      "im0 = Image.new('RGB',(1080,1920),(8,12,24)); dr0 = ImageDraw.Draw(im0)",
      "v.draw_vacuum_fall_stage(dr0,(59,288,989,1210),0.5,0.1,0,fonts,stage='wide_drop')",
      "board = list(im0.crop((59,288,989,1210)).getdata())",
      "sat = sum(1 for r,g,b in board if max(r,g,b)-min(r,g,b) > 70) / len(board)",
      "assert sat < 0.45, sat",
      "# bố cục thật khác nhau giữa các cảnh liên tiếp (không lặp 2 panel)",
      "for a in range(7):",
      "    pa = list(crops[a].getdata()); pb = list(crops[a+1].getdata())",
      "    delta = sum(abs(x[0]-y[0])+abs(x[1]-y[1])+abs(x[2]-y[2]) for x,y in zip(pa,pb)) / (len(pa)*3)",
      "    assert delta > 18, (a, delta)",
      "# payoff/banner che tuyệt đối trước cảnh đối chiếu (lane18: lộ giây 0-8)",
      "for idx in range(5):",
      "    joined = ' '.join(results[idx]['drawn']).lower()",
      "    assert 'chạm đất cùng lúc' not in joined, results[idx]",
      "    assert 'rơi song song' not in joined, results[idx]",
      "assert 'CHẠM ĐẤT CÙNG LÚC!' in results[5]['drawn'], results[5]",
      "assert 'CÓ KHÔNG KHÍ' in results[5]['drawn'] and 'CHÂN KHÔNG · MẶT TRĂNG' in results[5]['drawn']",
      "assert 'Lông vũ' in results[0]['drawn'] and 'Bi Sắt' in results[0]['drawn']",
      "assert 'a = g' not in results[5]['drawn'], results[5]",
      "assert 'a = g' in results[6]['drawn'] and 'm·a = m·g' in results[6]['drawn']",
      "assert 'Búa' in results[4]['drawn']",
      "# headline top ít chữ; payoff headline chỉ khi đã chạm đất",
      "for idx in range(8):",
      "    lines = v.vacuum_headline_for_stage(stages[idx], idx >= 5, idx == 5)",
      "    assert len(lines) <= 2 and all(len(l.split()) <= 4 for l in lines), lines",
      "assert 'CÙNG LÚC' not in ' '.join(v.vacuum_headline_for_stage('comparison_payoff', True, False))",
      "assert 'CÙNG LÚC' in ' '.join(v.vacuum_headline_for_stage('comparison_payoff', True, True))",
      "assert v.is_payoff_leak_text('Chạm đất CÙNG LÚC')",
      "assert not v.is_payoff_leak_text('Bi sắt chạm đất trước trong không khí')",
      // Chuẩn đẹp làn 18: motion liên tục sau 1s + lông trắng không nâu lá.
      "def _delta(stage_name, idx):",
      "    frames = []",
      "    for tt in (2.0, 3.0):",
      "        v._reset_renderer_text_state()",
      "        fim = Image.new('RGB',(1080,1100),(219,242,254)); fdr = ImageDraw.Draw(fim)",
      "        v.draw_vacuum_fall_stage(fdr,(18,18,1062,1082),tt,0.55,idx,fonts,stage=stage_name)",
      "        frames.append(list(fim.resize((270,275)).getdata()))",
      "    return sum(abs(a[0]-b[0])+abs(a[1]-b[1])+abs(a[2]-b[2]) for a,b in zip(*frames))/(len(frames[0])*3)",
      "for _st,_idx in (('wide_drop',0),('air_closeup',1),('vacuum_chamber',2),('formula',6)):",
      "    _d = _delta(_st,_idx); assert _d > 0.35, (_st,_d)",
      "fim = Image.new('RGB',(400,400),(219,242,254)); fdr = ImageDraw.Draw(fim)",
      "assert sg.draw_pictogram(fdr,'feather',(20,20,380,380),1.0,'lông vũ')",
      "px = list(fim.getdata())",
      // Trục nâu đậm có chủ đích (tương phản), nhưng không mảng lá nâu.
      "brown = sum(1 for r,g,b in px if r>90 and r>g+35 and g>b+15)/len(px)",
      "assert 0.01 < brown < 0.045, brown",
      "dark = sum(1 for r,g,b in px if r+g+b < 460)/len(px)",
      "assert dark > 0.03, dark",
      "print(json.dumps(results, ensure_ascii=False))",
      "print('OK_VACUUM_STAGE')",
    ];
    const out = runPython(py, t);
    if (out) assert.match(out, /OK_VACUUM_STAGE/);
  });

  it("vật nặng theo plan xuyên suốt: plan búa không lẫn bi sắt, plan bi sắt không lẫn búa", (t) => {
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "# chọn vật nặng từ chữ plan",
      "assert v.vacuum_heavy_mode(['Búa hay lông vũ rơi trước?','Apollo 15 thả búa và lông chim ưng']) == 'hammer'",
      "assert v.vacuum_heavy_mode(['Bi sắt hay lông rơi trước?','bi sắt 10 kg trong chân không']) == 'iron_ball'",
      "assert v.vacuum_heavy_mode(['Bi sắt hay lông?','Apollo thả búa trên Mặt Trăng']) == 'mixed'",
      "assert v.vacuum_heavy_mode(['lông vũ trong chân không']) == 'hammer'",
      "assert v.vacuum_heavy_pair('hammer') == ('hammer','hammer')",
      "assert v.vacuum_heavy_pair('iron_ball') == ('iron_ball','iron_ball')",
      "assert v.vacuum_heavy_pair('mixed') == ('iron_ball','hammer')",
      "# headline mở đầu/kết theo plan búa",
      "assert v.vacuum_headline_for_stage('wide_drop', heavy_mode='hammer')[0] == 'BÚA HAY LÔNG?'",
      "assert v.vacuum_headline_for_stage('comment_choice', heavy_mode='hammer')[0] == 'BÚA HAY LÔNG?'",
      "assert v.vacuum_headline_for_stage('wide_drop', heavy_mode='iron_ball')[0] == 'BI SẮT HAY LÔNG?'",
      "fonts = v.build_fonts(1.0)",
      "stages = ['wide_drop','air_closeup','vacuum_chamber','heavy_closeup','falling_suspense','comparison_payoff','formula','comment_choice','conclusion','moon_surface']",
      "for mode, want, ban in (('hammer','Búa','Bi Sắt'), ('iron_ball','Bi Sắt','Búa')):",
      "    for idx, stage_name in enumerate(stages):",
      "        v._reset_renderer_text_state()",
      "        im = Image.new('RGB',(1080,1100),(219,242,254)); dr = ImageDraw.Draw(im)",
      "        tn = 1.0 if stage_name == 'comparison_payoff' else 0.62",
      "        v.draw_vacuum_fall_stage(dr,(18,18,1062,1082),3.0,tn,idx,fonts,stage=stage_name,heavy_mode=mode)",
      "        drawn = list(v._DRAWN_TEXTS)",
      "        assert ban not in drawn, (mode, stage_name, drawn)",
      "        assert want in drawn, (mode, stage_name, drawn)",
      "# mixed giữ logic so sánh cũ: trái bi sắt, phải búa ở payoff",
      "v._reset_renderer_text_state()",
      "im = Image.new('RGB',(1080,1100),(219,242,254)); dr = ImageDraw.Draw(im)",
      "v.draw_vacuum_fall_stage(dr,(18,18,1062,1082),3.0,1.0,5,fonts,stage='comparison_payoff',heavy_mode='mixed')",
      "drawn = list(v._DRAWN_TEXTS)",
      "assert 'Bi Sắt' in drawn and 'Búa' in drawn, drawn",
      "print('OK_VACUUM_HEAVY_PLAN')",
    ];
    const out = runPython(py, t);
    if (out) assert.match(out, /OK_VACUUM_HEAVY_PLAN/);
  });

  it("caption đáy: chunk trọn cụm, cỡ lớn, hộp trong safe zone, không chồng", (t) => {
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "fonts = v.build_fonts(1.0)",
      "cases = ['Bi sắt hay lông rơi trước?',",
      " 'Tỷ lệ nhưng quán tính chống lại chuyển động',",
      " 'Búa và lông chim ưng ngay trên Mặt Trăng không có không khí cản',",
      " 'Trong chân không lông vũ và bi sắt chạm đất cùng lúc vì a bằng g',",
      " 'Lông vũ rơi chậm vì không khí cản rất mạnh']",
      "heads = {'lông','bi','chân','mặt','cùng','quán','không','khối'}",
      "im = Image.new('RGB',(1080,1920),(10,16,34)); dr = ImageDraw.Draw(im)",
      "# rect vòng 107: rộng 856 safeRect, cao 220, căn giữa canvas 1080",
      "rect = v.caption_rect(1080, 1500, v.CAPTION_RECT_H, 1.0)",
      "assert rect == (112, 1500, 968, 1720), rect",
      "assert rect[2]-rect[0] == 856 and rect[3]-rect[1] == 220, rect",
      "lines, fnt, boxes = v.layout_caption_chunk(dr, 'Lông vũ và búa chạm đất cùng lúc trong chân không', rect, fonts['caption'])",
      "assert len(lines) == 2 and fnt.size == 56, (lines, fnt.size)  # 2 dòng trần 56",
      "for txt in cases:",
      "    lines, fnt, boxes = v.layout_caption_chunk(dr, txt, rect, fonts['caption'])",
      "    assert ' '.join(lines) == txt, (txt, lines)  # trọn chữ, không cắt",
      "    assert fnt.size >= 40, (txt, fnt.size)       # sàn font spec vòng 106",
      "    assert len(lines) <= 2, (txt, lines)",
      "    for ln in lines[:-1]:",
      "        assert ln.split()[-1].lower() not in heads, (txt, lines)  # không tách cụm",
      "    for b in boxes:",
      "        assert rect[0]+28 <= b[0] and b[2] <= rect[2]-28, (txt, b)  # padding x=28 spec",
      "        assert rect[1] <= b[1] and b[3] <= rect[3]-14, (txt, b)  # neo đáy padding y=14",
      "    for a, b in zip(boxes, boxes[1:]):",
      "        assert a[3] <= b[1] + 4, (txt, boxes)  # không chồng dòng",
      "    v.draw_natural_viral_caption(dr, rect, txt, 0.5, (56,189,248), fonts['caption'])",
      "assert max(b[3] for b in boxes) == rect[3]-14, boxes  # neo đáy đúng padding",
      "# minReadableSec vòng 106: giữ cue chưa đọc kịp, trừ payoff gate",
      "cues=[{'startSec':0,'endSec':0.5,'text':'Lông vũ và búa chạm đất cùng lúc trong chân không'},{'startSec':0.5,'endSec':3,'text':'Cue kế'}]",
      "assert v.caption_min_readable_sec('Búa rơi.') == 1.0",
      "assert v.select_caption_cue(cues,1.0)[0].startswith('Lông')",
      "assert v.select_caption_cue(cues,1.0,payoff_reached=True)[0] == 'Cue kế'",
      "print('OK_CAPTION_CHUNK')",
    ];
    const out = runPython(py, t);
    if (out) assert.match(out, /OK_CAPTION_CHUNK/);
  });

  it("cover vacuum có hình lông vũ + bi sắt/búa trên sân khấu sáng", async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vacuum-cover-"));
    try {
      for (const [title, heavy] of [
        ["Bi sắt hay lông rơi trước?", "iron"],
        ["Búa hay lông vũ rơi trước?", "hammer"],
        // Tiêu đề artifact thật từng ra cover chữ trần + hero plan đủ bộ.
        ["Rơi trong chân không", "artifact"],
      ] as const) {
        const out = path.join(dir, `cover-${heavy}.png`);
        assert.equal(
          await generateTikTokCoverImage("", out, title, "physics", [
            { icon: "feather" },
            { icon: "iron_ball" },
            { icon: "hammer" },
            { icon: "moon" },
          ]),
          true
        );
        const head = fs.readFileSync(out);
        assert.equal(head.readUInt32BE(16), 1080);
        assert.equal(head.readUInt32BE(20), 1920);
        assert.ok(head.length > 20_000, `cover ${heavy} quá nhẹ: ${head.length}`);
        const py = [
          "import sys",
          "try:",
          "    from PIL import Image",
          "except Exception as e:",
          "    print('SKIP:' + str(e)); sys.exit(0)",
          `im = Image.open(${JSON.stringify(out)}).convert('RGB')`,
          "px = list(im.getdata())",
          "bright = sum(1 for r,g,b in px if r+g+b > 520) / len(px)",
          "green = sum(1 for r,g,b in px if abs(r-148) < 22 and abs(g-163) < 22 and abs(b-184) < 22) / len(px)",
          "dark = sum(1 for r,g,b in px if r+g+b < 220) / len(px)",
          "assert bright > 0.45, bright  # sân khấu sáng, không nền tối chữ trần",
          "assert green > 0.08, green    # bề mặt Mặt Trăng xám rõ",
          "assert dark > 0.02, dark      # vật nặng + chữ navy",
          "print('OK_COVER', round(bright,3), round(green,3), round(dark,3))",
        ];
        const res = runPython(py, t);
        if (res) assert.match(res, /OK_COVER/);
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
