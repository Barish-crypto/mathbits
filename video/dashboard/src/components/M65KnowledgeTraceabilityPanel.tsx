"use client";

import React, { useEffect, useState } from "react";
import { parseFetchJson } from "../lib/parseFetchJson";

type OverviewPayload = {
  entities: Array<{ id: string; entity_type: string; canonical_name: string; domain: string; version: number; verification_status: string }>;
  relations: Array<{ id: string; source_entity_id: string; target_entity_id: string; relation_type: string; verification_status: string }>;
  sources: Array<{ id: string; title: string; source_type: string; location_ref: string; consulted: boolean; reliability_assessment: string }>;
  evidence: Array<{ id: string; source_id: string; finding: string; evidence_type: string; verification_status: string }>;
  claims: Array<{ id: string; claim_text: string; canonical_concept: string; domain: string; version: number; verification_status: string; critical: boolean }>;
  mappings: Array<{
    id: string;
    source_entity_id: string;
    source_stage: string;
    target_entity_id: string;
    target_stage: string;
    job_id: string;
    scene_id: string | null;
    time_start_sec: number | null;
    time_end_sec: number | null;
  }>;
  contradictions: Array<{ finding_id: string; category: string; severity: string; description: string }>;
  error?: string;
};

type ClaimDetail = {
  claim: {
    id: string;
    claim_text: string;
    canonical_concept: string;
    domain: string;
    version: number;
    verification_status: string;
    limitations: string[];
  };
  sources: Array<{ id: string; title: string; source_type: string; consulted: boolean }>;
  evidence: Array<{ id: string; finding: string; evidence_type: string; verification_status: string }>;
  versions: Array<{ new_version: number; reason: string; actor: string; created_at: string }>;
  impactPreview: {
    dependent_script_segments: string[];
    dependent_scenes: string[];
    affected_video_versions: string[];
    stale_artifact_ids: string[];
  };
  error?: string;
};

export default function M65KnowledgeTraceabilityPanel() {
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState("");
  const [claimDetail, setClaimDetail] = useState<ClaimDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setError(null);
    const qs = new URLSearchParams();
    if (query.trim()) qs.set("q", query.trim());
    if (domain.trim()) qs.set("domain", domain.trim());
    const res = await fetch(`/api/m6/traceability/overview${qs.toString() ? `?${qs}` : ""}`);
    const parsed = await parseFetchJson<OverviewPayload>(res);
    if (parsed.ok && parsed.data) {
      setData(parsed.data);
    } else {
      setError(parsed.data?.error || "Failed to load M6.5 knowledge traceability overview");
    }
  }

  async function loadClaim(claimId: string) {
    setError(null);
    const res = await fetch(`/api/m6/traceability/claims/${encodeURIComponent(claimId)}`);
    const parsed = await parseFetchJson<ClaimDetail>(res);
    if (parsed.ok && parsed.data) setClaimDetail(parsed.data);
    else setError(parsed.data?.error || "Failed to load claim provenance");
  }

  useEffect(() => {
    void refresh();
  }, []);

  return (
    <section className="rounded-xl border border-emerald-700/60 bg-slate-900/90 p-5 text-slate-100">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-emerald-300">M6.5 Universal Knowledge Traceability Engine</h2>
          <p className="text-xs text-slate-300">
            Real stored Knowledge Graph, Source &amp; Evidence Provenance, Many-to-Many Claim-to-Script-to-Scene-to-MP4
            Timeline Traceability, Contradiction Reports, Impact Analysis &amp; Knowledge Version History.
          </p>
        </div>
        {data && (
          <div className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-300">
            <div>
              Entities: <strong>{data.entities.length}</strong> · Relations: <strong>{data.relations.length}</strong> ·
              Claims: <strong>{data.claims.length}</strong>
            </div>
            <div>
              Sources: <strong>{data.sources.length}</strong> · Evidence: <strong>{data.evidence.length}</strong> ·
              Contradictions: <strong className={data.contradictions.length > 0 ? "text-rose-300" : "text-emerald-300"}>{data.contradictions.length}</strong>
            </div>
          </div>
        )}
      </div>

      {/* Search */}
      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
        <input
          type="text"
          placeholder="Search topic, concept, claim, source, scene, artifact, job"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="min-w-[260px] flex-1 rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-white"
        />
        <input
          type="text"
          placeholder="Domain (mathematics / physics / biology)"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          className="rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-white"
        />
        <button
          type="button"
          onClick={() => void refresh()}
          className="rounded bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950"
        >
          Search Traceability
        </button>
      </div>

      {error && <p className="mb-3 text-xs text-rose-400">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Knowledge Graph Explorer + Claims */}
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-700 bg-slate-950/80 p-3 text-xs">
            <h3 className="mb-2 font-semibold text-emerald-200">
              Scientific Claims &amp; Provenance ({data?.claims.length ?? 0})
            </h3>
            <div className="max-h-56 space-y-1.5 overflow-y-auto">
              {(data?.claims ?? []).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => void loadClaim(c.id)}
                  className={`w-full rounded border p-2 text-left ${
                    claimDetail?.claim.id === c.id ? "border-emerald-400 bg-emerald-950/30" : "border-slate-800 bg-slate-900"
                  }`}
                >
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-white">{c.canonical_concept}</span>
                    <span className="font-mono text-[10px] text-emerald-300">
                      v{c.version} · {c.verification_status}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-300">{c.claim_text}</div>
                </button>
              ))}
              {(!data || data.claims.length === 0) && <p className="text-slate-400">No stored claims yet.</p>}
            </div>
          </div>

          <div className="rounded-lg border border-slate-700 bg-slate-950/80 p-3 text-xs">
            <h3 className="mb-2 font-semibold text-emerald-200">
              Knowledge Graph Explorer ({data?.entities.length ?? 0} Entities · {data?.relations.length ?? 0} Stored Relations)
            </h3>
            <div className="max-h-44 space-y-1 overflow-y-auto">
              {(data?.relations ?? []).map((r) => (
                <div key={r.id} className="rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-[10px]">
                  {r.source_entity_id} —[<strong>{r.relation_type}</strong>]→ {r.target_entity_id} ({r.verification_status})
                </div>
              ))}
              {(!data || data.relations.length === 0) && (
                <p className="text-slate-400">No stored relations yet (zero fabricated graph edges).</p>
              )}
            </div>
          </div>
        </div>

        {/* Claim Detail, Impact Analysis, Timeline & Contradictions */}
        <div className="space-y-3">
          {claimDetail ? (
            <div className="rounded-lg border border-slate-700 bg-slate-950/80 p-3 text-xs">
              <h3 className="font-semibold text-emerald-200">
                Claim Detail, Version History &amp; Impact Analysis — {claimDetail.claim.id} (v{claimDetail.claim.version})
              </h3>
              <p className="mt-1 text-slate-200">{claimDetail.claim.claim_text}</p>
              <div className="mt-2 grid gap-2 md:grid-cols-2">
                <div className="rounded border border-slate-800 bg-slate-900 p-2">
                  <div className="font-semibold text-cyan-200">Source &amp; Evidence Provenance</div>
                  {claimDetail.sources.map((s) => (
                    <div key={s.id} className="text-[11px] text-slate-300">
                      • {s.title} [{s.source_type}, consulted={String(s.consulted)}]
                    </div>
                  ))}
                  {claimDetail.evidence.map((e) => (
                    <div key={e.id} className="text-[11px] text-emerald-300">
                      ↳ {e.evidence_type}: {e.finding}
                    </div>
                  ))}
                </div>
                <div className="rounded border border-slate-800 bg-slate-900 p-2">
                  <div className="font-semibold text-amber-200">Claim-Change Impact Preview</div>
                  <div>Script Segments: <strong>{claimDetail.impactPreview.dependent_script_segments.length}</strong></div>
                  <div>Scenes: <strong>{claimDetail.impactPreview.dependent_scenes.length}</strong></div>
                  <div>Video Versions: <strong>{claimDetail.impactPreview.affected_video_versions.length}</strong></div>
                  <div>Stale M6.4 Artifacts: <strong>{claimDetail.impactPreview.stale_artifact_ids.length}</strong></div>
                </div>
              </div>
              <div className="mt-2 rounded border border-slate-800 bg-slate-900 p-2">
                <div className="font-semibold text-indigo-200">Knowledge Version History ({claimDetail.versions.length})</div>
                {claimDetail.versions.map((v) => (
                  <div key={v.new_version} className="text-[11px] text-slate-300">
                    v{v.new_version} ({v.actor}): {v.reason}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-slate-700 bg-slate-950/60 p-4 text-xs text-slate-400">
              Select a claim to inspect Source Provenance, Evidence Browser, Version History &amp; Impact Analysis.
            </div>
          )}

          <div className="rounded-lg border border-slate-700 bg-slate-950/80 p-3 text-xs">
            <h3 className="mb-2 font-semibold text-emerald-200">
              Video Timeline Traceability Mappings ({data?.mappings.length ?? 0}) &amp; Contradiction Reports ({data?.contradictions.length ?? 0})
            </h3>
            {(data?.contradictions ?? []).map((c) => (
              <div key={c.finding_id} className="mb-1 rounded border border-rose-500/50 bg-rose-950/30 px-2 py-1 text-[11px] text-rose-200">
                [{c.severity} · {c.category}] {c.description}
              </div>
            ))}
            <div className="max-h-36 space-y-1 overflow-y-auto">
              {(data?.mappings ?? []).slice(0, 30).map((m) => (
                <div key={m.id} className="rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-[10px]">
                  [{m.source_stage}] {m.source_entity_id} → [{m.target_stage}] {m.target_entity_id}
                  {m.time_start_sec !== null && m.time_end_sec !== null ? ` @ ${m.time_start_sec}s–${m.time_end_sec}s` : ""}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
