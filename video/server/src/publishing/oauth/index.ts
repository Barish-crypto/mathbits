import { resolveProviderMode, type ProviderMode } from "../../providers/providerUtils.js";
import { TikTokOAuthAdapter } from "./tiktok.js";
import { InstagramOAuthAdapter } from "./instagram.js";
import { YouTubeOAuthAdapter } from "./youtube.js";
import type { SocialOAuthAdapter, SocialPlatform } from "./types.js";

export * from "./types.js";
export { TikTokOAuthAdapter } from "./tiktok.js";
export { InstagramOAuthAdapter } from "./instagram.js";
export { YouTubeOAuthAdapter } from "./youtube.js";

export function getPublishMode(): ProviderMode {
  return resolveProviderMode("PUBLISH_PROVIDER");
}

export function getOAuthAdapter(platform: SocialPlatform): SocialOAuthAdapter {
  switch (platform) {
    case "tiktok":
      return new TikTokOAuthAdapter();
    case "instagram":
      return new InstagramOAuthAdapter();
    case "youtube":
      return new YouTubeOAuthAdapter();
    default:
      throw new Error(`Unsupported platform: ${platform}`);
  }
}

export function getAllOAuthAdapters(): SocialOAuthAdapter[] {
  return [new TikTokOAuthAdapter(), new InstagramOAuthAdapter(), new YouTubeOAuthAdapter()];
}
