/**
 * End-to-end research intelligence workflow with inspectable intermediate records.
 */
import { randomUUID } from "node:crypto";
import { discoverSources } from "./adapters/registry.js";
import { extractClaims } from "./claims.js";
import { detectContradictions } from "./contradict.js";
import { buildEvidence } from "./evaluate.js";
import { detectDuplicateSources, ingestSources } from "./ingest.js";
import { planResearch } from "./planner.js";
import { saveResearchJob } from "./store.js";
import { synthesizeReport } from "./synthesize.js";
import { buildTeacherResearchContext } from "./teacherBridge.js";
import type { DiscoveryOptions } from "./adapters/registry.js";
import type { ResearchJob, ResearchJobProgress, ResearchJobStatus } from "./types.js";
import { RESEARCH_ENGINE_VERSION, RESEARCH_PACKAGE_VERSION } from "./types.js";
import { verifyClaims } from "./verify.js";

function pushProgress(job: ResearchJob, stage: ResearchJobStatus, detail: string): void {
  const at = new Date().toISOString();
  job.status = stage;
  job.updatedAt = at;
  job.progress.push({ stage, detail, at });
}

export interface RunResearchOptions extends DiscoveryOptions {
  query: string;
  persist?: boolean;
}

export async function runResearchJob(opts: RunResearchOptions): Promise<ResearchJob> {
  const createdAt = new Date().toISOString();
  const plan = planResearch(opts.query);
  const job: ResearchJob = {
    jobId: `research-${randomUUID()}`,
    version: RESEARCH_PACKAGE_VERSION,
    engineVersion: RESEARCH_ENGINE_VERSION,
    query: opts.query.trim(),
    status: "planned",
    progress: [{ stage: "planned", detail: `Plan ${plan.id} for ${plan.subject}`, at: createdAt }],
    plan,
    sources: [],
    documents: [],
    claims: [],
    evidence: [],
    verifications: [],
    contradictions: [],
    report: null,
    createdAt,
    updatedAt: createdAt,
  };

  try {
    pushProgress(job, "discovering", "Source discovery (local corpus + optional live adapters)");
    const discovery = await discoverSources(plan, {
      offline: opts.offline,
      fetchImpl: opts.fetchImpl,
      preferLocalOnly: opts.preferLocalOnly,
    });
    job.sources = discovery.sources;
    if (discovery.errors.length) {
      pushProgress(job, "discovering", `Discovery notes: ${discovery.errors.join("; ")}`);
    }

    pushProgress(job, "ingesting", "Building document records; tracking inspected scope");
    const dups = detectDuplicateSources(job.sources);
    job.documents = ingestSources(job.sources);
    if (dups.length) {
      pushProgress(job, "ingesting", `Duplicate keys detected: ${dups.join(", ")}`);
    }

    pushProgress(job, "extracting", "Claim extraction from passages/abstracts");
    job.claims = extractClaims(plan, job.sources);
    job.evidence = buildEvidence(plan, job.claims, job.sources);

    pushProgress(job, "verifying", "Cross-source verification + contradictions");
    job.verifications = verifyClaims(job.claims, job.evidence, job.sources);
    job.contradictions = detectContradictions(job.claims, job.verifications);

    pushProgress(job, "synthesizing", "Research report synthesis with labeled origins");
    job.report = synthesizeReport({
      plan,
      sources: job.sources,
      claims: job.claims,
      verifications: job.verifications,
      contradictions: job.contradictions,
      liveAdaptersUsed: discovery.liveAdaptersUsed,
      offlineFallback: discovery.offlineFallback,
    });
    job.teacherContext = buildTeacherResearchContext(job);

    pushProgress(
      job,
      "completed",
      `Done: ${job.sources.length} sources, ${job.claims.length} claims, ${job.contradictions.length} contradictions`
    );
  } catch (e) {
    job.error = e instanceof Error ? e.message : String(e);
    pushProgress(job, "failed", job.error);
  }

  if (opts.persist !== false) saveResearchJob(job);
  return job;
}
