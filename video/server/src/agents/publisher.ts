import { BaseAgent } from "./base.js";
import { AgentContext, PublishResult } from "./types.js";

export interface PublisherInput {
  videoJobId: string;
  platform: string;
  metadata: { title: string; description: string; hashtags: string[] };
  videoUrl: string;
  /**
   * Free / local path: never claim a real social post.
   * Default true when COST_MODE=free_only or PIPELINE_AUTO_PUBLISH!=true.
   */
  dryRun?: boolean;
  /** Explicit skip (freeLivePipeline). */
  skip?: boolean;
  skipReason?: string;
}

export interface PublisherOutput {
  result: PublishResult;
  dryRun?: boolean;
  skipped?: boolean;
}

function defaultDryRun(explicit?: boolean): boolean {
  if (explicit === true) return true;
  if (explicit === false) return false;
  const cost = (process.env.COST_MODE || "free_only").trim().toLowerCase();
  if (cost === "free_only") return true;
  const auto = (process.env.PIPELINE_AUTO_PUBLISH || "").trim().toLowerCase();
  return auto !== "true" && auto !== "1" && auto !== "yes";
}

export class PublisherAgent extends BaseAgent<PublisherInput, PublisherOutput> {
  name = "PublisherAgent";
  version = "1.3.0";
  timeoutMs = 120000;
  maxRetries = 1;

  protected async executeInternal(
    input: PublisherInput,
    ctx: AgentContext
  ): Promise<PublisherOutput> {
    if (input.skip) {
      ctx.logger("info", "PublisherAgent skipped", { reason: input.skipReason });
      return {
        skipped: true,
        dryRun: true,
        result: {
          platform: input.platform,
          success: false,
          error: input.skipReason || "publish skipped",
        },
      };
    }

    const dry = defaultDryRun(input.dryRun);
    if (dry) {
      ctx.logger("info", "PublisherAgent dry-run (no social post)", {
        platform: input.platform,
        title: input.metadata?.title?.slice(0, 60),
      });
      return {
        dryRun: true,
        result: {
          platform: input.platform,
          success: false,
          error: "dry_run — no TikTok/social publish on free path",
        },
      };
    }

    // Paid/live publish not implemented in this milestone — refuse rather than fake success
    ctx.logger("warn", "PublisherAgent refusing live publish (not wired)", {
      platform: input.platform,
    });
    return {
      dryRun: false,
      result: {
        platform: input.platform,
        success: false,
        error: "live_publish_not_wired",
      },
    };
  }
}
