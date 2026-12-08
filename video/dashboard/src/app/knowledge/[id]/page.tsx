"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { parseFetchJson } from "@/lib/parseFetchJson";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  PageHeader,
  Panel,
  verificationTone,
} from "@/components/ui";

type Evidence = {
  title?: string;
  verificationStatus?: string;
  confidence?: string;
  claimSupported?: string;
  urlOrIdentifier?: string;
  limitations?: string;
};

type KnowledgeObject = {
  id: string;
  title: string;
  kind: string;
  domainId: string;
  definition?: string;
  explanation?: string;
  verificationStatus?: string;
  tags?: string[];
  prerequisites?: string[];
  assumptions?: string[];
  constraints?: string[];
  scientificLimitations?: string[];
  learningObjectives?: Array<{ text: string }>;
  evidence?: Evidence[];
  relations?: Array<{ targetId: string; relation: string }>;
  pseudocode?: string;
  complexity?: { time?: string; space?: string; notes?: string };
  preconditions?: string[];
  postconditions?: string[];
  mathematicalFormulation?: string;
  validityDomain?: string;
  coreClaims?: string[];
  stages?: string[];
  simulationSpecId?: string;
};

function ListBlock({ title, items }: { title: string; items?: string[] }) {
  if (!items?.length) return null;
  return (
    <Panel className="space-y-2">
      <h2 className="text-sm uppercase tracking-widest text-ku-faint">{title}</h2>
      <ul className="list-disc pl-5 space-y-1 text-sm text-ku-text">
        {items.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    </Panel>
  );
}

export default function KnowledgeDetailPage() {
  const params = useParams();
  const id = String(params?.id || "");
  const [obj, setObj] = useState<KnowledgeObject | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/knowledge/objects/${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        const { ok, status, data } = await parseFetchJson<{
          object?: KnowledgeObject;
          error?: string;
        }>(res);
        if (!ok) throw new Error(data?.error || `HTTP ${status}`);
        if (!cancelled) {
          setObj(data.object || null);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setObj(null);
          setError(e instanceof Error ? e.message : String(e));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) return <LoadingBlock label="Loading knowledge object…" />;
  if (error) return <ErrorBanner message={error} />;
  if (!obj) {
    return (
      <EmptyState
        title="Knowledge object not found"
        detail={`No object for id “${id}”.`}
        action={
          <a href="/explore">
            <Button variant="secondary">Back to Explore</Button>
          </a>
        }
      />
    );
  }

  return (
    <article className="space-y-6 ku-fade-in max-w-3xl">
      <PageHeader
        eyebrow={`${obj.kind} · ${obj.domainId}`}
        title={obj.title}
        description={obj.definition}
        actions={
          <>
            <Badge tone={verificationTone(obj.verificationStatus)}>
              {obj.verificationStatus || "UNVERIFIED"}
            </Badge>
            <a href="/teacher">
              <Button type="button">Ask AI Teacher</Button>
            </a>
            <a href="/knowledge">
              <Button type="button" variant="secondary">
                Knowledge Studio
              </Button>
            </a>
          </>
        }
      />

      {obj.tags?.length ? (
        <div className="flex flex-wrap gap-2 text-xs text-ku-muted">
          {obj.tags.map((t) => (
            <span key={t}>#{t}</span>
          ))}
        </div>
      ) : null}

      {obj.explanation ? (
        <Panel className="space-y-2">
          <h2 className="text-sm uppercase tracking-widest text-ku-faint">Explanation</h2>
          <p className="leading-relaxed text-ku-text whitespace-pre-wrap">{obj.explanation}</p>
        </Panel>
      ) : null}

      {obj.kind === "algorithm" && (obj.pseudocode || obj.complexity) ? (
        <Panel className="space-y-3">
          <h2 className="text-sm uppercase tracking-widest text-ku-faint">Algorithm</h2>
          {obj.complexity?.time ? (
            <p className="text-sm">
              <span className="text-ku-faint">Time: </span>
              <span className="ku-mono">{obj.complexity.time}</span>
            </p>
          ) : null}
          {obj.complexity?.space ? (
            <p className="text-sm">
              <span className="text-ku-faint">Space: </span>
              <span className="ku-mono">{obj.complexity.space}</span>
            </p>
          ) : null}
          {obj.pseudocode ? (
            <pre className="ku-mono text-xs overflow-x-auto rounded-lg bg-ku-elevated border border-ku-border p-3 whitespace-pre-wrap">
              {obj.pseudocode}
            </pre>
          ) : null}
        </Panel>
      ) : null}

      {obj.mathematicalFormulation ? (
        <Panel className="space-y-2">
          <h2 className="text-sm uppercase tracking-widest text-ku-faint">Mathematical form</h2>
          <pre className="ku-mono text-sm whitespace-pre-wrap">{obj.mathematicalFormulation}</pre>
          {obj.validityDomain ? (
            <p className="text-sm text-ku-muted">Validity: {obj.validityDomain}</p>
          ) : null}
        </Panel>
      ) : null}

      <ListBlock title="Learning objectives" items={obj.learningObjectives?.map((x) => x.text)} />
      <ListBlock title="Prerequisites" items={obj.prerequisites} />
      <ListBlock title="Assumptions" items={obj.assumptions} />
      <ListBlock title="Preconditions" items={obj.preconditions} />
      <ListBlock title="Postconditions" items={obj.postconditions} />
      <ListBlock title="Constraints" items={obj.constraints} />
      <ListBlock title="Scientific limitations" items={obj.scientificLimitations} />
      <ListBlock title="Core claims" items={obj.coreClaims} />
      <ListBlock title="Stages" items={obj.stages} />

      {obj.relations?.length ? (
        <Panel className="space-y-2">
          <h2 className="text-sm uppercase tracking-widest text-ku-faint">Related concepts</h2>
          <ul className="space-y-2 text-sm">
            {obj.relations.map((r) => (
              <li key={`${r.relation}-${r.targetId}`}>
                <span className="text-ku-faint">{r.relation}: </span>
                <a
                  className="text-ku-accentText hover:underline"
                  href={`/knowledge/${encodeURIComponent(r.targetId)}`}
                >
                  {r.targetId}
                </a>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {obj.evidence?.length ? (
        <Panel className="space-y-2">
          <h2 className="text-sm uppercase tracking-widest text-ku-faint">Evidence / sources</h2>
          <ul className="space-y-3 text-sm">
            {obj.evidence.map((e, i) => (
              <li key={`${e.title}-${i}`} className="border-t border-ku-border pt-3 first:border-0 first:pt-0">
                <div className="flex flex-wrap gap-2 items-center">
                  <span className="font-medium">{e.title || "Untitled source"}</span>
                  {e.verificationStatus ? (
                    <Badge tone={verificationTone(e.verificationStatus)}>{e.verificationStatus}</Badge>
                  ) : null}
                </div>
                {e.claimSupported ? (
                  <p className="text-ku-muted mt-1">Supports: {e.claimSupported}</p>
                ) : null}
                {e.urlOrIdentifier ? (
                  <p className="ku-mono text-xs text-ku-faint mt-1">{e.urlOrIdentifier}</p>
                ) : null}
                {e.limitations ? (
                  <p className="text-xs text-ku-warn mt-1">Limitation: {e.limitations}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {obj.simulationSpecId ? (
        <Panel>
          <h2 className="text-sm uppercase tracking-widest text-ku-faint">Simulation</h2>
          <p className="mt-2 text-sm text-ku-muted">
            Spec id <span className="ku-mono text-ku-text">{obj.simulationSpecId}</span> — run via
            Knowledge Studio workflow (no fake in-page simulator).
          </p>
          <a href="/knowledge" className="inline-block mt-3">
            <Button variant="secondary" type="button">
              Open Knowledge Studio
            </Button>
          </a>
        </Panel>
      ) : null}

      <div className="flex flex-wrap gap-3 text-sm">
        <a href="/explore" className="text-ku-accentText hover:underline">
          ← Explore
        </a>
        <a
          href={`/graph?q=${encodeURIComponent(obj.title)}`}
          className="text-ku-muted hover:text-ku-accentText"
        >
          View in Graph
        </a>
      </div>
    </article>
  );
}
