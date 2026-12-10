/**
 * Legacy API Sub-Router — M30.1–M30.4 Knowledge, Research, Graph, AI Teacher, Prompts & Analysis.
 */
import fs from "node:fs";
import { canAccessResource, scopedUserFilter } from "../../security/ownership.js";
import { finiteOr } from "../../utils/finiteNumber.js";
import type { LegacyApiRouteContext, LegacyApiSubRouterModule } from "./types.js";

export async function handleKnowledgeTeacherRoutes(ctx: LegacyApiRouteContext): Promise<boolean> {
  const { req, res, path, method, user, getVideoJobOwner } = ctx;

  // M30.1 Knowledge Architecture — taxonomy, objects, educational workflow
  if (path === "/api/knowledge/status" && method === "GET") {
    const { inventorySummary, KNOWLEDGE_ENGINE_VERSION, loadTaxonomy } = await import(
      "../../knowledge/index.js"
    );
    const { surveyPromptsChatCapabilities } = await import("../../knowledge/mcpCapabilities.js");
    const inv = inventorySummary();
    const tax = loadTaxonomy();
    const mcp = await surveyPromptsChatCapabilities({
      mock: String(req.query?.mock || "").toLowerCase() === "1",
    });
    res.json({
      milestone: "M30.1",
      product: "AI Knowledge Universe",
      engineVersion: KNOWLEDGE_ENGINE_VERSION,
      domainCount: tax.domains.length,
      taxonomyVersion: tax.version,
      inventoryCounts: inv.counts,
      mcp: {
        requiredForBasicFlow: false,
        mode: mcp.mode,
        capabilityCount: mcp.capabilities.length,
      },
      features: {
        dataDrivenTaxonomy: true,
        knowledgeObjectContracts: true,
        provenanceModel: true,
        algorithmExecutionSeed: true,
        scientificSimulationKernel: false,
        knowledgeGraphDb: false,
        videoCompatDocumented: true,
      },
      honesty:
        "scientificSimulationKernel and full knowledge graph are not implemented in M30.1 — contracts + bubble-sort seed only.",
    });
    return true;
  }

  if (path === "/api/knowledge/taxonomy" && method === "GET") {
    const { loadTaxonomy } = await import("../../knowledge/index.js");
    res.json(loadTaxonomy());
    return true;
  }

  if (path === "/api/knowledge/inventory" && method === "GET") {
    const { inventorySummary } = await import("../../knowledge/index.js");
    res.json(inventorySummary());
    return true;
  }

  if (path === "/api/knowledge/objects" && method === "GET") {
    const { listKnowledgeObjects, searchKnowledgeObjects } = await import(
      "../../knowledge/index.js"
    );
    const q = String(req.query?.q || "").trim();
    const objects = q ? searchKnowledgeObjects(q) : listKnowledgeObjects();
    res.json({
      count: objects.length,
      objects: objects.map((o) => ({
        id: o.id,
        title: o.title,
        kind: o.kind,
        domainId: o.domainId,
        verificationStatus: o.verificationStatus,
        tags: o.tags,
      })),
    });
    return true;
  }

  if (path.startsWith("/api/knowledge/objects/") && method === "GET") {
    const { getKnowledgeObject } = await import("../../knowledge/index.js");
    const id = path.replace("/api/knowledge/objects/", "").split("/")[0];
    const obj = getKnowledgeObject(id || "");
    if (!obj) {
      res.status(404).json({ error: "knowledge_object_not_found", id });
      return true;
    }
    res.json({ object: obj });
    return true;
  }

  if (path === "/api/knowledge/mcp" && method === "GET") {
    const { surveyPromptsChatCapabilities } = await import("../../knowledge/mcpCapabilities.js");
    const survey = await surveyPromptsChatCapabilities({
      mock: String(req.query?.mock || "").toLowerCase() === "1",
    });
    res.json(survey);
    return true;
  }

  if (path === "/api/knowledge/workflow" && method === "POST") {
    const { runEducationalKnowledgeWorkflow } = await import("../../knowledge/index.js");
    try {
      const pkg = await runEducationalKnowledgeWorkflow({
        query: req.body?.query != null ? String(req.body.query) : undefined,
        knowledgeObjectId:
          req.body?.knowledgeObjectId != null
            ? String(req.body.knowledgeObjectId)
            : undefined,
        level: req.body?.level,
        executionInput: req.body?.executionInput,
        persist: req.body?.persist !== false,
        mcpMock:
          req.body?.mcpMock === true ||
          String(req.query?.mock || "").toLowerCase() === "1",
      });
      res.json({ package: pkg });
    } catch (e) {
      res.status(400).json({
        error: "knowledge_workflow_failed",
        message: e instanceof Error ? e.message : String(e),
      });
    }
    return true;
  }

  if (path === "/api/knowledge/packages" && method === "GET") {
    const { listKnowledgePackageIndex } = await import("../../knowledge/index.js");
    res.json({ packages: listKnowledgePackageIndex() });
    return true;
  }

  // M30.2 Research Intelligence
  if (path === "/api/research/status" && method === "GET") {
    const { RESEARCH_ENGINE_VERSION, listResearchJobs } = await import("../../research/index.js");
    res.json({
      milestone: "M30.2",
      engineVersion: RESEARCH_ENGINE_VERSION,
      adapters: {
        local_corpus: { implemented: true, paid: false },
        openalex: {
          implemented: true,
          paid: false,
          note: "Polite pool; metadata/abstract only; RESEARCH_LIVE=0 forces offline",
        },
        crossref: {
          implemented: true,
          paid: false,
          note: "Polite pool; metadata/abstract only",
        },
        semantic_scholar: { implemented: false },
        pubmed: { implemented: false },
      },
      features: {
        queryPlanner: true,
        claimExtraction: true,
        crossSourceVerification: true,
        contradictionRecords: true,
        teacherBridge: true,
        fabricatedCitations: false,
      },
      recentJobs: listResearchJobs().slice(0, 10),
    });
    return true;
  }

  if (path === "/api/research/plan" && method === "POST") {
    const { planResearch } = await import("../../research/index.js");
    try {
      const query = String(req.body?.query || "").trim();
      const plan = planResearch(query);
      res.json({ plan });
    } catch (e) {
      res.status(400).json({
        error: "research_plan_failed",
        message: e instanceof Error ? e.message : String(e),
      });
    }
    return true;
  }

  if (path === "/api/research/run" && method === "POST") {
    const { runResearchJob } = await import("../../research/index.js");
    try {
      const query = String(req.body?.query || "").trim();
      const offline =
        req.body?.offline === true ||
        req.body?.preferLocalOnly === true ||
        String(req.query?.offline || "").toLowerCase() === "1";
      const job = await runResearchJob({
        query,
        preferLocalOnly: offline,
        persist: req.body?.persist !== false,
      });
      res.json({ job });
    } catch (e) {
      res.status(400).json({
        error: "research_run_failed",
        message: e instanceof Error ? e.message : String(e),
      });
    }
    return true;
  }

  if (path === "/api/research/jobs" && method === "GET") {
    const { listResearchJobs } = await import("../../research/index.js");
    res.json({ jobs: listResearchJobs() });
    return true;
  }

  if (path.startsWith("/api/research/jobs/") && method === "GET") {
    const { loadResearchJob } = await import("../../research/index.js");
    const id = path.replace("/api/research/jobs/", "").split("/")[0];
    const job = loadResearchJob(id || "");
    if (!job) {
      res.status(404).json({ error: "research_job_not_found", id });
      return true;
    }
    res.json({ job });
    return true;
  }

  if (path === "/api/research/manual-source" && method === "POST") {
    const { registerManualSource } = await import("../../research/index.js");
    try {
      const source = registerManualSource({
        title: String(req.body?.title || "").trim(),
        authors: Array.isArray(req.body?.authors)
          ? req.body.authors.map((a: unknown) => String(a))
          : undefined,
        canonicalUrl: req.body?.canonicalUrl ? String(req.body.canonicalUrl) : undefined,
        doi: req.body?.doi ? String(req.body.doi) : undefined,
        abstract: req.body?.abstract ? String(req.body.abstract) : undefined,
        excerpt: req.body?.excerpt ? String(req.body.excerpt) : undefined,
        sourceType: req.body?.sourceType,
      });
      if (!source.title) {
        res.status(400).json({ error: "title_required" });
        return true;
      }
      res.json({ source });
    } catch (e) {
      res.status(400).json({
        error: "manual_source_failed",
        message: e instanceof Error ? e.message : String(e),
      });
    }
    return true;
  }

  // M30.3 Knowledge Graph
  if (path === "/api/graph/status" && method === "GET") {
    const kg = await import("../../knowledgeGraph/index.js");
    kg.seedGradientDescentSubgraph();
    res.json({
      milestone: "M30.3",
      engineVersion: kg.KG_ENGINE_VERSION,
      schemaVersion: kg.KG_SCHEMA_VERSION,
      stats: kg.graphStats(),
      relationTypeCount: kg.listRelationTypes().length,
      features: {
        sqliteAdjacency: true,
        evidenceBackedEdges: true,
        proposedNotAutoVerified: true,
        boundedTraversal: true,
        teacherBridge: true,
      },
    });
    return true;
  }

  if (path === "/api/graph/seed" && method === "POST") {
    const { seedGradientDescentSubgraph, graphStats } = await import(
      "../../knowledgeGraph/index.js"
    );
    const seeded = seedGradientDescentSubgraph();
    res.json({ seeded, stats: graphStats() });
    return true;
  }

  if (path === "/api/graph/resolve" && method === "GET") {
    const { resolveConcept, seedGradientDescentSubgraph } = await import(
      "../../knowledgeGraph/index.js"
    );
    seedGradientDescentSubgraph();
    const q = String(req.query?.q || "").trim();
    res.json(resolveConcept(q, { domainId: req.query?.domainId ? String(req.query.domainId) : undefined }));
    return true;
  }

  if (path === "/api/graph/nodes" && method === "GET") {
    const { listNodes, seedGradientDescentSubgraph } = await import("../../knowledgeGraph/index.js");
    seedGradientDescentSubgraph();
    res.json({
      nodes: listNodes({
        domainId: req.query?.domainId ? String(req.query.domainId) : undefined,
        nodeType: req.query?.nodeType ? String(req.query.nodeType) : undefined,
        limit: req.query?.limit ? Number(req.query.limit) : 50,
        offset: req.query?.offset ? Number(req.query.offset) : 0,
      }),
    });
    return true;
  }

  if (path.startsWith("/api/graph/nodes/") && method === "GET") {
    const { getNode, getNeighbors, buildTeacherGraphContext, seedGradientDescentSubgraph } =
      await import("../../knowledgeGraph/index.js");
    seedGradientDescentSubgraph();
    const id = decodeURIComponent(path.replace("/api/graph/nodes/", "").split("/")[0] || "");
    const node = getNode(id);
    if (!node) {
      res.status(404).json({ error: "node_not_found", id });
      return true;
    }
    res.json({
      node,
      neighbors: getNeighbors(id).map((n) => ({
        direction: n.direction,
        node: { id: n.node.id, canonicalName: n.node.canonicalName, nodeType: n.node.nodeType },
        edge: {
          id: n.edge.id,
          relationshipType: n.edge.relationshipType,
          verificationStatus: n.edge.verificationStatus,
          description: n.edge.description,
          lifecycle: n.edge.lifecycle,
          linkKind: n.edge.linkKind,
          evidenceCount: n.edge.evidenceRefs.length,
        },
      })),
      teacher: buildTeacherGraphContext(id),
    });
    return true;
  }

  if (path === "/api/graph/subgraph" && method === "GET") {
    const { extractSubgraph, seedGradientDescentSubgraph } = await import(
      "../../knowledgeGraph/index.js"
    );
    seedGradientDescentSubgraph();
    const id = String(req.query?.center || "kg-gradient-descent");
    const depth = Math.min(Math.max(Number(req.query?.depth) || 1, 0), 3);
    res.json(extractSubgraph(id, depth));
    return true;
  }

  if (path === "/api/graph/path" && method === "GET") {
    const { shortestPath, explainPath, seedGradientDescentSubgraph } = await import(
      "../../knowledgeGraph/index.js"
    );
    seedGradientDescentSubgraph();
    const from = String(req.query?.from || "");
    const to = String(req.query?.to || "");
    const pathResult = shortestPath(from, to);
    res.json({
      path: pathResult,
      explanation: pathResult ? explainPath(pathResult) : null,
    });
    return true;
  }

  if (path === "/api/graph/validate" && method === "GET") {
    const { validateGraph, seedGradientDescentSubgraph } = await import(
      "../../knowledgeGraph/index.js"
    );
    seedGradientDescentSubgraph();
    res.json({ issues: validateGraph() });
    return true;
  }

  if (path === "/api/graph/propose" && method === "POST") {
    const { proposeRelationship } = await import("../../knowledgeGraph/index.js");
    try {
      const edge = proposeRelationship({
        sourceNodeId: String(req.body?.sourceNodeId || ""),
        targetNodeId: String(req.body?.targetNodeId || ""),
        relationshipType: String(req.body?.relationshipType || ""),
        description: String(req.body?.description || "Proposed relationship"),
        conditions: Array.isArray(req.body?.conditions) ? req.body.conditions.map(String) : [],
        assumptions: Array.isArray(req.body?.assumptions) ? req.body.assumptions.map(String) : [],
        linkKind: req.body?.linkKind,
      });
      res.json({ edge });
    } catch (e) {
      res.status(400).json({
        error: "propose_failed",
        message: e instanceof Error ? e.message : String(e),
      });
    }
    return true;
  }

  if (path === "/api/graph/review" && method === "POST") {
    const { reviewProposedEdge } = await import("../../knowledgeGraph/index.js");
    try {
      const decision = String(req.body?.decision || "");
      if (decision !== "approve" && decision !== "reject") {
        res.status(400).json({ error: "decision_must_be_approve_or_reject" });
        return true;
      }
      const edge = reviewProposedEdge(String(req.body?.edgeId || ""), decision);
      res.json({ edge });
    } catch (e) {
      res.status(400).json({
        error: "review_failed",
        message: e instanceof Error ? e.message : String(e),
      });
    }
    return true;
  }

  // M30.4 AI Teacher
  if (path === "/api/teacher/status" && method === "GET") {
    const { TEACHER_ENGINE_VERSION, STRATEGY_REGISTRY } = await import("../../teacher/index.js");
    res.json({
      milestone: "M30.4",
      engineVersion: TEACHER_ENGINE_VERSION,
      strategies: STRATEGY_REGISTRY.map((s) => s.id),
      features: {
        learnerModel: true,
        lessonPlanner: true,
        adaptiveLevels: true,
        socratic: true,
        misconceptionDetection: true,
        graphIntegration: true,
        researchIntegration: true,
        offlineDeterministic: true,
        fakeMasteryForbidden: true,
      },
    });
    return true;
  }

  if (path === "/api/teacher/learners" && method === "POST") {
    const { createLearner } = await import("../../teacher/index.js");
    const learner = createLearner({
      language: req.body?.language ? String(req.body.language) : "vi",
      goals: Array.isArray(req.body?.goals) ? req.body.goals.map(String) : [],
    });
    res.json({ learner });
    return true;
  }

  if (path.startsWith("/api/teacher/learners/") && method === "GET") {
    const { getLearner, listSessionsForLearner, exportLearnerData } = await import(
      "../../teacher/index.js"
    );
    const id = path.replace("/api/teacher/learners/", "").split("/")[0] || "";
    if (path.endsWith("/export")) {
      res.json(exportLearnerData(id));
      return true;
    }
    const learner = getLearner(id);
    if (!learner) {
      res.status(404).json({ error: "learner_not_found" });
      return true;
    }
    res.json({ learner, sessions: listSessionsForLearner(id) });
    return true;
  }

  if (path.startsWith("/api/teacher/learners/") && method === "DELETE") {
    const { deleteLearnerData } = await import("../../teacher/index.js");
    const id = path.replace("/api/teacher/learners/", "").split("/")[0] || "";
    res.json(deleteLearnerData(id));
    return true;
  }

  if (path === "/api/teacher/sessions" && method === "POST") {
    const { startSession } = await import("../../teacher/index.js");
    const { clampExplanationLevel } = await import("../../teacher/types.js");
    try {
      const session = startSession({
        topic: String(req.body?.topic || "").trim(),
        learnerId: req.body?.learnerId ? String(req.body.learnerId) : undefined,
        level:
          req.body?.level != null && req.body?.level !== ""
            ? clampExplanationLevel(Number(req.body.level))
            : undefined,
        language: req.body?.language ? String(req.body.language) : undefined,
        preferSocratic: req.body?.preferSocratic === true,
      });
      res.json({ session });
    } catch (e) {
      res.status(400).json({
        error: "session_start_failed",
        message: e instanceof Error ? e.message : String(e),
      });
    }
    return true;
  }

  if (path.startsWith("/api/teacher/sessions/") && path.endsWith("/plan") && method === "POST") {
    const { planSession } = await import("../../teacher/index.js");
    const id = path.replace("/api/teacher/sessions/", "").replace(/\/plan$/, "");
    try {
      const result = await planSession(id, {
        strategy: req.body?.strategy,
        allowLive: req.body?.allowLive === true,
      });
      res.json(result);
    } catch (e) {
      res.status(400).json({
        error: "plan_failed",
        message: e instanceof Error ? e.message : String(e),
      });
    }
    return true;
  }

  if (path.startsWith("/api/teacher/sessions/") && path.endsWith("/teach") && method === "POST") {
    const { teachOrSocratic } = await import("../../teacher/index.js");
    const id = path.replace("/api/teacher/sessions/", "").replace(/\/teach$/, "");
    try {
      const result = await teachOrSocratic(id, {
        learnerReply: req.body?.learnerReply ? String(req.body.learnerReply) : undefined,
        allowLive: req.body?.allowLive === true,
      });
      res.json(result);
    } catch (e) {
      res.status(400).json({
        error: "teach_failed",
        message: e instanceof Error ? e.message : String(e),
      });
    }
    return true;
  }

  if (path.startsWith("/api/teacher/sessions/") && path.endsWith("/answer") && method === "POST") {
    const { submitPracticeAnswer } = await import("../../teacher/index.js");
    const id = path.replace("/api/teacher/sessions/", "").replace(/\/answer$/, "");
    try {
      const result = submitPracticeAnswer(
        id,
        String(req.body?.questionId || ""),
        String(req.body?.answer || "")
      );
      res.json(result);
    } catch (e) {
      res.status(400).json({
        error: "answer_failed",
        message: e instanceof Error ? e.message : String(e),
      });
    }
    return true;
  }

  if (path.startsWith("/api/teacher/sessions/") && path.endsWith("/pause") && method === "POST") {
    const { pauseSession } = await import("../../teacher/index.js");
    const id = path.replace("/api/teacher/sessions/", "").replace(/\/pause$/, "");
    try {
      res.json({ session: pauseSession(id) });
    } catch (e) {
      res.status(400).json({ error: "pause_failed", message: e instanceof Error ? e.message : String(e) });
    }
    return true;
  }

  if (path.startsWith("/api/teacher/sessions/") && path.endsWith("/resume") && method === "POST") {
    const { resumeSession } = await import("../../teacher/index.js");
    const id = path.replace("/api/teacher/sessions/", "").replace(/\/resume$/, "");
    try {
      res.json({ session: resumeSession(id) });
    } catch (e) {
      res.status(400).json({ error: "resume_failed", message: e instanceof Error ? e.message : String(e) });
    }
    return true;
  }

  if (path.startsWith("/api/teacher/sessions/") && method === "GET") {
    const { getSession } = await import("../../teacher/index.js");
    const id = path.replace("/api/teacher/sessions/", "").split("/")[0] || "";
    const session = getSession(id);
    if (!session) {
      res.status(404).json({ error: "session_not_found" });
      return true;
    }
    res.json({ session });
    return true;
  }

  if (path === "/api/teacher/run" && method === "POST") {
    const { runDiagnosticToCompletion } = await import("../../teacher/index.js");
    const { clampExplanationLevel } = await import("../../teacher/types.js");
    try {
      const result = await runDiagnosticToCompletion({
        topic: String(req.body?.topic || "").trim(),
        level: clampExplanationLevel(req.body?.level != null ? Number(req.body.level) : 2),
        learnerId: req.body?.learnerId ? String(req.body.learnerId) : undefined,
        answers: req.body?.answers,
      });
      res.json(result);
    } catch (e) {
      res.status(400).json({
        error: "teacher_run_failed",
        message: e instanceof Error ? e.message : String(e),
      });
    }
    return true;
  }

  // Prompt Intelligence — prompts.chat MCP (M15.2)
  if (path === "/api/prompts/status" && method === "GET") {
    const { promptsKeyStatus } = await import("../../prompts/promptsKey.js");
    const { getPromptsChatMcp, resolvePromptsMcpMock } = await import(
      "../../prompts/promptsChatMcp.js"
    );
    const { loadLocalLibrary } = await import("../../prompts/localLibrary.js");
    const ks = promptsKeyStatus();
    const mock = resolvePromptsMcpMock({ queryMock: req.query?.mock });
    const client = getPromptsChatMcp(mock ? { mock: true } : undefined);
    const survey = await client.survey();
    res.json({
      milestone: "M17.1",
      endpoint: survey.endpoint,
      transport: survey.transport,
      protocolVersion: survey.protocolVersion,
      liveOk: survey.liveOk,
      mock: client.isMock(),
      keyPresent: ks.present,
      keyFingerprint: ks.fingerprint,
      keySource: ks.source,
      serverName: survey.serverName,
      serverVersion: survey.serverVersion,
      toolCount: survey.toolCount,
      tools: survey.tools,
      librarySize: loadLocalLibrary().length,
      spendCents: 0,
      features: {
        mcpConnector: true,
        promptIntelligence: true,
        promptIntelligenceCore: true,
        freeProduceWiring: true,
        verifiedCache: true,
        circuitBreaker: true,
        agentWiring: true,
        localLibrary: true,
        securityRedaction: true,
        workflows: ["discoverAndRank", "enrichAgents", "curateLibrary"],
      },
      note: "API key never returned — fingerprint only. mock≠live: PROMPTS_MCP_MODE=mock|offline is labeled mcp_mock, never mcp_live.",
    });
    return true;
  }

  if (path === "/api/prompts/search" && method === "GET") {
    const { PromptIntelligenceEngine } = await import("../../prompts/promptIntelligence.js");
    const { getPromptsChatMcp, resolvePromptsMcpMock } = await import(
      "../../prompts/promptsChatMcp.js"
    );
    const q = String(req.query?.q || req.query?.query || "short form script").trim();
    const role = String(req.query?.role || "script") as
      | "script"
      | "hook"
      | "storyboard"
      | "visual"
      | "research"
      | "audio"
      | "growth"
      | "vs_camera"
      | "general";
    const mock = resolvePromptsMcpMock({ queryMock: req.query?.mock });
    const client = getPromptsChatMcp(mock ? { mock: true } : undefined);
    const engine = new PromptIntelligenceEngine();
    const report = await engine.resolve({
      query: q,
      role,
      language: String(req.query?.language || "vi"),
      limit: Math.min(Math.max(finiteOr(req.query?.limit, 8), 1), 32),
      client,
      cacheToLocal: true,
    });
    res.json({
      query: q,
      role,
      mock: client.isMock(),
      mcpConnected: report.mcpConnected,
      keyFingerprint: report.keyFingerprint,
      spendCents: 0,
      selected: report.selected,
      discovered: report.discovered,
      agentHints: report.agentHints,
      warnings: report.warnings,
    });
    return true;
  }

  if (path === "/api/prompts/library" && method === "GET") {
    const { loadLocalLibrary } = await import("../../prompts/localLibrary.js");
    const lib = loadLocalLibrary();
    res.json({
      count: lib.length,
      items: lib.map((e) => ({
        id: e.id,
        title: e.title,
        role: e.role,
        description: e.description,
        tags: e.tags,
        source: e.source,
        curatedAt: e.curatedAt,
        contentPreview: e.content.slice(0, 200),
      })),
    });
    return true;
  }

  if (path === "/api/prompts/plan" && method === "POST") {
    const { runAllPromptWorkflows } = await import("../../prompts/workflows.js");
    const { resolvePromptsMcpMock } = await import("../../prompts/promptsChatMcp.js");
    const topic = String(req.body?.topic || req.body?.query || "short form hook").trim();
    const language = String(req.body?.language || "vi");
    const mock = resolvePromptsMcpMock({ bodyMock: req.body?.mock });
    const { results, outPath, spendCents } = await runAllPromptWorkflows({
      topic,
      language,
      mock,
      saveRemote: Boolean(req.body?.saveRemote),
    });
    res.json({
      topic,
      language,
      mock,
      spendCents,
      outPath,
      workflows: results.map((r) => ({
        workflow: r.workflow,
        ok: r.ok,
        summary: r.summary,
        curatedId: r.curatedId,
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
        error: r.error,
      })),
      note: "3 workflows · $0 · key fingerprint only in logs",
    });
    return true;
  }

  // Analysis Intelligence — M15.3
  if (path === "/api/analysis/status" && method === "GET") {
    const { listJobs, loadLearningMemory } = await import("../../analysis/analysisStore.js");
    const { listExperiments } = await import("../../analysis/experiments.js");
    const { ANALYSIS_ENGINE_VERSION, ANALYSIS_PROMPT_VERSION, SCORE_DISCLAIMER } = await import(
      "../../analysis/types.js"
    );
    // Match GET /api/analysis/jobs scoping — do not list cross-tenant history the client cannot open.
    const scope = scopedUserFilter(user);
    let scopedJobs = listJobs(40);
    if (!scope.admin && scope.userId) {
      scopedJobs = scopedJobs.filter((j) => !j.tenantUserId || j.tenantUserId === scope.userId);
    }
    const history = scopedJobs.slice(0, 20).map((j) => ({
      id: j.id,
      status: j.status,
      qualityStatus: j.qualityStatus,
      mode: j.mode,
      topic: j.topic,
      videoJobId: j.videoJobId,
      demo: j.demo,
      createdAt: j.createdAt,
      scores: {
        technical: j.scores.technical,
        editorial: j.scores.editorial,
        fact: j.scores.fact,
        heuristicRetention: j.scores.heuristicRetention,
        realPerformance: j.scores.realPerformance,
      },
      performanceStatus: j.performance.status,
    }));
    res.json({
      milestone: "M15.3.2",
      engineVersion: ANALYSIS_ENGINE_VERSION,
      promptVersion: ANALYSIS_PROMPT_VERSION,
      disclaimer: SCORE_DISCLAIMER,
      spendCents: 0,
      features: {
        orchestratorModes: ["quick", "deep", "full", "content", "script", "visual", "audio", "performance"],
        moduleProvenance: true,
        separateScores: true,
        recommendOnly: true,
        learningMemory: true,
        experimentsAb: true,
        noFakeSignificance: true,
        performanceNotConnected: true,
        csvImport: true,
        e2eJobMetricsImport: true,
        metricProvenance: true,
        noFakeTikTokScrape: true,
        tenantScopedAnalytics: true,
        noAutoEditProdPrompts: true,
        calibratedScoring: true,
        noVanityDefaults: true,
        mp4TimelineSampling: true,
        forceReanalyze: true,
        analysisCache: true,
        qualityStatusSeparateFromJob: true,
        historyTenantScoped: true,
      },
      learningMemoryCount: loadLearningMemory().length,
      experimentCount: listExperiments().length,
      history,
      liveVsMock: {
        analysisEngine: "live_local",
        performancePlatformApis: "NOT_CONNECTED",
        recommendations: "evidence_only",
      },
    });
    return true;
  }

  if (path === "/api/analysis/run" && method === "POST") {
    const { AnalysisIntelligenceEngine } = await import("../../analysis/analysisEngine.js");
    const mode = String(req.body?.mode || "full");
    const videoJobId = req.body?.videoJobId ? String(req.body.videoJobId) : undefined;
    if (videoJobId && user) {
      const owner = getVideoJobOwner(videoJobId);
      // Free-pipeline jobs may not be in DB — only enforce when owner row exists
      if (owner && canAccessResource(user, owner) === "deny") {
        res.status(404).json({ error: "Video job not found" });
        return true;
      }
    }
    const engine = new AnalysisIntelligenceEngine();
    const job = await engine.run({
      mode: mode as import("../../analysis/types.js").AnalysisMode,
      videoJobId,
      workDir: req.body?.workDir ? String(req.body.workDir) : undefined,
      topic: req.body?.topic ? String(req.body.topic) : undefined,
      language: req.body?.language ? String(req.body.language) : "vi",
      script: req.body?.script ? String(req.body.script) : undefined,
      tenantUserId: user?.id,
      demo: !!req.body?.demo,
      historyParentId: req.body?.historyParentId ? String(req.body.historyParentId) : undefined,
      performanceCsvPath: req.body?.performanceCsvPath
        ? String(req.body.performanceCsvPath)
        : undefined,
      timeoutMs: (() => {
        if (req.body?.timeoutMs == null || req.body?.timeoutMs === "") return undefined;
        const n = Number(req.body.timeoutMs);
        return Number.isFinite(n) && n > 0 ? n : undefined;
      })(),
      forceReanalyze: !!req.body?.forceReanalyze || !!req.body?.force,
    });
    // Job completed ≠ quality pass
    res.status(job.status === "failed" ? 422 : 200).json({
      job,
      qualityStatus: job.qualityStatus,
      cache: job.cache,
      note: job.demo
        ? "DEMO analysis"
        : `Analysis ${job.status} · qualityStatus=${job.qualityStatus || "UNKNOWN"} · cacheHit=${job.cache?.hit ?? false}`,
    });
    return true;
  }

  if (path === "/api/analysis/jobs" && method === "GET") {
    const { listJobs } = await import("../../analysis/analysisStore.js");
    const scope = scopedUserFilter(user);
    let jobs = listJobs(40);
    if (!scope.admin && scope.userId) {
      jobs = jobs.filter((j) => !j.tenantUserId || j.tenantUserId === scope.userId);
    }
    res.json({ jobs });
    return true;
  }

  if (path.startsWith("/api/analysis/jobs/") && method === "GET") {
    const { loadJob } = await import("../../analysis/analysisStore.js");
    const id = path.replace("/api/analysis/jobs/", "").split("/")[0];
    const job = loadJob(id);
    if (!job) {
      res.status(404).json({ error: "Analysis job not found" });
      return true;
    }
    if (user && job.tenantUserId && canAccessResource(user, job.tenantUserId) === "deny") {
      res.status(404).json({ error: "Analysis job not found" });
      return true;
    }
    res.json({ job });
    return true;
  }

  if (path === "/api/analysis/performance/import" && method === "POST") {
    const {
      parsePerformanceCsv,
      manualPerformanceEntry,
      loadPerformanceFromCsvPath,
      loadDefaultE2eJobMetrics,
      summarizeProvenance,
      DEFAULT_E2E_JOB_METRICS_CSV,
    } = await import("../../analysis/performance.js");
    const jobId =
      req.body?.jobId != null && String(req.body.jobId).trim()
        ? String(req.body.jobId).trim()
        : undefined;

    // Seed / path import — e2e-job-metrics.csv (no TikTok scrape)
    if (req.body?.useDefaultE2eSeed || req.body?.csvPath) {
      const csvPath = req.body?.useDefaultE2eSeed
        ? DEFAULT_E2E_JOB_METRICS_CSV
        : String(req.body.csvPath);
      const metrics = req.body?.useDefaultE2eSeed
        ? loadDefaultE2eJobMetrics({ jobId })
        : loadPerformanceFromCsvPath(csvPath, { jobId });
      if (!metrics.jobMetrics?.length && metrics.status === "NOT_CONNECTED" && metrics.source === "none") {
        res.status(400).json({ error: metrics.note, metrics, path: csvPath });
        return true;
      }
      res.json({
        metrics,
        rows: metrics.jobMetrics?.length ?? 0,
        format: metrics.format,
        provenance: summarizeProvenance(metrics),
        path: csvPath,
        scrapedTikTok: false,
      });
      return true;
    }

    if (req.body?.csvText) {
      const parsed = parsePerformanceCsv(String(req.body.csvText), { jobId });
      if (!parsed.metrics) {
        res.status(400).json({ error: parsed.error || "CSV parse failed", format: parsed.format });
        return true;
      }
      res.json({
        metrics: parsed.metrics,
        rows: parsed.rows.length,
        format: parsed.format,
        provenance: summarizeProvenance(parsed.metrics),
        scrapedTikTok: false,
      });
      return true;
    }
    const optNum = (raw: unknown): number | undefined => {
      if (raw == null || raw === "") return undefined;
      const n = Number(raw);
      return Number.isFinite(n) ? n : undefined;
    };
    const metrics = manualPerformanceEntry({
      views: optNum(req.body?.views),
      likes: optNum(req.body?.likes),
      comments: optNum(req.body?.comments),
      shares: optNum(req.body?.shares),
      awtSec: optNum(req.body?.awtSec),
      completionRate: optNum(req.body?.completionRate),
      demo: !!req.body?.demo,
    });
    if (metrics.status === "NOT_CONNECTED") {
      res.status(400).json({ error: metrics.note, metrics });
      return true;
    }
    res.json({
      metrics,
      format: metrics.format,
      provenance: summarizeProvenance(metrics),
      scrapedTikTok: false,
    });
    return true;
  }

  if (path === "/api/analysis/experiments" && method === "GET") {
    const { listExperiments } = await import("../../analysis/experiments.js");
    res.json({ experiments: listExperiments() });
    return true;
  }

  if (path === "/api/analysis/experiments" && method === "POST") {
    const { createExperiment } = await import("../../analysis/experiments.js");
    try {
      const exp = createExperiment({
        name: String(req.body?.name || "Untitled experiment"),
        hypothesis: String(req.body?.hypothesis || ""),
        variants: Array.isArray(req.body?.variants) ? req.body.variants : [],
        metricsSource: req.body?.metricsSource || "none",
      });
      res.json({ experiment: exp });
    } catch (e) {
      res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
    }
    return true;
  }


  return false;
}

export const knowledgeTeacherSubRouter: LegacyApiSubRouterModule = {
  id: "api.routes.knowledge-teacher",
  domain: "knowledge_research_graph_teacher_prompts_analysis",
  handler: handleKnowledgeTeacherRoutes,
};
