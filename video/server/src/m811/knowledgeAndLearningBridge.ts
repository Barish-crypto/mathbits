/**
 * M8.11 — Persistent Knowledge Graph & Learning Feedback Loop Bridge
 *
 * Automatically wires every one-click CREATE completion into:
 *  1. Persistent Knowledge Graph (`knowledge_graph.json`): stores normalized STEM topics,
 *     verified core concepts, domain nodes, and topic->concept edges with job provenance.
 *  2. Persistent Learning Memory (`learning_memory.json`): records M8.8 quality scores,
 *     Visual Frame QA pass rates, and per-domain averages so future autonomous runs
 *     continuously track quality across domains.
 */
import fs from "node:fs";
import path from "node:path";
import type { M811VisualFrameQaResult } from "./visualFrameQa.js";

export interface M811KnowledgeGraphState {
  schemaVersion: "m811.kg.v1";
  updatedAt: string;
  nodes: Record<
    string,
    {
      id: string;
      kind: "topic" | "concept" | "domain";
      label: string;
      domain: string;
      seenCount: number;
      lastJobId: string;
    }
  >;
  edges: Array<{ from: string; to: string; relation: "BELONGS_TO" | "TEACHES"; jobId: string }>;
}

export interface M811LearningMemoryEntry {
  jobId: string;
  topic: string;
  domain: string;
  overallScore: number;
  visualQaStatus: string;
  sceneCount: number;
  totalDurationMs: number;
  recordedAt: string;
}

export interface M811LearningMemoryState {
  schemaVersion: "m811.learning.v1";
  updatedAt: string;
  entries: M811LearningMemoryEntry[];
  domainStats: Record<string, { runs: number; avgScore: number; visualQaPassRate: number }>;
}

function safeReadJson<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
    }
  } catch {
    /* reset on malformed file */
  }
  return fallback;
}

function safeWriteJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data), "utf8");
}

function slug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Bản async của prune: xoá tối đa `maxDirs` thư mục mỗi lượt, không chặn
 * event loop. Đường SAVING dùng bản này chạy nền; bản sync cũ rmSync đệ
 * quy trên m89_exports phình to có thể treo SAVING tới stage timeout.
 */
export async function pruneStaleTempExportsAsync(
  storeDir: string,
  maxAgeMs = 2 * 60 * 60 * 1000,
  maxDirs = 20
): Promise<number> {
  const m89ExportsDir = path.resolve(storeDir, "..", "m89_exports");
  let removed = 0;
  const now = Date.now();
  let entries: fs.Dirent[] = [];
  try {
    entries = await fs.promises.readdir(m89ExportsDir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const entry of entries) {
    if (removed >= maxDirs) break;
    if (!entry.isDirectory() || !entry.name.startsWith("m89_export_")) continue;
    const fullPath = path.join(m89ExportsDir, entry.name);
    try {
      const st = await fs.promises.stat(fullPath);
      if (now - st.mtimeMs >= maxAgeMs) {
        await fs.promises.rm(fullPath, { recursive: true, force: true });
        removed++;
      }
    } catch {
      /* ignore in-use dir */
    }
  }
  return removed;
}

export function pruneStaleTempExports(storeDir: string, maxAgeMs = 2 * 60 * 60 * 1000): number {
  const m89ExportsDir = path.resolve(storeDir, "..", "m89_exports");
  if (!fs.existsSync(m89ExportsDir)) return 0;
  let removed = 0;
  const now = Date.now();
  try {
    for (const entry of fs.readdirSync(m89ExportsDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !entry.name.startsWith("m89_export_")) continue;
      const fullPath = path.join(m89ExportsDir, entry.name);
      try {
        const st = fs.statSync(fullPath);
        if (now - st.mtimeMs >= maxAgeMs) {
          fs.rmSync(fullPath, { recursive: true, force: true });
          removed++;
        }
      } catch {
        /* ignore in-use dir */
      }
    }
  } catch {
    /* non-fatal cleanup */
  }
  return removed;
}

export function loadProducedTopicsFromKnowledgeGraph(
  storeDir: string
): Array<{ topic: string; normalizedTopic: string; domain: string }> {
  const kgPath = path.join(storeDir, "knowledge_graph.json");
  const kg = safeReadJson<M811KnowledgeGraphState>(kgPath, {
    schemaVersion: "m811.kg.v1",
    updatedAt: "",
    nodes: {},
    edges: [],
  });
  return Object.values(kg.nodes)
    .filter((n) => n.kind === "topic")
    .map((n) => ({ topic: n.label, normalizedTopic: n.label, domain: n.domain }));
}

export function loadLearningDomainStats(
  storeDir: string
): Record<string, { runs: number; avgScore: number; visualQaPassRate: number }> {
  const lmPath = path.join(storeDir, "learning_memory.json");
  const lm = safeReadJson<M811LearningMemoryState>(lmPath, {
    schemaVersion: "m811.learning.v1",
    updatedAt: "",
    entries: [],
    domainStats: {},
  });
  return lm.domainStats ?? {};
}

export function recordJobToKnowledgeAndLearning(params: {
  storeDir: string;
  jobId: string;
  topic: string;
  domain: string;
  coreConcepts: string[];
  overallScore: number;
  sceneCount: number;
  totalDurationMs: number;
  visualFrameQa: M811VisualFrameQaResult | null;
  /** SAVING truyền false: prune chạy nền async, không chặn đường tới hạn. */
  pruneStaleExports?: boolean;
}): {
  knowledgeNodesCount: number;
  knowledgeEdgesCount: number;
  learningEntriesCount: number;
  staleTempExportsPruned: number;
} {
  const now = new Date().toISOString();
  const kgPath = path.join(params.storeDir, "knowledge_graph.json");
  const kg = safeReadJson<M811KnowledgeGraphState>(kgPath, {
    schemaVersion: "m811.kg.v1",
    updatedAt: now,
    nodes: {},
    edges: [],
  });

  const domainId = `domain:${slug(params.domain)}`;
  const topicId = `topic:${slug(params.topic)}`;

  const upsertNode = (id: string, kind: "topic" | "concept" | "domain", label: string) => {
    const prev = kg.nodes[id];
    kg.nodes[id] = {
      id,
      kind,
      label,
      domain: params.domain,
      seenCount: (prev?.seenCount ?? 0) + 1,
      lastJobId: params.jobId,
    };
  };

  upsertNode(domainId, "domain", params.domain);
  upsertNode(topicId, "topic", params.topic);

  const edgeKeys = new Set(kg.edges.map((e) => `${e.from}|${e.relation}|${e.to}`));
  const addEdge = (from: string, to: string, relation: "BELONGS_TO" | "TEACHES") => {
    const k = `${from}|${relation}|${to}`;
    if (!edgeKeys.has(k)) {
      edgeKeys.add(k);
      kg.edges.push({ from, to, relation, jobId: params.jobId });
    }
  };

  addEdge(topicId, domainId, "BELONGS_TO");
  for (const c of params.coreConcepts.slice(0, 8)) {
    const cid = `concept:${slug(c)}`;
    upsertNode(cid, "concept", c);
    addEdge(topicId, cid, "TEACHES");
  }
  if (kg.edges.length > 500) {
    kg.edges = kg.edges.slice(kg.edges.length - 500);
  }
  // Nodes từng phình không giới hạn: mỗi job parse/stringify đồng bộ
  // cả file trong SAVING. Cap 4000, bỏ concept cũ nhất (insertion order).
  const nodeIds = Object.keys(kg.nodes);
  if (nodeIds.length > 4000) {
    let excess = nodeIds.length - 4000;
    for (const id of nodeIds) {
      if (excess <= 0) break;
      if (kg.nodes[id]?.kind === "concept") {
        delete kg.nodes[id];
        excess--;
      }
    }
  }
  kg.updatedAt = now;
  safeWriteJson(kgPath, kg);

  // Learning Memory persistence
  const lmPath = path.join(params.storeDir, "learning_memory.json");
  const lm = safeReadJson<M811LearningMemoryState>(lmPath, {
    schemaVersion: "m811.learning.v1",
    updatedAt: now,
    entries: [],
    domainStats: {},
  });

  lm.entries.push({
    jobId: params.jobId,
    topic: params.topic,
    domain: params.domain,
    overallScore: Number(params.overallScore.toFixed(2)),
    visualQaStatus: params.visualFrameQa?.status ?? "SKIPPED",
    sceneCount: params.sceneCount,
    totalDurationMs: Number(params.totalDurationMs.toFixed(1)),
    recordedAt: now,
  });
  if (lm.entries.length > 100) {
    lm.entries = lm.entries.slice(lm.entries.length - 100);
  }

  const byDomain = new Map<string, M811LearningMemoryEntry[]>();
  for (const e of lm.entries) {
    const list = byDomain.get(e.domain) ?? [];
    list.push(e);
    byDomain.set(e.domain, list);
  }
  const domainStats: M811LearningMemoryState["domainStats"] = {};
  for (const [dom, list] of byDomain.entries()) {
    const avgScore = list.reduce((a, b) => a + b.overallScore, 0) / list.length;
    const qaChecked = list.filter((x) => x.visualQaStatus !== "SKIPPED");
    const qaPassed = qaChecked.filter((x) => x.visualQaStatus === "PASSED").length;
    domainStats[dom] = {
      runs: list.length,
      avgScore: Number(avgScore.toFixed(1)),
      visualQaPassRate: qaChecked.length > 0 ? Number((qaPassed / qaChecked.length).toFixed(2)) : 1,
    };
  }
  lm.domainStats = domainStats;
  lm.updatedAt = now;
  safeWriteJson(lmPath, lm);

  const staleTempExportsPruned =
    params.pruneStaleExports === false ? 0 : pruneStaleTempExports(params.storeDir);

  return {
    knowledgeNodesCount: Object.keys(kg.nodes).length,
    knowledgeEdgesCount: kg.edges.length,
    learningEntriesCount: lm.entries.length,
    staleTempExportsPruned,
  };
}
