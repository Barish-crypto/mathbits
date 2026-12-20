import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  deriveSceneGraph,
  validateSceneGraph,
  SCENE_GRAPH_NODE_KINDS,
  type SceneGraph,
} from "./sceneGraph.js";
import { deriveSceneMechanism } from "./designPlan.js";

function graph(overrides: Partial<SceneGraph> = {}): SceneGraph {
  return {
    version: "scene-graph.v1",
    seed: 42,
    nodes: [
      { id: "a", kind: "concept_node", label: "cục băng" },
      { id: "b", kind: "liquid", label: "nước lỏng" },
    ],
    edges: [{ from: "a", to: "b", relation: "above" }],
    ...overrides,
  };
}

const kinds = (g: SceneGraph) => g.nodes.map((n) => n.kind);

describe("validateSceneGraph", () => {
  it("graph hợp lệ qua, label chứa element được chấp nhận", () => {
    assert.deepEqual(validateSceneGraph(graph(), ["cục băng", "nước lỏng"]), []);
    const contained = graph({
      nodes: [
        { id: "a", kind: "solid_block", label: "phần nổi của cục băng" },
        { id: "b", kind: "liquid", label: "nước lỏng trong bể" },
      ],
    });
    assert.deepEqual(validateSceneGraph(contained, ["cục băng", "nước lỏng"]), []);
    assert.ok(SCENE_GRAPH_NODE_KINDS.includes("orbit"));
  });

  it("SCENE_GRAPH_EMPTY: không node / một node không cạnh", () => {
    assert.match(validateSceneGraph(graph({ nodes: [], edges: [] }))[0]!, /SCENE_GRAPH_EMPTY/);
    const single = graph({
      nodes: [{ id: "a", kind: "concept_node", label: "cục băng" }],
      edges: [],
    });
    assert.ok(validateSceneGraph(single).some((e) => e.includes("SCENE_GRAPH_EMPTY")));
  });

  it("SCENE_GRAPH_DUPLICATE_ID + UNKNOWN_KIND", () => {
    const dup = graph({
      nodes: [
        { id: "a", kind: "concept_node", label: "cục băng" },
        { id: "a", kind: "liquid", label: "nước lỏng" },
      ],
      edges: [{ from: "a", to: "a", relation: "connects" }],
    });
    assert.ok(validateSceneGraph(dup).some((e) => e.includes("SCENE_GRAPH_DUPLICATE_ID")));
    const unknown = graph({
      nodes: [
        { id: "a", kind: "spaceship" as never, label: "cục băng" },
        { id: "b", kind: "liquid", label: "nước lỏng" },
      ],
    });
    assert.ok(validateSceneGraph(unknown).some((e) => e.includes("SCENE_GRAPH_UNKNOWN_KIND")));
  });

  it("SCENE_GRAPH_ORPHAN_NODE: node không cạnh khi graph >1 node", () => {
    const orphan = graph({
      nodes: [
        { id: "a", kind: "concept_node", label: "cục băng" },
        { id: "b", kind: "liquid", label: "nước lỏng" },
        { id: "c", kind: "wave", label: "sóng trên mặt nước" },
      ],
    });
    const errors = validateSceneGraph(orphan);
    assert.ok(errors.some((e) => e.includes("SCENE_GRAPH_ORPHAN_NODE") && e.includes('"c"')));
  });

  it("SCENE_GRAPH_BAD_RELATION: endpoint lạ, relation lạ, tự nối (trừ orbit)", () => {
    const missing = graph({ edges: [{ from: "a", to: "ghost", relation: "above" }] });
    assert.ok(validateSceneGraph(missing).some((e) => e.includes("SCENE_GRAPH_BAD_RELATION")));
    const badRel = graph({ edges: [{ from: "a", to: "b", relation: "teleports" as never }] });
    assert.ok(validateSceneGraph(badRel).some((e) => e.includes("SCENE_GRAPH_BAD_RELATION")));
    const self = graph({
      edges: [
        { from: "a", to: "a", relation: "connects" },
        { from: "a", to: "b", relation: "above" },
      ],
    });
    assert.ok(validateSceneGraph(self).some((e) => e.includes("SCENE_GRAPH_BAD_RELATION")));
    const orbitSelf = graph({
      nodes: [
        { id: "a", kind: "orbit", label: "quỹ đạo của vệ tinh" },
        { id: "b", kind: "concept_node", label: "vệ tinh" },
      ],
      edges: [
        { from: "a", to: "a", relation: "connects" },
        { from: "a", to: "b", relation: "connects" },
      ],
    });
    assert.deepEqual(validateSceneGraph(orbitSelf, ["vệ tinh"]), []);
  });

  it("SCENE_GRAPH_LABEL_UNANCHORED: rỗng/meta/số thuần/không khớp element", () => {
    for (const label of ["", "board chữ đúng plan", "0.917", "vật thể bí ẩn"]) {
      const g = graph({
        nodes: [
          { id: "a", kind: "concept_node", label },
          { id: "b", kind: "liquid", label: "nước lỏng" },
        ],
      });
      assert.ok(
        validateSceneGraph(g, ["cục băng", "nước lỏng"]).some((e) =>
          e.includes("SCENE_GRAPH_LABEL_UNANCHORED")
        ),
        label
      );
    }
  });

  it("SCENE_GRAPH_BAD_STATE: ratio/level ngoài 0..1, tone lạ, values rỗng", () => {
    const bad = graph({
      nodes: [
        { id: "a", kind: "solid_block", label: "cục băng", state: { ratio: 1.5 } },
        { id: "b", kind: "liquid", label: "nước lỏng", state: { level: -0.1, tone: "warm" as never }, values: [] },
      ],
    });
    const errors = validateSceneGraph(bad, ["cục băng", "nước lỏng"]);
    assert.ok(errors.filter((e) => e.includes("SCENE_GRAPH_BAD_STATE")).length >= 4, errors.join("; "));
  });
});

describe("deriveSceneGraph", () => {
  it("băng nổi: hồ+băng+lớp băng+cá, ratio mật độ, bar khi variant mật độ", () => {
    const elements = ["cục băng", "mặt nước", "nước lỏng"];
    const g = deriveSceneGraph({
      claimText: "Mật độ băng 0.917 g/cm³ nhỏ hơn mật độ nước 1.000 g/cm³ nên cục băng nổi trên mặt nước.",
      objective: "Vì sao băng nổi",
      mechanism: { primitive: "buoyancy_density", elements, process: "cục băng nổi với phần chìm dưới mặt nước" },
      sceneIndex: 1,
    });
    assert.equal(g.version, "scene-graph.v1");
    for (const kind of ["container", "layer_stack", "solid_block", "bar_compare"] as const) {
      assert.ok(kinds(g).includes(kind), kind);
    }
    const roles = g.nodes.map((n) => n.role);
    for (const role of ["lake_water", "floating_ice", "ice_sheet", "fish_under_ice", "density_compare"]) {
      assert.ok(roles.includes(role), role);
    }
    const solid = g.nodes.find((n) => n.kind === "solid_block")!;
    assert.equal(solid.state?.ratio, 0.917);
    const bar = g.nodes.find((n) => n.kind === "bar_compare")!;
    assert.deepEqual(bar.values, [0.917, 1]);
    assert.ok(g.edges.some((e) => e.relation === "inside"));
    assert.deepEqual(validateSceneGraph(g, elements), []);
  });

  it("Mpemba: 2 container hot/cold contrasts + liquid + thermometer + arrow bay hơi", () => {
    const elements = ["cốc nóng", "cốc lạnh", "mặt thoáng"];
    const g = deriveSceneGraph({
      claimText: "Nước 35°C bay hơi và đối lưu nên cốc nóng đóng băng trước nước 5°C trong cốc lạnh.",
      objective: "Bay hơi ở cốc nóng",
      mechanism: { primitive: "two_state_comparison", elements, process: "hơi bay lên, mực nước giảm" },
      sceneIndex: 1,
    });
    const containers = g.nodes.filter((n) => n.kind === "container");
    assert.equal(containers.length, 2);
    assert.deepEqual(containers.map((n) => n.state?.tone).sort(), ["cold", "hot"]);
    assert.equal(containers.find((n) => n.state?.tone === "hot")?.state?.temperature, 35);
    assert.equal(containers.find((n) => n.state?.tone === "cold")?.state?.temperature, 5);
    assert.equal(g.nodes.filter((n) => n.kind === "liquid").length, 2);
    assert.ok(kinds(g).includes("thermometer") && kinds(g).includes("arrow_flow"));
    assert.ok(g.edges.some((e) => e.relation === "contrasts"));
    assert.deepEqual(validateSceneGraph(g, elements), []);
  });

  it("mạng phân tử + lớp phân tầng đúng họ", () => {
    const latticeEls = ["mạng liên kết hydro", "phân tử nước", "khoảng trống trong mạng"];
    const lattice = deriveSceneGraph({
      claimText: "Mạng liên kết hydro giữ phân tử nước xa nhau tạo khoảng trống.",
      objective: "Cấu trúc mở",
      mechanism: { primitive: "molecular_lattice", elements: latticeEls, process: "mạng mở nhiều khoảng trống" },
      sceneIndex: 2,
    });
    assert.equal(lattice.nodes.filter((n) => n.kind === "node_link").length, 2);
    assert.ok(kinds(lattice).includes("particle_field"));
    assert.ok(lattice.edges.some((e) => e.relation === "contrasts"));
    assert.deepEqual(validateSceneGraph(lattice, latticeEls), []);

    const layerEls = ["lớp băng trên mặt hồ", "nước dưới lớp băng", "đáy hồ"];
    const layers = deriveSceneGraph({
      claimText: "Lớp băng trên mặt hồ cách nhiệt, nước 4°C chìm xuống đáy hồ.",
      objective: "Lớp hồ mùa lạnh",
      mechanism: { primitive: "stratified_layers", elements: layerEls, process: "lớp băng cách nhiệt" },
      sceneIndex: 3,
    });
    for (const kind of ["layer_stack", "container", "solid_block"] as const) {
      assert.ok(kinds(layers).includes(kind), kind);
    }
    assert.ok(layers.nodes.some((n) => n.role === "fish_under_ice"));
    assert.ok(layers.edges.some((e) => e.relation === "above"));
    assert.deepEqual(validateSceneGraph(layers, layerEls), []);
  });

  it("primitive generic: sóng -> wave+particle, xác suất -> particle+bar", () => {
    const waveEls = ["nguồn sóng"];
    const wave = deriveSceneGraph({
      claimText: "Sóng âm dao động lan truyền qua môi trường với tần số cố định.",
      objective: "Sóng lan ra",
      mechanism: { primitive: "process_flow", elements: waveEls, process: "sóng lan ra môi trường" },
      sceneIndex: 0,
    });
    assert.ok(kinds(wave).includes("wave") && kinds(wave).includes("particle_field"));
    assert.deepEqual(validateSceneGraph(wave, waveEls), []);

    const probEls = ["đồng xu", "mặt ngửa"];
    const prob = deriveSceneGraph({
      claimText: "Xác suất tung đồng xu ra mặt ngửa là 50%.",
      objective: "Khả năng ngẫu nhiên",
      mechanism: { primitive: "text_board_fallback", elements: probEls, process: "kết quả ngẫu nhiên" },
      sceneIndex: 0,
    });
    assert.ok(kinds(prob).includes("particle_field") && kinds(prob).includes("bar_compare"));
    assert.deepEqual(prob.nodes.find((n) => n.kind === "bar_compare")?.values, [50]);
    assert.deepEqual(validateSceneGraph(prob, probEls), []);
  });

  it("primitive generic: quỹ đạo/cân bằng/dãy số/tỉ lệ nhận diện từ claim", () => {
    const cases: Array<[string, string[], string[]]> = [
      ["Vệ tinh quay quanh Trái Đất theo quỹ đạo tròn.", ["vệ tinh"], ["orbit"]],
      ["Lực kéo và trọng lực cân bằng nhau nên khối gỗ đứng yên.", ["khối gỗ"], ["balance", "arrow_flow"]],
      ["Dãy số 2, 4, 8, 16 có số hạng gấp đôi số trước.", ["dãy số gấp đôi"], ["number_line", "grid_cells"]],
      ["Tỉ lệ học sinh đạt điểm giỏi là 25 phần trăm.", ["học sinh giỏi"], ["bar_compare"]],
    ];
    for (const [claimText, elements, expected] of cases) {
      const g = deriveSceneGraph({
        claimText,
        objective: "",
        mechanism: { primitive: "text_board_fallback", elements, process: "biến đổi theo điều kiện" },
        sceneIndex: 0,
      });
      for (const kind of expected) assert.ok(kinds(g).includes(kind as never), `${claimText} -> ${kind}`);
      assert.deepEqual(validateSceneGraph(g, elements), [], claimText);
    }
  });

  it("chủ đề lạ: concept chain từ elements, không rỗng, label neo elements", () => {
    const elements = ["quang hợp ở lá", "ánh sáng mặt trời"];
    const g = deriveSceneGraph({
      claimText: "Quang hợp ở lá dùng ánh sáng mặt trời tạo đường cho cây.",
      objective: "Cây tạo đường",
      mechanism: { primitive: "text_board_fallback", elements, process: "ánh sáng được hấp thụ" },
      sceneIndex: 0,
    });
    assert.ok(g.nodes.length >= 2 && g.edges.length >= 1);
    assert.ok(g.nodes.every((n) => elements.some((el) => n.label.includes(el))));
    assert.deepEqual(validateSceneGraph(g, elements), []);
  });

  it("algorithm_board: values từ boardLines; seed deterministic", () => {
    const input = {
      claimText: "Counting sort đếm tần suất từng giá trị rồi xếp lại theo thứ tự.",
      objective: "Đếm rồi xếp",
      mechanism: {
        primitive: "algorithm_board",
        elements: ["mảng đếm tần suất"],
        process: "đếm tần suất rồi xếp lại",
      },
      sceneIndex: 2,
      boardLines: ["3 1 4 1 5"],
    };
    const g1 = deriveSceneGraph(input);
    const g2 = deriveSceneGraph(input);
    assert.deepEqual(g1, g2);
    assert.ok(kinds(g1).includes("grid_cells") && kinds(g1).includes("bar_compare"));
    assert.deepEqual(g1.nodes.find((n) => n.kind === "grid_cells")?.values, [3, 1, 4, 1, 5]);
    assert.notEqual(deriveSceneGraph({ ...input, sceneIndex: 3 }).seed, g1.seed);
    assert.deepEqual(validateSceneGraph(g1, input.mechanism.elements), []);
  });
});

describe("label tự nhiên + graph mỏng", () => {
  it("label chứa element trong câu, không đuôi ngoặc (element)", () => {
    const cases: Array<[string, string[], string, string]> = [
      [
        "Mật độ băng 0.917 g/cm³ nhỏ hơn nước 1.000 g/cm³ nên băng nổi.",
        ["cục băng", "mặt nước", "nước lỏng"],
        "buoyancy_density",
        "cục băng trên mặt hồ",
      ],
      [
        "Sóng âm dao động lan truyền qua môi trường tới tai người nghe.",
        ["nguồn sóng"],
        "process_flow",
        "nguồn sóng phát sóng lan truyền",
      ],
      [
        "Xác suất ra mặt ngửa khi tung đồng xu là 50%.",
        ["xác suất"],
        "text_board_fallback",
        "xác suất cho các kết quả ngẫu nhiên",
      ],
    ];
    for (const [claimText, elements, primitive, expectedLabel] of cases) {
      const g = deriveSceneGraph({
        claimText,
        objective: "",
        mechanism: { primitive, elements, process: "biến đổi theo cơ chế" },
        sceneIndex: 0,
      });
      assert.ok(
        g.nodes.some((n) => n.label === expectedLabel),
        g.nodes.map((n) => n.label).join(" | ")
      );
      for (const node of g.nodes) {
        assert.ok(!/\([^)]*\)\s*$/.test(node.label), node.label);
        assert.ok(!node.label.includes(" — "), node.label);
      }
      assert.deepEqual(validateSceneGraph(g, elements), []);
    }
  });

  it("process_flow enzyme: element trọn từ claim, graph >=3 node, không mảnh động từ", () => {
    const mech = deriveSceneMechanism({
      claimText:
        "Enzyme xúc tác giúp chất phản ứng biến đổi nhanh hơn mà không bị tiêu hao sau phản ứng.",
      objective: "Enzyme xúc tác phản ứng",
      grammar: "flow",
      claimId: "c1",
      boardLines: [],
      sceneIndex: 0,
    });
    assert.equal(mech.primitive, "process_flow");
    // Vòng 3 element trọn: enzyme là phần tử thật của cơ chế nên nằm
    // trong elements (không chỉ graph bổ sung); "tiêu hao" là động từ
    // nên không thành element mảnh.
    assert.deepEqual(mech.elements, ["chất phản ứng", "enzyme xúc tác"]);
    assert.ok(!mech.elements.some((e) => /tiêu hao/i.test(e)));
    assert.ok(mech.graph!.nodes.length >= 3, mech.graph!.nodes.map((n) => n.label).join(" | "));
    assert.ok(
      mech.graph!.nodes.some((n) => /enzyme/i.test(n.label)),
      mech.graph!.nodes.map((n) => n.label).join(" | ")
    );
    assert.deepEqual(validateSceneGraph(mech.graph!, mech.elements), []);
  });

  it("chủ đề lạ 1 element tự trích concept từ claim, graph >=3 node", () => {
    const elements = ["quang hợp ở lá"];
    const g = deriveSceneGraph({
      claimText: "Quang hợp ở lá dùng ánh sáng mặt trời tạo đường cho cây xanh.",
      objective: "",
      mechanism: { primitive: "text_board_fallback", elements, process: "ánh sáng được hấp thụ" },
      sceneIndex: 0,
    });
    assert.ok(g.nodes.length >= 3, g.nodes.map((n) => n.label).join(" | "));
    assert.ok(g.nodes.some((n) => n.label.includes("ánh sáng")), g.nodes.map((n) => n.label).join(" | "));
    assert.deepEqual(validateSceneGraph(g, elements), []);
  });
});

describe("deriveSceneMechanism gắn graph", () => {
  it("mọi nhánh (vật lý/contrast/fallback) đều có graph hợp lệ neo elements", () => {
    const cases = [
      {
        claimText: "Mật độ băng 0.917 g/cm³ nhỏ hơn nước 1.000 g/cm³ nên băng nổi.",
        objective: "Vì sao băng nổi",
        grammar: "flow" as const,
      },
      {
        claimText: "Nước nóng bay hơi, đối lưu đưa nước nóng lên mặt thoáng nên cốc nóng đóng băng trước cốc lạnh.",
        objective: "Bay hơi ở cốc nóng",
        grammar: "comparison" as const,
      },
      {
        claimText: "Động cơ nhiệt biến nhiệt năng thành công cơ học trong xi lanh kín.",
        objective: "Động cơ nhiệt",
        grammar: "flow" as const,
      },
      {
        claimText: "Sóng âm dao động lan truyền qua không khí tới tai người nghe.",
        objective: "Sóng âm",
        grammar: "flow" as const,
      },
    ];
    for (const [i, c] of cases.entries()) {
      const mech = deriveSceneMechanism({
        ...c,
        claimId: `claim_${i}`,
        boardLines: [],
        sceneIndex: i,
      });
      assert.ok(mech.graph, mech.primitive);
      assert.equal(mech.graph!.version, "scene-graph.v1");
      assert.ok(mech.graph!.nodes.length >= 2 && mech.graph!.edges.length >= 1);
      assert.deepEqual(validateSceneGraph(mech.graph!, mech.elements), [], mech.primitive);
    }
  });
});
