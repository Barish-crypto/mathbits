import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  M83UniversalExperienceEngine,
  isObjectDomainCompatible,
  listM83SpatialObjectTemplates,
  planM83RenderMode,
  validateM83UniversalScene,
} from "./index.js";
import { buildCanonicalSemanticContext } from "../m81/index.js";
import { handleM69V1Request, type M69ApiResponse } from "../m69/router.js";

function makeMockRes() {
  let statusCode = 200;
  let body: any = null;
  const res: M69ApiResponse = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(data: unknown) {
      body = data;
    },
  };
  return { res, get: () => ({ statusCode, body }) };
}

describe("M8.3 — Universal 2D/3D Experience Engine", () => {
  it("1. Automatic 2D/3D mode planner chooses educationally accurate modes with transparent rationale", () => {
    const btc = planM83RenderMode(buildCanonicalSemanticContext("Thuật toán Bitcoin"));
    assert.equal(btc.defaultActiveRenderer, "2d");
    assert.equal(btc.recommendedMode, "hybrid_2d_3d");
    assert.ok(btc.rationale.length > 0);

    const astar = planM83RenderMode(buildCanonicalSemanticContext("Thuật toán A* Pathfinding"));
    assert.equal(astar.recommendedMode, "2d");
    assert.equal(astar.defaultActiveRenderer, "2d");

    const nn = planM83RenderMode(buildCanonicalSemanticContext("Mạng nơ-ron nhân tạo"));
    assert.equal(nn.recommendedMode, "hybrid_2d_3d");
    assert.equal(nn.defaultActiveRenderer, "3d");

    const dna = planM83RenderMode(buildCanonicalSemanticContext("DNA Double Helix Structure"));
    assert.equal(dna.recommendedMode, "3d");
    assert.equal(dna.defaultActiveRenderer, "3d");

    const solar = planM83RenderMode(buildCanonicalSemanticContext("Solar System Planetary Orbits"));
    assert.equal(solar.recommendedMode, "3d");
    assert.ok(solar.explicitScaleDisclaimer && solar.explicitScaleDisclaimer.includes("NOT TO LINEAR SCALE"));

    // Honest missing-data handling for Human Heart without 3D anatomical mesh loaded
    const heartNoData = planM83RenderMode(buildCanonicalSemanticContext("Human Heart Anatomy"), { hasAnatomicalModelData: false });
    assert.equal(heartNoData.defaultActiveRenderer, "2d");
    assert.ok(heartNoData.dataAvailabilityNotice);
  });

  it("2. Spatial Object Registry covers all 5 domains and enforces strict cross-domain isolation", () => {
    const templates = listM83SpatialObjectTemplates();
    const domains = new Set(templates.map((t) => t.domain));
    assert.ok(domains.has("cryptography"));
    assert.ok(domains.has("neural_networks"));
    assert.ok(domains.has("biology"));
    assert.ok(domains.has("physics"));
    assert.ok(domains.has("astronomy"));
    assert.ok(domains.has("engineering"));

    assert.equal(isObjectDomainCompatible("cryptography_blockchain", "biology"), false);
    assert.equal(isObjectDomainCompatible("molecular_biology", "neural_networks"), false);
    assert.equal(isObjectDomainCompatible("cryptography_blockchain", "cryptography"), true);
  });

  it("3. DEMO A — Bitcoin Mining: 2D flow + optional 3D chain synchronized with M8.2 real SHA-256", () => {
    const engine = new M83UniversalExperienceEngine();
    const exp = engine.createExperience({ topic: "Thuật toán Bitcoin", prefer3D: false });
    assert.equal(exp.activeRenderer, "2d");
    assert.equal(exp.validation.status, "VALID");
    assert.ok(exp.simulationSessionId);
    const hash0 = String(exp.simulationOutputs?.doubleSha256 ?? "");
    assert.equal(hash0.length, 64);

    // Step live M8.2 simulation and verify spatial scene synchronizes exact new SHA-256 hash
    const stepped = engine.controlExperience(exp.experienceId, { action: "sync_simulation_step", simSteps: 1 });
    const hash1 = String(stepped.simulationOutputs?.doubleSha256 ?? "");
    assert.notEqual(hash1, hash0);
    assert.equal(stepped.objects.find((o) => o.id === "btc-hash-output")?.properties.doubleSha256, hash1);

    // Render 2D SVG AND switch to 3D and render real PNG
    const svgOut = engine.renderArtifact(exp.experienceId, "svg");
    assert.ok(svgOut.svg && svgOut.svg.includes("<svg"));

    const in3D = engine.controlExperience(exp.experienceId, { action: "set_renderer", renderer: "3d" });
    assert.equal(in3D.activeRenderer, "3d");
    const pngOut = engine.renderArtifact(exp.experienceId, "png");
    assert.ok(pngOut.pngBase64 && (pngOut.pngBytes ?? 0) > 1000);
    assert.ok((pngOut.trianglesRasterized ?? 0) > 10);
  });

  it("4. DEMO B — Neural Network: 3D layered neurons synchronized with M8.2 weight adjustments", () => {
    const engine = new M83UniversalExperienceEngine();
    const exp = engine.createExperience({ topic: "Mạng nơ-ron nhân tạo", prefer3D: true });
    assert.equal(exp.activeRenderer, "3d");
    assert.equal(exp.validation.status, "VALID");
    const y0 = Number(exp.simulationOutputs?.yHat);

    const updated = engine.controlExperience(exp.experienceId, {
      action: "update_simulation_param",
      simParameters: { w11: 2.2 },
    });
    const y1 = Number(updated.simulationOutputs?.yHat);
    assert.ok(y1 > y0, `Expected increasing w11 to raise yHat (${y1} > ${y0})`);
    assert.equal(updated.objects.find((o) => o.id === "nn-out")?.properties.yHat, y1);

    const pngOut = engine.renderArtifact(exp.experienceId, "png");
    assert.ok((pngOut.trianglesRasterized ?? 0) > 100);
  });

  it("5. DEMO C — DNA Double Helix: 3D structure, base-pair inspection, camera rotation & section clipping", () => {
    const engine = new M83UniversalExperienceEngine();
    const exp = engine.createExperience({ topic: "DNA Structure Double Helix", prefer3D: true });
    assert.equal(exp.conceptId, "dna_double_helix");
    assert.equal(exp.activeRenderer, "3d");
    assert.equal(exp.validation.status, "VALID");
    assert.ok(exp.objects.length >= 20, "Expected 10 antiparallel base pairs (20 backbone nodes)");

    // Camera orbit & section clipping
    const orbited = engine.controlExperience(exp.experienceId, { action: "orbit", deltaAzimuthDeg: 40, deltaElevationDeg: 10 });
    assert.notEqual(orbited.camera.orbitAzimuthDeg, exp.camera.orbitAzimuthDeg);

    const clipped = engine.controlExperience(exp.experienceId, { action: "set_section_clip", sectionClipY: 0 });
    assert.equal(clipped.camera.sectionClipY, 0);

    const pngFull = engine.renderArtifact(exp.experienceId, "png");
    assert.ok((pngFull.trianglesRasterized ?? 0) > 100);
  });

  it("6. DEMO D — Solar System: 3D orbital motion, playback speed, camera presets & explicit scale disclaimer", () => {
    const engine = new M83UniversalExperienceEngine();
    const exp = engine.createExperience({ topic: "Solar System Planetary Orbits", prefer3D: true });
    assert.equal(exp.conceptId, "solar_system_orbital");
    assert.equal(exp.validation.status, "VALID");
    assert.ok(exp.scaleDisclaimer && exp.scaleDisclaimer.includes("NOT TO LINEAR SCALE"));

    const earthPos0 = exp.objects.find((o) => o.id === "planet-earth")!.transform.position;
    engine.controlExperience(exp.experienceId, { action: "set_speed", speed: 2.0 });
    const moved = engine.controlExperience(exp.experienceId, { action: "step", stepMs: 1000 });
    const earthPos1 = moved.objects.find((o) => o.id === "planet-earth")!.transform.position;
    assert.notDeepEqual(earthPos1, earthPos0, "Orbital animation step must move planets along their orbits");

    const topDown = engine.controlExperience(exp.experienceId, { action: "apply_preset", presetId: "top_down" });
    assert.equal(topDown.camera.projection, "orthographic");

    const pngOut = engine.renderArtifact(exp.experienceId, "png");
    assert.ok((pngOut.trianglesRasterized ?? 0) > 200);
  });

  it("7. Graceful 2D fallback when WebGL is unavailable & reduced-motion support", () => {
    const engine = new M83UniversalExperienceEngine();
    const fallbackExp = engine.createExperience({
      topic: "DNA Structure Double Helix",
      webglAvailable: false,
      reducedMotion: true,
    });
    assert.equal(fallbackExp.activeRenderer, "2d");
    assert.equal(fallbackExp.fallbackActive, true);
    assert.ok(fallbackExp.fallbackReason?.includes("WebGL"));

    // Reduced motion prevents continuous auto-play
    const played = engine.controlExperience(fallbackExp.experienceId, { action: "play" });
    assert.equal(played.playback.playing, false);

    const svgOut = engine.renderArtifact(fallbackExp.experienceId, "svg");
    assert.ok(svgOut.svg && svgOut.svg.includes("2D Fallback"));
  });

  it("8. Semantic & Spatial Validator blocks cross-domain contamination (biology in Bitcoin, neural in DNA)", () => {
    const engine = new M83UniversalExperienceEngine();
    const dna = engine.createExperience({ topic: "DNA Double Helix Structure" });
    const corrupted = structuredClone(dna);
    corrupted.objects.push({
      id: "rogue-nn",
      objectType: "nn_neuron",
      domain: "neural_networks",
      conceptId: "Artificial neurons",
      label: "Artificial neurons",
      geometryKind: "sphere",
      geometryParams: { radius: 0.5 },
      material: { fill: "#fff", ambient: 0.4, diffuse: 0.8, specular: 0.2, shininess: 10, opacity: 1 },
      transform: { position: { x: 0, y: 0, z: 0 }, rotationRad: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      visible: true,
      castShadow: false,
      interactive: false,
      properties: {},
      educationalExplanation: "Wrong domain",
      accuracyConstraints: [],
    });

    const gate = validateM83UniversalScene(corrupted);
    assert.equal(gate.passed, false);
    assert.equal(gate.status, "REJECTED");
    assert.ok(gate.issues.some((i) => i.code === "M83_CROSS_DOMAIN_OBJECT_MISMATCH"));
    assert.ok(gate.issues.some((i) => i.code === "M83_FORBIDDEN_CONCEPT_LEAK"));
  });

  it("9. Geometry caching, explicit resource disposal & video pipeline adapter compatibility", () => {
    const engine = new M83UniversalExperienceEngine();
    const exp = engine.createExperience({ topic: "DNA Structure Double Helix" });
    engine.renderArtifact(exp.experienceId, "png");
    const statsBefore = engine.getResourceStats();
    assert.ok(statsBefore.cachedGeometries > 0);
    assert.ok(statsBefore.geometryCacheHits > 0, "Shared DNA spheres must hit geometry cache instead of duplicating meshes");

    const videoExport = engine.renderArtifact(exp.experienceId, "video_adapter");
    assert.equal(videoExport.videoAdapter?.videoSafePreservesM13M15, true);
    assert.ok((videoExport.videoAdapter?.m44Scene3DObjectCount ?? 0) > 20);

    const disposed = engine.disposeExperience(exp.experienceId);
    assert.equal(disposed.disposed, true);
    assert.equal(disposed.remainingExperiences, 0);
    assert.ok(disposed.geometryCacheDisposed > 0, "Disposing last experience must release geometry cache cleanly");
    assert.equal(engine.getResourceStats().cachedGeometries, 0);
  });

  it("10. API v1 (/api/v1/experiences/*) enforces auth and serves live 2D/3D experiences", async () => {
    const db = new DatabaseSync(":memory:");
    const user = { id: "m83-tester", role: "owner" as const, email: "m83@local" };

    // Unauthenticated blocked
    const unauth = makeMockRes();
    await handleM69V1Request(db, { method: "GET", path: "/api/v1/experiences/objects", headers: {} }, unauth.res);
    assert.equal(unauth.get().statusCode, 401);

    // Registry
    const objs = makeMockRes();
    await handleM69V1Request(db, { method: "GET", path: "/api/v1/experiences/objects", user }, objs.res);
    assert.equal(objs.get().statusCode, 200);
    assert.ok(objs.get().body.data.total >= 15);

    // Mode planner
    const modeRes = makeMockRes();
    await handleM69V1Request(
      db,
      { method: "POST", path: "/api/v1/experiences/plan-mode", user, body: { topic: "Solar System" } },
      modeRes.res
    );
    assert.equal(modeRes.get().statusCode, 200);
    assert.equal(modeRes.get().body.data.decision.recommendedMode, "3d");

    // Create + Render PNG + Delete/Dispose
    const created = makeMockRes();
    await handleM69V1Request(
      db,
      { method: "POST", path: "/api/v1/experiences/create", user, body: { topic: "DNA Structure Double Helix" } },
      created.res
    );
    assert.equal(created.get().statusCode, 201);
    const id = created.get().body.data.experienceId as string;

    const rendered = makeMockRes();
    await handleM69V1Request(
      db,
      { method: "GET", path: `/api/v1/experiences/${id}/render`, query: { format: "png" }, user },
      rendered.res
    );
    assert.equal(rendered.get().statusCode, 200);
    assert.ok((rendered.get().body.data.pngBytes ?? 0) > 1000);

    const del = makeMockRes();
    await handleM69V1Request(db, { method: "DELETE", path: `/api/v1/experiences/${id}`, user }, del.res);
    assert.equal(del.get().statusCode, 200);
    assert.equal(del.get().body.data.disposed, true);
    db.close();
  });
});
