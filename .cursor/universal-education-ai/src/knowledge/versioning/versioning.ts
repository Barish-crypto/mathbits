import crypto from "node:crypto";
import type { KnowledgeRevision, ReviewerDecision } from "../types.js";
import type { KnowledgeStore } from "../store.js";

export function recordRevision(
  store: KnowledgeStore,
  input: {
    entity_type: KnowledgeRevision["entity_type"];
    entity_id: string;
    change_description: string;
    changed_fields: string[];
    snapshot: Record<string, unknown>;
    author: string;
    source_changes?: string[];
    evidence_changes?: string[];
    reviewer_decisions?: ReviewerDecision[];
    parent_revision_id?: string | null;
  }
): KnowledgeRevision {
  const parents = store.snapshot.revisions
    .filter((r) => r.entity_id === input.entity_id)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const parent =
    input.parent_revision_id !== undefined
      ? input.parent_revision_id
      : parents.length
        ? parents[parents.length - 1].revision_id
        : null;

  const rev: KnowledgeRevision = {
    revision_id: `rev.${crypto.randomBytes(4).toString("hex")}`,
    parent_revision_id: parent,
    entity_type: input.entity_type,
    entity_id: input.entity_id,
    change_description: input.change_description,
    changed_fields: input.changed_fields.slice(),
    snapshot: JSON.parse(JSON.stringify(input.snapshot)),
    author: input.author,
    timestamp: new Date().toISOString(),
    source_changes: input.source_changes || [],
    evidence_changes: input.evidence_changes || [],
    reviewer_decisions: input.reviewer_decisions || [],
  };
  store.snapshot.revisions.push(rev);
  store.touch();
  return rev;
}

export function getHistory(store: KnowledgeStore, entityId: string): KnowledgeRevision[] {
  return store.snapshot.revisions
    .filter((r) => r.entity_id === entityId)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

/** Read historical snapshot (immutable revisions — never overwrite). */
export function readHistoricalState(
  store: KnowledgeStore,
  revisionId: string
): Record<string, unknown> | null {
  const rev = store.snapshot.revisions.find((r) => r.revision_id === revisionId);
  return rev ? JSON.parse(JSON.stringify(rev.snapshot)) : null;
}
