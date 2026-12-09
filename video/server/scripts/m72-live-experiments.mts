/**
 * M7.2 Phase Q — Live Research Experiments Harness (6 Real Domain Experiments)
 *
 * Calls the LIVE local backend at http://127.0.0.1:3000/api/v1/research/*
 * using REAL free scholarly APIs (OpenAlex, Crossref, arXiv, PubMed, Wikipedia)
 * with offline=false and persist=true. Zero fabricated records.
 */

import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BACKEND_URL || "http://127.0.0.1:3000";

const EXPERIMENTS = [
  {
    code: "A",
    label: "Mathematics",
    topic: "Fourier Series and Signal Reconstruction",
    providers: ["openalex", "arxiv", "crossref", "wikipedia"],
  },
  {
    code: "B",
    label: "Physics",
    topic: "Spacetime Curvature and General Relativity",
    providers: ["openalex", "arxiv", "crossref", "wikipedia"],
  },
  {
    code: "C",
    label: "Biology",
    topic: "Photosynthesis and Cellular Energy Conversion",
    providers: ["openalex", "pubmed", "crossref", "wikipedia"],
  },
  {
    code: "D",
    label: "Chemistry",
    topic: "Molecular Orbitals and Chemical Bonding",
    providers: ["openalex", "crossref", "arxiv", "wikipedia"],
  },
  {
    code: "E",
    label: "Computer Science",
    topic: "Neural Network Backpropagation",
    providers: ["openalex", "arxiv", "crossref", "wikipedia"],
  },
  {
    code: "F",
    label: "Interdisciplinary",
    topic: "Information Theory, Entropy and Biological Systems",
    providers: ["openalex", "arxiv", "pubmed", "wikipedia"],
  },
] as const;

async function main() {
  // 1. Mint real owner JWT via /api/auth/token
  const tokRes = await fetch(`${BASE}/api/auth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId: "m72-live-exp-owner", email: "m72@local.test", role: "owner" }),
  });
  if (!tokRes.ok) {
    throw new Error(`Failed to mint JWT token: HTTP ${tokRes.status} ${await tokRes.text()}`);
  }
  const tokJson = (await tokRes.json()) as { token: string };
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${tokJson.token}`,
  };

  // 2. Verify live provider catalog
  const provRes = await fetch(`${BASE}/api/v1/research/providers`, { headers });
  const provJson = (await provRes.json()) as any;
  console.log(`Live /api/v1/research/providers -> HTTP ${provRes.status} (${provJson?.data?.providers?.length ?? 0} providers)`);

  const results: any[] = [];

  for (const exp of EXPERIMENTS) {
    const t0 = Date.now();
    console.log(`\n[Experiment ${exp.code} — ${exp.label}] Running live research for "${exp.topic}"...`);
    const res = await fetch(`${BASE}/api/v1/research/runs`, {
      method: "POST",
      headers: {
        ...headers,
        "Idempotency-Key": `m72-live-exp-${exp.code}-${Date.now()}`,
      },
      body: JSON.stringify({
        topic: exp.topic,
        research_depth: "STANDARD",
        providers: [...exp.providers],
        max_sources_per_task: 4,
        max_concurrency: 2,
        offline: false,
        persist: true,
      }),
    });
    const json = (await res.json()) as any;
    const elapsedMs = Date.now() - t0;
    if (!res.ok || !json?.data?.run) {
      console.error(`  FAILED HTTP ${res.status}:`, JSON.stringify(json));
      results.push({ code: exp.code, label: exp.label, topic: exp.topic, ok: false, status: res.status, elapsed_ms: elapsedMs, error: json });
      continue;
    }

    const run = json.data.run;
    // Verify sub-endpoints + non-destructive annotation on first run
    let subChecks: Record<string, number> = {};
    if (exp.code === "A") {
      for (const sub of ["plan", "sources", "evidence", "claims", "contradictions", "compare", "gaps", "synthesis"]) {
        const sr = await fetch(`${BASE}/api/v1/research/runs/${encodeURIComponent(run.research_run_id)}/${sub}`, { headers });
        subChecks[sub] = sr.status;
      }
      if (run.sources?.[0]?.source_id) {
        const annRes = await fetch(
          `${BASE}/api/v1/research/runs/${encodeURIComponent(run.research_run_id)}/sources/${encodeURIComponent(run.sources[0].source_id)}/annotate`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({ note: "Live M7.2 Phase Q experiment verification note" }),
          }
        );
        subChecks["annotate"] = annRes.status;
      }
    }

    const retrievalCounts: Record<string, number> = {};
    for (const s of run.sources || []) {
      retrievalCounts[s.retrieval_status] = (retrievalCounts[s.retrieval_status] || 0) + 1;
    }

    const summary = {
      code: exp.code,
      label: exp.label,
      topic: exp.topic,
      ok: true,
      http_status: res.status,
      elapsed_ms: elapsedMs,
      research_run_id: run.research_run_id,
      research_plan_id: run.plan.research_plan_id,
      topic_id: run.plan.topic_id,
      primary_domain: run.plan.domain,
      secondary_domains: run.plan.secondary_domains,
      m62_dag_valid: run.task_dag.dag_valid,
      m62_workflow_id: run.task_dag.m62_workflow_id,
      research_question_count: run.plan.research_questions.length,
      task_ids: run.tasks.map((t: any) => t.task_id),
      task_statuses: run.tasks.map((t: any) => ({ task_id: t.task_id, status: t.status, queries: t.search_queries, discovered: t.discovered_source_ids.length })),
      source_count: run.sources.length,
      independent_source_count: run.sources.filter((s: any) => !s.duplicate_of_source_id).length,
      retrieval_statuses: retrievalCounts,
      sample_sources: run.sources.slice(0, 6).map((s: any) => ({
        source_id: s.source_id,
        title: s.title,
        provider: s.provider,
        category: s.source_category,
        retrieval_status: s.retrieval_status,
        inspected_scope: s.extracted?.inspected_scope ?? "NONE",
        doi: s.doi,
        url: s.url,
        publication_date: s.publication_date,
        access_date: s.access_date,
      })),
      evidence_count: run.evidence.length,
      sample_evidence: run.evidence.slice(0, 3).map((e: any) => ({
        evidence_id: e.evidence_id,
        source_id: e.source_id,
        type: e.evidence_type,
        scope: e.evidence_scope,
        location: e.data_location,
        quote: e.exact_quote_or_paraphrase.slice(0, 180),
      })),
      claim_count: run.claims.length,
      claim_statuses: run.claims.reduce((acc: Record<string, number>, c: any) => {
        acc[c.verification_status] = (acc[c.verification_status] || 0) + 1;
        return acc;
      }, {}),
      contradiction_count: run.contradictions.length,
      contradictions: run.contradictions.slice(0, 3),
      knowledge_gaps: run.completeness.knowledge_gaps,
      completeness_status: run.completeness.overall_status,
      questions_answered: run.completeness.questions_answered.length,
      questions_partially_answered: run.completeness.questions_partially_answered.length,
      questions_unanswered: run.completeness.questions_unanswered.length,
      citation_validation: run.completeness.citation_validation,
      document_id: run.document.document_id,
      executive_summary: run.document.executive_summary.text,
      persistence: run.persistence,
      sub_endpoint_checks: subChecks,
    };

    console.log(
      `  OK (${elapsedMs}ms) · run=${summary.research_run_id} · domain=${summary.primary_domain} · sources=${summary.source_count} (${summary.independent_source_count} indep) · evidence=${summary.evidence_count} · claims=${summary.claim_count} · contras=${summary.contradiction_count} · completeness=${summary.completeness_status} · citationsValid=${summary.citation_validation.valid} · m64=${summary.persistence.m64_artifact_id}`
    );
    results.push(summary);
  }

  const outPath = path.resolve("data/m72_live_experiments_evidence.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        milestone: "M7.2",
        executed_at: new Date().toISOString(),
        backend_url: BASE,
        providers_catalog_count: provJson?.data?.providers?.length ?? 0,
        experiments_total: results.length,
        experiments_succeeded: results.filter((r) => r.ok).length,
        experiments: results,
      },
      null,
      2
    ),
    "utf8"
  );
  console.log(`\nSaved live evidence to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
