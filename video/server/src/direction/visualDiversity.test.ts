import test from "node:test";
import assert from "node:assert/strict";
import type { ShotSpec, ShotAssetRef } from "./types.js";
import { buildDiversityReport, DiversityTracker, NEAR_DUPLICATE_HAMMING } from "./visualDiversity.js";

function asset(assetId: string, dHash?: string): ShotAssetRef {
  return { assetId, localPath: `/tmp/${assetId}.jpg`, provider: "pexels", kind: "photo", metadataText: "", dHash };
}

function shot(i: number, over: Partial<ShotSpec> = {}): ShotSpec {
  return {
    shotId: `shot-${i}`,
    sceneId: `scene-${i}`,
    segmentId: `seg-${i}`,
    index: i - 1,
    narrativePurpose: "explanation",
    subject: "coffee",
    composition: "centered",
    shotType: "medium",
    cameraMovement: "static",
    focalLengthMm: 35,
    depthOfField: "medium",
    lighting: "natural_daylight",
    colorPalette: [],
    durationSec: 2,
    startSec: (i - 1) * 2,
    transitionIn: "hard_cut",
    transitionOut: "hard_cut",
    narrationSegment: "",
    visualAssets: [],
    continuityReferences: [],
    productionMode: "stock_composite",
    ...over,
  };
}

test("NEAR_DUPLICATE_HAMMING is 8", () => {
  assert.equal(NEAR_DUPLICATE_HAMMING, 8);
});

test("empty shot list yields a zero report", () => {
  const r = buildDiversityReport([]);
  assert.deepEqual(r, {
    uniqueAssets: 0,
    totalShots: 0,
    repeatedAssetRate: 0,
    intentionalReuse: 0,
    repeatedCompositions: 0,
    repeatedCameraMoves: 0,
    shotTypeVariety: 0,
    nearDuplicatePairs: [],
  });
});

test("reuse is intentional only when the later shot references the earlier one", () => {
  const shots = [
    shot(1, { visualAssets: [asset("pexels:1")] }),
    shot(2, { visualAssets: [asset("pexels:1")], continuityReferences: ["shot-1"] }),
    shot(3, { visualAssets: [asset("pexels:1")] }),
    shot(4, { visualAssets: [asset("pixabay:9")] }),
  ];
  const r = buildDiversityReport(shots);
  assert.equal(r.uniqueAssets, 2);
  assert.equal(r.totalShots, 4);
  assert.equal(r.intentionalReuse, 1);
  assert.equal(r.repeatedAssetRate, 1 / 4);
});

test("an earlier shot referencing a later one does not make the later reuse intentional", () => {
  const shots = [
    shot(1, { visualAssets: [asset("a")], continuityReferences: ["shot-2"] }),
    shot(2, { visualAssets: [asset("a")] }),
  ];
  const r = buildDiversityReport(shots);
  assert.equal(r.intentionalReuse, 0);
  assert.equal(r.repeatedAssetRate, 0.5);
});

test("consecutive compositions / camera moves and shot type variety are counted", () => {
  const shots = [
    shot(1, { composition: "centered", cameraMovement: "push_in", shotType: "wide" }),
    shot(2, { composition: "centered", cameraMovement: "push_in", shotType: "close_up" }),
    shot(3, { composition: "rule_of_thirds_left", cameraMovement: "push_in", shotType: "close_up" }),
    shot(4, { composition: "centered", cameraMovement: "pan_left", shotType: "macro" }),
  ];
  const r = buildDiversityReport(shots);
  assert.equal(r.repeatedCompositions, 1);
  assert.equal(r.repeatedCameraMoves, 2);
  assert.equal(r.shotTypeVariety, 3 / 4);
});

test("near-duplicate pairs use dHash hamming <= 8 and flag intentional continuity", () => {
  const h1 = "ffffffffffffffff";
  const h2 = "ffffffffffffff00"; // 8 bits from h1
  const h3 = "fffffffffffff000"; // 12 bits from h1, 4 from h2
  const far = "0000000000000000";
  const shots = [
    shot(1, { visualAssets: [asset("a", h1)] }),
    shot(2, { visualAssets: [asset("b", h2)], continuityReferences: ["shot-1"] }),
    shot(3, { visualAssets: [asset("c", h3)] }),
    shot(4, { visualAssets: [asset("d", far)] }),
    shot(5, { visualAssets: [asset("e")] }),
  ];
  const r = buildDiversityReport(shots);
  assert.deepEqual(r.nearDuplicatePairs, [
    { a: "shot-1", b: "shot-2", hamming: 8, intentional: true },
    { a: "shot-2", b: "shot-3", hamming: 4, intentional: false },
  ]);
});

test("DiversityTracker registers assets and finds the closest near duplicate", () => {
  const t = new DiversityTracker();
  assert.equal(t.isUsed("a"), false);
  t.register(shot(1), asset("a", "ffffffffffffffff"));
  t.register(shot(2), asset("b", "fffffffffffffff0"));
  t.register(shot(3), asset("c"));
  assert.equal(t.isUsed("a"), true);
  assert.equal(t.isUsed("c"), true);
  assert.deepEqual(t.shotsUsing("a"), ["shot-1"]);

  const m = t.nearDuplicateOf("fffffffffffffff1");
  assert.deepEqual(m, { shotId: "shot-2", assetId: "b", hamming: 1 });
  assert.deepEqual(t.nearDuplicateOf("fffffffffffffff1", ["shot-2"]), { shotId: "shot-1", assetId: "a", hamming: 3 });
  assert.equal(t.nearDuplicateOf("0000000000000000"), null);
  assert.equal(t.nearDuplicateOf(null), null);
  assert.equal(t.nearDuplicateOf("fffffffffffffff1", new Set(["shot-1", "shot-2"])), null);
});
