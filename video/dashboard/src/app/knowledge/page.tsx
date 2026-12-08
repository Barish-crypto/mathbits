"use client";

import { useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { uiCopy } from "@/lib/uiLocale";
import { useUiLang } from "@/lib/useUiLang";

type KnowledgeStatus = {
  milestone: string;
  product: string;
  engineVersion: string;
  domainCount: number;
  taxonomyVersion: string;
  inventoryCounts: Record<string, number>;
  features: Record<string, boolean>;
  honesty: string;
};

type TaxonomyDomain = {
  id: string;
  number: string;
  title: string;
  summary: string;
};

type ObjectSummary = {
  id: string;
  title: string;
  kind: string;
  domainId: string;
  verificationStatus: string;
  tags: string[];
};

type WorkflowPackage = {
  id: string;
  query: string;
  knowledgeObject: {
    id: string;
    title: string;
    kind: string;
    definition: string;
    explanation: string;
    evidence: Array<{ title: string; verificationStatus: string; confidence: string }>;
  };
  teachingPlan: {
    level: string;
    introduction: string;
    explanation: string;
    whatIsKnown: string[];
    whatIsAssumed: string[];
    whatIsSimplified: string[];
    whatIsUncertain: string[];
    outOfScope: string[];
    misconceptions: string[];
    exercises: string[];
  };
  execution?: {
    engineId: string;
    deterministic: boolean;
    input: unknown;
    output: unknown;
    steps: Array<{ stepIndex: number; label: string; state: { array?: number[] } }>;
    fixturePass?: boolean;
  };
  videoCompat: { topicSuggestion: string; notes: string[] };
  honesty: { notImplemented: string[] };
};

export default function KnowledgeUniversePage() {
  const [lang] = useUiLang();
  const [status, setStatus] = useState<KnowledgeStatus | null>(null);
  const [domains, setDomains] = useState<TaxonomyDomain[]>([]);
  const [objects, setObjects] = useState<ObjectSummary[]>([]);
  const [query, setQuery] = useState("binary search");
  const [arrayText, setArrayText] = useState("11, 18, 24, 37, 45, 58, 63, 79");
  const [targetText, setTargetText] = useState("24");
  const [pkg, setPkg] = useState<WorkflowPackage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [st, tax, objs] = await Promise.all([
          fetch("/api/knowledge/status?mock=1", { cache: "no-store" }),
          fetch("/api/knowledge/taxonomy", { cache: "no-store" }),
          fetch("/api/knowledge/objects", { cache: "no-store" }),
        ]);
        const s = await parseFetchJson<KnowledgeStatus & { error?: string }>(st);
        const t = await parseFetchJson<{ domains?: TaxonomyDomain[]; error?: string }>(tax);
        const o = await parseFetchJson<{ objects?: ObjectSummary[]; error?: string }>(objs);
        if (!cancelled) {
          if (!s.ok) throw new Error(s.data?.error || `status HTTP ${s.status}`);
          if (!t.ok) throw new Error(t.data?.error || `taxonomy HTTP ${t.status}`);
          if (!o.ok) throw new Error(o.data?.error || `objects HTTP ${o.status}`);
          setStatus(s.data as KnowledgeStatus);
          setDomains((t.data as { domains: TaxonomyDomain[] }).domains || []);
          setObjects((o.data as { objects: ObjectSummary[] }).objects || []);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const runWorkflow = async () => {
    setBusy(true);
    setError(null);
    setPkg(null);
    try {
      const array = arrayText
        .split(/[\s,;]+/)
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => Number(x));
      if (array.some((n) => !Number.isFinite(n))) {
        throw new Error("Array must be finite numbers");
      }
      const q = query.toLowerCase();
      const isBinary = /binary\s*search|nhị phân|nhi phan/.test(q);
      const target = Number(targetText);
      const executionInput = isBinary
        ? {
            array: array.slice().sort((a, b) => a - b),
            target: Number.isFinite(target) ? target : array[0],
          }
        : { array };
      const res = await fetch("/api/knowledge/workflow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query,
          level: "beginner",
          executionInput,
          mcpMock: true,
        }),
      });
      const { ok, status: http, data } = await parseFetchJson<{
        package?: WorkflowPackage;
        error?: string;
        message?: string;
      }>(res);
      if (!ok) throw new Error(data?.message || data?.error || `HTTP ${http}`);
      setPkg(data.package || null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-cyan-400/80">
          {uiCopy.knowledge(lang, "eyebrow")}
        </p>
        <h1 className="text-3xl font-semibold text-white">{uiCopy.knowledge(lang, "title")}</h1>
        <p className="text-gray-400 max-w-3xl">
          {uiCopy.knowledge(lang, "blurb")}{" "}
          <a href="/create" className="text-cyan-400 hover:underline">
            {uiCopy.knowledge(lang, "createLink")}
          </a>
          .
        </p>
      </header>

      {error && (
        <div className="rounded-lg border border-red-800 bg-red-950/40 px-4 py-3 text-red-200 text-sm">
          {error}
        </div>
      )}

      {status && (
        <section className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-gray-700 bg-gray-800/60 p-4">
            <div className="text-xs text-gray-500">{uiCopy.knowledge(lang, "product")}</div>
            <div className="text-lg text-white">{status.product}</div>
            <div className="text-sm text-gray-400">{status.engineVersion}</div>
          </div>
          <div className="rounded-xl border border-gray-700 bg-gray-800/60 p-4">
            <div className="text-xs text-gray-500">{uiCopy.knowledge(lang, "taxonomy")}</div>
            <div className="text-lg text-white">{status.domainCount}</div>
            <div className="text-sm text-gray-400">v{status.taxonomyVersion}</div>
          </div>
          <div className="rounded-xl border border-gray-700 bg-gray-800/60 p-4">
            <div className="text-xs text-gray-500">{uiCopy.knowledge(lang, "inventory")}</div>
            <div className="text-sm text-gray-300">
              A {status.inventoryCounts.A ?? 0} · B {status.inventoryCounts.B ?? 0} · C{" "}
              {status.inventoryCounts.C ?? 0} · E {status.inventoryCounts.E ?? 0}
            </div>
            <div className="text-xs text-amber-300/90 mt-2">{status.honesty}</div>
          </div>
        </section>
      )}

      <section className="rounded-xl border border-gray-700 bg-gray-800/40 p-4 space-y-4">
        <h2 className="text-lg text-white">{uiCopy.knowledge(lang, "workflow")}</h2>
        <div className="flex flex-col md:flex-row gap-3 flex-wrap">
          <input
            className="flex-1 min-w-[12rem] rounded-lg bg-gray-900 border border-gray-600 px-3 py-2 text-white"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={uiCopy.knowledge(lang, "placeholderQuery")}
          />
          <input
            className="md:w-64 rounded-lg bg-gray-900 border border-gray-600 px-3 py-2 text-white"
            value={arrayText}
            onChange={(e) => setArrayText(e.target.value)}
            placeholder="11, 18, 24, …"
          />
          <input
            className="md:w-28 rounded-lg bg-gray-900 border border-gray-600 px-3 py-2 text-white"
            value={targetText}
            onChange={(e) => setTargetText(e.target.value)}
            placeholder={uiCopy.knowledge(lang, "placeholderTarget")}
            title={uiCopy.knowledge(lang, "targetTitle")}
          />
          <button
            type="button"
            disabled={busy}
            onClick={runWorkflow}
            className="rounded-lg bg-cyan-700 hover:bg-cyan-600 disabled:opacity-50 px-4 py-2 text-white text-sm font-medium"
          >
            {busy ? uiCopy.knowledge(lang, "runBusy") : uiCopy.knowledge(lang, "runIdle")}
          </button>
        </div>
        <p className="text-xs text-gray-500">{uiCopy.knowledge(lang, "enginesHint")}</p>
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            className="rounded border border-gray-600 px-2 py-1 text-gray-300 hover:border-cyan-600"
            onClick={() => {
              setQuery("merge sort");
              setArrayText("38, 27, 43, 3, 9, 82, 10");
              setTargetText("");
            }}
          >
            {uiCopy.knowledge(lang, "demoMerge")}
          </button>
          <button
            type="button"
            className="rounded border border-gray-600 px-2 py-1 text-gray-300 hover:border-cyan-600"
            onClick={() => {
              setQuery("bubble sort");
              setArrayText("5, 1, 4, 2");
              setTargetText("");
            }}
          >
            {uiCopy.knowledge(lang, "demoBubble")}
          </button>
          <button
            type="button"
            className="rounded border border-gray-600 px-2 py-1 text-gray-300 hover:border-cyan-600"
            onClick={() => {
              setQuery("binary search");
              setArrayText("11, 18, 24, 37, 45, 58, 63, 79");
              setTargetText("24");
            }}
          >
            {uiCopy.knowledge(lang, "demoBinary")}
          </button>
        </div>
      </section>

      {pkg && (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-gray-700 bg-gray-800/50 p-4 space-y-3">
            <h3 className="text-white font-medium">
              {pkg.knowledgeObject.title}{" "}
              <span className="text-xs text-cyan-400">({pkg.knowledgeObject.kind})</span>
            </h3>
            <p className="text-sm text-gray-300">{pkg.knowledgeObject.definition}</p>
            <div className="text-xs text-gray-500">
              {uiCopy.knowledge(lang, "teacherLevel")}: {pkg.teachingPlan.level}
            </div>
            <p className="text-sm text-gray-400">{pkg.teachingPlan.explanation}</p>
            <div className="grid gap-2 text-xs">
              <div>
                <span className="text-gray-500">{uiCopy.knowledge(lang, "known")}: </span>
                {pkg.teachingPlan.whatIsKnown.join(" · ")}
              </div>
              <div>
                <span className="text-gray-500">{uiCopy.knowledge(lang, "assumed")}: </span>
                {pkg.teachingPlan.whatIsAssumed.join(" · ") || "—"}
              </div>
              <div>
                <span className="text-gray-500">{uiCopy.knowledge(lang, "simplified")}: </span>
                {pkg.teachingPlan.whatIsSimplified.join(" · ")}
              </div>
              <div>
                <span className="text-amber-400/90">{uiCopy.knowledge(lang, "outOfScope")}: </span>
                {pkg.teachingPlan.outOfScope.join(" · ")}
              </div>
            </div>
            <div className="text-xs text-gray-500">
              {uiCopy.knowledge(lang, "videoCompat")}: {pkg.videoCompat.topicSuggestion}
            </div>
          </div>
          <div className="rounded-xl border border-gray-700 bg-gray-800/50 p-4 space-y-3">
            <h3 className="text-white font-medium">{uiCopy.knowledge(lang, "execution")}</h3>
            {pkg.execution ? (
              <>
                <div className="text-xs text-gray-500">
                  {pkg.execution.engineId} · fixturePass={String(pkg.execution.fixturePass)} · steps=
                  {pkg.execution.steps.length}
                </div>
                <div className="text-sm text-gray-300">
                  In {JSON.stringify(pkg.execution.input)} → out {JSON.stringify(pkg.execution.output)}
                </div>
                <ol className="max-h-72 overflow-auto text-xs font-mono space-y-1 text-gray-400">
                  {pkg.execution.steps.map((s) => (
                    <li key={s.stepIndex}>
                      #{s.stepIndex} {s.label}: [{(s.state.array || []).join(", ")}]
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <p className="text-sm text-gray-500">{uiCopy.knowledge(lang, "noEngine")}</p>
            )}
            <div className="text-xs text-amber-300/80">
              {uiCopy.knowledge(lang, "notImplemented")}: {pkg.honesty.notImplemented.join(", ")}
            </div>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg text-white">
          {status?.domainCount != null
            ? uiCopy.knowledge(lang, "domainsCount", { n: status.domainCount })
            : uiCopy.knowledge(lang, "domainsTitle")}
        </h2>
        <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
          {domains.map((d) => (
            <div key={d.id} className="rounded-lg border border-gray-700 bg-gray-900/50 p-3">
              <div className="text-xs text-cyan-500/80">{d.number}</div>
              <div className="text-sm text-white">{d.title}</div>
              <div className="text-xs text-gray-500 mt-1 line-clamp-3">{d.summary}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg text-white">{uiCopy.knowledge(lang, "objectsTitle")}</h2>
        <ul className="text-sm text-gray-300 space-y-1">
          {objects.map((o) => (
            <li key={o.id}>
              <span className="text-cyan-400">{o.kind}</span> — {o.title}{" "}
              <span className="text-gray-600">({o.id})</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-gray-500">{uiCopy.knowledge(lang, "objectsFoot")}</p>
      </section>
    </div>
  );
}
