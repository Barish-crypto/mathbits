import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadRegistry, auditSkillsFilesystem, SKILLS_ROOT } from "./registry.js";
import { routeRequest, routePostFixVerificationToQA } from "./router.js";
import { roleForSkillId } from "./orchestrator/task-decomposer.js";
import { validateUniversalQaReport, type UniversalQaReport } from "./qa-report.js";

test("Skill 17: SKILL.md exists on disk with valid frontmatter and conventions", () => {
  const skillPath = path.join(SKILLS_ROOT, "universal-qa-engineer", "SKILL.md");
  assert.ok(fs.existsSync(skillPath), `Expected ${skillPath} to exist`);
  const content = fs.readFileSync(skillPath, "utf-8");
  const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert.ok(fmMatch, "SKILL.md must start with YAML frontmatter");
  const fm = fmMatch[1];
  assert.match(fm, /^name:\s*universal-qa-engineer$/m);
  const descMatch = fm.match(/^description:\s*(.+)$/m);
  assert.ok(descMatch, "frontmatter must contain description");
  assert.ok(descMatch[1].length > 40 && descMatch[1].length <= 1024);
  assert.ok(content.split(/\r?\n/).length < 500, "SKILL.md should stay under 500 lines");
  assert.match(content, /UNIVERSAL QA REPORT/);
  assert.match(content, /PASS_WITH_WARNINGS/);
});

test("Skill 17: registered in skills.registry.json and passes filesystem audit", () => {
  const reg = loadRegistry();
  assert.equal(reg.skills.length, 17);
  const s17 = reg.skills.find((s) => s.skill_id === "17");
  assert.ok(s17, "Skill 17 must be present in skills.registry.json");
  assert.equal(s17.name, "universal-qa-engineer");
  assert.equal(s17.folder, "universal-qa-engineer");
  assert.equal(s17.skill_file, "universal-qa-engineer/SKILL.md");

  const audit = auditSkillsFilesystem(reg);
  assert.equal(audit.ok, true, JSON.stringify(audit));
});

test("Skill 17: router selects universal-qa-engineer on QA and acceptance requests", () => {
  const reg = loadRegistry();
  const plan = routeRequest("Run end-to-end test and media QA acceptance test for release readiness", reg);
  assert.ok(plan.selected_skills.includes("17"), `Expected 17 in ${plan.selected_skills.join(",")}`);
  assert.equal(roleForSkillId("17"), "qa");
  assert.equal(roleForSkillId("universal-qa-engineer"), "qa");
});

test("Skill 17: coordinates post-fix independent verification with Skill 16 (universal-debugger)", () => {
  const reg = loadRegistry();
  const plan = routePostFixVerificationToQA(
    {
      issueId: "BUG-104",
      affectedModule: "m44/renderer",
      summary: "Fixed FFmpeg black frame filter regression",
    },
    reg
  );
  assert.ok(plan.selected_skills.includes("17"));
  assert.ok(plan.execution_order.includes("17"));
});

test("Skill 17: UNIVERSAL QA REPORT schema validation enforces evidence and honest verdicts", () => {
  const validReport: UniversalQaReport = {
    qa_run_id: "qa-2026-12-10-001",
    project_version: "4.0.0",
    commit: "1af6a71",
    scope: "M1-M7.11 skill discovery and routing",
    modules_tested: ["M1", "M2", "M4.5", "M7.11"],
    test_environment: "win32 node 24 local",
    tests_executed: 16,
    tests_passed: 16,
    tests_failed: 0,
    tests_skipped: 0,
    pre_existing_failures: [],
    new_regressions: [],
    security_findings: [],
    scientific_findings: [],
    media_findings: [],
    integration_findings: [],
    evidence_references: ["npm test (144/144 pass)"],
    open_defects: [],
    recommended_actions: [],
    verification_level: "INTEGRATION_TESTED",
    final_verdict: "PASS",
  };
  assert.equal(validateUniversalQaReport(validReport).valid, true);

  const invalidPassWithoutEvidence = { ...validReport, evidence_references: [] };
  assert.equal(validateUniversalQaReport(invalidPassWithoutEvidence).valid, false);

  const invalidPassWithFailure = { ...validReport, tests_passed: 15, tests_failed: 1 };
  assert.equal(validateUniversalQaReport(invalidPassWithFailure).valid, false);
});
