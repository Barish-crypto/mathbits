import { randomUUID } from "node:crypto";
import { getDb } from "../db/index.js";
import { logger } from "../utils/logger.js";
import { encryptSecret, decryptSecret } from "../security/tokenCrypto.js";
import {
  getAllOAuthAdapters,
  getOAuthAdapter,
  getPublishMode,
  type OAuthTokens,
  type PublishResult,
  type SocialPlatform,
} from "./oauth/index.js";

export interface SocialAccount {
  id: string;
  userId: string;
  platform: SocialPlatform;
  accountId?: string;
  accountName?: string;
  status: "disconnected" | "connected" | "error";
  mode?: "real" | "mock";
  activationRequired?: boolean;
  activationHints?: string[];
}

export interface PublishJob {
  id: string;
  videoJobId: string;
  platform: SocialPlatform;
  status: "pending" | "uploading" | "processing" | "published" | "failed";
  progress: number;
  error?: string;
}

/** SQLite/API progress — Infinity survives `x || 0`; clamp 0–100. */
export function normalizePublishProgress(raw: unknown): number {
  return typeof raw === "number" && Number.isFinite(raw)
    ? Math.min(100, Math.max(0, raw))
    : 0;
}

export class Publisher {
  private memoryAccounts = new Map<string, SocialAccount>();
  private memoryJobs = new Map<string, PublishJob>();
  private memoryTokens = new Map<string, OAuthTokens>();

  private db() {
    return getDb(process.env.DATABASE_PATH || "./data/reel_factory.db");
  }

  private mode() {
    return getPublishMode();
  }

  private persistAccount(account: SocialAccount): void {
    this.memoryAccounts.set(account.id, account);
    try {
      this.db()
        .prepare(
          `INSERT INTO social_accounts (id, user_id, platform, account_id, account_name, status, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(id) DO UPDATE SET
             account_id=excluded.account_id,
             account_name=excluded.account_name,
             status=excluded.status,
             updated_at=CURRENT_TIMESTAMP`
        )
        .run(
          account.id,
          account.userId,
          account.platform,
          account.accountId || null,
          account.accountName || null,
          account.status
        );
    } catch (e) {
      logger.warn("Failed to persist social_accounts row", {
        error: e instanceof Error ? e.message : String(e),
        accountId: account.id,
      });
    }
  }

  private persistTokens(accountId: string, tokens: OAuthTokens): void {
    this.memoryTokens.set(accountId, tokens);
    try {
      const id = randomUUID();
      const accessEnc = encryptSecret(tokens.accessToken);
      const refreshEnc = tokens.refreshToken ? encryptSecret(tokens.refreshToken) : null;
      const expiresAt =
        typeof tokens.expiresAt === "number" && Number.isFinite(tokens.expiresAt) ? new Date(tokens.expiresAt).toISOString() : null;

      // Replace existing credentials for this account
      this.db().prepare("DELETE FROM oauth_credentials WHERE social_account_id = ?").run(accountId);
      this.db()
        .prepare(
          `INSERT INTO oauth_credentials
           (id, social_account_id, access_token_encrypted, refresh_token_encrypted, expires_at, scopes)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(id, accountId, accessEnc, refreshEnc, expiresAt, null);
    } catch (e) {
      logger.warn("Failed to persist oauth_credentials (tokens kept in memory)", {
        error: e instanceof Error ? e.message : String(e),
        accountId,
      });
    }
  }

  private loadToken(accountId: string): OAuthTokens | undefined {
    const mem = this.memoryTokens.get(accountId);
    if (mem) return mem;
    try {
      const row = this.db()
        .prepare("SELECT * FROM oauth_credentials WHERE social_account_id = ? ORDER BY created_at DESC LIMIT 1")
        .get(accountId) as
        | {
            access_token_encrypted?: string;
            refresh_token_encrypted?: string;
            expires_at?: string;
            scopes?: string;
          }
        | undefined;
      if (!row?.access_token_encrypted) return undefined;
      const tokens: OAuthTokens = {
        accessToken: decryptSecret(row.access_token_encrypted),
        refreshToken: row.refresh_token_encrypted
          ? decryptSecret(row.refresh_token_encrypted)
          : undefined,
        expiresAt: (() => {
          if (!row.expires_at) return undefined;
          const ms = Date.parse(row.expires_at);
          return Number.isFinite(ms) ? ms : undefined;
        })(),
      };
      this.memoryTokens.set(accountId, tokens);
      return tokens;
    } catch (e) {
      logger.warn("Failed to load oauth token from DB", {
        error: e instanceof Error ? e.message : String(e),
        accountId,
      });
      return undefined;
    }
  }

  private persistPublishJob(job: PublishJob): void {
    const progress = normalizePublishProgress(job.progress);
    const safe = { ...job, progress };
    this.memoryJobs.set(job.id, safe);
    try {
      this.db()
        .prepare(
          `INSERT INTO publishing_jobs (id, video_job_id, platform, status, progress, error, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(id) DO UPDATE SET
             status=excluded.status,
             progress=excluded.progress,
             error=excluded.error,
             updated_at=CURRENT_TIMESTAMP`
        )
        .run(safe.id, safe.videoJobId, safe.platform, safe.status, safe.progress, safe.error || null);
    } catch (e) {
      logger.warn("Failed to persist publishing_jobs row", {
        error: e instanceof Error ? e.message : String(e),
        jobId: job.id,
      });
    }
  }

  private seedAccount(adapterPlatform: SocialPlatform, index: number): SocialAccount {
    const adapter = getOAuthAdapter(adapterPlatform);
    const configured = adapter.isConfigured();
    const mode = this.mode();
    if (mode === "mock") {
      return {
        id: String(index + 1),
        userId: "user-1",
        platform: adapterPlatform,
        accountId: `mock-${adapterPlatform}-account`,
        accountName: `Mock ${adapterPlatform} Account`,
        status: "connected",
        mode: "mock",
      };
    }
    return {
      id: String(index + 1),
      userId: "user-1",
      platform: adapterPlatform,
      status: "disconnected",
      mode: "real",
      activationRequired: !configured,
      activationHints: configured ? undefined : adapter.getActivationHints(),
    };
  }

  async listSocialAccounts(userId?: string, asAdmin = false): Promise<SocialAccount[]> {
    const byPlatform = new Map<SocialPlatform, SocialAccount>();

    try {
      const rows = (
        userId && !asAdmin
          ? this.db()
              .prepare("SELECT * FROM social_accounts WHERE user_id = ? ORDER BY updated_at DESC")
              .all(userId)
          : this.db().prepare("SELECT * FROM social_accounts ORDER BY updated_at DESC").all()
      ) as Array<{
        id: string;
        user_id: string;
        platform: SocialPlatform;
        account_id?: string;
        account_name?: string;
        status: SocialAccount["status"];
      }>;
      for (const r of rows) {
        if (!byPlatform.has(r.platform)) {
          byPlatform.set(r.platform, {
            id: r.id,
            userId: r.user_id,
            platform: r.platform,
            accountId: r.account_id,
            accountName: r.account_name,
            status: r.status,
            mode: this.mode(),
          });
        }
      }
    } catch {
      // fall through
    }

    for (const [id, account] of this.memoryAccounts) {
      if (userId && !asAdmin && account.userId !== userId) continue;
      if (!byPlatform.has(account.platform)) {
        byPlatform.set(account.platform, account);
      }
      void id;
    }

    return getAllOAuthAdapters().map((adapter, index) => {
      return byPlatform.get(adapter.platform) || this.seedAccount(adapter.platform, index);
    });
  }

  getAuthorizationUrl(platform: SocialPlatform, state: string, redirectUri: string): string {
    if (this.mode() === "mock") {
      return `mock://oauth/${platform}?state=${encodeURIComponent(state)}&redirect_uri=${encodeURIComponent(redirectUri)}`;
    }
    return getOAuthAdapter(platform).getAuthorizationUrl(state, redirectUri);
  }

  async connectAccount(
    platform: SocialPlatform,
    authorizationCode: string,
    redirectUri = process.env.OAUTH_REDIRECT_URI || "http://127.0.0.1:3000/oauth/callback",
    userId = "user-1"
  ): Promise<SocialAccount> {
    if (this.mode() === "mock") {
      const account: SocialAccount = {
        id: randomUUID(),
        userId,
        platform,
        accountId: `mock-${platform}-${Date.now()}`,
        accountName: `${platform} Mock Account`,
        status: "connected",
        mode: "mock",
      };
      this.persistAccount(account);
      this.persistTokens(account.id, { accessToken: `mock-token-${platform}` });
      return account;
    }

    const adapter = getOAuthAdapter(platform);
    if (!adapter.isConfigured()) {
      const account: SocialAccount = {
        id: randomUUID(),
        userId,
        platform,
        status: "error",
        mode: "real",
        activationRequired: true,
        activationHints: adapter.getActivationHints(),
      };
      this.persistAccount(account);
      logger.warn("OAuth connect blocked — credentials missing", {
        platform,
        hints: adapter.getActivationHints(),
      });
      return account;
    }

    const tokens = await adapter.exchangeCode(authorizationCode, redirectUri);
    const profile = await adapter.fetchProfile(tokens);
    const account: SocialAccount = {
      id: randomUUID(),
      userId,
      platform,
      accountId: profile.accountId,
      accountName: profile.accountName,
      status: "connected",
      mode: "real",
    };
    this.persistAccount(account);
    this.persistTokens(account.id, tokens);
    // M8.11 auto-publish reads file store (not only DB) — keep them in sync for TikTok
    if (platform === "tiktok") {
      try {
        const { saveTikTokTokens, resolveTikTokTokenStorePath } = await import(
          "../m811/tiktokAutoPublisher.js"
        );
        const storePath = resolveTikTokTokenStorePath();
        saveTikTokTokens(storePath, {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          expiresAt: tokens.expiresAt,
        });
        logger.info("Synced TikTok tokens to M811 file store", { storePath });
      } catch (e) {
        logger.warn("Failed to sync TikTok tokens to M811 file store", {
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }
    logger.info("OAuth account connected", { platform, accountId: profile.accountId });
    return account;
  }

  async handleOAuthCallback(query: {
    code?: string;
    state?: string;
    error?: string;
    platform?: string;
  }): Promise<{ ok: boolean; account?: SocialAccount; error?: string }> {
    if (query.error) {
      return { ok: false, error: query.error };
    }
    if (!query.code) {
      return { ok: false, error: "Missing authorization code" };
    }

    let platform = (query.platform || "") as SocialPlatform;
    // state format: platform:nonce or just platform
    if (!platform && query.state) {
      const maybe = query.state.split(":")[0];
      if (maybe === "tiktok" || maybe === "instagram" || maybe === "youtube") {
        platform = maybe;
      }
    }
    if (!platform) {
      return { ok: false, error: "Missing platform (pass platform query or state=platform:...)" };
    }

    const redirectUri = process.env.OAUTH_REDIRECT_URI || "http://127.0.0.1:3000/oauth/callback";
    const account = await this.connectAccount(platform, query.code, redirectUri);
    return { ok: account.status === "connected", account };
  }

  async disconnectAccount(accountId: string): Promise<boolean> {
    this.memoryTokens.delete(accountId);
    try {
      this.db().prepare("DELETE FROM oauth_credentials WHERE social_account_id = ?").run(accountId);
      this.db()
        .prepare(
          "UPDATE social_accounts SET status = 'disconnected', account_id = NULL, account_name = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
        )
        .run(accountId);
    } catch (e) {
      logger.warn("disconnectAccount DB update failed", {
        error: e instanceof Error ? e.message : String(e),
      });
    }
    const existing = this.memoryAccounts.get(accountId);
    if (existing) {
      this.memoryAccounts.set(accountId, {
        ...existing,
        status: "disconnected",
        accountId: undefined,
        accountName: undefined,
      });
    }
    return true;
  }

  async createPublishingJob(videoJobId: string, platform: SocialPlatform): Promise<PublishJob> {
    // Enforce FK: parent video_jobs row must exist before INSERT (avoids orphan warn + memory-only path)
    const parent = this.db()
      .prepare("SELECT id FROM video_jobs WHERE id = ?")
      .get(videoJobId) as { id: string } | undefined;
    if (!parent) {
      throw new Error(`video_job not found: ${videoJobId}`);
    }
    const job: PublishJob = {
      id: randomUUID(),
      videoJobId,
      platform,
      status: "pending",
      progress: 0,
    };
    this.persistPublishJob(job);
    return job;
  }

  async updatePublishingJob(
    jobId: string,
    status: PublishJob["status"],
    progress: number,
    error?: string
  ): Promise<void> {
    const pct = normalizePublishProgress(progress);
    const job = this.memoryJobs.get(jobId) || {
      id: jobId,
      videoJobId: "unknown",
      platform: "tiktok" as SocialPlatform,
      status,
      progress: pct,
      error,
    };
    const next = { ...job, status, progress: pct, error };
    this.persistPublishJob(next);
  }

  /**
   * Record a publishing job as dry-run — never calls platform adapters / TikTok.
   * Used by PublisherAgent and /api/publish under free_only or explicit dryRun.
   */
  async dryRunPublish(
    videoJobId: string,
    platform: SocialPlatform,
    reason = "dry_run — no TikTok/social publish"
  ): Promise<{
    jobId: string;
    success: false;
    dryRun: true;
    mode: "real" | "mock";
    error: string;
    activation: ReturnType<Publisher["getActivationReport"]>;
  }> {
    const job = await this.createPublishingJob(videoJobId, platform);
    await this.updatePublishingJob(job.id, "failed", 100, reason);
    const activation = this.getActivationReport();
    logger.info("Publisher dry-run (no social post)", {
      jobId: job.id,
      videoJobId,
      platform,
      reason,
    });
    return {
      jobId: job.id,
      success: false,
      dryRun: true,
      mode: this.mode(),
      error: reason,
      activation,
    };
  }

  async publishVideo(
    job: PublishJob,
    metadata?: { title: string; description: string; hashtags: string[]; videoUrl?: string },
    accountId?: string
  ): Promise<PublishResult & { success: boolean; platformPostId?: string; url?: string; error?: string }> {
    await this.updatePublishingJob(job.id, "uploading", 10);

    if (this.mode() === "mock") {
      await new Promise((r) => setTimeout(r, 50));
      await this.updatePublishingJob(job.id, "published", 100);
      logger.warn("Publisher mock publish (PUBLISH_PROVIDER=mock)", { platform: job.platform, jobId: job.id });
      return {
        success: true,
        mode: "mock",
        platformPostId: `mock-${job.platform}-${Date.now()}`,
        url: `https://${job.platform}.com/mock/${Date.now()}`,
      };
    }

    const adapter = getOAuthAdapter(job.platform);
    if (!adapter.isConfigured()) {
      const hints = adapter.getActivationHints();
      await this.updatePublishingJob(job.id, "failed", 100, "credentials missing");
      logger.warn("Publish blocked — platform not configured", { platform: job.platform, hints });
      return {
        success: false,
        mode: "real",
        activationRequired: true,
        activationHints: hints,
        error: `${job.platform} OAuth credentials missing. Activation required.`,
      };
    }

    let tokenEntry = accountId ? this.loadToken(accountId) : undefined;
    if (!tokenEntry) {
      // Find any connected account for platform
      const accounts = await this.listSocialAccounts();
      const match = accounts.find((a) => a.platform === job.platform && a.status === "connected");
      if (match) tokenEntry = this.loadToken(match.id);
    }

    if (!tokenEntry?.accessToken) {
      const error = `No OAuth access token for ${job.platform}. Complete OAuth connect first.`;
      await this.updatePublishingJob(job.id, "failed", 100, error);
      return {
        success: false,
        mode: "real",
        activationRequired: true,
        activationHints: [
          ...adapter.getActivationHints(),
          "Complete /oauth/authorize + /oauth/callback and persist tokens",
        ],
        error,
      };
    }

    await this.updatePublishingJob(job.id, "processing", 50);
    const result = await adapter.publish(tokenEntry, {
      videoUrl: metadata?.videoUrl || `file://outputs/${job.videoJobId}/final.mp4`,
      title: metadata?.title || "Untitled",
      description: metadata?.description || "",
      hashtags: metadata?.hashtags || [],
    });

    if (result.success) {
      await this.updatePublishingJob(job.id, "published", 100);
    } else {
      await this.updatePublishingJob(job.id, "failed", 100, result.error);
    }
    return result;
  }

  getActivationReport(): Array<{
    platform: SocialPlatform;
    configured: boolean;
    mode: "real" | "mock";
    activationHints: string[];
  }> {
    const mode = this.mode();
    return getAllOAuthAdapters().map((adapter) => ({
      platform: adapter.platform,
      configured: adapter.isConfigured(),
      mode,
      activationHints: adapter.isConfigured() ? [] : adapter.getActivationHints(),
    }));
  }
}
