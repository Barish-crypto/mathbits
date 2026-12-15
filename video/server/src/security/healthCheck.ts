import { getDb } from "../db/index.js";
import { getBuildStamp, type BuildStamp } from "./buildStamp.js";

export interface HealthStatus {
  status: "healthy" | "degraded" | "unhealthy";
  timestamp: string;
  database: "ok" | "error";
  details: string;
  /** Package + git tip so FE can detect stale BE after route adds. */
  version: string;
  /** SHA code đang chạy (đóng dấu lúc start) — preflight đối chiếu với git HEAD. */
  codeVersion: string | null;
  codeBranch: string | null;
  commit: string | null;
  commitShort: string | null;
  branch: string | null;
  dirty: boolean | null;
  node: string;
  startedAt: string;
  build: BuildStamp;
}

export function checkHealth(): HealthStatus {
  let dbStatus: "ok" | "error" = "ok";
  let details = "All systems operational";

  try {
    const db = getDb();
    const stmt = db.prepare("SELECT 1");
    stmt.run();
  } catch (e) {
    dbStatus = "error";
    details = e instanceof Error ? e.message : String(e);
  }

  const build = getBuildStamp();

  return {
    status: dbStatus === "ok" ? "healthy" : "unhealthy",
    timestamp: new Date().toISOString(),
    database: dbStatus,
    details,
    version: build.version,
    codeVersion: build.codeVersion,
    codeBranch: build.codeBranch,
    commit: build.commit,
    commitShort: build.commitShort,
    branch: build.branch,
    dirty: build.dirty,
    node: build.node,
    startedAt: build.startedAt,
    build,
  };
}
