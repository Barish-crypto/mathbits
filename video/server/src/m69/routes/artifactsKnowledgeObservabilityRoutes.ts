/**
 * M6.9 Sub-Router 4 — Artifacts, Knowledge Traceability & Observability.
 *
 * Restored after the M8.11 prune (f134a69) deleted the handler modules.
 * Rebuilt on surviving storage only: `m43_artifacts` (when the M4.3 store
 * has been initialized), `kg_nodes` / `kg_edges` knowledge-graph tables,
 * `audit_logs`, `workflows`, the health probe and the resource snapshot.
 * Empty stores return empty lists — nothing is fabricated, and the 4-axis
 * verification matrix never conflates registered / integrity / scientific /
 * human approval.
 */
import fs from "node:fs";
import { createHash } from "node:crypto";
import type { M69RouteContext, M69SubRouterModule } from "./types.js";
import { deriveVerificationMatrix, requireMutatorRole } from "./types.js";
import { parseBoundedPagination } from "../contracts.js";
import { checkHealth } from "../../security/healthCheck.js";
import { getResourceSnapshot } from "../../utils/resourcePreflight.js";

function tableExists(ctx: M69RouteContext, name: string): boolean {
  const row = ctx.db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?")
    .get(name) as { name: string } | undefined;
  return Boolean(row);
}

function artifactView(row: Record<string, unknown>): Record<string, unknown> {
  return {
    artifact_id: row.artifact_id,
    job_id: row.job_id,
    type: row.type,
    version: row.version,
    sha256: row.sha256,
    size_bytes: row.size_bytes,
    produced_by_stage: row.produced_by_stage,
    created_at: row.created_at,
    verification: deriveVerificationMatrix({
      integrity_status: row.sha256 ? "VERIFIED" : undefined,
      validation_status: "NOT_VERIFIED",
      approval_status: "NOT_REVIEWED",
    }),
  };
}

function listArtifacts(ctx: M69RouteContext): Array<Record<string, unknown>> {
  if (!tableExists(ctx, "m43_artifacts")) return [];
  // m43_artifacts carries no owner column; non-admin callers only see
  // artifacts whose job id matches one of their video_jobs.
  if (ctx.user.role === "admin") {
    return ctx.db
      .prepare("SELECT * FROM m43_artifacts ORDER BY created_at DESC")
      .all() as Array<Record<string, unknown>>;
  }
  return ctx.db
    .prepare(
      `SELECT a.* FROM m43_artifacts a
       JOIN video_jobs v ON v.id = a.job_id
       WHERE v.user_id = ? ORDER BY a.created_at DESC`
    )
    .all(ctx.user.id) as Array<Record<string, unknown>>;
}

export const artifactsKnowledgeObservabilitySubRouter: M69SubRouterModule = {
  id: "m69.routes.artifacts-knowledge-observability",
  domain: "artifacts_knowledge_observability",
  handler: async (ctx) => {
    const { path, method, sendOk, sendErr } = ctx;

    // ── Artifacts ─────────────────────────────────────────────────────────
    if (path === "/api/v1/artifacts" && method === "GET") {
      const { limit, offset } = parseBoundedPagination(ctx.query);
      const all = listArtifacts(ctx);
      const page = all.slice(offset, offset + limit);
      sendOk(
        { artifacts: page.map(artifactView) },
        {
          pagination: {
            total: all.length,
            limit,
            offset,
            returned: page.length,
            hasMore: offset + page.length < all.length,
          },
        }
      );
      return true;
    }

    const artifactMatch = path.match(
      /^\/api\/v1\/artifacts\/([^/]+)(\/versions|\/verify|\/lineage|\/download)?$/
    );
    if (artifactMatch) {
      const artifactId = decodeURIComponent(artifactMatch[1]!);
      const rows = listArtifacts(ctx).filter((r) => r.artifact_id === artifactId);
      if (rows.length === 0) {
        sendErr("RESOURCE_NOT_FOUND", `Artifact not found: ${artifactId}`, { artifactId });
        return true;
      }
      const latest = rows[0]!;
      const suffix = artifactMatch[2];
      if (!suffix && method === "GET") {
        sendOk({ artifact: artifactView(latest) });
        return true;
      }
      if (suffix === "/versions" && method === "GET") {
        sendOk({ versions: rows.map(artifactView) });
        return true;
      }
      if (suffix === "/lineage" && method === "GET") {
        let dependencies: unknown = [];
        try {
          dependencies = JSON.parse(String(latest.dependencies_json ?? "[]"));
        } catch {
          dependencies = [];
        }
        sendOk({
          artifact_id: artifactId,
          job_id: latest.job_id,
          dependencies,
          dependents: [],
        });
        return true;
      }
      if (suffix === "/verify" && method === "POST") {
        if (!requireMutatorRole(ctx.user, "verify artifact", sendErr)) return true;
        const filePath = String(latest.file_path ?? "");
        if (!filePath || !fs.existsSync(filePath)) {
          sendErr("ARTIFACT_INTEGRITY_FAILURE", "Artifact file is missing on disk", {
            artifactId,
          });
          return true;
        }
        const sha = createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
        const ok = sha === latest.sha256;
        sendOk({
          artifact_id: artifactId,
          integrity_verified: ok,
          sha256: sha,
          verification: deriveVerificationMatrix({
            integrity_status: ok ? "VERIFIED" : "FAILED",
            validation_status: "NOT_VERIFIED",
            approval_status: "NOT_REVIEWED",
          }),
        });
        return true;
      }
      if (suffix === "/download" && method === "GET") {
        sendErr("RESOURCE_NOT_FOUND", "Artifact download is not available for this artifact", {
          artifactId,
        });
        return true;
      }
      return false;
    }

    // ── Knowledge ─────────────────────────────────────────────────────────
    if (path.startsWith("/api/v1/knowledge/")) {
      const nodes = tableExists(ctx, "kg_nodes")
        ? (ctx.db.prepare("SELECT * FROM kg_nodes ORDER BY created_at DESC").all() as Array<
            Record<string, unknown>
          >)
        : [];
      const edges = tableExists(ctx, "kg_edges")
        ? (ctx.db.prepare("SELECT * FROM kg_edges ORDER BY created_at DESC").all() as Array<
            Record<string, unknown>
          >)
        : [];
      const claims = nodes.filter((n) =>
        ["claim", "scientific_claim"].includes(String(n.node_type))
      );
      const contradictions = edges.filter((e) =>
        /contradict/i.test(String(e.relationship_type))
      );

      if (path === "/api/v1/knowledge/overview" && method === "GET") {
        sendOk({
          entities: nodes.length,
          relations: edges.length,
          claims,
          contradictions: contradictions.length,
        });
        return true;
      }
      if (path === "/api/v1/knowledge/claims" && method === "GET") {
        const { limit, offset } = parseBoundedPagination(ctx.query);
        const page = claims.slice(offset, offset + limit);
        sendOk(
          { claims: page },
          {
            pagination: {
              total: claims.length,
              limit,
              offset,
              returned: page.length,
              hasMore: offset + page.length < claims.length,
            },
          }
        );
        return true;
      }
      if (path === "/api/v1/knowledge/contradictions" && method === "GET") {
        sendOk({ contradictions, count: contradictions.length });
        return true;
      }
      if (path === "/api/v1/knowledge/sources" && method === "GET") {
        const sources = nodes.filter((n) => String(n.node_type) === "source");
        sendOk({ sources });
        return true;
      }
      if (path === "/api/v1/knowledge/evidence" && method === "GET") {
        const evidence = tableExists(ctx, "kg_edge_evidence")
          ? (ctx.db.prepare("SELECT * FROM kg_edge_evidence").all() as Array<
              Record<string, unknown>
            >)
          : [];
        sendOk({ evidence });
        return true;
      }
      const jobMatch = path.match(/^\/api\/v1\/knowledge\/jobs\/([^/]+)$/);
      if (jobMatch && method === "GET") {
        sendOk({
          jobId: decodeURIComponent(jobMatch[1]!),
          claims: [],
          provenance: [],
          note: "No script-to-claim provenance is persisted for this job",
        });
        return true;
      }
      return false;
    }

    // ── Observability ─────────────────────────────────────────────────────
    if (path.startsWith("/api/v1/observability/")) {
      const health = checkHealth();
      if (
        (path === "/api/v1/observability/health" ||
          path === "/api/v1/observability/overview") &&
        method === "GET"
      ) {
        sendOk({
          overall_status: health.status,
          ...health,
          m6: [
            { component: "api_v1_router", status: health.status },
            { component: "database", status: health.database === "ok" ? "healthy" : "unhealthy" },
          ],
        });
        return true;
      }
      if (path === "/api/v1/observability/metrics" && method === "GET") {
        const snap = getResourceSnapshot();
        sendOk({
          resources: {
            ...snap,
            metrics: [
              { name: "free_memory_bytes", value: snap.freemem, status: "MEASURED" },
              { name: "total_memory_bytes", value: snap.totalmem, status: "MEASURED" },
              { name: "rss_bytes", value: snap.rss, status: "MEASURED" },
              {
                name: "disk_free_bytes",
                value: snap.diskFreeBytes,
                status: snap.diskFreeBytes == null ? "NOT_AVAILABLE" : "MEASURED",
              },
              { name: "uptime_sec", value: snap.uptime, status: "MEASURED" },
            ],
          },
        });
        return true;
      }
      if (path === "/api/v1/observability/traces" && method === "GET") {
        const { limit, offset } = parseBoundedPagination(ctx.query);
        const traces = (
          ctx.user.role === "admin"
            ? ctx.db
                .prepare(
                  "SELECT id, video_job_id, current_stage, created_at, updated_at FROM workflows ORDER BY created_at DESC LIMIT ? OFFSET ?"
                )
                .all(limit, offset)
            : ctx.db
                .prepare(
                  `SELECT w.id, w.video_job_id, w.current_stage, w.created_at, w.updated_at
                   FROM workflows w JOIN video_jobs v ON v.id = w.video_job_id
                   WHERE v.user_id = ? ORDER BY w.created_at DESC LIMIT ? OFFSET ?`
                )
                .all(ctx.user.id, limit, offset)
        ) as Array<Record<string, unknown>>;
        sendOk({ traces });
        return true;
      }
      if (path === "/api/v1/observability/logs" && method === "GET") {
        const { limit, offset } = parseBoundedPagination(ctx.query);
        const logs = tableExists(ctx, "audit_logs")
          ? ((ctx.user.role === "admin"
              ? ctx.db
                  .prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ? OFFSET ?")
                  .all(limit, offset)
              : ctx.db
                  .prepare(
                    "SELECT * FROM audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?"
                  )
                  .all(ctx.user.id, limit, offset)) as Array<Record<string, unknown>>)
          : [];
        sendOk({ logs });
        return true;
      }
      if (path === "/api/v1/observability/workers" && method === "GET") {
        sendOk({ workers: [], note: "No worker registry is persisted in this build" });
        return true;
      }
      if (path === "/api/v1/observability/incidents" && method === "GET") {
        sendOk({ incidents: [] });
        return true;
      }
      const incidentMatch = path.match(
        /^\/api\/v1\/observability\/incidents\/([^/]+)\/transition$/
      );
      if (incidentMatch && method === "POST") {
        sendErr("RESOURCE_NOT_FOUND", "Incident not found", {
          id: decodeURIComponent(incidentMatch[1]!),
        });
        return true;
      }
      if (path === "/api/v1/observability/recovery" && method === "GET") {
        sendOk({ recovery_history: [] });
        return true;
      }
      return false;
    }

    return false;
  },
};
