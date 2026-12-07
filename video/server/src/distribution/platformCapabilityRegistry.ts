/**
 * M28 PlatformCapabilityRegistry — honest connection labels only.
 */
import { getAllOAuthAdapters, getPublishMode } from "../publishing/oauth/index.js";
import type {
  AspectProfile,
  AspectProfileId,
  ConnectionLabel,
  DistributionPlatformId,
  PlatformCapability,
} from "./types.js";

export const ASPECT_PROFILES: Record<AspectProfileId, AspectProfile> = {
  vertical_9x16: {
    id: "vertical_9x16",
    aspectLabel: "9:16",
    width: 1080,
    height: 1920,
    softMaxDurationSec: 60,
    note: "Local short-form vertical export target",
  },
  square_1x1: {
    id: "square_1x1",
    aspectLabel: "1:1",
    width: 1080,
    height: 1080,
    softMaxDurationSec: 60,
    note: "Local square export target",
  },
  landscape_16x9: {
    id: "landscape_16x9",
    aspectLabel: "16:9",
    width: 1920,
    height: 1080,
    softMaxDurationSec: 180,
    note: "Local landscape export target",
  },
};

const BASE: Array<Omit<PlatformCapability, "connection" | "oauthConfigured" | "activationHints" | "analytics">> = [
  {
    platform: "tiktok",
    displayName: "TikTok",
    hasOAuthAdapter: true,
    publishEnabledByDefault: false,
    profiles: ["vertical_9x16"],
    titleMaxChars: 100,
    descriptionMaxChars: 2200,
    hashtagMaxCount: 5,
    remoteAcceptance: "UNKNOWN",
    notes: ["OAuth adapter present; live acceptance UNKNOWN until CONNECTED publish"],
  },
  {
    platform: "instagram",
    displayName: "Instagram",
    hasOAuthAdapter: true,
    publishEnabledByDefault: false,
    profiles: ["vertical_9x16", "square_1x1"],
    titleMaxChars: 100,
    descriptionMaxChars: 2200,
    hashtagMaxCount: 8,
    remoteAcceptance: "UNKNOWN",
    notes: ["Reels + feed square local profiles"],
  },
  {
    platform: "youtube",
    displayName: "YouTube",
    hasOAuthAdapter: true,
    publishEnabledByDefault: false,
    profiles: ["vertical_9x16", "landscape_16x9"],
    titleMaxChars: 100,
    descriptionMaxChars: 5000,
    hashtagMaxCount: 10,
    remoteAcceptance: "UNKNOWN",
    notes: ["Shorts + landscape local profiles"],
  },
  {
    platform: "facebook",
    displayName: "Facebook",
    hasOAuthAdapter: false,
    publishEnabledByDefault: false,
    profiles: ["vertical_9x16", "square_1x1"],
    titleMaxChars: 100,
    descriptionMaxChars: 2000,
    hashtagMaxCount: 5,
    remoteAcceptance: "UNKNOWN",
    notes: ["No adapter in repo"],
  },
  {
    platform: "linkedin",
    displayName: "LinkedIn",
    hasOAuthAdapter: false,
    publishEnabledByDefault: false,
    profiles: ["landscape_16x9", "square_1x1"],
    titleMaxChars: 100,
    descriptionMaxChars: 3000,
    hashtagMaxCount: 5,
    remoteAcceptance: "UNKNOWN",
    notes: ["No adapter in repo"],
  },
  {
    platform: "x",
    displayName: "X",
    hasOAuthAdapter: false,
    publishEnabledByDefault: false,
    profiles: ["landscape_16x9", "square_1x1"],
    titleMaxChars: 80,
    descriptionMaxChars: 280,
    hashtagMaxCount: 3,
    remoteAcceptance: "UNKNOWN",
    notes: ["No adapter in repo"],
  },
];

function oauthState(platform: DistributionPlatformId): {
  configured: boolean;
  hints: string[];
  connection: ConnectionLabel;
} {
  if (platform !== "tiktok" && platform !== "instagram" && platform !== "youtube") {
    return {
      configured: false,
      hints: [`No OAuth adapter for ${platform}`],
      connection: "NOT_CONNECTED",
    };
  }
  const adapter = getAllOAuthAdapters().find((a) => a.platform === platform);
  if (!adapter) {
    return { configured: false, hints: ["Adapter missing"], connection: "NOT_CONNECTED" };
  }
  const configured = adapter.isConfigured();
  if (!configured) {
    return {
      configured: false,
      hints: adapter.getActivationHints(),
      connection: "AUTH_REQUIRED",
    };
  }
  // Credentials present ≠ verified live session on this host.
  return {
    configured: true,
    hints: ["Credentials present — live session CONNECTED only after verified OAuth + publish"],
    connection: "AUTH_REQUIRED",
  };
}

export class PlatformCapabilityRegistry {
  listProfiles(): AspectProfile[] {
    return Object.values(ASPECT_PROFILES);
  }

  getProfile(id: AspectProfileId): AspectProfile {
    const p = ASPECT_PROFILES[id];
    if (!p) throw new Error(`Unknown aspect profile: ${id}`);
    return p;
  }

  list(): PlatformCapability[] {
    return BASE.map((b) => {
      const oauth = oauthState(b.platform);
      const connection: ConnectionLabel = b.hasOAuthAdapter
        ? oauth.connection
        : "NOT_CONNECTED";
      const analytics: ConnectionLabel = connection === "CONNECTED" ? "UNKNOWN" : "NOT_CONNECTED";
      return {
        ...b,
        connection,
        oauthConfigured: oauth.configured,
        activationHints: oauth.hints,
        analytics,
      };
    });
  }

  get(platform: DistributionPlatformId): PlatformCapability | undefined {
    return this.list().find((p) => p.platform === platform);
  }

  publishMode(): "real" | "mock" {
    return getPublishMode();
  }

  /** Global kill-switch — publishing stays off unless explicit env opt-in. */
  isPublishingGloballyEnabled(): boolean {
    const v = (process.env.DISTRIBUTION_AUTO_PUBLISH || "").trim().toLowerCase();
    const legacy = (process.env.PIPELINE_AUTO_PUBLISH || "").trim().toLowerCase();
    return v === "true" || v === "1" || v === "yes" || legacy === "true" || legacy === "1";
  }
}

export const platformCapabilityRegistry = new PlatformCapabilityRegistry();
