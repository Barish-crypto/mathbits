import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type {
  BridgeExecutionMode,
  BridgeHostCapabilities,
  BridgeTaskRecord,
  BridgeTaskStatus,
  ExecutionBridge,
  HostExecutor,
  IngestedTaskResult,
  ObservabilityRecord,
  SubmitTaskRequest,
  SubmitTaskResponse,
  TaskEnvelope,
} from "./bridge-types.js";
import { requestCancellation } from "./cancellation.js";
import { classifyRealVsMock, createExecutionReceipt } from "./execution-receipt.js";
import { concurrencyStateFromCaps } from "./host-capability.js";
import { HostRegistry } from "./host-registry.js";
import { IngestionError, ingestTaskResult } from "./result-ingestion.js";

export interface ExecutionBridgeOptions {
  registry?: HostRegistry;
  manualDir?: string;
  hostExecutor?: HostExecutor;
  allowMock?: boolean;
  defaultModePreference?: BridgeExecutionMode[];
}

export class DefaultExecutionBridge implements ExecutionBridge {
  private registry: HostRegistry;
  private records = new Map<string, BridgeTaskRecord>();
  private byIdempotency = new Map<string, string>();
  private ingestedArtifacts = new Set<string>();
  private activeHostRuns = new Set<string>();
  private observability: ObservabilityRecord[] = [];
  private manualDir: string;
  private disposed = false;
  private allowMock: boolean;
  private defaultModePreference: BridgeExecutionMode[];

  constructor(opts: ExecutionBridgeOptions = {}) {
    this.registry = opts.registry || new HostRegistry();
    if (opts.hostExecutor) {
      this.registry.registerInjected(opts.hostExecutor);
    }
    this.manualDir =
      opts.manualDir ||
      path.join(process.cwd(), "data", "bridge", "manual");
    this.allowMock = opts.allowMock === true;
    this.defaultModePreference = opts.defaultModePreference || [
      "real_injected",
      "manual_host",
      "sequential",
    ];
  }

  getCapabilities(): BridgeHostCapabilities {
    const injected = this.registry.get("injected");
    if (injected?.executor) return injected.capabilities;
    return this.registry.get("native_unavailable")!.capabilities;
  }

  getConcurrencyState() {
    return concurrencyStateFromCaps(this.getCapabilities(), this.activeHostRuns.size);
  }

  getObservability(): ObservabilityRecord[] {
    return this.observability.slice();
  }

  getRecord(task_id: string): BridgeTaskRecord | undefined {
    return this.records.get(task_id);
  }

  async submitTask(req: SubmitTaskRequest): Promise<SubmitTaskResponse> {
    this.assertOpen();
    const envelope = req.envelope;
    const idem = envelope.execution_policy.idempotency_key;

    // Duplicate / idempotency
    const existingId = this.byIdempotency.get(idem);
    if (existingId) {
      const existing = this.records.get(existingId)!;
      return {
        task_id: existing.envelope.task_id,
        execution_id: existing.envelope.execution_id,
        host_run_id: existing.host_run_id,
        status: existing.status,
        execution_mode: existing.execution_mode,
        submitted_at: existing.submitted_at || existing.queued_at,
        error: "Idempotent replay — duplicate submission prevented",
      };
    }
    if (this.records.has(envelope.task_id)) {
      return {
        task_id: envelope.task_id,
        execution_id: envelope.execution_id,
        host_run_id: this.records.get(envelope.task_id)!.host_run_id,
        status: this.records.get(envelope.task_id)!.status,
        execution_mode: this.records.get(envelope.task_id)!.execution_mode,
        submitted_at: new Date().toISOString(),
        error: "Duplicate task_id submission prevented",
      };
    }

    // Bridge defaultModePreference wins when explicitly configured (tests / host policy).
    // Envelope preference is used only when bridge still has the stock default.
    const stockDefault =
      this.defaultModePreference.length === 3 &&
      this.defaultModePreference[0] === "real_injected" &&
      this.defaultModePreference[1] === "manual_host" &&
      this.defaultModePreference[2] === "sequential";
    const preference = stockDefault
      ? envelope.execution_policy.mode_preference.length > 0
        ? envelope.execution_policy.mode_preference
        : this.defaultModePreference
      : this.defaultModePreference;

    const adapter = this.registry.selectPreferred(preference, {
      allowMock: this.allowMock,
    });

    const caps = adapter.capabilities;
    const cstate = concurrencyStateFromCaps(caps, this.activeHostRuns.size);
    // Parallel NOT_SUPPORTED must not block single-task launch — only SATURATED blocks.
    if (adapter.execution_mode === "real_injected" && cstate === "SATURATED") {
      if (envelope.execution_policy.allow_sequential_fallback) {
        return this.submitViaSequential(envelope);
      }
      return {
        task_id: envelope.task_id,
        execution_id: envelope.execution_id,
        host_run_id: null,
        status: "FAILED",
        execution_mode: adapter.execution_mode,
        submitted_at: new Date().toISOString(),
        error: `Concurrency ${cstate} — cannot submit`,
      };
    }

    const queued_at = new Date().toISOString();
    const record: BridgeTaskRecord = {
      envelope,
      host_run_id: null,
      status: "QUEUED",
      execution_mode: adapter.execution_mode,
      queued_at,
      retries: 0,
      errors: [],
      cancel_requested: false,
    };
    this.records.set(envelope.task_id, record);
    this.byIdempotency.set(idem, envelope.task_id);

    if (adapter.kind === "injected" && adapter.executor) {
      return this.submitInjected(record, adapter.executor);
    }
    if (adapter.kind === "manual") {
      return this.submitManual(record);
    }
    if (adapter.kind === "mock" && this.allowMock) {
      record.execution_mode = "mock";
      record.status = "SUBMITTED";
      record.submitted_at = new Date().toISOString();
      return {
        task_id: envelope.task_id,
        execution_id: envelope.execution_id,
        host_run_id: `mock-${envelope.task_id}`,
        status: "SUBMITTED",
        execution_mode: "mock",
        submitted_at: record.submitted_at,
      };
    }
    return this.submitViaSequential(envelope, record);
  }

  private async submitInjected(
    record: BridgeTaskRecord,
    executor: HostExecutor
  ): Promise<SubmitTaskResponse> {
    const timeout = record.envelope.timeout_policy.submission_ms;
    record.status = "SUBMITTED";
    record.submitted_at = new Date().toISOString();
    record.execution_mode = "real_injected";

    try {
      const submitted = await withTimeout(
        executor.submit(record.envelope),
        timeout,
        "Submission timeout"
      );
      record.host_run_id = submitted.host_run_id;
      record.started_at = submitted.started_at || record.submitted_at;
      record.status = "RUNNING";
      this.activeHostRuns.add(submitted.host_run_id);
      return {
        task_id: record.envelope.task_id,
        execution_id: record.envelope.execution_id,
        host_run_id: submitted.host_run_id,
        status: "RUNNING",
        execution_mode: "real_injected",
        submitted_at: record.submitted_at!,
      };
    } catch (e) {
      record.status = "TIMED_OUT";
      record.errors.push((e as Error).message);
      record.failure_class = /timeout/i.test((e as Error).message)
        ? "agent_timeout"
        : "agent_failure";
      return {
        task_id: record.envelope.task_id,
        execution_id: record.envelope.execution_id,
        host_run_id: null,
        status: record.status,
        execution_mode: "real_injected",
        submitted_at: record.submitted_at!,
        error: (e as Error).message,
      };
    }
  }

  private submitManual(record: BridgeTaskRecord): SubmitTaskResponse {
    fs.mkdirSync(this.manualDir, { recursive: true });
    const envelope_path = path.join(
      this.manualDir,
      `${record.envelope.execution_id}__${record.envelope.task_id}.envelope.json`
    );
    const result_path = path.join(
      this.manualDir,
      `${record.envelope.execution_id}__${record.envelope.task_id}.result.json`
    );
    fs.writeFileSync(envelope_path, JSON.stringify(record.envelope, null, 2), "utf8");

    record.status = "WAITING_HOST";
    record.submitted_at = new Date().toISOString();
    record.execution_mode = "manual_host";
    record.host_run_id = `manual:${record.envelope.task_id}`;

    return {
      task_id: record.envelope.task_id,
      execution_id: record.envelope.execution_id,
      host_run_id: record.host_run_id,
      status: "WAITING_HOST",
      execution_mode: "manual_host",
      submitted_at: record.submitted_at,
      waiting_for_host: true,
      host_action: {
        action: "LAUNCH_CURSOR_TASK",
        label: "Manual / chat-agent Cursor Task launch required",
        envelope_path,
        result_path,
        autonomous: false,
        instructions: [
          "Open the envelope JSON and launch a Cursor Task with its skill_instructions + objective",
          `Write IngestedTaskResult JSON to: ${result_path}`,
          "Do not mark autonomous — this is manual_host mode",
          "Include execution_receipt only if host provides confirmation; real_host_execution must stay false for manual_host",
        ],
      },
    };
  }

  private submitViaSequential(
    envelope: TaskEnvelope,
    existing?: BridgeTaskRecord
  ): SubmitTaskResponse {
    const record =
      existing ||
      ({
        envelope,
        host_run_id: `seq:${envelope.task_id}`,
        status: "SUBMITTED" as BridgeTaskStatus,
        execution_mode: "sequential" as BridgeExecutionMode,
        queued_at: new Date().toISOString(),
        retries: 0,
        errors: [],
        cancel_requested: false,
      } satisfies BridgeTaskRecord);

    record.execution_mode = "sequential";
    record.status = "SUBMITTED";
    record.submitted_at = new Date().toISOString();
    record.host_run_id = `seq:${envelope.task_id}`;
    this.records.set(envelope.task_id, record);
    this.byIdempotency.set(envelope.execution_policy.idempotency_key, envelope.task_id);

    return {
      task_id: envelope.task_id,
      execution_id: envelope.execution_id,
      host_run_id: record.host_run_id,
      status: "SUBMITTED",
      execution_mode: "sequential",
      submitted_at: record.submitted_at,
    };
  }

  getTaskStatus(task_id: string): BridgeTaskStatus {
    const r = this.records.get(task_id);
    return r?.status || "UNKNOWN";
  }

  async collectTaskResult(task_id: string): Promise<IngestedTaskResult> {
    this.assertOpen();
    const record = this.records.get(task_id);
    if (!record) {
      throw new IngestionError(`Unknown task_id ${task_id}`, "TASK_MISMATCH");
    }

    if (record.result) return record.result;

    // Manual: try load result file
    if (record.execution_mode === "manual_host") {
      const result_path = path.join(
        this.manualDir,
        `${record.envelope.execution_id}__${record.envelope.task_id}.result.json`
      );
      if (!fs.existsSync(result_path)) {
        throw new IngestionError(
          `Manual result not yet available at ${result_path}`,
          "MISSING_ARTIFACT"
        );
      }
      const raw = JSON.parse(fs.readFileSync(result_path, "utf8")) as IngestedTaskResult;
      return this.finalizeResult(record, raw);
    }

    const injected = this.registry.get("injected");
    if (record.execution_mode === "real_injected" && injected?.executor && record.host_run_id) {
      const timeout = record.envelope.timeout_policy.result_collection_ms;
      try {
        const raw = await withTimeout(
          injected.executor.collect(record.host_run_id),
          timeout,
          "Result collection timeout"
        );
        return this.finalizeResult(record, raw);
      } catch (e) {
        record.status = "TIMED_OUT";
        record.errors.push((e as Error).message);
        throw e;
      } finally {
        this.activeHostRuns.delete(record.host_run_id);
      }
    }

    if (record.execution_mode === "sequential") {
      // Honest sequential skill_ack-style result (not specialist)
      const artId = `art-seq-${task_id}`;
      const raw: IngestedTaskResult = {
        execution_id: record.envelope.execution_id,
        task_id,
        agent_identifier: "sequential-bridge",
        execution_mode: "sequential",
        status: "COMPLETED",
        started_at: record.started_at || record.submitted_at || record.queued_at,
        completed_at: new Date().toISOString(),
        summary: "Sequential bridge acknowledgment — skill instructions were packaged",
        outputs: {
          skill_id: record.envelope.skill_id,
          skill_version_hash: record.envelope.skill_version_hash,
          note: "Not specialist domain output",
        },
        artifacts: [
          {
            artifact_id: artId,
            task_id,
            artifact_type: "skill_ack",
            filename_or_reference: `${record.envelope.skill_id}-bridge-ack.json`,
            description: "Bridge sequential ack",
            content_reference: `bridge://sequential/${task_id}`,
            content: { skill_id: record.envelope.skill_id },
            created_at: new Date().toISOString(),
            validation_status: "PASSED",
            source_agent: "sequential-bridge",
            source_skill: record.envelope.skill_id,
            dependencies: [],
            version: 1,
          },
        ],
        evidence: [
          `Envelope skill_version_hash=${record.envelope.skill_version_hash}`,
          `skill_instructions_bytes=${Buffer.byteLength(record.envelope.skill_instructions)}`,
        ],
        errors: [],
        execution_receipt: createExecutionReceipt({
          execution_id: record.envelope.execution_id,
          task_id,
          host_identifier: "sequential-bridge",
          host_run_id: record.host_run_id || `seq:${task_id}`,
          execution_mode: "sequential",
          host_confirmation: "nonreal:sequential",
        }),
        skill_id_reported: record.envelope.skill_id,
      };
      return this.finalizeResult(record, raw);
    }

    throw new IngestionError(
      `No collect path for mode ${record.execution_mode}`,
      "MISSING_ARTIFACT"
    );
  }

  /** Inject a result (tests / manual host completion). */
  async acceptExternalResult(task_id: string, raw: IngestedTaskResult): Promise<IngestedTaskResult> {
    const record = this.records.get(task_id);
    if (!record) throw new IngestionError(`Unknown task_id ${task_id}`, "TASK_MISMATCH");
    return this.finalizeResult(record, raw);
  }

  private finalizeResult(
    record: BridgeTaskRecord,
    raw: IngestedTaskResult
  ): IngestedTaskResult {
    const ingested = ingestTaskResult({
      envelope: record.envelope,
      result: raw,
      knownArtifactIds: this.ingestedArtifacts,
    });

    record.result = ingested;
    record.receipt = ingested.execution_receipt || undefined;
    record.status = ingested.status;
    record.completed_at = ingested.completed_at;
    record.started_at = ingested.started_at || record.started_at;
    if (record.host_run_id) this.activeHostRuns.delete(record.host_run_id);

    this.observability.push(this.toObservability(record, ingested));
    return ingested;
  }

  async cancelTask(task_id: string) {
    this.assertOpen();
    const record = this.records.get(task_id);
    if (!record) {
      return { ok: false, reason: "Unknown task", cancellation_supported: false };
    }
    const caps = this.getCapabilities();
    const injected = this.registry.get("injected");
    const outcome = await requestCancellation({
      record,
      caps,
      hostCancel: injected?.executor?.cancel
        ? (id) => injected.executor!.cancel!(id)
        : undefined,
    });
    return {
      ok: outcome.ok,
      reason: outcome.reason,
      cancellation_supported: outcome.cancellation_supported,
    };
  }

  dispose(): void {
    this.disposed = true;
    this.activeHostRuns.clear();
  }

  private assertOpen(): void {
    if (this.disposed) throw new Error("ExecutionBridge disposed");
  }

  private toObservability(
    record: BridgeTaskRecord,
    result: IngestedTaskResult
  ): ObservabilityRecord {
    const queued = Date.parse(record.queued_at);
    const submitted = record.submitted_at ? Date.parse(record.submitted_at) : undefined;
    const started = result.started_at ? Date.parse(result.started_at) : undefined;
    const completed = result.completed_at ? Date.parse(result.completed_at) : undefined;
    return {
      execution_id: record.envelope.execution_id,
      task_id: record.envelope.task_id,
      host: this.getCapabilities().hostIdentifier,
      agent: result.agent_identifier,
      skill: record.envelope.skill_id,
      execution_mode: result.execution_mode,
      queued_at: record.queued_at,
      submitted_at: record.submitted_at,
      started_at: result.started_at,
      completed_at: result.completed_at,
      queue_duration_ms:
        submitted != null && !Number.isNaN(queued) ? submitted - queued : undefined,
      execution_duration_ms:
        started != null && completed != null ? completed - started : undefined,
      retries: record.retries,
      result_status: result.status,
      artifact_count: result.artifacts.length,
      error_classification: record.failure_class,
      real_vs_mock: classifyRealVsMock(
        result.execution_mode,
        result.execution_receipt,
        result.status === "FAILED" || result.status === "TIMED_OUT"
      ),
    };
  }
}

function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(message)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

export function createExecutionBridge(opts?: ExecutionBridgeOptions): DefaultExecutionBridge {
  return new DefaultExecutionBridge(opts);
}

export function newHostRunId(prefix = "run"): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}
