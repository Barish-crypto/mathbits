import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { M87ComposedExperience, M87ComposedScene } from "../m87/types.js";
import type { P1SceneDirection, P1VisualMedium } from "../p1/types.js";
import {
  buildP1CreativeFiltersDetailed,
  buildP1CreativeFilters,
} from "./p1CreativeFilters.js";
import {
  buildP1ExecutionReport,
  type P1ExecutionReport,
} from "./p1ExecutionContract.js";

function makeDirection(
  sceneIndex: number,
  visualMedium: P1VisualMedium,
  camera: string,
  lightingColor: string
): P1SceneDirection {
  return {
    sceneIndex,
    objective: "Verify the P1 execution contract without changing the domain renderer.",
    visualMedium,
    visualMetaphor: "A contract test metaphor that is not a scientific claim.",
    camera,
    lightingColor,
    transition: "Cut",
    pacing: "Even.",
    rationale: "Created to test execution classification.",
  };
}

function makeExperience(scene: M87ComposedScene): M87ComposedExperience {
  return {
    experienceId: "exp-contract-test",
    title: "Execution contract test",
    topic: "Merge Sort Algorithm",
    domain: "computer_science",
    scenes: [scene],
  } as unknown as M87ComposedExperience;
}

function makeScene(direction?: P1SceneDirection): M87ComposedScene {
  return {
    order: 0,
    sceneId: "scene-0",
    creativeDirection: direction,
  } as unknown as M87ComposedScene;
}

function statusFor(report: P1ExecutionReport, field: string) {
  const row = report.fields.find((f) => f.field === field);
  assert.ok(row, `Expected field ${field} in execution report`);
  return row!;
}

describe("P1.2 internal execution contract", () => {
  it("classifies executed camera/lighting/medium accent and unsupported metadata-only dimensions", () => {
    const scene = makeScene(
      makeDirection(0, "algorithm_animation", "Slow macro push-in across the header fields.", "Warm amber with cyan accents.")
    );
    const experience = makeExperience(scene);
    const analysis = buildP1CreativeFiltersDetailed(scene, 540, 960, 2, 30);
    const report = buildP1ExecutionReport({ experience, scene, analysis });

    assert.equal(statusFor(report, "cameraMovement").status, "EXECUTED");
    assert.equal(statusFor(report, "lighting").status, "EXECUTED");
    assert.equal(statusFor(report, "medium").status, "METADATA_ONLY");
    assert.equal(statusFor(report, "medium.accent").status, "EXECUTED");
    assert.equal(statusFor(report, "medium.composition").status, "UNSUPPORTED");
    assert.equal(statusFor(report, "medium.rendererSelection").status, "UNSUPPORTED");
    assert.equal(statusFor(report, "visualMetaphors").status, "METADATA_ONLY");
    assert.equal(statusFor(report, "creativeApproach").status, "METADATA_ONLY");
    assert.equal(statusFor(report, "visualIdentity").status, "METADATA_ONLY");
    assert.equal(statusFor(report, "colorGrade").status, "UNSUPPORTED");
    assert.equal(statusFor(report, "transitions").status, "UNSUPPORTED");
    assert.equal(statusFor(report, "pacing").status, "UNSUPPORTED");
    assert.ok(report.filters.some((f) => f.startsWith("zoompan=")));
    assert.ok(report.filters.some((f) => f.includes("colorbalance=")));
    assert.ok(report.filters.some((f) => f.includes("0xf6b73c")));
    assert.ok(!report.fields.some((f) => f.status === "VERIFIED"));
    assert.equal(report.overallStatus, "PARTIAL");
  });

  it("does not silently substitute an unsupported camera instruction with a default push-in", () => {
    const scene = makeScene(
      makeDirection(0, "algorithm_animation", "Handheld dolly through 3D space.", "Neutral studio light.")
    );
    const experience = makeExperience(scene);
    const analysis = buildP1CreativeFiltersDetailed(scene, 540, 960, 2, 30);
    const report = buildP1ExecutionReport({ experience, scene, analysis });

    assert.equal(analysis.camera.supported, false);
    assert.ok(analysis.camera.reason?.includes("Unsupported camera"));
    assert.ok(!report.filters.some((f) => f.startsWith("zoompan=")));
    assert.equal(statusFor(report, "cameraMovement").status, "UNSUPPORTED");
    assert.match(statusFor(report, "cameraMovement").failureReason ?? "", /Unsupported camera/);
  });

  it("treats static camera and neutral lighting as supported no-ops, not unsupported", () => {
    const scene = makeScene(
      makeDirection(0, "algorithm_animation", "Static locked-off camera.", "Neutral studio light.")
    );
    const experience = makeExperience(scene);
    const analysis = buildP1CreativeFiltersDetailed(scene, 540, 960, 2, 30);
    const report = buildP1ExecutionReport({ experience, scene, analysis });

    assert.equal(analysis.camera.supported, true);
    assert.equal(analysis.camera.filter, null);
    assert.equal(analysis.lighting.supported, true);
    assert.equal(analysis.lighting.filter, null);
    assert.ok(!report.filters.some((f) => f.startsWith("zoompan=")));
    assert.ok(!report.filters.some((f) => f.includes("colorbalance=")));
    assert.equal(statusFor(report, "cameraMovement").status, "EXECUTED");
    assert.equal(statusFor(report, "lighting").status, "EXECUTED");
    assert.equal(statusFor(report, "medium.accent").status, "EXECUTED");
  });

  it("emits no P1 filters when a scene has no creative direction", () => {
    const scene = makeScene(undefined);
    const experience = makeExperience(scene);
    const analysis = buildP1CreativeFiltersDetailed(scene, 540, 960, 2, 30);
    const report = buildP1ExecutionReport({ experience, scene, analysis });

    assert.deepEqual(buildP1CreativeFilters(scene, 540, 960, 2, 30), []);
    assert.equal(report.hasCreativeDirection, false);
    assert.deepEqual(report.filters, []);
    assert.equal(statusFor(report, "cameraMovement").status, "METADATA_ONLY");
    assert.equal(statusFor(report, "lighting").status, "METADATA_ONLY");
    assert.equal(statusFor(report, "medium").status, "METADATA_ONLY");
  });
});