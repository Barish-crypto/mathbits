/**
 * AI Teacher-readable graph context (M30.3 contract — not full M30.4 teacher).
 */
import { getNeighbors } from "./query.js";
import { getNode } from "./store.js";
import type { KgTeacherGraphContext } from "./types.js";

export function buildTeacherGraphContext(focusNodeId: string): KgTeacherGraphContext | null {
  const focus = getNode(focusNodeId);
  if (!focus) return null;
  const neighbors = getNeighbors(focusNodeId, { direction: "both" });
  const prerequisites = neighbors
    .filter(
      (n) =>
        (n.direction === "in" && n.edge.relationshipType === "PREREQUISITE_OF") ||
        (n.direction === "out" && n.edge.relationshipType === "REQUIRES")
    )
    .map((n) => ({
      id: n.node.id,
      name: n.node.canonicalName,
      via: n.edge.relationshipType,
      status: n.edge.verificationStatus,
    }));
  const related = neighbors.map((n) => ({
    id: n.node.id,
    name: n.node.canonicalName,
    via: n.edge.relationshipType,
    status: n.edge.verificationStatus,
  }));
  const contested = neighbors
    .filter((n) => n.edge.verificationStatus === "CONTESTED" || n.edge.verificationStatus === "UNVERIFIED")
    .map((n) => ({
      edgeId: n.edge.id,
      summary: `${n.edge.relationshipType} → ${n.node.canonicalName}: ${n.edge.verificationStatus}`,
    }));

  const lines = [
    `# ${focus.canonicalName}`,
    focus.description,
    "",
    "## Prerequisites / requires",
    ...prerequisites.map((p) => `- ${p.name} (${p.via}, ${p.status})`),
    "",
    "## Related",
    ...related.slice(0, 20).map((r) => `- ${r.name} — ${r.via} [${r.status}]`),
  ];

  return {
    focusNodeId: focus.id,
    focusName: focus.canonicalName,
    prerequisites,
    related,
    contested,
    unexplainedGaps: [
      "Simulation engine bindings are not in M30.3",
      "Full adaptive curriculum is M30.4+",
    ],
    conceptMapMarkdown: lines.join("\n"),
    uncertaintyNotes: [
      "UNVERIFIED and CONTESTED edges must be taught as uncertain.",
      "ANALOGOUS_TO is not formal equivalence.",
      "Multi-hop paths are not direct causation.",
    ],
  };
}
