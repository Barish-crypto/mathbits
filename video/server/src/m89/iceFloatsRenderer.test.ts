/**
 * Băng nổi renderer: sân hồ sáng pictogram băng/cá/hồ lớn thắng graph
 * chấm molecular_lattice nền tối chữ dày của artifact bệnh
 * m811_job_1797651148918_7c9b54; typography ít chữ to, số payoff chỉ
 * hiện khi scene đã mang số.
 * Làn B (artifact m811_job_1797653688404_a204c4): 8 stage bố cục
 * riêng, che số tới payoff kể cả cards curated mang số, palette
 * nhạt hết VISUAL_PLACEHOLDER_MOSAIC (saturated < 0.45).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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

describe("ice-floats renderer (python)", () => {
  it("primitive đăng ký ở TS", () => {
    assert.ok(M89_KNOWN_MECHANISM_PRIMITIVES.has("ice_floats"));
  });

  it("stage sáng thắng graph rác, ít chữ to, payoff số đúng mốc", (t) => {
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "assert 'ice_floats' in v.KNOWN_MECHANISM_PRIMITIVES",
      "assert v.is_ice_floats_scene('concept_map', ['Vì sao băng nổi?', 'mạng liên kết hydro'], 'molecular_lattice')",
      "assert not v.is_ice_floats_scene('concept_map', ['cá vàng có trí nhớ 3 giây'], 'goldfish_memory')",
      "fonts = v.build_fonts(1.0)",
      "def render(meta):",
      "    v._reset_renderer_text_state()",
      "    im = Image.new('RGB', (1080, 1100), (8, 12, 24))",
      "    dr = ImageDraw.Draw(im)",
      "    v.draw_concept_stage(dr, (40, 40, 1040, 1060), 3.0, 0.5, 0, (34, 211, 238), fonts, meta)",
      "    px = list(im.crop((64, 64, 1016, 954)).getdata())",
      "    bright = sum(1 for r, g, b in px if r + g + b > 520) / len(px)",
      "    return bright, list(v._DRAWN_TEXTS)",
      "hook_meta = {'diagramType': 'concept_map', 'conceptCards': ['Vì sao băng nổi'], 'conceptCenter': '', 'title': 'Vì sao băng nổi?', 'mechanism': {'primitive': 'molecular_lattice', 'elements': ['mạng liên kết hydro', 'phân tử nước', 'khoảng trống trong mạng'], 'process': 'mạng liên kết hydro giữ các phân tử nước xa nhau', 'graph': {'version': 'scene-graph.v1', 'nodes': [{'id': '1', 'kind': 'node_link', 'label': 'mạng liên kết hydro'}], 'edges': []}}, 'visualEvents': [], 'layoutMode': 'mechanism_full', 'durationSec': 6}",
      "bright, drawn = render(hook_meta)",
      "assert bright > 0.45, bright",
      "assert len(drawn) <= 5, drawn",
      "assert 'MẠNG HYDRO' in drawn, drawn",
      "assert not any('0,917' in d or '0.917' in d for d in drawn), drawn",
      "payoff_meta = {'diagramType': 'concept_map', 'conceptCards': ['Băng nhẹ hơn nước nên nổi', 'Mật độ băng 0,917 g/cm³', 'Mật độ nước 1,000 g/cm³'], 'conceptCenter': '', 'title': 'Vì sao băng nổi?', 'mechanism': {'primitive': 'ice_floats', 'elements': ['cục băng', 'lớp băng trên mặt hồ', 'cá dưới lớp băng'], 'process': 'băng nhẹ hơn nước lỏng nên nổi trên mặt hồ', 'graph': {'version': 'scene-graph.v1', 'nodes': [{'id': '1', 'kind': 'solid_block', 'label': 'cục băng'}], 'edges': []}}, 'visualEvents': [], 'layoutMode': 'mechanism_full', 'durationSec': 6}",
      "bright2, drawn2 = render(payoff_meta)",
      "assert bright2 > 0.45, bright2",
      "assert len(drawn2) <= 5, drawn2",
      "assert any('0,917' in d and '1,000' in d for d in drawn2), drawn2",
      "print(json.dumps({'bright': round(bright, 3), 'drawn': drawn, 'bright2': round(bright2, 3), 'drawn2': drawn2}, ensure_ascii=False))",
    ];
    const out = runPython(py, t);
    if (out) assert.ok(out.includes("MẠNG HYDRO"), out);
  });

  it("làn B: stage riêng từng scene, che số tới payoff, hết mosaic", (t) => {
    const py = [
      "import sys, json, hashlib",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      // Stage mapping quanh mốc payoff scene 6/8.
      "stages = [v.ice_stage_for_scene(i, total_scenes=8, payoff_scene_idx=6) for i in range(8)]",
      "assert stages == ['lake_wide','ice_closeup','submerged_section','hydrogen_network','fish_under_ice','density_teaser','density_payoff','conclusion'], stages",
      "assert len(set(stages)) == 8",
      "for st, lines in v.ICE_STAGE_HEADLINES.items():",
      "    assert len(lines) == 2 and all(len(x.split()) <= 4 for x in lines), (st, lines)",
      "assert v.is_ice_density_leak_text('mật độ giảm còn khoảng 0.917 g/cm³')",
      "assert not v.is_ice_density_leak_text('cá vẫn bơi dưới lớp băng')",
      "fonts = v.build_fonts(1.0)",
      // Cards curated mang số payoff từ đầu: stage trước payoff vẫn che.
      "leaky = ['Đáp án: ρ_băng ≈ 0.917 g/cm³ < ρ_nước ≈ 1.000', 'liên kết hydro', 'cá dưới lớp băng']",
      "hashes = []",
      "for i, st in enumerate(stages):",
      "    v._reset_renderer_text_state()",
      "    im = Image.new('RGB', (1080, 1920), (10, 17, 34))",
      "    dr = ImageDraw.Draw(im)",
      "    v.draw_ice_floats_stage(dr, (59, 360, 989, 1420), 3.0, 0.6, i, fonts, leaky, '', stage=st, payoff_revealed=(i >= 6))",
      "    drawn = list(v._DRAWN_TEXTS)",
      "    assert len(drawn) <= 5, (st, drawn)",
      "    if i < 6:",
      "        assert not any('0,917' in d or '0.917' in d or '1,000' in d for d in drawn), (st, drawn)",
      "    px = list(im.crop((54, 288, 993, 1209)).getdata())",
      "    sat = sum(1 for r, g, b in px if max(r, g, b) - min(r, g, b) > 70) / len(px)",
      "    assert sat < 0.35, (st, sat)",
      "    hashes.append(hashlib.md5(im.crop((59, 360, 989, 1420)).tobytes()).hexdigest())",
      "    print(st, round(sat, 3), drawn)",
      "assert len(set(hashes)) == 8, hashes",
      // Payoff hiện đủ hai số.
      "v._reset_renderer_text_state()",
      "im = Image.new('RGB', (1080, 1920), (10, 17, 34)); dr = ImageDraw.Draw(im)",
      "v.draw_ice_floats_stage(dr, (59, 360, 989, 1420), 3.0, 0.6, 6, fonts, leaky, '', stage='density_payoff', payoff_revealed=True)",
      "assert any('0,917' in d and '1,000' in d for d in v._DRAWN_TEXTS), list(v._DRAWN_TEXTS)",
      // Chuẩn đẹp làn 18: motion liên tục sau 1s ở cảnh hồ/cá/hydro/payoff.
      "def _delta(stage_name, idx, revealed=False):",
      "    frames = []",
      "    for tt in (2.0, 3.0):",
      "        v._reset_renderer_text_state()",
      "        fim = Image.new('RGB',(1080,1100),(219,242,254)); fdr = ImageDraw.Draw(fim)",
      "        v.draw_ice_floats_stage(fdr,(18,18,1062,1082),tt,0.6,idx,fonts,leaky,'',stage=stage_name,payoff_revealed=revealed)",
      "        frames.append(list(fim.resize((270,275)).getdata()))",
      "    return sum(abs(a[0]-b[0])+abs(a[1]-b[1])+abs(a[2]-b[2]) for a,b in zip(*frames))/(len(frames[0])*3)",
      "for _st,_idx,_rv in (('lake_wide',0,False),('hydrogen_network',3,False),('fish_under_ice',4,False),('density_payoff',6,True)):",
      "    _d = _delta(_st,_idx,_rv); assert _d > 0.35, (_st,_d)",
      // Khối băng đặc cabinet: mặt trên sáng, mặt bên đậm, phần chìm
      // xanh mờ — không còn hai cánh đối xứng kiểu sách mở.
      "for _st,_idx in (('ice_closeup',1),('submerged_section',2)):",
      "    v._reset_renderer_text_state()",
      "    cim = Image.new('RGB',(1080,1100),(219,242,254)); cdr = ImageDraw.Draw(cim)",
      "    v.draw_ice_floats_stage(cdr,(18,18,1062,1082),3.0,0.6,_idx,fonts,leaky,'',stage=_st)",
      "    cols = set(cim.getdata())",
      "    assert (240,250,255) in cols, (_st,'top')",
      "    assert (148,196,226) in cols or (140,190,224) in cols, (_st,'side')",
      "    assert (150,200,230) in cols, (_st,'submerged')",
      "print('ICE_LANE_B_OK')",
    ];
    const out = runPython(py, t);
    if (out) assert.ok(out.includes("ICE_LANE_B_OK"), out);
  });
});
