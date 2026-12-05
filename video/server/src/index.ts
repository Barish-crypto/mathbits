import { getDb } from "./db/index.js";
import { workflowEngine } from "./workflows/engine.js";
import { logger } from "./utils/logger.js";
import { apiRouter } from "./api/routes.js";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { requireAuth, type AuthRequest } from "./security/authMiddleware.js";
import { apiLimiter } from "./security/rateLimiter.js";

const MAX_BODY_BYTES = Number(process.env.MAX_BODY_BYTES || 2_000_000);
const AUTH_REQUIRED = (process.env.AUTH_REQUIRED || "").toLowerCase() === "true";
const RATE_LIMIT_ENABLED = (process.env.RATE_LIMIT_ENABLED || "true").toLowerCase() !== "false";
const AUTO_SEED_DEMO = (process.env.AUTO_SEED_DEMO || "true").toLowerCase() !== "false";
const DEFAULT_DB = process.env.DATABASE_PATH || "./data/reel_factory.db";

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
  logger.info("AI Reel Factory server starting...", { dbPath, authRequired: AUTH_REQUIRED, rateLimit: RATE_LIMIT_ENABLED });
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
    logger.info("Workflow state", { state });
  } else {
    logger.info("AUTO_SEED_DEMO disabled — skipping demo workflow seed");
  }

  const handler = async (req: IncomingMessage, res: ServerResponse) => {
    const corsOrigin = process.env.CORS_ORIGIN || "*";
    res.setHeader("Access-Control-Allow-Origin", corsOrigin);
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    let headersSent = false;
    const sendJson = (code: number, data: unknown) => {
      if (headersSent) return;
      headersSent = true;
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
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

      // Rate limit (skip health) — sync middleware
      if (RATE_LIMIT_ENABLED && pathname !== "/health") {
        let limited = false;
        apiLimiter(
          { ip: req.socket.remoteAddress || "unknown" },
          {
            status: (code: number) => ({
              json: (data: unknown) => {
                limited = true;
                sendJson(code, data);
              },
            }),
          },
          () => {
            /* allowed */
          }
        );
        if (limited || headersSent) return;
      }

      // Optional auth gate for mutating /api routes (opt-in via AUTH_REQUIRED=true)
      if (AUTH_REQUIRED && pathname.startsWith("/api/") && req.method !== "GET") {
        let authorized = false;
        const authReq: AuthRequest = {
          headers: { authorization: req.headers.authorization },
        };
        const authRes = {
          status(code: number) {
            return {
              status: authRes.status,
              json(data: unknown) {
                sendJson(code, data);
              },
            };
          },
          json(data: unknown) {
            sendJson(401, data);
          },
        };
        requireAuth(authReq, authRes, () => {
          authorized = true;
        });
        if (!authorized || headersSent) return;
      }

      const apiReq = {
        method: req.method || "GET",
        path: pathname,
        body: parsedBody,
        params: {},
        query: Object.fromEntries(parsedUrl.searchParams),
      };

      const apiRes = {
        status: (code: number) => {
          return {
            json: (data: unknown) => sendJson(code, data),
          };
        },
        json: (data: unknown) => sendJson(200, data),
      };

      await apiRouter.handle(apiReq, apiRes as any);
      if (!headersSent) {
        sendJson(500, { error: "No response produced" });
      }
    } catch (e) {
      logger.error("Unhandled request error", {
        error: e instanceof Error ? e.message : String(e),
      });
      sendJson(500, { error: e instanceof Error ? e.message : String(e) });
    }
  };

  const PORT = Number(process.env.PORT || 3000);
  const server = createServer(handler);

  server.listen(PORT, () => {
    logger.info(`API server running on http://localhost:${PORT}`);
  });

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

process.on("SIGINT", () => {
  logger.info("Received SIGINT, shutting down gracefully...");
  process.exit(0);
});

process.on("SIGTERM", () => {
  logger.info("Received SIGTERM, shutting down gracefully...");
  process.exit(0);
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
