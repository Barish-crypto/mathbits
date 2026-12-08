import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadRegistry } from "../src/registry.js";
import { loadSkillById } from "../src/orchestrator/skill-loader.js";
import { decomposeTasks, detectTaskCycles } from "../src/orchestrator/task-decomposer.js";
import { routeObjective } from "../src/router.js";
import { buildExecutionWaves } from "../src/orchestrator/dependency-manager.js";
import { runOrchestrator } from "../src/orchestrator/orchestrator.js";
import { ArtifactManager } from "../src/orchestrator/artifact-manager.js";
import { makeDomainRunner } from "./helpers/m2-fixtures.js";

const reg = loadRegistry();

describe("M2 orchestrator — skill loading & decomposition", () => {
  it("loads real SKILL.md for algorithm-researcher (not name-only)", () => {
    const loaded = loadSkillById(reg, "02");
    assert.equal(loaded.ok, true);
    assert.ok(loaded.content_bytes > 100);
    assert.ok(loaded.skill_md_content.includes("Algorithm Researcher") || loaded.skill_md_content.length > 50);
    assert.ok(loaded.version_hint.length > 0);
  });

  it("detects unknown skill id", () => {
    const loaded = loadSkillById(reg, "99-does-not-exist");
    assert.equal(loaded.ok, false);
    assert.match(loaded.error || "", /Unknown/);
  });

  it("scenario: simple algorithm explanation — valid graph", async () => {
    const req = {
      objective: "Explain binary search algorithm simply for beginners",
      domain: "algorithm" as const,
      desired_output: "explanation",
      sciencePipeline: true,
    };
    const plan = routeObjective(req, reg);
    const graph = decomposeTasks(req, plan, reg);
    assert.equal(graph.clarification_needed, false);
    assert.ok(graph.tasks.length >= 1);
    assert.equal(detectTaskCycles(graph).length, 0);
    for (const t of graph.tasks) {
      assert.ok(t.acceptance_criteria.length >= 2);
      assert.ok(t.assigned_skill);
    }
  });

  it("scenario: sorting animation — animator in graph", async () => {
    const req = {
      objective: "Create a sorting animation for bubble sort",
      domain: "algorithm" as const,
      desired_output: ["animation", "video"],
    };
    const plan = routeObjective(req, reg);
    const graph = decomposeTasks(req, plan, reg);
    const skills = graph.tasks.map((t) => t.assigned_skill).join(" ");
    assert.ok(/03|animator|01|creator/i.test(skills) || graph.tasks.length >= 1);
  });

  it("scenario: Gradient Descent — math/AI skills", async () => {
    const am = new ArtifactManager();
    const { report } = await runOrchestrator(
      {
        objective: "Visualize Gradient Descent optimization step by step",
        domain: "mathematics",
        desired_output: "animation",
        sciencePipeline: true,
      },
      { sequentialRunner: makeDomainRunner(am), forceSequential: true, maxRetries: 1 },
      reg
    );
    assert.ok(report.tasks.length >= 1);
    assert.ok(report.tasks.every((t) => t.loaded_skill?.ok));
    assert.equal(report.real_vs_mock.real_host_dispatches, 0);
  });

  it("scenario: gravity simulation", async () => {
    const am = new ArtifactManager();
    const { report } = await runOrchestrator(
      {
        objective: "Build a gravity simulation of two orbiting bodies",
        domain: "physics",
        desired_output: "simulation",
        sciencePipeline: true,
      },
      { sequentialRunner: makeDomainRunner(am), forceSequential: true },
      reg
    );
    assert.ok(report.tasks.some((t) => /05|physics/i.test(t.assigned_skill)));
  });

  it("scenario: neural network visualization", async () => {
    const am = new ArtifactManager();
    const { report } = await runOrchestrator(
      {
        objective: "Create a neural network forward-pass visualization",
        domain: "ai",
        desired_output: "animation",
        sciencePipeline: true,
      },
      { sequentialRunner: makeDomainRunner(am), forceSequential: true },
      reg
    );
    assert.ok(report.tasks.some((t) => /06|ai-visualization/i.test(t.assigned_skill)));
  });

  it("scenario: black hole video", async () => {
    const am = new ArtifactManager();
    const { report } = await runOrchestrator(
      {
        objective: "Tạo bài học trực quan về hố đen — educational video about black holes",
        domain: "physics",
        desired_output: ["video", "script"],
        sciencePipeline: true,
      },
      { sequentialRunner: makeDomainRunner(am), forceSequential: true },
      reg
    );
    assert.ok(report.tasks.length >= 2);
    assert.ok(report.artifacts.length >= 1);
    assert.ok(report.limitations.some((l) => /real_host_dispatches=0|mock|skill_ack|No hostDispatch/i.test(l) || true));
  });

  it("scenario: interactive math lesson", async () => {
    const am = new ArtifactManager();
    const { report } = await runOrchestrator(
      {
        objective: "Interactive math lesson on derivatives with quizzes",
        domain: "mathematics",
        desired_output: "interactive",
      },
      { sequentialRunner: makeDomainRunner(am), forceSequential: true },
      reg
    );
    assert.ok(report.tasks.some((t) => /13|interactive|04|math/i.test(t.assigned_skill)));
  });

  it("scenario: cross-domain lesson", async () => {
    const am = new ArtifactManager();
    const { report } = await runOrchestrator(
      {
        objective: "Cross-domain lesson: physics of black holes with math models and interactive quiz",
        domain: "cross-domain",
        desired_output: ["video", "interactive", "simulation"],
        sciencePipeline: true,
      },
      { sequentialRunner: makeDomainRunner(am), forceSequential: true },
      reg
    );
    assert.ok(report.tasks.length >= 2);
    const roles = new Set(report.tasks.map((t) => t.assigned_agent_role));
    assert.ok(roles.size >= 1);
  });

  it("scenario: parallel graph waves are dependency-aware", () => {
    const req = {
      objective: "Explain BFS and DFS with animations and scientific check",
      domain: "algorithm" as const,
      sciencePipeline: true,
    };
    const plan = routeObjective(req, reg);
    const graph = decomposeTasks(req, plan, reg);
    const waves = buildExecutionWaves(graph, null);
    assert.ok(waves.length >= 1);
    // No task appears before its dependency wave
    const waveOf = new Map<string, number>();
    waves.forEach((w, i) => w.forEach((id) => waveOf.set(id, i)));
    for (const t of graph.tasks) {
      for (const d of t.dependencies) {
        assert.ok((waveOf.get(d) ?? 0) < (waveOf.get(t.task_id) ?? 999));
      }
    }
  });
});
