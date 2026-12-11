import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { listM82SimulationDefinitions } from "../m82/registry.js";
import {
  classifyNonScienceTopicDomain,
  detectScienceExperimentForTopic,
} from "../m85/unitsAndValidation.js";
import { AUTONOMOUS_CURATED_CATALOG } from "../m811/topicAndResearch.js";
import { buildSemanticExperiencePlan } from "./templatesAndPlanner.js";

const PROJECTILE_MODEL = "phys_projectile_motion";

function sceneModelIds(plan: ReturnType<typeof buildSemanticExperiencePlan>): string[] {
  return plan.scenes.map((s) => String((s as { modelBinding?: { modelId?: string } }).modelBinding?.modelId ?? ""));
}

function planText(plan: ReturnType<typeof buildSemanticExperiencePlan>): string {
  return JSON.stringify(plan.scenes).toLowerCase();
}

describe("M8.7 — non-physics topics never inherit the physics projectile fallback", () => {
  it("Euler Identity (no science keyword) is classified as mathematics with a math simulation", () => {
    const topic = "Euler Identity Beautiful Equation";
    assert.equal(detectScienceExperimentForTopic(topic).matched, false);
    assert.equal(classifyNonScienceTopicDomain(topic), "mathematics");

    const plan = buildSemanticExperiencePlan(topic);
    assert.equal(plan.domain, "mathematics");
    const ids = sceneModelIds(plan);
    assert.ok(!ids.includes(PROJECTILE_MODEL), `Euler must not bind ${PROJECTILE_MODEL}; got ${ids.join(",")}`);
    assert.ok(ids.every((id) => id === "sim_mathematical_dynamics"), `unexpected model ids: ${ids.join(",")}`);
    assert.ok(!planText(plan).includes("projectile"), "Euler plan must not contain projectile content");
    assert.ok(!planText(plan).includes("ném xiên"), "Euler plan must not contain Vietnamese projectile content");
  });

  it("Physics control: an explicit projectile topic still routes to the projectile model", () => {
    const topic = "Projectile Motion Launch Angle";
    const route = detectScienceExperimentForTopic(topic);
    assert.equal(route.matched, true);
    assert.equal(route.domain, "physics");
    assert.equal(route.modelId, PROJECTILE_MODEL);
    const plan = buildSemanticExperiencePlan(topic);
    assert.equal(plan.domain, "physics");
  });

  it("Unmatched topics in other domains get their classified domain and a registered M8.2 simulation", () => {
    const registered = new Set(listM82SimulationDefinitions().map((d) => d.simulationId));
    const cases: Array<{ topic: string; domain: string }> = [
      { topic: "Diffie-Hellman Key Exchange", domain: "cryptography" },
      { topic: "Huffman Coding Compression", domain: "algorithms" },
      { topic: "Mandelbrot Set Fractal Iteration", domain: "mathematics" },
    ];
    for (const { topic, domain } of cases) {
      assert.equal(classifyNonScienceTopicDomain(topic), domain, `classification for ${topic}`);
      const plan = buildSemanticExperiencePlan(topic);
      assert.equal(plan.domain, domain, `plan.domain for ${topic}`);
      for (const id of sceneModelIds(plan).filter(Boolean)) {
        assert.notEqual(id, PROJECTILE_MODEL, `${topic} must not bind ${PROJECTILE_MODEL}`);
        assert.ok(registered.has(id), `${topic} bound unregistered simulation ${id}`);
      }
    }
  });

  it("Invariant over the whole 66-topic catalog: projectile model only for genuine physics matches", () => {
    const offenders: string[] = [];
    for (const entry of AUTONOMOUS_CURATED_CATALOG) {
      const route = detectScienceExperimentForTopic(entry.topic);
      const plan = buildSemanticExperiencePlan(entry.topic);
      const usesProjectile = sceneModelIds(plan).includes(PROJECTILE_MODEL);
      if (usesProjectile && !(route.matched && route.modelId === PROJECTILE_MODEL)) {
        offenders.push(`${entry.topic} -> ${PROJECTILE_MODEL} (matched=${route.matched}, domain=${entry.domain})`);
      }
      if (!route.matched && entry.domain !== "physics" && plan.domain === "physics") {
        offenders.push(`${entry.topic} -> plan.domain=physics for non-physics catalog domain ${entry.domain}`);
      }
    }
    assert.deepEqual(offenders, [], `Physics leakage detected:\n${offenders.join("\n")}`);
  });
});
