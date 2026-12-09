"use client";

import React, { useCallback, useEffect, useState } from "react";
import { parseFetchJson } from "../lib/parseFetchJson";

interface WorkflowTemplateSummary {
  template_id: string;
  name: string;
  category: string;
  domain_id: string | null;
  capability_status: string;
  workflow_version: string;
  required_nodes: string[];
}

interface NodeExecutionView {
  node_id: string;
  node_type: string;
  execution_mode_used: string;
  status: string;
  current_attempt: number;
  duration_ms: number;
  output_artifact_ids: string[];
  output_summary: Record<string, unknown> | null;
  error_category: string | null;
  error_message: string | null;
  child_execution_id: string | null;
  skipped_reason: string | null;
  attempts: Array<{
    attempt_number: number;
    status: string;
    duration_ms: number;
    error_category: string | null;
    error_message: string | null;
    retry_decision: string;
  }>;
}

interface WorkflowExecutionView {
  execution_id: string;
  job_id: string;
  workflow_id: string;
  workflow_version: string;
  status: string;
  effective_execution_mode: string;
  max_concurrency: number;
  parallel_waves: string[][];
  topological_order: string[];
  node_states: Record<string, NodeExecutionView>;
  artifact_ids: string[];
  duration_ms: number;
  error_category: string | null;
  error_message: string | null;
  created_at: string;
}

interface WorkflowEventView {
  event_id: string;
  timestamp: string;
  node_id: string | null;
  event_type: string;
  detail: string;
}

interface ValidationView {
  valid: boolean;
  workflow_id: string;
  workflow_version: string;
  parallel_waves: string[][];
  diagnostics: Array<{
    severity: string;
    error_code: string;
    node_id: string | null;
    explanation: string;
  }>;
}

function badgeClass(status: string): string {
  switch (status) {
    case "COMPLETED":
    case "SUCCEEDED":
      return "border-emerald-500/50 bg-emerald-950/60 text-emerald-200";
    case "RUNNING":
    case "READY":
    case "RETRYING":
      return "border-cyan-500/50 bg-cyan-950/60 text-cyan-200";
    case "WAITING":
    case "PAUSED":
    case "PARTIAL":
      return "border-amber-500/50 bg-amber-950/60 text-amber-200";
    case "FAILED":
    case "BLOCKED":
    case "CANCELLED":
      return "border-rose-500/50 bg-rose-950/60 text-rose-200";
    default:
      return "border-slate-600 bg-slate-900 text-slate-300";
  }
}

export default function M62WorkflowPanel() {
  const [templates, setTemplates] = useState<WorkflowTemplateSummary[]>([]);
  const [executions, setExecutions] = useState<WorkflowExecutionView[]>([]);
  const [selectedExecId, setSelectedExecId] = useState<string>("");
  const [selectedDetail, setSelectedDetail] = useState<{
    execution: WorkflowExecutionView;
    events: WorkflowEventView[];
  } | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string>("");
  const [templateId, setTemplateId] = useState<string>("wf-tpl-mathematics-v1");
  const [topic, setTopic] = useState<string>("Mathematics — Fourier series");
  const [runMediaRender, setRunMediaRender] = useState<boolean>(false);
  const [validationResult, setValidationResult] = useState<ValidationView | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [notice, setNotice] = useState<string>("");

  const loadList = useCallback(async () => {
    try {
      const [tplRes, execRes] = await Promise.all([
        fetch("/api/m6/workflows/templates"),
        fetch("/api/m6/workflows/executions"),
      ]);
      const tplJson = await parseFetchJson<{ templates?: WorkflowTemplateSummary[] }>(tplRes);
      const execJson = await parseFetchJson<{ executions?: WorkflowExecutionView[] }>(execRes);
      if (tplJson.ok && tplJson.data.templates) setTemplates(tplJson.data.templates);
      if (execJson.ok && execJson.data.executions) {
        setExecutions(execJson.data.executions);
        if (!selectedExecId && execJson.data.executions.length > 0) {
          setSelectedExecId(execJson.data.executions[0]!.execution_id);
        }
      }
    } catch {
      // Keep error state non-fatal; real backend data only
    }
  }, [selectedExecId]);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) return;
    try {
      const res = await fetch(`/api/m6/workflows/executions/${encodeURIComponent(id)}`);
      const json = await parseFetchJson<{ execution?: WorkflowExecutionView; events?: WorkflowEventView[] }>(res);
      if (json.ok && json.data.execution) {
        setSelectedDetail({ execution: json.data.execution, events: json.data.events ?? [] });
      }
    } catch {
      setSelectedDetail(null);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedExecId) void loadDetail(selectedExecId);
  }, [selectedExecId, loadDetail]);

  async function handleValidate() {
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch("/api/m6/workflows/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId }),
      });
      const json = await parseFetchJson<ValidationView>(res);
      setValidationResult(json.data);
      setNotice(json.data.valid ? `DAG valid (${json.data.parallel_waves.length} waves)` : "DAG validation failed");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Validation failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleStart() {
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch("/api/m6/workflows/executions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId, topic, runMediaRender }),
      });
      const json = await parseFetchJson<{ execution?: WorkflowExecutionView; error?: string }>(res);
      if (json.data.execution) {
        setSelectedExecId(json.data.execution.execution_id);
        setNotice(`Workflow ${json.data.execution.execution_id} → ${json.data.execution.status}`);
        await loadList();
        await loadDetail(json.data.execution.execution_id);
      } else {
        setNotice(json.data.error ?? "Failed to start workflow");
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Start failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleAction(action: "pause" | "resume" | "cancel" | "retry_node", nodeId?: string) {
    if (!selectedExecId) return;
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch(`/api/m6/workflows/executions/${encodeURIComponent(selectedExecId)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, nodeId }),
      });
      const json = await parseFetchJson<{ execution?: WorkflowExecutionView; error?: string }>(res);
      setNotice(json.ok ? `Action ${action} → ${json.data.execution?.status ?? "ok"}` : (json.data.error ?? "Action failed"));
      await loadList();
      await loadDetail(selectedExecId);
    } finally {
      setBusy(false);
    }
  }

  const exec = selectedDetail?.execution ?? null;
  const inspectedNode = exec && selectedNodeId ? exec.node_states[selectedNodeId] ?? null : null;

  return (
    <section className="mt-6 rounded-xl border border-cyan-500/40 bg-slate-900/95 p-5 text-xs text-slate-200">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-cyan-200">M6.2 Universal Workflow Engine</h2>
          <p className="text-slate-400">
            Persistent DAG execution, bounded parallel waves, safe typed conditions, subworkflows, checkpoints &amp; race-safe controls.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadList()}
          className="rounded border border-slate-600 px-3 py-1 text-slate-200 hover:bg-slate-800"
        >
          Refresh Workflows
        </button>
      </div>

      {/* Start & Validate Controls */}
      <div className="mb-4 grid gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-3 md:grid-cols-4">
        <select
          aria-label="Workflow Template"
          value={templateId}
          onChange={(e) => setTemplateId(e.target.value)}
          className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-100"
        >
          {templates.map((t) => (
            <option key={t.template_id} value={t.template_id}>
              {t.name} (v{t.workflow_version} · {t.capability_status})
            </option>
          ))}
        </select>
        <input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Topic (e.g., Mathematics — Fourier series)"
          className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-100"
        />
        <label className="flex items-center gap-2 text-slate-300">
          <input
            type="checkbox"
            checked={runMediaRender}
            onChange={(e) => setRunMediaRender(e.target.checked)}
          />
          Render full MP4 (CPU)
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleValidate()}
            className="rounded border border-cyan-500/60 px-3 py-1.5 text-cyan-200 hover:bg-cyan-950/50 disabled:opacity-50"
          >
            Validate DAG
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleStart()}
            className="rounded bg-cyan-600 px-3 py-1.5 font-medium text-white hover:bg-cyan-500 disabled:opacity-50"
          >
            Start Workflow
          </button>
        </div>
      </div>

      {notice && <div className="mb-3 rounded border border-cyan-700/50 bg-cyan-950/40 px-3 py-1.5 text-cyan-100">{notice}</div>}

      {validationResult && (
        <div className="mb-4 rounded border border-slate-700 bg-slate-950 p-3">
          <div className="font-semibold text-cyan-200">
            DAG Validation: {validationResult.valid ? "VALID" : "INVALID"} ({validationResult.workflow_id} v{validationResult.workflow_version})
          </div>
          <div className="mt-1 text-slate-400">
            Parallel waves: {validationResult.parallel_waves.map((w, i) => `W${i + 1}[${w.join(" ∥ ")}]`).join(" → ")}
          </div>
        </div>
      )}

      {/* Executions List + Graph Inspector */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <h3 className="mb-2 text-sm font-semibold text-cyan-200">Workflow History ({executions.length})</h3>
          <div className="max-h-80 space-y-1.5 overflow-y-auto">
            {executions.length === 0 && <div className="text-slate-500">No persisted workflow executions yet.</div>}
            {executions.map((ex) => (
              <button
                key={ex.execution_id}
                type="button"
                onClick={() => {
                  setSelectedExecId(ex.execution_id);
                  setSelectedNodeId("");
                }}
                className={`w-full rounded border px-2 py-1.5 text-left ${
                  ex.execution_id === selectedExecId
                    ? "border-cyan-500 bg-cyan-950/30"
                    : "border-slate-800 bg-slate-900 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-[11px]">{ex.execution_id}</span>
                  <span className={`rounded border px-1.5 py-0.5 text-[10px] ${badgeClass(ex.status)}`}>{ex.status}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {ex.workflow_id} v{ex.workflow_version} · {ex.effective_execution_mode} · {ex.duration_ms}ms
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 lg:col-span-2">
          {exec ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <div>
                  <div className="font-mono text-sm text-cyan-100">{exec.execution_id}</div>
                  <div className="text-slate-400">
                    Job: {exec.job_id} · Mode: {exec.effective_execution_mode} (max={exec.max_concurrency}) · Artifacts: {exec.artifact_ids.length}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => void handleAction("pause")} className="rounded border border-amber-600/60 px-2 py-1 text-amber-200 hover:bg-amber-950/40">Pause</button>
                  <button type="button" onClick={() => void handleAction("resume")} className="rounded border border-emerald-600/60 px-2 py-1 text-emerald-200 hover:bg-emerald-950/40">Resume</button>
                  <button type="button" onClick={() => void handleAction("cancel")} className="rounded border border-rose-600/60 px-2 py-1 text-rose-200 hover:bg-rose-950/40">Cancel</button>
                </div>
              </div>

              {/* Wave-by-wave Real Workflow Graph */}
              <div>
                <h4 className="mb-1.5 font-semibold text-cyan-200">Workflow Graph &amp; Node States</h4>
                <div className="space-y-2">
                  {exec.parallel_waves.map((wave, wIdx) => (
                    <div key={wIdx} className="rounded border border-slate-800 bg-slate-900/70 p-2">
                      <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-400">
                        Wave {wIdx + 1} {wave.length > 1 ? "(Parallel Bounded)" : "(Sequential)"}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {wave.map((nid) => {
                          const ns = exec.node_states[nid];
                          if (!ns) return null;
                          return (
                            <button
                              key={nid}
                              type="button"
                              onClick={() => setSelectedNodeId(nid)}
                              className={`rounded border px-2.5 py-1.5 text-left ${badgeClass(ns.status)} ${
                                selectedNodeId === nid ? "ring-2 ring-cyan-400" : ""
                              }`}
                            >
                              <div className="font-mono font-semibold">{nid}</div>
                              <div className="text-[10px] opacity-90">
                                {ns.status} · {ns.node_type} · att={ns.current_attempt} · {ns.duration_ms}ms
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Inspected Node Output + Retry Control */}
              {inspectedNode && (
                <div className="rounded border border-cyan-700/40 bg-slate-900 p-3">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-mono font-semibold text-cyan-200">
                      Inspect Node: {inspectedNode.node_id} ({inspectedNode.status})
                    </span>
                    {inspectedNode.status === "FAILED" && (
                      <button
                        type="button"
                        onClick={() => void handleAction("retry_node", inspectedNode.node_id)}
                        className="rounded border border-amber-500 px-2 py-0.5 text-amber-200 hover:bg-amber-950/50"
                      >
                        Retry Eligible Node
                      </button>
                    )}
                  </div>
                  <div className="text-slate-400">
                    Mode: {inspectedNode.execution_mode_used} · Attempts: {inspectedNode.attempts.length} · Output Artifacts: {inspectedNode.output_artifact_ids.join(", ") || "none"}
                  </div>
                  {inspectedNode.error_message && (
                    <div className="mt-1 text-rose-300">
                      Error ({inspectedNode.error_category}): {inspectedNode.error_message}
                    </div>
                  )}
                  <pre className="mt-2 max-h-40 overflow-auto rounded bg-slate-950 p-2 font-mono text-[11px] text-slate-300">
                    {JSON.stringify(inspectedNode.output_summary ?? { skipped_reason: inspectedNode.skipped_reason }, null, 2)}
                  </pre>
                </div>
              )}

              {/* Workflow Event History */}
              <div>
                <h4 className="mb-1 font-semibold text-cyan-200">
                  Persisted Event History ({selectedDetail?.events.length ?? 0})
                </h4>
                <div className="max-h-36 space-y-1 overflow-y-auto rounded border border-slate-800 bg-slate-950 p-2 font-mono text-[11px]">
                  {(selectedDetail?.events ?? []).slice(-15).map((ev) => (
                    <div key={ev.event_id} className="text-slate-300">
                      <span className="text-slate-500">{ev.timestamp.slice(11, 19)}</span> [{ev.event_type}]{" "}
                      {ev.node_id ? `(${ev.node_id}) ` : ""}
                      {ev.detail}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 text-slate-400">Select a workflow execution or start a new one above.</div>
          )}
        </div>
      </div>
    </section>
  );
}
