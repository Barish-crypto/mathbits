import { getDb } from "./db/index.js";
import { workflowEngine } from "./workflows/engine.js";
import { logger } from "./utils/logger.js";
import { apiRouter } from "./api/routes.js";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import fs from "node:fs";
import path from "node:path";
import { assertSafeContainedRealpath } from "./m610/securityGuards.js";
import { requireAuth, type AuthRequest, type AuthUser } from "./security/authMiddleware.js";
import { apiLimiter } from "./security/rateLimiter.js";
import { isUsableJwtSecret, resolveJwtSecret, signJwt } from "./security/jwt.js";
import { auditSecrets, isDemoAuthEnabled, isProductionEnv } from "./security/secrets.js";
import { finiteOr } from "./utils/finiteNumber.js";

/** Resolve CORS origin: unset → loopback dashboard; explicit * allowed but audited. */
function resolveCorsOrigin(): string {
  const raw = process.env.CORS_ORIGIN?.trim();
  // Default matches MO-DASHBOARD.bat FE :3002 (legacy :3001 override via CORS_ORIGIN).
  if (!raw) return "http://127.0.0.1:3002";
  return raw;
}

function applySecurityHeaders(res: ServerResponse, corsOrigin: string): void {
  res.setHeader("Access-Control-Allow-Origin", corsOrigin);
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (corsOrigin !== "*") {
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
  }
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("X-XSS-Protection", "0");
  // API-only server; CSP keeps accidental HTML responses locked down
  res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
}

const MAX_BODY_BYTES = Math.max(
  1024,
  Math.floor(finiteOr(process.env.MAX_BODY_BYTES, 2_000_000))
);
/** C1: AuthN on by default. Set AUTH_REQUIRED=false only for local open debugging. */
const AUTH_REQUIRED = (process.env.AUTH_REQUIRED || "true").toLowerCase() !== "false";
const RATE_LIMIT_ENABLED = (process.env.RATE_LIMIT_ENABLED || "true").toLowerCase() !== "false";
const AUTO_SEED_DEMO = (process.env.AUTO_SEED_DEMO || "true").toLowerCase() !== "false";
const DEFAULT_DB = process.env.DATABASE_PATH || "./data/reel_factory.db";

/** Paths that remain reachable without Bearer when AUTH_REQUIRED=true */
function isPublicPath(pathname: string, method: string): boolean {
  if (pathname === "/health") return true;
  if (pathname === "/api/auth/token" && method === "POST") return true;
  if ((pathname === "/oauth/callback" || pathname === "/api/oauth/callback") && method === "GET") {
    return true;
  }
  return false;
}

function readBody(req: IncomingMessage, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error("Request body too large"), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function main() {
  const dbPath = DEFAULT_DB;
  getDb(dbPath);

  const secrets = auditSecrets();
  for (const warning of secrets.warnings) {
    logger.warn("Secrets audit", { warning });
  }

  if (AUTH_REQUIRED && !isUsableJwtSecret(process.env.JWT_SECRET)) {
    logger.error("AUTH_REQUIRED=true but JWT_SECRET is missing/placeholder — mutating API will return 503 until configured");
  } else if (AUTH_REQUIRED && isDemoAuthEnabled()) {
    try {
      const secret = resolveJwtSecret();
      const bootstrap = signJwt(
        { sub: "user-1", email: "demo@example.com", role: "owner" },
        secret
      );
      logger.info("AuthN enabled (JWT HS256). Bootstrap demo token minted for local dashboard.", {
        hint: "Set BACKEND_API_TOKEN on dashboard, or POST /api/auth/token",
        tokenPreview: `${bootstrap.slice(0, 24)}…`,
      });
      // Expose for same-process tooling / restart scripts (not logged in full)
      process.env.BOOTSTRAP_API_TOKEN = bootstrap;
    } catch (e) {
      logger.warn("Could not mint bootstrap JWT", {
        error: e instanceof Error ? e.message : String(e),
      });
    }
  } else if (AUTH_REQUIRED && isProductionEnv()) {
    logger.info("AuthN enabled (JWT HS256). Demo mint/bootstrap skipped (production-safe default).", {
      hint: "Provide real JWTs; DEMO_AUTH_ENABLED defaults false when NODE_ENV=production or PRODUCTION=true",
    });
  }

  logger.info("AI Knowledge Universe server starting...", {
    dbPath,
    authRequired: AUTH_REQUIRED,
    rateLimit: RATE_LIMIT_ENABLED,
  });
  logger.info("Database initialized");

  if (AUTO_SEED_DEMO) {
    const db2 = getDb(dbPath);
    db2.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(
      "user-1",
      "demo@example.com",
      "Demo User"
    );
    db2.prepare(
      "INSERT OR IGNORE INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)"
    ).run("demo-job-1", "user-1", "AI trends", "created", "faceless", "en");

    const jobId = "demo-job-1";
    const workflowId = await workflowEngine.createWorkflow(jobId, "user-1", "AI trends", "faceless", "en");
    logger.info("Created workflow", { workflowId });

    await workflowEngine.executePipeline(workflowId, "user-1");
    const state = await workflowEngine.getWorkflow(workflowId);
    logger.info("Workflow state", {
      currentStage: state?.currentStage,
      completedStages: state?.completedStages,
    });
  } else {
    logger.info("AUTO_SEED_DEMO disabled — skipping demo workflow seed");
  }

  const handler = async (req: IncomingMessage, res: ServerResponse) => {
    const corsOrigin = resolveCorsOrigin();
    applySecurityHeaders(res, corsOrigin);

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    let headersSent = false;
    const extraHeaders: Record<string, string> = {};
    const setHeader = (name: string, value: string) => {
      extraHeaders[name] = value;
      if (!res.headersSent) {
        try {
          res.setHeader(name, value);
        } catch {
          /* ignore */
        }
      }
    };
    const sendJson = (code: number, data: unknown) => {
      if (headersSent || res.headersSent) return;
      headersSent = true;
      res.writeHead(code, {
        "Content-Type": "application/json; charset=utf-8",
        ...extraHeaders,
      });
      res.end(JSON.stringify(data));
    };
    const sendFile = (filePath: string, contentType = "application/octet-stream") => {
      if (headersSent || res.headersSent) return;
      const allowedRoots = [
        path.resolve(process.cwd(), "outputs"),
        path.resolve(process.cwd(), "data"),
      ];
      const realCheck = assertSafeContainedRealpath(filePath, allowedRoots);
      if (!realCheck.safe || !realCheck.resolvedRealpath) {
        sendJson(403, { error: "Forbidden: file path escapes allowed storage roots" });
        return;
      }
      const safeFilePath = realCheck.resolvedRealpath;
      headersSent = true;
      const st = fs.statSync(safeFilePath);
      const rangeHeader = req.headers.range;
      if (typeof rangeHeader === "string" && rangeHeader.startsWith("bytes=")) {
        const parts = rangeHeader.replace(/bytes=/, "").split("-");
        const start = Math.max(0, parseInt(parts[0] || "0", 10) || 0);
        const end = parts[1] ? Math.min(st.size - 1, parseInt(parts[1], 10)) : st.size - 1;
        if (start >= st.size || end < start) {
          res.writeHead(416, { "Content-Range": `bytes */${st.size}`, ...extraHeaders });
          res.end();
          return;
        }
        const chunkSize = end - start + 1;
        res.writeHead(206, {
          "Content-Range": `bytes ${start}-${end}/${st.size}`,
          "Accept-Ranges": "bytes",
          "Content-Length": chunkSize,
          "Content-Type": contentType,
          "Cache-Control": "private, max-age=60",
          ...extraHeaders,
        });
        fs.createReadStream(safeFilePath, { start, end }).pipe(res);
        return;
      }
      res.writeHead(200, {
        "Content-Type": contentType,
        "Content-Length": st.size,
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, max-age=60",
        ...extraHeaders,
      });
      fs.createReadStream(safeFilePath).pipe(res);
    };

    try {
      let bodyRaw = "";
      try {
        bodyRaw = await readBody(req, MAX_BODY_BYTES);
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode || 400;
        sendJson(status, { error: e instanceof Error ? e.message : String(e) });
        return;
      }

      let parsedBody: unknown;
      if (bodyRaw) {
        try {
          parsedBody = JSON.parse(bodyRaw);
        } catch {
          sendJson(400, { error: "Invalid JSON body" });
          return;
        }
      }

      const rawUrl = req.url || "/";
      const parsedUrl = new URL(rawUrl, "http://localhost");
      const pathname = parsedUrl.pathname;
      const method = req.method || "GET";

      const isV1 = pathname === "/api/v1" || pathname.startsWith("/api/v1/");

      // M6.10 Phase D: Enforce application/json Content-Type on non-empty v1 mutations
      if (
        isV1 &&
        (method === "POST" || method === "PUT" || method === "PATCH") &&
        bodyRaw.trim().length > 0
      ) {
        const ct = String(req.headers["content-type"] || "").toLowerCase();
        if (ct && !ct.includes("application/json")) {
          sendJson(415, {
            ok: false,
            api_version: "v1",
            schema_version: "m6.9.v1",
            error: {
              code: "VALIDATION_ERROR",
              message: "Unsupported Content-Type: expected application/json",
            },
          });
          return;
        }
      }
      const sendV1MiddlewareError = (
        status: number,
        code: "RATE_LIMITED" | "AUTHENTICATION_REQUIRED",
        message: string,
        details: Record<string, unknown> = {}
      ) => {
        const reqId = `req-${Date.now().toString(36)}`;
        setHeader("X-API-Version", "v1");
        setHeader("X-Request-Id", reqId);
        sendJson(status, {
          success: false,
          error: { code, message, details },
          meta: {
            requestId: reqId,
            correlationId: reqId,
            timestamp: new Date().toISOString(),
            apiVersion: "v1",
            schemaVersion: "1.0.0",
          },
        });
      };

      // Rate limit (skip health, SSE keepalive stream & read-only M8.11 job/status polling; enforce strictly on all mutations)
      const isReadOnlyM811Poll =
        method === "GET" &&
        (pathname === "/api/v1/autonomous-creator/status" ||
          pathname.startsWith("/api/v1/autonomous-creator/jobs/"));
      if (
        RATE_LIMIT_ENABLED &&
        pathname !== "/health" &&
        pathname !== "/api/v1/events/stream" &&
        !isReadOnlyM811Poll
      ) {
        let limited = false;
        apiLimiter(
          { ip: req.socket.remoteAddress || "unknown" },
          {
            status: (code: number) => ({
              json: (data: unknown) => {
                limited = true;
                if (isV1) {
                  const retryAfter =
                    data && typeof data === "object" && "retryAfter" in data
                      ? (data as { retryAfter?: unknown }).retryAfter
                      : undefined;
                  sendV1MiddlewareError(code, "RATE_LIMITED", "Rate limit exceeded", {
                    ...(retryAfter !== undefined ? { retryAfter } : {}),
                  });
                } else {
                  sendJson(code, data);
                }
              },
            }),
          },
          () => {
            /* allowed */
          }
        );
        if (limited || headersSent) return;
      }

      let authedUser: AuthUser | undefined;
      // C1: AuthN on all /api and OAuth manage routes except public allowlist
      if (AUTH_REQUIRED && !isPublicPath(pathname, method)) {
        let authorized = false;
        const authReq: AuthRequest = {
          headers: { authorization: req.headers.authorization },
        };
        const authRes = {
          status(code: number) {
            return {
              status: authRes.status,
              json(data: unknown) {
                if (isV1 && code === 401) {
                  const msg =
                    data && typeof data === "object" && "error" in data
                      ? String((data as { error?: unknown }).error)
                      : "Authentication required";
                  sendV1MiddlewareError(401, "AUTHENTICATION_REQUIRED", msg);
                } else {
                  sendJson(code, data);
                }
              },
            };
          },
          json(data: unknown) {
            if (isV1) {
              sendV1MiddlewareError(401, "AUTHENTICATION_REQUIRED", "Authentication required");
            } else {
              sendJson(401, data);
            }
          },
        };
        requireAuth(authReq, authRes, () => {
          authorized = true;
          authedUser = authReq.user;
        });
        if (!authorized || headersSent) return;
      }

      const apiReq = {
        method,
        path: pathname,
        body: parsedBody,
        params: {},
        query: Object.fromEntries(parsedUrl.searchParams),
        headers: req.headers,
        user: authedUser,
        rawReq: req,
        rawRes: res,
      };

      const apiRes = {
        status: (code: number) => {
          return {
            json: (data: unknown) => sendJson(code, data),
            sendFile,
            setHeader,
          };
        },
        json: (data: unknown) => sendJson(200, data),
        sendFile,
        setHeader,
      };

      await apiRouter.handle(apiReq, apiRes as any);
      if (!headersSent && !res.headersSent) {
        sendJson(500, { error: "No response produced" });
      }
    } catch (e) {
      logger.error("Unhandled request error", {
        error: e instanceof Error ? e.message : String(e),
      });
      sendJson(500, { error: e instanceof Error ? e.message : String(e) });
    }
  };

  const PORT = Math.min(65535, Math.max(1, Math.floor(finiteOr(process.env.PORT, 3000))));
  const HOST = process.env.HOST?.trim() || "0.0.0.0";
  const server = createServer(handler);

  server.listen(PORT, HOST, () => {
    logger.info(`API server running on http://${HOST}:${PORT}`);
  });

  // Optional hands-off daily produce (free_only). Ticks skip / pause when quota exhausted.
  {
    const { DailyQuotaScheduler, dailyQuotaScheduler } = await import("./scheduler/dailyQuotaScheduler.js");
    if (process.env.COST_MODE !== "paid" && DailyQuotaScheduler.autoProduceEnabled()) {
      dailyQuotaScheduler.startAutoLoop();
    }
  }

  // M18 Autonomous Ops: heartbeat / stall visibility (can be disabled via M18_OPS_ENABLED=0 for lightweight local mode).
  if (process.env.M18_OPS_ENABLED !== "0") {
    const { autonomousOperationsCore } = await import("./ops/autonomousOperationsCore.js");
    autonomousOperationsCore.start();
  } else {
    logger.info("M18_OPS_ENABLED=0 — skipping background ops heartbeat loop");
  }

  logger.info("Server ready");
}

function start() {
  main().catch((e) => {
    logger.error("Fatal error", {
      error: e instanceof Error ? e.message : String(e),
      stack: e instanceof Error ? e.stack : undefined,
    });
    process.exit(1);
  });
}

async function gracefulShutdown(signal: string): Promise<void> {
  logger.info(`Received ${signal}, shutting down gracefully...`);
  try {
    const { autonomousOperationsCore } = await import("./ops/autonomousOperationsCore.js");
    autonomousOperationsCore.stop();
  } catch (e) {
    logger.warn("autonomous ops stop skipped", {
      error: e instanceof Error ? e.message : String(e),
    });
  }
  try {
    const { killAllTracked } = await import("./utils/childProcessRegistry.js");
    const killed = killAllTracked("SIGTERM");
    if (killed > 0) logger.info("Signaled tracked child processes", { killed });
  } catch (e) {
    logger.warn("child process cleanup skipped", {
      error: e instanceof Error ? e.message : String(e),
    });
  }
  process.exit(0);
}

process.on("SIGINT", () => {
  void gracefulShutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void gracefulShutdown("SIGTERM");
});

process.on("uncaughtException", (err) => {
  logger.error("Uncaught exception", { error: err.message, stack: err.stack });
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled rejection", { reason: String(reason) });
  process.exit(1);
});

start();
