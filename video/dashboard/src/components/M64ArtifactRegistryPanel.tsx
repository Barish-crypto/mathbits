"use client";

import React, { useEffect, useState } from "react";
import { parseFetchJson } from "../lib/parseFetchJson";

type ArtifactItem = {
  id: string;
  type: string;
  name: string;
  description: string;
  logical_key: string;
  job_id: string;
  owner_id: string;
  producer: string;
  producer_version: string;
  version: number;
  parent_version: number | null;
  content_hash: string;
  size_bytes: number;
  mime_type: string;
  detected_mime_type: string;
  media_metadata: Record<string, unknown> | null;
  registration_status: "REGISTERED";
  physical_presence: "PRESENT" | "MISSING";
  integrity_status: string;
  integrity_verified_at: string | null;
  validation_status: string;
  approval_status: string;
  lifecycle_status: string;
  deduplicated_from_blob: boolean;
  created_at: string;
};

type StorageUsage = {
  total_artifacts: number;
  active_artifacts: number;
  archived_artifacts: number;
  deleted_artifacts: number;
  unique_blobs: number;
  logical_bytes: number;
  physical_dedup_bytes: number;
  dedup_savings_bytes: number;
  disk_free_bytes: number | null;
};

type ArtifactDetail = {
  artifact: ArtifactItem;
  versions: Array<{ version: number; artifact_id: string; content_hash: string; change_description: string; created_at: string }>;
  dependencies: ArtifactItem[];
  dependents: ArtifactItem[];
  staleImpact: { stale_downstream: Array<{ artifact_id: string; name: string; depth: number; reason: string }> };
  auditEvents: Array<{ event_id: string; action: string; actor: string; created_at: string }>;
};

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export default function M64ArtifactRegistryPanel() {
  const [artifacts, setArtifacts] = useState<ArtifactItem[]>([]);
  const [artifactTypes, setArtifactTypes] = useState<string[]>([]);
  const [storageUsage, setStorageUsage] = useState<StorageUsage | null>(null);
  const [typeFilter, setTypeFilter] = useState("");
  const [jobFilter, setJobFilter] = useState("");
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<ArtifactDetail | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    setError(null);
    const qs = new URLSearchParams();
    if (typeFilter) qs.set("type", typeFilter);
    if (jobFilter.trim()) qs.set("job_id", jobFilter.trim());
    if (search.trim()) qs.set("search", search.trim());
    const res = await fetch(`/api/m6/registry/artifacts${qs.toString() ? `?${qs}` : ""}`);
    const parsed = await parseFetchJson<{
      artifacts: ArtifactItem[];
      artifactTypes: string[];
      storageUsage: StorageUsage;
      error?: string;
    }>(res);
    if (parsed.ok && parsed.data) {
      setArtifacts(parsed.data.artifacts);
      setArtifactTypes(parsed.data.artifactTypes ?? []);
      setStorageUsage(parsed.data.storageUsage ?? null);
    } else if (parsed.data?.error) {
      setError(parsed.data.error);
    }
  }

  async function loadDetail(id: string) {
    setError(null);
    const res = await fetch(`/api/m6/registry/artifacts/${encodeURIComponent(id)}`);
    const parsed = await parseFetchJson<ArtifactDetail & { error?: string }>(res);
    if (parsed.ok && parsed.data) {
      setDetail(parsed.data);
    } else {
      setError(parsed.data?.error || "Failed to load artifact detail");
    }
  }

  async function verifyIntegrity(id: string) {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/m6/registry/artifacts/${encodeURIComponent(id)}/verify`, { method: "POST" });
      const parsed = await parseFetchJson<{ report?: { integrity_status: string; reason: string }; error?: string }>(res);
      if (!parsed.ok) throw new Error(parsed.error || parsed.data?.error || "Verification failed");
      setNotice(`Integrity check: ${parsed.data?.report?.integrity_status} — ${parsed.data?.report?.reason}`);
      await refresh();
      await loadDetail(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function runAction(id: string, payload: Record<string, unknown>) {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/m6/registry/artifacts/${encodeURIComponent(id)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const parsed = await parseFetchJson<{ error?: string }>(res);
      if (!parsed.ok) throw new Error(parsed.error || parsed.data?.error || "Artifact action failed");
      setNotice(`Applied action "${String(payload.action)}" to ${id}`);
      await refresh();
      await loadDetail(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, [typeFilter]);

  return (
    <section className="rounded-xl border border-indigo-700/60 bg-slate-900/90 p-5 text-slate-100">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-indigo-300">M6.4 Universal Artifact Registry</h2>
          <p className="text-xs text-slate-300">
            Content-addressed immutable versioning, live SHA256 integrity, FFprobe media metadata, dependency lineage &amp;
            distinct multi-axis trust states (never collapsed into a single generic PASS badge).
          </p>
        </div>
        {storageUsage && (
          <div className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-300">
            <div>
              Artifacts: <strong>{storageUsage.total_artifacts}</strong> · Unique Blobs:{" "}
              <strong>{storageUsage.unique_blobs}</strong>
            </div>
            <div>
              Logical: <strong>{fmtBytes(storageUsage.logical_bytes)}</strong> · Dedup Saved:{" "}
              <strong className="text-emerald-300">{fmtBytes(storageUsage.dedup_savings_bytes)}</strong>
            </div>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-white"
        >
          <option value="">All Artifact Types</option>
          {artifactTypes.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <input
          type="text"
          placeholder="Filter by Job ID"
          value={jobFilter}
          onChange={(e) => setJobFilter(e.target.value)}
          className="rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-white"
        />
        <input
          type="text"
          placeholder="Search name / topic / producer"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="min-w-[200px] flex-1 rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-white"
        />
        <button
          type="button"
          onClick={() => void refresh()}
          className="rounded bg-indigo-500 px-3 py-1.5 font-semibold text-slate-950"
        >
          Filter / Refresh
        </button>
      </div>

      {notice && <p className="mb-3 text-xs text-emerald-300">{notice}</p>}
      {error && <p className="mb-3 text-xs text-rose-400">{error}</p>}

      <div className="grid gap-5 lg:grid-cols-5">
        {/* Artifact List */}
        <div className="space-y-2 lg:col-span-2">
          <div className="text-xs font-semibold text-indigo-200">Registered Artifacts ({artifacts.length})</div>
          <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {artifacts.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => void loadDetail(a.id)}
                className={`w-full rounded-lg border p-3 text-left text-xs ${
                  detail?.artifact.id === a.id
                    ? "border-indigo-400 bg-indigo-950/40"
                    : "border-slate-700 bg-slate-950/70"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">
                    {a.name} <span className="font-mono text-indigo-300">v{a.version}</span>
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px]">{a.type}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1 text-[10px]">
                  <span className="rounded border border-slate-600 px-1.5 py-0.5 text-slate-200">
                    REGISTERED
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 ${
                      a.integrity_status === "VERIFIED"
                        ? "border-emerald-500/60 text-emerald-300"
                        : "border-rose-500/60 text-rose-300"
                    }`}
                  >
                    INTEGRITY: {a.integrity_status}
                  </span>
                  <span className="rounded border border-cyan-500/60 px-1.5 py-0.5 text-cyan-200">
                    VALIDATION: {a.validation_status}
                  </span>
                  <span className="rounded border border-amber-500/60 px-1.5 py-0.5 text-amber-200">
                    APPROVAL: {a.approval_status}
                  </span>
                </div>
                <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
                  <span>job: {a.job_id}</span>
                  <span>
                    {a.content_hash.slice(0, 12)}… · {fmtBytes(a.size_bytes)}
                  </span>
                </div>
              </button>
            ))}
            {artifacts.length === 0 && (
              <p className="text-xs text-slate-400">No artifacts registered in M6.4 registry yet.</p>
            )}
          </div>
        </div>

        {/* Detail Inspector */}
        <div className="space-y-3 lg:col-span-3">
          {detail ? (
            <>
              <div className="rounded-lg border border-slate-700 bg-slate-950/80 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-indigo-200">
                      {detail.artifact.name} (v{detail.artifact.version})
                    </h3>
                    <div className="font-mono text-[11px] text-slate-400">
                      {detail.artifact.id} · SHA256: {detail.artifact.content_hash}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void verifyIntegrity(detail.artifact.id)}
                      className="rounded border border-emerald-500/60 px-2 py-1 text-emerald-300"
                    >
                      Verify SHA256
                    </button>
                    <a
                      href={`/api/m6/registry/artifacts/${encodeURIComponent(detail.artifact.id)}/download`}
                      className="rounded border border-indigo-400/60 px-2 py-1 text-indigo-200"
                    >
                      Download
                    </a>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runAction(detail.artifact.id, { action: "archive" })}
                      className="rounded border border-amber-500/60 px-2 py-1 text-amber-200"
                    >
                      Archive
                    </button>
                  </div>
                </div>

                {/* Explicit 4-pillar trust status grid — NEVER collapsed */}
                <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
                  <div className="rounded border border-slate-700 bg-slate-900 p-2">
                    <div className="text-[10px] text-slate-400">REGISTERED</div>
                    <div className="font-semibold text-white">{detail.artifact.registration_status}</div>
                    <div className="text-[10px] text-slate-400">File: {detail.artifact.physical_presence}</div>
                  </div>
                  <div className="rounded border border-slate-700 bg-slate-900 p-2">
                    <div className="text-[10px] text-slate-400">INTEGRITY VERIFIED</div>
                    <div className="font-semibold text-emerald-300">{detail.artifact.integrity_status}</div>
                    <div className="text-[10px] text-slate-400">{detail.artifact.detected_mime_type}</div>
                  </div>
                  <div className="rounded border border-slate-700 bg-slate-900 p-2">
                    <div className="text-[10px] text-slate-400">SCIENTIFICALLY VALIDATED</div>
                    <div className="font-semibold text-cyan-300">{detail.artifact.validation_status}</div>
                    <div className="text-[10px] text-slate-400">Lifecycle: {detail.artifact.lifecycle_status}</div>
                  </div>
                  <div className="rounded border border-slate-700 bg-slate-900 p-2">
                    <div className="text-[10px] text-slate-400">HUMAN APPROVED</div>
                    <div className="font-semibold text-amber-300">{detail.artifact.approval_status}</div>
                    <div className="text-[10px] text-slate-400">
                      Dedup: {detail.artifact.deduplicated_from_blob ? "Shared Blob" : "Primary"}
                    </div>
                  </div>
                </div>

                {/* Media Metadata */}
                {detail.artifact.media_metadata && (
                  <div className="mt-3 rounded border border-slate-800 bg-slate-900 p-2">
                    <div className="mb-1 font-semibold text-indigo-200">Probed Media Metadata</div>
                    <pre className="max-h-36 overflow-auto font-mono text-[11px] text-slate-300">
                      {JSON.stringify(detail.artifact.media_metadata, null, 2)}
                    </pre>
                  </div>
                )}
              </div>

              {/* Versions & Dependency Graph */}
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-slate-700 bg-slate-950/80 p-3 text-xs">
                  <div className="mb-2 font-semibold text-indigo-200">
                    Immutable Version History ({detail.versions.length})
                  </div>
                  <div className="space-y-1">
                    {detail.versions.map((v) => (
                      <div key={v.artifact_id} className="rounded border border-slate-800 bg-slate-900 px-2 py-1">
                        <div className="flex justify-between">
                          <strong>v{v.version}</strong>
                          <span className="font-mono text-[10px] text-slate-400">{v.content_hash.slice(0, 12)}…</span>
                        </div>
                        <div className="text-[10px] text-slate-400">{v.change_description}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-700 bg-slate-950/80 p-3 text-xs">
                  <div className="mb-2 font-semibold text-indigo-200">Dependency Graph &amp; Stale Impact</div>
                  <div className="text-[11px] text-slate-300">
                    Upstream Inputs: <strong>{detail.dependencies.length}</strong> · Downstream Dependents:{" "}
                    <strong>{detail.dependents.length}</strong> · Potential Stale Downstream:{" "}
                    <strong>{detail.staleImpact.stale_downstream.length}</strong>
                  </div>
                  <div className="mt-2 space-y-1">
                    {detail.dependencies.map((d) => (
                      <div key={d.id} className="rounded border border-slate-800 bg-slate-900 px-2 py-1 text-[11px]">
                        ← UPSTREAM: <strong>{d.name}</strong> ({d.type} v{d.version})
                      </div>
                    ))}
                    {detail.dependents.map((d) => (
                      <div key={d.id} className="rounded border border-slate-800 bg-slate-900 px-2 py-1 text-[11px]">
                        → DOWNSTREAM: <strong>{d.name}</strong> ({d.type} v{d.version})
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-slate-700 bg-slate-950/60 p-6 text-xs text-slate-400">
              Select any registered artifact to inspect immutable versions, live SHA256 integrity, FFprobe media
              metadata, dependency lineage, and multi-axis approval state.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
