/**
 * Relationship proposals stay PROPOSED + UNVERIFIED until human review.
 */
import { randomUUID } from "node:crypto";
import { assertValidRelationType } from "./relationRegistry.js";
import { getEdge, getNode, setEdgeLifecycle, upsertEdge } from "./store.js";
import type { KgEdge, KgRelationshipType } from "./types.js";

export function proposeRelationship(input: {
  sourceNodeId: string;
  targetNodeId: string;
  relationshipType: string;
  description: string;
  conditions?: string[];
  assumptions?: string[];
  linkKind?: KgEdge["linkKind"];
}): KgEdge {
  assertValidRelationType(input.relationshipType);
  if (!getNode(input.sourceNodeId) || !getNode(input.targetNodeId)) {
    throw new Error("both nodes must exist");
  }
  return upsertEdge({
    id: `edge-proposed-${randomUUID()}`,
    sourceNodeId: input.sourceNodeId,
    targetNodeId: input.targetNodeId,
    relationshipType: input.relationshipType as KgRelationshipType,
    description: input.description,
    conditions: input.conditions || [],
    assumptions: input.assumptions || [],
    evidenceRefs: [],
    sourceReferences: [],
    verificationStatus: "UNVERIFIED",
    lifecycle: "PROPOSED",
    provenance: { origin: "proposed_discovery", note: "Awaiting review — not scientific fact" },
    linkKind: input.linkKind,
    allowVerifiedWrite: false,
  });
}

/** Approve activates edge but forces non-VERIFIED unless privileged write + evidence. */
export function reviewProposedEdge(
  edgeId: string,
  decision: "approve" | "reject"
): KgEdge {
  const edge = getEdge(edgeId);
  if (!edge) throw new Error("edge_not_found");
  if (edge.lifecycle !== "PROPOSED") throw new Error("edge_not_proposed");
  if (decision === "reject") return setEdgeLifecycle(edgeId, "REJECTED");
  return upsertEdge({
    ...edge,
    lifecycle: "ACTIVE",
    verificationStatus:
      edge.verificationStatus === "VERIFIED" ? "UNVERIFIED" : edge.verificationStatus,
    allowVerifiedWrite: false,
  });
}
