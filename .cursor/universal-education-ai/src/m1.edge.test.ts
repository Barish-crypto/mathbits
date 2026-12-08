import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  detectCircularDependencies,
  validateRegistry,
} from "./registry.js";
import { routeObjective, routeRequest } from "./router.js";
import { buildExecutionSteps, handleStepFailure, resolveExecutionMode } from "./execution.js";
import {
  createContractFromRoute,
  validateTaskResult,
} from "./contract.js";
import type { SkillsRegistryFile } from "./types.js";

function baseSkill(partial: Partial<SkillsRegistryFile["skills"][0]> & { skill_id: string; name: string }) {
  return {
    skill_id: partial.skill_id,
    name: partial.name,
    skill_file: partial.skill_file || `${partial.name}/SKILL.md`,
    description: partial.description || "d",
    responsibilities: partial.responsibilities || ["r"],
    activation_conditions: partial.activation_conditions || ["a"],
    dependencies: partial.dependencies || [],
    input_schema: partial.input_schema || { type: "object" },
    output_schema: partial.output_schema || { type: "object" },
    quality_requirements: partial.quality_requirements || ["q"],
    folder: partial.folder || partial.name,
  };
}

describe("M1 registry edge cases", () => {
  it("detects duplicate IDs with structured errors", () => {
    const bad: SkillsRegistryFile = {
      version: "test",
      milestone: "M1",
      skillsRootRelative: "../skills",
      skills: [
        baseSkill({ skill_id: "01", name: "a" }),
        baseSkill({ skill_id: "01", name: "b" }),
      ],
    };
    const r = validateRegistry(bad, { checkFiles: false });
    assert.equal(r.ok, false);
    assert.ok(r.errors.some((e) => e.code === "DUPLICATE_ID"));
  });

  it("detects missing required field", () => {
    const bad = {
      version: "t",
      milestone: "M1",
      skillsRootRelative: "../skills",
      skills: [{ skill_id: "01", name: "x" }],
    };
    const r = validateRegistry(bad, { checkFiles: false });
    assert.equal(r.ok, false);
    assert.ok(r.errors.some((e) => e.code === "MISSING_FIELD"));
  });

  it("detects missing skill file when checkFiles true", () => {
    const bad: SkillsRegistryFile = {
      version: "t",
      milestone: "M1",
      skillsRootRelative: "../skills",
      skills: [baseSkill({ skill_id: "01", name: "does-not-exist-skill-xyz", folder: "does-not-exist-skill-xyz" })],
    };
    const r = validateRegistry(bad, { checkFiles: true });
    assert.equal(r.ok, false);
    assert.ok(r.errors.some((e) => e.code === "MISSING_SKILL_FILE"));
  });

  it("detects invalid dependency id", () => {
    const bad: SkillsRegistryFile = {
      version: "t",
      milestone: "M1",
      skillsRootRelative: "../skills",
      skills: [baseSkill({ skill_id: "01", name: "a", dependencies: ["99"] })],
    };
    const r = validateRegistry(bad, { checkFiles: false });
    assert.equal(r.ok, false);
    assert.ok(r.errors.some((e) => e.code === "INVALID_DEPENDENCY"));
  });

  it("detects circular dependencies", () => {
    const bad: SkillsRegistryFile = {
      version: "t",
      milestone: "M1",
      skillsRootRelative: "../skills",
      skills: [
        baseSkill({ skill_id: "01", name: "a", dependencies: ["02"] }),
        baseSkill({ skill_id: "02", name: "b", dependencies: ["01"] }),
      ],
    };
    const cycles = detectCircularDependencies(bad);
    assert.ok(cycles.length >= 1);
    const r = validateRegistry(bad, { checkFiles: false });
    assert.ok(r.errors.some((e) => e.code === "CIRCULAR_DEPENDENCY"));
  });
});

describe("M1 router clarification", () => {
  it("unknown task → needs_clarification + fallback 15", async () => {
    const { loadRegistry } = await import("./registry.js");
    const reg = loadRegistry();
    const p = routeRequest("xyzzy unrelated 12345", reg, { minScore: 100, sciencePipeline: false });
    assert.equal(p.needs_clarification, true);
    assert.ok(p.clarification_questions.length >= 1);
    assert.equal(p.fallback_skill, "15");
    assert.ok(p.selected_skills.includes("15"));
    const c = createContractFromRoute(p);
    assert.equal(c.next_action, "ASK_CLARIFICATION");
    assert.equal(c.status, "NEEDS_REVIEW");
  });

  it("routeObjective accepts domain and desired_output", async () => {
    const { loadRegistry } = await import("./registry.js");
    const reg = loadRegistry();
    const p = routeObjective(
      {
        objective: "Teach orbital motion",
        domain: "physics",
        desired_output: ["video", "interactive"],
        constraints: { freeToolsOnly: true },
      },
      reg
    );
    assert.equal(p.domain, "physics");
    assert.ok(p.selected_skills.includes("05"));
    assert.ok(p.selected_skills.includes("13") || p.selected_skills.includes("10"));
  });
});

describe("M1 contract validation", () => {
  it("rejects invalid contract enums", () => {
    const errors = validateTaskResult({
      task_id: "T-1",
      objective: "x",
      domain: "not-a-domain",
      constraints: {},
      selected_skills: [],
      execution_order: [],
      execution_mode: "nope",
      status: "WRONG",
      input: {},
      output: null,
      evidence: [],
      validation_status: "NOPE",
      errors: [],
      artifact_references: [],
      unresolved_issues: [],
      next_action: "x",
      skill_results: [],
    });
    assert.ok(errors.some((e) => e.includes("invalid_enum")));
  });
});

describe("M1 execution failure + parallel waves", () => {
  it("handleStepFailure does not claim success", async () => {
    const f = handleStepFailure(2, "10", "ffmpeg missing", { retryable: true });
    assert.equal(f.failed_status, "FAILED");
    assert.match(f.next_action, /RETRY/);
  });

  it("sequential fallback when parallel preferred without host", async () => {
    const { loadRegistry } = await import("./registry.js");
    const reg = loadRegistry();
    const p = routeRequest("Gradient Descent 3D educational video with narration", reg, {
      preferParallel: true,
      hostSupportsParallelSubagents: false,
    });
    assert.equal(resolveExecutionMode(p, { preferParallel: true, hostSupportsParallelSubagents: false }), "sequential");
    const steps = buildExecutionSteps(p, "sequential");
    assert.ok(steps.every((s) => s.mode === "run_sequential_step"));
  });

  it("parallel waves only when host confirmed", async () => {
    const { loadRegistry } = await import("./registry.js");
    const reg = loadRegistry();
    const p = routeRequest("Gradient Descent 3D educational video with narration", reg, {
      preferParallel: true,
      hostSupportsParallelSubagents: true,
      executionMode: "parallel_subagents",
    });
    const mode = resolveExecutionMode(p, {
      preferParallel: true,
      hostSupportsParallelSubagents: true,
    });
    const steps = buildExecutionSteps(p, mode);
    assert.ok(steps.length >= 1);
    if (mode === "parallel_subagents") {
      assert.ok(steps.some((s) => s.mode === "run_parallel_wave"));
      assert.ok(p.waves.some((w) => w.length > 1));
    } else {
      // still valid if no wide wave
      assert.equal(mode, "sequential");
    }
  });
});
