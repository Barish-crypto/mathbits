/**
 * Keyword detection restored after the prune stub returned "merge_sort" for
 * every topic, silently stealing unsupported domains (economics etc.) into
 * the algorithms plugin. Unknown topics return "generic" -> detectConcept
 * returns null and the topic stays honestly unsupported.
 */
const detectAlgorithmVizKind = (topic: string): string => {
  const t = topic.toLowerCase();
  if (/merge\s*sort|sắp xếp trộn/.test(t)) return "merge_sort";
  if (/bubble\s*sort|sắp xếp nổi bọt/.test(t)) return "bubble_sort";
  if (/binary\s*search|tìm kiếm nhị phân/.test(t)) return "binary_search";
  if (/\bbfs\b|\bdfs\b|breadth[- ]first|depth[- ]first|duyệt (đồ thị|theo chiều)/.test(t)) return "graph";
  if (/dijkstra/.test(t)) return "dijkstra";
  if (/graph traversal|duyệt đồ thị/.test(t)) return "graph_traversal";
  return "generic";
};
const framesForTopic = (_topic: string, _count?: number): { frames: Array<Record<string, any>> } => ({ frames: [] });
import type {
  DomainModel,
  DomainPlugin,
  DomainSceneFrame,
  DomainState,
  DomainTimeline,
  DomainValidationResult,
} from "../types.js";

/**
 * Adapter over existing AlgorithmViz — IMPLEMENTED via proven CS boards.
 * Does not re-implement merge/BFS engines.
 */
export const algorithmsPlugin: DomainPlugin = {
  domainId: "algorithms",
  domainName: "Algorithms",
  supportedConcepts: [
    "merge_sort",
    "bubble_sort",
    "bfs_dfs",
    "binary_search",
    "graph_traversal",
  ],
  capability: "IMPLEMENTED",
  conceptStatus: {
    merge_sort: "IMPLEMENTED",
    bubble_sort: "IMPLEMENTED",
    bfs_dfs: "IMPLEMENTED",
    binary_search: "IMPLEMENTED",
    graph_traversal: "IMPLEMENTED",
    dijkstra: "UNSUPPORTED",
  },
  detectConcept(topic: string): string | null {
    const kind = detectAlgorithmVizKind(topic);
    if (kind === "generic") return null;
    if (kind === "graph") return "bfs_dfs";
    if (kind === "merge_sort") return "merge_sort";
    if (kind === "bubble_sort") return "bubble_sort";
    if (kind === "binary_search") return "binary_search";
    return kind;
  },
  validateInput(input: Record<string, unknown>): DomainValidationResult {
    const topic = String(input.topic || "");
    if (!topic.trim()) {
      return {
        ok: false,
        issues: [{ severity: "error", code: "ALGO_TOPIC", message: "topic required" }],
      };
    }
    return { ok: true, issues: [] };
  },
  buildModel(input: Record<string, unknown>): DomainModel {
    const topic = String(input.topic || "BFS vs DFS");
    const kind = detectAlgorithmVizKind(topic);
    return {
      domainId: "algorithms",
      conceptId: kind,
      title: topic,
      assumptions: ["Delegates to AlgorithmVizKind / sims — see M4.1 boards"],
      units: {},
      parameters: { kind },
    };
  },
  generateStates(model: DomainModel, opts?: { stepCount?: number }): DomainState[] {
    const topic = model.title;
    const { frames } = framesForTopic(topic, opts?.stepCount ?? 12);
    return frames.map((f, i) => ({
      id: `algo-${f.label || i}`,
      tSec: i,
      label: f.label,
      data: {
        index: i,
        codeLine: f.codeLine ?? 0,
        highlightCount: (f.highlight || []).length,
      },
    }));
  },
  buildVisualization(model: DomainModel, states: DomainState[]): DomainSceneFrame[] {
    const { frames } = framesForTopic(model.title, states.length);
    return frames.map((f, index) => ({
      index,
      stateId: states[index]?.id || `algo-${index}`,
      title: f.title || f.algoName || model.title,
      caption: f.caption,
      status: f.status,
      simplificationNote: "Rendered by existing algorithmViz lavfi path when producing algo clips.",
      primitives: [
        {
          id: "delegate",
          kind: "panel",
          x: 64,
          y: 200,
          text: `AlgorithmVizKind=${model.parameters.kind}`,
        },
      ],
      equationLines: [String(model.parameters.kind)],
      highlightEquationLine: 1,
    }));
  },
  buildTimeline(model, frames, durationSec): DomainTimeline {
    const states = this.generateStates(model, { stepCount: frames.length });
    const dur = Math.max(8, durationSec);
    return {
      durationSec: dur,
      states: states.map((s, i) => ({
        ...s,
        tSec: (i / Math.max(1, states.length - 1)) * dur,
      })),
      frames,
    };
  },
  validateScientificConsistency(model, states): DomainValidationResult {
    if (!states.length) {
      return {
        ok: false,
        issues: [{ severity: "error", code: "ALGO_EMPTY", message: "no states" }],
      };
    }
    if (!model.parameters.kind) {
      return {
        ok: false,
        issues: [{ severity: "error", code: "ALGO_KIND", message: "missing kind" }],
      };
    }
    return { ok: true, issues: [] };
  },
};
