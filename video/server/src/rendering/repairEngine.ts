export interface RepairStrategy {
  id: string;
  findingId: string;
  strategy: "regenerate_asset" | "fallback_asset" | "remix_audio" | "rerender" | "regenerate_subtitles" | "retry_provider";
  status: "pending" | "running" | "success" | "failed" | "skipped";
  attempts: number;
  max_attempts: number;
  next_retry_at?: string;
  idempotency_key: string;
  result?: string;
}

export class RepairEngine {
  constructor() {}

  async requestRepair(findingId: string, strategy: RepairStrategy["strategy"]): Promise<RepairStrategy> {
    return {
      id: `repair-${Date.now()}`,
      findingId,
      strategy,
      status: "pending",
      attempts: 0,
      max_attempts: 3,
      idempotency_key: `idem-${findingId}-${Date.now()}`,
    };
  }

  async getRepair(id: string): Promise<RepairStrategy | null> {
    return null; // In production: DB lookup
  }
}
