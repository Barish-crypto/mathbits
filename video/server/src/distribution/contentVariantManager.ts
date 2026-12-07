/**
 * M28 ContentVariantManager — orchestrate adapt + metadata into VariantPackage.
 */
import { randomUUID } from "node:crypto";
import path from "node:path";
import { platformAdaptationEngine } from "./platformAdaptationEngine.js";
import { platformMetadataEngine, type MetadataInput } from "./platformMetadataEngine.js";
import { platformCapabilityRegistry } from "./platformCapabilityRegistry.js";
import { listPackages, loadPackage, savePackage } from "./store.js";
import type {
  AspectProfileId,
  DistributionPlatformId,
  VariantPackage,
} from "./types.js";

export interface CreateVariantsRequest {
  sourcePath: string;
  topic?: string;
  sourceJobId?: string;
  platforms?: DistributionPlatformId[];
  profilesByPlatform?: Partial<Record<DistributionPlatformId, AspectProfileId[]>>;
  metadata?: MetadataInput;
  creativePackageId?: string;
  strategyPackageId?: string;
  qaReportId?: string;
  cinematicPackageId?: string;
  maxDurationSec?: number;
}

const DEFAULT_PLATFORMS: DistributionPlatformId[] = ["tiktok", "instagram", "youtube"];

function defaultProfiles(platform: DistributionPlatformId): AspectProfileId[] {
  const cap = platformCapabilityRegistry.get(platform);
  return cap?.profiles?.length ? [cap.profiles[0]] : ["vertical_9x16"];
}

export class ContentVariantManager {
  list(limit = 40) {
    return listPackages(limit);
  }

  get(id: string): VariantPackage | null {
    return loadPackage(id);
  }

  async createFromSource(req: CreateVariantsRequest): Promise<VariantPackage> {
    const sourcePath = path.resolve(req.sourcePath);
    const platforms = (req.platforms?.length ? req.platforms : DEFAULT_PLATFORMS).filter(
      Boolean
    ) as DistributionPlatformId[];
    const packageId = randomUUID();
    const now = new Date().toISOString();
    const topic = String(req.topic || req.metadata?.topic || "untitled").trim() || "untitled";

    const variants = [];
    for (const platform of platforms) {
      const profiles =
        req.profilesByPlatform?.[platform]?.length
          ? req.profilesByPlatform[platform]!
          : defaultProfiles(platform);
      for (const profileId of profiles) {
        const variant = await platformAdaptationEngine.adapt({
          sourcePath,
          packageId,
          platform,
          profileId,
          maxDurationSec: req.maxDurationSec,
        });
        variants.push(variant);
      }
    }

    const metaInput: MetadataInput = {
      topic,
      title: req.metadata?.title,
      hook: req.metadata?.hook,
      description: req.metadata?.description,
      hashtags: req.metadata?.hashtags,
      creativePackageId: req.creativePackageId || req.metadata?.creativePackageId,
      strategyPackageId: req.strategyPackageId || req.metadata?.strategyPackageId,
    };
    const metadata = platformMetadataEngine.buildAll(platforms, metaInput);

    const pkg: VariantPackage = {
      id: packageId,
      createdAt: now,
      updatedAt: now,
      sourcePath,
      sourceJobId: req.sourceJobId,
      topic,
      variants,
      metadata,
      creativePackageId: req.creativePackageId,
      strategyPackageId: req.strategyPackageId,
      qaReportId: req.qaReportId,
      cinematicPackageId: req.cinematicPackageId,
      fabricatedMetrics: false,
      spendCents: 0,
      publishingDisabledByDefault: true,
    };
    savePackage(pkg);
    return pkg;
  }
}

export const contentVariantManager = new ContentVariantManager();
