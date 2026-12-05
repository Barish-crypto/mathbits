export type SocialPlatform = "tiktok" | "instagram" | "youtube";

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
  title: string;
  description?: string;
  hashtags?: string[];
  thumbnailUrl?: string;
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

export interface SocialOAuthAdapter {
  readonly platform: SocialPlatform;
  isConfigured(): boolean;
  getActivationHints(): string[];
  getAuthorizationUrl(state: string, redirectUri: string): string;
  exchangeCode(code: string, redirectUri: string): Promise<OAuthTokens>;
  fetchProfile(tokens: OAuthTokens): Promise<OAuthAccountProfile>;
  publish(tokens: OAuthTokens, request: PublishRequest): Promise<PublishResult>;
}
