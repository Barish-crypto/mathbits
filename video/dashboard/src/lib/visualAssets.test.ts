import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { hasLicensedStock, visualAssetRows } from "./visualAssets.js";

const here = path.dirname(fileURLToPath(import.meta.url));

describe("visualAssetRows", () => {
  it("stock hiện credit/license/sourceUrl để duyệt trước đăng", () => {
    const rows = visualAssetRows([
      {
        sceneIndex: 0,
        visual: {
          asset: {
            source: "licensed_stock",
            license: "CC BY 2.0",
            attribution: '"Iceberg" by Jane Doe is licensed under CC BY 2.0.',
            sourceUrl: "https://example.org/photos/iceberg",
            title: "Iceberg",
            creator: "Jane Doe",
          },
        },
      },
    ]);
    assert.equal(rows[0]!.source, "licensed_stock");
    assert.equal(rows[0]!.sourceLabel, "Stock có license");
    assert.match(rows[0]!.attribution!, /Jane Doe/);
    assert.equal(rows[0]!.creditMissing, false);
    assert.equal(hasLicensedStock(rows), true);
  });

  it("scene chưa có asset -> procedural kèm lý do", () => {
    const rows = visualAssetRows([{ sceneIndex: 1, visual: {} }, { sceneIndex: 2 }]);
    assert.equal(rows[0]!.source, "procedural");
    assert.match(rows[0]!.reason!, /chưa có asset/);
    assert.equal(hasLicensedStock(rows), false);
  });

  it("giữ lý do 429 của sidecar; stock thiếu credit bị đánh dấu", () => {
    const rows = visualAssetRows([
      { sceneIndex: 0, visual: { asset: { source: "procedural", reason: "HTTP 429 — dừng" } } },
      { sceneIndex: 1, visual: { asset: { source: "licensed_stock", path: "x.jpg" } } },
      { sceneIndex: 2, visual: { asset: { source: "generated", path: "g.png" } } },
    ]);
    assert.match(rows[0]!.reason!, /429/);
    assert.equal(rows[1]!.creditMissing, true);
    assert.equal(rows[2]!.sourceLabel, "Generated");
  });

  it("input rỗng/null -> mảng rỗng", () => {
    assert.deepEqual(visualAssetRows(null), []);
    assert.deepEqual(visualAssetRows(undefined), []);
    assert.deepEqual(visualAssetRows([]), []);
  });
});

describe("M811AutonomousCreator hiển thị nguồn hình từng scene", () => {
  it("panel DesignPlan render visualAssetRows + credit stock + cảnh báo thiếu credit", () => {
    const comp = fs.readFileSync(
      path.resolve(here, "../components/M811AutonomousCreator.tsx"),
      "utf8"
    );
    assert.match(comp, /visualAssetRows\(currentJob\.designPlan\.scenes\)/);
    assert.match(comp, /data-testid="m811-create-visual-assets"/);
    assert.match(comp, /creditMissing/);
    assert.match(comp, /duyệt credit trước đăng/);
  });
});
