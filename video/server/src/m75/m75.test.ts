/**
 * M7.5 — Autonomous Visual Director Test Suite (Phase R).
 *
 * Covers:
 * - VisualDirectionPlan schema, representation selection, capability matching
 * - Scene composition, object continuity, camera selection, lighting & WCAG color semantics
 * - Motion generation & exact M4.3 timeline synchronization
 * - Resource-aware fallback (3D -> 2D, scale/FPS, preview resolution downgrades)
 * - Asset provenance & SHA256 cache verification
 * - Bounded adaptive refinement (subtitle overlap / font / object overlap / continuity repair)
 * - ALL 10 negative/adversarial tests (incorrect geometry, misleading animation, false scale,
 *   invalid camera transform, unsupported renderer, unverified/missing asset, corrupted asset,
 *   subtitle overlap, inconsistent object identity, scientific contradiction)
 * - M6.9 API v1 RBAC, idempotency, M6.4 artifact registry, M6.5 traceability & /api/v1/create/plan
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { M44AssetManager } from "../m44/assetManager.js";
import { handleM69V1Request } from "../m69/router.js";
import {
  AutonomousVisualDirectorEngine,
  evaluateVisualDirectionQuality,
  planM75ResourceAdaptation,
  probeM75RuntimeCapabilities,
  runBoundedVisualRefinement,
} from "./index.js";

function makeInMemoryDb(): DatabaseSync {
  return new DatabaseSync(":memory:");
}

function mockRes() {
  let statusCode = 200;
  let body: any = null;
  const res = {
    status(c: number) {
      statusCode = c;
      return res;
    },
    json(d: unknown) {
      body = d;
    },
    setHeader() {},
  };
  return { res, getStatus: () => statusCode, getBody: () => body };
}

describe("M7.5 — Autonomous Visual Director", () => {
  it("1. Generates complete VisualDirectionPlan with real capability matching, 2D/3D classification, camera, lighting, color & motion", async () => {
    const db = makeInMemoryDb();
    const engine = new AutonomousVisualDirectorEngine(db);

    const { plan } = await engine.generateVisualDirectionPlan({
      topic: "Fourier Series wave superposition and harmonics",
      owner_id: "creator-1",
      config: { mode: "AUTO", aspect_ratio: "vertical_9x16", target_duration_sec: 30 },
    });

    assert.equal(plan.schema_version, "m7.5.v1");
    assert.equal(plan.domain, "mathematics");
    assert.equal(plan.concept_id, "fourier_series");
    assert.equal(plan.status, "READY_FOR_RENDER");
    assert.equal(plan.rendering_requirements.primary_3d_classification, "TRUE_3D_RENDER");
    assert.equal(plan.rendering_requirements.m44_scene_builder_id, "m44_fourier_series_3d");
    assert.ok(plan.representation_decisions.length >= 1);
    assert.ok(plan.scene_sequence.length >= 3);
    assert.ok(plan.camera_direction.moves.length === plan.scene_sequence.length);
    assert.ok(plan.lighting_direction.lights.length >= 3);
    assert.ok(plan.color_direction.wcag_contrast_ratio >= 4.5);
    assert.ok(plan.motion_direction.events.length === plan.scene_sequence.length);
    assert.equal(plan.quality_report.scientific_visual_hard_gate_passed, true);
    assert.equal(plan.quality_report.dimensions.length, 15);
    assert.equal(plan.m62_workflow.dag_valid, true);
    assert.ok(plan.persistence.m64_artifact_id.length > 0);
    assert.ok(plan.persistence.m65_claim_ids.length >= 1);
  });

  it("2. Distinguishes 3 genuinely different visual approaches & preserves exact M4.3 timeline timing", async () => {
    const db = makeInMemoryDb();
    const engine = new AutonomousVisualDirectorEngine(db);

    const actualTimeline = [
      { segment_id: "seg-1", start_sec: 0, end_sec: 5.5, subtitle_id: "sub-m43-1" },
      { segment_id: "seg-2", start_sec: 5.5, end_sec: 12.25, subtitle_id: "sub-m43-2" },
      { segment_id: "seg-3", start_sec: 12.25, end_sec: 18.0, subtitle_id: "sub-m43-3" },
    ];

    const [p3d, pMo, pAlgo] = await Promise.all([
      engine.generateVisualDirectionPlan({ topic: "Electromagnetic induction Faraday law", owner_id: "u1" }),
      engine.generateVisualDirectionPlan({
        topic: "Molecular orbitals bonding and antibonding LCAO",
        owner_id: "u1",
        actual_timeline_segments: actualTimeline,
      }),
      engine.generateVisualDirectionPlan({ topic: "Merge Sort recursive algorithm", owner_id: "u1" }),
    ]);

    assert.equal(p3d.plan.rendering_requirements.primary_3d_classification, "TRUE_3D_RENDER");
    assert.equal(pMo.plan.rendering_requirements.primary_3d_classification, "PURE_2D");
    assert.equal(pMo.plan.representation_decisions[0]?.selected_representation, "MOLECULAR_MODEL");
    assert.equal(pAlgo.plan.rendering_requirements.primary_3d_classification, "PURE_2D");
    assert.equal(pAlgo.plan.representation_decisions[0]?.selected_representation, "ALGORITHM_SIMULATION");

    // Verify exact M4.3 timeline sync (not estimated from text length)
    assert.equal(pMo.plan.scene_sequence[0]?.narration_alignment.timing_source, "ACTUAL_M43_TIMELINE");
    assert.equal(pMo.plan.scene_sequence[0]?.start_sec, 0);
    assert.equal(pMo.plan.scene_sequence[0]?.end_sec, 5.5);
    assert.equal(pMo.plan.scene_sequence[1]?.narration_alignment.subtitle_segment_id, "sub-m43-2");
  });

  it("3. Resource-aware planning applies logged downgrades (3D->2D, scale/FPS, preview res) without silently altering science", async () => {
    const caps = await probeM75RuntimeCapabilities();
    const res = planM75ResourceAdaptation({
      aspectRatio: "vertical_9x16",
      durationSec: 30,
      wants3D: true,
      sceneCount: 6,
      capabilities: caps,
      simulatedLowRamMb: 400,
      simulatedLowCpuCores: 2,
    });

    assert.equal(res.effectiveUses3D, false);
    assert.ok(res.estimates.downgrades_applied.some((d) => d.rule_id === "m75_res_3d_to_2d_low_ram"));
    assert.ok(res.estimates.downgrades_applied.some((d) => d.rule_id === "m75_res_scale_and_fps"));
    assert.ok(res.estimates.downgrades_applied.some((d) => d.rule_id === "m75_res_preview_resolution"));
    assert.ok(res.estimates.downgrades_applied.every((d) => d.scientific_fidelity_preserved === true));
  });

  it("4. Asset provenance & SHA256 cache reuse + corruption detection via M44AssetManager", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m75-asset-"));
    try {
      const mgr = new M44AssetManager(tmp);
      const first = mgr.writeVersionedAsset({
        assetId: "m75_diag",
        kind: "svg",
        ext: ".svg",
        content: "<svg><circle r='10'/></svg>",
      });
      assert.equal(first.reused, false);
      const second = mgr.writeVersionedAsset({
        assetId: "m75_diag",
        kind: "svg",
        ext: ".svg",
        content: "<svg><circle r='10'/></svg>",
      });
      assert.equal(second.reused, true);
      assert.equal(second.record.sha256, first.record.sha256);

      // Corrupt asset on disk -> cache miss & new clean v2 written without silently reusing corrupted file
      fs.writeFileSync(first.record.filePath, "<svg>CORRUPTED</svg>", "utf8");
      const third = mgr.writeVersionedAsset({
        assetId: "m75_diag",
        kind: "svg",
        ext: ".svg",
        content: "<svg><circle r='10'/></svg>",
      });
      assert.equal(third.reused, false);
      assert.equal(third.record.version, 2);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("5. Bounded adaptive visual refinement repairs subtitle overlap, small fonts & identity drift while incrementing version", async () => {
    const db = makeInMemoryDb();
    const engine = new AutonomousVisualDirectorEngine(db);
    const { plan } = await engine.generateVisualDirectionPlan({
      topic: "Photosynthesis chloroplast light reactions",
      owner_id: "u1",
      persist: false,
    });

    // Inject fixable layout & continuity defects
    const broken = structuredClone(plan);
    broken.scene_sequence[0]!.text_and_labels[0]!.bounds_norm = { x: 0.06, y: 0.88, w: 0.88, h: 0.08 }; // subtitle overlap
    broken.scene_sequence[0]!.text_and_labels[0]!.font_size_px = 12; // unreadable font
    if (broken.scene_sequence[1]?.main_objects[0]) {
      broken.scene_sequence[1].main_objects[0].color_hex = "#ff00ff"; // identity color drift
    }

    const qBefore = evaluateVisualDirectionQuality(broken);
    assert.equal(qBefore.scientific_visual_hard_gate_passed, false);
    assert.ok(qBefore.detected_defects.some((d) => d.code === "SUBTITLE_OVERLAP"));

    const refined = runBoundedVisualRefinement(broken, undefined, 2);
    assert.ok(refined.history.length >= 1);
    assert.equal(refined.history[0]?.accepted, true);
    assert.ok(refined.plan.version > broken.version);
    assert.equal(refined.plan.quality_report.scientific_visual_hard_gate_passed, true);
    assert.equal(refined.plan.status, "READY_FOR_RENDER");
  });

  it("6. Negative & adversarial tests: blocks incorrect geometry, misleading motion, false scale, bad camera, unsupported renderer & scientific contradiction", async () => {
    const db = makeInMemoryDb();
    const engine = new AutonomousVisualDirectorEngine(db);
    const { plan: base } = await engine.generateVisualDirectionPlan({
      topic: "Spacetime curvature and general relativity",
      owner_id: "u1",
      persist: false,
    });

    // 6a. Incorrect geometry
    const badGeom = structuredClone(base);
    badGeom.scene_sequence[0]!.main_objects[0]!.bounds_norm.w = -0.5;
    assert.ok(evaluateVisualDirectionQuality(badGeom).detected_defects.some((d) => d.code === "INCORRECT_GEOMETRY"));
    assert.equal(evaluateVisualDirectionQuality(badGeom).scientific_visual_hard_gate_passed, false);

    // 6b. Misleading animation
    const badMotion = structuredClone(base);
    badMotion.motion_direction.events[0]!.decorative_only = true;
    assert.ok(evaluateVisualDirectionQuality(badMotion).detected_defects.some((d) => d.code === "MISLEADING_MOTION"));
    assert.equal(evaluateVisualDirectionQuality(badMotion).scientific_visual_hard_gate_passed, false);

    // 6c. False scale
    const badScale = structuredClone(base);
    badScale.scene_sequence[0]!.main_objects[0]!.scale_note = "false scale unlabeled distortion";
    assert.ok(evaluateVisualDirectionQuality(badScale).detected_defects.some((d) => d.code === "INCONSISTENT_SCALE"));
    assert.equal(evaluateVisualDirectionQuality(badScale).scientific_visual_hard_gate_passed, false);

    // 6d. Invalid camera transform
    const badCam = structuredClone(base);
    badCam.scene_sequence[0]!.camera.zoom_end = 4.5;
    assert.ok(evaluateVisualDirectionQuality(badCam).detected_defects.some((d) => d.code === "CAMERA_DISORIENTATION"));
    assert.equal(evaluateVisualDirectionQuality(badCam).scientific_visual_hard_gate_passed, false);

    // 6e. Unsupported renderer / false 3D claim
    const badRender = structuredClone(base);
    badRender.rendering_requirements.primary_3d_classification = "TRUE_3D_RENDER";
    badRender.rendering_requirements.runtime_capabilities.true_3d_cpu_software_available = false;
    assert.ok(evaluateVisualDirectionQuality(badRender).detected_defects.some((d) => d.code === "UNSUPPORTED_RENDERER"));
    assert.equal(evaluateVisualDirectionQuality(badRender).scientific_visual_hard_gate_passed, false);

    // 6f. Unverified asset / photo masquerade
    const badAsset = structuredClone(base);
    badAsset.asset_requirements[0]!.license_status = "UNVERIFIED_EXTERNAL_BLOCKED";
    assert.equal(evaluateVisualDirectionQuality(badAsset).scientific_visual_hard_gate_passed, false);

    // 6g. Scientific contradiction
    const badSci = structuredClone(base);
    badSci.validation_references.push({
      ref_type: "M73_CLAIM",
      ref_id: "case-bad",
      summary: "Rubber sheet literally causes gravity via downward pull",
      status: "INVALID",
    });
    const qSci = evaluateVisualDirectionQuality(badSci);
    assert.ok(qSci.detected_defects.some((d) => d.code === "SCIENTIFIC_CONTRADICTION"));
    assert.equal(qSci.scientific_visual_hard_gate_passed, false);
    assert.ok(qSci.weighted_score_0_to_1 <= 0.35);
  });

  it("7. M6.9 API v1 RBAC, capabilities probe, idempotency & /api/v1/create/plan visual integration", async () => {
    const db = makeInMemoryDb();
    const viewer = { id: "v1", email: "viewer@local", role: "viewer" as const };
    const creator = { id: "c1", email: "creator@local", role: "owner" as const };

    // Capabilities endpoint accessible to viewer
    const capRes = mockRes();
    await handleM69V1Request(
      db,
      { method: "GET", path: "/api/v1/visual-director/capabilities", user: viewer },
      capRes.res
    );
    assert.equal(capRes.getStatus(), 200);
    assert.equal(capRes.getBody().data.capabilities.true_3d_cpu_software_available, true);

    // Viewer blocked from persisting plan (403)
    const forbidRes = mockRes();
    await handleM69V1Request(
      db,
      {
        method: "POST",
        path: "/api/v1/visual-director/plan",
        body: { topic: "Projectile Motion", persist: true },
        user: viewer,
      },
      forbidRes.res
    );
    assert.equal(forbidRes.getStatus(), 403);

    // Creator persists plan with idempotency key (201 then 200 dedup)
    const createRes1 = mockRes();
    await handleM69V1Request(
      db,
      {
        method: "POST",
        path: "/api/v1/visual-director/plan",
        body: { topic: "Projectile Motion kinematics", persist: true },
        headers: { "idempotency-key": "m75-idem-1" },
        user: creator,
      },
      createRes1.res
    );
    assert.equal(createRes1.getStatus(), 201);
    const planId = createRes1.getBody().data.visual_direction_plan.visual_plan_id;
    assert.ok(planId);

    const createRes2 = mockRes();
    await handleM69V1Request(
      db,
      {
        method: "POST",
        path: "/api/v1/visual-director/plan",
        body: { topic: "Projectile Motion kinematics", persist: true },
        headers: { "idempotency-key": "m75-idem-1" },
        user: creator,
      },
      createRes2.res
    );
    assert.equal(createRes2.getStatus(), 200);
    assert.equal(createRes2.getBody().data.deduplicated, true);
    assert.equal(createRes2.getBody().data.visual_direction_plan.visual_plan_id, planId);

    // GET quality endpoint
    const qualRes = mockRes();
    await handleM69V1Request(
      db,
      { method: "GET", path: `/api/v1/visual-director/plans/${planId}/quality`, user: creator },
      qualRes.res
    );
    assert.equal(qualRes.getStatus(), 200);
    assert.equal(qualRes.getBody().data.quality_report.scientific_visual_hard_gate_passed, true);

    // /api/v1/create/plan includes visual_direction_plan
    const cpRes = mockRes();
    await handleM69V1Request(
      db,
      {
        method: "POST",
        path: "/api/v1/create/plan",
        body: { topic: "Merge Sort algorithm", language: "en", duration: 30, aspect_ratio: "vertical_9x16" },
        user: creator,
      },
      cpRes.res
    );
    assert.equal(cpRes.getStatus(), 200);
    assert.ok(cpRes.getBody().data.visual_direction_plan);
    assert.equal(cpRes.getBody().data.visual_direction_plan.concept_id, "merge_sort");
  });
});
