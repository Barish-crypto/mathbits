import { AgentContract, AgentContext, AgentResult } from "./types.js";
import { isNonRetryableAgentError, raceWithTimeout } from "./agentHelpers.js";

export abstract class BaseAgent<I, O> implements AgentContract<I, O> {
  abstract name: string;
  abstract version: string;
  abstract timeoutMs: number;
  abstract maxRetries: number;

  protected async runWithRetry(input: I, ctx: AgentContext): Promise<AgentResult<O>> {
    const start = Date.now();
    let retries = 0;
    let lastError: string | undefined;

    while (retries <= this.maxRetries) {
      try {
        const result = await raceWithTimeout(
          this.executeInternal(input, ctx),
          this.timeoutMs,
          this.name
        );
        return {
          success: true,
          data: result,
          durationMs: Date.now() - start,
          retries,
        };
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
        const nonRetry = isNonRetryableAgentError(e);
        retries++;
        ctx.logger("warn", `${this.name} attempt ${retries} failed`, {
          error: lastError,
          nonRetryable: nonRetry,
        });
        if (nonRetry || retries > this.maxRetries) break;
        // Exponential backoff with small jitter (still deterministic-ish)
        const delay = Math.min(2000, 100 * Math.pow(2, retries - 1));
        await new Promise((r) => setTimeout(r, delay));
      }
    }

    return {
      success: false,
      error: lastError,
      durationMs: Date.now() - start,
      retries,
    };
  }

  protected abstract executeInternal(input: I, ctx: AgentContext): Promise<O>;

  async execute(input: I, ctx: AgentContext): Promise<AgentResult<O>> {
    ctx.logger("info", `${this.name} started`);
    const result = await this.runWithRetry(input, ctx);
    if (result.success) {
      ctx.logger("info", `${this.name} completed`, { durationMs: result.durationMs });
    } else {
      ctx.logger("error", `${this.name} failed`, { error: result.error });
    }
    return result;
  }
}
