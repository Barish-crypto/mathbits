/**
 * M6.9 Sub-Router — Unified Jobs, Multi-Job Batches & Workflow/Scheduler Control Plane.
 */
import {
  extractHeader,
  mapCreateJobStatusToOutcome,
  paginateSlice,
  parseBoundedPagination,
  type M69ErrorCode,
  type M69VerificationMatrix,
} from "../contracts.js";
import type { M69RealtimeEventType } from "../realtimeBus.js";
import {
  sanitizeUntrustedResearchContent,
  validateBatchAbuseLimits,
  validateCreateRequestAbuseLimits,
} from "../../m610/securityGuards.js";
import {
  deriveVerificationMatrix,
  mapHttpStatusToErrorCode,
  requireMutatorRole,
  type M69RouteContext,
  type M69SubRouterModule,
} from "./types.js";

export async function handleJobsWorkflowRoutes(ctx: M69RouteContext): Promise<boolean> {
  const { db, req, res, path, method, user, query, bus, correlationId, sendOk, sendErr } = ctx;

  // ── 4. Unified Jobs API (Phase D) ────────────────────────────────────
  if (path === "/api/v1/jobs" && method === "POST") {
    if (!requireMutatorRole(user, "create_job", sendErr)) return true;
    const { getSharedM671Service } = await import("../../m671/index.js");
    const svc = getSharedM671Service({ db });
    const rawBody = { ...((req.body || {}) as Record<string, unknown>) };
    const idempHeader = extractHeader(req.headers, "idempotency-key");
    if (idempHeader && !rawBody.request_id) {
      rawBody.request_id = idempHeader;
    }

    // M6.10 Phase H: Enforce resource/abuse limits on Create submissions
    const existingJobs = svc.listJobsAuthorized(user, 500);
    const activeCount = existingJobs.filter((j) =>
      ["RUNNING", "RESEARCHING", "SCRIPTING", "VISUALIZING", "RENDERING", "VERIFYING"].includes(
        String(j.status).toUpperCase()
      )
    ).length;
    const queuedCount = existingJobs.filter((j) =>
      ["QUEUED", "PENDING", "CREATED"].includes(String(j.status).toUpperCase())
    ).length;
    const abuseCheck = validateCreateRequestAbuseLimits(rawBody, activeCount, queuedCount);
    if (!abuseCheck.allowed) {
      sendErr(abuseCheck.code ?? "VALIDATION_ERROR", abuseCheck.reason ?? "Request exceeds M6.10 limits");
      return true;
    }

    // M6.10 Phase G: Neutralize prompt-injection directives in untrusted topic/reference fields
    if (typeof rawBody.topic === "string") {
      const sanitizedTopic = sanitizeUntrustedResearchContent(rawBody.topic);
      if (sanitizedTopic.injectionDetected) {
        sendErr(
          "VALIDATION_ERROR",
          "Rejected input containing prompt-injection or privileged override directives",
          { matchedRuleIds: sanitizedTopic.matchedRuleIds }
        );
        return true;
      }
    }

    const out = await svc.submitCreateJob({
      rawInput: rawBody,
      user,
      awaitCompletion: rawBody.awaitCompletion === true,
    });

    if (!out.ok && !out.job) {
      const errCode = mapHttpStatusToErrorCode(
        out.httpStatus,
        out.errors?.[0]?.message ?? ""
      );
      sendErr(
        errCode,
        out.errors?.[0]?.message ?? "Create job request failed",
        { errors: out.errors ?? [] },
        out.httpStatus
      );
      return true;
    }

    const job = out.job!;
    const outcome = mapCreateJobStatusToOutcome(job.status);

    bus.publish({
      type: "JOB_CREATED",
      owner_id: job.owner_id,
      job_id: job.create_job_id,
      workflow_id: job.workflow_execution_id ?? null,
      correlation_id: correlationId,
      payload: {
        topic: job.request.topic,
        domain: job.detected_domain ?? job.request.domain,
        status: job.status,
        outcome,
        deduplicated: out.deduplicated,
      },
    });

    if (job.status === "COMPLETED") {
      bus.publish({
        type: "QC_COMPLETED",
        owner_id: job.owner_id,
        job_id: job.create_job_id,
        workflow_id: job.workflow_execution_id ?? null,
        correlation_id: correlationId,
        payload: {
          technical_qc: job.technical_qc.status,
          scientific_qc: job.scientific_qc.status,
          integrity_verified: job.video.integrity_verified,
        },
      });
      bus.publish({
        type: "JOB_COMPLETED",
        owner_id: job.owner_id,
        job_id: job.create_job_id,
        workflow_id: job.workflow_execution_id ?? null,
        correlation_id: correlationId,
        payload: {
          progress_pct: job.progress_pct,
          final_mp4_verified: job.video.integrity_verified,
          technical_qc: job.technical_qc.status,
          scientific_qc: job.scientific_qc.status,
        },
      });
    } else if (job.status === "FAILED" || job.status === "BLOCKED") {
      bus.publish({
        type: "JOB_FAILED",
        owner_id: job.owner_id,
        job_id: job.create_job_id,
        workflow_id: job.workflow_execution_id ?? null,
        correlation_id: correlationId,
        payload: {
          status: job.status,
          error_category: job.error?.category ?? null,
          error_message: job.error?.message ?? null,
        },
      });
    }

    sendOk(
      {
        jobId: job.create_job_id,
        deduplicated: out.deduplicated,
        outcome,
        job,
        errors: out.errors ?? [],
      },
      { status: out.deduplicated ? 200 : out.httpStatus || 201 }
    );
    return true;
  }

  if (path === "/api/v1/jobs" && method === "GET") {
    const { getSharedM671Service } = await import("../../m671/index.js");
    const svc = getSharedM671Service({ db });
    const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
    const statusFilter = String(query.status ?? "").trim().toUpperCase();
    const domainFilter = String(query.domain ?? "").trim().toLowerCase();
    const search = String(query.q ?? query.search ?? "").trim().toLowerCase();
    const activeOnly = query.active === "1" || query.active === "true";

    let jobs = svc.listJobsAuthorized(user, 500);
    if (statusFilter) {
      jobs = jobs.filter((j) => String(j.status).toUpperCase() === statusFilter);
    }
    if (activeOnly) {
      jobs = jobs.filter(
        (j) => !["COMPLETED", "FAILED", "CANCELLED", "BLOCKED"].includes(String(j.status).toUpperCase())
      );
    }
    if (domainFilter) {
      jobs = jobs.filter(
        (j) =>
          String(j.detected_domain || "").toLowerCase() === domainFilter ||
          String(j.request.domain || "").toLowerCase() === domainFilter
      );
    }
    if (search) {
      jobs = jobs.filter(
        (j) =>
          j.create_job_id.toLowerCase().includes(search) ||
          j.request.topic.toLowerCase().includes(search) ||
          (j.detected_domain || "").toLowerCase().includes(search) ||
          (j.template_id || "").toLowerCase().includes(search)
      );
    }

    const paged = paginateSlice(
      jobs.map((j) => ({
        ...j,
        outcome: mapCreateJobStatusToOutcome(j.status),
      })),
      limit,
      offset
    );
    sendOk({ jobs: paged.items }, { pagination: paged.pagination });
    return true;
  }

  // Unified Job sub-routes: /api/v1/jobs/:id[/events|production|pause|resume|cancel|retry|video|download]
  const v1JobMatch = path.match(
    /^\/api\/v1\/jobs\/([^/]+)(?:\/(events|production|pause|resume|cancel|retry|video|download))?$/
  );
  if (v1JobMatch) {
    let jobId = "";
    try {
      jobId = decodeURIComponent(v1JobMatch[1]!);
    } catch {
      sendErr("VALIDATION_ERROR", "Invalid URL-encoded job ID");
      return true;
    }
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(jobId)) {
      sendErr("VALIDATION_ERROR", "Invalid job ID format");
      return true;
    }
    const sub = v1JobMatch[2];
    const { getSharedM671Service } = await import("../../m671/index.js");
    const svc = getSharedM671Service({ db });

    if (!sub && method === "GET") {
      const found = svc.getJobAuthorized(jobId, user);
      if (!found.ok) {
        sendErr(mapHttpStatusToErrorCode(found.status, found.error), found.error, { jobId }, found.status);
        return true;
      }
      const job = found.job;
      const [
        { getSharedM62WorkflowRuntime, sanitizeExecutionForApi },
        { getSharedM64Registry },
        { getSharedM65Engine },
        { getSharedM68Service },
      ] = await Promise.all([
        import("../../m62/index.js"),
        import("../../m64/index.js"),
        import("../../m65/index.js"),
        import("../../m68/index.js"),
      ]);

      const rt = getSharedM62WorkflowRuntime();
      const m64 = getSharedM64Registry({ db });
      const m65 = getSharedM65Engine({ db });
      const m68 = getSharedM68Service();

      const wfExec = job.workflow_execution_id
        ? rt.engine.store.getExecution(job.workflow_execution_id)
        : null;
      const wfDef = wfExec
        ? rt.engine.getDefinition(wfExec.workflow_id, wfExec.workflow_version) ?? null
        : null;
      const wfCheckpoints = job.workflow_execution_id
        ? rt.engine.store.listCheckpoints(job.workflow_execution_id)
        : [];
      const wfEvents = job.workflow_execution_id
        ? rt.engine.store.listEvents(job.workflow_execution_id)
        : [];

      const rawArtifacts = [
        ...m64.listArtifacts({ job_id: job.create_job_id, limit: 100 }).artifacts,
        ...(job.m6_job_id && job.m6_job_id !== job.create_job_id
          ? m64.listArtifacts({ job_id: job.m6_job_id, limit: 100 }).artifacts
          : []),
      ];
      const dedupArtifacts = Array.from(new Map(rawArtifacts.map((a) => [a.id, a])).values())
        .filter((a) => m64.authorizeAccess(user, a).allowed)
        .map((a) => ({
          ...m64.sanitizeArtifactForApi(a),
          verification: deriveVerificationMatrix(a),
        }));

      let traceability: { report: unknown; snapshot: unknown } | null = null;
      const traceJobKey = job.m6_job_id || job.create_job_id;
      try {
        traceability = {
          report: m65.evaluateJobTraceability(traceJobKey),
          snapshot: m65.reconstructVideoKnowledgeState(traceJobKey),
        };
      } catch {
        traceability = null;
      }

      const obs = m68.getJobObservability(job.create_job_id, job.m6_job_id);
      const fileCheck = svc.getAuthorizedVideoFile(job.create_job_id, user);
      const finalArtifact = dedupArtifacts.find((a) => a.type === "FINAL_VIDEO");
      const sciStatus = job.scientific_qc.status;
      const sciMatrix: M69VerificationMatrix["scientifically_validated"] =
        sciStatus === "SCIENTIFICALLY_VERIFIED"
          ? "VERIFIED"
          : sciStatus === "PARTIALLY_VERIFIED"
            ? "PARTIAL"
            : sciStatus === "DISPUTED"
              ? "BLOCKED"
              : "NOT_VERIFIED";

      const videoResult = {
        available: fileCheck.ok && job.video.exists && job.video.integrity_verified,
        streamUrl: fileCheck.ok ? `/api/v1/jobs/${encodeURIComponent(job.create_job_id)}/video` : null,
        downloadUrl: fileCheck.ok ? `/api/v1/jobs/${encodeURIComponent(job.create_job_id)}/download` : null,
        filename: fileCheck.ok ? fileCheck.filename : null,
        sha256: job.video.sha256 ?? (fileCheck.ok ? fileCheck.sha256 : null),
        sizeBytes: job.video.size_bytes ?? (fileCheck.ok ? fileCheck.sizeBytes : null),
        metadata: {
          width: job.video.width,
          height: job.video.height,
          resolution:
            job.video.width && job.video.height
              ? `${job.video.width}x${job.video.height}`
              : null,
          fps: job.video.fps,
          durationSec: job.video.duration_sec,
          videoCodec: job.video.video_codec,
          audioCodec: job.video.audio_codec,
          audioSampleRate: job.video.audio_sample_rate,
          probedBy: job.video.probed_by,
          videoBitrateBps: obs.production_metrics?.rendering.video_bitrate_bps ?? null,
          audioBitrateBps: obs.production_metrics?.rendering.audio_bitrate_bps ?? null,
          subtitlesEnabled: job.request.subtitle_preferences.enabled,
          subtitleFormat: job.request.subtitle_preferences.format,
          subtitleCueCount: job.subtitles.length,
        },
        verification: {
          registered: Boolean(finalArtifact || job.artifacts.some((a) => a.type === "FINAL_VIDEO")),
          integrity_verified: Boolean(job.video.integrity_verified),
          scientifically_validated: sciMatrix,
          human_approved: finalArtifact?.verification.human_approved ?? "NOT_REVIEWED",
        } satisfies M69VerificationMatrix,
        technicalQc: job.technical_qc,
        scientificQc: job.scientific_qc,
      };

      sendOk({
        job,
        outcome: mapCreateJobStatusToOutcome(job.status),
        workflow: wfExec
          ? {
              execution: sanitizeExecutionForApi(wfExec),
              definition: wfDef,
              checkpoints: wfCheckpoints,
              events: wfEvents,
            }
          : null,
        artifacts: dedupArtifacts,
        traceability,
        observability: obs,
        videoResult,
      });
      return true;
    }

    if (sub === "events" && method === "GET") {
      const found = svc.getJobAuthorized(jobId, user);
      if (!found.ok) {
        sendErr(mapHttpStatusToErrorCode(found.status, found.error), found.error, { jobId }, found.status);
        return true;
      }
      const { limit, offset } = parseBoundedPagination(query, { limit: 50, maxLimit: 100 });
      const { getSharedM62WorkflowRuntime } = await import("../../m62/index.js");
      const rt = getSharedM62WorkflowRuntime();
      const wfEvents = found.job.workflow_execution_id
        ? rt.engine.store.listEvents(found.job.workflow_execution_id)
        : [];
      const auditEvents = found.job.audit_events.map((ev) => ({
        source: "job_audit",
        ...ev,
      }));
      const allEvents = [
        ...auditEvents,
        ...wfEvents.map((e) => ({ source: "workflow_engine", ...e })),
      ];
      const paged = paginateSlice(allEvents, limit, offset);
      sendOk({ jobId, events: paged.items }, { pagination: paged.pagination });
      return true;
    }

    if (sub === "production" && method === "GET") {
      const found = svc.getJobAuthorized(jobId, user);
      if (!found.ok) {
        sendErr(mapHttpStatusToErrorCode(found.status, found.error), found.error, { jobId }, found.status);
        return true;
      }
      const job = found.job;
      sendOk({
        jobId: job.create_job_id,
        status: job.status,
        outcome: mapCreateJobStatusToOutcome(job.status),
        current_stage: job.current_stage,
        progress_pct: job.progress_pct,
        template: {
          template_id: job.template_id,
          template_version: job.template_version,
          template_name: job.template_name,
        },
        stages: job.stages,
        script_segments: job.script_segments,
        storyboard_scenes: job.storyboard_scenes,
        subtitles: job.subtitles,
        technical_qc: job.technical_qc,
        scientific_qc: job.scientific_qc,
        video: job.video,
        error: job.error,
        warnings: job.warnings,
      });
      return true;
    }

    if (
      (sub === "pause" || sub === "resume" || sub === "cancel" || sub === "retry") &&
      method === "POST"
    ) {
      if (!requireMutatorRole(user, `job_${sub}`, sendErr)) return true;
      const currentCheck = svc.getJobAuthorized(jobId, user);
      if (!currentCheck.ok) {
        sendErr(
          mapHttpStatusToErrorCode(currentCheck.status, currentCheck.error),
          currentCheck.error,
          { jobId, action: sub },
          currentCheck.status
        );
        return true;
      }
      const curStatus = String(currentCheck.job.status || "").toUpperCase();
      if (sub === "cancel" && ["COMPLETED", "FAILED", "CANCELLED", "PARTIAL", "BLOCKED"].includes(curStatus)) {
        sendErr(
          "JOB_NOT_CANCELLABLE",
          `Job ${jobId} is already in terminal state ${curStatus} and cannot be cancelled`,
          { jobId, currentStatus: curStatus },
          409
        );
        return true;
      }
      if (sub === "pause" && ["COMPLETED", "FAILED", "CANCELLED", "PARTIAL", "BLOCKED", "PAUSED"].includes(curStatus)) {
        sendErr(
          "RESOURCE_CONFLICT",
          `Job ${jobId} in state ${curStatus} cannot be paused`,
          { jobId, currentStatus: curStatus },
          409
        );
        return true;
      }
      if (sub === "resume" && curStatus !== "PAUSED") {
        sendErr(
          "RESOURCE_CONFLICT",
          `Job ${jobId} in state ${curStatus} is not paused and cannot be resumed`,
          { jobId, currentStatus: curStatus },
          409
        );
        return true;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const action =
        sub === "retry" && typeof body.stageId === "string" && body.stageId
          ? "retry_stage"
          : sub;
      const result = await svc.performAction({
        createJobId: jobId,
        action,
        stageId: typeof body.stageId === "string" ? body.stageId : undefined,
        user,
        awaitCompletion: body.awaitCompletion === true,
      });
      if (!result.ok) {
        const code: M69ErrorCode =
          sub === "cancel" && (result.status === 409 || result.status === 400)
            ? "JOB_NOT_CANCELLABLE"
            : mapHttpStatusToErrorCode(result.status, result.error);
        sendErr(code, result.error, { jobId, action: sub }, result.status);
        return true;
      }
      const evType: M69RealtimeEventType =
        sub === "pause"
          ? "JOB_PAUSED"
          : sub === "resume"
            ? "JOB_RESUMED"
            : sub === "cancel"
              ? "JOB_CANCELLED"
              : "JOB_STAGE_CHANGED";
      bus.publish({
        type: evType,
        owner_id: result.job.owner_id,
        job_id: result.job.create_job_id,
        workflow_id: result.job.workflow_execution_id ?? null,
        correlation_id: correlationId,
        payload: {
          action: sub,
          status: result.job.status,
          actor: user.id,
        },
      });
      sendOk({
        jobId: result.job.create_job_id,
        action: sub,
        outcome: mapCreateJobStatusToOutcome(result.job.status),
        job: result.job,
      });
      return true;
    }

    if ((sub === "video" || sub === "download") && method === "GET") {
      const fileInfo = svc.getAuthorizedVideoFile(jobId, user);
      if (!fileInfo.ok) {
        sendErr(
          mapHttpStatusToErrorCode(fileInfo.status, fileInfo.error),
          fileInfo.error,
          { jobId },
          fileInfo.status
        );
        return true;
      }
      if (sub === "download") {
        res.setHeader?.(
          "Content-Disposition",
          `attachment; filename="${fileInfo.filename.replace(/[^a-zA-Z0-9._-]/g, "_")}"`
        );
      }
      if (typeof res.sendFile === "function") {
        res.sendFile(fileInfo.filePath, "video/mp4");
      } else {
        sendOk({
          filename: fileInfo.filename,
          sha256: fileInfo.sha256,
          sizeBytes: fileInfo.sizeBytes,
          streamReady: true,
        });
      }
      return true;
    }
  }

  // ── 5. Multi-Job Batch API (Phase D / M6.6) ──────────────────────────
  if (path === "/api/v1/batches" && method === "GET") {
    const { getSharedM66Engine } = await import("../../m66/index.js");
    const engine = getSharedM66Engine({ db });
    const ownerFilter = user.role === "admin" ? undefined : user.id;
    const { limit, offset } = parseBoundedPagination(query);
    const all = engine.listBatches(ownerFilter);
    const paged = paginateSlice(all, limit, offset);
    sendOk({ batches: paged.items }, { pagination: paged.pagination });
    return true;
  }

  if (path === "/api/v1/batches" && method === "POST") {
    if (!requireMutatorRole(user, "create_batch", sendErr)) return true;
    const { getSharedM66Engine } = await import("../../m66/index.js");
    const engine = getSharedM66Engine({ db });
    const body = (req.body || {}) as Record<string, unknown>;
    if (!Array.isArray(body.jobs) || body.jobs.length === 0) {
      sendErr("VALIDATION_ERROR", "jobs array with at least one job item is required");
      return true;
    }
    const batchAbuse = validateBatchAbuseLimits(body.jobs);
    if (!batchAbuse.allowed) {
      sendErr(batchAbuse.code ?? "VALIDATION_ERROR", batchAbuse.reason ?? "Batch exceeds limits");
      return true;
    }
    try {
      const batch = engine.submitBatch({
        name: typeof body.name === "string" ? body.name : undefined,
        owner_id: user.id,
        tenant_id: typeof body.tenant_id === "string" ? body.tenant_id : "default",
        jobs: body.jobs as any[],
        scheduling_policy: typeof body.scheduling_policy === "string" ? (body.scheduling_policy as any) : undefined,
        concurrency_limit: typeof body.concurrency_limit === "number" ? body.concurrency_limit : undefined,
        failure_policy: typeof body.failure_policy === "string" ? (body.failure_policy as any) : undefined,
        strict_all_or_nothing: Boolean(body.strict_all_or_nothing ?? false),
      });
      bus.publish({
        type: "JOB_CREATED",
        owner_id: user.id,
        correlation_id: correlationId,
        payload: {
          batch_id: batch.batch_id,
          accepted_count: batch.accepted_count,
          total_requested: batch.total_requested,
        },
      });
      sendOk({ batch }, { status: 201 });
    } catch (e) {
      sendErr("VALIDATION_ERROR", e instanceof Error ? e.message : String(e));
    }
    return true;
  }

  const v1BatchMatch = path.match(/^\/api\/v1\/batches\/([^/]+)(?:\/(cancel))?$/);
  if (v1BatchMatch) {
    const batchId = decodeURIComponent(v1BatchMatch[1]!);
    const sub = v1BatchMatch[2];
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(batchId)) {
      sendErr("VALIDATION_ERROR", "Invalid batch ID format");
      return true;
    }
    const { getSharedM66Engine } = await import("../../m66/index.js");
    const engine = getSharedM66Engine({ db });
    const batch = engine.getBatch(batchId);
    if (!batch) {
      sendErr("RESOURCE_NOT_FOUND", `Batch not found: ${batchId}`);
      return true;
    }
    if (user.role !== "admin" && batch.owner_id !== user.id) {
      sendErr("PERMISSION_DENIED", "Cannot access another owner's batch");
      return true;
    }
    if (!sub && method === "GET") {
      sendOk({ batch, jobs: engine.listJobContexts({ batch_id: batchId }) });
      return true;
    }
    if (sub === "cancel" && method === "POST") {
      if (!requireMutatorRole(user, "cancel_batch", sendErr)) return true;
      const updated = engine.cancelBatch(batchId, user.id);
      bus.publish({
        type: "JOB_CANCELLED",
        owner_id: batch.owner_id,
        correlation_id: correlationId,
        payload: { batch_id: batchId, status: updated.batch_status },
      });
      sendOk({ batch: updated });
      return true;
    }
  }

  // ── 6. Workflow & Scheduler API (Phase E / M6.2 + M6.3 + M6.6 + M6.8) ──
  if (path === "/api/v1/workflows/definitions" && method === "GET") {
    const { listM62WorkflowTemplates, REUSABLE_SUBWORKFLOWS } = await import("../../m62/index.js");
    const { limit, offset } = parseBoundedPagination(query);
    const all = listM62WorkflowTemplates();
    const paged = paginateSlice(all, limit, offset);
    sendOk(
      {
        definitions: paged.items,
        subworkflows: REUSABLE_SUBWORKFLOWS.map((s) => ({
          id: s.id,
          name: s.name,
          version: s.version,
          nodeCount: s.nodes.length,
        })),
      },
      { pagination: paged.pagination }
    );
    return true;
  }

  const v1WfDefMatch = path.match(/^\/api\/v1\/workflows\/definitions\/([^/]+)$/);
  if (v1WfDefMatch && method === "GET") {
    const defId = decodeURIComponent(v1WfDefMatch[1]!);
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(defId)) {
      sendErr("VALIDATION_ERROR", "Invalid workflow definition ID");
      return true;
    }
    const { getSharedM62WorkflowRuntime, getM62WorkflowTemplate } = await import("../../m62/index.js");
    const rt = getSharedM62WorkflowRuntime();
    const version = String(query.version || "1.0.0");
    const def = rt.engine.getDefinition(defId, version) ?? getM62WorkflowTemplate(defId)?.definition;
    if (!def) {
      sendErr("RESOURCE_NOT_FOUND", `Workflow definition not found: ${defId}@${version}`);
      return true;
    }
    sendOk({ definition: def, validation: rt.engine.validate(def) });
    return true;
  }

  if (path === "/api/v1/workflows/executions" && method === "GET") {
    const { authorizeM6JobAccess } = await import("../../m6/index.js");
    const { getSharedM62WorkflowRuntime, sanitizeExecutionForApi } = await import("../../m62/index.js");
    const rt = getSharedM62WorkflowRuntime();
    const { limit, offset } = parseBoundedPagination(query);
    const all = rt.engine.store
      .listExecutions(query.jobId ? { jobId: String(query.jobId) } : undefined)
      .filter((ex) => authorizeM6JobAccess(user, ex.owner_id).allowed)
      .map((ex) => sanitizeExecutionForApi(ex));
    const paged = paginateSlice(all, limit, offset);
    sendOk({ executions: paged.items }, { pagination: paged.pagination });
    return true;
  }

  const v1WfExecMatch = path.match(/^\/api\/v1\/workflows\/executions\/([^/]+)$/);
  if (v1WfExecMatch && method === "GET") {
    const execId = decodeURIComponent(v1WfExecMatch[1]!);
    const { authorizeM6JobAccess, isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(execId)) {
      sendErr("VALIDATION_ERROR", "Invalid workflow execution ID");
      return true;
    }
    const { getSharedM62WorkflowRuntime, sanitizeExecutionForApi } = await import("../../m62/index.js");
    const { getSharedM68Service } = await import("../../m68/index.js");
    const rt = getSharedM62WorkflowRuntime();
    const exec = rt.engine.store.getExecution(execId);
    if (!exec) {
      sendErr("RESOURCE_NOT_FOUND", `Workflow execution not found: ${execId}`);
      return true;
    }
    const auth = authorizeM6JobAccess(user, exec.owner_id);
    if (!auth.allowed) {
      sendErr("PERMISSION_DENIED", auth.reason || "Access denied to workflow execution");
      return true;
    }
    const m68 = getSharedM68Service();
    const def = rt.engine.getDefinition(exec.workflow_id, exec.workflow_version) ?? null;
    sendOk({
      execution: sanitizeExecutionForApi(exec),
      definition: def,
      checkpoints: rt.engine.store.listCheckpoints(execId),
      events: rt.engine.store.listEvents(execId),
      trace: m68.telemetry.getTraceForJob(exec.job_id),
    });
    return true;
  }

  if (path === "/api/v1/scheduler" && method === "GET") {
    const [{ getSharedM66Engine }, { getSharedM68Service }] = await Promise.all([
      import("../../m66/index.js"),
      import("../../m68/index.js"),
    ]);
    const m66 = getSharedM66Engine({ db });
    const m68 = getSharedM68Service();
    const { resources, pressure } = m68.evaluatePressureNow();
    const obsSnap = m66.getObservabilitySnapshot();
    const ownerFilter = user.role === "admin" ? undefined : user.id;
    const jobs = m66.listJobContexts(ownerFilter ? { owner_id: ownerFilter } : undefined);
    const allocations =
      user.role === "admin"
        ? m66.listAllocations()
        : m66.listAllocations().filter((a) => jobs.some((j) => j.job_id === a.job_id));
    const decisions = m66.listSchedulerDecisions(undefined, 50);

    sendOk({
      queue: obsSnap,
      resources,
      pressure,
      admissionControl: {
        admitNewJobs: pressure.admit_new_jobs,
        effectiveMaxConcurrentRenders: pressure.effective_max_concurrent_renders,
        delayGpuOperations: pressure.delay_gpu_operations,
        useCpuFallback: pressure.use_cpu_fallback,
        pauseLowPriorityJobs: pressure.pause_low_priority_jobs,
        pressureLevel: pressure.level,
        activeActions: pressure.active_actions,
        reasons: pressure.reasons,
        cooldownActiveUntil: pressure.cooldown_active_until,
      },
      workers: m68.telemetry.listWorkers(),
      activeAllocations: allocations,
      recentDecisions: decisions,
    });
    return true;
  }


  return false;
}

export const jobsWorkflowSubRouter: M69SubRouterModule = {
  id: "m69.routes.jobs-workflows",
  domain: "jobs_batches_workflows",
  handler: handleJobsWorkflowRoutes,
};
