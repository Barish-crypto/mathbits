"use client";

import React, { useEffect, useState } from "react";
import { parseFetchJson } from "../lib/parseFetchJson";

type M66Overview = {
  observability: {
    captured_at: string;
    counts: {
      total_submitted: number;
      queued: number;
      scheduled: number;
      dispatched: number;
      actually_running: number;
      waiting_for_resource: number;
      paused: number;
      completed: number;
      failed: number;
      partial: number;
      cancelled: number;
      active_workflows: number;
      active_nodes: number;
    };
    worker_utilization: Record<string, { active: number; limit: number }>;
    timing: { avg_queue_wait_ms: number; avg_execution_duration_ms: number; total_retries: number };
    failure_categories: Record<string, number>;
    host: { cpu_cores: number; total_ram_mb: number; free_ram_mb: number; gpu_available: boolean; gpu_note: string };
  };
  jobs: Array<{
    job_id: string;
    batch_id: string | null;
    topic: string;
    priority: string;
    execution_state: string;
    current_attempt: number;
    retry_count: number;
    queue_wait_ms: number;
    execution_duration_ms: number;
    last_error: string | null;
    last_failure_category: string | null;
  }>;
  batches: Array<{
    batch_id: string;
    name: string;
    scheduling_policy: string;
    concurrency_limit: number;
    failure_policy: string;
    batch_status: string;
    total_requested: number;
    accepted_count: number;
    deduplicated_count: number;
    rejected_count: number;
  }>;
  schedulerDecisions: Array<{
    decision_id: string;
    job_id: string;
    policy: string;
    outcome: string;
    effective_score: number;
    explanation: string;
    decided_at: string;
  }>;
  failures: Array<{
    event_id: string;
    job_id: string;
    category: string;
    message: string;
    session_action: string;
    recorded_at: string;
  }>;
};

export default function M66MultiJobPanel() {
  const [data, setData] = useState<M66Overview | null>(null);
  const [batchTopics, setBatchTopics] = useState("Mathematics — Fourier series\nBiology — Photosynthesis");
  const [policy, setPolicy] = useState<"FAIR_SHARE" | "PRIORITY" | "FIFO" | "RESOURCE_AWARE" | "DEADLINE_AWARE">("FAIR_SHARE");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    try {
      const res = await fetch("/api/m6/multijob/overview");
      const json = await parseFetchJson<M66Overview>(res);
      setData(json);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleSubmitBatch(e: React.FormEvent) {
    e.preventDefault();
    const lines = batchTopics
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/m6/multijob/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `UI Batch (${lines.length} jobs)`,
          scheduling_policy: policy,
          jobs: lines.map((topic) => ({ topic, priority: "normal" })),
        }),
      });
      const out = await parseFetchJson<{ batch: { batch_id: string; accepted_count: number; rejected_count: number } }>(res);
      setNotice(`Batch ${out.batch.batch_id}: accepted=${out.batch.accepted_count}, rejected=${out.batch.rejected_count}`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function jobAction(jobId: string, action: "pause" | "resume" | "cancel" | "retry") {
    setBusy(true);
    try {
      const res = await fetch(`/api/m6/multijob/jobs/${encodeURIComponent(jobId)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      await parseFetchJson(res);
      setNotice(`Job ${jobId} -> ${action}`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function batchAction(batchId: string, action: "pause" | "resume" | "cancel") {
    setBusy(true);
    try {
      const res = await fetch(`/api/m6/multijob/batches/${encodeURIComponent(batchId)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      await parseFetchJson(res);
      setNotice(`Batch ${batchId} -> ${action}`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const counts = data?.observability.counts;

  return (
    <section className="mt-8 rounded-2xl border border-emerald-700/60 bg-slate-900/90 p-5 text-slate-100">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-emerald-300">M6.6 Multi-Job Autonomous Execution Engine</h2>
          <p className="text-xs text-slate-400">
            Real persisted multi-job queue, bounded concurrency pools, fair scheduling decisions, batch control, and isolated failures.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          className="rounded-lg border border-emerald-600/60 bg-emerald-950/60 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/60"
        >
          Refresh Multi-Job State
        </button>
      </div>

      {notice && <div className="mb-3 rounded-lg border border-emerald-700 bg-emerald-950/60 p-2 text-xs text-emerald-200">{notice}</div>}
      {error && <div className="mb-3 rounded-lg border border-rose-700 bg-rose-950/60 p-2 text-xs text-rose-200">{error}</div>}

      {counts && (
        <div className="mb-4 grid grid-cols-2 gap-2 text-xs md:grid-cols-6">
          <div className="rounded-lg border border-slate-700 bg-slate-950/80 p-2">
            <div className="text-slate-400">QUEUED</div>
            <div className="text-lg font-bold text-sky-300">{counts.queued}</div>
          </div>
          <div className="rounded-lg border border-slate-700 bg-slate-950/80 p-2">
            <div className="text-slate-400">WAITING_FOR_RESOURCE</div>
            <div className="text-lg font-bold text-amber-300">{counts.waiting_for_resource}</div>
          </div>
          <div className="rounded-lg border border-slate-700 bg-slate-950/80 p-2">
            <div className="text-slate-400">ACTUALLY_RUNNING</div>
            <div className="text-lg font-bold text-emerald-300">{counts.actually_running}</div>
          </div>
          <div className="rounded-lg border border-slate-700 bg-slate-950/80 p-2">
            <div className="text-slate-400">COMPLETED</div>
            <div className="text-lg font-bold text-teal-300">{counts.completed}</div>
          </div>
          <div className="rounded-lg border border-slate-700 bg-slate-950/80 p-2">
            <div className="text-slate-400">FAILED</div>
            <div className="text-lg font-bold text-rose-300">{counts.failed}</div>
          </div>
          <div className="rounded-lg border border-slate-700 bg-slate-950/80 p-2">
            <div className="text-slate-400">CANCELLED</div>
            <div className="text-lg font-bold text-slate-300">{counts.cancelled}</div>
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <form onSubmit={handleSubmitBatch} className="rounded-xl border border-slate-700 bg-slate-950/70 p-3 text-xs">
          <h3 className="mb-2 text-sm font-semibold text-emerald-200">Batch Execution Submission</h3>
          <textarea
            value={batchTopics}
            onChange={(e) => setBatchTopics(e.target.value)}
            rows={3}
            className="mb-2 w-full rounded border border-slate-700 bg-slate-900 p-2 font-mono text-xs text-slate-100"
            placeholder="One topic per line..."
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={policy}
              onChange={(e) => setPolicy(e.target.value as any)}
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs"
            >
              <option value="FAIR_SHARE">FAIR_SHARE</option>
              <option value="PRIORITY">PRIORITY</option>
              <option value="FIFO">FIFO</option>
              <option value="RESOURCE_AWARE">RESOURCE_AWARE</option>
              <option value="DEADLINE_AWARE">DEADLINE_AWARE</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="rounded bg-emerald-600 px-3 py-1 font-semibold text-slate-950 hover:bg-emerald-500 disabled:opacity-50"
            >
              Submit Batch
            </button>
          </div>
        </form>

        <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-3 text-xs">
          <h3 className="mb-2 text-sm font-semibold text-emerald-200">Global Concurrency & Worker Utilization</h3>
          {data ? (
            <div className="grid grid-cols-2 gap-1.5">
              {Object.entries(data.observability.worker_utilization).map(([cat, u]) => (
                <div key={cat} className="flex justify-between rounded bg-slate-900 px-2 py-1 font-mono">
                  <span className="text-slate-400">{cat}</span>
                  <span className="text-emerald-200">
                    {u.active}/{u.limit}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-slate-400">Loading worker metrics...</div>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-3 text-xs">
          <h3 className="mb-2 text-sm font-semibold text-emerald-200">Multi-Job Queue & Active Job Cards ({data?.jobs.length ?? 0})</h3>
          <div className="max-h-60 space-y-2 overflow-auto">
            {(data?.jobs ?? []).slice(0, 20).map((j) => (
              <div key={j.job_id} className="rounded border border-slate-800 bg-slate-900/90 p-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-emerald-300">{j.job_id}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px]">{j.execution_state}</span>
                </div>
                <div className="mt-1 text-slate-200">{j.topic}</div>
                <div className="mt-1 text-[11px] text-slate-400">
                  priority={j.priority} · attempt={j.current_attempt} · retries={j.retry_count} · wait={j.queue_wait_ms}ms
                </div>
                {j.last_error && (
                  <div className="mt-1 text-[11px] text-rose-300">
                    [{j.last_failure_category}] {j.last_error}
                  </div>
                )}
                <div className="mt-1.5 flex gap-1.5">
                  <button type="button" onClick={() => void jobAction(j.job_id, "pause")} className="rounded bg-slate-800 px-2 py-0.5 hover:bg-slate-700">
                    Pause
                  </button>
                  <button type="button" onClick={() => void jobAction(j.job_id, "resume")} className="rounded bg-slate-800 px-2 py-0.5 hover:bg-slate-700">
                    Resume
                  </button>
                  <button type="button" onClick={() => void jobAction(j.job_id, "cancel")} className="rounded bg-rose-900/70 px-2 py-0.5 hover:bg-rose-800">
                    Cancel
                  </button>
                  <button type="button" onClick={() => void jobAction(j.job_id, "retry")} className="rounded bg-amber-900/70 px-2 py-0.5 hover:bg-amber-800">
                    Retry
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-3 text-xs">
          <h3 className="mb-2 text-sm font-semibold text-emerald-200">Batch Execution View & Scheduler Decisions</h3>
          <div className="max-h-28 space-y-1.5 overflow-auto border-b border-slate-800 pb-2">
            {(data?.batches ?? []).slice(0, 8).map((b) => (
              <div key={b.batch_id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-900 px-2 py-1">
                <div>
                  <span className="font-mono text-emerald-300">{b.batch_id}</span> · {b.batch_status} ({b.accepted_count}/{b.total_requested}, {b.scheduling_policy})
                </div>
                <div className="flex gap-1">
                  <button type="button" onClick={() => void batchAction(b.batch_id, "pause")} className="rounded bg-slate-800 px-1.5 py-0.5">
                    Pause
                  </button>
                  <button type="button" onClick={() => void batchAction(b.batch_id, "resume")} className="rounded bg-slate-800 px-1.5 py-0.5">
                    Resume
                  </button>
                  <button type="button" onClick={() => void batchAction(b.batch_id, "cancel")} className="rounded bg-rose-900/70 px-1.5 py-0.5">
                    Cancel
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 max-h-28 space-y-1 overflow-auto font-mono text-[11px] text-slate-300">
            {(data?.schedulerDecisions ?? []).slice(0, 12).map((d) => (
              <div key={d.decision_id} className="border-b border-slate-800/70 pb-1">
                [{d.outcome}] {d.job_id} score={d.effective_score} — {d.explanation}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
