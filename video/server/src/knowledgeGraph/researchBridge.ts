/**
 * Bridge M30.2 research jobs → graph evidence attachments (never auto-VERIFIED).
 */
import { randomUUID } from "node:crypto";
import type { ResearchJob } from "../research/types.js";
import { getNode, listEdges, upsertEdge } from "./store.js";
import { resolveConcept } from "./resolve.js";

export function attachResearchEvidenceToMatchingEdges(
  job: ResearchJob,
  opts?: { focusNodeId?: string }
): {
  updatedEdgeIds: string[];
  proposed: number;
} {
  const updatedEdgeIds: string[] = [];
  const proposed = 0;

  let focus = opts?.focusNodeId ? getNode(opts.focusNodeId) : null;
  if (!focus) {
    const resolved = resolveConcept(job.plan.subject);
    focus =
      resolved.candidates.find((c) => c.node.id === "kg-gradient-descent")?.node ||
      resolved.candidates.find((c) => c.node.nodeType === "MATHEMATICAL_MODEL")?.node ||
      resolved.candidates[0]?.node ||
      null;
  }
  if (!focus) return { updatedEdgeIds, proposed };

  const edges = listEdges({ nodeId: focus.id, limit: 100 });
  const source = job.sources[0];
  const claim =
    job.claims.find((c) =>
      c.normalizedClaim.toLowerCase().includes(focus!.canonicalName.toLowerCase().slice(0, 8))
    ) || job.claims[0];
  if (!source && !claim) return { updatedEdgeIds, proposed };

  for (const edge of edges.slice(0, 5)) {
    if (edge.lifecycle !== "ACTIVE") continue;
    upsertEdge({
      ...edge,
      evidenceRefs: [
        ...edge.evidenceRefs,
        {
          evidenceId: `ev-research-${randomUUID()}`,
          edgeId: edge.id,
          claimId: claim?.claimId,
          sourceId: source?.sourceId || claim?.sourceId,
          researchJobId: job.jobId,
          passageExcerpt: claim?.originalText?.slice(0, 280),
          note: "Attached from M30.2 research job — does not escalate to VERIFIED",
          verificationStatus: claim?.verificationStatus || "PARTIALLY_SUPPORTED",
          independentGroup: source?.adapterId,
        },
      ],
      verificationStatus: edge.verificationStatus,
      allowVerifiedWrite: false,
    });
    updatedEdgeIds.push(edge.id);
  }

  return { updatedEdgeIds, proposed };
}
