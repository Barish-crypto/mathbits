/**
 * Legacy API Sub-Router — M6.1–M6.8 Platform Control Plane, Unified Create & Observability.
 */
import fs from "node:fs";
import { finiteOr } from "../../utils/finiteNumber.js";
import type { LegacyApiRouteContext, LegacyApiSubRouterModule } from "./types.js";

export async function handleM6PlatformRoutes(ctx: LegacyApiRouteContext): Promise<boolean> {
  const { db, req, res, path, method, user } = ctx;

  // ── M6: Universal Knowledge-to-Video Operating System ────────────────
  if (path === "/api/m6/status" && method === "GET") {
    const { M6KnowledgeToVideoOS, M6_DEFAULT_WORKFLOW_DEFINITION } = await import("../../m6/index.js");
    const osInst = new M6KnowledgeToVideoOS();
    res.json({
      diagnostics: osInst.getDiagnostics(),
      workflow: M6_DEFAULT_WORKFLOW_DEFINITION,
      templates: osInst.listTemplates(),
      recoveryEvents: osInst.recovery.listEvents().slice(-25),
    });
    return true;
  }

  if (path === "/api/m6/templates" && method === "GET") {
    const { listProductionTemplates } = await import("../../m6/index.js");
    res.json({ templates: listProductionTemplates() });
    return true;
  }

  if (path === "/api/m6/recovery/sweep" && method === "POST") {
    if (user && user.role === "viewer") {
      res.status(403).json({ error: "Forbidden: viewer role cannot trigger recovery sweeps" });
      return true;
    }
    const { M6KnowledgeToVideoOS } = await import("../../m6/index.js");
    const osInst = new M6KnowledgeToVideoOS();
    const result = osInst.recovery.runRecoverySweep();
    res.json({ ok: true, ...result, recentEvents: osInst.recovery.listEvents().slice(-20) });
    return true;
  }

  if (path === "/api/m6/artifacts" && method === "GET") {
    const { M6KnowledgeToVideoOS, authorizeM6JobAccess } = await import("../../m6/index.js");
    const osInst = new M6KnowledgeToVideoOS();
    const visible = osInst.artifacts.listAll().filter((a) => authorizeM6JobAccess(user, a.ownerId).allowed);
    res.json({ artifacts: visible });
    return true;
  }

  if (path === "/api/m6/jobs" && method === "GET") {
    const { M6KnowledgeToVideoOS, authorizeM6JobAccess } = await import("../../m6/index.js");
    const osInst = new M6KnowledgeToVideoOS();
    const jobs = osInst.controlPlane.listJobs().filter((j) => authorizeM6JobAccess(user, j.ownerId).allowed);
    res.json({ jobs, scheduler: osInst.scheduler.getSnapshot() });
    return true;
  }

  if (path === "/api/m6/jobs" && method === "POST") {
    const { M6KnowledgeToVideoOS, validateTopicInput } = await import("../../m6/index.js");
    const body = (req.body || {}) as Record<string, unknown>;
    const valid = validateTopicInput(body.topic);
    if (!valid.ok || !valid.topic) {
      res.status(400).json({ error: valid.error ?? "Invalid topic" });
      return true;
    }
    const osInst = new M6KnowledgeToVideoOS();
    const priority =
      body.priority === "low" || body.priority === "high" || body.priority === "urgent"
        ? body.priority
        : "normal";
    const outcome = await osInst.submitAndRunJob({
      topic: valid.topic,
      ownerId: user?.id ?? "local-system",
      idempotencyKey: body.idempotencyKey ? String(body.idempotencyKey) : undefined,
      language: body.language ? String(body.language) : "vi",
      orientation: body.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
      targetDurationSec: Number.isFinite(Number(body.targetDurationSec))
        ? Math.max(45, Math.min(60, Number(body.targetDurationSec)))
        : 52,
      priority,
      runMediaRender: body.runMediaRender !== false,
      enableRefinement: body.enableRefinement !== false,
    });
    res.status(outcome.job.status === "BLOCKED" ? 422 : 201).json(outcome);
    return true;
  }

  const m6JobMatch = path.match(/^\/api\/m6\/jobs\/([^/]+)(?:\/(action|video))?$/);
  if (m6JobMatch) {
    const { M6KnowledgeToVideoOS, isValidSafeId, assertPathWithinRoot, authorizeM6JobAccess } = await import("../../m6/index.js");
    let rawJobId = "";
    try {
      rawJobId = decodeURIComponent(m6JobMatch[1]!);
    } catch {
      res.status(400).json({ error: "Invalid URL-encoded jobId" });
      return true;
    }
    if (!isValidSafeId(rawJobId)) {
      res.status(400).json({ error: "Invalid jobId format (path traversal or unsafe characters blocked)" });
      return true;
    }
    const m6JobId = rawJobId;
    const sub = m6JobMatch[2];
    const osInst = new M6KnowledgeToVideoOS();
    const job = osInst.controlPlane.getJob(m6JobId);
    if (!job) {
      res.status(404).json({ error: `M6 job not found: ${m6JobId}` });
      return true;
    }
    const auth = authorizeM6JobAccess(user, job.ownerId);
    if (!auth.allowed) {
      res.status(403).json({ error: auth.reason });
      return true;
    }
    if (!sub && method === "GET") {
      res.json({
        job,
        artifacts: osInst.artifacts.listByJob(m6JobId),
        traceability: osInst.getTraceability(m6JobId),
        auditEvents: osInst.controlPlane.listAuditEvents(m6JobId),
      });
      return true;
    }
    if (sub === "action" && method === "POST") {
      const action = String((req.body as Record<string, unknown>)?.action ?? "");
      const actor = user?.id ?? "operator";
      if (action === "pause") {
        res.json(osInst.pauseJob(m6JobId, actor));
        return true;
      }
      if (action === "cancel") {
        res.json(osInst.cancelJob(m6JobId, actor));
        return true;
      }
      if (action === "resume" || action === "retry") {
        const outcome = await osInst.executeExistingJob(m6JobId, {
          runMediaRender: Boolean(job.finalVideo),
        });
        res.json(outcome);
        return true;
      }
      res.status(400).json({ error: "action must be pause, resume, cancel, or retry" });
      return true;
    }
    if (sub === "video" && method === "GET") {
      const mp4Path = job.finalVideo?.mp4Path;
      if (!mp4Path) {
        res.status(404).json({ error: "Rendered MP4 not available for this M6 job" });
        return true;
      }
      const safeMp4 = assertPathWithinRoot(job.workDir, mp4Path);
      if (!fs.existsSync(safeMp4)) {
        res.status(404).json({ error: "Rendered MP4 missing on disk" });
        return true;
      }
      if (typeof res.sendFile === "function") {
        res.sendFile(safeMp4, "video/mp4");
      } else {
        res.json({ mp4Path: safeMp4 });
      }
      return true;
    }
  }

  // ── M6.2: Universal Workflow Engine (/api/m6/workflows/*) ─────────────
  if (path === "/api/m6/workflows/templates" && method === "GET") {
    const { listM62WorkflowTemplates, REUSABLE_SUBWORKFLOWS } = await import("../../m62/index.js");
    res.json({
      templates: listM62WorkflowTemplates(),
      subworkflows: REUSABLE_SUBWORKFLOWS.map((s) => ({
        id: s.id,
        name: s.name,
        version: s.version,
        nodeCount: s.nodes.length,
      })),
    });
    return true;
  }

  const m62DefMatch = path.match(/^\/api\/m6\/workflows\/definitions\/([^/]+)$/);
  if (m62DefMatch && method === "GET") {
    const { isValidSafeId } = await import("../../m6/index.js");
    const { getSharedM62WorkflowRuntime, getM62WorkflowTemplate } = await import("../../m62/index.js");
    let rawId = "";
    try {
      rawId = decodeURIComponent(m62DefMatch[1]!);
    } catch {
      res.status(400).json({ error: "Invalid URL-encoded workflow id" });
      return true;
    }
    if (!isValidSafeId(rawId)) {
      res.status(400).json({ error: "Invalid workflow id format" });
      return true;
    }
    const version = String(req.query?.version || "1.0.0");
    if (!isValidSafeId(version)) {
      res.status(400).json({ error: "Invalid workflow version format" });
      return true;
    }
    const rt = getSharedM62WorkflowRuntime();
    const def = rt.engine.getDefinition(rawId, version) ?? getM62WorkflowTemplate(rawId)?.definition;
    if (!def) {
      res.status(404).json({ error: `Workflow definition not found: ${rawId}@${version}` });
      return true;
    }
    res.json({ definition: def, validation: rt.engine.validate(def) });
    return true;
  }

  if (path === "/api/m6/workflows/validate" && method === "POST") {
    const { getSharedM62WorkflowRuntime, getM62WorkflowTemplate } = await import("../../m62/index.js");
    const body = (req.body || {}) as Record<string, unknown>;
    const rt = getSharedM62WorkflowRuntime();
    const def = body.definition
      ? (body.definition as Parameters<typeof rt.engine.validate>[0])
      : body.templateId
        ? getM62WorkflowTemplate(String(body.templateId))?.definition
        : undefined;
    if (!def) {
      res.status(400).json({ error: "Provide a workflow definition or valid templateId" });
      return true;
    }
    const result = rt.engine.validate(def);
    res.status(result.valid ? 200 : 422).json(result);
    return true;
  }

  if (path === "/api/m6/workflows/executions" && method === "GET") {
    const { authorizeM6JobAccess } = await import("../../m6/index.js");
    const { getSharedM62WorkflowRuntime, sanitizeExecutionForApi } = await import("../../m62/index.js");
    const rt = getSharedM62WorkflowRuntime();
    const jobIdFilter = req.query?.jobId ? String(req.query.jobId) : undefined;
    const all = rt.engine.store.listExecutions(jobIdFilter ? { jobId: jobIdFilter } : undefined);
    const visible = all
      .filter((ex) => authorizeM6JobAccess(user, ex.owner_id).allowed)
      .map((ex) => sanitizeExecutionForApi(ex));
    res.json({ executions: visible });
    return true;
  }

  if (path === "/api/m6/workflows/executions" && method === "POST") {
    if (user && user.role === "viewer") {
      res.status(403).json({ error: "Forbidden: viewer role cannot start workflow executions" });
      return true;
    }
    const { authorizeM6JobAccess, isValidSafeId, validateTopicInput } = await import("../../m6/index.js");
    const {
      getSharedM62WorkflowRuntime,
      getM62WorkflowTemplate,
      selectM62TemplateForDomain,
      sanitizeExecutionForApi,
    } = await import("../../m62/index.js");
    const { runDomainPipeline } = await import("../../domains/index.js");

    const body = (req.body || {}) as Record<string, unknown>;
    const rt = getSharedM62WorkflowRuntime();

    let jobId = body.jobId ? String(body.jobId) : "";
    let topic = body.topic ? String(body.topic) : "";
    let ownerId = user?.id ?? "local-system";

    if (jobId) {
      if (!isValidSafeId(jobId)) {
        res.status(400).json({ error: "Invalid jobId format" });
        return true;
      }
      const existingJob = rt.controlPlane.getJob(jobId);
      if (!existingJob) {
        res.status(404).json({ error: `M6.1 job not found: ${jobId}` });
        return true;
      }
      const auth = authorizeM6JobAccess(user, existingJob.ownerId);
      if (!auth.allowed) {
        res.status(403).json({ error: auth.reason });
        return true;
      }
      topic = topic || existingJob.topic;
      ownerId = existingJob.ownerId;
    } else {
      const validTopic = validateTopicInput(body.topic);
      if (!validTopic.ok || !validTopic.topic) {
        res.status(400).json({ error: validTopic.error ?? "Invalid topic" });
        return true;
      }
      topic = validTopic.topic;
      const created = rt.controlPlane.createJob(
        {
          topic,
          ownerId,
          idempotencyKey: body.idempotencyKey ? String(body.idempotencyKey) : undefined,
          language: body.language ? String(body.language) : "vi",
          orientation: body.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
          targetDurationSec: Number.isFinite(Number(body.targetDurationSec))
            ? Math.max(45, Math.min(60, Number(body.targetDurationSec)))
            : 52,
          priority:
            body.priority === "low" || body.priority === "high" || body.priority === "urgent"
              ? body.priority
              : "normal",
        },
        "m6.2.0"
      );
      jobId = created.job.jobId;
    }

    const tpl = body.templateId
      ? getM62WorkflowTemplate(String(body.templateId))
      : selectM62TemplateForDomain(runDomainPipeline(topic).model?.domainId ?? null);
    if (!tpl) {
      res.status(400).json({ error: `Unknown workflow templateId: ${String(body.templateId)}` });
      return true;
    }

    try {
      const exec = await rt.engine.startWorkflow({
        definition: tpl.definition,
        jobId,
        ownerId,
        inputs: {
          topic,
          language: body.language ? String(body.language) : "vi",
          orientation: body.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
          targetDurationSec: Number.isFinite(Number(body.targetDurationSec))
            ? Math.max(45, Math.min(60, Number(body.targetDurationSec)))
            : 52,
          runMediaRender: body.runMediaRender !== false,
          enableRefinement: body.enableRefinement !== false,
        },
      });
      res.status(exec.status === "BLOCKED" ? 422 : 201).json({
        execution: sanitizeExecutionForApi(exec),
        events: rt.engine.store.listEvents(exec.execution_id),
        checkpoints: rt.engine.store.listCheckpoints(exec.execution_id),
      });
    } catch (err) {
      res.status(422).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  const m62ExecMatch = path.match(/^\/api\/m6\/workflows\/executions\/([^/]+)(?:\/(action|history|nodes\/([^/]+)))?$/);
  if (m62ExecMatch) {
    const { authorizeM6JobAccess, isValidSafeId } = await import("../../m6/index.js");
    const { getSharedM62WorkflowRuntime, sanitizeExecutionForApi } = await import("../../m62/index.js");
    let execId = "";
    try {
      execId = decodeURIComponent(m62ExecMatch[1]!);
    } catch {
      res.status(400).json({ error: "Invalid URL-encoded executionId" });
      return true;
    }
    if (!isValidSafeId(execId)) {
      res.status(400).json({ error: "Invalid executionId format (unsafe characters blocked)" });
      return true;
    }
    const rt = getSharedM62WorkflowRuntime();
    const exec = rt.engine.store.getExecution(execId);
    if (!exec) {
      res.status(404).json({ error: `Workflow execution not found: ${execId}` });
      return true;
    }
    const auth = authorizeM6JobAccess(user, exec.owner_id);
    if (!auth.allowed) {
      res.status(403).json({ error: auth.reason });
      return true;
    }

    const sub = m62ExecMatch[2];
    const nodeParam = m62ExecMatch[3];

    if (!sub && method === "GET") {
      const def = rt.engine.getDefinition(exec.workflow_id, exec.workflow_version) ?? null;
      res.json({
        execution: sanitizeExecutionForApi(exec),
        definition: def,
        events: rt.engine.store.listEvents(execId),
        checkpoints: rt.engine.store.listCheckpoints(execId),
      });
      return true;
    }

    if (sub === "history" && method === "GET") {
      res.json({
        executionId: execId,
        events: rt.engine.store.listEvents(execId),
        checkpoints: rt.engine.store.listCheckpoints(execId),
      });
      return true;
    }

    if (nodeParam && method === "GET") {
      let nodeId = "";
      try {
        nodeId = decodeURIComponent(nodeParam);
      } catch {
        res.status(400).json({ error: "Invalid nodeId encoding" });
        return true;
      }
      if (!isValidSafeId(nodeId)) {
        res.status(400).json({ error: "Invalid nodeId format" });
        return true;
      }
      const ns = exec.node_states[nodeId];
      if (!ns) {
        res.status(404).json({ error: `Node ${nodeId} not found in execution ${execId}` });
        return true;
      }
      res.json({
        executionId: execId,
        node: sanitizeExecutionForApi({ ...exec, node_states: { [nodeId]: ns } }).node_states[nodeId],
        events: rt.engine.store.listEvents(execId).filter((e) => e.node_id === nodeId),
        checkpoints: rt.engine.store.listCheckpoints(execId).filter((c) => c.node_id === nodeId),
      });
      return true;
    }

    if (sub === "action" && method === "POST") {
      if (user && user.role === "viewer") {
        res.status(403).json({ error: "Forbidden: viewer role cannot mutate workflow execution state" });
        return true;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const action = String(body.action ?? "");
      try {
        if (action === "pause") {
          const updated = rt.engine.pauseExecution(execId);
          res.json({ execution: sanitizeExecutionForApi(updated) });
          return true;
        }
        if (action === "cancel") {
          const updated = await rt.engine.cancelExecution(execId, String(body.reason ?? "Cancelled via API"));
          res.json({ execution: sanitizeExecutionForApi(updated) });
          return true;
        }
        if (action === "resume") {
          const updated = await rt.engine.resumeExecution({
            executionId: execId,
            approveWaitingNodes: Boolean(body.approveWaitingNodes),
          });
          res.json({ execution: sanitizeExecutionForApi(updated) });
          return true;
        }
        if (action === "retry_node") {
          const nodeId = String(body.nodeId ?? "");
          if (!isValidSafeId(nodeId)) {
            res.status(400).json({ error: "Valid nodeId required for retry_node" });
            return true;
          }
          const updated = await rt.engine.retryNode({ executionId: execId, nodeId });
          res.json({ execution: sanitizeExecutionForApi(updated) });
          return true;
        }
        res.status(400).json({ error: "action must be pause, resume, cancel, or retry_node" });
      } catch (err) {
        res.status(422).json({ error: err instanceof Error ? err.message : String(err) });
      }
      return true;
    }
  }

  // ── M6.4: Universal Artifact Registry (/api/m6/registry/*) ────────────
  if (path === "/api/m6/registry/artifacts" && method === "GET") {
    const { getSharedM64Registry, UNIVERSAL_ARTIFACT_TYPES } = await import("../../m64/index.js");
    const reg = getSharedM64Registry({ db: db });
    const q = (req.query || {}) as Record<string, unknown>;
    const limit = Number.isFinite(Number(q.limit)) ? Number(q.limit) : 50;
    const offset = Number.isFinite(Number(q.offset)) ? Number(q.offset) : 0;
    const typeParam = typeof q.type === "string" && UNIVERSAL_ARTIFACT_TYPES.includes(q.type as any)
      ? (q.type as any)
      : undefined;
    const result = reg.listArtifacts({
      job_id: typeof q.job_id === "string" && q.job_id ? q.job_id : undefined,
      type: typeParam,
      lifecycle_status: typeof q.lifecycle_status === "string" && q.lifecycle_status ? (q.lifecycle_status as any) : undefined,
      integrity_status: typeof q.integrity_status === "string" && q.integrity_status ? (q.integrity_status as any) : undefined,
      search: typeof q.search === "string" && q.search ? q.search : undefined,
      limit,
      offset,
    });
    const visible = result.artifacts
      .filter((a) => reg.authorizeAccess(user, a).allowed)
      .map((a) => reg.sanitizeArtifactForApi(a));
    res.json({
      artifacts: visible,
      total: visible.length,
      limit: result.limit,
      offset: result.offset,
      artifactTypes: UNIVERSAL_ARTIFACT_TYPES,
      storageUsage: reg.getStorageUsage(user && user.role !== "owner" && user.role !== "admin" ? user.id : undefined),
      cacheStats: reg.getCacheStats(),
    });
    return true;
  }

  if (path === "/api/m6/registry/artifacts" && method === "POST") {
    if (user && user.role === "viewer") {
      res.status(403).json({ error: "Forbidden: viewer role cannot register artifacts" });
      return true;
    }
    const { getSharedM64Registry } = await import("../../m64/index.js");
    const reg = getSharedM64Registry({ db: db });
    const body = (req.body || {}) as Record<string, unknown>;
    try {
      const registered = reg.registerArtifact({
        type: String(body.type ?? "OTHER") as any,
        name: String(body.name ?? "artifact"),
        description: typeof body.description === "string" ? body.description : "",
        logical_key: typeof body.logical_key === "string" ? body.logical_key : undefined,
        job_id: String(body.job_id ?? ""),
        owner_id: user?.id ?? "local-system",
        tenant_id: typeof body.tenant_id === "string" ? body.tenant_id : "default",
        workflow_execution_id: typeof body.workflow_execution_id === "string" ? body.workflow_execution_id : null,
        workflow_node_id: typeof body.workflow_node_id === "string" ? body.workflow_node_id : null,
        producer: String(body.producer ?? "api_client"),
        producer_version: typeof body.producer_version === "string" ? body.producer_version : "1.0.0",
        parent_artifact_ids: Array.isArray(body.parent_artifact_ids) ? body.parent_artifact_ids.map(String) : [],
        dependency_artifact_ids: Array.isArray(body.dependency_artifact_ids) ? body.dependency_artifact_ids.map(String) : [],
        storage_class: typeof body.storage_class === "string" ? (body.storage_class as any) : undefined,
        content: body.content as any,
        metadata: (body.metadata as any) ?? undefined,
        actor: user?.id ?? "local-system",
      });
      res.status(201).json({ artifact: reg.sanitizeArtifactForApi(registered) });
    } catch (err) {
      const status = (err as Error & { statusCode?: number }).statusCode ?? 400;
      res.status(status).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  const m64ArtMatch = path.match(/^\/api\/m6\/registry\/artifacts\/([^/]+)(?:\/(versions|verify|dependencies|download|action))?$/);
  if (m64ArtMatch) {
    const artId = decodeURIComponent(m64ArtMatch[1]!);
    const sub = m64ArtMatch[2];
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(artId)) {
      res.status(400).json({ error: "Invalid artifact ID format" });
      return true;
    }
    const { getSharedM64Registry } = await import("../../m64/index.js");
    const reg = getSharedM64Registry({ db: db });
    const art = reg.getArtifact(artId);
    if (!art) {
      res.status(404).json({ error: `Artifact not found: ${artId}` });
      return true;
    }
    const auth = reg.authorizeAccess(user, art);
    if (!auth.allowed) {
      res.status(403).json({ error: auth.reason });
      return true;
    }

    if (!sub && method === "GET") {
      const deps = reg.getArtifactDependencies(artId);
      const dependents = reg.getArtifactDependents(artId);
      res.json({
        artifact: reg.sanitizeArtifactForApi(art),
        versions: reg.getArtifactVersions({ artifactId: artId }),
        dependencies: deps.direct.map((d) => reg.sanitizeArtifactForApi(d)),
        dependents: dependents.map((d) => reg.sanitizeArtifactForApi(d)),
        staleImpact: reg.analyzeStaleDownstream(artId),
        auditEvents: reg.getAuditEvents(artId, 40),
      });
      return true;
    }

    if (sub === "versions" && method === "GET") {
      res.json({ versions: reg.getArtifactVersions({ artifactId: artId }) });
      return true;
    }

    if (sub === "verify" && method === "POST") {
      const report = reg.verifyArtifact(artId, user?.id ?? "operator");
      const updated = reg.getArtifact(artId)!;
      res.json({ report, artifact: reg.sanitizeArtifactForApi(updated) });
      return true;
    }

    if (sub === "dependencies" && method === "GET") {
      const deps = reg.getArtifactDependencies(artId);
      const dependents = reg.getArtifactDependents(artId);
      res.json({
        dependencies: deps.direct.map((d) => reg.sanitizeArtifactForApi(d)),
        edges: deps.edges,
        dependents: dependents.map((d) => reg.sanitizeArtifactForApi(d)),
        staleImpact: reg.analyzeStaleDownstream(artId),
        graphValidation: reg.validateDependencyGraph(art.job_id),
      });
      return true;
    }

    if (sub === "download" && method === "GET") {
      const dl = reg.getAuthorizedDownloadInfo(artId, user);
      if (!dl.allowed || !dl.filePath) {
        res.status(dl.statusCode).json({ error: dl.reason });
        return true;
      }
      if (typeof res.sendFile === "function") {
        res.sendFile(dl.filePath, dl.mimeType || "application/octet-stream");
      } else {
        res.json({ ok: true, filename: dl.filename, mimeType: dl.mimeType, sizeBytes: art.size_bytes });
      }
      return true;
    }

    if (sub === "action" && method === "POST") {
      if (user && user.role === "viewer") {
        res.status(403).json({ error: "Forbidden: viewer role cannot mutate artifact lifecycle" });
        return true;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const action = String(body.action ?? "");
      const actor = user?.id ?? "operator";
      try {
        if (action === "archive") {
          const updated = reg.archiveArtifact(artId, actor, typeof body.reason === "string" ? body.reason : undefined);
          res.json({ artifact: reg.sanitizeArtifactForApi(updated) });
          return true;
        }
        if (action === "mark_invalid") {
          const updated = reg.markArtifactInvalid(artId, String(body.reason ?? "Marked invalid via API"), actor);
          res.json({ artifact: reg.sanitizeArtifactForApi(updated) });
          return true;
        }
        if (action === "set_validation") {
          const status = String(body.validation_status ?? "");
          const updated = reg.setSemanticValidation(artId, status as any, actor, typeof body.note === "string" ? body.note : undefined);
          res.json({ artifact: reg.sanitizeArtifactForApi(updated) });
          return true;
        }
        if (action === "set_approval") {
          const status = String(body.approval_status ?? "");
          const updated = reg.setApprovalStatus(artId, status as any, actor, typeof body.note === "string" ? body.note : undefined);
          res.json({ artifact: reg.sanitizeArtifactForApi(updated) });
          return true;
        }
        if (action === "rollback") {
          const targetVersion = Number(body.target_version);
          const created = reg.rollbackArtifactVersion(art.job_id, art.logical_key, targetVersion, actor);
          res.status(201).json({ artifact: reg.sanitizeArtifactForApi(created) });
          return true;
        }
        if (action === "delete") {
          const outcome = reg.deleteArtifactSafely(artId, actor, {
            allowReferenced: Boolean(body.allowReferenced),
            reason: typeof body.reason === "string" ? body.reason : undefined,
          });
          res.json(outcome);
          return true;
        }
        res.status(400).json({ error: "action must be archive, mark_invalid, set_validation, set_approval, rollback, or delete" });
      } catch (err) {
        const status = (err as Error & { statusCode?: number }).statusCode ?? 422;
        res.status(status).json({ error: err instanceof Error ? err.message : String(err) });
      }
      return true;
    }
  }

  // ── M6.5: Universal Knowledge Traceability (/api/m6/traceability/*) ───
  if (path === "/api/m6/traceability/overview" && method === "GET") {
    const { getSharedM65Engine, detectKnowledgeContradictions, M65_ENTITY_TYPES, M65_RELATION_TYPES } = await import("../../m65/index.js");
    const engine = getSharedM65Engine({ db: db });
    const q = String((req.query as Record<string, unknown>)?.q ?? "").trim();
    const domain = String((req.query as Record<string, unknown>)?.domain ?? "").trim();
    const entities = engine.listEntities({ domain: domain || undefined, search: q || undefined });
    const relations = engine.listRelations();
    const sources = engine.listSources();
    const evidence = engine.listEvidence();
    const claims = engine.listClaims({ domain: domain || undefined, search: q || undefined });
    const mappings = q ? engine.searchTraceability(q).mappings : engine.listTraceMappings().slice(0, 200);
    const contradictions = detectKnowledgeContradictions({ entities, relations, claims, evidence });
    res.json({
      entityTypes: M65_ENTITY_TYPES,
      relationTypes: M65_RELATION_TYPES,
      entities,
      relations,
      sources,
      evidence,
      claims,
      mappings,
      contradictions,
    });
    return true;
  }

  if (path === "/api/m6/traceability/claims" && method === "POST") {
    if (user && user.role === "viewer") {
      res.status(403).json({ error: "Forbidden: viewer role cannot register scientific claims" });
      return true;
    }
    const { getSharedM65Engine } = await import("../../m65/index.js");
    const engine = getSharedM65Engine({ db: db });
    const body = (req.body || {}) as Record<string, unknown>;
    try {
      const claim = engine.registerClaim({
        claim_text: String(body.claim_text ?? ""),
        canonical_concept: String(body.canonical_concept ?? ""),
        claim_type: String(body.claim_type ?? "fact") as any,
        domain: String(body.domain ?? "general"),
        critical: body.critical !== false,
        source_references: Array.isArray(body.source_references) ? body.source_references.map(String) : [],
        evidence_references: Array.isArray(body.evidence_references) ? body.evidence_references.map(String) : [],
        verification_status: typeof body.verification_status === "string" ? (body.verification_status as any) : "UNVERIFIED",
        limitations: Array.isArray(body.limitations) ? body.limitations.map(String) : [],
        actor: user?.id ?? "operator",
      });
      res.status(201).json({ claim });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  const m65ClaimMatch = path.match(/^\/api\/m6\/traceability\/claims\/([^/]+)(?:\/(version))?$/);
  if (m65ClaimMatch) {
    const claimId = decodeURIComponent(m65ClaimMatch[1]!);
    const sub = m65ClaimMatch[2];
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(claimId)) {
      res.status(400).json({ error: "Invalid claim ID format" });
      return true;
    }
    const { getSharedM65Engine } = await import("../../m65/index.js");
    const engine = getSharedM65Engine({ db: db });
    const claim = engine.getClaim(claimId);
    if (!claim) {
      res.status(404).json({ error: `Claim not found: ${claimId}` });
      return true;
    }
    if (!sub && method === "GET") {
      res.json({
        claim,
        sources: claim.source_references.map((sid) => engine.getSource(sid)).filter(Boolean),
        evidence: engine.listEvidence().filter((e) => claim.evidence_references.includes(e.id)),
        mappings: engine.listTraceMappings({ source_entity_id: claimId }),
        versions: engine.getVersionHistory("CLAIM", claimId),
        impactPreview: engine.analyzeClaimChangeImpact(claimId, claim.version, claim.version + 1),
      });
      return true;
    }
    if (sub === "version" && method === "POST") {
      if (user && user.role === "viewer") {
        res.status(403).json({ error: "Forbidden: viewer role cannot create claim revisions" });
        return true;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      try {
        const out = engine.updateClaimVersion(
          claimId,
          {
            claim_text: typeof body.claim_text === "string" ? body.claim_text : undefined,
            verification_status: typeof body.verification_status === "string" ? (body.verification_status as any) : undefined,
            limitations: Array.isArray(body.limitations) ? body.limitations.map(String) : undefined,
          },
          {
            reason: String(body.reason ?? "API claim revision"),
            actor: user?.id ?? "operator",
          }
        );
        res.json(out);
      } catch (err) {
        res.status(422).json({ error: err instanceof Error ? err.message : String(err) });
      }
      return true;
    }
  }

  const m65JobMatch = path.match(/^\/api\/m6\/traceability\/jobs\/([^/]+)$/);
  if (m65JobMatch && method === "GET") {
    const jobId = decodeURIComponent(m65JobMatch[1]!);
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(jobId)) {
      res.status(400).json({ error: "Invalid job ID format" });
      return true;
    }
    const { getSharedM65Engine } = await import("../../m65/index.js");
    const engine = getSharedM65Engine({ db: db });
    const auth = engine.authorizeJobRead(user, jobId);
    if (!auth.allowed) {
      res.status(403).json({ error: auth.reason });
      return true;
    }
    const report = engine.evaluateJobTraceability(jobId);
    const snapshot = engine.reconstructVideoKnowledgeState(jobId);
    res.json({ report, snapshot });
    return true;
  }

  // ── M6.6: Multi-Job Autonomous Execution Engine (/api/m6/multijob/*) ──
  if (path === "/api/m6/multijob/overview" && method === "GET") {
    const { getSharedM66Engine } = await import("../../m66/index.js");
    const engine = getSharedM66Engine({ db: db });
    const ownerFilter = user && user.role !== "admin" ? user.id : undefined;
    res.json({
      observability: engine.getObservabilitySnapshot(),
      jobs: engine.listJobContexts(ownerFilter ? { owner_id: ownerFilter } : undefined),
      batches: engine.listBatches(ownerFilter),
      schedulerDecisions: engine.listSchedulerDecisions(undefined, 80),
      allocations: engine.listAllocations(),
      failures: engine.listFailureRecords(),
    });
    return true;
  }

  if (path === "/api/m6/multijob/jobs" && method === "POST") {
    if (user && user.role === "viewer") {
      res.status(403).json({ error: "Forbidden: viewer role cannot submit multi-job tasks" });
      return true;
    }
    const { getSharedM66Engine } = await import("../../m66/index.js");
    const engine = getSharedM66Engine({ db: db });
    const body = (req.body || {}) as Record<string, unknown>;
    try {
      const out = engine.submitJob({
        topic: String(body.topic ?? ""),
        language: body.language === "vi" ? "vi" : "en",
        orientation: body.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
        priority: typeof body.priority === "string" ? (body.priority as any) : "normal",
        deadline_at: typeof body.deadline_at === "string" ? body.deadline_at : null,
        idempotency_key: typeof body.idempotency_key === "string" ? body.idempotency_key : undefined,
        run_media_render: Boolean(body.run_media_render ?? false),
        private_artifacts: Boolean(body.private_artifacts ?? false),
        owner_id: user?.id ?? "operator",
        tenant_id: typeof body.tenant_id === "string" ? body.tenant_id : "default",
      });
      res.status(out.deduplicated ? 200 : 201).json(out);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path === "/api/m6/multijob/batches" && method === "POST") {
    if (user && user.role === "viewer") {
      res.status(403).json({ error: "Forbidden: viewer role cannot submit multi-job batches" });
      return true;
    }
    const { getSharedM66Engine } = await import("../../m66/index.js");
    const engine = getSharedM66Engine({ db: db });
    const body = (req.body || {}) as Record<string, unknown>;
    try {
      const batch = engine.submitBatch({
        name: typeof body.name === "string" ? body.name : undefined,
        owner_id: user?.id ?? "operator",
        tenant_id: typeof body.tenant_id === "string" ? body.tenant_id : "default",
        jobs: Array.isArray(body.jobs) ? (body.jobs as any[]) : [],
        scheduling_policy: typeof body.scheduling_policy === "string" ? (body.scheduling_policy as any) : undefined,
        concurrency_limit: typeof body.concurrency_limit === "number" ? body.concurrency_limit : undefined,
        failure_policy: typeof body.failure_policy === "string" ? (body.failure_policy as any) : undefined,
        strict_all_or_nothing: Boolean(body.strict_all_or_nothing ?? false),
      });
      res.status(201).json({ batch });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  const m66BatchMatch = path.match(/^\/api\/m6\/multijob\/batches\/([^/]+)(?:\/(action))?$/);
  if (m66BatchMatch) {
    const batchId = decodeURIComponent(m66BatchMatch[1]!);
    const sub = m66BatchMatch[2];
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(batchId)) {
      res.status(400).json({ error: "Invalid batch ID format" });
      return true;
    }
    const { getSharedM66Engine } = await import("../../m66/index.js");
    const engine = getSharedM66Engine({ db: db });
    const batch = engine.getBatch(batchId);
    if (!batch) {
      res.status(404).json({ error: `Batch not found: ${batchId}` });
      return true;
    }
    if (user && user.role !== "admin" && batch.owner_id !== user.id) {
      res.status(403).json({ error: "Forbidden: cannot access another owner's batch" });
      return true;
    }
    if (!sub && method === "GET") {
      res.json({ batch, jobs: engine.listJobContexts({ batch_id: batchId }) });
      return true;
    }
    if (sub === "action" && method === "POST") {
      if (user && user.role === "viewer") {
        res.status(403).json({ error: "Forbidden: viewer role cannot control batches" });
        return true;
      }
      const action = String((req.body as Record<string, unknown>)?.action ?? "");
      try {
        const actor = user?.id ?? "operator";
        const updated =
          action === "pause"
            ? engine.pauseBatch(batchId, actor)
            : action === "resume"
              ? engine.resumeBatch(batchId, actor)
              : action === "cancel"
                ? engine.cancelBatch(batchId, actor)
                : null;
        if (!updated) {
          res.status(400).json({ error: `Unsupported batch action: ${action}` });
          return true;
        }
        res.json({ batch: updated });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
      }
      return true;
    }
  }

  const m66JobMatch = path.match(/^\/api\/m6\/multijob\/jobs\/([^/]+)(?:\/(action))?$/);
  if (m66JobMatch) {
    const jobId = decodeURIComponent(m66JobMatch[1]!);
    const sub = m66JobMatch[2];
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(jobId)) {
      res.status(400).json({ error: "Invalid job ID format" });
      return true;
    }
    const { getSharedM66Engine } = await import("../../m66/index.js");
    const engine = getSharedM66Engine({ db: db });
    const job = engine.getJobContext(jobId);
    if (!job) {
      res.status(404).json({ error: `Multi-job context not found: ${jobId}` });
      return true;
    }
    if (user && user.role !== "admin" && job.owner_id !== user.id) {
      res.status(403).json({ error: "Forbidden: cannot access another owner's job" });
      return true;
    }
    if (!sub && method === "GET") {
      const artifacts = engine.artifactRegistry ? engine.artifactRegistry.listArtifacts({ job_id: jobId }) : [];
      res.json({
        job,
        allocations: engine.listAllocations(jobId),
        attempts: engine.listNodeAttempts(jobId),
        decisions: engine.listSchedulerDecisions(jobId),
        failures: engine.listFailureRecords(jobId),
        artifacts,
      });
      return true;
    }
    if (sub === "action" && method === "POST") {
      if (user && user.role === "viewer") {
        res.status(403).json({ error: "Forbidden: viewer role cannot control jobs" });
        return true;
      }
      const action = String((req.body as Record<string, unknown>)?.action ?? "");
      try {
        const actor = user?.id ?? "operator";
        const expectedOwner = user && user.role !== "admin" ? user.id : undefined;
        const updated =
          action === "pause"
            ? engine.pauseJob(jobId, actor, expectedOwner)
            : action === "resume"
              ? engine.resumeJob(jobId, actor, expectedOwner)
              : action === "cancel"
                ? engine.cancelJob(jobId, actor, expectedOwner)
                : action === "retry"
                  ? engine.retryEligibleJob(jobId, actor, expectedOwner)
                  : null;
        if (!updated) {
          res.status(400).json({ error: `Unsupported job action: ${action}` });
          return true;
        }
        res.json({ job: updated });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
      }
      return true;
    }
  }

  // ── M6.7: Universal Production Template & Workflow Intelligence (/api/m6/templates/v2/*) ──
  if (path === "/api/m6/templates/v2/overview" && method === "GET") {
    const { getSharedM67Engine } = await import("../../m67/index.js");
    const engine = getSharedM67Engine({ db: db });
    const q = String((req.query as Record<string, unknown>)?.q ?? "").trim();
    const category = String((req.query as Record<string, unknown>)?.category ?? "").trim();
    const capability = String((req.query as Record<string, unknown>)?.capability ?? "").trim();
    const overview = engine.getOverview();
    const filtered =
      q || category || capability
        ? engine.listTemplates({
            search: q || undefined,
            category: (category || undefined) as any,
            capability_status: (capability || undefined) as any,
          })
        : null;
    res.json({
      ...overview,
      templates: filtered
        ? filtered.map((t) => ({
            template_id: t.template_id,
            name: t.name,
            version: t.version,
            state: t.state,
            capability_status: t.capability_status,
            category: t.category,
            supported_domains: t.supported_domains,
            supported_topics: t.supported_topics,
            component_ids: t.component_ids,
            known_limitations: t.metadata.known_limitations,
          }))
        : overview.templates,
    });
    return true;
  }

  if (path === "/api/m6/templates/v2/plan" && method === "POST") {
    const { getSharedM67Engine } = await import("../../m67/index.js");
    const engine = getSharedM67Engine({ db: db });
    const body = (req.body || {}) as Record<string, unknown>;
    const topic = String(body.topic ?? "").trim();
    if (!topic) {
      res.status(400).json({ error: "topic is required" });
      return true;
    }
    try {
      const selection = engine.selectTemplate({
        topic,
        complexity: typeof body.complexity === "string" ? (body.complexity as any) : "intermediate",
        desired_duration_sec: typeof body.desired_duration_sec === "number" ? body.desired_duration_sec : 52,
        aspect_ratio: body.aspect_ratio === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
      });
      const plan = engine.buildAdaptiveProductionPlan({
        topic,
        complexity: typeof body.complexity === "string" ? (body.complexity as any) : "intermediate",
        desired_duration_sec: typeof body.desired_duration_sec === "number" ? body.desired_duration_sec : 52,
        aspect_ratio: body.aspect_ratio === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
      });
      res.json({ selection, plan });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  const m67TplMatch = path.match(/^\/api\/m6\/templates\/v2\/([^/]+)(?:\/(version|recommendations))?$/);
  if (m67TplMatch) {
    const templateId = decodeURIComponent(m67TplMatch[1]!);
    const sub = m67TplMatch[2];
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(templateId)) {
      res.status(400).json({ error: "Invalid template ID format" });
      return true;
    }
    const { getSharedM67Engine, validateProductionTemplate } = await import("../../m67/index.js");
    const engine = getSharedM67Engine({ db: db });
    const tpl = engine.getTemplate(templateId);
    if (!tpl) {
      res.status(404).json({ error: `Template not found: ${templateId}` });
      return true;
    }
    if (!sub && method === "GET") {
      res.json({
        template: tpl,
        validation: validateProductionTemplate(tpl),
        versions: engine.getVersionHistory(templateId),
        performance: engine.getTemplatePerformance(templateId),
        executions: engine.listTemplateExecutions({ template_id: templateId, limit: 30 }),
        recommendations: engine.listRecommendations(templateId),
      });
      return true;
    }
    if (sub === "version" && method === "POST") {
      if (user && user.role === "viewer") {
        res.status(403).json({ error: "Forbidden: viewer role cannot version templates" });
        return true;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      try {
        const created = engine.createNewVersion(
          templateId,
          String(body.new_version ?? ""),
          {
            description: typeof body.description === "string" ? body.description : undefined,
            component_ids: Array.isArray(body.component_ids) ? (body.component_ids as any[]) : undefined,
          },
          {
            reason: String(body.reason ?? "API template version update"),
            actor: user?.id ?? "operator",
            activate: body.activate !== false,
          }
        );
        res.status(201).json({ template: created });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
      }
      return true;
    }
    if (sub === "recommendations" && method === "POST") {
      if (user && user.role === "viewer") {
        res.status(403).json({ error: "Forbidden: viewer role cannot generate recommendations" });
        return true;
      }
      const recommendations = engine.generateRecommendations(templateId);
      res.status(201).json({ recommendations });
      return true;
    }
  }

  // ── M6.7.1: Unified M4 × M6 Create Pipeline (/api/create/*) ──────────
  if (path === "/api/create/capabilities" && method === "GET") {
    const { getSharedM671Service } = await import("../../m671/index.js");
    const svc = getSharedM671Service({ db: db });
    res.json(svc.getCapabilities());
    return true;
  }

  if (path === "/api/create/plan" && method === "POST") {
    const { getSharedM671Service } = await import("../../m671/index.js");
    const svc = getSharedM671Service({ db: db });
    const preview = svc.previewPlan(req.body || {});
    res.status(preview.valid ? 200 : 400).json(preview);
    return true;
  }

  if (path === "/api/create/jobs" && method === "GET") {
    const { getSharedM671Service } = await import("../../m671/index.js");
    const svc = getSharedM671Service({ db: db });
    const limit = finiteOr(req.query?.limit, 30);
    res.json({ jobs: svc.listJobsAuthorized(user, limit) });
    return true;
  }

  if (path === "/api/create/jobs" && method === "POST") {
    const { getSharedM671Service } = await import("../../m671/index.js");
    const svc = getSharedM671Service({ db: db });
    const body = (req.body || {}) as Record<string, unknown>;
    const out = await svc.submitCreateJob({
      rawInput: body,
      user,
      awaitCompletion: body.awaitCompletion === true,
    });
    if (!out.ok && !out.job) {
      res.status(out.httpStatus).json({
        error: out.errors?.[0]?.message ?? "Create job request failed",
        errors: out.errors ?? [],
      });
      return true;
    }
    res.status(out.httpStatus).json({
      deduplicated: out.deduplicated,
      job: out.job,
      errors: out.errors,
    });
    return true;
  }

  const createJobMatch = path.match(
    /^\/api\/create\/jobs\/([^/]+)(?:\/(action|video|download))?$/
  );
  if (createJobMatch) {
    const { getSharedM671Service } = await import("../../m671/index.js");
    const svc = getSharedM671Service({ db: db });
    let createJobId = "";
    try {
      createJobId = decodeURIComponent(createJobMatch[1]!);
    } catch {
      res.status(400).json({ error: "Invalid URL-encoded createJobId" });
      return true;
    }
    const sub = createJobMatch[2];

    if (!sub && method === "GET") {
      const found = svc.getJobAuthorized(createJobId, user);
      if (!found.ok) {
        res.status(found.status).json({ error: found.error });
        return true;
      }
      res.json({ job: found.job });
      return true;
    }

    if (sub === "action" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      const action = String(body.action ?? "") as
        | "pause"
        | "resume"
        | "cancel"
        | "retry"
        | "retry_stage";
      const result = await svc.performAction({
        createJobId,
        action,
        stageId: typeof body.stageId === "string" ? body.stageId : undefined,
        user,
        awaitCompletion: body.awaitCompletion === true,
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return true;
      }
      res.json({ job: result.job });
      return true;
    }

    if ((sub === "video" || sub === "download") && method === "GET") {
      const fileInfo = svc.getAuthorizedVideoFile(createJobId, user);
      if (!fileInfo.ok) {
        res.status(fileInfo.status).json({ error: fileInfo.error });
        return true;
      }
      if (typeof res.sendFile === "function") {
        res.sendFile(fileInfo.filePath, "video/mp4");
      } else {
        res.json({
          filePath: fileInfo.filePath,
          filename: fileInfo.filename,
          sha256: fileInfo.sha256,
          sizeBytes: fileInfo.sizeBytes,
        });
      }
      return true;
    }
  }

  // ── M6.8 Universal Observability & Autonomous Recovery API ─────────────
  if (path === "/api/m6/observability/overview" && method === "GET") {
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const q = req.query ?? {};
    const forceRefresh = q.refresh === "1" || q.refresh === "true";
    res.json(m68.getOperationsOverview({ forceHealthRefresh: forceRefresh }));
    return true;
  }

  if (path === "/api/m6/observability/health" && method === "GET") {
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const q = req.query ?? {};
    const forceRefresh = q.refresh === "1" || q.refresh === "true";
    res.json(m68.health.checkAll({ forceRefresh }));
    return true;
  }

  if (path === "/api/m6/observability/metrics" && method === "GET") {
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const q = req.query ?? {};
    const { resources, pressure } = m68.evaluatePressureNow();
    res.json({
      resources,
      pressure,
      historical: m68.metrics.queryMetrics({
        category: q.category ? (String(q.category) as any) : undefined,
        job_id: q.jobId ? String(q.jobId) : undefined,
        since: q.since ? String(q.since) : undefined,
        limit: q.limit ? Number(q.limit) : 100,
      }),
      m4_production: m68.metrics.listRecentM4ProductionMetrics(30),
    });
    return true;
  }

  if (path === "/api/m6/observability/traces" && method === "GET") {
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const q = req.query ?? {};
    if (q.traceId) {
      const trace = m68.telemetry.getTrace(String(q.traceId));
      if (!trace) {
        res.status(404).json({ error: "Trace not found" });
        return true;
      }
      res.json({ trace });
      return true;
    }
    if (q.jobId) {
      const trace = m68.telemetry.getTraceForJob(String(q.jobId));
      res.json({ trace });
      return true;
    }
    res.json({ traces: m68.telemetry.listRecentTraces(Number(q.limit || 25)) });
    return true;
  }

  if (path === "/api/m6/observability/logs" && method === "GET") {
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const q = req.query ?? {};
    const logs = m68.telemetry.searchLogs({
      level: q.level ? (String(q.level) as any) : undefined,
      job_id: q.jobId ? String(q.jobId) : undefined,
      workflow_id: q.workflowId ? String(q.workflowId) : undefined,
      node_id: q.nodeId ? String(q.nodeId) : undefined,
      worker_id: q.workerId ? String(q.workerId) : undefined,
      artifact_id: q.artifactId ? String(q.artifactId) : undefined,
      trace_id: q.traceId ? String(q.traceId) : undefined,
      component: q.component ? String(q.component) : undefined,
      error_category: q.errorCategory ? String(q.errorCategory) : undefined,
      since: q.since ? String(q.since) : undefined,
      until: q.until ? String(q.until) : undefined,
      query: q.q ? String(q.q) : undefined,
      limit: q.limit ? Number(q.limit) : 100,
    });
    res.json({ logs });
    return true;
  }

  if (path === "/api/m6/observability/incidents" && method === "GET") {
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const q = req.query ?? {};
    res.json({
      incidents: m68.incidentRca.listIncidents({
        severity: q.severity ? (String(q.severity) as any) : undefined,
        status: q.status ? (String(q.status) as any) : undefined,
        category: q.category ? (String(q.category) as any) : undefined,
        job_id: q.jobId ? String(q.jobId) : undefined,
        limit: q.limit ? Number(q.limit) : 50,
      }),
      diagnoses: m68.incidentRca.listDiagnoses(50),
    });
    return true;
  }

  const incTransMatch = path.match(/^\/api\/m6\/observability\/incidents\/([^/]+)\/transition$/);
  if (incTransMatch && method === "POST") {
    if (user && user.role === "viewer") {
      res.status(403).json({ error: "Forbidden: viewer role cannot transition incidents" });
      return true;
    }
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const incId = decodeURIComponent(incTransMatch[1]!);
    const body = (req.body || {}) as Record<string, unknown>;
    try {
      const updated = m68.incidentRca.transitionIncident(
        incId,
        String(body.status ?? "TRIAGED") as any,
        {
          confirmed_cause: typeof body.confirmed_cause === "string" ? body.confirmed_cause : undefined,
          mitigation: typeof body.mitigation === "string" ? body.mitigation : undefined,
          recovery_action: typeof body.recovery_action === "string" ? body.recovery_action : undefined,
          resolution_evidence: typeof body.resolution_evidence === "string" ? body.resolution_evidence : undefined,
          evidence_note: typeof body.evidence_note === "string" ? body.evidence_note : undefined,
        }
      );
      res.json({ incident: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (path === "/api/m6/observability/recovery" && method === "GET") {
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const q = req.query ?? {};
    res.json({
      recovery_history: m68.recovery.listRecoveryRuns({
        job_id: q.jobId ? String(q.jobId) : undefined,
        limit: q.limit ? Number(q.limit) : 50,
      }),
      policy: m68.recovery.policy,
    });
    return true;
  }

  const obsJobMatch = path.match(/^\/api\/m6\/observability\/jobs\/([^/]+)$/);
  if (obsJobMatch && method === "GET") {
    const { getSharedM671Service } = await import("../../m671/index.js");
    const svc = getSharedM671Service({ db: db });
    const jobId = decodeURIComponent(obsJobMatch[1]!);
    const found = svc.getJobAuthorized(jobId, user);
    if (!found.ok) {
      res.status(found.status).json({ error: found.error });
      return true;
    }
    res.json({
      observability: svc.observability.getJobObservability(found.job.create_job_id, found.job.m6_job_id),
    });
    return true;
  }


  return false;
}

export const m6PlatformSubRouter: LegacyApiSubRouterModule = {
  id: "api.routes.m6-platform",
  domain: "m6_control_plane_create_observability",
  handler: handleM6PlatformRoutes,
};
