/**
 * M28 Multi-Platform Distribution & Content Adaptation — shared types.
 * Publishing DISABLED by default. No fabricated analytics. $0. Exactly 9 pipeline agents.
 */

export const DISTRIBUTION_ENGINE_VERSION = "distribution-1.0.0";
export const DISTRIBUTION_PACKAGE_VERSION = "1.0";

/** Honest adapter / account connection labels. */
export type ConnectionLabel =
  | "CONNECTED"
  | "AUTH_REQUIRED"
  | "NOT_CONNECTED"
  | "UNKNOWN";

export type DistributionPlatformId =
  | "tiktok"
  | "instagram"
  | "youtube"
  | "facebook"
  | "linkedin"
  | "x";

export type AspectProfileId = "vertical_9x16" | "square_1x1" | "landscape_16x9";

export interface AspectProfile {
  id: AspectProfileId;
  aspectLabel: "9:16" | "1:1" | "16:9";
  width: number;
  height: number;
  softMaxDurationSec: number;
  note: string;
}

export interface PlatformCapability {
  platform: DistributionPlatformId;
  displayName: string;
  connection: ConnectionLabel;
  hasOAuthAdapter: boolean;
  oauthConfigured: boolean;
  publishEnabledByDefault: false;
  profiles: AspectProfileId[];
  titleMaxChars: number;
  descriptionMaxChars: number;
  hashtagMaxCount: number;
  activationHints: string[];
  /** Live API acceptance of local encodes — UNKNOWN until verified. */
  remoteAcceptance: "UNKNOWN";
  analytics: ConnectionLabel;
  notes: string[];
}

export interface AdaptedVariant {
  id: string;
  packageId: string;
  platform: DistributionPlatformId;
  profileId: AspectProfileId;
  sourcePath: string;
  outputPath: string;
  width: number;
  height: number;
  durationSec: number;
  fileBytes: number;
  createdAt: string;
  verifiedByFfprobe: boolean;
  spendCents: 0;
  fabricatedMetrics: false;
}

export interface PlatformMetadata {
  platform: DistributionPlatformId;
  title: string;
  description: string;
  hashtags: string[];
  truncated: boolean;
  sources: string[];
  status: "DERIVED" | "INSUFFICIENT_EVIDENCE";
  spendCents: 0;
}

export interface VariantPackage {
  id: string;
  createdAt: string;
  updatedAt: string;
  sourcePath: string;
  sourceJobId?: string;
  topic: string;
  variants: AdaptedVariant[];
  metadata: PlatformMetadata[];
  creativePackageId?: string;
  strategyPackageId?: string;
  qaReportId?: string;
  cinematicPackageId?: string;
  fabricatedMetrics: false;
  spendCents: 0;
  publishingDisabledByDefault: true;
}

export type CalendarEntryStatus =
  | "draft"
  | "scheduled"
  | "approved"
  | "blocked"
  | "exported"
  | "cancelled";

export interface CalendarEntry {
  id: string;
  platform: DistributionPlatformId;
  variantPackageId?: string;
  variantId?: string;
  scheduledAt: string;
  status: CalendarEntryStatus;
  title: string;
  notes?: string;
  approvalId?: string;
  createdAt: string;
  updatedAt: string;
  /** Never implies a live social post. */
  publishedLive: false;
  fabricatedMetrics: false;
  spendCents: 0;
}

export type ApprovalDecision = "pending" | "approved" | "rejected";

export interface PublishApproval {
  id: string;
  variantPackageId: string;
  variantId: string;
  platform: DistributionPlatformId;
  decision: ApprovalDecision;
  reason: string;
  createdAt: string;
  decidedAt?: string;
  /** Explicit human/opt-in; still blocked if publishing globally disabled. */
  explicitOptIn: boolean;
}

export interface PublishAttemptResult {
  success: false | true;
  publishedLive: boolean;
  connection: ConnectionLabel;
  mode: "disabled" | "dry_run" | "auth_required" | "not_connected" | "mock" | "real";
  error?: string;
  activationHints?: string[];
  approvalId?: string;
  publishJobId?: string;
  /** Mock provider never counts as live publication. */
  mockDoesNotCountAsLive: true;
  fabricatedMetrics: false;
  spendCents: 0;
}

export interface HonestAnalyticsSnapshot {
  platform: DistributionPlatformId;
  connection: ConnectionLabel;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  note: string;
  fabricatedMetrics: false;
  scrapedRemote: false;
}
