/**
 * End-to-end educational knowledge workflow (M30.1).
 * Knowledge resolve → teach → optional deterministic execute → package.
 */
import { randomUUID } from "node:crypto";
import { getAlgorithmEngine } from "./algorithms/bubbleSort.js";
import { inventorySummary } from "./inventory.js";
import { surveyPromptsChatCapabilities } from "./mcpCapabilities.js";
import {
  getAssessmentPlan,
  getKnowledgeObject,
  getSimulationSpec,
  getVisualizationSpec,
  searchKnowledgeObjects,
} from "./seed/catalog.js";
import { saveKnowledgePackage } from "./store.js";
import { buildLessonContract, buildTeachingPlan } from "./teacher.js";
import { findTopicsByQuery } from "./taxonomy.js";
import type { EducationalKnowledgePackage, LearnerLevel } from "./types.js";
import {
  KNOWLEDGE_ENGINE_VERSION,
  KNOWLEDGE_PACKAGE_VERSION,
} from "./types.js";
import { buildVideoCompat } from "./videoCompat.js";

export interface KnowledgeWorkflowInput {
  query?: string;
  knowledgeObjectId?: string;
  level?: LearnerLevel;
  /** For algorithm engines — e.g. { array: number[] } */
  executionInput?: unknown;
  persist?: boolean;
  mcpMock?: boolean;
}

export async function runEducationalKnowledgeWorkflow(
  input: KnowledgeWorkflowInput
): Promise<EducationalKnowledgePackage> {
  const query = String(input.query || input.knowledgeObjectId || "").trim();
  let ko = input.knowledgeObjectId
    ? getKnowledgeObject(input.knowledgeObjectId)
    : null;
  if (!ko && query) {
    const hits = searchKnowledgeObjects(query);
    ko = hits[0] || null;
  }
  if (!ko) {
    const taxHits = findTopicsByQuery(query || "sorting");
    const id = taxHits[0]?.topic.knowledgeObjectIds[0];
    if (id) ko = getKnowledgeObject(id);
  }
  if (!ko) {
    throw new Error(
      "No knowledge object matched. Try knowledgeObjectId=algo-bubble-sort or query=bubble sort"
    );
  }

  const level = input.level || "beginner";
  const teachingPlan = buildTeachingPlan(ko, level);
  const assessmentPlan =
    (ko.assessmentPlanId && getAssessmentPlan(ko.assessmentPlanId)) || {
      id: `assess-${ko.id}`,
      knowledgeObjectId: ko.id,
      items: [],
    };
  const lesson = buildLessonContract(ko, teachingPlan);
  const simulationSpec = ko.simulationSpecId
    ? getSimulationSpec(ko.simulationSpecId) || undefined
    : undefined;
  const visualizationSpec = ko.visualizationSpecId
    ? getVisualizationSpec(ko.visualizationSpecId) || undefined
    : undefined;

  let execution = undefined;
  const engine = getAlgorithmEngine(ko.id);
  if (engine) {
    const execInput = input.executionInput ?? { array: [5, 1, 4, 2] };
    execution = engine.execute(execInput);
    if (execution.fixturePass === false) {
      throw new Error("Deterministic engine failed fixturePass — refusing package");
    }
  }

  const mcp = await surveyPromptsChatCapabilities({ mock: input.mcpMock });
  const video = buildVideoCompat(ko.title, ko.id);
  const inv = inventorySummary();

  const pkg: EducationalKnowledgePackage = {
    id: `know-${randomUUID()}`,
    version: KNOWLEDGE_PACKAGE_VERSION,
    engineVersion: KNOWLEDGE_ENGINE_VERSION,
    createdAt: new Date().toISOString(),
    query: query || ko.id,
    knowledgeObject: ko,
    teachingPlan,
    assessmentPlan,
    lesson,
    simulationSpec,
    visualizationSpec,
    execution,
    mcp: {
      requiredForBasicFlow: false,
      capabilities: mcp.capabilities,
    },
    videoCompat: {
      canFeedFreeProduce: true,
      topicSuggestion: video.topicSuggestion,
      notes: [...video.notes, ...video.notYetWired],
    },
    honesty: {
      inventoryOnlyModules: inv.items
        .filter((i) => i.status === "B" || i.status === "C")
        .map((i) => i.id),
      notImplemented: inv.items.filter((i) => i.status === "E").map((i) => i.id),
    },
  };

  if (input.persist !== false) saveKnowledgePackage(pkg);
  return pkg;
}
