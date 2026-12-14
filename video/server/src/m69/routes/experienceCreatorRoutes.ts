/**
 * M6.9 Sub-Router — M8.7–M8.11 Experience Composer, Quality Engine, Universal Exporter & One-Click Creators.
 */
import { extractHeader } from "../contracts.js";
import type { M69RouteContext, M69SubRouterModule } from "./types.js";

export function isMaintenanceModeEnabled(): boolean {
  const raw = String(process.env.MAINTENANCE_MODE ?? "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "on" || raw === "yes";
}

export function getMaintenanceMessage(): string {
  const custom = String(process.env.MAINTENANCE_MESSAGE ?? "").trim();
  return (
    custom ||
    "Valid 9:16 CREATE is paused for maintenance — one-click CREATE stays locked until the system is back."
  );
}

export async function handleExperienceCreatorRoutes(ctx: M69RouteContext): Promise<boolean> {
  const { req, res, path, method, user, query, sendOk, sendErr } = ctx;

  // M8.7 — Multi-Modal Experience Composer (Unified Semantic + Timeline + Audio/Subtitles + M8.6 Controls)
  // -------------------------------------------------------------------------
  if (path === "/api/v1/composer/templates" && method === "GET") {
    const { getSharedM87Composer } = await import("../../m87/index.js");
    const templates = getSharedM87Composer().listTemplates();
    sendOk({ templates, total: templates.length });
    return true;
  }

  if (path === "/api/v1/composer/experiences" && method === "GET") {
    const { getSharedM87Composer } = await import("../../m87/index.js");
    const experiences = getSharedM87Composer().listExperiences();
    sendOk({ experiences, total: experiences.length });
    return true;
  }

  if (path === "/api/v1/composer/create" && method === "POST") {
    const { getSharedM87Composer } = await import("../../m87/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const exp = await getSharedM87Composer().composeFromTopic({
        topic: String(b.topic ?? ""),
        audienceLevel:
          b.audienceLevel === "beginner" || b.audienceLevel === "advanced"
            ? b.audienceLevel
            : "intermediate",
        simulateAudioFailure: Boolean(b.simulateAudioFailure),
        simulateModelFailure: Boolean(b.simulateModelFailure),
      });
      sendOk(exp, { status: 201 });
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Experience composition failed", {});
    }
    return true;
  }

  const m87ExpMatch = /^\/api\/v1\/composer\/experiences\/([a-zA-Z0-9_-]+)$/.exec(path);
  if (m87ExpMatch && method === "GET") {
    const { getSharedM87Composer } = await import("../../m87/index.js");
    const exp = getSharedM87Composer().getExperience(m87ExpMatch[1]!);
    if (!exp) {
      sendErr("RESOURCE_NOT_FOUND", `Composed experience "${m87ExpMatch[1]}" not found`, {});
      return true;
    }
    sendOk(exp);
    return true;
  }

  if (m87ExpMatch && method === "DELETE") {
    const { getSharedM87Composer } = await import("../../m87/index.js");
    const removed = getSharedM87Composer().deleteExperience(m87ExpMatch[1]!);
    sendOk({ experienceId: m87ExpMatch[1], disposed: removed });
    return true;
  }

  if (m87ExpMatch && method === "PATCH") {
    const { getSharedM87Composer } = await import("../../m87/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const updated = getSharedM87Composer().editExperience(m87ExpMatch[1]!, b as any);
      sendOk(updated);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Experience edit failed", {});
    }
    return true;
  }

  const m87TimelineMatch = /^\/api\/v1\/composer\/experiences\/([a-zA-Z0-9_-]+)\/timeline$/.exec(path);
  if (m87TimelineMatch && method === "POST") {
    const { getSharedM87Composer } = await import("../../m87/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const updated = getSharedM87Composer().controlTimeline(m87TimelineMatch[1]!, b as any);
      sendOk(updated);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Timeline command failed", {});
    }
    return true;
  }

  const m87InteractMatch = /^\/api\/v1\/composer\/experiences\/([a-zA-Z0-9_-]+)\/interact$/.exec(path);
  if (m87InteractMatch && method === "POST") {
    const { getSharedM87Composer } = await import("../../m87/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const updated = getSharedM87Composer().interactWithExperience(m87InteractMatch[1]!, b as any);
      sendOk(updated);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Experience interaction failed", {});
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // M8.8 — Interactive Experience Quality Engine (15 Validators, Scoring, Hard Gates & Bounded Repair)
  // -------------------------------------------------------------------------
  if (path === "/api/v1/quality/validators" && method === "GET") {
    const { getSharedM88QualityEngine } = await import("../../m88/index.js");
    const validators = getSharedM88QualityEngine().listValidators();
    sendOk({ validators, total: validators.length });
    return true;
  }

  if (path === "/api/v1/quality/reports" && method === "GET") {
    const { getSharedM88QualityEngine } = await import("../../m88/index.js");
    const expId = typeof req.query?.experienceId === "string" ? req.query.experienceId : undefined;
    const reports = getSharedM88QualityEngine().listReports(expId);
    sendOk({ reports, total: reports.length });
    return true;
  }

  const m88RepMatch = /^\/api\/v1\/quality\/reports\/([a-zA-Z0-9_-]+)$/.exec(path);
  if (m88RepMatch && method === "GET") {
    const { getSharedM88QualityEngine } = await import("../../m88/index.js");
    const rep = getSharedM88QualityEngine().getReport(m88RepMatch[1]!);
    if (!rep) {
      sendErr("RESOURCE_NOT_FOUND", `Quality report "${m88RepMatch[1]}" not found`, {});
      return true;
    }
    sendOk(rep);
    return true;
  }

  if (path === "/api/v1/quality/evaluate" && method === "POST") {
    const { getSharedM88QualityEngine } = await import("../../m88/index.js");
    const { getSharedM87Composer } = await import("../../m87/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const exp =
        b.experience && typeof b.experience === "object"
          ? (b.experience as any)
          : typeof b.experienceId === "string"
            ? getSharedM87Composer().getExperience(b.experienceId)
            : undefined;
      if (!exp) {
        sendErr("RESOURCE_NOT_FOUND", "Provide either a valid experienceId or experience object", {});
        return true;
      }
      const report = getSharedM88QualityEngine().evaluateExperience(exp, {
        validationContext: { customWeights: b.customWeights as any },
      });
      sendOk(report);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Quality evaluation failed", {});
    }
    return true;
  }

  if (path === "/api/v1/quality/repair" && method === "POST") {
    const { getSharedM88QualityEngine } = await import("../../m88/index.js");
    const { getSharedM87Composer } = await import("../../m87/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const exp =
        b.experience && typeof b.experience === "object"
          ? (b.experience as any)
          : typeof b.experienceId === "string"
            ? getSharedM87Composer().getExperience(b.experienceId)
            : undefined;
      if (!exp) {
        sendErr("RESOURCE_NOT_FOUND", "Provide either a valid experienceId or experience object", {});
        return true;
      }
      const repaired = getSharedM88QualityEngine().validateAndRepair(exp, {
        maxIterations: typeof b.maxIterations === "number" ? b.maxIterations : 3,
        validationContext: { customWeights: b.customWeights as any },
      });
      sendOk(repaired);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Quality repair failed", {});
    }
    return true;
  }

  if (path === "/api/v1/quality/create-validated" && method === "POST") {
    const { getSharedM88QualityEngine } = await import("../../m88/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const result = await getSharedM88QualityEngine().createValidatedExperience({
        topic: String(b.topic ?? ""),
        audienceLevel:
          b.audienceLevel === "beginner" || b.audienceLevel === "advanced"
            ? b.audienceLevel
            : "intermediate",
        autoRepair: b.autoRepair !== false,
        customWeights: b.customWeights as any,
      });
      sendOk(result, { status: result.blockedByReleaseGate ? 422 : 201 });
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Validated experience creation failed", {});
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // M8.9 — Universal Experience Exporter (Web, Offline, MP4, PPTX, HTML/PDF, Packages)
  // -------------------------------------------------------------------------
  if (path === "/api/v1/exports/formats" && method === "GET") {
    const { getSharedM89ExportManager } = await import("../../m89/index.js");
    const formats = getSharedM89ExportManager().listFormats();
    sendOk({ formats, total: formats.length });
    return true;
  }

  if (path === "/api/v1/exports/profiles" && method === "GET") {
    const { getSharedM89ExportManager } = await import("../../m89/index.js");
    const profiles = getSharedM89ExportManager().profiles.list(user.id);
    sendOk({ profiles, total: profiles.length });
    return true;
  }

  if (path === "/api/v1/exports/profiles" && method === "POST") {
    if (user.role === "viewer") {
      sendErr("PERMISSION_DENIED", "Viewers cannot create or modify export profiles", {});
      return true;
    }
    const { getSharedM89ExportManager } = await import("../../m89/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const prof = getSharedM89ExportManager().profiles.saveProfile({
        profileId: typeof b.profileId === "string" ? b.profileId : undefined,
        name: String(b.name ?? ""),
        description: typeof b.description === "string" ? b.description : undefined,
        formatId: String(b.formatId ?? "") as any,
        options: (b.options ?? {}) as any,
        ownerId: user.id,
        confirmOverwrite: Boolean(b.confirmOverwrite),
      });
      sendOk(prof, { status: 201 });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save export profile";
      sendErr(msg.startsWith("PERMISSION_DENIED") ? "PERMISSION_DENIED" : "VALIDATION_ERROR", msg, {});
    }
    return true;
  }

  if (path === "/api/v1/exports/profiles/restore-defaults" && method === "POST") {
    if (user.role === "viewer") {
      sendErr("PERMISSION_DENIED", "Viewers cannot restore default profiles", {});
      return true;
    }
    const { getSharedM89ExportManager } = await import("../../m89/index.js");
    const profiles = getSharedM89ExportManager().profiles.restoreDefaults();
    sendOk({ profiles, total: profiles.length });
    return true;
  }

  const m89ProfDupMatch = /^\/api\/v1\/exports\/profiles\/([a-zA-Z0-9_-]+)\/duplicate$/.exec(path);
  if (m89ProfDupMatch && method === "POST") {
    if (user.role === "viewer") {
      sendErr("PERMISSION_DENIED", "Viewers cannot duplicate export profiles", {});
      return true;
    }
    const { getSharedM89ExportManager } = await import("../../m89/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const dup = getSharedM89ExportManager().profiles.duplicateProfile(
        m89ProfDupMatch[1]!,
        user.id,
        typeof b.name === "string" ? b.name : undefined
      );
      sendOk(dup, { status: 201 });
    } catch (err) {
      sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Profile duplication failed", {});
    }
    return true;
  }

  const m89ProfDelMatch = /^\/api\/v1\/exports\/profiles\/([a-zA-Z0-9_-]+)$/.exec(path);
  if (m89ProfDelMatch && method === "DELETE") {
    if (user.role === "viewer") {
      sendErr("PERMISSION_DENIED", "Viewers cannot delete export profiles", {});
      return true;
    }
    const { getSharedM89ExportManager } = await import("../../m89/index.js");
    try {
      const deleted = getSharedM89ExportManager().profiles.deleteProfile(
        m89ProfDelMatch[1]!,
        user.id,
        user.role === "admin"
      );
      sendOk({ profileId: m89ProfDelMatch[1], deleted });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Delete failed";
      sendErr(msg.startsWith("PERMISSION_DENIED") ? "PERMISSION_DENIED" : "VALIDATION_ERROR", msg, {});
    }
    return true;
  }

  if (path === "/api/v1/exports/jobs" && method === "GET") {
    const { getSharedM89ExportManager } = await import("../../m89/index.js");
    const jobs = getSharedM89ExportManager().listJobs(user);
    sendOk({ jobs, total: jobs.length });
    return true;
  }

  if (path === "/api/v1/exports/jobs" && method === "POST") {
    if (user.role === "viewer") {
      sendErr("PERMISSION_DENIED", "Viewers cannot initiate export jobs", {});
      return true;
    }
    const { getSharedM89ExportManager } = await import("../../m89/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const job = await getSharedM89ExportManager().exportExperience({
        ownerId: user.id,
        experience: b.experience && typeof b.experience === "object" ? (b.experience as any) : undefined,
        experienceId: typeof b.experienceId === "string" ? b.experienceId : undefined,
        formatId: typeof b.formatId === "string" ? (b.formatId as any) : undefined,
        profileId: typeof b.profileId === "string" ? b.profileId : undefined,
        options: (b.options ?? {}) as any,
      });
      const httpStatus =
        job.status === "COMPLETED"
          ? 201
          : job.error?.code === "QUALITY_GATE_BLOCKED"
            ? 422
            : 400;
      sendOk(job, { status: httpStatus });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Export execution failed";
      sendErr(
        msg.startsWith("RESOURCE_NOT_FOUND") ? "RESOURCE_NOT_FOUND" : "VALIDATION_ERROR",
        msg,
        {}
      );
    }
    return true;
  }

  const m89JobMatch = /^\/api\/v1\/exports\/jobs\/([a-zA-Z0-9_-]+)(?:\/(cancel|download))?$/.exec(path);
  if (m89JobMatch) {
    const { getSharedM89ExportManager } = await import("../../m89/index.js");
    const exporter = getSharedM89ExportManager();
    const jobId = m89JobMatch[1]!;
    const action = m89JobMatch[2];
    try {
      if (!action && method === "GET") {
        const job = exporter.getJob(jobId, user);
        if (!job) {
          sendErr("RESOURCE_NOT_FOUND", `Export job "${jobId}" not found`, {});
          return true;
        }
        sendOk(job);
        return true;
      }
      if (action === "cancel" && method === "POST") {
        if (user.role === "viewer") {
          sendErr("PERMISSION_DENIED", "Viewers cannot cancel export jobs", {});
          return true;
        }
        const cancelled = exporter.cancelJob(jobId, user);
        sendOk(cancelled);
        return true;
      }
      if (action === "download" && method === "GET") {
        const artifactId = typeof req.query?.artifactId === "string" ? req.query.artifactId : undefined;
        const dl = exporter.resolveAuthorizedDownload({ jobId, artifactId, actor: user });
        if (typeof res.sendFile === "function") {
          res.sendFile(dl.filePath, dl.mimeType);
          return true;
        }
        sendOk({
          jobId,
          fileName: dl.fileName,
          mimeType: dl.mimeType,
          sizeBytes: dl.sizeBytes,
          ready: true,
        });
        return true;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Export job operation failed";
      const code = msg.startsWith("PERMISSION_DENIED")
        ? "PERMISSION_DENIED"
        : msg.startsWith("RESOURCE_NOT_FOUND")
          ? "RESOURCE_NOT_FOUND"
          : "VALIDATION_ERROR";
      sendErr(code, msg, {});
      return true;
    }
  }

  // -------------------------------------------------------------------------
  // M8.10 — One-Click Universal Experience Creator (M7.9/M7.10 -> 17 Skills -> M8.1-M8.9)
  // -------------------------------------------------------------------------
  if (path === "/api/v1/universal-creator/skills" && method === "GET") {
    const { getSharedM810Creator } = await import("../../m810/index.js");
    const skills = getSharedM810Creator().listCanonicalSkills();
    sendOk({ skills, total: skills.length });
    return true;
  }

  if (path === "/api/v1/universal-creator/create" && method === "POST") {
    if (user.role === "viewer") {
      sendErr("PERMISSION_DENIED", "Viewers cannot initiate creation jobs", {});
      return true;
    }
    const { getSharedM810Creator } = await import("../../m810/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const job = await getSharedM810Creator().createOneClick({
        ownerId: user.id,
        request: {
          topic: String(b.topic ?? ""),
          language: typeof b.language === "string" ? b.language : undefined,
          audienceLevel: b.audienceLevel as any,
          experienceType: b.experienceType as any,
          outputFormat: b.outputFormat as any,
          depth: b.depth as any,
          seed: typeof b.seed === "number" ? b.seed : undefined,
          options: (b.options ?? undefined) as any,
        },
      });
      const status = job.status === "COMPLETED" ? 201 : job.status === "BLOCKED" ? 422 : 400;
      sendOk(job, { status });
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "One-click creation failed", {});
    }
    return true;
  }

  if (path === "/api/v1/universal-creator/jobs" && method === "GET") {
    const { getSharedM810Creator } = await import("../../m810/index.js");
    const jobs = getSharedM810Creator().listJobs(user);
    sendOk({ jobs, total: jobs.length });
    return true;
  }

  const m810JobMatch = /^\/api\/v1\/universal-creator\/jobs\/([a-zA-Z0-9_-]+)(?:\/(cancel|edit|export))?$/.exec(path);
  if (m810JobMatch) {
    const { getSharedM810Creator } = await import("../../m810/index.js");
    const creator = getSharedM810Creator();
    const jobId = m810JobMatch[1]!;
    const action = m810JobMatch[2];
    try {
      if (!action && method === "GET") {
        const job = creator.getJob(jobId, user);
        if (!job) {
          sendErr("RESOURCE_NOT_FOUND", `Creation job "${jobId}" not found`, {});
          return true;
        }
        sendOk(job);
        return true;
      }
      if (action === "cancel" && method === "POST") {
        if (user.role === "viewer") {
          sendErr("PERMISSION_DENIED", "Viewers cannot cancel creation jobs", {});
          return true;
        }
        sendOk(creator.cancelJob(jobId, user));
        return true;
      }
      if (action === "edit" && method === "PATCH") {
        if (user.role === "viewer") {
          sendErr("PERMISSION_DENIED", "Viewers cannot edit experiences", {});
          return true;
        }
        const b = (req.body ?? {}) as Record<string, unknown>;
        const updated = creator.editExperienceInJob({
          jobId,
          actor: user,
          sceneId: String(b.sceneId ?? ""),
          title: typeof b.title === "string" ? b.title : undefined,
          narrationText: typeof b.narrationText === "string" ? b.narrationText : undefined,
        });
        sendOk(updated, { status: updated.status === "BLOCKED" ? 422 : 200 });
        return true;
      }
      if (action === "export" && method === "POST") {
        if (user.role === "viewer") {
          sendErr("PERMISSION_DENIED", "Viewers cannot export experiences", {});
          return true;
        }
        const b = (req.body ?? {}) as Record<string, unknown>;
        const expJob = await creator.exportFromJob({
          jobId,
          actor: user,
          formatId: typeof b.formatId === "string" ? (b.formatId as any) : undefined,
          profileId: typeof b.profileId === "string" ? b.profileId : undefined,
          options: (b.options ?? {}) as any,
        });
        sendOk(expJob, { status: expJob.status === "COMPLETED" ? 201 : 422 });
        return true;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Operation failed";
      sendErr(
        msg.startsWith("PERMISSION_DENIED")
          ? "PERMISSION_DENIED"
          : msg.startsWith("RESOURCE_NOT_FOUND")
            ? "RESOURCE_NOT_FOUND"
            : "VALIDATION_ERROR",
        msg,
        {}
      );
      return true;
    }
  }

  if (path === "/api/v1/universal-creator/versions" && method === "GET") {
    const { getSharedM810Creator } = await import("../../m810/index.js");
    const versions = getSharedM810Creator().listVersions(user);
    sendOk({ versions, total: versions.length });
    return true;
  }

  if (path === "/api/v1/universal-creator/versions/compare" && method === "POST") {
    const { getSharedM810Creator } = await import("../../m810/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const cmp = getSharedM810Creator().compareVersions(String(b.versionIdA ?? ""), String(b.versionIdB ?? ""), user);
      sendOk(cmp);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Compare failed";
      sendErr(msg.startsWith("PERMISSION_DENIED") ? "PERMISSION_DENIED" : "RESOURCE_NOT_FOUND", msg, {});
    }
    return true;
  }

  const m810VerMatch = /^\/api\/v1\/universal-creator\/versions\/([a-zA-Z0-9_-]+)(?:\/(duplicate|restore))?$/.exec(path);
  if (m810VerMatch) {
    const { getSharedM810Creator } = await import("../../m810/index.js");
    const creator = getSharedM810Creator();
    const verId = m810VerMatch[1]!;
    const action = m810VerMatch[2];
    try {
      if (!action && method === "GET") {
        const v = creator.getVersion(verId, user);
        if (!v) {
          sendErr("RESOURCE_NOT_FOUND", `Experience version "${verId}" not found`, {});
          return true;
        }
        sendOk(v);
        return true;
      }
      if (action === "duplicate" && method === "POST") {
        if (user.role === "viewer") {
          sendErr("PERMISSION_DENIED", "Viewers cannot duplicate versions", {});
          return true;
        }
        sendOk(creator.duplicateVersion(verId, user), { status: 201 });
        return true;
      }
      if (action === "restore" && method === "POST") {
        if (user.role === "viewer") {
          sendErr("PERMISSION_DENIED", "Viewers cannot restore versions", {});
          return true;
        }
        sendOk(creator.restoreVersion(verId, user), { status: 201 });
        return true;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Version operation failed";
      sendErr(msg.startsWith("PERMISSION_DENIED") ? "PERMISSION_DENIED" : "RESOURCE_NOT_FOUND", msg, {});
      return true;
    }
  }

  // ── Skill 15 Singularity Real (braked closed-loop) ──
  if (path === "/api/v1/singularity/status" && method === "GET") {
    const { getSingularityStatus } = await import("../../m811/singularityEngine.js");
    sendOk(getSingularityStatus());
    return true;
  }

  if (path === "/api/v1/singularity/plan" && method === "POST") {
    if (user.role === "viewer") {
      sendErr("PERMISSION_DENIED", "Viewers cannot run singularity planning", {});
      return true;
    }
    const { planNextWave, persistWavePlan } = await import("../../m811/singularityEngine.js");
    const { proposedFilesForTargets } = await import("../../m811/singularityApply.js");
    const plan = planNextWave();
    const withFiles = { ...plan, proposedFiles: proposedFilesForTargets(plan.selectedTargets) };
    const latestPath = persistWavePlan(withFiles);
    sendOk({ plan: withFiles, latestPath });
    return true;
  }

  if (path === "/api/v1/singularity/apply" && method === "POST") {
    if (user.role === "viewer") {
      sendErr("PERMISSION_DENIED", "Viewers cannot run singularity apply", {});
      return true;
    }
    const { planAndApply } = await import("../../m811/singularityApply.js");
    const { plan, apply } = await planAndApply();
    sendOk({ plan, apply });
    return true;
  }

  // ── M8.11 Revenue Mode (funnel + SaaS) ──
  if (path === "/api/v1/revenue/status" && method === "GET") {
    const { getSharedRevenueMode } = await import("../../m811/revenueMode.js");
    sendOk(getSharedRevenueMode().getStatus(user.id));
    return true;
  }

  if (path === "/api/v1/revenue/config" && method === "POST") {
    if (user.role === "viewer") {
      sendErr("PERMISSION_DENIED", "Viewers cannot update revenue config", {});
      return true;
    }
    const { getSharedRevenueMode } = await import("../../m811/revenueMode.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    const funnel =
      b.funnel && typeof b.funnel === "object"
        ? (b.funnel as Record<string, unknown>)
        : undefined;
    const saas =
      b.saas && typeof b.saas === "object" ? (b.saas as Record<string, unknown>) : undefined;
    const patch: {
      funnel?: { productUrl?: string; productName?: string; enabled?: boolean };
      saas?: { enforceCredits?: boolean; enabled?: boolean };
    } = {};
    if (funnel) {
      patch.funnel = {};
      if (typeof funnel.productUrl === "string") patch.funnel.productUrl = funnel.productUrl.trim().slice(0, 500);
      if (typeof funnel.productName === "string") patch.funnel.productName = funnel.productName.trim().slice(0, 120);
      if (typeof funnel.enabled === "boolean") patch.funnel.enabled = funnel.enabled;
    }
    if (saas) {
      patch.saas = {};
      if (typeof saas.enforceCredits === "boolean") patch.saas.enforceCredits = saas.enforceCredits;
      if (typeof saas.enabled === "boolean") patch.saas.enabled = saas.enabled;
    }
    const cfg = getSharedRevenueMode().updateConfig(patch);
    sendOk({ config: cfg, status: getSharedRevenueMode().getStatus(user.id) });
    return true;
  }

  if (path === "/api/v1/revenue/funnel/sale" && method === "POST") {
    if (user.role === "viewer") {
      sendErr("PERMISSION_DENIED", "Viewers cannot record funnel sales", {});
      return true;
    }
    const { getSharedRevenueMode } = await import("../../m811/revenueMode.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    const amountUsd = typeof b.amountUsd === "number" ? b.amountUsd : Number(b.amountUsd);
    if (!Number.isFinite(amountUsd) || amountUsd < 0) {
      sendErr("VALIDATION_ERROR", "amountUsd must be a non-negative number", {});
      return true;
    }
    const event = getSharedRevenueMode().recordFunnelSale({
      tenantId: user.id,
      amountUsd,
      note: typeof b.note === "string" ? b.note.slice(0, 240) : undefined,
      jobId: typeof b.jobId === "string" ? b.jobId.slice(0, 80) : undefined,
    });
    sendOk({ event, status: getSharedRevenueMode().getStatus(user.id) }, { status: 201 });
    return true;
  }

  if (path === "/api/v1/revenue/saas/plan" && method === "POST") {
    if (user.role === "viewer") {
      sendErr("PERMISSION_DENIED", "Viewers cannot change SaaS plan", {});
      return true;
    }
    const { getSharedRevenueMode } = await import("../../m811/revenueMode.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    const planId = typeof b.planId === "string" ? b.planId.trim() : "";
    if (planId !== "free" && planId !== "starter" && planId !== "pro") {
      sendErr("VALIDATION_ERROR", 'planId must be "free" | "starter" | "pro"', {});
      return true;
    }
    const tenant = getSharedRevenueMode().setTenantPlan(user.id, planId);
    sendOk({
      tenant,
      warning: "Local ledger only — Stripe live charges are NOT enabled",
      status: getSharedRevenueMode().getStatus(user.id),
    });
    return true;
  }

  // ── M8.11: Zero-Configuration One-Click Autonomous Creator (/api/v1/autonomous-creator/*) ──
  if (path === "/api/v1/autonomous-creator/status" && method === "GET") {
    const { getSharedM811AutonomousCreator } = await import("../../m811/index.js");
    const maint = isMaintenanceModeEnabled();
    sendOk({
      ...getSharedM811AutonomousCreator().getStatus(user.id),
      maintenanceMode: maint,
      maintenanceMessage: maint ? getMaintenanceMessage() : null,
    });
    return true;
  }

  if (path === "/api/v1/autonomous-creator/create" && method === "POST") {
    if (isMaintenanceModeEnabled()) {
      sendErr("RESOURCE_UNAVAILABLE", getMaintenanceMessage(), { maintenanceMode: true });
      return true;
    }
    if (user.role === "viewer") {
      sendErr(
        "PERMISSION_DENIED",
        "Viewers cannot trigger Valid 9:16 CREATE — sign in as owner/admin to press CREATE.",
        {}
      );
      return true;
    }
    const { getSharedM811AutonomousCreator } = await import("../../m811/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    const idempKey = extractHeader(req.headers, "idempotency-key") || undefined;
    const topic =
      typeof b.topic === "string" && b.topic.trim() ? b.topic.trim().slice(0, 200) : undefined;
    const rawAudioMode = b.audioMode;
        const preferViralFormats = typeof b.preferViralFormats === "boolean" ? b.preferViralFormats : undefined;
        try {
          const { normalizeM811CreateOptions } = await import("../../m811/createOptions.js");
          const options = normalizeM811CreateOptions({
            ...(b.durationTargetSec !== undefined
              ? { durationTargetSec: b.durationTargetSec as number | string | null | undefined }
              : {}),
            ...(b.language !== undefined ? { language: b.language as string | null | undefined } : {}),
            ...(b.sceneCount !== undefined
              ? { sceneCount: b.sceneCount as number | string | null | undefined }
              : {}),
            ...(rawAudioMode !== undefined ? { audioMode: rawAudioMode as string | null | undefined } : {}),
            ...(preferViralFormats !== undefined ? { preferViralFormats } : {}),
            ...(b.allowTopicRepeat !== undefined
              ? { allowTopicRepeat: b.allowTopicRepeat as boolean | string | null }
              : {}),
            ...(b.textOverlay !== undefined ? { textOverlay: b.textOverlay } : {}),
          });
          const svc = getSharedM811AutonomousCreator();
          const result = await svc.triggerAutonomousCreate({
            tenantId: user.id,
            ownerId: user.id,
            idempotencyKey: idempKey,
            topic,
            async: b.sync === true ? false : true,
            produceVideo: b.produceVideo === false ? false : true,
            audioMode: options.audioMode,
            preferViralFormats: options.preferViralFormats,
            allowTopicRepeat: options.allowTopicRepeat,
            textOverlay: options.textOverlay,
            durationTargetSec: options.durationTargetSec,
            language: options.language,
            sceneCount: options.sceneCount,
          });
          // Echo Create pool defaults so /create can refresh Valid 9:16 CREATE pills without waiting on status poll.
          const createDefaults = svc.getStatus(user.id).createDefaults;
          sendOk({ ...result, createDefaults }, { status: result.deduplicated ? 200 : 202 });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Valid 9:16 CREATE failed";
          const code = /TOPIC_POOL_EXHAUSTED/i.test(msg)
        ? "TOPIC_POOL_EXHAUSTED"
        : /M811_(?:INVALID|SCENE_DURATION)/.test(msg)
          ? "VALIDATION_ERROR"
          : "INTERNAL_ERROR";
          let createDefaults: unknown;
          try {
            createDefaults = getSharedM811AutonomousCreator().getStatus(user.id).createDefaults;
          } catch {
            createDefaults = undefined;
          }
          // Still echo createDefaults on failure so /create pool pills stay honest.
          sendErr(code, msg, createDefaults ? { createDefaults } : {});
        }
        return true;
      }

  // ── Lát cắt 7: vòng lặp chỉ số TikTok → học format (nhập tay, không credential) ──
  if (path === "/api/v1/autonomous-creator/format-metrics" && method === "GET") {
    const { loadFormatMetrics, recommendFormatWeights } = await import(
      "../../m811/formatMetrics.js"
    );
    const records = loadFormatMetrics();
    sendOk({ records, recommendation: recommendFormatWeights(records) });
    return true;
  }

  if (path === "/api/v1/autonomous-creator/format-metrics" && method === "POST") {
    if (user.role === "viewer") {
      sendErr(
        "PERMISSION_DENIED",
        "Viewers cannot record TikTok metrics — sign in as owner/admin.",
        {}
      );
      return true;
    }
    const b = { ...((req.body ?? {}) as Record<string, unknown>) };
    try {
      // Có jobId thì kiểm tra quyền sở hữu và tự điền format/topic từ job
      // nếu người nhập bỏ trống — số liệu vẫn là nhập tay từ TikTok Analytics.
      if (typeof b.jobId === "string" && b.jobId.trim()) {
        const { getSharedM811AutonomousCreator } = await import("../../m811/index.js");
        const job = getSharedM811AutonomousCreator().getJob(b.jobId.trim(), user.id);
        if (!b.format && job.designPlan?.format) {
          b.format = job.designPlan.format.startsWith("A_")
            ? "A"
            : job.designPlan.format.startsWith("C_")
              ? "C"
              : "B";
        }
        if (!b.topic && job.topicSelection?.selectedTopic) {
          b.topic = job.topicSelection.selectedTopic;
        }
        if (!b.videoId) b.videoId = job.jobId;
      }
      const {
        recordFormatMetrics,
        recommendFormatWeights,
        syncFormatLearningToLearnedRules,
      } = await import("../../m811/formatMetrics.js");
      const { record, records } = recordFormatMetrics(b);
      const recommendation = recommendFormatWeights(records);
      const learnedRule = syncFormatLearningToLearnedRules(recommendation);
      sendOk({ record, recommendation, learnedRule }, { status: 201 });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Record format metrics failed";
      const code = msg.includes("NOT_FOUND")
        ? "RESOURCE_NOT_FOUND"
        : msg.includes("PERMISSION_DENIED")
          ? "PERMISSION_DENIED"
          : "VALIDATION_ERROR";
      sendErr(code, msg, {});
    }
    return true;
  }

  // ── Bounded Singularity lát 1: đề xuất tự cải thiện có phanh, chờ duyệt ──
  // Chưa tự áp dụng code: generate chỉ ghi ledger, decision chỉ đổi trạng thái.
  if (path === "/api/v1/autonomous-creator/bounded-singularity" && method === "GET") {
    const { getSharedM811AutonomousCreator } = await import("../../m811/index.js");
    const {
      collectFailureClusters,
      loadBoundedLedger,
    } = await import("../../m811/boundedSingularity.js");
    const { loadFormatMetrics, recommendFormatWeights } = await import(
      "../../m811/formatMetrics.js"
    );
    const jobs = getSharedM811AutonomousCreator().listJobs(user.id);
    const recommendation = recommendFormatWeights(loadFormatMetrics());
    const clusters = collectFailureClusters({
      jobs,
      formatAggregates: recommendation.aggregates,
    });
    sendOk({ clusters, ledger: loadBoundedLedger() });
    return true;
  }

  if (
    path === "/api/v1/autonomous-creator/bounded-singularity/generate" &&
    method === "POST"
  ) {
    if (user.role === "viewer") {
      sendErr("PERMISSION_DENIED", "Viewers cannot generate singularity proposals", {});
      return true;
    }
    try {
      const { getSharedM811AutonomousCreator } = await import("../../m811/index.js");
      const {
        appendProposals,
        collectFailureClusters,
        generateBoundedProposals,
        loadBoundedLedger,
      } = await import("../../m811/boundedSingularity.js");
      const { loadFormatMetrics, recommendFormatWeights } = await import(
        "../../m811/formatMetrics.js"
      );
      const jobs = getSharedM811AutonomousCreator().listJobs(user.id);
      const recommendation = recommendFormatWeights(loadFormatMetrics());
      const clusters = collectFailureClusters({
        jobs,
        formatAggregates: recommendation.aggregates,
      });
      const generated = generateBoundedProposals(
        clusters,
        loadBoundedLedger().proposals,
      );
      const ledger = appendProposals(generated);
      sendOk({ clusters, generated, ledger }, { status: 201 });
    } catch (err) {
      sendErr(
        "VALIDATION_ERROR",
        err instanceof Error ? err.message : "Generate proposals failed",
        {},
      );
    }
    return true;
  }

  const boundedDecisionMatch =
    /^\/api\/v1\/autonomous-creator\/bounded-singularity\/proposals\/([a-zA-Z0-9_-]+)\/decision$/.exec(
      path,
    );
  if (boundedDecisionMatch && method === "POST") {
    if (user.role === "viewer") {
      sendErr("PERMISSION_DENIED", "Viewers cannot decide singularity proposals", {});
      return true;
    }
    const b = { ...((req.body ?? {}) as Record<string, unknown>) };
    const decision = b.decision;
    if (decision !== "approved" && decision !== "rejected") {
      sendErr("VALIDATION_ERROR", "decision phải là approved hoặc rejected", {});
      return true;
    }
    try {
      const { transitionProposal } = await import("../../m811/boundedSingularity.js");
      const proposal = transitionProposal(boundedDecisionMatch[1], decision, {
        decidedBy: user.id,
        note: typeof b.note === "string" ? b.note : undefined,
      });
      sendOk({ proposal });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Decision failed";
      sendErr(msg.includes("NOT_FOUND") ? "RESOURCE_NOT_FOUND" : "VALIDATION_ERROR", msg, {});
    }
    return true;
  }

  if (path === "/api/v1/autonomous-creator/jobs" && method === "GET") {
    const { getSharedM811AutonomousCreator } = await import("../../m811/index.js");
    const svc = getSharedM811AutonomousCreator();
    const status = svc.getStatus(user.id);
    const jobs = svc.listJobs(user.id);
    // Echo createDefaults so Valid 9:16 CREATE /create clients can refresh pool pills from jobs list too.
    sendOk({
      jobs,
      total: jobs.length,
      totalCompleted: status.totalCompleted,
      totalFailed: status.totalFailed,
      totalCancelled: status.totalCancelled,
      createDefaults: status.createDefaults,
    });
    return true;
  }

  const m811JobMatch = /^\/api\/v1\/autonomous-creator\/jobs\/([a-zA-Z0-9_-]+)(?:\/(video|download|cancel|retry|clarification))?$/.exec(path);
  if (m811JobMatch) {
    const { getSharedM811AutonomousCreator } = await import("../../m811/index.js");
    const svc = getSharedM811AutonomousCreator();
    const jobId = m811JobMatch[1]!;
    const action = m811JobMatch[2];
    try {
      if (!action && method === "GET") {
        sendOk(svc.getJob(jobId, user.id));
        return true;
      }
      if (action === "video" && method === "GET") {
        const mp4 = svc.getJobVideoArtifact(jobId, user.id);
        if (typeof res.sendFile === "function") {
          res.sendFile(mp4.filePath, "video/mp4");
          return true;
        }
        sendOk({ jobId, fileName: mp4.fileName, bytes: mp4.bytes, sha256: mp4.sha256, ready: true });
        return true;
      }
      if (action === "download" && method === "GET") {
        const artifactId = typeof req.query?.artifactId === "string" ? req.query.artifactId : "";
        const job = svc.getJob(jobId, user.id);
        const targetId = artifactId || job.artifacts[0]?.artifactId || "";
        const art = svc.getJobArtifactFile(jobId, targetId, user.id);
        if (typeof res.sendFile === "function") {
          res.sendFile(art.filePath, art.mimeType);
          return true;
        }
        sendOk({ jobId, artifactId: art.artifactId, fileName: art.fileName, bytes: art.bytes, sha256: art.sha256 });
        return true;
      }
      if (action === "cancel" && method === "POST") {
        if (user.role === "viewer") {
          sendErr(
            "PERMISSION_DENIED",
            "Viewers cannot cancel Valid 9:16 CREATE jobs — sign in as owner/admin.",
            {}
          );
          return true;
        }
        sendOk(svc.cancelJob(jobId, user.id));
        return true;
      }
      if (action === "clarification" && method === "POST") {
        if (user.role === "viewer") {
          sendErr(
            "PERMISSION_DENIED",
            "Viewers cannot answer clarification — sign in as owner/admin.",
            {}
          );
          return true;
        }
        const b = (req.body ?? {}) as Record<string, unknown>;
        const answer = typeof b.answer === "string" ? b.answer : "";
        const resumed = await svc.answerClarification(jobId, user.id, answer, {
          async: b.sync === true ? false : true,
        });
        sendOk(resumed, { status: 202 });
        return true;
      }
      if (action === "retry" && method === "POST") {
        if (user.role === "viewer") {
          sendErr(
            "PERMISSION_DENIED",
            "Viewers cannot retry Valid 9:16 CREATE jobs — sign in as owner/admin.",
            {}
          );
          return true;
        }
        const b = (req.body ?? {}) as Record<string, unknown>;
        const retried = await svc.retryJob(jobId, user.id, { async: b.sync === true ? false : true });
        sendOk(retried, { status: 202 });
        return true;
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Valid 9:16 CREATE job operation failed";
      const code = msg.startsWith("PERMISSION_DENIED")
        ? "PERMISSION_DENIED"
        : msg.includes("NOT_FOUND") || msg.includes("NOT_AVAILABLE")
          ? "RESOURCE_NOT_FOUND"
          : msg.includes("TENANT_LOCK_BUSY") || msg.includes("RETRY_LIMIT") || msg.includes("RETRY_NOT_ALLOWED") || msg.includes("CLARIFICATION_NOT_PENDING")
            ? "CONFLICT"
            : "VALIDATION_ERROR";
      sendErr(code, msg, {});
      return true;
    }
  }


  return false;
}

export const experienceCreatorSubRouter: M69SubRouterModule = {
  id: "m69.routes.experience-creator",
  domain: "experience_creator_m87_m811",
  handler: handleExperienceCreatorRoutes,
};
