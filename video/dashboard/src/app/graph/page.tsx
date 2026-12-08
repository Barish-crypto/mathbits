"use client";

import { useCallback, useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

type GraphStatus = {
  milestone: string;
  engineVersion: string;
  stats: { nodes: number; edges: number; proposed: number; verified: number; contested: number };
};

type Neighbor = {
  direction: string;
  node: { id: string; canonicalName: string; nodeType: string };
  edge: {
    id: string;
    relationshipType: string;
    verificationStatus: string;
    description: string;
    linkKind?: string;
    evidenceCount: number;
  };
};

type NodeDetail = {
  node: {
    id: string;
    canonicalName: string;
    nodeType: string;
    description: string;
    domainIds: string[];
    aliases: string[];
  };
  neighbors: Neighbor[];
  teacher?: { conceptMapMarkdown: string; uncertaintyNotes: string[] };
};

export default function GraphExplorerPage() {
  // List/detail explorer — intentional mobile-safe fallback (no fake force-directed canvas).
  const [status, setStatus] = useState<GraphStatus | null>(null);
  const [query, setQuery] = useState("Gradient Descent");
  const [detail, setDetail] = useState<NodeDetail | null>(null);
  const [pathText, setPathText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/graph/status", { cache: "no-store" });
        const { ok, status: http, data } = await parseFetchJson<GraphStatus & { error?: string }>(res);
        if (!ok) throw new Error(data?.error || `HTTP ${http}`);
        if (!cancelled) setStatus(data as GraphStatus);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const openNode = useCallback(async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/graph/nodes/${encodeURIComponent(id)}`, { cache: "no-store" });
      const { ok, status: http, data } = await parseFetchJson<NodeDetail & { error?: string }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${http}`);
      setDetail(data as NodeDetail);
      setPathText(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, []);

  const resolve = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/graph/resolve?q=${encodeURIComponent(query)}`, {
        cache: "no-store",
      });
      const { ok, status: http, data } = await parseFetchJson<{
        ambiguous?: boolean;
        candidates?: Array<{ node: { id: string }; match: string }>;
        error?: string;
      }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${http}`);
      const first = data.candidates?.[0]?.node.id;
      if (!first) throw new Error("No matching concept");
      await openNode(first);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const showPath = async (toId: string) => {
    if (!detail?.node.id) return;
    const res = await fetch(
      `/api/graph/path?from=${encodeURIComponent(detail.node.id)}&to=${encodeURIComponent(toId)}`,
      { cache: "no-store" }
    );
    const { ok, data } = await parseFetchJson<{ explanation?: string | null; error?: string }>(res);
    if (ok) setPathText(data.explanation || "No path within depth bound");
  };

  const neighbors =
    detail?.neighbors.filter((n) =>
      filterStatus ? n.edge.verificationStatus === filterStatus : true
    ) || [];

  return (
    <div className="space-y-8 ku-fade-in">
      <header className="space-y-2 max-w-3xl">
        <p className="text-[11px] uppercase tracking-[0.22em] text-ku-accentText">M30.3 Knowledge Graph</p>
        <h1 className="ku-display text-3xl sm:text-4xl text-ku-text">Graph Explorer</h1>
        <p className="text-ku-muted">
          Explore evidence-backed concept relationships. Expansion is bounded; UNVERIFIED and
          CONTESTED edges stay visible. Multi-hop paths are not treated as direct causation. List
          view is the mobile-safe fallback (no fabricated canvas).
        </p>
      </header>

      {error && (
        <div className="rounded-lg border border-red-800 bg-red-950/40 px-4 py-3 text-red-200 text-sm">
          {error}
        </div>
      )}

      {status && (
        <div className="text-sm text-gray-400">
          {status.milestone} · {status.engineVersion} · nodes={status.stats.nodes} edges=
          {status.stats.edges} proposed={status.stats.proposed} verified={status.stats.verified}
        </div>
      )}

      <section className="flex flex-col md:flex-row gap-3">
        <input
          className="flex-1 rounded-lg bg-gray-900 border border-gray-600 px-3 py-2 text-white"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Gradient Descent"
        />
        <button
          type="button"
          disabled={busy}
          onClick={resolve}
          className="rounded-lg bg-sky-700 hover:bg-sky-600 disabled:opacity-50 px-4 py-2 text-white text-sm"
        >
          {busy ? "Loading…" : "Resolve & open"}
        </button>
      </section>

      {detail && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-gray-700 bg-gray-800/40 p-4 space-y-3">
            <h2 className="text-white text-xl">{detail.node.canonicalName}</h2>
            <div className="text-xs text-sky-400">
              {detail.node.nodeType} · {detail.node.id}
            </div>
            <p className="text-sm text-gray-300">{detail.node.description}</p>
            <div className="text-xs text-gray-500">
              aliases: {detail.node.aliases.join(", ") || "—"} · domains:{" "}
              {detail.node.domainIds.join(", ")}
            </div>
            {detail.teacher && (
              <pre className="whitespace-pre-wrap text-xs text-gray-400 font-sans max-h-48 overflow-auto border-t border-gray-800 pt-3">
                {detail.teacher.conceptMapMarkdown}
              </pre>
            )}
            {detail.teacher?.uncertaintyNotes?.length ? (
              <ul className="text-xs text-amber-300/80 list-disc pl-4">
                {detail.teacher.uncertaintyNotes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className="rounded-xl border border-gray-700 bg-gray-800/40 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-white font-medium">Neighbors ({neighbors.length})</h3>
              <select
                className="bg-gray-900 border border-gray-600 rounded text-xs text-gray-300 px-2 py-1"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="">All statuses</option>
                <option value="STRONGLY_SUPPORTED">STRONGLY_SUPPORTED</option>
                <option value="PARTIALLY_SUPPORTED">PARTIALLY_SUPPORTED</option>
                <option value="UNVERIFIED">UNVERIFIED</option>
                <option value="CONTESTED">CONTESTED</option>
              </select>
            </div>
            <ul className="space-y-2 max-h-[28rem] overflow-auto text-sm">
              {neighbors.map((n) => (
                <li key={n.edge.id} className="border-t border-gray-800 pt-2">
                  <button
                    type="button"
                    className="text-left text-sky-300 hover:underline"
                    onClick={() => openNode(n.node.id)}
                  >
                    {n.node.canonicalName}
                  </button>
                  <div className="text-xs text-gray-500">
                    {n.direction} · {n.edge.relationshipType} ·{" "}
                    <span className="text-amber-200/90">{n.edge.verificationStatus}</span>
                    {n.edge.linkKind ? ` · ${n.edge.linkKind}` : ""} · evidence=
                    {n.edge.evidenceCount}
                  </div>
                  <div className="text-xs text-gray-400">{n.edge.description}</div>
                  <button
                    type="button"
                    className="text-[11px] text-gray-500 hover:text-gray-300 mt-1"
                    onClick={() => showPath(n.node.id)}
                  >
                    Explain path from center
                  </button>
                </li>
              ))}
            </ul>
            {pathText && (
              <pre className="whitespace-pre-wrap text-xs text-gray-400 font-mono border-t border-gray-800 pt-3">
                {pathText}
              </pre>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
