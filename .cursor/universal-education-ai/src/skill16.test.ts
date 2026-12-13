import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadRegistry, auditSkillsFilesystem, SKILLS_ROOT } from "./registry.js";
import { routeRequest, routeFailureToDebugger } from "./router.js";
import { roleForSkillId } from "./orchestrator/task-decomposer.js";
import { classifyFailure, planRecovery } from "./orchestrator/recovery-manager.js";
import type { OrchestratorTask } from "./orchestrator/types.js";

test("Skill 16: SKILL.md exists on disk with valid frontmatter and conventions", () => {
  const skillPath = path.join(SKILLS_ROOT, "universal-debugger", "SKILL.md");
  assert.ok(fs.existsSync(skillPath), `Expected ${skillPath} to exist`);
  const content = fs.readFileSync(skillPath, "utf-8");
  const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert.ok(fmMatch, "SKILL.md must start with YAML frontmatter");
  const fm = fmMatch[1];
  assert.match(fm, /^name:\s*universal-debugger$/m);
  const descMatch = fm.match(/^description:\s*(.+)$/m);
  assert.ok(descMatch, "frontmatter must contain description");
  assert.ok(descMatch[1].length > 40 && descMatch[1].length <= 1024);
  assert.ok(content.split(/\r?\n/).length < 500, "SKILL.md should stay under 500 lines");
  assert.match(content, /DEBUG REPORT/);
  assert.match(content, /FIXED_AND_VERIFIED/);
});

test("Skill 16: registered in skills.registry.json and passes audit", () => {
  const reg = loadRegistry();
  assert.equal(reg.skills.length, 17);
  const s16 = reg.skills.find((s) => s.skill_id === "16");
  assert.ok(s16, "Skill 16 must be present in skills.registry.json");
  assert.equal(s16.name, "universal-debugger");
  assert.equal(s16.folder, "universal-debugger");
  assert.equal(s16.skill_file, "universal-debugger/SKILL.md");

  const audit = auditSkillsFilesystem(reg);
  assert.equal(audit.ok, true, JSON.stringify(audit));
});

test("Skill 16: router selects universal-debugger on debugging and error requests", () => {
  const reg = loadRegistry();
  const plan = routeRequest("Debug FFmpeg error and audio/video drift in final.mp4 rendering", reg);
  assert.ok(plan.selected_skills.includes("16"), `Expected 16 in ${plan.selected_skills.join(",")}`);
  assert.equal(roleForSkillId("16"), "qa");
  assert.equal(roleForSkillId("universal-debugger"), "qa");
});

test("Skill 16: selected when a real execution failure occurs (routeFailureToDebugger + planRecovery)", () => {
  const reg = loadRegistry();
  const plan = routeFailureToDebugger(
    {
      component: "video-rendering-engineer",
      stage: "ffmpeg_encode",
      severity: "P1",
      error: "ffmpeg exited with code 1: Conversion failed! black frames detected",
    },
    reg
  );
  assert.ok(plan.selected_skills.includes("16"), "Debugger must be selected on real failure");
  assert.ok(plan.execution_order.includes("16"));
  assert.ok(plan.waves.flat().includes("16"), "Debugger must appear in waves");

  const fc = classifyFailure({ error: "TypeError: Cannot read properties of undefined" });
  assert.equal(fc, "agent_failure");
  const mockTask: OrchestratorTask = {
    task_id: "t-fail-1",
    parent_task_id: null,
    assigned_skill: "10",
    assigned_agent_role: "production",
    objective: "Render final.mp4",
    input_artifacts: [],
    expected_outputs: ["final.mp4"],
    dependencies: [],
    priority: 1,
    estimated_complexity: "medium",
    status: "FAILED",
    execution_mode: "sequential",
    retries: 0,
    acceptance_criteria: [],
  };
  const decision = planRecovery(mockTask, fc, "ffmpeg crashed", { maxRetries: 2 });
  assert.equal(decision.recommended_debugger_skill, "universal-debugger");
});
