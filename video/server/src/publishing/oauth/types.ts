export type SocialPlatform = "tiktok" | "instagram" | "youtube";

/** expires_in seconds → epoch ms; NaN/Infinity → undefined (never Invalid Date). */
export function expiresAtFromExpiresIn(expiresIn: unknown, nowMs = Date.now()): number | undefined {
  const now = typeof nowMs === "number" && Number.isFinite(nowMs) ? nowMs : Date.now();
  const sec =
    typeof expiresIn === "number" && Number.isFinite(expiresIn) && expiresIn > 0
      ? expiresIn
      : Number(expiresIn);
  if (!Number.isFinite(sec) || !(sec > 0)) return undefined;
  const at = now + sec * 1000;
  return Number.isFinite(at) ? at : undefined;
}

export interface OAuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  scope?: string;
  tokenType?: string;
  raw?: Record<string, unknown>;
}

export interface OAuthAccountProfile {
  accountId: string;
  accountName: string;
}

export interface PublishRequest {
  videoUrl: string;
  /** Optional local MP4 path for direct FILE_UPLOAD (used by TikTok Content Posting API). */
  videoPath?: string;
  title: string;
  description?: string;
  hashtags?: string[];
  thumbnailUrl?: string;
  privacyLevel?: "PUBLIC_TO_EVERYONE" | "MUTUAL_FOLLOW_FRIENDS" | "FOLLOWER_OF_CREATOR" | "SELF_ONLY";
}

export interface PublishResult {
  success: boolean;
  platformPostId?: string;
  url?: string;
  error?: string;
  mode: "real" | "mock";
  activationRequired?: boolean;
  activationHints?: string[];
}

export interface OAuthExchangeOptions {
  /** PKCE code_verifier (required by TikTok Login Kit when authorize used code_challenge). */
  codeVerifier?: string;
}

export interface OAuthAuthorizeOptions {
  /** S256 PKCE code_challenge. When omitted, TikTok adapter generates one and returns verifier via beginAuthorization. */
  codeChallenge?: string;
  codeChallengeMethod?: "S256";
}

export interface SocialOAuthAdapter {
  readonly platform: SocialPlatform;
  isConfigured(): boolean;
  getActivationHints(): string[];
  getAuthorizationUrl(state: string, redirectUri: string, options?: OAuthAuthorizeOptions): string;
  exchangeCode(code: string, redirectUri: string, options?: OAuthExchangeOptions): Promise<OAuthTokens>;
  fetchProfile(tokens: OAuthTokens): Promise<OAuthAccountProfile>;
  publish(tokens: OAuthTokens, request: PublishRequest): Promise<PublishResult>;
}
