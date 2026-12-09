import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  detectDomain,
  domainCapabilityMatrix,
  getDomainPlugin,
  listDomainPlugins,
  runDomainPipeline,
} from "./registry.js";
import { mathHelpers } from "./plugins/mathematics.js";
import { physicsHelpers } from "./plugins/physics.js";
import { forwardPass } from "./plugins/computerScience.js";
import { WATER_BOND_ANGLE_DEG } from "./plugins/chemistry.js";
import { defaultMathPlane, sampleFunction, toScreen } from "./primitives/coords.js";
import { domainFrameToLavfi } from "./render/domainLavfi.js";

describe("M4.2 domain registry", () => {
  it("registers all ten domains with honest capabilities", () => {
    const all = listDomainPlugins();
    assert.equal(all.length, 10);
    const matrix = domainCapabilityMatrix();
    assert.ok(matrix.every((m) => ["IMPLEMENTED", "PARTIAL", "EXPERIMENTAL", "UNSUPPORTED"].includes(m.capability)));
    const unsup = matrix.filter((m) => m.capability === "UNSUPPORTED").map((m) => m.domainId);
    assert.deepEqual(unsup.sort(), ["economics", "engineering", "geography"]);
    assert.equal(getDomainPlugin("mathematics")?.capability, "PARTIAL");
    assert.equal(getDomainPlugin("algorithms")?.capability, "IMPLEMENTED");
  });

  it("does not mark geography/economics IMPLEMENTED", () => {
    for (const id of ["geography", "economics", "engineering"] as const) {
      assert.equal(getDomainPlugin(id)?.capability, "UNSUPPORTED");
      assert.equal(getDomainPlugin(id)?.detectConcept("anything"), null);
    }
  });

  it("detects math / physics / bio / chem / astro / cs topics", () => {
    assert.equal(detectDomain("Hàm bậc hai y=x^2-2x-3").domainId, "mathematics");
    assert.equal(detectDomain("Chuyển động ném xiên").domainId, "physics");
    assert.equal(detectDomain("Nhân bản DNA").domainId, "biology");
    assert.equal(detectDomain("Phân tử H2O").domainId, "chemistry");
    assert.equal(detectDomain("Quỹ đạo Trái Đất").domainId, "astronomy");
    assert.equal(detectDomain("Neural network forward pass").domainId, "computer_science");
  });
});

describe("M4.2 mathematics model", () => {
  it("quadratic y and derivative match closed form", () => {
    const { a, b, c } = mathHelpers.DEFAULT_QUADRATIC;
    const plugin = getDomainPlugin("mathematics")!;
    const model = plugin.buildModel({});
    const states = plugin.generateStates(model, { stepCount: 12 });
    const science = plugin.validateScientificConsistency(model, states, []);
    assert.equal(science.ok, true);
    const v = mathHelpers.vertex(a, b, c);
    assert.equal(v.x, 1);
    assert.equal(v.y, -4);
    const r = mathHelpers.roots(a, b, c);
    assert.deepEqual(r, [-1, 3]);
  });

  it("pipeline produces timeline frames for quadratic", () => {
    const r = runDomainPipeline("Giải thích hàm bậc hai parabola", {}, { durationSec: 55, stepCount: 12 });
    assert.equal(r.ok, true);
    assert.ok(r.timeline && r.timeline.frames.length >= 8);
    assert.ok(r.frames!.some((f) => f.primitives.some((p) => p.kind === "curve")));
  });
});

describe("M4.2 physics projectile", () => {
  it("validates x,y,v,a against vacuum equations", () => {
    const plugin = getDomainPlugin("physics")!;
    const model = plugin.buildModel({});
    const states = plugin.generateStates(model, { stepCount: 16 });
    const science = plugin.validateScientificConsistency(model, states, []);
    assert.equal(science.ok, true, JSON.stringify(science.issues));
    const T = physicsHelpers.flightTime(
      physicsHelpers.DEFAULT_PROJECTILE.v0,
      physicsHelpers.DEFAULT_PROJECTILE.angleDeg,
      physicsHelpers.DEFAULT_PROJECTILE.g
    );
    assert.ok(T > 2 && T < 4);
    const apex = physicsHelpers.projectileAt(
      physicsHelpers.DEFAULT_PROJECTILE.v0,
      physicsHelpers.DEFAULT_PROJECTILE.angleDeg,
      physicsHelpers.DEFAULT_PROJECTILE.g,
      T / 2
    );
    assert.ok(Math.abs(apex.vy) < 1e-6);
  });
});

describe("M4.2 biology / chemistry", () => {
  it("DNA stages end with two daughters and valid separation", () => {
    const plugin = getDomainPlugin("biology")!;
    const model = plugin.buildModel({});
    const states = plugin.generateStates(model);
    const science = plugin.validateScientificConsistency(model, states, []);
    assert.equal(science.ok, true);
    assert.equal(Number(states[states.length - 1]!.data.daughterCount), 2);
  });

  it("H2O final angle reaches VSEPR target", () => {
    const plugin = getDomainPlugin("chemistry")!;
    const model = plugin.buildModel({});
    const states = plugin.generateStates(model, { stepCount: 10 });
    const science = plugin.validateScientificConsistency(model, states, []);
    assert.equal(science.ok, true);
    assert.equal(WATER_BOND_ANGLE_DEG, 104.5);
  });
});

describe("M4.2 astronomy / computer science", () => {
  it("circular orbit conserves radius", () => {
    const plugin = getDomainPlugin("astronomy")!;
    const model = plugin.buildModel({});
    const states = plugin.generateStates(model, { stepCount: 16 });
    const science = plugin.validateScientificConsistency(model, states, []);
    assert.equal(science.ok, true, JSON.stringify(science.issues));
  });

  it("neural forward pass is deterministic", () => {
    const a = forwardPass([1, 0.5]);
    const b = forwardPass([1, 0.5]);
    assert.equal(a.a2, b.a2);
    assert.ok(a.a1.every((v) => v >= 0));
    const plugin = getDomainPlugin("computer_science")!;
    const model = plugin.buildModel({ x0: 1, x1: 0.5 });
    const states = plugin.generateStates(model);
    assert.equal(plugin.validateScientificConsistency(model, states, []).ok, true);
  });
});

describe("M4.2 primitives + lavfi", () => {
  it("coordinate plane maps origin and samples finite curve points", () => {
    const plane = defaultMathPlane();
    const o = toScreen(plane, 0, 0);
    assert.ok(Math.abs(o.x - plane.originX) < 1e-6);
    assert.ok(Math.abs(o.y - plane.originY) < 1e-6);
    const pts = sampleFunction((x) => x * x, -2, 2, 20, plane);
    assert.ok(pts.length > 10);
  });

  it("domainFrameToLavfi emits drawbox filters", () => {
    const r = runDomainPipeline("ném xiên", {}, { stepCount: 4 });
    assert.ok(r.ok && r.frames);
    const vf = domainFrameToLavfi(r.frames![0]!);
    assert.match(vf, /drawbox/);
  });
});

describe("M4.2 state timeline sync", () => {
  it("timeline duration and state ids align with frames", () => {
    const r = runDomainPipeline("Hàm bậc hai", {}, { durationSec: 50, stepCount: 10 });
    assert.ok(r.ok && r.timeline);
    assert.equal(r.timeline!.durationSec, 50);
    assert.equal(r.timeline!.frames.length, r.timeline!.states.length);
    assert.equal(r.timeline!.frames[0]!.stateId, r.timeline!.states[0]!.id);
  });
});
