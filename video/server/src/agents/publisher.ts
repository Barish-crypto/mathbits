import { BaseAgent } from "./base.js";
import { AgentContext, PublishResult } from "./types.js";
import type { SocialPlatform } from "../publishing/oauth/types.js";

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

export interface PublisherOAuthSmoke {
  platform: string;
  configured: boolean;
  mode: "real" | "mock";
  activationHints: string[];
}

export interface PublisherOutput {
  result: PublishResult;
  dryRun?: boolean;
  skipped?: boolean;
  /** OAuth activation smoke (no network post). */
  oauth?: PublisherOAuthSmoke[];
  /** publishing_jobs row id when dry-run recorded a job. */
  publishJobId?: string;
}

function defaultDryRun(explicit?: boolean): boolean {
  if (explicit === true) return true;
  if (explicit === false) return false;
  const cost = (process.env.COST_MODE || "free_only").trim().toLowerCase();
  if (cost === "free_only") return true;
  const auto = (process.env.PIPELINE_AUTO_PUBLISH || "").trim().toLowerCase();
  return auto !== "true" && auto !== "1" && auto !== "yes";
}

function asSocialPlatform(platform: string): SocialPlatform | null {
  if (platform === "tiktok" || platform === "instagram" || platform === "youtube") {
    return platform;
  }
  return null;
}

export class PublisherAgent extends BaseAgent<PublisherInput, PublisherOutput> {
  name = "PublisherAgent";
  version = "1.4.0";
  timeoutMs = 120000;
  maxRetries = 1;

  protected async executeInternal(
    input: PublisherInput,
    ctx: AgentContext
  ): Promise<PublisherOutput> {
    const { Publisher } = await import("../publishing/publisher.js");
    const publisher = new Publisher();
    const oauth = publisher.getActivationReport().map((r) => ({
      platform: r.platform,
      configured: r.configured,
      mode: r.mode,
      activationHints: r.activationHints,
    }));

    if (input.skip) {
      ctx.logger("info", "PublisherAgent skipped", {
        reason: input.skipReason,
        oauthPlatforms: oauth.length,
      });
      return {
        skipped: true,
        dryRun: true,
        oauth,
        result: {
          platform: input.platform,
          success: false,
          error: input.skipReason || "publish skipped",
        },
      };
    }

    const dry = defaultDryRun(input.dryRun);
    if (dry) {
      const reason = "dry_run — no TikTok/social publish on free path";
      ctx.logger("info", "PublisherAgent dry-run (no social post)", {
        platform: input.platform,
        title: input.metadata?.title?.slice(0, 60),
        oauthConfigured: oauth.filter((o) => o.configured).map((o) => o.platform),
      });

      let publishJobId: string | undefined;
      const social = asSocialPlatform(input.platform);
      if (social && input.videoJobId) {
        try {
          const recorded = await publisher.dryRunPublish(input.videoJobId, social, reason);
          publishJobId = recorded.jobId;
        } catch (e) {
          // Unit tests may pass a non-existent videoJobId — OAuth smoke still counts.
          ctx.logger("info", "PublisherAgent dry-run skip job record", {
            error: e instanceof Error ? e.message : String(e),
          });
        }
      }

      return {
        dryRun: true,
        oauth,
        publishJobId,
        result: {
          platform: input.platform,
          success: false,
          error: reason,
        },
      };
    }

    // Paid/live publish not implemented in this milestone — refuse rather than fake success
    ctx.logger("warn", "PublisherAgent refusing live publish (not wired)", {
      platform: input.platform,
      oauth,
    });
    return {
      dryRun: false,
      oauth,
      result: {
        platform: input.platform,
        success: false,
        error: "live_publish_not_wired",
      },
    };
  }
}
