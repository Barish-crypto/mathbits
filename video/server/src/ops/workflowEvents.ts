/**
 * M18 workflow_events writers — persistent ops trace (incl. emergency_stop).
 */
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";

export type WorkflowEventType =
  | "stage_started"
  | "stage_completed"
  | "stage_failed"
  | "repair_requested"
  | "approval_required"
  | "approved"
  | "rejected"
  | "budget_exceeded"
  | "emergency_stop"
  | "global_pause"
  | "global_resume"
  | "heal_action"
  | "stall_detected"
  | "checkpoint_saved"
  | "maintenance";

export interface WorkflowEventInput {
  workflowId: string;
  eventType: WorkflowEventType;
  stage?: string | null;
  payload?: Record<string, unknown>;
  correlationId?: string | null;
  db?: DatabaseSync;
}

export interface WorkflowEventRow {
  id: string;
  workflowId: string;
  eventType: string;
  stage: string | null;
  payload: Record<string, unknown> | null;
  correlationId: string | null;
  createdAt: string;
}

function resolveDb(db?: DatabaseSync): DatabaseSync {
  return db ?? getDb();
}

/** Synthetic workflow id for process-level ops events (pause/stop/maintenance). */
export const OPS_SYSTEM_WORKFLOW_ID = "ops-system";

export function ensureOpsSystemWorkflow(db?: DatabaseSync): void {
  const d = resolveDb(db);
  // Parent rows first when FK is on (users → video_jobs → workflows).
  d.exec(`
    INSERT OR IGNORE INTO users (id, email, role)
    VALUES ('system', 'ops-system@local', 'owner')
  `);
  d.exec(`
    INSERT OR IGNORE INTO video_jobs (id, user_id, topic, status, mode, language)
    VALUES ('job-ops-system', 'system', 'ops-system', 'completed', 'faceless', 'en')
  `);
  d.exec(`
    INSERT OR IGNORE INTO workflows (id, video_job_id, current_stage, state_json)
    VALUES ('${OPS_SYSTEM_WORKFLOW_ID}', 'job-ops-system', 'ops', '{"completedStages":[],"data":{"system":true}}')
  `);
}

export function recordWorkflowEvent(input: WorkflowEventInput): string {
  const d = resolveDb(input.db);
  ensureOpsSystemWorkflow(d);
  const id = randomUUID();
  const workflowId = input.workflowId || OPS_SYSTEM_WORKFLOW_ID;
  d.prepare(
    `INSERT INTO workflow_events (id, workflow_id, event_type, stage, payload_json, correlation_id)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    workflowId,
    input.eventType,
    input.stage ?? null,
    input.payload ? JSON.stringify(input.payload) : null,
    input.correlationId ?? null
  );
  return id;
}

export function listWorkflowEvents(
  workflowId: string,
  opts?: { limit?: number; db?: DatabaseSync }
): WorkflowEventRow[] {
  const d = resolveDb(opts?.db);
  const limit = Math.min(Math.max(opts?.limit ?? 50, 1), 200);
  const rows = d
    .prepare(
      `SELECT id, workflow_id, event_type, stage, payload_json, correlation_id, created_at
       FROM workflow_events WHERE workflow_id = ?
       ORDER BY created_at DESC LIMIT ?`
    )
    .all(workflowId, limit) as Array<{
    id: string;
    workflow_id: string;
    event_type: string;
    stage: string | null;
    payload_json: string | null;
    correlation_id: string | null;
    created_at: string;
  }>;
  return rows.map((r) => {
    let payload: Record<string, unknown> | null = null;
    if (r.payload_json) {
      try {
        payload = JSON.parse(r.payload_json) as Record<string, unknown>;
      } catch {
        payload = { raw: r.payload_json };
      }
    }
    return {
      id: r.id,
      workflowId: r.workflow_id,
      eventType: r.event_type,
      stage: r.stage,
      payload,
      correlationId: r.correlation_id,
      createdAt: r.created_at,
    };
  });
}
