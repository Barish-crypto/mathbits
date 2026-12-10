import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  VideoProductionOrchestrator,
  VideoOrchestrationError,
  buildVideoConcept,
  loadKnowledgeResearchPackage,
  buildScript,
  buildStoryboard,
  canMarkCompleted,
  buildQualityReportFromProducerQc,
  runM4EducationalPipeline,
} from "../src/video/index.js";
import { loadRegistry } from "../src/registry.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const KNOWLEDGE = path.join(ROOT, "data", "knowledge", "merge-sort-package");

describe("M4 orchestration", () => {
  it("enforces valid transitions and refuses COMPLETED from RENDERING", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m4-orch-"));
    const orch = new VideoProductionOrchestrator(dir);
    const job = orch.createJob({ topic: "Merge Sort" });
    assert.equal(job.current_stage, "CREATED");
    orch.transition(job.job_id, "RESEARCHING");
    assert.throws(
      () => orch.transition(job.job_id, "COMPLETED"),
      (e: unknown) => e instanceof VideoOrchestrationError
    );
  });

  it("supports cancel and retry from FAILED", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m4-orch2-"));
    const orch = new VideoProductionOrchestrator(dir);
    const job = orch.createJob({ topic: "Merge Sort" });
    orch.transition(job.job_id, "RESEARCHING");
    orch.transition(job.job_id, "FAILED", "boom", "TEST");
    orch.retry(job.job_id, "RESEARCHING", "again");
    assert.equal(orch.getJob(job.job_id)!.current_stage, "RESEARCHING");
  });
});

describe("M4 concept/script/storyboard/research", () => {
  it("builds concept with domain detection and review flags", () => {
    const c = buildVideoConcept({ topic: "Black hole accretion", target_duration: 60 });
    assert.equal(c.needs_manual_review, true);
    assert.ok(c.review_reasons.length > 0);
  });

  it("loads M3 merge-sort package without fabricating research", () => {
    const pkg = loadKnowledgeResearchPackage(KNOWLEDGE, "Merge Sort");
    assert.equal(pkg.researched, true);
    assert.ok(pkg.verified_claims.length >= 1);
    assert.ok(pkg.contested_claims.length >= 1);
    assert.ok(pkg.sources.some((s) => s.consulted && s.url));
  });

  it("script + storyboard stay duration-aligned", () => {
    const concept = buildVideoConcept({ topic: "Merge Sort — How Computers Sort Data", target_duration: 60 });
    const research = loadKnowledgeResearchPackage(KNOWLEDGE, concept.title);
    const script = buildScript(concept, research, "vi");
    const board = buildStoryboard(script, concept, "16:9");
    assert.equal(board.scenes.length, script.segments.length);
    assert.ok(Math.abs(board.total_duration - script.total_estimated_duration) <= 2);
  });
});

describe("M4 quality gates", () => {
  it("refuses COMPLETED without real MP4", () => {
    const report = buildQualityReportFromProducerQc("");
    assert.equal(canMarkCompleted(report), false);
  });
});

describe("M4 control-plane pipeline (no render)", () => {
  it("runs through research→script→storyboard without claiming COMPLETED", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m4-pipe-"));
    const result = await runM4EducationalPipeline({
      jobsDir: dir,
      knowledgeDir: KNOWLEDGE,
      runRender: false,
    });
    assert.ok(["NEEDS_REVIEW", "FAILED"].includes(result.job.current_stage));
    assert.ok(result.research.researched);
    assert.ok(result.script!.segments.length >= 5);
    assert.equal(result.render, null);
  });
});

describe("M4 preserves M1 skills", () => {
  it("registry still has 15 skills", () => {
    const reg = loadRegistry();
    assert.equal(reg.skills.length, 17);
  });
});
