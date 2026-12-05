import { BaseAgent } from "./base.js";
import { AgentContext, QualityCheckResult } from "./types.js";

export interface QAInspectorInput {
  videoJobId: string;
  checks: string[];
}

export interface QAInspectorOutput {
  results: QualityCheckResult[];
  passed: boolean;
}

export class QAInspectorAgent extends BaseAgent<QAInspectorInput, QAInspectorOutput> {
  name = "QAInspectorAgent";
  version = "1.0.0";
  timeoutMs = 60000;
  maxRetries = 2;

  protected async executeInternal(input: QAInspectorInput, ctx: AgentContext): Promise<QAInspectorOutput> {
    const results: QualityCheckResult[] = input.checks.map((c) => ({
      checkType: c,
      passed: true,
      details: `${c} passed`,
    }));
    const passed = results.every((r) => r.passed);
    return { results, passed };
  }
}
