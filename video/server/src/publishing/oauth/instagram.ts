import { logger } from "../../utils/logger.js";
import { isUsableSecret, withRetryAndTimeout } from "../../providers/providerUtils.js";
import {
  expiresAtFromExpiresIn,
  type OAuthAccountProfile,
  type OAuthTokens,
  type PublishRequest,
  type PublishResult,
  type SocialOAuthAdapter,
} from "./types.js";

/**
 * Instagram Graph API (Facebook Login for Business / Instagram content publishing).
 * Docs: https://developers.facebook.com/docs/instagram-api/guides/content-publishing
 */
export class InstagramOAuthAdapter implements SocialOAuthAdapter {
  readonly platform = "instagram" as const;
  private appId = process.env.INSTAGRAM_APP_ID || "";
  private appSecret = process.env.INSTAGRAM_APP_SECRET || "";
  private graphBase = process.env.INSTAGRAM_GRAPH_BASE || "https://graph.facebook.com/v21.0";
  private authBase = process.env.INSTAGRAM_AUTH_BASE || "https://www.facebook.com/v21.0/dialog/oauth";

  isConfigured(): boolean {
    return isUsableSecret(this.appId) && isUsableSecret(this.appSecret);
  }

  getActivationHints(): string[] {
    return [
      "Create a Meta app with Instagram Graph API / Content Publishing",
      "Set INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET",
      "Use a professional Instagram account linked to a Facebook Page",
      "OAuth scopes typically include instagram_basic, instagram_content_publish, pages_show_list",
    ];
  }

  getAuthorizationUrl(state: string, redirectUri: string): string {
    if (!this.isConfigured()) {
      throw new Error(`Instagram OAuth not configured. ${this.getActivationHints().join("; ")}`);
    }
    const url = new URL(this.authBase);
    url.searchParams.set("client_id", this.appId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("state", state);
    url.searchParams.set(
      "scope",
      process.env.INSTAGRAM_SCOPES ||
        "instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement"
    );
    url.searchParams.set("response_type", "code");
    return url.toString();
  }

  async exchangeCode(code: string, redirectUri: string): Promise<OAuthTokens> {
    if (!this.isConfigured()) {
      throw new Error(`Instagram OAuth not configured. ${this.getActivationHints().join("; ")}`);
    }
    return withRetryAndTimeout(
      async (signal) => {
        const url = new URL(`${this.graphBase}/oauth/access_token`);
        url.searchParams.set("client_id", this.appId);
        url.searchParams.set("client_secret", this.appSecret);
        url.searchParams.set("redirect_uri", redirectUri);
        url.searchParams.set("code", code);
        const response = await fetch(url, { signal });
        if (!response.ok) {
          throw new Error(`Instagram token exchange failed: ${response.status} ${await response.text()}`);
        }
        const data = (await response.json()) as {
          access_token?: string;
          token_type?: string;
          expires_in?: number;
        };
        if (!data.access_token) throw new Error("Instagram token exchange missing access_token");
        return {
          accessToken: data.access_token,
          expiresAt: expiresAtFromExpiresIn(data.expires_in),
          tokenType: data.token_type,
          raw: data as Record<string, unknown>,
        };
      },
      { label: "instagram:token", retries: 2, timeoutMs: 20_000 }
    );
  }

  async fetchProfile(tokens: OAuthTokens): Promise<OAuthAccountProfile> {
    return withRetryAndTimeout(
      async (signal) => {
        const response = await fetch(`${this.graphBase}/me?fields=id,name`, {
          headers: { Authorization: `Bearer ${tokens.accessToken}` },
          signal,
        });
        if (!response.ok) throw new Error(`Instagram profile failed: ${response.status}`);
        const data = (await response.json()) as { id?: string; name?: string };
        if (!data.id) throw new Error("Instagram profile missing id");
        return { accountId: data.id, accountName: data.name || data.id };
      },
      { label: "instagram:profile", retries: 1, timeoutMs: 15_000 }
    );
  }

  async publish(tokens: OAuthTokens, request: PublishRequest): Promise<PublishResult> {
    if (!this.isConfigured()) {
      return {
        success: false,
        mode: "real",
        activationRequired: true,
        activationHints: this.getActivationHints(),
        error: "Instagram credentials missing",
      };
    }

    const igUserId = process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID;
    if (!isUsableSecret(igUserId)) {
      return {
        success: false,
        mode: "real",
        activationRequired: true,
        activationHints: [
          ...this.getActivationHints(),
          "Set INSTAGRAM_BUSINESS_ACCOUNT_ID to the IG professional account id",
        ],
        error: "INSTAGRAM_BUSINESS_ACCOUNT_ID required for publishing",
      };
    }

    try {
      logger.info("Instagram publish start", { title: request.title });
      const creationId = await withRetryAndTimeout(
        async (signal) => {
          const containerUrl = new URL(`${this.graphBase}/${igUserId}/media`);
          containerUrl.searchParams.set("media_type", "REELS");
          containerUrl.searchParams.set("video_url", request.videoUrl);
          containerUrl.searchParams.set(
            "caption",
            `${request.title}\n${request.description || ""}\n${(request.hashtags || []).join(" ")}`.trim()
          );
          containerUrl.searchParams.set("access_token", tokens.accessToken);
          const createRes = await fetch(containerUrl, { method: "POST", signal });
          if (!createRes.ok) {
            throw new Error(`Instagram container failed: ${createRes.status} ${await createRes.text()}`);
          }
          const created = (await createRes.json()) as { id?: string };
          if (!created.id) throw new Error("Instagram container id missing");
          return created.id;
        },
        { label: "instagram:container", retries: 1, timeoutMs: 60_000 }
      );

      const mediaId = await withRetryAndTimeout(
        async (signal) => {
          const publishUrl = new URL(`${this.graphBase}/${igUserId}/media_publish`);
          publishUrl.searchParams.set("creation_id", creationId);
          publishUrl.searchParams.set("access_token", tokens.accessToken);
          const publishRes = await fetch(publishUrl, { method: "POST", signal });
          if (!publishRes.ok) {
            throw new Error(`Instagram publish failed: ${publishRes.status} ${await publishRes.text()}`);
          }
          const published = (await publishRes.json()) as { id?: string };
          if (!published.id) throw new Error("Instagram media id missing");
          return published.id;
        },
        { label: "instagram:publish", retries: 1, timeoutMs: 60_000 }
      );

      return {
        success: true,
        mode: "real",
        platformPostId: mediaId,
        url: `https://www.instagram.com/reel/${mediaId}/`,
      };
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      logger.error("Instagram publish failed", { error });
      return { success: false, mode: "real", error };
    }
  }
}
