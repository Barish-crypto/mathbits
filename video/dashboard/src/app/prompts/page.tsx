"use client";

import { useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

type PromptsStatus = {
  milestone: string;
  endpoint: string;
  transport: string;
  protocolVersion: string;
  liveOk: boolean;
  mock: boolean;
  keyPresent: boolean;
  keyFingerprint?: string;
  keySource: string;
  serverName?: string;
  serverVersion?: string;
  toolCount: number;
  tools: Array<{ name: string; description?: string }>;
  librarySize: number;
  spendCents: number;
  features: Record<string, unknown>;
};

type SearchHit = {
  id: string;
  title: string;
  role: string;
  relevanceScore: number;
  shortFormFit: number;
  safetyScore: number;
  source: string;
  rationale: string;
  description?: string;
  link?: string;
};

export default function PromptsPage() {
  const [status, setStatus] = useState<PromptsStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("short form video hook");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [hints, setHints] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [planNote, setPlanNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/prompts/status", { cache: "no-store" });
        const { ok, status, data } = await parseFetchJson<PromptsStatus & { error?: string }>(res);
        if (!ok) throw new Error(data?.error || `HTTP ${status}`);
        if (!cancelled) setStatus(data as PromptsStatus);
      } catch (e) {
        if (!cancelled) {
          setStatus(null);
          setError(e instanceof Error ? e.message : String(e));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const runSearch = async () => {
    setBusy(true);
    setError(null);
    setHits([]);
    setHints(null);
    setPlanNote(null);
    try {
      const res = await fetch(
        `/api/prompts/search?q=${encodeURIComponent(query)}&role=script&language=vi`,
        { cache: "no-store" }
      );
      const { ok, status, data } = await parseFetchJson<{
        discovered?: SearchHit[];
        agentHints?: unknown;
        mock?: boolean;
        error?: string;
      }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${status}`);
      setHits((data.discovered || []) as SearchHit[]);
      setHints((data.agentHints as Record<string, string> | null) || null);
      if (data.mock) setPlanNote("Search via MOCK MCP · not live prompts.chat");
    } catch (e) {
      setHits([]);
      setHints(null);
      setPlanNote(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const runWorkflows = async () => {
    setBusy(true);
    setError(null);
    setPlanNote(null);
    setHints(null);
    try {
      const res = await fetch("/api/prompts/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: query, language: "vi" }),
      });
      const { ok, status, data } = await parseFetchJson<{
        workflows?: Array<{ ok: boolean; agentHints?: unknown }>;
        spendCents?: number;
        mock?: boolean;
        error?: string;
      }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${status}`);
      const okCount = (data.workflows || []).filter((w) => w.ok).length;
      setPlanNote(
        `${okCount}/3 workflows OK · spendCents=${data.spendCents}${
          data.mock ? " · MOCK MCP" : ""
        }`
      );
      if (data.workflows?.[1]?.agentHints) {
        setHints(data.workflows[1].agentHints as Record<string, string>);
      }
    } catch (e) {
      setHints(null);
      setPlanNote(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Prompt Intelligence</h1>
        <p className="text-gray-400 mt-2">
          prompts.chat MCP — discover, rank, sanitize, and wire craft hints into agents. $0 · key
          fingerprint only.
        </p>
      </div>

      {error && (
        <div className="bg-red-900/40 border border-red-700 rounded-lg p-3 text-sm">{error}</div>
      )}

      {status && (
        <section className="grid md:grid-cols-4 gap-4">
          <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
            <div className="text-sm text-gray-400">MCP</div>
            <div
              className={`text-2xl font-semibold mt-1 ${
                status.mock ? "text-amber-300" : status.liveOk ? "text-emerald-400" : "text-amber-400"
              }`}
            >
              {status.mock ? "MOCK MCP" : status.liveOk ? "Connected" : "Down"}
            </div>
            <div className="text-xs text-gray-500 mt-2">
              {status.serverName || "prompts.chat"} · {status.protocolVersion}
              {status.mock ? " · not live prompts.chat" : ""}
            </div>
          </div>
          <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
            <div className="text-sm text-gray-400">API key</div>
            <div className="text-2xl font-semibold mt-1">
              {status.keyPresent ? status.keyFingerprint || "set" : "missing"}
            </div>
            <div className="text-xs text-gray-500 mt-2">source={status.keySource}</div>
          </div>
          <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
            <div className="text-sm text-gray-400">Tools</div>
            <div className="text-2xl font-semibold mt-1">{status.toolCount}</div>
            <div className="text-xs text-gray-500 mt-2">{status.transport}</div>
          </div>
          <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
            <div className="text-sm text-gray-400">Local library</div>
            <div className="text-2xl font-semibold mt-1">{status.librarySize}</div>
            <div className="text-xs text-gray-500 mt-2">spendCents={status.spendCents}</div>
          </div>
        </section>
      )}

      <section className="bg-gray-800 rounded-xl p-4 border border-gray-700 space-y-3">
        <label className="block text-sm text-gray-400">Search / plan topic</label>
        <div className="flex flex-col md:flex-row gap-3">
          <input
            className="flex-1 bg-gray-900 border border-gray-600 rounded-lg px-3 py-2"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="short form video hook"
          />
          <button
            type="button"
            disabled={busy}
            onClick={runSearch}
            className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-600 disabled:opacity-50"
          >
            Search
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={runWorkflows}
            className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50"
          >
            Run 3 workflows
          </button>
        </div>
        {planNote && <div className="text-sm text-emerald-300">{planNote}</div>}
      </section>

      {hints && (
        <section className="bg-gray-800 rounded-xl p-4 border border-gray-700 space-y-2">
          <h2 className="text-lg font-semibold">Agent hints (sanitized)</h2>
          {Object.entries(hints).map(([k, v]) => (
            <div key={k} className="text-sm">
              <span className="text-gray-400">{k}: </span>
              <span className="text-gray-200">{v}</span>
            </div>
          ))}
        </section>
      )}

      {hits.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Ranked prompts</h2>
          {hits.map((h) => (
            <div key={h.id} className="bg-gray-800 rounded-xl p-4 border border-gray-700">
              <div className="flex justify-between gap-4">
                <div>
                  <div className="font-medium">{h.title}</div>
                  <div className="text-xs text-gray-500 mt-1">
                    {h.role} · {h.source} · score{" "}
                    {typeof h.relevanceScore === "number" && Number.isFinite(h.relevanceScore)
                      ? h.relevanceScore
                      : "—"}{" "}
                    · fit{" "}
                    {typeof h.shortFormFit === "number" && Number.isFinite(h.shortFormFit)
                      ? h.shortFormFit
                      : "—"}{" "}
                    · safety{" "}
                    {typeof h.safetyScore === "number" && Number.isFinite(h.safetyScore)
                      ? h.safetyScore
                      : "—"}
                  </div>
                  {h.description && <p className="text-sm text-gray-300 mt-2">{h.description}</p>}
                </div>
                {h.link && (
                  <a
                    href={h.link}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 text-sm shrink-0"
                  >
                    Open
                  </a>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-2">{h.rationale}</p>
            </div>
          ))}
        </section>
      )}

      {status?.tools?.length ? (
        <section className="bg-gray-800 rounded-xl p-4 border border-gray-700">
          <h2 className="text-lg font-semibold mb-2">MCP tools ({status.toolCount})</h2>
          <ul className="text-sm text-gray-300 columns-1 md:columns-2 gap-4">
            {status.tools.map((t) => (
              <li key={t.name} className="mb-1">
                <code className="text-sky-300">{t.name}</code>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
