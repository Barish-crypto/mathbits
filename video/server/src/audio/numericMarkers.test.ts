import assert from "node:assert/strict";
import test from "node:test";
import {
  assertNumericMarkers,
  buildNumericMarkers,
  parseNarrationNumbers,
  validateNumericMarkers,
} from "./numericMarkers.js";

// Mẫu COFER thật (timing-manifest-music.json, gói 16883a74): segment
// biên đo thật, spokenText là bản đọc VieNeu Thái Sơn đã synth.
const COFER_ENTRIES = [
  {
    segmentId: "hook-01",
    sceneId: "hook-01",
    claimIds: [] as string[],
    displayText: "Đồng tiền ai cũng tin nhất, đang lặng lẽ mất chỗ.",
    spokenText: "Đồng tiền ai cũng tin nhất, đang lặng lẽ mất chỗ.",
    startSec: 0,
    endSec: 2.96,
  },
  {
    segmentId: "hook-02",
    sceneId: "hook-02",
    claimIds: ["cofer-usd-share"],
    displayText: "Quý 2/2026, theo COFER của IMF, đô la Mỹ còn 56,70% dự trữ ngoại hối toàn cầu.",
    spokenText:
      "Quý hai năm hai nghìn hai mươi sáu, theo COFER của IMF, đô la Mỹ còn năm mươi sáu phẩy bảy mươi phần trăm dự trữ ngoại hối toàn cầu.",
    startSec: 3.28,
    endSec: 11.6,
  },
  {
    segmentId: "hook-03",
    sceneId: "hook-03",
    claimIds: ["cofer-eur-share"],
    displayText: "Euro đứng thứ hai, với 20,60%.",
    spokenText: "Euro đứng thứ hai, với hai mươi phẩy sáu mươi phần trăm.",
    startSec: 11.92,
    endSec: 15.28,
  },
];

test("COFER: marker cho Quý 2/2026, 56,70%, 20,60% kèm claim và fraction đúng scale", () => {
  const markers = buildNumericMarkers(COFER_ENTRIES);
  assert.equal(markers.length, 3);
  const [quarter, usd, eur] = markers;
  assert.equal(quarter!.kind, "time_period");
  assert.equal(quarter!.displayValue, "Quý 2/2026");
  assert.deepEqual(quarter!.claimIds, ["cofer-usd-share"]);
  assert.equal(usd!.kind, "percent");
  assert.equal(usd!.displayValue, "56,70%");
  assert.equal(usd!.numericValue, 56.7);
  assert.equal(usd!.fraction, 0.567);
  assert.equal(eur!.displayValue, "20,60%");
  assert.equal(eur!.numericValue, 20.6);
  assert.equal(eur!.fraction, 0.206);
  assert.deepEqual(eur!.claimIds, ["cofer-eur-share"]);
});

test("mốc đọc số nằm trong segment đo thật, đúng thứ tự, khai ước lượng token", () => {
  const markers = buildNumericMarkers(COFER_ENTRIES);
  for (const marker of markers) {
    const entry = COFER_ENTRIES.find((e) => e.segmentId === marker.segmentId)!;
    assert.ok(marker.startSec >= entry.startSec && marker.endSec <= entry.endSec);
    assert.ok(marker.endSec > marker.startSec);
    assert.equal(marker.timingSource, "estimated_token_in_measured_segment");
    assert.equal(marker.spokenMatch, true, `${marker.displayValue} phải khớp spokenText`);
    assert.equal(marker.timingBasis, "spoken_token");
  }
  // 56,70% đọc ở nửa sau hook-02, không phải đầu segment.
  const usd = markers.find((m) => m.displayValue === "56,70%")!;
  assert.ok(usd.startSec > 3.28 + (11.6 - 3.28) / 2, `startSec=${usd.startSec}`);
});

test("quantity có hệ số tỷ/triệu và số nghìn chấm: absoluteValue đúng", () => {
  const markers = buildNumericMarkers([
    {
      segmentId: "s1",
      claimIds: ["c1"],
      displayText: "Dự trữ đạt 1.092,4 tỷ USD, tăng 863,3 triệu trong năm 2026.",
      spokenText:
        "Dự trữ đạt một nghìn không trăm chín mươi hai phẩy bốn tỷ USD, tăng tám trăm sáu mươi ba phẩy ba triệu trong năm hai nghìn không trăm hai mươi sáu.",
      startSec: 0,
      endSec: 10,
    },
  ]);
  const ty = markers.find((m) => m.unit === "tỷ")!;
  assert.equal(ty.numericValue, 1092.4);
  assert.equal(ty.absoluteValue, 1092.4e9);
  const trieu = markers.find((m) => m.unit === "triệu")!;
  assert.equal(trieu.absoluteValue, 863.3e6);
  const year = markers.find((m) => m.kind === "year")!;
  assert.equal(year.numericValue, 2026);
});

test("spokenText không chứa cụm đọc -> fallback display_offset, spokenMatch=false", () => {
  const markers = buildNumericMarkers([
    {
      segmentId: "s1",
      displayText: "Tỉ lệ còn 92% hôm nay.",
      spokenText: "Tỉ lệ còn rất cao hôm nay.",
      startSec: 5,
      endSec: 9,
    },
  ]);
  assert.equal(markers.length, 1);
  assert.equal(markers[0]!.spokenMatch, false);
  assert.equal(markers[0]!.timingBasis, "display_offset");
  assert.ok(markers[0]!.startSec >= 5 && markers[0]!.endSec <= 9);
});

test("validator: thiếu marker / marker ngoài segment là violation, assert ném NUMERIC_MARKER_VIOLATION", () => {
  const markers = buildNumericMarkers(COFER_ENTRIES);
  assert.deepEqual(validateNumericMarkers(COFER_ENTRIES, markers), []);
  assertNumericMarkers(COFER_ENTRIES, markers);
  const missing = markers.slice(1);
  assert.ok(validateNumericMarkers(COFER_ENTRIES, missing).length > 0);
  assert.throws(
    () => assertNumericMarkers(COFER_ENTRIES, missing),
    /NUMERIC_MARKER_VIOLATION/
  );
  const outside = markers.map((m, i) => (i === 0 ? { ...m, endSec: 99 } : m));
  assert.ok(
    validateNumericMarkers(COFER_ENTRIES, outside).some((v) => v.includes("ngoài segment"))
  );
});

test("parse không đếm trùng: quý không sinh thêm số 2 và 2026 riêng", () => {
  const parsed = parseNarrationNumbers("Quý 2/2026 đạt 56,70%, quý trước 57,18%.");
  assert.deepEqual(
    parsed.map((p) => p.displayValue),
    ["Quý 2/2026", "56,70%", "57,18%"]
  );
});
