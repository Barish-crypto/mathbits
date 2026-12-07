/**
 * Bridge research evidence → M30.1 AI Teacher (uncertainty-preserving).
 */
import { buildTeachingPlan } from "../knowledge/teacher.js";
import { getKnowledgeObject } from "../knowledge/seed/catalog.js";
import type { ResearchJob, TeacherResearchContext } from "./types.js";
import type { SourceProvenance } from "../knowledge/types.js";

export function buildTeacherResearchContext(job: ResearchJob): TeacherResearchContext {
  const defClaims = job.claims.filter((c) => c.claimType === "definition").slice(0, 5);
  const statuses = [...new Set(job.verifications.map((v) => v.status))];
  const insufficient =
    !job.claims.length ||
    statuses.every((s) => s === "INSUFFICIENT_EVIDENCE" || s === "UNVERIFIED");

  const assumptions = [
    ...job.plan.prerequisites.map((p) => `Prerequisite concept: ${p}`),
    ...job.sources.flatMap((s) =>
      s.isPreprint ? ["Includes preprint sources — not peer-reviewed by default"] : []
    ),
  ].slice(0, 8);

  const limitations = [
    ...job.sources.flatMap((s) => s.limitations || []).slice(0, 6),
    ...job.contradictions.map((c) => c.summary),
  ];

  const koId = job.plan.relatedKnowledgeObjectIds[0];
  const ko = koId ? getKnowledgeObject(koId) : null;
  const basePlan = ko ? buildTeachingPlan(ko, "beginner") : null;

  const beginner = insufficient
    ? `Evidence is insufficient to teach ${job.plan.subject} as established fact. Known fragments: ${defClaims[0]?.normalizedClaim || "none"}.`
    : basePlan?.explanation ||
      defClaims[0]?.normalizedClaim ||
      `Beginner view of ${job.plan.subject} from available sources.`;

  const intermediate = [
    beginner,
    job.report?.sections.find((s) => s.key === "formulation")?.body || "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const advanced = [
    intermediate,
    `Evidence statuses present: ${statuses.join(", ") || "none"}.`,
    limitations.slice(0, 3).join(" "),
  ].join("\n");

  const expert = [
    advanced,
    job.contradictions.length
      ? `Unresolved contradictions: ${job.contradictions.map((c) => c.summary).join(" | ")}`
      : "No contradiction records.",
    "Do not treat AI synthesis sections as primary evidence.",
  ].join("\n");

  return {
    query: job.query,
    knowledgeObjectIds: job.plan.relatedKnowledgeObjectIds,
    verifiedDefinitions: defClaims.map((c) => ({
      text: c.normalizedClaim,
      sourceId: c.sourceId,
      status: c.verificationStatus,
    })),
    supportingSources: job.sources.map((s) => ({
      sourceId: s.sourceId,
      title: s.title,
      urlOrIdentifier: s.doi || s.canonicalUrl || s.isbn,
    })),
    evidenceStatuses: statuses,
    assumptions,
    limitations,
    contradictions: job.contradictions.map((c) => c.summary),
    relatedKnowledgeObjectIds: job.plan.relatedKnowledgeObjectIds,
    insufficientEvidence: insufficient,
    levels: { beginner, intermediate, advanced, expert },
  };
}

/** Map research sources into M30.1 SourceProvenance (compatible). */
export function sourcesToProvenance(job: ResearchJob): SourceProvenance[] {
  return job.sources.map((s) => ({
    id: s.sourceId,
    title: s.title,
    authorsOrOrg: s.authors?.join(", ") || s.organization,
    publicationDate: s.publicationDate,
    urlOrIdentifier: s.doi ? `doi:${s.doi}` : s.canonicalUrl || s.isbn,
    retrievedAt: s.retrievedAt,
    relevantPassage: s.excerpts?.[0]?.text || s.abstract,
    claimSupported: job.claims.find((c) => c.sourceId === s.sourceId)?.normalizedClaim || s.title,
    verificationStatus: s.isPreprint
      ? "active_research"
      : s.adapterId === "local_corpus"
        ? "established_textbook"
        : "partially_verified",
    confidence: s.inspectedScope === "selected_passages" ? "medium" : "low",
    limitations: (s.limitations || []).join("; ") || undefined,
    isAiGenerated: false,
  }));
}
