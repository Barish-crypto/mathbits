export {
  CHECKPOINT_STAGES,
  JOB_CHECKPOINTS_MIGRATION_ID,
  claimStage,
  ensureTables,
  getCheckpoint,
  getLastCompletedStage,
  listCheckpointsForJob,
  markStageCompleted,
  saveCheckpoint,
  shouldSkipStage,
  type CheckpointStatus,
  type JobCheckpoint,
  type SaveCheckpointInput,
} from "./jobCheckpoints.js";

export {
  ensureTables as ensureWorkerHeartbeatTables,
  startHeartbeat,
  beat,
  listWorkers,
  findStaleWorkers,
  markDead,
  recoverStaleWorkers,
  defaultWorkerId,
  resetHeartbeatSingletonForTests,
  type WorkerHeartbeatStatus,
  type WorkerHeartbeatRow,
  type StartHeartbeatOpts,
  type HeartbeatHandle,
} from "./workerHeartbeat.js";

export {
  verifySqliteFile,
  verifyBackupCopy,
  walCheckpoint,
  recommendRestore,
  type SqliteIntegrityResult,
  type BackupCopyVerifyResult,
  type WalCheckpointResult,
  type RestoreRecommendation,
} from "./backupVerify.js";

export {
  AutonomousOperationsCore,
  autonomousOperationsCore,
  assertOpsMutationAllowed,
  type OpsActor,
  type OpsAuthorizationRole,
  type AutonomousOpsSnapshot,
} from "./autonomousOperationsCore.js";

export {
  SelfHealingEngine,
  selfHealingEngine,
  type HealTrigger,
  type HealAction,
  type HealRequest,
  type HealResult,
} from "./selfHealingEngine.js";

export {
  OPS_SYSTEM_WORKFLOW_ID,
  ensureOpsSystemWorkflow,
  recordWorkflowEvent,
  listWorkflowEvents,
  type WorkflowEventType,
  type WorkflowEventInput,
  type WorkflowEventRow,
} from "./workflowEvents.js";

export {
  scanRecentQaFailed,
  superviseOnce,
  type QaFailedJobRow,
  type ScanRecentQaFailedOpts,
  type SuperviseJobResult,
  type SuperviseOnceResult,
} from "./qualitySupervision.js";
