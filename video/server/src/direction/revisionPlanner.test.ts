import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MAX_SHOTS_PER_ATTEMPT, planTargetedRevisions } from "./revisionPlanner.js";
import { MAX_REVISION_ATTEMPTS } from "./types.js";
import type { CinematicQaReport, DirectedSequence, QaFinding, ShotSpec } from "./types.js";

function shot(i: number, durationSec: number): ShotSpec {
  return {
    shotId: `shot-${i}`,
    sceneId: `scene-${i}`,
    segmentId: `seg-${i}`,
    index: i - 1,
    narrativePurpose: "explanation",
    subject: "x",
    composition: "centered",
    shotType: "medium",
    cameraMovement: "push_in",
    focalLengthMm: 35,
    depthOfField: "medium",
    lighting: "studio",
    colorPalette: [],
    durationSec,
    startSec: 0,
    transitionIn: "hard_cut",
    transitionOut: "hard_cut",
    narrationSegment: `seg-${i}`,
    visualAssets: [],
    continuityReferences: [],
    productionMode: "2d_composition",
  };
}

const SEQ = {
  version: "m30.1",
  shots: [shot(1, 2), shot(2, 3), shot(3, 4.5), shot(4, 2), shot(5, 2.5)],
} as unknown as DirectedSequence;

function f(id: string, severity: QaFinding["severity"], component: QaFinding["component"], shotId?: string, category: QaFinding["category"] = "visual"): QaFinding {
  return { id, severity, component, shotId, category, message: id, evidence: [{ metric: "m", value: 1 }] };
}

function report(findings: QaFinding[]): CinematicQaReport {
  return { findings, passed: !findings.some((x) => x.severity === "fail") } as unknown as CinematicQaReport;
}

describe("planTargetedRevisions", () => {
  it("maps components to actions, fails before warns", () => {
    const out = planTargetedRevisions(
      report([
        f("drift:shot-1", "warn", "lighting", "shot-1", "cinematic"),
        f("freeze:shot-2", "fail", "camera", "shot-2"),
        f("alignment:shot-4", "fail", "asset", "shot-4", "narrative"),
      ]),
      SEQ,
      0,
    );
    assert.deepEqual(
      out.map((r) => [r.shotId, r.action, r.component]),
      [
        ["shot-2", "change_camera", "camera"],
        ["shot-4", "replace_asset", "asset"],
        ["shot-1", "regrade", "lighting"],
      ],
    );
  });

  it("maps rendering → rerender, repeat → replace_asset, rhythm → retime on the longest shot", () => {
    const out = planTargetedRevisions(
      report([f("black:4.50", "fail", "rendering", "shot-1"), f("repeat:shot-1:shot-5", "warn", "asset", "shot-5"), f("rhythm:monotone", "warn", "editing", undefined, "cinematic")]),
      SEQ,
      1,
    );
    assert.deepEqual(
      out.map((r) => [r.shotId, r.action]),
      [
        ["shot-1", "rerender"],
        ["shot-5", "replace_asset"],
        ["shot-3", "retime"],
      ],
    );
  });

  it("merges findings per shot, keeping the first (most severe) action", () => {
    const out = planTargetedRevisions(
      report([f("static:shot-2", "warn", "camera", "shot-2", "cinematic"), f("alignment:shot-2", "fail", "asset", "shot-2", "narrative"), f("drift:shot-2", "warn", "lighting", "shot-2")]),
      SEQ,
      0,
    );
    assert.equal(out.length, 1);
    assert.equal(out[0]!.action, "replace_asset");
    assert.deepEqual(out[0]!.findingIds, ["alignment:shot-2", "static:shot-2", "drift:shot-2"]);
  });

  it("caps at 3 shots per attempt, deterministically, and ignores info", () => {
    const findings = [1, 2, 3, 4, 5].map((i) => f(`static:shot-${i}`, "warn", "camera", `shot-${i}`, "cinematic"));
    findings.push(f("cuts:missing", "info", "rendering", undefined, "technical"));
    const a = planTargetedRevisions(report(findings), SEQ, 0);
    const b = planTargetedRevisions(report(findings), SEQ, 0);
    assert.equal(a.length, MAX_SHOTS_PER_ATTEMPT);
    assert.deepEqual(a, b);
    assert.deepEqual(a.map((r) => r.shotId), ["shot-1", "shot-2", "shot-3"]);
  });

  it("collapses global technical failures into one '*' rerender", () => {
    const out = planTargetedRevisions(
      report([
        f("technical:resolution", "fail", "rendering", undefined, "technical"),
        f("technical:audio", "fail", "rendering", undefined, "technical"),
        f("technical:video_codec", "warn", "rendering", undefined, "technical"),
        f("technical:fps", "warn", "rendering", undefined, "technical"),
        f("freeze:shot-1", "warn", "camera", "shot-1"),
      ]),
      SEQ,
      0,
    );
    assert.equal(out[0]!.shotId, "*");
    assert.equal(out[0]!.action, "rerender");
    assert.deepEqual(out[0]!.findingIds, ["technical:resolution", "technical:audio", "technical:video_codec"]);
    assert.equal(out.filter((r) => r.shotId === "*").length, 1);
    assert.deepEqual(out.slice(1).map((r) => r.shotId), ["shot-1"]);
  });

  it("returns nothing once the attempt limit is reached or shots are unknown", () => {
    const r = report([f("freeze:shot-1", "fail", "camera", "shot-1"), f("technical:audio", "fail", "rendering", undefined, "technical")]);
    assert.deepEqual(planTargetedRevisions(r, SEQ, MAX_REVISION_ATTEMPTS), []);
    assert.deepEqual(planTargetedRevisions(r, SEQ, MAX_REVISION_ATTEMPTS + 1), []);
    assert.deepEqual(planTargetedRevisions(report([f("freeze:ghost", "fail", "camera", "shot-99")]), SEQ, 0), []);
    assert.deepEqual(planTargetedRevisions(report([]), SEQ, 0), []);
  });
});
