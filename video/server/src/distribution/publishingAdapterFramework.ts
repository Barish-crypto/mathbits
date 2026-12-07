/**
 * M28 Publishing Adapter Framework — safety / approval gates.
 * Publishing DISABLED by default. Never claim live publication without verification.
 * Mock success ≠ publishedLive.
 */
import { randomUUID } from "node:crypto";
import { Publisher } from "../publishing/publisher.js";
import type { SocialPlatform } from "../publishing/oauth/types.js";
import { platformCapabilityRegistry } from "./platformCapabilityRegistry.js";
import { loadApproval, loadPackage, saveApproval } from "./store.js";
import type {
  ConnectionLabel,
  DistributionPlatformId,
  PublishApproval,
  PublishAttemptResult,
} from "./types.js";

function asSocialPlatform(platform: DistributionPlatformId): SocialPlatform | null {
  if (platform === "tiktok" || platform === "instagram" || platform === "youtube") {
    return platform;
  }
  return null;
}

function connectionFor(platform: DistributionPlatformId): ConnectionLabel {
  return platformCapabilityRegistry.get(platform)?.connection || "NOT_CONNECTED";
}

export class PublishingAdapterFramework {
  createApproval(input: {
    variantPackageId: string;
    variantId: string;
    platform: DistributionPlatformId;
    explicitOptIn?: boolean;
    reason?: string;
  }): PublishApproval {
    const pkg = loadPackage(input.variantPackageId);
    if (!pkg) throw new Error(`Variant package not found: ${input.variantPackageId}`);
    const variant = pkg.variants.find((v) => v.id === input.variantId);
    if (!variant) throw new Error(`Variant not found: ${input.variantId}`);
    if (variant.platform !== input.platform) {
      throw new Error("variant platform mismatch");
    }
    const approval: PublishApproval = {
      id: randomUUID(),
      variantPackageId: input.variantPackageId,
      variantId: input.variantId,
      platform: input.platform,
      decision: "pending",
      reason: input.reason || "awaiting approval",
      createdAt: new Date().toISOString(),
      explicitOptIn: Boolean(input.explicitOptIn),
    };
    saveApproval(approval);
    return approval;
  }

  decide(
    approvalId: string,
    decision: "approved" | "rejected",
    reason?: string
  ): PublishApproval {
    const existing = loadApproval(approvalId);
    if (!existing) throw new Error(`Approval not found: ${approvalId}`);
    const next: PublishApproval = {
      ...existing,
      decision,
      reason: reason || existing.reason,
      decidedAt: new Date().toISOString(),
      explicitOptIn: decision === "approved" ? true : existing.explicitOptIn,
    };
    saveApproval(next);
    return next;
  }

  /**
   * Attempt publish with hard safety gates.
   * Default path: dry-run / blocked — never invents live success.
   */
  async attemptPublish(input: {
    approvalId: string;
    videoJobId?: string;
    forceDryRun?: boolean;
  }): Promise<PublishAttemptResult> {
    const approval = loadApproval(input.approvalId);
    if (!approval) {
      return {
        success: false,
        publishedLive: false,
        connection: "UNKNOWN",
        mode: "disabled",
        error: `Approval not found: ${input.approvalId}`,
        mockDoesNotCountAsLive: true,
        fabricatedMetrics: false,
        spendCents: 0,
      };
    }

    const connection = connectionFor(approval.platform);
    const social = asSocialPlatform(approval.platform);

    if (approval.decision !== "approved" || !approval.explicitOptIn) {
      return {
        success: false,
        publishedLive: false,
        connection,
        mode: "disabled",
        error: "Approval required — publishing blocked until explicit approve + opt-in",
        approvalId: approval.id,
        activationHints: platformCapabilityRegistry.get(approval.platform)?.activationHints,
        mockDoesNotCountAsLive: true,
        fabricatedMetrics: false,
        spendCents: 0,
      };
    }

    const globallyOn = platformCapabilityRegistry.isPublishingGloballyEnabled();
    const allowLiveAttempt = globallyOn && input.forceDryRun === false;
    if (!allowLiveAttempt) {
      let publishJobId: string | undefined;
      if (social && input.videoJobId) {
        try {
          const publisher = new Publisher();
          const dry = await publisher.dryRunPublish(
            input.videoJobId,
            social,
            "M28 dry_run — publishing DISABLED by default (no live social post)"
          );
          publishJobId = dry.jobId;
        } catch (e) {
          return {
            success: false,
            publishedLive: false,
            connection,
            mode: "dry_run",
            error: e instanceof Error ? e.message : String(e),
            approvalId: approval.id,
            mockDoesNotCountAsLive: true,
            fabricatedMetrics: false,
            spendCents: 0,
          };
        }
      }
      return {
        success: false,
        publishedLive: false,
        connection,
        mode: "dry_run",
        error: globallyOn
          ? "dry_run default — set forceDryRun=false to attempt live when DISTRIBUTION_AUTO_PUBLISH is on"
          : "DISTRIBUTION_AUTO_PUBLISH/PIPELINE_AUTO_PUBLISH not enabled — dry_run only",
        approvalId: approval.id,
        publishJobId,
        activationHints: platformCapabilityRegistry.get(approval.platform)?.activationHints,
        mockDoesNotCountAsLive: true,
        fabricatedMetrics: false,
        spendCents: 0,
      };
    }

    if (!social) {
      return {
        success: false,
        publishedLive: false,
        connection: "NOT_CONNECTED",
        mode: "not_connected",
        error: `No publishing adapter for platform ${approval.platform}`,
        approvalId: approval.id,
        mockDoesNotCountAsLive: true,
        fabricatedMetrics: false,
        spendCents: 0,
      };
    }

    if (connection === "AUTH_REQUIRED" || connection === "NOT_CONNECTED") {
      return {
        success: false,
        publishedLive: false,
        connection,
        mode: connection === "NOT_CONNECTED" ? "not_connected" : "auth_required",
        error:
          connection === "NOT_CONNECTED"
            ? `Platform ${approval.platform} NOT_CONNECTED`
            : `Platform ${approval.platform} AUTH_REQUIRED — credentials missing or unverified`,
        approvalId: approval.id,
        activationHints: platformCapabilityRegistry.get(approval.platform)?.activationHints,
        mockDoesNotCountAsLive: true,
        fabricatedMetrics: false,
        spendCents: 0,
      };
    }

    // Even if somehow CONNECTED: still refuse to fabricate — require videoJobId + real publisher path.
    if (!input.videoJobId) {
      return {
        success: false,
        publishedLive: false,
        connection,
        mode: "disabled",
        error: "videoJobId required for any live publish attempt",
        approvalId: approval.id,
        mockDoesNotCountAsLive: true,
        fabricatedMetrics: false,
        spendCents: 0,
      };
    }

    const publisher = new Publisher();
    const job = await publisher.createPublishingJob(input.videoJobId, social);
    const pkg = loadPackage(approval.variantPackageId);
    const variant = pkg?.variants.find((v) => v.id === approval.variantId);
    const meta = pkg?.metadata.find((m) => m.platform === approval.platform);
    const result = await publisher.publishVideo(job, {
      title: meta?.title || "Untitled",
      description: meta?.description || "",
      hashtags: meta?.hashtags || [],
      videoUrl: variant?.outputPath,
    });

    // Mock provider success must NEVER be reported as publishedLive.
    if (result.mode === "mock") {
      return {
        success: false,
        publishedLive: false,
        connection,
        mode: "mock",
        error: "PUBLISH_PROVIDER=mock — mock success does not count as live publication",
        approvalId: approval.id,
        publishJobId: job.id,
        mockDoesNotCountAsLive: true,
        fabricatedMetrics: false,
        spendCents: 0,
      };
    }

    if (!result.success) {
      return {
        success: false,
        publishedLive: false,
        connection: result.activationRequired ? "AUTH_REQUIRED" : connection,
        mode: result.activationRequired ? "auth_required" : "real",
        error: result.error || "publish failed",
        approvalId: approval.id,
        publishJobId: job.id,
        activationHints: result.activationHints,
        mockDoesNotCountAsLive: true,
        fabricatedMetrics: false,
        spendCents: 0,
      };
    }

    // Only real verified adapter success can set publishedLive.
    return {
      success: true,
      publishedLive: true,
      connection: "CONNECTED",
      mode: "real",
      approvalId: approval.id,
      publishJobId: job.id,
      mockDoesNotCountAsLive: true,
      fabricatedMetrics: false,
      spendCents: 0,
    };
  }
}

export const publishingAdapterFramework = new PublishingAdapterFramework();
