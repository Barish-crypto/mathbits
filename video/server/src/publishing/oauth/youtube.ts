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
 * YouTube Data API v3 OAuth2 + videos.insert.
 * Docs: https://developers.google.com/youtube/v3/docs/videos/insert
 */
export class YouTubeOAuthAdapter implements SocialOAuthAdapter {
  readonly platform = "youtube" as const;
  private clientId = process.env.YOUTUBE_CLIENT_ID || "";
  private clientSecret = process.env.YOUTUBE_CLIENT_SECRET || "";
  private authBase = process.env.YOUTUBE_AUTH_BASE || "https://accounts.google.com/o/oauth2/v2/auth";
  private tokenUrl = process.env.YOUTUBE_TOKEN_URL || "https://oauth2.googleapis.com/token";
  private apiBase = process.env.YOUTUBE_API_BASE || "https://www.googleapis.com/youtube/v3";

  isConfigured(): boolean {
    return isUsableSecret(this.clientId) && isUsableSecret(this.clientSecret);
  }

  getActivationHints(): string[] {
    return [
      "Create a Google Cloud project and enable YouTube Data API v3",
      "Configure OAuth consent screen and create OAuth client credentials",
      "Set YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET",
      "Request scope https://www.googleapis.com/auth/youtube.upload",
      "Complete OAuth and store refreshable access tokens before upload",
    ];
  }

  getAuthorizationUrl(state: string, redirectUri: string): string {
    if (!this.isConfigured()) {
      throw new Error(`YouTube OAuth not configured. ${this.getActivationHints().join("; ")}`);
    }
    const url = new URL(this.authBase);
    url.searchParams.set("client_id", this.clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set(
      "scope",
      process.env.YOUTUBE_SCOPES || "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly"
    );
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("include_granted_scopes", "true");
    url.searchParams.set("state", state);
    url.searchParams.set("prompt", "consent");
    return url.toString();
  }

  async exchangeCode(code: string, redirectUri: string): Promise<OAuthTokens> {
    if (!this.isConfigured()) {
      throw new Error(`YouTube OAuth not configured. ${this.getActivationHints().join("; ")}`);
    }
    return withRetryAndTimeout(
      async (signal) => {
        const response = await fetch(this.tokenUrl, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: this.clientId,
            client_secret: this.clientSecret,
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
          }),
          signal,
        });
        if (!response.ok) {
          throw new Error(`YouTube token exchange failed: ${response.status} ${await response.text()}`);
        }
        const data = (await response.json()) as {
          access_token?: string;
          refresh_token?: string;
          expires_in?: number;
          scope?: string;
          token_type?: string;
        };
        if (!data.access_token) throw new Error("YouTube token exchange missing access_token");
        return {
          accessToken: data.access_token,
          refreshToken: data.refresh_token,
          expiresAt: expiresAtFromExpiresIn(data.expires_in),
          scope: data.scope,
          tokenType: data.token_type,
          raw: data as Record<string, unknown>,
        };
      },
      { label: "youtube:token", retries: 2, timeoutMs: 20_000 }
    );
  }

  async fetchProfile(tokens: OAuthTokens): Promise<OAuthAccountProfile> {
    return withRetryAndTimeout(
      async (signal) => {
        const response = await fetch(`${this.apiBase}/channels?part=snippet&mine=true`, {
          headers: { Authorization: `Bearer ${tokens.accessToken}` },
          signal,
        });
        if (!response.ok) throw new Error(`YouTube profile failed: ${response.status}`);
        const data = (await response.json()) as {
          items?: Array<{ id?: string; snippet?: { title?: string } }>;
        };
        const channel = data.items?.[0];
        if (!channel?.id) throw new Error("YouTube channel missing");
        return {
          accountId: channel.id,
          accountName: channel.snippet?.title || channel.id,
        };
      },
      { label: "youtube:profile", retries: 1, timeoutMs: 15_000 }
    );
  }

  async publish(tokens: OAuthTokens, request: PublishRequest): Promise<PublishResult> {
    if (!this.isConfigured()) {
      return {
        success: false,
        mode: "real",
        activationRequired: true,
        activationHints: this.getActivationHints(),
        error: "YouTube credentials missing",
      };
    }

    try {
      logger.info("YouTube publish start", { title: request.title });
      // Metadata-only insert handshake using resumable upload initiation.
      // Full binary upload requires local file bytes; here we validate API readiness
      // and refuse to claim success without a completed upload response.
      const videoId = await withRetryAndTimeout(
        async (signal) => {
          const init = await fetch(
            `${this.apiBase}/videos?uploadType=resumable&part=snippet,status`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${tokens.accessToken}`,
                "Content-Type": "application/json",
                "X-Upload-Content-Type": "video/*",
              },
              body: JSON.stringify({
                snippet: {
                  title: request.title,
                  description: `${request.description || ""}\n${(request.hashtags || []).join(" ")}`.trim(),
                  categoryId: process.env.YOUTUBE_CATEGORY_ID || "22",
                },
                status: {
                  privacyStatus: process.env.YOUTUBE_PRIVACY_STATUS || "private",
                  selfDeclaredMadeForKids: false,
                },
              }),
              signal,
            }
          );

          if (!init.ok) {
            throw new Error(`YouTube resumable init failed: ${init.status} ${await init.text()}`);
          }

          const uploadUrl = init.headers.get("location");
          if (!uploadUrl) {
            throw new Error(
              "YouTube resumable session missing Location header; provide binary upload in a follow-up step"
            );
          }

          // Without local video bytes we cannot complete upload — do not fake success.
          throw new Error(
            `YouTube resumable session created (${uploadUrl.substring(0, 64)}...) but binary upload requires local file bytes (videoUrl=${request.videoUrl}). Not marking as published.`
          );
        },
        { label: "youtube:publish", retries: 0, timeoutMs: 30_000 }
      );

      return {
        success: true,
        mode: "real",
        platformPostId: videoId,
        url: `https://youtu.be/${videoId}`,
      };
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      logger.error("YouTube publish failed", { error });
      return { success: false, mode: "real", error };
    }
  }
}
