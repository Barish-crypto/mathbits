"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { parseFetchJson } from "@/lib/parseFetchJson";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingBlock,
  PageHeader,
  Panel,
  verificationTone,
} from "@/components/ui";

type TaxonomyDomain = { id: string; title: string; number: string; summary: string };

type ObjectSummary = {
  id: string;
  title: string;
  kind: string;
  domainId: string;
  verificationStatus: string;
  tags: string[];
};

type GraphHit = {
  ambiguous?: boolean;
  candidates?: Array<{
    node: { id: string; canonicalName: string; description?: string; nodeType?: string };
    match?: string;
  }>;
};

const HISTORY_KEY = "ku-explore-history-v1";

export default function ExplorePage() {
  const params = useSearchParams();
  const router = useRouter();
  const initialQ = params.get("q") || "";
  const initialDomain = params.get("domain") || "";

  const [q, setQ] = useState(initialQ);
  const [domain, setDomain] = useState(initialDomain);
  const [domains, setDomains] = useState<TaxonomyDomain[]>([]);
  const [objects, setObjects] = useState<ObjectSummary[]>([]);
  const [graphHit, setGraphHit] = useState<GraphHit | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (raw) setHistory(JSON.parse(raw) as string[]);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const tax = await fetch("/api/knowledge/taxonomy", { cache: "no-store" });
      const t = await parseFetchJson<{ domains?: TaxonomyDomain[] }>(tax);
      if (!cancelled && t.ok) setDomains(t.data?.domains || []);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const runSearch = async (query: string, domainId: string) => {
    setBusy(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (query.trim()) qs.set("q", query.trim());
      const objRes = await fetch(`/api/knowledge/objects?${qs.toString()}`, { cache: "no-store" });
      const objJson = await parseFetchJson<{ objects?: ObjectSummary[]; error?: string }>(objRes);
      if (!objJson.ok) throw new Error(objJson.data?.error || `objects HTTP ${objJson.status}`);
      let list = objJson.data?.objects || [];
      if (domainId) list = list.filter((o) => o.domainId === domainId);
      setObjects(list);

      if (query.trim()) {
        const gRes = await fetch(`/api/graph/resolve?q=${encodeURIComponent(query.trim())}`, {
          cache: "no-store",
        });
        const gJson = await parseFetchJson<GraphHit & { error?: string }>(gRes);
        setGraphHit(gJson.ok ? (gJson.data as GraphHit) : null);
        const next = [query.trim(), ...history.filter((h) => h !== query.trim())].slice(0, 8);
        setHistory(next);
        try {
          localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
        } catch {
          /* privacy: local only */
        }
      } else {
        setGraphHit(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setObjects([]);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void runSearch(initialQ, initialDomain);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQ, initialDomain]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (q.trim()) qs.set("q", q.trim());
    if (domain) qs.set("domain", domain);
    router.push(`/explore?${qs.toString()}`);
  };

  const domainTitle = useMemo(
    () => domains.find((d) => d.id === domain)?.title,
    [domains, domain]
  );

  return (
    <div className="space-y-8 ku-fade-in">
      <PageHeader
        eyebrow="Discovery"
        title="Explore"
        description="Search knowledge objects and resolve graph aliases against live backends. No synthetic results."
      />

      <Panel>
        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Concepts, algorithms, theories…"
              aria-label="Search query"
            />
            <Button type="submit" disabled={busy}>
              {busy ? "Searching…" : "Search"}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <label className="text-xs text-ku-faint" htmlFor="domain-filter">
              Domain
            </label>
            <select
              id="domain-filter"
              className="rounded-lg bg-ku-elevated border border-ku-border px-3 py-2 text-sm text-ku-text min-h-[44px]"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
            >
              <option value="">All domains</option>
              {domains.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.number}. {d.title}
                </option>
              ))}
            </select>
            {domainTitle ? <Badge tone="accent">{domainTitle}</Badge> : null}
          </div>
        </form>
        {history.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <span className="text-ku-faint">Recent (this browser):</span>
            {history.map((h) => (
              <button
                key={h}
                type="button"
                className="rounded-md border border-ku-border px-2 py-1 text-ku-muted hover:text-ku-text"
                onClick={() => {
                  setQ(h);
                  router.push(`/explore?q=${encodeURIComponent(h)}${domain ? `&domain=${domain}` : ""}`);
                }}
              >
                {h}
              </button>
            ))}
            <button
              type="button"
              className="text-ku-faint hover:text-ku-danger"
              onClick={() => {
                setHistory([]);
                localStorage.removeItem(HISTORY_KEY);
              }}
            >
              Clear history
            </button>
          </div>
        ) : null}
      </Panel>

      {error ? <ErrorBanner message={error} /> : null}
      {busy ? <LoadingBlock label="Querying knowledge + graph…" /> : null}

      {graphHit?.candidates?.[0]?.node ? (
        <Panel>
          <h2 className="text-sm uppercase tracking-widest text-ku-faint">
            Graph resolve{graphHit.ambiguous ? " (ambiguous)" : ""}
          </h2>
          <a
            href={`/graph?q=${encodeURIComponent(graphHit.candidates[0].node.canonicalName)}`}
            className="mt-2 block font-medium text-ku-accentText hover:underline"
          >
            {graphHit.candidates[0].node.canonicalName}
          </a>
          <p className="text-sm text-ku-muted mt-1">
            {graphHit.candidates[0].node.description || graphHit.candidates[0].node.nodeType}
          </p>
        </Panel>
      ) : null}

      {!busy && objects.length === 0 ? (
        <EmptyState
          title="No matching knowledge objects"
          detail="Try another query, clear the domain filter, or open Knowledge Studio for the educational workflow."
          action={
            <a href="/knowledge">
              <Button variant="secondary">Knowledge Studio</Button>
            </a>
          }
        />
      ) : (
        <ul className="space-y-3">
          {objects.map((o) => (
            <li key={o.id}>
              <a
                href={`/knowledge/${encodeURIComponent(o.id)}`}
                className="block rounded-xl border border-ku-border px-4 py-4 hover:bg-ku-surface2/50 transition"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium text-ku-text">{o.title}</div>
                    <div className="text-xs ku-mono text-ku-faint mt-1">
                      {o.kind} · {o.domainId}
                    </div>
                  </div>
                  <Badge tone={verificationTone(o.verificationStatus)}>{o.verificationStatus}</Badge>
                </div>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
