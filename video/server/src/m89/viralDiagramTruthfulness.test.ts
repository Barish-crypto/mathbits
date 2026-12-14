import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { describe, it } from "node:test";
import { pythonNumpySkipReason, resolvePythonInterpreter } from "./pythonRuntime.js";

import { AUTONOMOUS_CURATED_CATALOG } from "../m811/topicAndResearch.js";
import {
  findCuratedStemSpec,
  GENERIC_DIAGRAM_TYPE,
  resolveCuratedDiagramType,
} from "../m87/curatedStemRegistry.js";

/**
 * Regression: ~half of the autonomous catalog has no curated STEM spec. Those topics used to
 * fall back to `tree_nodes`, which draws a FIXED Huffman tree with invented "A:45%" data.
 * That made unrelated videos (Photosynthesis, Merge Sort, ...) look identical and wrong.
 */
describe("Diagram truthfulness for topics without a dedicated archetype", () => {
  it("unknown topics resolve to the generic concept_map archetype, never the Huffman tree", () => {
    assert.equal(GENERIC_DIAGRAM_TYPE, "concept_map");
    assert.equal(resolveCuratedDiagramType(null), "concept_map");
  });

  it("only the Huffman spec may use tree_nodes across the whole autonomous catalog", () => {
    const offenders: string[] = [];
    for (const entry of AUTONOMOUS_CURATED_CATALOG) {
      const spec = findCuratedStemSpec(entry.topic);
      const dt = resolveCuratedDiagramType(spec);
      const isHuffman = spec?.id === "huffman_coding";
      if (!isHuffman && dt === "tree_nodes") offenders.push(`${entry.topic} -> ${dt}`);
    }
    assert.deepEqual(offenders, [], `Topics wrongly drawing the Huffman tree:\n${offenders.join("\n")}`);
  });

  it("the Huffman topic still keeps its dedicated tree archetype", () => {
    const spec = findCuratedStemSpec("Huffman Coding Compression");
    assert.ok(spec, "Huffman spec must still be matched");
    assert.equal(resolveCuratedDiagramType(spec), "tree_nodes");
  });

  it("concept_map renders in both 9:16 and 16:9, is deterministic, and its labels come from the scene content", (t) => {
    const pyCheck = [
      "import sys, hashlib",
      "sys.path.insert(0, 'src/m89')",
      "import viralMotionRenderer as v",
      "from PIL import Image, ImageDraw",
      "fonts = v.build_fonts(1.0)",
      "accent = (34, 211, 238)",
      "def render(cards, center, W, H, rect):",
      "    im = Image.new('RGB', (W, H), (8, 12, 24))",
      "    dr = ImageDraw.Draw(im)",
      "    meta = {'diagramType': 'concept_map', 'conceptCards': cards, 'conceptCenter': center}",
      "    v.draw_concept_stage(dr, rect, 2.3, 0.4, 0, accent, fonts, meta)",
      "    return hashlib.sha256(im.tobytes()).hexdigest(), im.getextrema()",
      "cards_a = ['Ánh sáng được hấp thụ bởi diệp lục', 'Nước bị tách thành oxy', 'Chu trình Calvin tạo glucose']",
      "cards_b = ['Ý một', 'Ý hai', 'Ý ba']",
      "rect_p = (52, 420, 1028, 1290)",
      "rect_l = (70, 260, 1180, 960)",
      "h_a, ext_a = render(cards_a, 'Quang hợp', 1080, 1920, rect_p)",
      "h_a2, _ = render(cards_a, 'Quang hợp', 1080, 1920, rect_p)",
      "h_b, _ = render(cards_b, 'Merge Sort', 1080, 1920, rect_p)",
      "h_l, ext_l = render(cards_a, 'Quang hợp', 1920, 1080, rect_l)",
      "assert h_a == h_a2, 'concept_map must be deterministic'",
      "assert h_a != h_b, 'different scene content must produce a different concept map'",
      "assert ext_a[1][1] > 40 and ext_l[1][1] > 40, 'concept_map must draw visible content'",
      "print('OK_CONCEPT_MAP')",
    ].join("\n");
    // Python renderer needs numpy+Pillow; skip explicitly when the
    // environment lacks them (CI), run for real when present.
    const numpySkip = pythonNumpySkipReason();
    if (numpySkip) return t.skip(numpySkip);
    const out = execFileSync(resolvePythonInterpreter(), ["-c", pyCheck], { cwd: process.cwd(), encoding: "utf8", timeout: 45_000 });
    assert.match(out, /OK_CONCEPT_MAP/);
  });


  it("each of the 3 scenes shows a visually distinct diagram (archetype -> process chain -> concept map), with motion", (t) => {
    const pyCheck = [
      "import sys, hashlib",
      "sys.path.insert(0, 'src/m89')",
      "import viralMotionRenderer as v",
      "from PIL import Image, ImageDraw",
      "import numpy as np",
      "fonts = v.build_fonts(1.0)",
      "accent = (34, 211, 238)",
      "rect = (52, 420, 1028, 1290)",
      "cards = ['Ánh sáng kích hoạt chuỗi phản ứng', 'Năng lượng được lưu thành ATP', 'Carbon được cố định thành đường']",
      "def frame(dt, sc, t, center='Quang hợp'):",
      "    im = Image.new('RGB', (1080, 1920), (8, 12, 24))",
      "    dr = ImageDraw.Draw(im)",
      "    meta = {'diagramType': dt, 'conceptCards': cards, 'conceptCenter': center}",
      "    v.draw_concept_stage(dr, rect, t, t, sc, accent, fonts, meta)",
      "    return np.asarray(im.crop(rect), dtype=np.float32)",
      "for dt in ('pulsar_beam', 'concept_map'):",
      "    s0, s1, s2 = frame(dt, 0, 2.0), frame(dt, 1, 2.0), frame(dt, 2, 2.0)",
      "    h = [hashlib.sha256(x.tobytes()).hexdigest() for x in (s0, s1, s2)]",
      "    assert len(set(h)) == 3, f'{dt}: scenes not distinct {h}'",
      "    a, b = frame(dt, 1, 0.5), frame(dt, 1, 3.1)",
      "    assert float(np.mean(np.abs(a - b))) > 0.25, f'{dt}: process chain has no motion'",
      "print('OK_PER_SCENE_VISUALS')",
    ].join("\n");
    // Python renderer needs numpy+Pillow; skip explicitly when the
    // environment lacks them (CI), run for real when present.
    const numpySkip = pythonNumpySkipReason();
    if (numpySkip) return t.skip(numpySkip);
    const out = execFileSync(resolvePythonInterpreter(), ["-c", pyCheck], { cwd: process.cwd(), encoding: "utf8", timeout: 45_000 });
    assert.match(out, /OK_PER_SCENE_VISUALS/);
  });
});