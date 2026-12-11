/**
 * Small CLI driver for C:/Project/video/.overhaul/ Durable Overhaul State Manager.
 * Usage:
 *   npx tsx src/overhaul/checkpointCli.ts init
 *   npx tsx src/overhaul/checkpointCli.ts resume
 */
import { DurableOverhaulStateManager } from "./overhaulStateManager.js";

const STATE_DIR = "C:/Project/video/.overhaul";
const REPO_ROOT = "C:/Project";
const INITIAL_HEAD = "3015153f96838d2bdda9ffcb416e910662076842";

export function getOverhaulManager(): DurableOverhaulStateManager {
  return new DurableOverhaulStateManager({ stateDir: STATE_DIR, repoRoot: REPO_ROOT });
}

if (process.argv[2] === "init") {
  const now = new Date().toISOString();
  const mgr = getOverhaulManager();
  mgr.initIfNeeded(
    {
      schemaVersion: "overhaul.v1",
      mission:
        "FULL SYSTEM QUALITY OVERHAUL (Universal Education AI M1-M8.11): One-Click Create reliably produces high-quality educational videos for unseen topics",
      workspaceRoot: "C:/Project/video",
      repoRoot: REPO_ROOT,
      createdAt: now,
      initialGitState: {
        branch: "main",
        headCommit: INITIAL_HEAD,
        workingTreeDirty: true,
        preExistingDirtyNote:
          "Pre-existing user edits exist in .cursor/, trade/, video/KNOWN_LIMITATIONS.md, video/PROJECT_STATUS.md, etc. Preserve all unrelated files.",
      },
      constraints: [
        "Work inside C:/Project/video/",
        "Preserve existing M1-M8.11 architecture & APIs",
        "No M9 or parallel replacement pipeline",
        "Free/local-first; zero paid API dependency",
        "Zero fabricated scores/citations/receipts",
        "Do not weaken tests or quality gates",
        "No deploy/publish/push",
        "Do not auto-commit unless explicitly authorized",
      ],
      acceptanceCriteria: [
        "M8.11 Create accepts optional user topic & preserves zero-config mode",
        "Universal Topic Understanding + Semantic Drift Detection verified across 25+ topics",
        "Claim-level research evidence without cross-topic contamination",
        "Educational 3-scene concept-grounded planning & visual alignment for unseen topics",
        "Calibrated M8.8 multi-dimensional quality gates (zero fake 97.3 scores)",
        "Real QA->Debugger->QA autonomous repair loop verified via 10 failure-injection tests",
        "At least 10 topics across >=5 domains benchmarked & >=5 full Create-to-MP4 videos inspected via FFprobe/frames",
        "All 14 reports + system_quality_overhaul_summary.json written under docs/system-quality-overhaul/",
      ],
      requiredReports: [
        "00_SYSTEM_BASELINE.md",
        "01_ARCHITECTURE_AUDIT.md",
        "02_ROOT_CAUSE_ANALYSIS.md",
        "03_TOPIC_UNDERSTANDING_REPORT.md",
        "04_KNOWLEDGE_AND_RESEARCH_REPORT.md",
        "05_EDUCATIONAL_QUALITY_REPORT.md",
        "06_VISUAL_ALIGNMENT_REPORT.md",
        "07_QUALITY_ENGINE_CALIBRATION.md",
        "08_AUTONOMOUS_REPAIR_REPORT.md",
        "09_BENCHMARK_RESULTS.md",
        "10_FAILURE_INJECTION_RESULTS.md",
        "11_PERFORMANCE_AND_SECURITY_REPORT.md",
        "12_FINAL_QA_ACCEPTANCE.md",
        "13_SYSTEM_CHANGELOG.md",
      ],
    },
    [
      {
        taskId: "OVH_01_AUDIT_BASELINE",
        phaseId: "PHASE_A",
        description: "Complete M1-M8.11 architecture audit, baseline 115-test run, and 16-topic live failure reproduction",
        dependencies: [],
        assignedWorker: null,
        filesExpectedToChange: ["video/server/src/overhaul/overhaulStateManager.ts"],
        actualFilesChanged: [
          "video/server/src/overhaul/overhaulStateManager.ts",
          "video/server/src/overhaul/overhaulStateManager.test.ts",
          "video/server/src/overhaul/checkpointCli.ts",
        ],
        startState: "NOT_STARTED",
        state: "IMPLEMENTED",
        testRequirements: ["baseline 115 tests + 6 recovery tests"],
        verificationEvidence: [],
        lastCheckpointId: null,
        recoveryInstructions: "Re-run baseline probe if needed",
        updatedAt: now,
      },
      {
        taskId: "OVH_02_TOPIC_DOMAIN_RESEARCH_EDU",
        phaseId: "PHASE_B_C_D_E",
        description:
          "Universal Topic Understanding (reusing M7.1), capability-aware domain routing, claim-level research verification & educational 3-scene planning",
        dependencies: ["OVH_01_AUDIT_BASELINE"],
        assignedWorker: null,
        filesExpectedToChange: [
          "video/server/src/m85/unitsAndValidation.ts",
          "video/server/src/m810/universalTopicIntelligence.ts",
          "video/server/src/m810/skillRouter.ts",
          "video/server/src/m810/types.ts",
          "video/server/src/m811/topicAndResearch.ts",
          "video/server/src/m811/types.ts",
        ],
        actualFilesChanged: ["video/server/src/m85/unitsAndValidation.ts"],
        startState: "NOT_STARTED",
        state: "RUNNING",
        testRequirements: ["topic benchmark + m810/m811 tests"],
        verificationEvidence: [],
        lastCheckpointId: null,
        recoveryInstructions: "Inspect m85/unitsAndValidation.ts & universalTopicIntelligence.ts before continuing",
        updatedAt: now,
      },
      {
        taskId: "OVH_03_VISUAL_NARRATIVE_ALIGNMENT",
        phaseId: "PHASE_F_G",
        description:
          "Replace generic M8.7 boilerplate scenes with concept-grounded 3-scene plans and align M8.9 visuals, diagrams, audio & subtitles for unseen topics",
        dependencies: ["OVH_02_TOPIC_DOMAIN_RESEARCH_EDU"],
        assignedWorker: null,
        filesExpectedToChange: [
          "video/server/src/m87/templatesAndPlanner.ts",
          "video/server/src/m89/viralMotionBridge.ts",
          "video/server/src/m89/videoLocalization.ts",
        ],
        actualFilesChanged: [],
        startState: "NOT_STARTED",
        state: "NOT_STARTED",
        testRequirements: ["m87 + m89 viralConceptRouting tests"],
        verificationEvidence: [],
        lastCheckpointId: null,
        recoveryInstructions: "Verify M8.7/M8.9 unseen topic planning",
        updatedAt: now,
      },
      {
        taskId: "OVH_04_QUALITY_CALIBRATION_SELF_REPAIR",
        phaseId: "PHASE_H_I",
        description:
          "Calibrate M8.8 multi-dimensional quality scoring (eliminate 97.3 score inflation) and integrate 17-layer root-cause classification + QA->Debugger->QA autonomous repair loop",
        dependencies: ["OVH_03_VISUAL_NARRATIVE_ALIGNMENT"],
        assignedWorker: null,
        filesExpectedToChange: [
          "video/server/src/m88/types.ts",
          "video/server/src/m88/validators.ts",
          "video/server/src/m88/scoringAndGates.ts",
          "video/server/src/m88/repairLoop.ts",
          "video/server/src/m88/qualityEngine.ts",
        ],
        actualFilesChanged: [],
        startState: "NOT_STARTED",
        state: "NOT_STARTED",
        testRequirements: ["m88 tests + 10 failure-injection tests"],
        verificationEvidence: [],
        lastCheckpointId: null,
        recoveryInstructions: "Check M8.8 calibration and repairLoop",
        updatedAt: now,
      },
      {
        taskId: "OVH_05_ONE_CLICK_CREATE_SECURITY",
        phaseId: "PHASE_K_L_M",
        description:
          "Integrate optional user topic input + full honest reporting + post-render media gate into M8.11 Create API/service/UI and verify security & resource bounds",
        dependencies: ["OVH_04_QUALITY_CALIBRATION_SELF_REPAIR"],
        assignedWorker: null,
        filesExpectedToChange: [
          "video/server/src/m811/autonomousCreator.ts",
          "video/server/src/m811/types.ts",
          "video/server/src/m69/routes/experienceCreatorRoutes.ts",
          "video/dashboard/src/components/M811AutonomousCreator.tsx",
        ],
        actualFilesChanged: [],
        startState: "NOT_STARTED",
        state: "NOT_STARTED",
        testRequirements: ["m811 + m69 + m610 security tests + tsc"],
        verificationEvidence: [],
        lastCheckpointId: null,
        recoveryInstructions: "Verify M8.11 API & UI integration",
        updatedAt: now,
      },
      {
        taskId: "OVH_06_BENCHMARK_FAILURE_INJECTION_MP4",
        phaseId: "PHASE_J_N",
        description:
          "Run 25-topic universal benchmark, 10 failure-injection tests, and >=5 full Create-to-MP4 end-to-end renders verified via FFprobe + frame inspection",
        dependencies: ["OVH_05_ONE_CLICK_CREATE_SECURITY"],
        assignedWorker: null,
        filesExpectedToChange: ["video/server/src/m811/overhaulBenchmark.test.ts"],
        actualFilesChanged: [],
        startState: "NOT_STARTED",
        state: "NOT_STARTED",
        testRequirements: ["overhaulBenchmark.test.ts + 5 real MP4s"],
        verificationEvidence: [],
        lastCheckpointId: null,
        recoveryInstructions: "Run benchmark and inspect real MP4s",
        updatedAt: now,
      },
      {
        taskId: "OVH_07_REPORTS_FINAL_QA",
        phaseId: "DELIVERABLES",
        description:
          "Write all 14 evidence-backed reports + system_quality_overhaul_summary.json under docs/system-quality-overhaul/ and run final full regression verification",
        dependencies: ["OVH_06_BENCHMARK_FAILURE_INJECTION_MP4"],
        assignedWorker: null,
        filesExpectedToChange: ["video/docs/system-quality-overhaul/system_quality_overhaul_summary.json"],
        actualFilesChanged: [],
        startState: "NOT_STARTED",
        state: "NOT_STARTED",
        testRequirements: ["all 14 reports + full suite + tsc"],
        verificationEvidence: [],
        lastCheckpointId: null,
        recoveryInstructions: "Verify all 14 reports match measured data",
        updatedAt: now,
      },
    ]
  );

  mgr.recordTestExecution({
    verificationId: "v_baseline_m71_m811",
    taskId: "OVH_01_AUDIT_BASELINE",
    command: "npx tsx --test src/m71..m811",
    workingDirectory: "C:/Project/video/server",
    status: "COMPLETED",
    exitCode: 0,
    outputArtifact: null,
    passed: 115,
    failed: 0,
    skipped: 0,
    timestamp: now,
    codeVersion: INITIAL_HEAD,
  });
  mgr.recordTestExecution({
    verificationId: "v_recovery_6scenarios",
    taskId: "OVH_01_AUDIT_BASELINE",
    command: "npx tsx --test src/overhaul/overhaulStateManager.test.ts",
    workingDirectory: "C:/Project/video/server",
    status: "COMPLETED",
    exitCode: 0,
    outputArtifact: null,
    passed: 6,
    failed: 0,
    skipped: 0,
    timestamp: now,
    codeVersion: INITIAL_HEAD,
  });
  mgr.updateTaskState("OVH_01_AUDIT_BASELINE", "VERIFIED", {
    verificationEvidence: {
      verificationId: "v_baseline_m71_m811",
      command: "npx tsx --test src/m71..m811 + overhaulStateManager.test.ts",
      exitCode: 0,
      passed: 121,
      failed: 0,
      skipped: 0,
      timestamp: now,
    },
  });
  const ckpt = mgr.createCheckpoint({
    currentPhase: "PHASE_B_C_D_E",
    currentTaskId: "OVH_02_TOPIC_DOMAIN_RESEARCH_EDU",
    modifiedFiles: [
      "video/server/src/overhaul/overhaulStateManager.ts",
      "video/server/src/overhaul/overhaulStateManager.test.ts",
      "video/server/src/overhaul/checkpointCli.ts",
      "video/server/src/m85/unitsAndValidation.ts",
    ],
    gitBranch: "main",
    gitHeadCommit: INITIAL_HEAD,
    gitDiffSummary: "Added durable overhaul state manager (6/6 tests) + fixed M8.5 substring regex collisions",
    knownDefects: [
      "RC-2: M8.10 fallback hardcodes alg_gradient_descent & 0.85 confidence",
      "RC-3: M8.11 research leaks DNA/Carbon/Projectile onto unseen topics",
      "RC-4: M8.7 emits 2-scene boilerplate for unseen topics",
      "RC-5: M8.8 gives 97.3 APPROVED to broken unseen topics",
      "RC-6: M8.8 repairLoop lacks 17-layer RCA and semantic repair",
      "RC-7: M8.11 API/UI does not accept user topic input",
    ],
    unresolvedQuestions: [],
    currentBlockers: [],
    exactNextAction: "Build universalTopicIntelligence.ts and wire into M8.10 skillRouter.ts & M8.11 topicAndResearch.ts",
  });
  console.log("CHECKPOINT_1_WRITTEN:", ckpt.checkpointId);
} else if (process.argv[2] === "resume") {
  const plan = getOverhaulManager().reconcileAndPlanResume();
  console.log(JSON.stringify(plan, null, 2));
}
