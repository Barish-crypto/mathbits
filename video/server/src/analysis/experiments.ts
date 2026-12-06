/**
 * A/B experiments — IDs + controlled variables; never fake statistical significance.
 * Prefer prompts.chat MCP library when live; else local library prompts.
 */
import { randomUUID } from "node:crypto";
import { loadLocalLibrary } from "../prompts/localLibrary.js";
import { ANALYSIS_PROMPT_VERSION, type ExperimentRecord, type ExperimentVariant } from "./types.js";
import { loadExperimentsFile, saveExperimentsFile } from "./analysisStore.js";

export function createExperiment(input: {
  name: string;
  hypothesis: string;
  variants: Array<{ label: string; controlledVars: Record<string, string | number | boolean>; notes?: string }>;
  metricsSource?: ExperimentRecord["metricsSource"];
}): ExperimentRecord {
  if (!input.variants || input.variants.length < 2) {
    throw new Error("Experiment requires at least 2 variants");
  }
  const variants: ExperimentVariant[] = input.variants.map((v) => ({
    id: `var-${randomUUID().slice(0, 8)}`,
    label: v.label,
    controlledVars: { ...v.controlledVars },
    notes: v.notes,
  }));
  const metricsSource = input.metricsSource || "none";
  const rec: ExperimentRecord = {
    id: `exp-${randomUUID().slice(0, 8)}`,
    name: input.name,
    hypothesis: input.hypothesis,
    variants,
    createdAt: new Date().toISOString(),
    promptVersion: ANALYSIS_PROMPT_VERSION,
    significance: metricsSource === "none" ? "NOT_APPLICABLE" : "INSUFFICIENT_DATA",
    significanceNote:
      metricsSource === "none"
        ? "No real performance metrics attached — significance not computed (never fabricated)."
        : "Metrics present but sample too small / no stats engine — INSUFFICIENT_DATA (no fake p-values).",
    metricsSource,
  };
  const all = loadExperimentsFile() as ExperimentRecord[];
  all.unshift(rec);
  saveExperimentsFile(all.slice(0, 200));
  return rec;
}

export function listExperiments(): ExperimentRecord[] {
  return loadExperimentsFile() as ExperimentRecord[];
}

/** Seed a hook A/B experiment from local (or MCP-backed) prompt library — no fake results. */
export function suggestHookAbFromLibrary(topic: string): ExperimentRecord {
  const lib = loadLocalLibrary();
  const hookPrompts = lib.filter((p) => p.role === "hook" || (p.tags || []).includes("hook"));
  const a = hookPrompts[0];
  const b = hookPrompts[1] || hookPrompts[0];
  return createExperiment({
    name: `Hook A/B — ${topic.slice(0, 40)}`,
    hypothesis: "A concrete-pain hook outperforms a generic curiosity hook for this topic (to be validated with real metrics).",
    variants: [
      {
        label: "A",
        controlledVars: {
          promptId: a?.id || "local-hook-1",
          promptTitle: a?.title || "Concrete-pain hook",
          topic,
        },
        notes: a?.content?.slice(0, 160),
      },
      {
        label: "B",
        controlledVars: {
          promptId: b?.id || "local-hook-1",
          promptTitle: b?.title || "Alt hook",
          topic,
          variant: "B",
        },
        notes: b?.content?.slice(0, 160),
      },
    ],
    metricsSource: "none",
  });
}
