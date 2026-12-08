"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { Badge, Button, EmptyState, ErrorBanner, Input, LoadingBlock, Panel } from "@/components/ui";

type TaxonomyDomain = {
  id: string;
  number: string;
  title: string;
  summary: string;
  subdomains?: Array<{
    topics?: Array<{ knowledgeObjectIds?: string[]; simulationCapable?: boolean }>;
  }>;
};

type ObjectSummary = {
  id: string;
  title: string;
  kind: string;
  domainId: string;
  verificationStatus: string;
  tags: string[];
};

type TeacherStatus = {
  milestone?: string;
  features?: { offlineDeterministic?: boolean };
};

type GraphStatus = {
  stats?: { nodes: number; edges: number; verified: number };
};

export default function KnowledgeUniverseHome() {
  const router = useRouter();
  const [domains, setDomains] = useState<TaxonomyDomain[]>([]);
  const [objects, setObjects] = useState<ObjectSummary[]>([]);
  const [teacher, setTeacher] = useState<TeacherStatus | null>(null);
  const [graph, setGraph] = useState<GraphStatus | null>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [tax, objs, teach, g] = await Promise.all([
          fetch("/api/knowledge/taxonomy", { cache: "no-store" }),
          fetch("/api/knowledge/objects", { cache: "no-store" }),
          fetch("/api/teacher/status", { cache: "no-store" }),
          fetch("/api/graph/status", { cache: "no-store" }),
        ]);
        const t = await parseFetchJson<{ domains?: TaxonomyDomain[]; error?: string }>(tax);
        const o = await parseFetchJson<{ objects?: ObjectSummary[]; error?: string }>(objs);
        const te = await parseFetchJson<TeacherStatus & { error?: string }>(teach);
        const gs = await parseFetchJson<GraphStatus & { error?: string }>(g);
        if (cancelled) return;
        if (!t.ok) throw new Error(t.data?.error || `taxonomy HTTP ${t.status}`);
        if (!o.ok) throw new Error(o.data?.error || `objects HTTP ${o.status}`);
        setDomains(t.data?.domains || []);
        setObjects(o.data?.objects || []);
        if (te.ok) setTeacher(te.data as TeacherStatus);
        if (gs.ok) setGraph(gs.data as GraphStatus);
        setError(null);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const interactive = useMemo(() => {
    const ids = new Set<string>();
    for (const d of domains) {
      for (const sd of d.subdomains || []) {
        for (const topic of sd.topics || []) {
          if (topic.simulationCapable) {
            for (const id of topic.knowledgeObjectIds || []) ids.add(id);
          }
        }
      }
    }
    return objects.filter((o) => ids.has(o.id));
  }, [domains, objects]);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const query = q.trim();
    router.push(query ? `/explore?q=${encodeURIComponent(query)}` : "/explore");
  };

  return (
    <div className="ku-fade-in space-y-16 pb-16">
      <section className="relative -mx-4 sm:-mx-6 overflow-hidden ku-hero-mesh border-b border-ku-border">
        <div className="ku-container py-14 sm:py-20 max-w-4xl">
          <p className="text-[11px] uppercase tracking-[0.28em] text-ku-accentText mb-4">
            Universal Science · Algorithms · Interactive Learning
          </p>
          <h1 className="ku-display text-4xl sm:text-6xl leading-[1.05] text-ku-text">
            AI Knowledge Universe
          </h1>
          <p className="mt-5 text-lg text-ku-muted max-w-2xl leading-relaxed">
            Explore grounded knowledge, learn with an AI teacher, and follow evidence — not
            decorative dashboards.
          </p>
          <form onSubmit={onSearch} className="mt-8 flex flex-col sm:flex-row gap-3 max-w-xl">
            <label className="sr-only" htmlFor="home-search">
              Search knowledge
            </label>
            <Input
              id="home-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search concepts, algorithms, theories…"
              className="flex-1"
            />
            <Button type="submit">Explore Knowledge</Button>
          </form>
          <div className="mt-5 flex flex-wrap gap-3">
            <a href="/teacher">
              <Button variant="secondary" type="button">
                Start Learning
              </Button>
            </a>
            <a href="/graph" className="text-sm text-ku-muted hover:text-ku-accentText self-center px-2">
              Open Knowledge Graph →
            </a>
          </div>
        </div>
      </section>

      {error ? <ErrorBanner message={error} /> : null}
      {loading ? <LoadingBlock label="Loading taxonomy and knowledge objects…" /> : null}

      <section className="space-y-4">
        <div>
          <h2 className="ku-display text-2xl text-ku-text">Explore the Universe</h2>
          <p className="text-sm text-ku-muted mt-1">
            Domains from the live taxonomy backend — not a hardcoded marketing list.
          </p>
        </div>
        {domains.length === 0 && !loading ? (
          <EmptyState title="No domains available" detail="Taxonomy API returned an empty list." />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {domains.map((d) => (
              <a
                key={d.id}
                href={`/explore?domain=${encodeURIComponent(d.id)}`}
                className="group block rounded-xl border border-ku-border bg-ku-surface/40 px-4 py-4 hover:border-ku-accent/40 transition"
              >
                <div className="text-[11px] ku-mono text-ku-faint">{d.number}</div>
                <div className="mt-1 font-medium text-ku-text group-hover:text-ku-accentText">
                  {d.title}
                </div>
                <p className="mt-2 text-sm text-ku-muted line-clamp-3">{d.summary}</p>
              </a>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="ku-display text-2xl text-ku-text">Featured Knowledge</h2>
          <p className="text-sm text-ku-muted mt-1">Seeded knowledge objects from the catalog.</p>
        </div>
        {objects.length === 0 && !loading ? (
          <EmptyState title="No knowledge objects" detail="Catalog is empty or API unavailable." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {objects.map((o) => (
              <a
                key={o.id}
                href={`/knowledge/${encodeURIComponent(o.id)}`}
                className="rounded-xl border border-ku-border px-4 py-4 hover:bg-ku-surface2/40 transition"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-medium text-ku-text">{o.title}</div>
                    <div className="text-xs text-ku-faint mt-1 ku-mono">
                      {o.kind} · {o.domainId}
                    </div>
                  </div>
                  <Badge tone="neutral">{o.verificationStatus}</Badge>
                </div>
                {o.tags?.length ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {o.tags.slice(0, 4).map((t) => (
                      <span key={t} className="text-[11px] text-ku-muted">
                        #{t}
                      </span>
                    ))}
                  </div>
                ) : null}
              </a>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="ku-display text-2xl text-ku-text">Interactive Discoveries</h2>
          <p className="text-sm text-ku-muted mt-1">
            Only topics marked simulationCapable in taxonomy with a real knowledge object.
          </p>
        </div>
        {interactive.length === 0 ? (
          <EmptyState
            title="No interactive modules listed"
            detail="When simulationCapable topics gain objects, they appear here. M30.5 engines are not claimed."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {interactive.map((o) => (
              <a
                key={o.id}
                href={`/knowledge/${encodeURIComponent(o.id)}`}
                className="rounded-xl border border-ku-accent/25 bg-ku-accentDim px-4 py-4"
              >
                <div className="font-medium text-ku-accentText">{o.title}</div>
                <div className="text-xs text-ku-muted mt-1">Open knowledge detail / workflow</div>
              </a>
            ))}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel>
          <h2 className="ku-display text-xl text-ku-text">Learning</h2>
          <p className="mt-2 text-sm text-ku-muted">
            AI Teacher plans lessons from knowledge graph and research context when available.
            Progress is never invented.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a href="/teacher">
              <Button type="button">Open AI Teacher</Button>
            </a>
            {teacher?.milestone ? (
              <Badge tone="accent">{teacher.milestone}</Badge>
            ) : (
              <Badge tone="warn">Teacher status unavailable</Badge>
            )}
          </div>
        </Panel>
        <Panel>
          <h2 className="ku-display text-xl text-ku-text">Research & Graph</h2>
          <p className="mt-2 text-sm text-ku-muted">
            Citations and relationships stay provenance-aware. Unverified edges stay labeled.
          </p>
          <div className="mt-4 flex flex-wrap gap-3 text-sm text-ku-muted">
            <a href="/research" className="hover:text-ku-accentText">
              Research Library →
            </a>
            <a href="/graph" className="hover:text-ku-accentText">
              Graph Explorer →
            </a>
            {graph?.stats ? (
              <span className="ku-mono text-xs text-ku-faint">
                nodes={graph.stats.nodes} edges={graph.stats.edges} verified={graph.stats.verified}
              </span>
            ) : null}
          </div>
        </Panel>
      </section>
    </div>
  );
}
