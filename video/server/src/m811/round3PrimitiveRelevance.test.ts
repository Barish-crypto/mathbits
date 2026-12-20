/**
 * M8.11 vòng 3: cổng liên quan primitive + tổ hợp kênh plasma sét +
 * kính lúp không che node + đa dạng graph + nhãn không mảnh từ.
 * Bệnh gốc job "Sét nóng hơn Mặt Trời?": scene sét bị vẽ sóng âm/trường
 * hạt, cân thăng bằng, vòng kính lúp vàng khổng lồ che node, graph
 * giống hệt lặp 3 scene, nhãn mảnh "trời/đốt".
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  deriveSceneGraph,
  validateSceneGraph,
  isFragmentLabel,
  type SceneGraph,
} from "./sceneGraph.js";

const LIGHTNING_CLAIM =
  "Kênh plasma của tia sét nóng tới 30.000°C, gấp khoảng năm lần bề mặt " +
  "Mặt Trời 5.500°C. Tia sét ion hóa và đốt nóng không khí, sóng xung kích tạo tiếng sấm.";
const LIGHTNING_ELEMENTS = ["trời", "đốt"];

function lightningGraph(sceneIndex: number, objective = "Sét nóng hơn Mặt Trời?") {
  return deriveSceneGraph({
    claimText: LIGHTNING_CLAIM,
    objective,
    mechanism: {
      primitive: "process_flow",
      elements: LIGHTNING_ELEMENTS,
      process: "tia sét đốt nóng không khí quanh kênh plasma",
    },
    sceneIndex,
  });
}

const kinds = (g: SceneGraph) => g.nodes.map((n) => n.kind);
const roles = (g: SceneGraph) => g.nodes.map((n) => n.role);
const shape = (g: SceneGraph) =>
  JSON.stringify({ nodes: g.nodes, edges: g.edges });

describe("tổ hợp kênh plasma sét", () => {
  it("fixture sét: mây + kênh plasma + mặt đất, không wave/balance/orbit sai chỗ", () => {
    for (let i = 0; i < 3; i++) {
      const g = lightningGraph(i);
      for (const role of ["storm_cloud", "plasma_channel", "ground"]) {
        assert.ok(roles(g).includes(role), `scene ${i} thiếu ${role}: ${roles(g)}`);
      }
      for (const bad of ["wave", "balance", "orbit"] as const) {
        assert.ok(!kinds(g).includes(bad), `scene ${i} có ${bad} sai chỗ`);
      }
      assert.ok(
        g.nodes.some((n) => /kênh plasma/.test(n.label)),
        g.nodes.map((n) => n.label).join(" | ")
      );
      assert.deepEqual(
        validateSceneGraph(g, LIGHTNING_ELEMENTS, {
          claimText: LIGHTNING_CLAIM,
          objective: "Sét nóng hơn Mặt Trời?",
          process: "tia sét đốt nóng không khí quanh kênh plasma",
        }),
        [],
        `scene ${i}`
      );
    }
  });

  it("biến thể nhiệt độ: nhiệt kế + thanh so sánh 30.000 vs 5.500 từ claim", () => {
    const graphs = [0, 1, 2].map((i) => lightningGraph(i));
    const temp = graphs.find((g) => kinds(g).includes("bar_compare"));
    assert.ok(temp, graphs.map((g) => kinds(g).join(",")).join(" / "));
    assert.ok(kinds(temp).includes("thermometer"));
    assert.deepEqual(temp.nodes.find((n) => n.kind === "bar_compare")?.values, [30000, 5500]);
    assert.ok(
      temp.nodes.some((n) => n.label.includes("bề mặt Mặt Trời")),
      temp.nodes.map((n) => n.label).join(" | ")
    );
    const ionized = graphs.find((g) => roles(g).includes("ionized_air"));
    assert.ok(ionized, "phải có biến thể không khí bị ion hóa");
    assert.ok(
      ionized.nodes.some((n) => /không khí bị ion hóa/.test(n.label)),
      ionized.nodes.map((n) => n.label).join(" | ")
    );
  });

  it("3 scene cùng họ không giống hệt, deterministic theo sceneIndex/objective", () => {
    const shapes = [0, 1, 2].map((i) => shape(lightningGraph(i)));
    assert.equal(new Set(shapes).size, 3, shapes.join("\n"));
    assert.deepEqual(lightningGraph(1), lightningGraph(1));
    // Objective mệnh đề khác (ion hóa) dịch biến thể so với objective nhiệt.
    assert.notEqual(
      shape(lightningGraph(0, "Không khí bị ion hóa quanh kênh sét")),
      shape(lightningGraph(0, "Sét nóng hơn Mặt Trời?"))
    );
  });

  it("sóng xung kích/tiếng sấm + nóng hơn/gấp không thành wave/balance", () => {
    const g = deriveSceneGraph({
      claimText: LIGHTNING_CLAIM,
      objective: "Nhiệt độ kênh sét gấp mấy lần Mặt Trời",
      mechanism: {
        primitive: "two_state_comparison",
        elements: ["tia sét", "bề mặt Mặt Trời"],
        process: "so sánh nhiệt độ kênh sét với bề mặt Mặt Trời",
      },
      sceneIndex: 0,
    });
    assert.ok(roles(g).includes("plasma_channel"), roles(g).join(","));
    assert.ok(!kinds(g).includes("wave") && !kinds(g).includes("balance"));
  });
});

describe("cổng liên quan primitive", () => {
  it("sóng âm thật vẫn wave, cân bằng lực thật vẫn balance, quỹ đạo thật vẫn orbit", () => {
    const wave = deriveSceneGraph({
      claimText: "Sóng âm dao động lan truyền qua không khí tới tai người nghe.",
      objective: "Âm thanh truyền qua không khí",
      mechanism: {
        primitive: "process_flow",
        elements: ["nguồn sóng"],
        process: "sóng âm lan truyền qua môi trường",
      },
      sceneIndex: 0,
    });
    assert.ok(kinds(wave).includes("wave"));

    const balance = deriveSceneGraph({
      claimText: "Lực kéo và trọng lực cân bằng nhau nên vật đứng yên.",
      objective: "Hai lực cân bằng",
      mechanism: {
        primitive: "process_flow",
        elements: ["vật thể"],
        process: "lực kéo cân bằng trọng lực",
      },
      sceneIndex: 0,
    });
    assert.ok(kinds(balance).includes("balance"));

    const orbit = deriveSceneGraph({
      claimText: "Vệ tinh quay quanh Trái Đất theo quỹ đạo tròn.",
      objective: "Quỹ đạo vệ tinh",
      mechanism: {
        primitive: "process_flow",
        elements: ["vệ tinh"],
        process: "vệ tinh quay quanh Trái Đất",
      },
      sceneIndex: 0,
    });
    assert.ok(kinds(orbit).includes("orbit"));
  });

  it("validator chặn graph khai tay sai họ với mã rõ", () => {
    const hand = (kind: string, label: string, role?: string): SceneGraph => ({
      version: "scene-graph.v1",
      seed: 1,
      nodes: [
        { id: "a", kind: kind as never, label, ...(role ? { role } : {}) },
        { id: "b", kind: "concept_node", label: "tia sét" },
      ],
      edges: [{ from: "a", to: "b", relation: "connects" }],
    });
    const lightningCtx = {
      claimText: LIGHTNING_CLAIM,
      objective: "Sét nóng hơn Mặt Trời?",
      process: "tia sét đốt nóng không khí",
    };
    for (const [kind, label] of [
      ["wave", "sóng âm lan truyền"],
      ["balance", "cân bằng lực"],
      ["orbit", "quỹ đạo quay"],
    ] as const) {
      const errors = validateSceneGraph(hand(kind, label), ["tia sét"], lightningCtx);
      assert.ok(
        errors.some((e) => e.includes("SCENE_GRAPH_IRRELEVANT_PRIMITIVE")),
        `${kind}: ${errors.join("; ")}`
      );
    }
    // Không context: elements sét tự khai họ cạnh tranh cũng chặn wave.
    assert.ok(
      validateSceneGraph(hand("wave", "sóng âm lan truyền"), ["tia sét", "kênh plasma"]).some(
        (e) => e.includes("SCENE_GRAPH_IRRELEVANT_PRIMITIVE")
      )
    );
    // Plasma khai tay trong scene sóng âm thật cũng bị chặn.
    const plasmaInWave = validateSceneGraph(
      hand("arrow_flow", "kênh plasma của tia sét", "plasma_channel"),
      ["nguồn sóng"],
      {
        claimText: "Sóng âm dao động lan truyền qua không khí.",
        objective: "Âm thanh truyền qua không khí",
        process: "sóng âm lan truyền qua môi trường",
      }
    );
    assert.ok(
      plasmaInWave.some((e) => e.includes("SCENE_GRAPH_IRRELEVANT_PRIMITIVE")),
      plasmaInWave.join("; ")
    );
    // Họ đúng ngữ cảnh thì qua cổng.
    assert.deepEqual(
      validateSceneGraph(hand("wave", "sóng âm lan truyền"), ["tia sét"], {
        claimText: "Sóng âm dao động lan truyền qua không khí.",
        objective: "Âm thanh truyền qua không khí",
        process: "sóng âm lan truyền qua môi trường",
      }).filter((e) => e.includes("IRRELEVANT")),
      []
    );
  });

  it("đa dạng graph họ sóng/chuỗi khái niệm: 3 scene không giống hệt", () => {
    const waveShapes = [0, 1, 2].map((i) =>
      shape(
        deriveSceneGraph({
          claimText: "Sóng âm dao động lan truyền qua không khí tới tai người nghe.",
          objective: "Âm thanh truyền qua không khí",
          mechanism: {
            primitive: "process_flow",
            elements: ["nguồn sóng"],
            process: "sóng âm lan truyền qua môi trường",
          },
          sceneIndex: i,
        })
      )
    );
    assert.equal(new Set(waveShapes).size, 3);
    const chainShapes = [0, 1, 2].map((i) =>
      shape(
        deriveSceneGraph({
          claimText: "Quang hợp ở lá dùng ánh sáng mặt trời tạo đường cho cây xanh.",
          objective: "Cây tạo đường",
          mechanism: {
            primitive: "text_board_fallback",
            elements: ["quang hợp ở lá", "ánh sáng mặt trời", "đường cho cây"],
            process: "ánh sáng được hấp thụ",
          },
          sceneIndex: i,
        })
      )
    );
    assert.equal(new Set(chainShapes).size, 3);
  });
});

describe("nhãn node không mảnh từ", () => {
  it("element mảnh/tên biến thô thành cụm trọn, không lên nhãn nguyên văn", () => {
    const g = deriveSceneGraph({
      claimText: LIGHTNING_CLAIM,
      objective: "Sét nóng hơn Mặt Trời?",
      mechanism: {
        primitive: "process_flow",
        elements: ["trời", "đốt", "t_sét", "ΔT"],
        process: "tia sét đốt nóng không khí quanh kênh plasma",
      },
      sceneIndex: 0,
    });
    for (const node of g.nodes) {
      assert.ok(!isFragmentLabel(node.label), node.label);
      assert.ok(!/t_sét|ΔT/.test(node.label), node.label);
      assert.ok(node.label.trim().split(/\s+/).length >= 2, node.label);
    }
    assert.ok(
      g.nodes.some((n) => n.label.includes("Mặt Trời")),
      g.nodes.map((n) => n.label).join(" | ")
    );
  });

  it("validator chặn nhãn mảnh/tên biến thô khai tay", () => {
    for (const label of ["trời", "đốt", "t_sét", "nhiệt độ ΔT của kênh"]) {
      const g: SceneGraph = {
        version: "scene-graph.v1",
        seed: 1,
        nodes: [
          { id: "a", kind: "concept_node", label },
          { id: "b", kind: "concept_node", label: "tia sét" },
        ],
        edges: [{ from: "a", to: "b", relation: "connects" }],
      };
      assert.ok(
        validateSceneGraph(g, ["tia sét"]).some((e) =>
          e.includes("SCENE_GRAPH_FRAGMENT_LABEL")
        ),
        label
      );
    }
  });
});

describe("renderer kênh plasma + kính lúp (python)", () => {
  it("frame tĩnh sét vẽ mây/plasma/đất/nhãn; kính lúp nhỏ ở góc", (t) => {
    const graph = lightningGraph(0);
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    import scene_graph_renderer as sg",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "graph = json.loads(sys.stdin.read())",
      "fonts = v.build_fonts(1.0)",
      "BOX = (64, 64, 1016, 1036)",
      "v._reset_renderer_text_state()",
      "im = Image.new('RGB', (1080, 1100), (8, 12, 24)); dr = ImageDraw.Draw(im)",
      "res = sg.draw_scene_graph(dr, BOX, 3.0, 0.9, fonts, graph, title='Sét nóng hơn Mặt Trời?',",
      "    draw_label=v._draw_anchored_label, clean_text=v.clean_renderer_text,",
      "    record_text=v._record_drawn_text)",
      "assert res == [], res",
      "drawn = ' | '.join(v._DRAWN_TEXTS)",
      "for needle in ('đám mây giông', 'kênh plasma', 'mặt đất'):",
      "    assert needle in drawn, (needle, drawn)",
      "assert '30.000' in drawn and '5.500' in drawn, drawn",
      "boxes = sg.layout_graph(graph['nodes'], graph['edges'], BOX)",
      "by_role = {n['role']: boxes[n['id']] for n in graph['nodes']}",
      "cloud, plasma, ground = by_role['storm_cloud'], by_role['plasma_channel'], by_role['ground']",
      "assert cloud[3] <= plasma[1] + 90, (cloud, plasma)  # mây trên kênh",
      "assert plasma[3] <= ground[3] and ground[1] >= plasma[1], (plasma, ground)",
      "assert plasma[3] - plasma[1] > 110, plasma  # kênh sét cao, không cap mũi tên",
      "# kính lúp zoom_callout: vòng vàng nhỏ ở góc trên-phải, không che giữa stage",
      "v._reset_renderer_text_state()",
      "im2 = Image.new('RGB', (1080, 1100), (8, 12, 24)); dr2 = ImageDraw.Draw(im2)",
      "events = [{'atSec': 0, 'kind': 'label', 'label': 'Kênh plasma'}]",
      "v._layout_inner_box(dr2, BOX, 'zoom_callout', events, 0.5, 6, fonts)",
      "gold = [(x, y) for y in range(BOX[1], BOX[1] + 220) for x in range(BOX[0], BOX[2])",
      "        if im2.getpixel((x, y)) == (250, 204, 21)]",
      "assert gold, 'không thấy kính lúp'",
      "xs = [p[0] for p in gold]; ys = [p[1] for p in gold]",
      "assert max(xs) - min(xs) <= 190 and max(ys) - min(ys) <= 190, (min(xs), max(xs), min(ys), max(ys))",
      "assert min(xs) > BOX[0] + (BOX[2] - BOX[0]) * 0.65, (min(xs), BOX)",
      "print('OK_ROUND3_RENDER')",
    ].join("\n");
    let out = "";
    try {
      out = execFileSync("python3", ["-c", py], {
        cwd: process.cwd(),
        encoding: "utf8",
        input: JSON.stringify(graph),
        timeout: 120_000,
      });
    } catch (e) {
      const msg = String((e as { stdout?: string }).stdout ?? e);
      if (msg.includes("SKIP:")) return t.skip(msg.trim());
      throw e;
    }
    if (out.includes("SKIP:")) return t.skip(out.trim());
    assert.match(out, /OK_ROUND3_RENDER/);
  });
});

describe("thư viện pictogram element", () => {
  it("graph sét biến thể nhiệt có node Mặt Trời thật để vẽ pictogram sun", () => {
    const graphs = [0, 1, 2].map((i) => lightningGraph(i));
    const temp = graphs.find((g) => kinds(g).includes("bar_compare"))!;
    const sun = temp.nodes.find((n) => n.role === "sun");
    assert.ok(sun, temp.nodes.map((n) => `${n.role}:${n.label}`).join(" | "));
    assert.equal(sun.kind, "concept_node");
    assert.ok(sun.label.includes("Mặt Trời"), sun.label);
  });

  it("map element tiếng Việt có/không dấu sang icon; nhiễu không map oan", (t) => {
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import viralMotionRenderer as v",
      "    import scene_graph_renderer as sg",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "cases = {",
      " 'đám mây': 'cloud', 'may giong': 'storm_cloud', 'bầu trời': 'sky',",
      " 'bề mặt Mặt Trời': 'sun', 'tia sét': 'lightning', 'cục băng': 'ice',",
      " 'cốc nước': 'cup', 'con cá': 'fish', 'mặt hồ': 'lake', 'núi lửa': 'volcano',",
      " 'cây xanh': 'tree', 'giọt nước': 'drop', 'ngọn lửa': 'fire',",
      " 'nhiệt kế': 'thermometer', 'bóng đèn': 'bulb', 'con mắt': 'eye',",
      " 'bộ não': 'brain', 'trái tim': 'heart', 'bộ xương': 'bone',",
      " 'vi khuẩn': 'bacteria', 'nguyên tử': 'atom', 'hành tinh': 'planet',",
      " 'tên lửa': 'rocket', 'Trái Đất': 'planet', 'mặt trăng': 'moon',",
      " 'lông vũ': 'feather', 'búa': 'hammer', 'bi sắt': 'iron_ball',",
      " 'buồng chân không': 'vacuum_chamber', 'máy tính': 'computer',",
      " 'mặt đất': 'ground', 'cân bằng lực': None, 'tất cả': None,",
      " 'mặt nước': None, 'khái niệm trừu tượng': None,",
      "}",
      "for label, expected in cases.items():",
      "    got = sg.icon_for_element(label)",
      "    assert got == expected, (label, got, expected)",
      "required = {'cloud','sky','sun','lightning','storm_cloud','ice','cup','fish',",
      " 'lake','volcano','tree','drop','fire','thermometer','bulb','eye','brain',",
      " 'heart','bone','bacteria','atom','planet','rocket'}",
      "assert required <= set(sg.PICTOGRAM_CATALOG), sg.PICTOGRAM_CATALOG",
      "# mọi icon vẽ được, không đen, deterministic",
      "fonts = v.build_fonts(1.0)",
      "for icon in sorted(sg.PICTOGRAM_CATALOG):",
      "    im = Image.new('RGB', (240, 240), (8, 12, 24)); dr = ImageDraw.Draw(im)",
      "    assert sg.draw_pictogram(dr, icon, (20, 20, 220, 220), 1.5, 'Trái Đất')",
      "    px = list(im.getdata())",
      "    bright = sum(1 for r, g, b in px if r + g + b > 140) / len(px)",
      "    assert bright > 0.02, (icon, bright)",
      "    im2 = Image.new('RGB', (240, 240), (8, 12, 24)); dr2 = ImageDraw.Draw(im2)",
      "    sg.draw_pictogram(dr2, icon, (20, 20, 220, 220), 1.5, 'Trái Đất')",
      "    assert im.tobytes() == im2.tobytes(), icon",
      "assert sg.draw_pictogram(ImageDraw.Draw(Image.new('RGB', (10, 10))), 'khong_co', (0, 0, 10, 10)) is False",
      "# concept có icon: icon lớn + nhãn dưới, không warning; hộp quá nhỏ -> PICTOGRAM_MISSING",
      "graph = {'version': 'scene-graph.v1', 'seed': 3, 'nodes': [",
      "  {'id': 'sun', 'kind': 'concept_node', 'label': 'bề mặt Mặt Trời', 'role': 'sun'},",
      "  {'id': 'cloud', 'kind': 'concept_node', 'label': 'đám mây giông'},",
      "  {'id': 'fish', 'kind': 'concept_node', 'label': 'con cá'}],",
      " 'edges': [{'from': 'sun', 'to': 'cloud', 'relation': 'beside'},",
      "           {'from': 'cloud', 'to': 'fish', 'relation': 'beside'}]}",
      "v._reset_renderer_text_state()",
      "im = Image.new('RGB', (1080, 1100), (8, 12, 24)); dr = ImageDraw.Draw(im)",
      "res = sg.draw_scene_graph(dr, (64, 64, 1016, 1036), 3.0, 0.9, fonts, graph,",
      "    draw_label=v._draw_anchored_label, clean_text=v.clean_renderer_text,",
      "    record_text=v._record_drawn_text)",
      "assert res == [], res",
      "drawn = ' | '.join(v._DRAWN_TEXTS)",
      "for needle in ('bề mặt Mặt Trời', 'đám mây giông', 'con cá'):",
      "    assert needle in drawn, (needle, drawn)",
      "boxes = sg.layout_graph(graph['nodes'], graph['edges'], (64, 64, 1016, 1036))",
      "assert boxes['sun'][3] - boxes['sun'][1] > 110, boxes  # icon lớn, không cap thẻ chữ",
      "tiny = {'version': 'scene-graph.v1', 'seed': 1, 'nodes': [",
      "  {'id': 'sun', 'kind': 'concept_node', 'label': 'Mặt Trời'}], 'edges': []}",
      "v._reset_renderer_text_state()",
      "im = Image.new('RGB', (200, 200), (8, 12, 24)); dr = ImageDraw.Draw(im)",
      "res = sg.draw_scene_graph(dr, (0, 0, 140, 140), 1.0, 0.9, fonts, tiny,",
      "    draw_label=v._draw_anchored_label, clean_text=v.clean_renderer_text,",
      "    record_text=v._record_drawn_text)",
      "assert any('PICTOGRAM_MISSING' in w and 'sun' in w for w in res), res",
      "print('OK_PICTOGRAMS')",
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
    assert.match(out, /OK_PICTOGRAMS/);
  });
});
