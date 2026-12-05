import { getDb } from "../db/index.js";

export interface HealthStatus {
  status: "healthy" | "degraded" | "unhealthy";
  timestamp: string;
  database: "ok" | "error";
  details: string;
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

  return {
    status: dbStatus === "ok" ? "healthy" : "unhealthy",
    timestamp: new Date().toISOString(),
    database: dbStatus,
    details,
  };
}
