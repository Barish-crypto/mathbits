import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  summarizeVisualAssets,
  visualAssetCreditLines,
} from "./visualAssetProvenance.js";

const stockScene = {
  sceneIndex: 0,
  visual: {
    mechanism: { primitive: "buoyancy_density", elements: ["tảng băng", "nước"] },
    asset: {
      source: "licensed_stock",
      path: "asset-cache/abc.jpg",
      url: "https://images.example.org/iceberg.jpg",
      license: "CC BY 2.0",
      licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
      attribution: '"Iceberg" by Jane Doe is licensed under CC BY 2.0.',
      sourceUrl: "https://example.org/photos/iceberg",
      title: "Iceberg",
      creator: "Jane Doe",
      mechanismElements: ["tảng băng", "nước"],
      focalRegion: null,
      anchorRegions: [],
    },
  },
};

describe("summarizeVisualAssets", () => {
  it("báo stock kèm credit/license/sourceUrl đầy đủ", () => {
    const [summary] = summarizeVisualAssets({ scenes: [stockScene] });
    assert.equal(summary!.source, "licensed_stock");
    assert.equal(summary!.license, "CC BY 2.0");
    assert.match(summary!.attribution!, /Jane Doe/);
    assert.equal(summary!.sourceUrl, "https://example.org/photos/iceberg");
    assert.equal(summary!.creditMissing, false);
    assert.equal(summary!.reason, null);
  });

  it("scene chưa có asset -> procedural kèm lý do, không im lặng", () => {
    const [summary] = summarizeVisualAssets({
      scenes: [{ sceneIndex: 2, visual: { mechanism: { elements: ["cốc nóng"] } } }],
    });
    assert.equal(summary!.sceneIndex, 2);
    assert.equal(summary!.source, "procedural");
    assert.match(summary!.reason!, /chưa có asset/);
    assert.deepEqual(summary!.mechanismElements, ["cốc nóng"]);
  });

  it("giữ lý do procedural của sidecar (vd HTTP 429)", () => {
    const [summary] = summarizeVisualAssets({
      scenes: [{
        sceneIndex: 1,
        visual: { asset: { source: "procedural", reason: "Openverse HTTP 429 — dừng" } },
      }],
    });
    assert.equal(summary!.source, "procedural");
    assert.match(summary!.reason!, /429/);
  });

  it("stock thiếu attribution/license bị đánh dấu creditMissing", () => {
    const [summary] = summarizeVisualAssets({
      scenes: [{
        sceneIndex: 0,
        visual: { asset: { source: "licensed_stock", path: "x.jpg" } },
      }],
    });
    assert.equal(summary!.creditMissing, true);
  });

  it("generated giữ nguyên; plan hỏng/null -> mảng rỗng", () => {
    const [summary] = summarizeVisualAssets({
      scenes: [{ sceneIndex: 0, visual: { asset: { source: "generated", path: "g.png" } } }],
    });
    assert.equal(summary!.source, "generated");
    assert.deepEqual(summarizeVisualAssets(null), []);
    assert.deepEqual(summarizeVisualAssets({}), []);
    assert.deepEqual(summarizeVisualAssets("rác"), []);
  });
});

describe("visualAssetCreditLines", () => {
  it("chỉ stock có attribution thật, khử trùng lặp", () => {
    const summaries = summarizeVisualAssets({
      scenes: [
        stockScene,
        { ...stockScene, sceneIndex: 1 },
        { sceneIndex: 2, visual: {} },
        { sceneIndex: 3, visual: { asset: { source: "licensed_stock", path: "y.jpg" } } },
      ],
    });
    assert.deepEqual(visualAssetCreditLines(summaries), [
      '"Iceberg" by Jane Doe is licensed under CC BY 2.0.',
    ]);
  });
});
