/**
 * Verified legacy inventory for M30.1 — code-path based, not documentation claims.
 * Status codes: A working | B implemented disconnected | C partial | D UI/mock | E missing | F broken/unverified
 */

export type InventoryStatus = "A" | "B" | "C" | "D" | "E" | "F";

export interface InventoryItem {
  id: string;
  name: string;
  status: InventoryStatus;
  paths: string[];
  note: string;
  reusableForKnowledgeUniverse: boolean;
}

export const LEGACY_INVENTORY: readonly InventoryItem[] = [
  {
    id: "agents-9",
    name: "9 pipeline agents + registry",
    status: "A",
    paths: ["server/src/agents/", "server/src/agents/agentRegistry.ts"],
    note: "Free-produce spine (9 agents). Legacy CharacterDesigner/VoiceEditor/Publisher modules live outside catalog.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "free-live-pipeline",
    name: "Free-produce live pipeline",
    status: "A",
    paths: ["server/src/workflows/freeLivePipeline.ts", "server/src/pipeline/freeProductionPipeline.ts"],
    note: "Default educational-video-adjacent path today (reels).",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "prompt-intelligence",
    name: "Prompt Intelligence + prompts.chat MCP",
    status: "C",
    paths: ["server/src/prompts/promptsChatMcp.ts", "server/src/prompts/promptIntelligenceCore.ts"],
    note: "HTTP MCP with mock/offline fallback; key optional; not required for basic learning.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "research",
    name: "ResearchAgent + nicheFacts + factCheck",
    status: "C",
    paths: [
      "server/src/agents/research.ts",
      "server/src/content/nicheFacts.ts",
      "server/src/content/factCheck.ts",
    ],
    note: "LLM JSON claims + local bank; factCheck is text-overlap, not external citation verify.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "content-intelligence",
    name: "Content / script / story engines",
    status: "A",
    paths: ["server/src/content/"],
    note: "Working explain-style scripting for VO; becomes AI Teacher input layer.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "direction-m301-cinematic",
    name: "Cinematic direction (prior M30.1 reel work)",
    status: "A",
    paths: ["server/src/direction/"],
    note: "Default free-produce render path; reposition as Educational Video Production engine.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "virtual-production",
    name: "M19 Virtual Production",
    status: "C",
    paths: ["server/src/virtualProduction/", "dashboard/src/app/virtual-studio/"],
    note: "Deterministic CPU 2.5d/true3d when opted in; not topic-faithful science sim.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "production-qa",
    name: "M20 Production QA",
    status: "C",
    paths: ["server/src/productionQa/"],
    note: "API suite present; default free path uses QAInspector + cinematicQa.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "creative-director",
    name: "M21 Creative Director",
    status: "B",
    paths: ["server/src/creative/"],
    note: "Compose API works; not default free-produce director.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "continuity",
    name: "M23 Continuity",
    status: "C",
    paths: ["server/src/continuity/"],
    note: "Narrative world state; optional enableContinuity flag.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "cinematic-render",
    name: "M24 Cinematic Rendering",
    status: "C",
    paths: ["server/src/cinematic/", "server/src/rendering/"],
    note: "Plan-only on free path unless enableCinematic; FFmpeg encode reusable.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "adaptive-learning",
    name: "M25 Adaptive Learning",
    status: "C",
    paths: ["server/src/learning/"],
    note: "Production meta-learning packages; not a learner lesson player.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "orchestrator",
    name: "M26 Autonomous Studio",
    status: "C",
    paths: ["server/src/studio/"],
    note: "Optional dispatch; keep as Knowledge & Simulation orchestrator candidate.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "creator-studio",
    name: "M27 Creator Studio",
    status: "C",
    paths: ["server/src/creatorStudio/", "dashboard/src/app/creator-studio/"],
    note: "Control plane over packages; no duplicate engines.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "distribution",
    name: "M28 Distribution",
    status: "C",
    paths: ["server/src/distribution/"],
    note: "Publishing disabled by default; selective educational publish later.",
    reusableForKnowledgeUniverse: false,
  },
  {
    id: "business-intelligence",
    name: "M29 Business Intelligence",
    status: "C",
    paths: ["server/src/businessIntelligence/"],
    note: "Heuristic packages; revenue not connected — retarget as learning analytics later.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "autopilot",
    name: "M30 Creative Autopilot",
    status: "C",
    paths: ["server/src/autopilot/"],
    note: "Permission-governed loop; not Knowledge Factory yet.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "audio-tts",
    name: "Audio / TTS / mix",
    status: "A",
    paths: ["server/src/audio/", "server/src/rendering/audioMix.ts"],
    note: "Reusable for educational narration export.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "authz",
    name: "AuthN / AuthZ / secrets",
    status: "A",
    paths: ["server/src/security/"],
    note: "Preserve; do not weaken.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "knowledge-taxonomy",
    name: "Universal knowledge taxonomy (pre-M30.1)",
    status: "E",
    paths: [],
    note: "Only visualConcepts lexicon existed — not a knowledge graph.",
    reusableForKnowledgeUniverse: false,
  },
  {
    id: "algorithm-execution",
    name: "Deterministic algorithm execution engine",
    status: "A",
    paths: [
      "server/src/knowledge/algorithms/",
      "server/src/knowledge/algorithms/mergeSort.ts",
      "server/src/knowledge/algorithms/bubbleSort.ts",
      "server/src/knowledge/algorithms/binarySearch.ts",
    ],
    note: "Live engines: Merge Sort, Bubble Sort, Binary Search — shared AlgorithmExecutionResult for Knowledge + video export.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "computational-simulation-engine",
    name: "Computational simulation engine",
    status: "A",
    paths: [
      "server/src/layers/simulationEngine/",
      "server/src/layers/simulationEngine/sims.ts",
    ],
    note: "Discrete deterministic sims for all viz kinds (hash_map put/get/collision, selection sort, BFS, …) driving boards via vizFrameAt(t).",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "domain-visualization-engine",
    name: "Universal domain visualization (M4.2)",
    status: "C",
    paths: [
      "server/src/domains/",
      "server/src/domains/registry.ts",
      "server/scripts/m42-live-experiments.mts",
      "server/outputs/m42/independent-audit/",
    ],
    note: "IMPLEMENTED concepts wire into Create free-produce via attachDomainVisuals (music_only · ~20–25s). Algorithms still use algorithm_viz. Independent audit package under outputs/m42/independent-audit.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "epic-music-library",
    name: "Epic music_only library + motion sync",
    status: "B",
    paths: [
      "server/data/music/",
      "server/data/music/pixabay/ATTRIBUTION.json",
      "server/src/audio/musicLibrary.ts",
      "server/src/audio/musicMotionSync.ts",
    ],
    note: "Default free audio is music_only (no TTS). Resolve: Pixabay local beds → optional Epidemic MCP → lavfi. RMS motion-accent sync is heuristic, not a DJ beat-grid.",
    reusableForKnowledgeUniverse: false,
  },
  {
    id: "scientific-simulation-kernel",
    name: "Scientific simulation kernel",
    status: "C",
    paths: ["server/src/domains/plugins/physics.ts", "server/src/domains/plugins/mathematics.ts"],
    note: "M4.2 domain plugins provide deterministic idealized models (projectile, quadratic, …). Not a full continuous multi-physics kernel; many concepts remain UNSUPPORTED.",
    reusableForKnowledgeUniverse: true,
  },
  {
    id: "knowledge-graph-db",
    name: "Persisted knowledge graph DB",
    status: "E",
    paths: [],
    note: "Relations on objects only; full graph engine is later.",
    reusableForKnowledgeUniverse: false,
  },
] as const;

export function inventorySummary(): {
  counts: Record<InventoryStatus, number>;
  items: readonly InventoryItem[];
} {
  const counts: Record<InventoryStatus, number> = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 };
  for (const item of LEGACY_INVENTORY) counts[item.status] += 1;
  return { counts, items: LEGACY_INVENTORY };
}
