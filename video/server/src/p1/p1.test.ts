import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { getSharedM87Composer } from "../m87/index.js";
import { M810UniversalExperienceCreator } from "../m810/index.js";
import { M811AutonomousCreatorService } from "../m811/autonomousCreator.js";
import {
  buildP1CreativeDirection,
  buildP1SemanticUnderstanding,
  runP1Benchmark,
  runP1NegativeTests,
} from "./index.js";

describe("P1 — Semantic Intelligence & Creative Director", () => {
  it("1. Passes the seven-topic regression benchmark and cross-domain negative tests", () => {
    const results = runP1Benchmark();
    assert.equal(results.length, 7);
    for (const r of results) {
      assert.equal(r.pass, true, `${r.topic}: ${r.failures.join("; ")}`);
      assert.ok(r.semanticValidation.valid, `${r.topic} semantic validation`);
      assert.ok(r.creativeValidation.valid, `${r.topic} creative validation`);
      assert.equal(r.domainOk, true, `${r.topic} domain/subdomain`);
      assert.equal(r.requiredConceptsOk, true, `${r.topic} required concepts`);
      assert.equal(r.dependenciesOk, true, `${r.topic} dependency graph`);
      assert.equal(r.sceneRelevanceOk, true, `${r.topic} scene relevance`);
      assert.equal(r.crossDomainClean, true, `${r.topic} cross-domain contamination`);
    }

    const negatives = runP1NegativeTests();
    assert.equal(negatives.length, 7);
    for (const n of negatives) assert.equal(n.pass, true, `${n.topic}: ${n.failures.join("; ")}`);

    const btc = buildP1SemanticUnderstanding("Thuật toán Bitcoin")!;
    assert.equal(btc.domain, "cryptography");
    assert.equal(btc.subdomain, "proof_of_work_hashing");
    const ids = new Set(btc.coreConcepts.map((c) => c.id));
    assert.ok(ids.has("sha256"));
    assert.ok(ids.has("nonce"));
    assert.ok(ids.has("proof_of_work"));
    assert.ok(ids.has("block_validation"));
    assert.ok(!ids.has("artificial_neural_network"));
  });

  it("2. Attaches P1 scene instructions to every M8.7 scene and keeps the experience valid", async () => {
    const topic = "Bitcoin Algorithm";
    const semantic = buildP1SemanticUnderstanding(topic)!;
    const creative = buildP1CreativeDirection(semantic)!;
    assert.equal(creative.sceneDirections.length, 3);
    for (const scene of creative.sceneDirections) {
      assert.ok(scene.objective.trim());
      assert.ok(scene.rationale.trim());
      assert.ok(scene.visualMetaphor.trim());
    }

    const experience = await getSharedM87Composer().composeFromTopic({
      topic,
      audienceLevel: "intermediate",
      creativeDirection: creative,
    });
    assert.equal(experience.validation.valid, true);
    assert.ok(experience.creativeDirection);
    assert.ok(experience.scenes.length >= 3);
    assert.ok(
      experience.scenes.every((scene) => Boolean(scene.creativeDirection)),
      "Every M8.7 scene must carry a P1 creative-direction instruction"
    );
    assert.equal(experience.scenes[0]?.creativeDirection?.sceneIndex, 0);
  });

  it("3. M8.11 one-click CREATE uses curated P1 semantic + creative direction for Merge Sort", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "p1-m811-"));
    const m810 = new M810UniversalExperienceCreator({ storeDir: path.join(dir, "m810") });
    const service = new M811AutonomousCreatorService({ storeDir: path.join(dir, "m811"), m810Creator: m810 });

    const res = await service.triggerAutonomousCreate({
      tenantId: "tenant-p1",
      ownerId: "tenant-p1",
      topic: "Merge Sort Algorithm",
      async: false,
      produceVideo: false,
      durationTargetSec: 20,
      sceneCount: 3,
      audioMode: "music_only",
    });

    assert.equal(res.job.state, "COMPLETED");
    assert.equal(res.job.p1CoverageMode, "curated");
    assert.equal(res.job.p1SemanticValid, true);
    assert.equal(res.job.p1CreativeValid, true);
    assert.equal(res.job.p1SemanticUnderstanding?.domain, "computer_science");
    assert.equal(res.job.p1SemanticUnderstanding?.subdomain, "algorithms_merge_sort");
    assert.ok((res.job.p1CreativeDirection?.sceneDirections.length ?? 0) >= 3);
    assert.ok(res.job.experienceId);
  });

  it("4. M8.11 one-click CREATE handles the Vietnamese Bitcoin regression with curated P1", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "p1-m811-btc-"));
    const m810 = new M810UniversalExperienceCreator({ storeDir: path.join(dir, "m810") });
    const service = new M811AutonomousCreatorService({ storeDir: path.join(dir, "m811"), m810Creator: m810 });

    const res = await service.triggerAutonomousCreate({
      tenantId: "tenant-p1-btc",
      ownerId: "tenant-p1-btc",
      topic: "Thuật toán Bitcoin",
      async: false,
      produceVideo: false,
      durationTargetSec: 20,
      sceneCount: 3,
      audioMode: "music_only",
    });

    assert.equal(res.job.state, "COMPLETED");
    assert.equal(res.job.p1CoverageMode, "curated");
    assert.equal(res.job.p1SemanticValid, true);
    assert.equal(res.job.p1CreativeValid, true);
    assert.equal(res.job.p1SemanticUnderstanding?.domain, "cryptography");
    assert.equal(res.job.p1SemanticUnderstanding?.subdomain, "proof_of_work_hashing");
    const ids = new Set((res.job.p1SemanticUnderstanding?.coreConcepts ?? []).map((c) => c.id));
    assert.ok(ids.has("sha256"));
    assert.ok(ids.has("nonce"));
    assert.ok(ids.has("proof_of_work"));
    assert.ok(ids.has("block_validation"));
    assert.ok(!ids.has("artificial_neural_network"));
    assert.ok((res.job.p1CreativeDirection?.sceneDirections.length ?? 0) >= 3);
  });
});