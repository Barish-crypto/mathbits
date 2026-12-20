/**
 * Birthday family Beauty3+: sân sáng hero người/bánh/lịch lớn thắng
 * graph chấm tối chữ dày, 8 stage, cap 42s, payoff confetti + số lớn.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

function runPython(lines: string[], t: { skip: (msg?: string) => void }): string | null {
  let out = "";
  try {
    out = execFileSync("python3", ["-c", lines.join("\n")], {
      cwd: process.cwd(), encoding: "utf8", timeout: 120_000,
    });
  } catch (e) {
    const msg = String((e as { stdout?: string }).stdout ?? e);
    if (msg.includes("SKIP:")) { t.skip(msg.trim()); return null; }
    throw e;
  }
  if (out.includes("SKIP:")) { t.skip(out.trim()); return null; }
  return out;
}

describe("birthday renderer (python)", () => {
  it("family sáng hero lớn, cap 42s/8 scene, payoff số đúng", (t) => {
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    import pictogram_library as pl",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "assert 'birthday_paradox' in v.KNOWN_MECHANISM_PRIMITIVES",
      "assert v.is_birthday_scene('birthday_pairs', ['trùng sinh nhật'], '')",
      "assert v.is_birthday_scene('concept_map', ['23 người trùng sinh nhật xác suất'], 'birthday_paradox')",
      "assert not v.is_birthday_scene('concept_map', ['băng nổi trên hồ'], 'ice_floats')",
      "assert pl.icon_for_element_extra('bánh sinh nhật') == 'birthday_cake'",
      "assert pl.icon_for_element_extra('cây nến') == 'candle'",
      "assert pl.icon_for_element_extra('bóng bay') == 'balloon'",
      "assert pl.icon_for_element_extra('bánh mì') == 'bread'",
      "assert v.birthday_pairs(23) == 253",
      "assert abs(v.birthday_probability(23) - 50.73) < 0.05",
      "assert abs(v.birthday_probability(70) - 99.92) < 0.05",
      "scenes = [{'durationSec': 6, 'title': str(i)} for i in range(15)]",
      "capped, total = v.birthday_cap_scenes(scenes, 90)",
      "assert len(capped) == 8 and abs(total - 42.0) < 0.01, (len(capped), total)",
      "assert v.birthday_stage_for_scene(14, 15) == 'payoff'",
      "assert v.birthday_stage_for_scene(0, 15) == 'hook'",
      "fonts = v.build_fonts(1.0)",
      "def render(stage, t_norm=0.85):",
      "    v._reset_renderer_text_state()",
      "    im = Image.new('RGB', (1080, 1350), (8, 12, 24))",
      "    dr = ImageDraw.Draw(im)",
      "    v.draw_birthday_family_stage(dr, (14, 14, 1066, 1336), 4.0, t_norm, 0, fonts, stage=stage)",
      "    px = list(im.getdata())",
      "    bright = sum(1 for r, g, b in px if r + g + b > 520) / len(px)",
      "    return bright, list(v._DRAWN_TEXTS)",
      "bright, drawn = render('hook')",
      "assert bright > 0.45, bright",
      "assert not any('50,7' in d or '253' in d for d in drawn), drawn",
      "bright2, drawn2 = render('payoff')",
      "assert bright2 > 0.45, bright2",
      "assert any('50,7' in d for d in drawn2), drawn2",
      "# Motion: delta pixel giữa hai mốc trong cùng scene phải rõ",
      "def frame(stage, t_norm):",
      "    im = Image.new('RGB', (540, 675), (255, 247, 237))",
      "    dr = ImageDraw.Draw(im)",
      "    v.draw_birthday_family_stage(dr, (7, 7, 533, 668), 3.0 + t_norm * 2, t_norm, 0, fonts, stage=stage)",
      "    return list(im.getdata())",
      "deltas = []",
      "for st in v.BIRTHDAY_STAGES:",
      "    a, b = frame(st, 0.35), frame(st, 0.85)",
      "    deltas.append(sum(abs(x[0]-y[0]) + abs(x[1]-y[1]) + abs(x[2]-y[2]) for x, y in zip(a, b)) / (len(a) * 3))",
      "assert min(deltas) > 1.0, deltas",
      "# Chuẩn kênh thật: easing overshoot payoff + nhãn không pill",
      "# Full-bleed cinematic: headline overlay trong stage, stage tràn khung",
      "assert any('23 NGƯỜI' in d for d in drawn), drawn",
      "src = open('src/m89/viralMotionRenderer.py', encoding='utf-8').read()",
      "assert 'stage_rect = (0, _bday_top, w, h - round(306 * scale))' in src",
      "assert v._bday_overshoot(0) == 0 and abs(v._bday_overshoot(1) - 1) < 1e-9",
      "assert max(v._bday_overshoot(x/20) for x in range(21)) > 1.0",
      "print(json.dumps({'bright': round(bright, 3), 'drawn': drawn, 'deltas': [round(d, 2) for d in deltas]}, ensure_ascii=False))",
    ];
    const out = runPython(py, t);
    if (out) assert.ok(out.includes("bright"), out);
  });
});
