/**
 * M15.2 — three Prompt Intelligence workflows (all $0).
 * 1) discoverAndRank — MCP/local search + ranking
 * 2) enrichAgents — produce sanitized hints for script/visual/hook agents
 * 3) curateLibrary — cache top hit locally (+ optional private save_prompt)
 */
import fs from "node:fs";
import path from "node:path";
import { PromptIntelligenceEngine } from "./promptIntelligence.js";
import { getPromptsChatMcp } from "./promptsChatMcp.js";
import { upsertLocalPrompt, loadLocalLibrary } from "./localLibrary.js";
import { promptsKeyStatus } from "./promptsKey.js";
import { sanitizeExternalPrompt } from "./promptSecurity.js";
import type { PromptIntelReport, PromptRole } from "./types.js";
import { logger } from "../utils/logger.js";

export interface WorkflowResult {
  workflow: "discoverAndRank" | "enrichAgents" | "curateLibrary";
  ok: boolean;
  spendCents: number;
  keyFingerprint?: string;
  summary: string;
  report?: PromptIntelReport;
  curatedId?: string;
  savedRemoteId?: string;
  agentHints?: PromptIntelReport["agentHints"];
  error?: string;
}

export async function workflowDiscoverAndRank(opts: {
  query: string;
  role?: PromptRole;
  language?: string;
  mock?: boolean;
}): Promise<WorkflowResult> {
  const ks = promptsKeyStatus();
  try {
    const client = getPromptsChatMcp(opts.mock ? { mock: true } : undefined);
    const engine = new PromptIntelligenceEngine();
    const report = await engine.resolve({
      query: opts.query,
      role: opts.role || "script",
      language: opts.language || "vi",
      limit: 8,
      client,
      cacheToLocal: true,
    });
    return {
      workflow: "discoverAndRank",
      ok: report.discovered.length > 0,
      spendCents: 0,
      keyFingerprint: ks.fingerprint,
      summary: `Discovered ${report.discovered.length} prompts (mcp=${report.mcpConnected})`,
      report,
    };
  } catch (e) {
    return {
      workflow: "discoverAndRank",
      ok: false,
      spendCents: 0,
      keyFingerprint: ks.fingerprint,
      summary: "discover failed",
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

export async function workflowEnrichAgents(opts: {
  topic: string;
  language?: string;
  mock?: boolean;
}): Promise<WorkflowResult> {
  const discovered = await workflowDiscoverAndRank({
    query: opts.topic,
    role: "script",
    language: opts.language,
    mock: opts.mock,
  });
  if (!discovered.ok || !discovered.report) {
    return {
      workflow: "enrichAgents",
      ok: false,
      spendCents: 0,
      keyFingerprint: discovered.keyFingerprint,
      summary: "enrich skipped — discover failed",
      error: discovered.error,
    };
  }
  return {
    workflow: "enrichAgents",
    ok: true,
    spendCents: 0,
    keyFingerprint: discovered.keyFingerprint,
    summary: "Agent hints ready (script/visual/hook)",
    report: discovered.report,
    agentHints: discovered.report.agentHints,
  };
}

export async function workflowCurateLibrary(opts: {
  query: string;
  language?: string;
  saveRemote?: boolean;
  mock?: boolean;
}): Promise<WorkflowResult> {
  const discovered = await workflowDiscoverAndRank({
    query: opts.query,
    role: "general",
    language: opts.language,
    mock: opts.mock,
  });
  const ks = promptsKeyStatus();
  if (!discovered.report?.selected) {
    return {
      workflow: "curateLibrary",
      ok: false,
      spendCents: 0,
      keyFingerprint: ks.fingerprint,
      summary: "nothing to curate",
      error: discovered.error || "no selected prompt",
    };
  }
  const sel = discovered.report.selected;
  const san = sanitizeExternalPrompt(sel.sanitizedHint || sel.contentPreview || sel.title, 800);
  const curated = upsertLocalPrompt({
    id: `curated-${sel.id}`,
    title: sel.title,
    description: sel.description,
    content: san.text,
    role: sel.role,
    source: "local",
    tags: [...(sel.tags || []), "curated"],
    category: "curated",
    relevanceScore: sel.relevanceScore,
  });

  let savedRemoteId: string | undefined;
  if (opts.saveRemote) {
    try {
      const client = getPromptsChatMcp(opts.mock ? { mock: true } : undefined);
      const saved = await client.savePrompt({
        title: `[AI Reel] ${sel.title}`.slice(0, 200),
        content: san.text,
        description: `Curated for short-form · ${sel.role}`.slice(0, 500),
        tags: ["ai-reel-factory", "short-form", sel.role],
        isPrivate: true,
        type: "TEXT",
      });
      savedRemoteId = saved.id;
    } catch (e) {
      logger.warn("curateLibrary remote save skipped", {
        error: e instanceof Error ? e.message : String(e),
        keyFingerprint: ks.fingerprint,
      });
    }
  }

  return {
    workflow: "curateLibrary",
    ok: true,
    spendCents: 0,
    keyFingerprint: ks.fingerprint,
    summary: `Curated local id=${curated.id}${savedRemoteId ? ` remote=${savedRemoteId}` : ""} · library=${loadLocalLibrary().length}`,
    report: discovered.report,
    curatedId: curated.id,
    savedRemoteId,
  };
}

/** Run all three workflows and write a JSON artifact. */
export async function runAllPromptWorkflows(opts: {
  topic: string;
  language?: string;
  mock?: boolean;
  outDir?: string;
  saveRemote?: boolean;
}): Promise<{ results: WorkflowResult[]; outPath: string; spendCents: number }> {
  const results: WorkflowResult[] = [];
  results.push(
    await workflowDiscoverAndRank({
      query: opts.topic,
      role: "script",
      language: opts.language,
      mock: opts.mock,
    })
  );
  results.push(
    await workflowEnrichAgents({
      topic: opts.topic,
      language: opts.language,
      mock: opts.mock,
    })
  );
  results.push(
    await workflowCurateLibrary({
      query: opts.topic,
      language: opts.language,
      mock: opts.mock,
      saveRemote: opts.saveRemote === true,
    })
  );

  const outDir =
    opts.outDir ||
    path.resolve(process.cwd(), "outputs", "free");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "m15-2-prompt-workflows.json");
  const payload = {
    topic: opts.topic,
    language: opts.language || "vi",
    spendCents: 0,
    keyFingerprint: promptsKeyStatus().fingerprint,
    ranAt: new Date().toISOString(),
    results: results.map((r) => ({
      workflow: r.workflow,
      ok: r.ok,
      summary: r.summary,
      curatedId: r.curatedId,
      savedRemoteId: r.savedRemoteId,
      agentHints: r.agentHints,
      selected: r.report?.selected
        ? {
            id: r.report.selected.id,
            title: r.report.selected.title,
            role: r.report.selected.role,
            relevanceScore: r.report.selected.relevanceScore,
            source: r.report.selected.source,
          }
        : undefined,
      discoveredCount: r.report?.discovered.length,
      mcpConnected: r.report?.mcpConnected,
      error: r.error,
    })),
  };
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), "utf8");
  return { results, outPath, spendCents: 0 };
}
