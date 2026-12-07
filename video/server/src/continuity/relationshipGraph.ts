/**
 * RelationshipGraph — character↔character / location / prop edges.
 */
import { createHash } from "node:crypto";
import type { EvidenceStatus, RelationshipEdge, RelationshipKind } from "./types.js";

export interface RelationshipInput {
  fromId: string;
  toId: string;
  kind: RelationshipKind;
  note?: string;
}

export function stableEdgeId(fromId: string, toId: string, kind: RelationshipKind): string {
  const key = `${fromId}|${toId}|${kind}`;
  return `rel_${createHash("sha256").update(key).digest("hex").slice(0, 12)}`;
}

export class RelationshipGraphEngine {
  build(input: RelationshipInput): RelationshipEdge {
    const id = stableEdgeId(input.fromId, input.toId, input.kind);
    const status: EvidenceStatus = "ESTIMATED";
    return {
      id,
      fromId: input.fromId,
      toId: input.toId,
      kind: input.kind,
      note: (input.note || `${input.kind} link`).trim(),
      status,
    };
  }

  buildGraph(edges: RelationshipInput[]): RelationshipEdge[] {
    const out: RelationshipEdge[] = [];
    const seen = new Set<string>();
    for (const e of edges) {
      const edge = this.build(e);
      if (seen.has(edge.id)) continue;
      seen.add(edge.id);
      out.push(edge);
    }
    return out;
  }

  validate(edges: RelationshipEdge[], knownIds: Set<string>): string[] {
    const problems: string[] = [];
    for (const e of edges) {
      if (!knownIds.has(e.fromId)) problems.push(`missing fromId ${e.fromId} on ${e.id}`);
      if (!knownIds.has(e.toId)) problems.push(`missing toId ${e.toId} on ${e.id}`);
    }
    return problems;
  }
}
