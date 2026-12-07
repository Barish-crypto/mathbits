/**
 * Research Query Planner — structured plan before any live search.
 */
import { randomUUID } from "node:crypto";
import { findTopicsByQuery, listDomains } from "../knowledge/taxonomy.js";
import { searchKnowledgeObjects } from "../knowledge/seed/catalog.js";
import type { KnowledgeEstablishment, ResearchIntent, ResearchPlan } from "./types.js";

function detectIntent(q: string): ResearchIntent {
  const s = q.toLowerCase();
  if (/so sánh|compare|vs\b|versus/.test(s)) return "compare_theories";
  if (/verify|đúng không|có thật/.test(s)) return "verify_claim";
  if (/lịch sử|history|who invented/.test(s)) return "review_history";
  if (/emerging|mới nhất|state of the art|202[4-9]/.test(s)) return "emerging_topic";
  if (/gradient|optim|hội tụ|convergence|theorem|định lý|phương trình/.test(s))
    return "investigate_math_method";
  if (/sort|search|graph|algorithm|thuật toán|complexity/.test(s)) return "understand_algorithm";
  if (/dna|gene|protein|cell|sinh học/.test(s)) return "understand_biological_mechanism";
  if (/newton|force|entropy|quantum|vật lý/.test(s)) return "study_physical_model";
  return "learn_concept";
}

function detectDomain(q: string): string {
  const hits = findTopicsByQuery(q);
  if (hits[0]) return hits[0].domain.id;
  const s = q.toLowerCase();
  if (/gradient|optim|matrix|theorem|calculus|đạo hàm/.test(s)) return "mathematics";
  if (/neural|transformer|learning|ml\b|ai\b/.test(s)) return "ai-ml";
  if (/sort|graph|hash|algorithm|complexity/.test(s)) return "cs-algorithms";
  if (/force|energy|quantum|relativity/.test(s)) return "physics";
  if (/dna|gene|protein|evolution/.test(s)) return "biology-genetics";
  const domains = listDomains();
  return domains[0]?.id || "cs-algorithms";
}

function establishmentFor(intent: ResearchIntent, q: string): KnowledgeEstablishment {
  if (intent === "emerging_topic") return "active_research";
  if (intent === "compare_theories" || /contested|tranh cãi|debate/.test(q.toLowerCase()))
    return "mixed";
  if (
    /bubble sort|merge sort|gradient descent|newton|pythagoras|dna transcription/i.test(q)
  ) {
    return "established";
  }
  return "unknown";
}

export function planResearch(queryRaw: string): ResearchPlan {
  const query = queryRaw.trim();
  if (!query) throw new Error("research query required");

  const intent = detectIntent(query);
  const domainId = detectDomain(query);
  const establishment = establishmentFor(intent, query);
  const kos = searchKnowledgeObjects(query);
  const relatedKnowledgeObjectIds = kos.map((k) => k.id);

  const subject =
    /gradient\s*descent/i.test(query)
      ? "Gradient Descent"
      : /bubble\s*sort/i.test(query)
        ? "Bubble Sort"
        : query.replace(/\?+$/, "").trim().slice(0, 120);

  const terminology = [subject];
  const synonyms: string[] = [];
  if (/gradient\s*descent/i.test(query)) {
    terminology.push("steepest descent", "first-order optimization", "learning rate");
    synonyms.push("steepest descent method", "GD");
  }
  if (/bubble\s*sort/i.test(query)) {
    terminology.push("adjacent transposition", "comparison sort");
    synonyms.push("sinking sort");
  }

  const subquestions =
    intent === "investigate_math_method" || /gradient/i.test(query)
      ? [
          "Formal update rule and parameters",
          "Role of learning rate η",
          "Local minima and saddle points",
          "Batch vs mini-batch vs stochastic variants",
          "Convergence conditions and limitations",
        ]
      : intent === "understand_algorithm"
        ? [
            "Precise algorithm definition",
            "Complexity assumptions",
            "Correctness / invariants",
            "Teaching limitations vs production use",
          ]
        : [
            "Canonical definition",
            "Assumptions and scope",
            "Supporting evidence",
            "Known limitations",
          ];

  const skipLiveSearch =
    relatedKnowledgeObjectIds.length > 0 &&
    establishment === "established" &&
    /chỉ dùng local|local only|offline/i.test(query);

  return {
    id: `plan-${randomUUID()}`,
    query,
    subject,
    domainId,
    knowledgeKinds: kos.map((k) => k.kind).length
      ? [...new Set(kos.map((k) => k.kind))]
      : intent === "understand_algorithm"
        ? ["algorithm"]
        : intent === "investigate_math_method"
          ? ["mathematical_model", "equation"]
          : ["concept"],
    intent,
    establishment,
    objective: `Produce provenance-aware evidence for: ${subject}`,
    subquestions,
    terminology,
    synonyms,
    prerequisites: kos.flatMap((k) => k.prerequisites).slice(0, 8),
    authoritativeCategories: [
      "peer_reviewed_or_textbook",
      "official_documentation",
      "open_scholarly_metadata",
      "curated_local_corpus",
    ],
    requiredEvidence: [
      "definition_with_source",
      "scope_or_assumptions",
      "at_least_one_non_ai_provenance_record",
    ],
    skipLiveSearch,
    skipReason: skipLiveSearch
      ? "Query requested offline/local-only with existing verified knowledge objects"
      : undefined,
    relatedKnowledgeObjectIds,
    createdAt: new Date().toISOString(),
  };
}
