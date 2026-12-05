import { getDb } from "../db/index.js";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { logger } from "../utils/logger.js";

export interface WorkflowState {
  jobId: string;
  workflowId: string;
  currentStage: string;
  completedStages: string[];
  data: Record<string, unknown>;
  paused: boolean;
  cancelled: boolean;
}

export class WorkflowEngine {
  private db: DatabaseSync;

  constructor(dbPath?: string) {
    this.db = getDb(dbPath || process.env.DATABASE_PATH || "./data/reel_factory.db");
  }

  async createWorkflow(jobId: string, userId: string, topic: string, mode: string, language: string): Promise<string> {
    const workflowId = randomUUID();
    const stmt = this.db.prepare(
      "INSERT INTO workflows (id, video_job_id, current_stage, state_json) VALUES (?, ?, ?, ?)"
    );
    stmt.run(workflowId, jobId, "created", JSON.stringify({ completedStages: [], data: {} }));
    return workflowId;
  }

  async getWorkflow(workflowId: string): Promise<WorkflowState | null> {
    const stmt = this.db.prepare("SELECT * FROM workflows WHERE id = ?");
    const row = stmt.get(workflowId) as any;
    if (!row) return null;
    const state = JSON.parse(row.state_json);
    return {
      jobId: row.video_job_id,
      workflowId: row.id,
      currentStage: row.current_stage,
      completedStages: state.completedStages || [],
      data: state.data || {},
      paused: !!row.paused,
      cancelled: !!row.cancelled,
    };
  }

  async updateStage(workflowId: string, stage: string, stateData: Record<string, unknown>): Promise<void> {
    const current = await this.getWorkflow(workflowId);
    if (!current) throw new Error("Workflow not found");
    const completed = [...current.completedStages];
    if (!completed.includes(stage)) completed.push(stage);
    const newState = { completedStages: completed, data: { ...current.data, ...stateData } };
    const stmt = this.db.prepare(
      "UPDATE workflows SET current_stage = ?, state_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    );
    stmt.run(stage, JSON.stringify(newState), workflowId);
  }

  async pause(workflowId: string): Promise<void> {
    const stmt = this.db.prepare("UPDATE workflows SET paused = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
    stmt.run(workflowId);
  }

  async resume(workflowId: string): Promise<void> {
    const stmt = this.db.prepare("UPDATE workflows SET paused = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
    stmt.run(workflowId);
  }

  async cancel(workflowId: string): Promise<void> {
    const stmt = this.db.prepare("UPDATE workflows SET cancelled = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
    stmt.run(workflowId);
  }

  async executePipeline(workflowId: string, userId: string): Promise<void> {
    const state = await this.getWorkflow(workflowId);
    if (!state) throw new Error("Workflow not found");

    const { ManagerAgent } = await import("../agents/manager.js");
    const manager = new ManagerAgent();
    const ctx = {
      jobId: state.jobId,
      workflowId,
      userId,
      budgetCents: 10000,
      spentCents: 0,
      logger: (level: string, msg: string, meta?: Record<string, unknown>) => {
        if (level === "info") logger.info(msg, meta);
        else if (level === "warn") logger.warn(msg, meta);
        else if (level === "error") logger.error(msg, meta);
        else logger.debug(msg, meta);
      },
    };

    await manager.execute({ jobId: state.jobId, userId, topic: "test", mode: "faceless", language: "en" }, ctx);
    await this.updateStage(workflowId, "research", { manager: "done" });
  }
}

export const workflowEngine = new WorkflowEngine();
