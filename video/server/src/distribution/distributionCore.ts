/**
 * M28 Distribution core — aggregates registry / adapt / calendar / approval / analytics.
 * Not a 13th agent. Publishing disabled by default.
 */
import { expectedAgentCount } from "../agents/agentRegistry.js";
import {
  assertDistributionNoThirteenthAgent,
  distributionAgentMappingRecord,
} from "./agentMapping.js";
import { platformCapabilityRegistry } from "./platformCapabilityRegistry.js";
import { contentVariantManager, type CreateVariantsRequest } from "./contentVariantManager.js";
import { platformMetadataEngine, type MetadataInput } from "./platformMetadataEngine.js";
import { distributionCalendar, type ScheduleInput } from "./distributionCalendar.js";
import { publishingAdapterFramework } from "./publishingAdapterFramework.js";
import { distributionAnalyticsIngestion } from "./analyticsIngestion.js";
import {
  DISTRIBUTION_ENGINE_VERSION,
  DISTRIBUTION_PACKAGE_VERSION,
  type DistributionPlatformId,
} from "./types.js";

function refuseSecrets(payload: unknown): void {
  const s = JSON.stringify(payload ?? {});
  if (/(api[_-]?key|secret|password|token|bearer\s+[a-z0-9])/i.test(s)) {
    throw new Error("Distribution refuses secret-like payloads");
  }
}

export class DistributionCore {
  status() {
    assertDistributionNoThirteenthAgent();
    const caps = platformCapabilityRegistry.list();
    return {
      milestone: "M28" as const,
      engineVersion: DISTRIBUTION_ENGINE_VERSION,
      packageVersion: DISTRIBUTION_PACKAGE_VERSION,
      agentCount: expectedAgentCount(),
      agentMapping: distributionAgentMappingRecord(),
      spendCents: 0 as const,
      fabricatedMetrics: false as const,
      publishingDisabledByDefault: true as const,
      publishingGloballyEnabled: platformCapabilityRegistry.isPublishingGloballyEnabled(),
      publishMode: platformCapabilityRegistry.publishMode(),
      freeProduceEntry: "/create" as const,
      doesNotCompeteWithFreeProduce: true as const,
      reuses: ["ffmpeg", "M20", "M21", "M22", "M24", "M25", "M27", "PublisherAgent"] as const,
      features: {
        platformCapabilityRegistry: true,
        platformAdaptationEngine: true,
        platformMetadataEngine: true,
        contentVariantManager: true,
        distributionCalendar: true,
        publishingAdapterFramework: true,
        analyticsIngestionHonest: true,
        creatorStudioDistributionWorkspace: true,
        noThirteenthAgent: true,
        noFakePlatformSuccess: true,
      },
      platforms: caps.map((c) => ({
        platform: c.platform,
        connection: c.connection,
        oauthConfigured: c.oauthConfigured,
        analytics: c.analytics,
      })),
    };
  }

  capabilities() {
    return {
      profiles: platformCapabilityRegistry.listProfiles(),
      platforms: platformCapabilityRegistry.list(),
      publishingDisabledByDefault: true,
      publishingGloballyEnabled: platformCapabilityRegistry.isPublishingGloballyEnabled(),
      spendCents: 0,
      fabricatedMetrics: false,
    };
  }

  async createVariants(req: CreateVariantsRequest) {
    refuseSecrets(req);
    return contentVariantManager.createFromSource(req);
  }

  listVariants(limit = 40) {
    return contentVariantManager.list(limit);
  }

  getVariantPackage(id: string) {
    return contentVariantManager.get(id);
  }

  buildMetadata(platforms: DistributionPlatformId[], input: MetadataInput) {
    refuseSecrets(input);
    return platformMetadataEngine.buildAll(platforms, input);
  }

  schedule(input: ScheduleInput) {
    refuseSecrets(input);
    return distributionCalendar.schedule(input);
  }

  listCalendar(limit = 80) {
    return distributionCalendar.list(limit);
  }

  getCalendarEntry(id: string) {
    return distributionCalendar.get(id);
  }

  createApproval(input: {
    variantPackageId: string;
    variantId: string;
    platform: DistributionPlatformId;
    explicitOptIn?: boolean;
    reason?: string;
  }) {
    refuseSecrets(input);
    return publishingAdapterFramework.createApproval(input);
  }

  decideApproval(approvalId: string, decision: "approved" | "rejected", reason?: string) {
    return publishingAdapterFramework.decide(approvalId, decision, reason);
  }

  async attemptPublish(input: {
    approvalId: string;
    videoJobId?: string;
    forceDryRun?: boolean;
  }) {
    return publishingAdapterFramework.attemptPublish(input);
  }

  analytics(platforms?: DistributionPlatformId[]) {
    return {
      snapshots: distributionAnalyticsIngestion.listHonest(platforms),
      fabricatedMetrics: false as const,
      scrapedRemote: false as const,
      spendCents: 0 as const,
    };
  }

  workspaceSummary() {
    const caps = platformCapabilityRegistry.list();
    return {
      milestone: "M28" as const,
      packages: contentVariantManager.list(20),
      calendar: distributionCalendar.list(20),
      platforms: caps.map((c) => ({
        platform: c.platform,
        connection: c.connection,
        profiles: c.profiles,
        analytics: c.analytics,
      })),
      publishingDisabledByDefault: true as const,
      freeProduceEntry: "/create" as const,
      creatorStudioPath: "/creator-studio" as const,
      distributionPath: "/distribution" as const,
      fabricatedMetrics: false as const,
      spendCents: 0 as const,
    };
  }
}

export const distributionCore = new DistributionCore();
