import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SHOT_TYPE_BY_PURPOSE,
  compositionForShot,
  defaultMovementFor,
  depthOfFieldForShot,
  focalLengthForShot,
  makeShotSpec,
  shotTypeForPurpose,
  summarizeShotList,
  validateShotSpecs,
} from "./shotSpec.js";
import type { CameraPath, NarrativePurpose, ShotAssetRef, ShotSpec, ShotType } from "./types.js";

const asset: ShotAssetRef = {
  assetId: "pexels:1",
  localPath: "a.jpg",
  provider: "pexels",
  kind: "photo",
  metadataText: "coffee",
};

const SIX: Array<[ShotType, ShotSpec["cameraMovement"]]> = [
  ["close_up", "push_in"],
  ["wide", "pan_left"],
  ["medium", "dolly_in"],
  ["macro", "tilt_up"],
  ["over_the_shoulder", "truck_left"],
  ["medium_close_up", "pull_out"],
];

function validList(): ShotSpec[] {
  return SIX.map(([shotType, cameraMovement], i) =>
    makeShotSpec({
      shotId: `shot-${i + 1}`,
      sceneId: `scene-${i + 1}`,
      segmentId: `seg-${i + 1}`,
      index: i,
      narrativePurpose: "explanation",
      subject: "coffee cup",
      durationSec: 2.5,
      startSec: i * 2.5,
      narrationSegment: "text",
      shotType,
      cameraMovement,
      visualAssets: [asset],
    }),
  );
}

function issuesFor(list: ShotSpec[], opts?: { totalSec?: number }) {
  return validateShotSpecs(list, opts);
}

function errorFields(list: ShotSpec[], opts?: { totalSec?: number }): string[] {
  return issuesFor(list, opts)
    .filter((i) => i.severity === "error")
    .map((i) => i.field);
}

function warningFields(list: ShotSpec[], opts?: { totalSec?: number }): string[] {
  return issuesFor(list, opts)
    .filter((i) => i.severity === "warning")
    .map((i) => i.field);
}

const goodCamera = (): CameraPath => ({
  movement: "push_in",
  motionClass: "ken_burns",
  keyframes: [
    { t: 0, cx: 0.5, cy: 0.5, zoom: 1 },
    { t: 1, cx: 0.5, cy: 0.5, zoom: 1.2 },
  ],
});

describe("validateShotSpecs", () => {
  it("accepts a valid 6-shot 15s list with no issues", () => {
    const list = validList();
    list[0].camera = goodCamera();
    assert.deepEqual(issuesFor(list, { totalSec: 15 }), []);
  });

  it("reports missing ids and empty subject", () => {
    const list = validList();
    list[0].shotId = "";
    list[1].sceneId = " ";
    list[2].segmentId = "";
    list[3].subject = "  ";
    const fields = errorFields(list);
    for (const f of ["shotId", "sceneId", "segmentId", "subject"]) assert.ok(fields.includes(f), f);
  });

  it("reports bad duration, start and focal length", () => {
    const list = validList();
    list[0].durationSec = Number.NaN;
    list[1].durationSec = 0;
    list[2].startSec = -1;
    list[3].focalLengthMm = 9;
    list[4].focalLengthMm = 201;
    const issues = issuesFor(list).filter((i) => i.severity === "error");
    assert.ok(issues.some((i) => i.shotId === "shot-1" && i.field === "durationSec"));
    assert.ok(issues.some((i) => i.shotId === "shot-2" && i.field === "durationSec"));
    assert.ok(issues.some((i) => i.shotId === "shot-3" && i.field === "startSec"));
    assert.ok(issues.some((i) => i.shotId === "shot-4" && i.field === "focalLengthMm"));
    assert.ok(issues.some((i) => i.shotId === "shot-5" && i.field === "focalLengthMm"));
  });

  it("accepts boundary focal lengths 10 and 200", () => {
    const list = validList();
    list[0].focalLengthMm = 10;
    list[1].focalLengthMm = 200;
    assert.equal(errorFields(list).includes("focalLengthMm"), false);
  });

  it("reports duplicate shotIds", () => {
    const list = validList();
    list[3].shotId = "shot-2";
    const dup = issuesFor(list).filter((i) => i.severity === "error" && i.message.includes("duplicate"));
    assert.equal(dup.length, 1);
  });

  it("reports unsorted shots", () => {
    const list = validList();
    [list[1], list[2]] = [list[2], list[1]];
    assert.ok(issuesFor(list).some((i) => i.severity === "error" && i.message.includes("not sorted")));
  });

  it("reports gaps and overlaps above 0.05s but tolerates smaller ones", () => {
    const gap = validList();
    gap[3].startSec += 0.2;
    assert.ok(issuesFor(gap).some((i) => i.message.includes("gap")));
    const overlap = validList();
    overlap[3].startSec -= 0.2;
    assert.ok(issuesFor(overlap).some((i) => i.message.includes("overlap")));
    const tiny = validList();
    tiny[3].startSec += 0.04;
    assert.equal(errorFields(tiny).length, 0);
  });

  it("checks total duration within 0.1s", () => {
    assert.equal(errorFields(validList(), { totalSec: 15.09 }).length, 0);
    assert.ok(errorFields(validList(), { totalSec: 15.5 }).includes("durationSec"));
    assert.ok(errorFields([], { totalSec: 15 }).includes("durationSec"));
  });

  it("reports continuity references to unknown, same or later shots", () => {
    const list = validList();
    list[2].continuityReferences = ["shot-1"];
    assert.equal(errorFields(list).length, 0);
    list[3].continuityReferences = ["nope"];
    list[4].continuityReferences = ["shot-6"];
    list[1].continuityReferences = ["shot-2"];
    const issues = issuesFor(list).filter((i) => i.field === "continuityReferences");
    assert.deepEqual(issues.map((i) => i.shotId).sort(), ["shot-2", "shot-4", "shot-5"]);
  });

  it("validates camera keyframes", () => {
    const cases: Array<(c: CameraPath) => void> = [
      (c) => (c.keyframes = [c.keyframes[0]]),
      (c) => (c.keyframes[1].t = 0.9),
      (c) => (c.keyframes[0].t = 0.1),
      (c) => (c.keyframes[1].zoom = 0.9),
      (c) => (c.keyframes[1].cx = Number.NaN),
      (c) => (c.keyframes[0].cy = Number.POSITIVE_INFINITY),
      (c) => (c.keyframes = [c.keyframes[0], { t: 0.6, cx: 0.5, cy: 0.5, zoom: 1.1 }, { t: 0.4, cx: 0.5, cy: 0.5, zoom: 1.1 }, c.keyframes[1]]),
      (c) => (c.keyframes[1].t = 1.5),
    ];
    for (const [n, mutate] of cases.entries()) {
      const list = validList();
      const cam = goodCamera();
      mutate(cam);
      list[0].camera = cam;
      assert.ok(
        issuesFor(list).some((i) => i.severity === "error" && i.field.startsWith("camera")),
        `camera case ${n}`,
      );
    }
  });

  it("warns on empty assets, weak alignment and long shots", () => {
    const list = validList();
    list[0].visualAssets = [];
    const align = { score: 0.1, method: "lexical_metadata" as const, matchedTerms: [], contradictions: [], confidence: "low" as const };
    list[1].alignment = align;
    list[2].alignment = { ...align, confidence: "uncertain" };
    list[3].alignment = { ...align, confidence: "high" };
    list[4].durationSec = 4.6;
    const warnings = issuesFor(list).filter((i) => i.severity === "warning");
    assert.ok(warnings.some((w) => w.shotId === "shot-1" && w.field === "visualAssets"));
    assert.ok(warnings.some((w) => w.shotId === "shot-2" && w.field === "alignment"));
    assert.ok(warnings.some((w) => w.shotId === "shot-3" && w.field === "alignment"));
    assert.ok(!warnings.some((w) => w.shotId === "shot-4" && w.field === "alignment"));
    assert.ok(warnings.some((w) => w.shotId === "shot-5" && w.field === "durationSec"));
    assert.ok(!warnings.some((w) => w.shotId === "shot-6" && w.field === "durationSec"));
  });

  it("warns when the same shot type or movement repeats 3+ times", () => {
    const list = validList();
    for (const i of [0, 1, 2]) list[i].shotType = "medium";
    for (const i of [3, 4, 5]) list[i].cameraMovement = "pan_left";
    const warnings = issuesFor(list).filter((i) => i.severity === "warning");
    assert.deepEqual(warnings.filter((w) => w.field === "shotType").map((w) => w.shotId), ["shot-3"]);
    assert.deepEqual(warnings.filter((w) => w.field === "cameraMovement").map((w) => w.shotId), ["shot-6"]);
    const two = validList();
    two[3].shotType = "medium";
    assert.equal(warningFields(two).includes("shotType"), false);
  });
});

describe("shotTypeForPurpose", () => {
  const purposes = Object.keys(SHOT_TYPE_BY_PURPOSE) as NarrativePurpose[];

  it("picks the first table choice without a previous shot", () => {
    for (const p of purposes) {
      assert.equal(shotTypeForPurpose(p, { index: 2, total: 6, literal: true }), SHOT_TYPE_BY_PURPOSE[p][0], p);
    }
  });

  it("matches the documented purpose table", () => {
    assert.deepEqual(SHOT_TYPE_BY_PURPOSE.context, ["establishing", "wide"]);
    assert.deepEqual(SHOT_TYPE_BY_PURPOSE.emphasis[0], "extreme_close_up");
    assert.equal(SHOT_TYPE_BY_PURPOSE.cta[0], "medium_close_up");
    assert.ok(SHOT_TYPE_BY_PURPOSE.problem.includes("point_of_view"));
  });

  it("uses establishing for a non-literal hook at index 0 only", () => {
    assert.equal(shotTypeForPurpose("hook", { index: 0, total: 5, literal: false }), "establishing");
    assert.equal(shotTypeForPurpose("hook", { index: 0, total: 5, literal: true }), "close_up");
    assert.equal(shotTypeForPurpose("hook", { index: 1, total: 5, literal: false }), "close_up");
  });

  it("takes the alternative when the first choice equals previous", () => {
    for (const p of purposes) {
      const [first, alt] = SHOT_TYPE_BY_PURPOSE[p];
      assert.equal(shotTypeForPurpose(p, { index: 3, total: 6, previous: first, literal: true }), alt, p);
      assert.equal(shotTypeForPurpose(p, { index: 3, total: 6, previous: alt, literal: true }), first, p);
    }
    assert.equal(shotTypeForPurpose("hook", { index: 0, total: 5, previous: "establishing", literal: false }), "close_up");
  });

  it("is deterministic", () => {
    const ctx = { index: 4, total: 8, previous: "wide" as ShotType, literal: true };
    assert.equal(shotTypeForPurpose("transition", ctx), shotTypeForPurpose("transition", ctx));
  });
});

describe("lens, depth of field and composition", () => {
  it("maps focal length per shot type and keeps wide at zoom 1", () => {
    assert.equal(focalLengthForShot("extreme_wide"), 16);
    assert.equal(focalLengthForShot("wide"), 24);
    assert.equal(focalLengthForShot("medium"), 35);
    assert.equal(focalLengthForShot("macro"), 100);
    assert.ok(focalLengthForShot("close_up") > focalLengthForShot("medium_close_up"));
    assert.ok(focalLengthForShot("medium_close_up") > focalLengthForShot("medium"));
  });

  it("derives depth of field from shot type", () => {
    assert.equal(depthOfFieldForShot("wide"), "deep");
    assert.equal(depthOfFieldForShot("medium"), "medium");
    assert.equal(depthOfFieldForShot("macro"), "shallow");
  });

  it("chooses composition by purpose, shot type and index", () => {
    assert.equal(compositionForShot("close_up", "hook", 0), "negative_space_top");
    assert.equal(compositionForShot("medium_close_up", "cta", 5), "negative_space_top");
    assert.equal(compositionForShot("extreme_close_up", "emphasis", 3), "centered");
    assert.equal(compositionForShot("macro", "evidence", 2), "centered");
    assert.equal(compositionForShot("medium", "explanation", 2), "rule_of_thirds_left");
    assert.equal(compositionForShot("medium", "explanation", 3), "rule_of_thirds_right");
    assert.equal(compositionForShot("medium", "explanation", Number.NaN), "rule_of_thirds_left");
  });
});

describe("makeShotSpec", () => {
  const base = {
    shotId: "shot-2",
    sceneId: "scene-2",
    segmentId: "seg-2",
    index: 1,
    subject: "street food",
    durationSec: 3,
    startSec: 2,
    narrationSegment: "xin chào",
  };

  it("fills sensible defaults", () => {
    const s = makeShotSpec({ ...base, narrativePurpose: "explanation" });
    assert.equal(s.shotType, "medium");
    assert.equal(s.focalLengthMm, 35);
    assert.equal(s.depthOfField, "medium");
    assert.equal(s.composition, "rule_of_thirds_right");
    assert.notEqual(s.cameraMovement, "static");
    assert.equal(s.lighting, "natural_daylight");
    assert.deepEqual(s.colorPalette, []);
    assert.equal(s.transitionIn, "hard_cut");
    assert.equal(s.transitionOut, "hard_cut");
    assert.deepEqual(s.visualAssets, []);
    assert.deepEqual(s.continuityReferences, []);
    assert.equal(s.productionMode, "2d_composition");
  });

  it("defaults hook to push_in and never to static", () => {
    assert.equal(makeShotSpec({ ...base, index: 0, narrativePurpose: "hook" }).cameraMovement, "push_in");
    const types: ShotType[] = Object.keys(SHOT_TYPE_BY_PURPOSE).flatMap((p) => [...SHOT_TYPE_BY_PURPOSE[p as NarrativePurpose]]);
    for (const t of types) {
      for (const p of Object.keys(SHOT_TYPE_BY_PURPOSE) as NarrativePurpose[]) {
        for (const i of [0, 1]) assert.notEqual(defaultMovementFor(t, p, i), "static");
      }
    }
  });

  it("lets explicit values win and derives lens from the explicit shot type", () => {
    const s = makeShotSpec({ ...base, narrativePurpose: "explanation", shotType: "macro", cameraMovement: "static", lighting: "golden_hour", transitionIn: "crossfade" });
    assert.equal(s.shotType, "macro");
    assert.equal(s.focalLengthMm, 100);
    assert.equal(s.cameraMovement, "static");
    assert.equal(s.lighting, "golden_hour");
    assert.equal(s.transitionIn, "crossfade");
  });

  it("ignores explicitly undefined fields and honours a non-literal concept for hook", () => {
    const s = makeShotSpec({ ...base, index: 0, narrativePurpose: "hook", shotType: undefined, lighting: undefined });
    assert.equal(s.shotType, "close_up");
    assert.equal(s.lighting, "natural_daylight");
    const symbolic = makeShotSpec({
      ...base,
      index: 0,
      narrativePurpose: "hook",
      visualConcept: { key: "k", subject: "s", negativeTerms: [], queries: [], literal: false, confidence: 0.3, source: "symbolic_fallback" },
    });
    assert.equal(symbolic.shotType, "establishing");
  });

  it("produces specs that pass validation", () => {
    const s = makeShotSpec({ ...base, startSec: 0, narrativePurpose: "explanation", visualAssets: [asset] });
    assert.deepEqual(validateShotSpecs([s], { totalSec: 3 }), []);
  });
});

describe("summarizeShotList", () => {
  it("emits one line per shot", () => {
    const out = summarizeShotList(validList().slice(0, 2));
    const lines = out.split("\n");
    assert.equal(lines.length, 2);
    assert.equal(lines[0], "shot-1 0.00-2.50s close_up push_in coffee cup");
    assert.equal(lines[1], "shot-2 2.50-5.00s wide pan_left coffee cup");
  });

  it("handles empty and non-finite input", () => {
    assert.equal(summarizeShotList([]), "");
    const s = validList()[0];
    s.startSec = Number.NaN;
    assert.ok(summarizeShotList([s]).includes("?-?s"));
  });
});
