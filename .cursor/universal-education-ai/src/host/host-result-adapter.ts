import crypto from "node:crypto";
import type { IngestedTaskResult } from "../bridge/bridge-types.js";
import { createExecutionReceipt } from "../bridge/execution-receipt.js";
import { ingestTaskResult } from "../bridge/result-ingestion.js";
import type { OrchestratorArtifact } from "../orchestrator/types.js";
import type { HostTaskRecord } from "./host-types.js";

export interface HostRawAgentPayload {
  execution_id: string;
  task_id: string;
  skill_id?: string;
  agent_identifier: string;
  status: "COMPLETED" | "PARTIAL" | "FAILED";
  summary: string;
  outputs?: Record<string, unknown>;
  artifacts?: Array<{
    artifact_type: string;
    filename_or_reference: string;
    description: string;
    content: unknown;
  }>;
  evidence?: string[];
  errors?: string[];
}

/**
 * Parse Agent text response → JSON payload.
 * Does not invent completion if JSON missing.
 */
export function parseHostAgentResponse(text: string): HostRawAgentPayload | null {
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fence ? fence[1].trim() : text.trim();
  // Try object slice
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as HostRawAgentPayload;
  } catch {
    return null;
  }
}

/**
 * Convert host Agent payload + confirmation into validated IngestedTaskResult.
 * execution_mode = host_mediated; real only with host confirmation.
 */
export function adaptHostAgentResult(opts: {
  record: HostTaskRecord;
  payload: HostRawAgentPayload;
  host_run_id: string;
  host_confirmation: string;
  host_identifier?: string;
}): IngestedTaskResult {
  const { record, payload } = opts;
  const arts: OrchestratorArtifact[] = (payload.artifacts || []).map((a, i) => ({
    artifact_id: `art-${record.task_id}-${i}-${crypto.randomBytes(2).toString("hex")}`,
    task_id: record.task_id,
    artifact_type: (a.artifact_type as OrchestratorArtifact["artifact_type"]) || "other",
    filename_or_reference: a.filename_or_reference || `out-${i}.json`,
    description: a.description || "",
    content_reference: `host://${opts.host_run_id}/${i}`,
    content: a.content as string | Record<string, unknown>,
    created_at: new Date().toISOString(),
    validation_status: "UNVERIFIED",
    source_agent: payload.agent_identifier,
    source_skill: record.envelope.skill_id,
    dependencies: record.envelope.dependencies.slice(),
    version: 1,
  }));

  const raw: IngestedTaskResult = {
    execution_id: record.execution_id,
    task_id: record.task_id,
    agent_identifier: payload.agent_identifier,
    execution_mode: "host_mediated",
    status: payload.status,
    started_at: record.running_at || record.submitted_at || new Date().toISOString(),
    completed_at: new Date().toISOString(),
    summary: payload.summary || "",
    outputs: payload.outputs || null,
    artifacts: arts,
    evidence: payload.evidence || [],
    errors: payload.errors || [],
    execution_receipt: createExecutionReceipt({
      execution_id: record.execution_id,
      task_id: record.task_id,
      host_identifier: opts.host_identifier || "cursor-chat-task",
      host_run_id: opts.host_run_id,
      execution_mode: "host_mediated",
      host_confirmation: opts.host_confirmation,
      notes: ["Host-mediated Cursor Task result"],
    }),
    skill_id_reported: payload.skill_id || record.envelope.skill_id,
  };

  return ingestTaskResult({
    envelope: record.envelope,
    result: raw,
    requireReceiptForReal: true,
  });
}
