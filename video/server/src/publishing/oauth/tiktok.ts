import crypto from "node:crypto";
import fs from "node:fs";
import { logger } from "../../utils/logger.js";
import { isUsableSecret, withRetryAndTimeout } from "../../providers/providerUtils.js";
import {
  expiresAtFromExpiresIn,
  type OAuthAccountProfile,
  type OAuthAuthorizeOptions,
  type OAuthExchangeOptions,
  type OAuthTokens,
  type PublishRequest,
  type PublishResult,
  type SocialOAuthAdapter,
} from "./types.js";

/** RFC 7636 S256 PKCE pair (TikTok Login Kit requires code_challenge). */
export function createTikTokPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
  return { codeVerifier, codeChallenge };
}

/** Caption = body (description if non-empty else title) + normalized hashtags (deduped, max 2200 chars). */
export function buildTikTokCaption(title: string, hashtags?: string[], description?: string): string {
  const tags = Array.from(
    new Set(
      (hashtags || [])
        .map((t) => t.trim().replace(/\s+/g, ""))
        .filter(Boolean)
        .map((t) => (t.startsWith("#") ? t : `#${t}`))
    )
  );
  const desc = (description || "").trim();
  const body = desc ? desc : (title || "").trim();
  return `${body} ${tags.join(" ")}`.trim().slice(0, 2200);
}

/**
 * TikTok Login Kit + Content Posting API (OpenAPI-compatible flow).
 * Docs: https://developers.tiktok.com/doc/content-posting-api-get-started
 */
export class TikTokOAuthAdapter implements SocialOAuthAdapter {
  readonly platform = "tiktok" as const;
  private clientKey = process.env.TIKTOK_CLIENT_KEY || "";
  private clientSecret = process.env.TIKTOK_CLIENT_SECRET || "";
  private authBase = process.env.TIKTOK_AUTH_BASE || "https://www.tiktok.com/v2/auth/authorize";
  private apiBase = process.env.TIKTOK_API_BASE || "https://open.tiktokapis.com";

  isConfigured(): boolean {
    return isUsableSecret(this.clientKey) && isUsableSecret(this.clientSecret);
  }

  getActivationHints(): string[] {
    return [
      "Create a TikTok Developer app and enable Content Posting API",
      "Set TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET in .env",
      "Register redirect URI and request video.upload / video.publish scopes",
      "Complete OAuth; store access/refresh tokens before publish",
    ];
  }

  getAuthorizationUrl(state: string, redirectUri: string, options?: OAuthAuthorizeOptions): string {
    if (!this.isConfigured()) {
      throw new Error(`TikTok OAuth not configured. ${this.getActivationHints().join("; ")}`);
    }
    const pkce = options?.codeChallenge
      ? { codeChallenge: options.codeChallenge }
      : createTikTokPkcePair();
    // If caller did not supply challenge, generate but they must use beginAuthorization to keep verifier.
    const url = new URL(this.authBase);
    url.searchParams.set("client_key", this.clientKey);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", process.env.TIKTOK_SCOPES || "user.info.basic,video.upload,video.publish");
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("state", state);
    url.searchParams.set("code_challenge", pkce.codeChallenge);
    url.searchParams.set("code_challenge_method", options?.codeChallengeMethod || "S256");
    return url.toString();
  }

  /** Preferred TikTok authorize entry — returns URL + PKCE verifier for the token exchange. */
  beginAuthorization(state: string, redirectUri: string): { url: string; codeVerifier: string } {
    const { codeVerifier, codeChallenge } = createTikTokPkcePair();
    const url = this.getAuthorizationUrl(state, redirectUri, {
      codeChallenge,
      codeChallengeMethod: "S256",
    });
    return { url, codeVerifier };
  }

  async exchangeCode(
    code: string,
    redirectUri: string,
    options?: OAuthExchangeOptions
  ): Promise<OAuthTokens> {
    if (!this.isConfigured()) {
      throw new Error(`TikTok OAuth not configured. ${this.getActivationHints().join("; ")}`);
    }
    return withRetryAndTimeout(
      async (signal) => {
        const body = new URLSearchParams({
          client_key: this.clientKey,
          client_secret: this.clientSecret,
          code,
          grant_type: "authorization_code",
          redirect_uri: redirectUri,
        });
        if (options?.codeVerifier) {
          body.set("code_verifier", options.codeVerifier);
        }
        const response = await fetch(`${this.apiBase}/v2/oauth/token/`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body,
          signal,
        });
        if (!response.ok) {
          throw new Error(`TikTok token exchange failed: ${response.status} ${await response.text()}`);
        }
        const data = (await response.json()) as {
          access_token?: string;
          refresh_token?: string;
          expires_in?: number;
          scope?: string;
          token_type?: string;
        };
        if (!data.access_token) throw new Error("TikTok token exchange missing access_token");
        return {
          accessToken: data.access_token,
          refreshToken: data.refresh_token,
          expiresAt: expiresAtFromExpiresIn(data.expires_in),
          scope: data.scope,
          tokenType: data.token_type,
          raw: data as Record<string, unknown>,
        };
      },
      { label: "tiktok:token", retries: 2, timeoutMs: 20_000 }
    );
  }

  async refreshToken(refreshToken: string): Promise<OAuthTokens> {
    if (!this.isConfigured()) {
      throw new Error(`TikTok OAuth not configured. ${this.getActivationHints().join("; ")}`);
    }
    const trimmed = refreshToken.trim();
    if (!isUsableSecret(trimmed)) {
      throw new Error("TikTok refresh_token is missing or invalid");
    }
    return withRetryAndTimeout(
      async (signal) => {
        const response = await fetch(`${this.apiBase}/v2/oauth/token/`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_key: this.clientKey,
            client_secret: this.clientSecret,
            grant_type: "refresh_token",
            refresh_token: trimmed,
          }),
          signal,
        });
        if (!response.ok) {
          throw new Error(`TikTok token refresh failed: ${response.status} ${await response.text()}`);
        }
        const data = (await response.json()) as {
          access_token?: string;
          refresh_token?: string;
          expires_in?: number;
          scope?: string;
          token_type?: string;
        };
        if (!data.access_token) throw new Error("TikTok token refresh missing access_token");
        return {
          accessToken: data.access_token,
          refreshToken: data.refresh_token || trimmed,
          expiresAt: expiresAtFromExpiresIn(data.expires_in ?? 7200),
          scope: data.scope,
          tokenType: data.token_type,
          raw: data as Record<string, unknown>,
        };
      },
      { label: "tiktok:refresh", retries: 2, timeoutMs: 20_000 }
    );
  }

  async fetchProfile(tokens: OAuthTokens): Promise<OAuthAccountProfile> {
    return withRetryAndTimeout(
      async (signal) => {
        const response = await fetch(`${this.apiBase}/v2/user/info/?fields=open_id,display_name`, {
          headers: { Authorization: `Bearer ${tokens.accessToken}` },
          signal,
        });
        if (!response.ok) {
          throw new Error(`TikTok profile failed: ${response.status}`);
        }
        const data = (await response.json()) as {
          data?: { user?: { open_id?: string; display_name?: string } };
        };
        const user = data.data?.user;
        if (!user?.open_id) throw new Error("TikTok profile missing open_id");
        return {
          accountId: user.open_id,
          accountName: user.display_name || user.open_id,
        };
      },
      { label: "tiktok:profile", retries: 1, timeoutMs: 15_000 }
    );
  }

  async publish(tokens: OAuthTokens, request: PublishRequest): Promise<PublishResult> {
    if (!this.isConfigured()) {
      return {
        success: false,
        mode: "real",
        activationRequired: true,
        activationHints: this.getActivationHints(),
        error: "TikTok credentials missing",
      };
    }
    try {
      const useFileUpload = Boolean(request.videoPath && fs.existsSync(request.videoPath));
      const privacyLevel = request.privacyLevel || process.env.TIKTOK_PRIVACY_LEVEL || "PUBLIC_TO_EVERYONE";
      logger.info("TikTok publish start", { title: request.title, mode: useFileUpload ? "FILE_UPLOAD" : "PULL_FROM_URL", privacyLevel });

      const result = await withRetryAndTimeout(
        async (signal) => {
          const videoBytes = useFileUpload ? fs.readFileSync(request.videoPath!) : null;
          const sourceInfo = videoBytes
            ? {
                source: "FILE_UPLOAD",
                video_size: videoBytes.byteLength,
                chunk_size: videoBytes.byteLength,
                total_chunk_count: 1,
              }
            : {
                source: "PULL_FROM_URL",
                video_url: request.videoUrl,
              };

          const init = await fetch(`${this.apiBase}/v2/post/publish/video/init/`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
              "Content-Type": "application/json; charset=UTF-8",
            },
            body: JSON.stringify({
              post_info: {
                title: buildTikTokCaption(request.title, request.hashtags, request.description),
                privacy_level: privacyLevel,
                disable_duet: false,
                disable_comment: false,
                disable_stitch: false,
              },
              source_info: sourceInfo,
            }),
            signal,
          });
          if (!init.ok) {
            throw new Error(`TikTok publish init failed: ${init.status} ${await init.text()}`);
          }
          const data = (await init.json()) as {
            data?: { publish_id?: string; upload_url?: string };
            error?: { code?: string; message?: string };
          };
          const publishId = data.data?.publish_id;
          if (!publishId) {
            throw new Error(data.error?.message || "TikTok publish_id missing");
          }

          if (videoBytes) {
            const uploadUrl = data.data?.upload_url;
            if (!uploadUrl) {
              throw new Error("TikTok FILE_UPLOAD init response missing upload_url");
            }
            const total = videoBytes.byteLength;
            const putRes = await fetch(uploadUrl, {
              method: "PUT",
              headers: {
                "Content-Type": "video/mp4",
                "Content-Length": String(total),
                "Content-Range": `bytes 0-${total - 1}/${total}`,
              },
              body: new Uint8Array(videoBytes),
              signal,
            });
            if (!putRes.ok) {
              throw new Error(`TikTok video PUT upload failed: ${putRes.status} ${await putRes.text()}`);
            }
          }
          return publishId;
        },
        { label: "tiktok:publish", retries: 1, timeoutMs: 120_000 }
      );

      return {
        success: true,
        mode: "real",
        platformPostId: result,
        url: `https://www.tiktok.com/`,
      };
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      logger.error("TikTok publish failed", { error });
      return { success: false, mode: "real", error };
    }
  }
}
