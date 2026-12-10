/**
 * M6.9 Sub-Router — Artifacts, Knowledge Traceability, Templates, Observability & SSE Events.
 */
import {
  extractHeader,
  paginateSlice,
  parseBoundedPagination,
} from "../contracts.js";
import {
  M69_EVENT_TYPES,
  type M69RealtimeEventType,
} from "../realtimeBus.js";
import {
  authorizeObservabilityJobFilter,
  filterRecordsForUserScope,
} from "../../m610/securityGuards.js";
import {
  deriveVerificationMatrix,
  mapHttpStatusToErrorCode,
  requireMutatorRole,
  type M69RouteContext,
  type M69SubRouterModule,
} from "./types.js";

export async function handleArtifactsObservabilityRoutes(ctx: M69RouteContext): Promise<boolean> {
  const { db, req, res, path, method, user, query, bus, correlationId, sendOk, sendErr, loadOwnershipScope } = ctx;

  // ── 7. Artifact API (Phase F / M6.4) ─────────────────────────────────
  if (path === "/api/v1/artifacts" && method === "GET") {
    const { getSharedM64Registry, UNIVERSAL_ARTIFACT_TYPES } = await import("../../m64/index.js");
    const reg = getSharedM64Registry({ db });
    const { limit, offset } = parseBoundedPagination(query);
    const typeParam =
      typeof query.type === "string" && UNIVERSAL_ARTIFACT_TYPES.includes(query.type as any)
        ? (query.type as any)
        : undefined;
    const result = reg.listArtifacts({
      job_id: query.jobId || query.job_id || undefined,
      type: typeParam,
      lifecycle_status: (query.lifecycle_status as any) || undefined,
      integrity_status: (query.integrity_status as any) || undefined,
      search: query.q || query.search || undefined,
      limit: 500,
      offset: 0,
    });
    const visible = result.artifacts
      .filter((a) => reg.authorizeAccess(user, a).allowed)
      .map((a) => ({
        ...reg.sanitizeArtifactForApi(a),
        verification: deriveVerificationMatrix(a),
      }));
    const paged = paginateSlice(visible, limit, offset);
    sendOk(
      {
        artifacts: paged.items,
        artifactTypes: UNIVERSAL_ARTIFACT_TYPES,
        storageUsage: reg.getStorageUsage(
          user.role !== "owner" && user.role !== "admin" ? user.id : undefined
        ),
        cacheStats: reg.getCacheStats(),
      },
      { pagination: paged.pagination }
    );
    return true;
  }

  const v1ArtMatch = path.match(
    /^\/api\/v1\/artifacts\/([^/]+)(?:\/(versions|verify|lineage|download))?$/
  );
  if (v1ArtMatch) {
    const artId = decodeURIComponent(v1ArtMatch[1]!);
    const sub = v1ArtMatch[2];
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(artId)) {
      sendErr("VALIDATION_ERROR", "Invalid artifact ID format");
      return true;
    }
    const { getSharedM64Registry } = await import("../../m64/index.js");
    const reg = getSharedM64Registry({ db });
    const art = reg.getArtifact(artId);
    if (!art) {
      sendErr("RESOURCE_NOT_FOUND", `Artifact not found: ${artId}`);
      return true;
    }
    const auth = reg.authorizeAccess(user, art);
    if (!auth.allowed) {
      sendErr("PERMISSION_DENIED", auth.reason || "Access denied to artifact");
      return true;
    }

    if (!sub && method === "GET") {
      const deps = reg.getArtifactDependencies(artId);
      const dependents = reg.getArtifactDependents(artId);
      sendOk({
        artifact: reg.sanitizeArtifactForApi(art),
        verification: deriveVerificationMatrix(art),
        versions: reg.getArtifactVersions({ artifactId: artId }),
        dependencies: deps.direct.map((d) => reg.sanitizeArtifactForApi(d)),
        dependents: dependents.map((d) => reg.sanitizeArtifactForApi(d)),
        staleImpact: reg.analyzeStaleDownstream(artId),
        auditEvents: reg.getAuditEvents(artId, 40),
      });
      return true;
    }

    if (sub === "versions" && method === "GET") {
      sendOk({ artifactId: artId, versions: reg.getArtifactVersions({ artifactId: artId }) });
      return true;
    }

    if (sub === "verify" && method === "POST") {
      if (!requireMutatorRole(user, "verify_artifact", sendErr)) return true;
      const report = reg.verifyArtifact(artId, user.id);
      const updated = reg.getArtifact(artId)!;
      const checksumOk = report.integrity_status === "VERIFIED";
      bus.publish({
        type: "ARTIFACT_VERIFIED",
        owner_id: updated.owner_id,
        job_id: updated.job_id,
        artifact_id: artId,
        correlation_id: correlationId,
        payload: {
          integrity_status: updated.integrity_status,
          sha256_match: checksumOk,
        },
      });
      if (!checksumOk) {
        sendErr("ARTIFACT_INTEGRITY_FAILURE", report.reason || "Artifact SHA256 integrity verification failed", {
          artifactId: artId,
          report,
        });
        return true;
      }
      sendOk({
        report,
        artifact: reg.sanitizeArtifactForApi(updated),
        verification: deriveVerificationMatrix(updated),
      });
      return true;
    }

    if (sub === "lineage" && method === "GET") {
      const deps = reg.getArtifactDependencies(artId);
      const dependents = reg.getArtifactDependents(artId);
      sendOk({
        artifactId: artId,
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
        sendErr(mapHttpStatusToErrorCode(dl.statusCode, dl.reason), dl.reason, { artifactId: artId }, dl.statusCode);
        return true;
      }
      res.setHeader?.(
        "Content-Disposition",
        `attachment; filename="${(dl.filename || artId).replace(/[^a-zA-Z0-9._-]/g, "_")}"`
      );
      if (typeof res.sendFile === "function") {
        res.sendFile(dl.filePath, dl.mimeType || "application/octet-stream");
      } else {
        sendOk({
          artifactId: artId,
          filename: dl.filename,
          mimeType: dl.mimeType,
          sizeBytes: art.size_bytes,
          streamReady: true,
        });
      }
      return true;
    }
  }

  // ── 8. Knowledge API (Phase F / M6.5) ────────────────────────────────
  if (path === "/api/v1/knowledge/overview" && method === "GET") {
    const { getSharedM65Engine, detectKnowledgeContradictions, M65_ENTITY_TYPES, M65_RELATION_TYPES } =
      await import("../../m65/index.js");
    const engine = getSharedM65Engine({ db });
    const q = String(query.q ?? "").trim();
    const domain = String(query.domain ?? "").trim();
    const entities = engine.listEntities({ domain: domain || undefined, search: q || undefined });
    const relations = engine.listRelations();
    const sources = engine.listSources();
    const evidence = engine.listEvidence();
    const claims = engine.listClaims({ domain: domain || undefined, search: q || undefined });
    const mappings = q ? engine.searchTraceability(q).mappings : engine.listTraceMappings().slice(0, 200);
    const contradictions = detectKnowledgeContradictions({ entities, relations, claims, evidence });
    sendOk({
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

  if (path === "/api/v1/knowledge/sources" && method === "GET") {
    const { getSharedM65Engine } = await import("../../m65/index.js");
    const engine = getSharedM65Engine({ db });
    const { limit, offset } = parseBoundedPagination(query);
    const paged = paginateSlice(engine.listSources(), limit, offset);
    sendOk({ sources: paged.items }, { pagination: paged.pagination });
    return true;
  }

  if (path === "/api/v1/knowledge/evidence" && method === "GET") {
    const { getSharedM65Engine } = await import("../../m65/index.js");
    const engine = getSharedM65Engine({ db });
    const { limit, offset } = parseBoundedPagination(query);
    const paged = paginateSlice(engine.listEvidence(), limit, offset);
    sendOk({ evidence: paged.items }, { pagination: paged.pagination });
    return true;
  }

  if (path === "/api/v1/knowledge/claims" && method === "GET") {
    const { getSharedM65Engine } = await import("../../m65/index.js");
    const engine = getSharedM65Engine({ db });
    const { limit, offset } = parseBoundedPagination(query);
    const claims = engine.listClaims({
      domain: query.domain || undefined,
      search: query.q || query.search || undefined,
    });
    const statusFilter = String(query.status ?? "").trim().toUpperCase();
    const filtered = statusFilter
      ? claims.filter((c) => String(c.verification_status).toUpperCase() === statusFilter)
      : claims;
    const paged = paginateSlice(filtered, limit, offset);
    sendOk({ claims: paged.items }, { pagination: paged.pagination });
    return true;
  }

  if (path === "/api/v1/knowledge/contradictions" && method === "GET") {
    const { getSharedM65Engine, detectKnowledgeContradictions } = await import("../../m65/index.js");
    const engine = getSharedM65Engine({ db });
    const entities = engine.listEntities();
    const relations = engine.listRelations();
    const claims = engine.listClaims();
    const evidence = engine.listEvidence();
    const contradictions = detectKnowledgeContradictions({ entities, relations, claims, evidence });
    sendOk({ contradictions, count: contradictions.length });
    return true;
  }

  const v1KnowJobMatch = path.match(/^\/api\/v1\/knowledge\/jobs\/([^/]+)$/);
  if (v1KnowJobMatch && method === "GET") {
    const jobId = decodeURIComponent(v1KnowJobMatch[1]!);
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(jobId)) {
      sendErr("VALIDATION_ERROR", "Invalid job ID format");
      return true;
    }
    const { getSharedM65Engine } = await import("../../m65/index.js");
    const engine = getSharedM65Engine({ db });
    const auth = engine.authorizeJobRead(user, jobId);
    if (!auth.allowed) {
      sendErr("PERMISSION_DENIED", auth.reason || "Access denied to job knowledge traceability");
      return true;
    }
    sendOk({
      jobId,
      report: engine.evaluateJobTraceability(jobId),
      snapshot: engine.reconstructVideoKnowledgeState(jobId),
    });
    return true;
  }

  // ── 9. Templates & Production Analytics ──────────────────────────────
  if (path === "/api/v1/templates" && method === "GET") {
    const { getSharedM67Engine } = await import("../../m67/index.js");
    const engine = getSharedM67Engine({ db });
    const { limit, offset } = parseBoundedPagination(query);
    const overview = engine.getOverview();
    const search = String(query.q ?? "").trim().toLowerCase();
    const category = String(query.category ?? "").trim().toLowerCase();
    let list = overview.templates;
    if (category) {
      list = list.filter((t) => String(t.category).toLowerCase() === category);
    }
    if (search) {
      list = list.filter(
        (t) =>
          t.template_id.toLowerCase().includes(search) ||
          t.name.toLowerCase().includes(search) ||
          t.supported_domains.some((d) => d.toLowerCase().includes(search))
      );
    }
    const paged = paginateSlice(list, limit, offset);
    sendOk(
      {
        templates: paged.items,
        summary: {
          total: overview.templates.length,
          recentExecutions: overview.recentExecutions?.length ?? 0,
          recommendations: overview.recommendations?.length ?? 0,
        },
      },
      { pagination: paged.pagination }
    );
    return true;
  }

  if (path === "/api/v1/templates/plan" && method === "POST") {
    const { getSharedM67Engine } = await import("../../m67/index.js");
    const engine = getSharedM67Engine({ db });
    const body = (req.body || {}) as Record<string, unknown>;
    const topic = String(body.topic ?? "").trim();
    if (!topic) {
      sendErr("VALIDATION_ERROR", "topic is required");
      return true;
    }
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
    sendOk({ selection, plan });
    return true;
  }

  if (path === "/api/v1/analytics" && method === "GET") {
    const [{ getSharedM671Service }, { getSharedM67Engine }, { getSharedM68Service }] =
      await Promise.all([
        import("../../m671/index.js"),
        import("../../m67/index.js"),
        import("../../m68/index.js"),
      ]);
    const m671 = getSharedM671Service({ db });
    const m67 = getSharedM67Engine({ db });
    const m68 = getSharedM68Service();
    const jobs = m671.listJobsAuthorized(user, 500);
    const byDomain: Record<string, { total: number; completed: number; failed: number }> = {};
    const byStatus: Record<string, number> = {};
    for (const j of jobs) {
      const d = j.detected_domain || j.request.domain || "unknown";
      if (!byDomain[d]) byDomain[d] = { total: 0, completed: 0, failed: 0 };
      byDomain[d]!.total += 1;
      const st = String(j.status).toUpperCase();
      byStatus[st] = (byStatus[st] ?? 0) + 1;
      if (st === "COMPLETED") byDomain[d]!.completed += 1;
      if (st === "FAILED" || st === "BLOCKED") byDomain[d]!.failed += 1;
    }
    const m4ProductionMetrics = m68.metrics.listRecentM4ProductionMetrics(50);
    const tplOverview = m67.getOverview();
    sendOk({
      totalJobs: jobs.length,
      byStatus,
      byDomain,
      m4ProductionMetrics,
      templateCount: tplOverview.templates.length,
      recentTemplateExecutions: tplOverview.recentExecutions?.slice(0, 20) ?? [],
    });
    return true;
  }

  // ── 10. Observability API (Phase G / M6.8 + M6.10 Cross-User Isolation) ──
  if (path === "/api/v1/observability/overview" && method === "GET") {
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const forceHealthRefresh = query.refresh === "1" || query.refresh === "true";
    const raw = m68.getOperationsOverview({ forceHealthRefresh });
    const scope = await loadOwnershipScope();
    if (scope.isAdmin) {
      sendOk(raw);
    } else {
      sendOk({
        ...raw,
        recent_traces: filterRecordsForUserScope(raw.recent_traces, scope, (t) => [t.job_id]),
        recent_logs: filterRecordsForUserScope(raw.recent_logs, scope, (l) => [l.job_id]),
        incidents: filterRecordsForUserScope(raw.incidents, scope, (inc) => inc.affected_jobs ?? []),
        recovery_history: filterRecordsForUserScope(raw.recovery_history, scope, (r) => [r.job_id]),
      });
    }
    return true;
  }

  if (path === "/api/v1/observability/health" && method === "GET") {
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const forceRefresh = query.refresh === "1" || query.refresh === "true";
    sendOk(m68.health.checkAll({ forceRefresh }));
    return true;
  }

  if (path === "/api/v1/observability/metrics" && method === "GET") {
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const scope = await loadOwnershipScope();
    const requestedJobId = query.jobId ? String(query.jobId) : undefined;
    const authFilter = authorizeObservabilityJobFilter(scope, requestedJobId);
    if (!authFilter.allowed) {
      sendErr("PERMISSION_DENIED", authFilter.reason);
      return true;
    }
    const { limit, offset } = parseBoundedPagination(query, { limit: 50, maxLimit: 100 });
    const { resources, pressure } = m68.evaluatePressureNow();
    const allHistorical = filterRecordsForUserScope(
      m68.metrics.queryMetrics({
        category: query.category ? (String(query.category) as any) : undefined,
        job_id: requestedJobId,
        since: query.since ? String(query.since) : undefined,
        limit: 250,
      }),
      scope,
      (m) => [m.job_id]
    );
    const paged = paginateSlice(allHistorical, limit, offset);
    const m4Scoped = filterRecordsForUserScope(
      m68.metrics.listRecentM4ProductionMetrics(30),
      scope,
      (m) => [m.job_id]
    );
    sendOk(
      {
        resources,
        pressure,
        historical: paged.items,
        m4_production: m4Scoped,
      },
      { pagination: paged.pagination }
    );
    return true;
  }

  if (path === "/api/v1/observability/traces" && method === "GET") {
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const scope = await loadOwnershipScope();
    if (query.traceId) {
      const trace = m68.telemetry.getTrace(String(query.traceId));
      if (!trace) {
        sendErr("RESOURCE_NOT_FOUND", `Trace not found: ${query.traceId}`);
        return true;
      }
      const authTrace = authorizeObservabilityJobFilter(scope, trace.job_id ?? undefined);
      if (!authTrace.allowed || (!scope.isAdmin && trace.job_id && !scope.ownedJobIds.has(trace.job_id))) {
        sendErr("PERMISSION_DENIED", "Access denied to trace owned by another user");
        return true;
      }
      sendOk({ trace });
      return true;
    }
    if (query.jobId) {
      const requestedJobId = String(query.jobId);
      const authFilter = authorizeObservabilityJobFilter(scope, requestedJobId);
      if (!authFilter.allowed) {
        sendErr("PERMISSION_DENIED", authFilter.reason);
        return true;
      }
      const trace = m68.telemetry.getTraceForJob(requestedJobId);
      if (trace && !scope.isAdmin && trace.job_id && !scope.ownedJobIds.has(trace.job_id)) {
        sendErr("PERMISSION_DENIED", "Access denied to trace owned by another user");
        return true;
      }
      sendOk({ trace });
      return true;
    }
    const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
    const all = filterRecordsForUserScope(
      m68.telemetry.listRecentTraces(200),
      scope,
      (t) => [t.job_id]
    );
    const paged = paginateSlice(all, limit, offset);
    sendOk({ traces: paged.items }, { pagination: paged.pagination });
    return true;
  }

  if (path === "/api/v1/observability/logs" && method === "GET") {
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const scope = await loadOwnershipScope();
    const requestedJobId = query.jobId ? String(query.jobId) : undefined;
    const authFilter = authorizeObservabilityJobFilter(scope, requestedJobId);
    if (!authFilter.allowed) {
      sendErr("PERMISSION_DENIED", authFilter.reason);
      return true;
    }
    const { limit, offset } = parseBoundedPagination(query, { limit: 50, maxLimit: 100 });
    const rawLogs = m68.telemetry.searchLogs({
      level: query.level ? (String(query.level) as any) : undefined,
      job_id: requestedJobId,
      workflow_id: query.workflowId ? String(query.workflowId) : undefined,
      node_id: query.nodeId ? String(query.nodeId) : undefined,
      worker_id: query.workerId ? String(query.workerId) : undefined,
      artifact_id: query.artifactId ? String(query.artifactId) : undefined,
      trace_id: query.traceId ? String(query.traceId) : undefined,
      component: query.component ? String(query.component) : undefined,
      error_category: query.errorCategory ? String(query.errorCategory) : undefined,
      since: query.since ? String(query.since) : undefined,
      until: query.until ? String(query.until) : undefined,
      query: query.q ? String(query.q) : undefined,
      limit: 300,
    });
    const all = filterRecordsForUserScope(rawLogs, scope, (l) => [l.job_id]);
    const paged = paginateSlice(all, limit, offset);
    sendOk({ logs: paged.items }, { pagination: paged.pagination });
    return true;
  }

  if (path === "/api/v1/observability/workers" && method === "GET") {
    const [{ getSharedM68Service }, { getSharedM66Engine }] = await Promise.all([
      import("../../m68/index.js"),
      import("../../m66/index.js"),
    ]);
    const m68 = getSharedM68Service();
    const m66 = getSharedM66Engine({ db });
    const scope = await loadOwnershipScope();
    const healthSnap = m68.health.checkAll();
    const allHealth = [...healthSnap.m6, ...healthSnap.m4, ...healthSnap.infrastructure];
    const scopedAllocs = filterRecordsForUserScope(
      m66.listAllocations(),
      scope,
      (a) => [a.job_id]
    );
    sendOk({
      workers: m68.telemetry.listWorkers(),
      workerHealthComponents: allHealth.filter((c) => c.component_id.includes("worker")),
      activeAllocations: scopedAllocs,
      queueMetrics: m66.getObservabilitySnapshot(),
      measuredAt: healthSnap.checked_at,
    });
    return true;
  }

  if (path === "/api/v1/observability/incidents" && method === "GET") {
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const scope = await loadOwnershipScope();
    const requestedJobId = query.jobId ? String(query.jobId) : undefined;
    const authFilter = authorizeObservabilityJobFilter(scope, requestedJobId);
    if (!authFilter.allowed) {
      sendErr("PERMISSION_DENIED", authFilter.reason);
      return true;
    }
    const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
    const all = filterRecordsForUserScope(
      m68.incidentRca.listIncidents({
        severity: query.severity ? (String(query.severity) as any) : undefined,
        status: query.status ? (String(query.status) as any) : undefined,
        category: query.category ? (String(query.category) as any) : undefined,
        job_id: requestedJobId,
        limit: 200,
      }),
      scope,
      (inc) => inc.affected_jobs ?? []
    );
    const paged = paginateSlice(all, limit, offset);
    sendOk(
      {
        incidents: paged.items,
        diagnoses: filterRecordsForUserScope(
          m68.incidentRca.listDiagnoses(50),
          scope,
          (d) => d.affected_jobs ?? []
        ),
      },
      { pagination: paged.pagination }
    );
    return true;
  }

  const v1IncTransMatch = path.match(/^\/api\/v1\/observability\/incidents\/([^/]+)\/transition$/);
  if (v1IncTransMatch && method === "POST") {
    if (user.role !== "admin") {
      sendErr("PERMISSION_DENIED", "Admin role required to transition system incidents", {
        role: user.role,
        action: "transition_incident",
      });
      return true;
    }
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const incId = decodeURIComponent(v1IncTransMatch[1]!);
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
      bus.publish({
        type: "INCIDENT_UPDATED",
        incident_id: incId,
        job_id: updated.affected_jobs[0] ?? null,
        correlation_id: correlationId,
        payload: {
          status: updated.status,
          severity: updated.severity,
          actor: user.id,
        },
      });
      sendOk({ incident: updated });
    } catch (e) {
      sendErr("VALIDATION_ERROR", e instanceof Error ? e.message : String(e), { incidentId: incId });
    }
    return true;
  }

  if (path === "/api/v1/observability/recovery" && method === "GET") {
    const { getSharedM68Service } = await import("../../m68/index.js");
    const m68 = getSharedM68Service();
    const scope = await loadOwnershipScope();
    const requestedJobId = query.jobId ? String(query.jobId) : undefined;
    const authFilter = authorizeObservabilityJobFilter(scope, requestedJobId);
    if (!authFilter.allowed) {
      sendErr("PERMISSION_DENIED", authFilter.reason);
      return true;
    }
    const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
    const all = filterRecordsForUserScope(
      m68.recovery.listRecoveryRuns({
        job_id: requestedJobId,
        limit: 200,
      }),
      scope,
      (r) => [r.job_id]
    );
    const paged = paginateSlice(all, limit, offset);
    sendOk(
      {
        recovery_history: paged.items,
        policy: m68.recovery.policy,
      },
      { pagination: paged.pagination }
    );
    return true;
  }

  // ── 11. Real-Time Events API (Phase H: Polling + SSE) ────────────────
  if (path === "/api/v1/events" && method === "GET") {
    const afterSeq = query.afterSequence ? Number(query.afterSequence) : undefined;
    const afterEventId = query.after || extractHeader(req.headers, "last-event-id") || null;
    const types = query.types
      ? String(query.types)
          .split(",")
          .map((s) => s.trim())
          .filter((s): s is M69RealtimeEventType =>
            (M69_EVENT_TYPES as readonly string[]).includes(s)
          )
      : undefined;
    const limit = query.limit ? Number(query.limit) : 50;
    const out = bus.listEventsSince({
      user,
      afterSequence: afterSeq,
      afterEventId,
      jobId: query.jobId || null,
      types,
      limit,
    });
    sendOk({
      ...out,
      transport: "polling",
      sseEndpoint: "/api/v1/events/stream",
      busStats: bus.getStats(),
    });
    return true;
  }

  if (path === "/api/v1/events/stream" && method === "GET") {
    if (!req.rawReq || !req.rawRes) {
      sendOk({
        transport: "sse_unavailable_in_mock",
        pollingFallback: "/api/v1/events",
        busStats: bus.getStats(),
      });
      return true;
    }
    const lastEventId = extractHeader(req.headers, "last-event-id") || query.after || null;
    const types = query.types
      ? String(query.types)
          .split(",")
          .map((s) => s.trim())
          .filter((s): s is M69RealtimeEventType =>
            (M69_EVENT_TYPES as readonly string[]).includes(s)
          )
      : undefined;
    const opened = bus.openSseStream({
      req: req.rawReq,
      res: req.rawRes,
      user,
      lastEventId,
      jobId: query.jobId || null,
      types,
    });
    if (!opened.ok) {
      sendErr("RESOURCE_UNAVAILABLE", opened.reason, {}, opened.status);
    }
    return true;
  }


  return false;
}

export const artifactsObservabilitySubRouter: M69SubRouterModule = {
  id: "m69.routes.artifacts-observability",
  domain: "artifacts_knowledge_observability",
  handler: handleArtifactsObservabilityRoutes,
};
