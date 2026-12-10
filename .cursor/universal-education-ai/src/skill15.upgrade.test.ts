import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadRegistry, auditSkillsFilesystem, SKILLS_ROOT } from "./registry.js";
import { routeRequest } from "./router.js";
import {
  createSkillInvocationRecord,
  markSkillSelected,
  runQaDebugRetestLifecycle,
  type DebuggerFailurePacket,
} from "./orchestrator/qa-debug-lifecycle.js";
import type { UniversalQaReport } from "./qa-report.js";

function makeQaReport(overrides: Partial<UniversalQaReport> = {}): UniversalQaReport {
  return {
    qa_run_id: "qa-run-1",
    project_version: "4.0.0",
    commit: "36bdee5",
    scope: "M4 video render",
    modules_tested: ["M4", "M6"],
    test_environment: "local node 24",
    tests_executed: 5,
    tests_passed: 5,
    tests_failed: 0,
    tests_skipped: 0,
    pre_existing_failures: [],
    new_regressions: [],
    security_findings: [],
    scientific_findings: [],
    media_findings: [],
    integration_findings: [],
    evidence_references: ["ffprobe final.mp4 OK"],
    open_defects: [],
    recommended_actions: [],
    verification_level: "END_TO_END_VERIFIED",
    final_verdict: "PASS",
    ...overrides,
  };
}

test("1. Discovery of all 17 canonical Skills + Skill 15 SKILL.md upgrade", () => {
  const reg = loadRegistry();
  assert.equal(reg.skills.length, 17);
  const audit = auditSkillsFilesystem(reg);
  assert.equal(audit.ok, true, JSON.stringify(audit));

  const s15 = fs.readFileSync(path.join(SKILLS_ROOT, "supreme-ai-orchestrator", "SKILL.md"), "utf-8");
  assert.match(s15, /Universal Debugging Authority \(Skill 16\)/);
  assert.match(s15, /Universal QA Authority \(Skill 17\)/);
  assert.match(s15, /Mandatory QA–Debug–Retest Lifecycle/);
});

test("2-4. Debugger routing, QA routing, and multi-Skill routing", () => {
  const reg = loadRegistry();
  const dbg = routeRequest("Debug FFmpeg error and stack trace in video rendering", reg);
  assert.ok(dbg.selected_skills.includes("16"));

  const qa = routeRequest("Verify generated video with media QA and acceptance test", reg);
  assert.ok(qa.selected_skills.includes("17"));

  const multi = routeRequest("Debug rendering failure and run end-to-end test for video rendering", reg);
  assert.ok(multi.selected_skills.includes("16"));
  assert.ok(multi.selected_skills.includes("17"));
  assert.ok(multi.selected_skills.length >= 2);
});

test("5-8. QA FAIL creates defect -> Debugger gets structured evidence -> repair triggers QA retest -> QA PASS accepts", () => {
  const receivedPackets: DebuggerFailurePacket[] = [];
  let qaCalls = 0;

  const summary = runQaDebugRetestLifecycle({
    originalTask: "Render Merge Sort final.mp4",
    affectedModule: "m44/renderer",
    maxRepairCycles: 3,
    runQa: (cycle) => {
      qaCalls += 1;
      if (cycle === 0) {
        return {
          report: makeQaReport({
            tests_passed: 4,
            tests_failed: 1,
            final_verdict: "FAIL",
            open_defects: [
              {
                issue_id: "DEF-001",
                severity: "P1",
                affected_module: "m44/renderer",
                reproduction_steps: ["Run renderJob('merge-sort')"],
                expected_behavior: "No black frames",
                actual_behavior: "Black frames detected at t=2.0s",
                evidence: "ffprobe blackdetect: 1.2s",
                failure_classification: "media_defect",
                suspected_root_cause: "filtergraph pad timing",
                recommended_repair: "Fix concat pad duration",
                verification_status: "OPEN",
              },
            ],
          }),
          logs: ["ffmpeg: blackdetect start=2.0"],
          stackTraces: ["at renderScene (renderer.ts:142)"],
          failedTestOutput: "1 failing test: black frames",
        };
      }
      return { report: makeQaReport({ final_verdict: "PASS" }) };
    },
    runDebugger: (packet) => {
      receivedPackets.push(packet);
      return {
        defect_id: packet.defect.issue_id,
        root_cause: "concat pad duration mismatch",
        files_changed: ["video/server/src/m44/renderer.ts"],
        regression_test_added: "renderer.test.ts: no black frames",
        repair_attempted: true,
      };
    },
  });

  assert.equal(qaCalls, 2, "QA must run initially and retest after repair");
  assert.equal(receivedPackets.length, 1);
  assert.equal(receivedPackets[0].defect.issue_id, "DEF-001");
  assert.equal(receivedPackets[0].logs[0], "ffmpeg: blackdetect start=2.0");
  assert.equal(summary.final_acceptance_decision, "ACCEPT");
  assert.equal(summary.qa_status, "PASS");
});

test("9-10. QA FAIL blocks acceptance and enforces maximum repair cycles (default 3)", () => {
  let debugCalls = 0;
  const summary = runQaDebugRetestLifecycle({
    originalTask: "Validate M6 workflow",
    affectedModule: "m6/workflow",
    maxRepairCycles: 3,
    runQa: () => ({
      report: makeQaReport({ tests_passed: 4, tests_failed: 1, final_verdict: "FAIL" }),
    }),
    runDebugger: (packet) => {
      debugCalls += 1;
      return {
        defect_id: packet.defect.issue_id,
        root_cause: "persistent race condition",
        files_changed: [],
        regression_test_added: "",
        repair_attempted: true,
      };
    },
  });

  assert.equal(debugCalls, 3, "Must stop after maxRepairCycles=3");
  assert.equal(summary.final_acceptance_decision, "ESCALATE");
  assert.equal(summary.execution_status, "ESCALATED");
});

test("11. Critical P0 security/data-integrity failure blocks execution immediately", () => {
  let debugCalls = 0;
  const summary = runQaDebugRetestLifecycle({
    originalTask: "Validate /api/v1/jobs RBAC",
    affectedModule: "m711/auth",
    runQa: () => ({
      report: makeQaReport({
        tests_passed: 4,
        tests_failed: 1,
        final_verdict: "FAIL",
        open_defects: [
          {
            issue_id: "SEC-P0-1",
            severity: "P0",
            affected_module: "m711/auth",
            reproduction_steps: ["GET /api/v1/jobs/other-user-job as viewer"],
            expected_behavior: "HTTP 403 Forbidden",
            actual_behavior: "HTTP 200 cross-user IDOR",
            evidence: "security test log",
            failure_classification: "security_vulnerability",
            suspected_root_cause: "missing ownership check",
            recommended_repair: "Enforce userId === job.ownerId",
            verification_status: "OPEN",
          },
        ],
      }),
    }),
    runDebugger: (packet) => {
      debugCalls += 1;
      return {
        defect_id: packet.defect.issue_id,
        root_cause: "none",
        files_changed: [],
        regression_test_added: "",
        repair_attempted: false,
      };
    },
  });

  assert.equal(debugCalls, 0, "P0 must block immediately before autonomous repair");
  assert.equal(summary.final_acceptance_decision, "BLOCK");
  assert.equal(summary.execution_status, "BLOCKED");
});

test("12-15. Missing Skill reported honestly, SELECTED != EXECUTED, existing 15 Skills preserved", () => {
  const missing = createSkillInvocationRecord("99", "nonexistent-skill", false);
  assert.equal(missing.state, "NOT_AVAILABLE");
  assert.equal(markSkillSelected(missing).state, "NOT_AVAILABLE");

  const present = createSkillInvocationRecord("16", "universal-debugger", true);
  assert.equal(present.state, "DISCOVERED");
  const selected = markSkillSelected(present);
  assert.equal(selected.state, "SELECTED");
  assert.notEqual(selected.state, "COMPLETED");
  assert.equal(selected.execution_mechanism, "none");
  assert.equal(selected.receipt_id, undefined, "No fabricated host-native receipt");

  const reg = loadRegistry();
  const ids = reg.skills.map((s) => s.skill_id);
  for (let i = 1; i <= 15; i++) {
    assert.ok(ids.includes(String(i).padStart(2, "0")));
  }
});
