/**
 * M8.11 vòng 2 RENDERER: primitive buoyancy_density / molecular_lattice /
 * stratified_layers vẽ thật, cấm chuỗi meta, dedupe nhãn bước/event,
 * text_board_fallback sạch, primitive lạ -> board + warning.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cleanRendererText,
  dedupeRendererLabels,
  dedupeVisualEventsForRender,
  looksEnglishCaption,
  resolveMechanismForRender,
} from "./viralMotionBridge.js";

describe("renderer text hygiene (bridge)", () => {
  it("chuỗi meta board/plan/scene/fallback không qua được", () => {
    assert.equal(
      cleanRendererText("board chữ/số đúng plan hiện dần theo scene", "Cục băng"),
      "Cục băng"
    );
    assert.equal(cleanRendererText("fallback theo plan", ""), "");
    assert.equal(cleanRendererText("Cục băng nổi trên mặt nước"), "Cục băng nổi trên mặt nước");
    assert.deepEqual(
      dedupeRendererLabels(["Cục băng", "cục băng", "board theo scene", "Mặt nước"]),
      ["Cục băng", "Mặt nước"]
    );
  });

  it("phụ đề Anh lọt bị nhận diện, tiếng Việt không dấu hợp lệ không bị chặn oan", () => {
    assert.equal(looksEnglishCaption("Why does the ice float on the water"), true);
    assert.equal(looksEnglishCaption("Băng nổi vì nhẹ hơn nước"), false);
    assert.equal(looksEnglishCaption("0,92 < 1,00"), false);
  });

  it("event dedupe trong cảnh, toàn video và trùng chữ đã neo", () => {
    const seen = new Set<string>();
    const scene0 = dedupeVisualEventsForRender(
      [
        { atSec: 0, kind: "label", label: "Cục băng" },
        { atSec: 1, kind: "label", label: "92% nằm dưới mặt nước" },
        { atSec: 2, kind: "label", label: "92% nằm dưới mặt nước" },
        { atSec: 3, kind: "label", label: "board hiện dần theo scene" },
      ],
      seen,
      ["Cục băng", "Mặt nước"]
    );
    assert.deepEqual(scene0.map((e) => e.label), ["92% nằm dưới mặt nước"]);
    const scene1 = dedupeVisualEventsForRender(
      [
        { atSec: 0, kind: "label", label: "92% nằm dưới mặt nước" },
        { atSec: 1, kind: "label", label: "Cá sống dưới lớp băng" },
      ],
      seen,
      []
    );
    assert.deepEqual(scene1.map((e) => e.label), ["Cá sống dưới lớp băng"]);
  });

  it("primitive mới giữ nguyên, primitive lạ hạ board sạch + warning", () => {
    for (const primitive of ["buoyancy_density", "molecular_lattice", "stratified_layers"]) {
      const r = resolveMechanismForRender(
        { primitive, elements: ["Cục băng", "Mặt nước"], process: "Băng nổi" },
        0
      );
      assert.equal(r.mechanism?.primitive, primitive);
      assert.deepEqual(r.mechanism?.elements, ["Cục băng", "Mặt nước"]);
      assert.equal(r.warning, null);
    }
    const bad = resolveMechanismForRender(
      { primitive: "quantum_foam_v9", elements: ["0,92 < 1,00"], process: "x" },
      2
    );
    assert.equal(bad.mechanism?.primitive, "text_board_fallback");
    assert.deepEqual(bad.mechanism?.elements, ["0,92 < 1,00"]);
    assert.match(bad.warning ?? "", /quantum_foam_v9/);
  });
});

describe("renderer primitives (python)", () => {
  it("3 primitive mới + Mpemba + board sạch: meta không lên khung, hình đúng phần tử", (t) => {
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "fonts = v.build_fonts(1.0)",
      "META = 'board chữ/số đúng plan hiện dần theo scene'",
      "# tỉ lệ chìm suy từ mật độ khai trong labels",
      "assert abs(v.buoyancy_submerged_fraction(['băng 0,92 g/cm³','nước 1,00 g/cm³']) - 0.92) < 1e-9",
      "assert abs(v.buoyancy_submerged_fraction(['92% chìm']) - 0.92) < 1e-9",
      "assert v.buoyancy_submerged_fraction(['không số']) is None",
      "cases = [",
      " ('buoyancy', {'primitive':'buoyancy_density','elements':['Cục băng','Mặt nước'],'process':META}, ['Băng nhẹ hơn nước'], ['băng 0,92 g/cm³','nước 1,00 g/cm³'], []),",
      " ('lattice', {'primitive':'molecular_lattice','elements':['Mạng băng mở thưa','Nước lỏng đặc hơn'],'process':'Liên kết hydro giữ mạng mở'}, ['Vì sao băng nhẹ hơn'], ['băng 0,92 g/cm³','nước lỏng 1,00 g/cm³'], []),",
      " ('stratified', {'primitive':'stratified_layers','elements':['Lớp băng trên mặt hồ','Cá sống dưới lớp băng','Đáy hồ ~4°C'],'process':'Băng nổi cách nhiệt cho hồ'}, ['Hồ không đóng băng hết'], [], []),",
      " ('mpemba', {'primitive':'two_state_comparison','elements':['Cốc nước nóng 80°C','Cốc nước lạnh 20°C'],'process':'Hơi bay, mực nước giảm'}, ['Mpemba'], [], []),",
      " ('board', {'primitive':'text_board_fallback','elements':['0,92 < 1,00'],'process':META}, [], [], ['0,92 · < · 1,00','Băng nhẹ hơn nước nên nổi']),",
      " ('unknown', {'primitive':'quantum_foam_v9','elements':['0,92 < 1,00'],'process':'fallback theo plan'}, [], [], ['0,92 · < · 1,00']),",
      "]",
      "results = {}",
      "for idx, (name, mech, cards, labels, board) in enumerate(cases):",
      "    v._reset_renderer_text_state()",
      "    im = Image.new('RGB',(1080,1100),(8,12,24)); dr = ImageDraw.Draw(im)",
      "    meta = {'diagramType':'concept_map','visualGrammar':'flow','conceptCards':cards,'conceptCenter':'',",
      "            'mechanism':mech,'visualLabels':labels,'boardLines':board,'textAnchors':[],",
      "            'visualEvents':[{'atSec':0,'kind':'label','label':cards[0] if cards else 'x'},",
      "                            {'atSec':1,'kind':'label','label':'Nhãn sự kiện riêng'},",
      "                            {'atSec':2,'kind':'label','label':'Nhãn sự kiện riêng'}],",
      "            'layoutMode':'mechanism_full','durationSec':6}",
      "    v.draw_concept_stage(dr,(40,40,1040,1060),3.0,0.6,idx,(34,211,238),fonts,meta)",
      "    drawn = list(v._DRAWN_TEXTS)",
      "    joined = ' | '.join(drawn).lower()",
      "    for bad in ('board','plan','scene','fallback','hiện dần','mô phỏng & sơ đồ'):",
      "        assert bad not in joined, (name, bad, drawn)",
      "    assert drawn.count('Nhãn sự kiện riêng') <= 1, (name, drawn)",
      "    px = list(im.crop((40,40,1040,1060)).getdata())",
      "    orange = sum(1 for r,g,b in px if r>200 and 60<g<170 and b<90)/len(px)",
      "    results[name] = {'drawn': drawn, 'orangeFrac': round(orange,4), 'warnings': list(v._RENDERER_WARNINGS)}",
      "# họ băng nổi: sân hồ sáng pill/banner lớn thắng graph chấm",
      "assert 'BĂNG NỔI' in results['buoyancy']['drawn'], results['buoyancy']",
      "assert 'MẠNG MỞ' in results['lattice']['drawn'], results['lattice']",
      "assert 'Cá sống dưới lớp băng' in results['stratified']['drawn'], results['stratified']",
      "for name in ('buoyancy','lattice','stratified'):",
      "    assert len(results[name]['drawn']) <= 5, results[name]",
      "assert 'Cốc nước nóng 80°C' in results['mpemba']['drawn']",
      "# board sạch: không thanh cam, không bể; primitive lạ có warning",
      "assert results['board']['orangeFrac'] < 0.001, results['board']",
      "assert results['unknown']['orangeFrac'] < 0.001, results['unknown']",
      "assert any('quantum_foam_v9' in w for w in results['unknown']['warnings']), results['unknown']",
      "# event lặp cảnh sau không vẽ lại nguyên văn",
      "v._reset_renderer_text_state()",
      "for scene in (0,1):",
      "    im = Image.new('RGB',(1080,1100),(8,12,24)); dr = ImageDraw.Draw(im)",
      "    meta = {'diagramType':'concept_map','visualGrammar':'flow','conceptCards':['Băng nhẹ hơn nước'],'conceptCenter':'',",
      "            'mechanism':{'primitive':'buoyancy_density','elements':['Cục băng','Mặt nước'],'process':META},",
      "            'visualLabels':[],'boardLines':[],'textAnchors':[],",
      "            'visualEvents':[{'atSec':0,'kind':'label','label':'92% nằm dưới mặt nước'}],",
      "            'layoutMode':'mechanism_full','durationSec':6}",
      "    v.draw_concept_stage(dr,(40,40,1040,1060),3.0,0.6,scene,(34,211,238),fonts,meta)",
      "assert v._DRAWN_TEXTS.count('92% nằm dưới mặt nước') <= 1, v._DRAWN_TEXTS",
      "print(json.dumps(results, ensure_ascii=False))",
      "print('OK_PRIMITIVES')",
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
    assert.match(out, /OK_PRIMITIVES/);
  });
});

describe("làn A vòng lặp đẹp: typography/orbit/stat pill (python)", () => {
  it("headline trọn chữ, orbit ISS lớn ít nhãn, pill 1/scene bỏ lặp, graph cap 6 node", (t) => {
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    import scene_graph_renderer as sg",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "fonts = v.build_fonts(1.0)",
      "# thang chữ tối thiểu ở 1080x1920",
      "assert fonts['hook'].size >= 60 and fonts['caption'].size >= 46",
      "assert fonts['bold_xs'].size >= 30 and fonts['mono_xs'].size >= 20",
      "im = Image.new('RGB',(1080,1920),(8,12,24)); dr = ImageDraw.Draw(im)",
      "headline = 'Vì sao phi hành gia trên trạm ISS trông như không trọng lượng dù lực hấp dẫn vẫn còn tới chín mươi phần trăm?'",
      "lines, fnt = v.fit_headline(dr, headline, 928, fonts['hook'].size)",
      "assert ' '.join(lines) == headline and len(lines) <= 3 and '…' not in ' '.join(lines), lines",
      "assert all(dr.textbbox((0,0),ln,font=fnt)[2] <= 928 for ln in lines)",
      "# stat pill: liên quan thắng, tối đa 1, bỏ lặp liên tiếp, cờ contract",
      "pills = [['ĐỘ CAO','≈ 400 km'],['VẬN TỐC','7,66 km/s'],['CHU KỲ','≈ 93 phút']]",
      "sel, key = v.select_stat_pills(pills, 'ISS vận tốc ngang cực lớn', None)",
      "assert sel == [('VẬN TỐC','7,66 km/s')], sel",
      "sel2, key2 = v.select_stat_pills(pills, 'ISS vận tốc ngang cực lớn', key)",
      "assert sel2 == [], sel2",
      "sel3, _ = v.select_stat_pills([{'label':'ĐỘ CAO','value':'400 km','relevant':False},{'label':'VẬN TỐC','value':'7,66 km/s','relevant':True}], '', None)",
      "assert sel3 == [('VẬN TỐC','7,66 km/s')], sel3",
      "sel4, _ = v.select_stat_pills([{'label':'ĐỘ CAO','value':'400 km','relevant':False}], '', None)",
      "assert sel4 == [], sel4",
      "# orbit ISS: thắng mechanism graph, tối đa 4 nhãn, có 2 mũi tên nhãn",
      "v._reset_renderer_text_state()",
      "im = Image.new('RGB',(1080,1100),(8,12,24)); dr = ImageDraw.Draw(im)",
      "cards = ['Trạm ISS','Trái Đất','Lực hấp dẫn','Vận tốc ngang','Rơi tự do','Không trọng lượng']",
      "meta = {'diagramType':'orbit_gravity','conceptCards':cards,'conceptCenter':'ISS rơi quanh Trái Đất',",
      "        'mechanism':{'primitive':'structure_diagram','elements':cards,'process':'ISS rơi tự do',",
      "          'graph':{'version':'scene-graph.v1','nodes':[{'id':str(i),'kind':'concept_node','label':c} for i,c in enumerate(cards)],'edges':[]}},",
      "        'visualEvents':[{'atSec':0,'kind':'label','label':'Nhãn phụ'}],'layoutMode':'mechanism_full','durationSec':6}",
      "v.draw_concept_stage(dr,(40,40,1040,1060),0.5,0.3,0,(34,211,238),fonts,meta)",
      "drawn = list(v._DRAWN_TEXTS)",
      "assert drawn == ['Trái Đất','ISS','Vận tốc ngang','Lực hấp dẫn'], drawn",
      "# scene graph cap node ưu tiên primary + nhãn cạnh dedupe",
      "nodes = [{'id':f'n{i}','kind':'concept_node','label':f'Node {i}'} for i in range(10)]",
      "nodes[9]['role'] = 'primary'",
      "norm = sg._normalize_graph({'version':'scene-graph.v1','nodes':nodes,'edges':[]})",
      "assert norm is not None and len(norm[0]) == 6 and any(n['id']=='n9' for n in norm[0]), norm",
      "print('OK_LANE_A')",
    ].join("\n");
    let out = "";
    try {
      out = execFileSync("python3", ["-c", py], { cwd: process.cwd(), encoding: "utf8", timeout: 120_000 });
    } catch (e) {
      const msg = String((e as { stdout?: string }).stdout ?? e);
      if (msg.includes("SKIP:")) return t.skip(msg.trim());
      throw e;
    }
    if (out.includes("SKIP:")) return t.skip(out.trim());
    assert.match(out, /OK_LANE_A/);
  });
});
