/**
 * ProductionKnowledge — ingest real production/QA/gate events only.
 */
import { randomUUID } from "node:crypto";
import type { EvidenceRef, ProductionKnowledgeRecord } from "./types.js";

export interface ProductionKnowledgeInput {
  jobId?: string;
  workflowId?: string;
  topic?: string;
  visualPassed?: boolean | null;
  audioPassed?: boolean | null;
  contentPassed?: boolean | null;
  qaOverall?: string | null;
  productionSuccess?: boolean | null;
  extraSources?: EvidenceRef[];
  notes?: string[];
}

export class ProductionKnowledgeEngine {
  ingest(input: ProductionKnowledgeInput): ProductionKnowledgeRecord {
    const now = new Date().toISOString();
    const sources: EvidenceRef[] = [...(input.extraSources || [])];

    const pushGate = (name: string, value: boolean | string | null | undefined) => {
      if (value === undefined || value === null || value === "") return;
      sources.push({
        source: `gate:${name}`,
        detail: String(value),
        status: "VERIFIED",
        at: now,
      });
    };

    pushGate("visualPassed", input.visualPassed);
    pushGate("audioPassed", input.audioPassed);
    pushGate("contentPassed", input.contentPassed);
    pushGate("qaOverall", input.qaOverall);
    pushGate("productionSuccess", input.productionSuccess);

    if (input.jobId) {
      sources.push({
        source: "job",
        detail: input.jobId,
        status: "VERIFIED",
        at: now,
      });
    }

    if (!sources.length) {
      sources.push({
        source: "production_knowledge",
        detail: "No production events supplied — empty knowledge shell",
        status: "INSUFFICIENT_EVIDENCE",
        at: now,
      });
    }

    const notes = [...(input.notes || [])];
    if (input.productionSuccess === false) {
      notes.push("Production run did not meet success gates — prioritize failure lessons");
    }
    if (input.visualPassed === false) {
      notes.push("Visual gate failed — creative/visual learning should prioritize plate quality");
    }

    return {
      id: `pk-${randomUUID().slice(0, 8)}`,
      createdAt: now,
      jobId: input.jobId,
      workflowId: input.workflowId,
      topic: input.topic,
      gates: {
        visualPassed: input.visualPassed ?? null,
        audioPassed: input.audioPassed ?? null,
        contentPassed: input.contentPassed ?? null,
        qaOverall: input.qaOverall ?? null,
        productionSuccess: input.productionSuccess ?? null,
      },
      sources,
      notes,
    };
  }
}
