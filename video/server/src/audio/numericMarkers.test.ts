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
  const ty = markers.find((m) => m.unit === "tỷ USD")!;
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

test("Paul hook0457 Q3/Q5/Q6: giữ unit tấn (kể cả số nghìn chấm), điểm phần trăm = pp", () => {
  const parsed = parseNarrationNumbers(
    "Vàng đạt 1.092,4 tấn, tăng 0,12 điểm phần trăm, thêm 863 tấn nữa."
  );
  assert.deepEqual(
    parsed.map((p) => [p.displayValue, p.kind, p.numericValue, p.unit]),
    [
      ["1.092,4 tấn", "quantity", 1092.4, "tấn"],
      ["0,12 điểm phần trăm", "percentage_point", 0.12, "pp"],
      ["863 tấn", "quantity", 863, "tấn"],
    ]
  );
  const markers = buildNumericMarkers([
    {
      segmentId: "s1",
      claimIds: ["c1"],
      displayText: "Tỉ trọng tăng 0,12 điểm phần trăm.",
      spokenText: "Tỉ trọng tăng không phẩy mười hai điểm phần trăm.",
      startSec: 0,
      endSec: 6,
    },
  ]);
  assert.equal(markers[0]!.fraction, 0.0012);
  assert.equal(markers[0]!.spokenMatch, true);
});

test("Paul hook0457 W2-W5: validator bắt cửa sổ đầu segment, fraction lệch, displayValue sai, unit sai", () => {
  const markers = buildNumericMarkers(COFER_ENTRIES);
  const usd = markers.find((m) => m.displayValue === "56,70%")!;
  const mutate = (patch: Partial<typeof usd>) =>
    markers.map((m) => (m === usd ? { ...m, ...patch } : m));
  // W2: cửa sổ dời về đầu segment hook-02 (3,28s) dù số đọc giữa segment.
  assert.ok(
    validateNumericMarkers(COFER_ENTRIES, mutate({ startSec: 3.28, endSec: 3.6 })).some((v) =>
      v.includes("không chứa mốc đọc")
    )
  );
  // W3: fraction lệch 0,01.
  assert.ok(
    validateNumericMarkers(COFER_ENTRIES, mutate({ fraction: 0.577 })).some((v) =>
      v.includes("fraction")
    )
  );
  // W4: displayValue 57,18% thay vì 56,70%.
  assert.ok(
    validateNumericMarkers(
      COFER_ENTRIES,
      mutate({ displayValue: "57,18%", numericValue: 57.18, fraction: 0.5718 })
    ).length > 0
  );
  // W5: unit % -> tấn.
  assert.ok(
    validateNumericMarkers(COFER_ENTRIES, mutate({ unit: "tấn" })).some((v) =>
      v.includes("unit")
    )
  );
});

test("neo ASR word timestamps thật: mốc lấy từ token ASR, validator chặn lệch >0,5s", () => {
  const entry = {
    segmentId: "s1",
    claimIds: ["c1"],
    displayText: "Dự trữ còn 863 tấn vàng.",
    spokenText: "Dự trữ còn tám trăm sáu mươi ba tấn vàng.",
    startSec: 10,
    endSec: 16,
    wordTimestamps: [
      { word: "Dự", startSec: 10.1, endSec: 10.4 },
      { word: "trữ", startSec: 10.4, endSec: 10.8 },
      { word: "còn", startSec: 10.8, endSec: 11.1 },
      { word: "tám", startSec: 12.5, endSec: 12.8 },
      { word: "trăm", startSec: 12.8, endSec: 13.1 },
      { word: "sáu", startSec: 13.1, endSec: 13.4 },
      { word: "mươi", startSec: 13.4, endSec: 13.7 },
      { word: "ba", startSec: 13.7, endSec: 14.0 },
      { word: "tấn", startSec: 14.0, endSec: 14.4 },
      { word: "vàng", startSec: 14.4, endSec: 15.0 },
    ],
  };
  const markers = buildNumericMarkers([entry]);
  assert.equal(markers[0]!.timingBasis, "asr_word");
  assert.equal(markers[0]!.timingSource, "asr_word_timestamps");
  assert.equal(markers[0]!.startSec, 12.5);
  assert.equal(markers[0]!.endSec, 14.4);
  assert.deepEqual(validateNumericMarkers([entry], markers), []);
  const shifted = markers.map((m) => ({ ...m, startSec: 11.5, endSec: 13.4 }));
  assert.ok(
    validateNumericMarkers([entry], shifted).some((v) => v.includes("lệch mốc ASR"))
  );
});

test("số trùng trong segment neo vào lần đọc tương ứng", () => {
  const markers = buildNumericMarkers([
    {
      segmentId: "s1",
      displayText: "Từ 863 tấn lên 863 tấn.",
      spokenText: "Từ tám trăm sáu mươi ba tấn lên tám trăm sáu mươi ba tấn.",
      startSec: 0,
      endSec: 10,
    },
  ]);
  assert.equal(markers.length, 2);
  assert.ok(markers[1]!.startSec > markers[0]!.startSec);
});
