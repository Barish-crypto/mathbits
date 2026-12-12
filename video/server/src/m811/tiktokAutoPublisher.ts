/**
 * M8.11 TikTok Auto-Publisher (Official Content Posting API — FILE_UPLOAD).
 *
 * Opt-in via M811_TIKTOK_AUTO_PUBLISH=1.
 * Reads OAuth tokens from TIKTOK_ACCESS_TOKEN, gitignored server/data/.tiktok_tokens.json,
 * or legacy server/data/.tiktok_access_token. Automatically refreshes expiring tokens when
 * refreshToken is present.
 * Defaults privacy_level to PUBLIC_TO_EVERYONE (override with TIKTOK_PRIVACY_LEVEL=SELF_ONLY before app audit).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isUsableSecret } from "../providers/providerUtils.js";
import { TikTokOAuthAdapter } from "../publishing/oauth/tiktok.js";
import { buildTikTokUploadVideo } from "./tiktokCoverUpload.js";

export type TikTokPrivacyLevel =
  | "PUBLIC_TO_EVERYONE"
  | "MUTUAL_FOLLOW_FRIENDS"
  | "FOLLOWER_OF_CREATOR"
  | "SELF_ONLY";

export interface TikTokStoredTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
}

export interface LoadedTikTokTokens {
  tokens: TikTokStoredTokens;
  source: "env" | "json_store" | "legacy_file";
  storePath?: string;
}

/** Refresh access token this far before expiresAt (TikTok access ≈ 2h). */
export const TIKTOK_TOKEN_REFRESH_BUFFER_MS = 30 * 60 * 1000;

export interface M811TikTokAutoPublishResult {
  enabled: boolean;
  attempted: boolean;
  published: boolean;
  privacyLevel: TikTokPrivacyLevel;
  publishId?: string;
  url?: string;
  error?: string;
  activationHints?: string[];
  coverApplied?: boolean;
  uploadVideoPath?: string;
  tokenRefreshed?: boolean;
  checkedAt: string;
}

function loadTikTokDotEnvOnce(): void {
  // Never leak local developer .env into automated unit tests
  if (process.env.NODE_TEST_CONTEXT || process.env.M811_SKIP_DOTENV === "1" || process.execArgv.includes("--test") || process.argv.includes("--test")) return;
  const candidates = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "server", ".env"),
  ];
  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
      for (const line of lines) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (!m) continue;
        const key = m[1]!;
        if (!key.startsWith("TIKTOK_") && !key.startsWith("M811_TIKTOK_")) continue;
        if (process.env[key] === undefined) {
          process.env[key] = m[2]!.replace(/^["']|["']$/g, "").trim();
        }
      }
      return;
    } catch {
      // ignore unreadable .env
    }
  }
}

export function isTikTokAutoPublishEnabled(): boolean {
  loadTikTokDotEnvOnce();
  const flag = (process.env.M811_TIKTOK_AUTO_PUBLISH || "").trim().toLowerCase();
  return flag === "1" || flag === "true" || flag === "on";
}

export function resolveTikTokTokenStorePath(overridePath?: string): string {
  if (overridePath?.trim()) return path.resolve(overridePath.trim());
  if (process.env.TIKTOK_TOKENS_JSON_FILE?.trim()) {
    return path.resolve(process.env.TIKTOK_TOKENS_JSON_FILE.trim());
  }
  const cwdData = path.resolve(process.cwd(), "data", ".tiktok_tokens.json");
  const cwdServerData = path.resolve(process.cwd(), "server", "data", ".tiktok_tokens.json");
  if (fs.existsSync(cwdData)) return cwdData;
  if (fs.existsSync(cwdServerData)) return cwdServerData;
  if (fs.existsSync(path.resolve(process.cwd(), "server", "data"))) return cwdServerData;
  return cwdData;
}

function readJsonTokenStore(filePath: string): TikTokStoredTokens | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as Partial<TikTokStoredTokens>;
    if (!parsed || typeof parsed !== "object") return null;
    const accessToken = typeof parsed.accessToken === "string" ? parsed.accessToken.trim() : "";
    const refreshToken =
      typeof parsed.refreshToken === "string" && isUsableSecret(parsed.refreshToken.trim())
        ? parsed.refreshToken.trim()
        : undefined;
    const expiresAt =
      typeof parsed.expiresAt === "number" && Number.isFinite(parsed.expiresAt)
        ? parsed.expiresAt
        : undefined;
    if (!isUsableSecret(accessToken) && !refreshToken) return null;
    return { accessToken, refreshToken, expiresAt };
  } catch {
    return null;
  }
}

export function saveTikTokTokens(filePath: string, tokens: TikTokStoredTokens): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const payload: TikTokStoredTokens = {
    accessToken: tokens.accessToken,
    ...(tokens.refreshToken ? { refreshToken: tokens.refreshToken } : {}),
    ...(typeof tokens.expiresAt === "number" && Number.isFinite(tokens.expiresAt)
      ? { expiresAt: tokens.expiresAt }
      : {}),
  };
  const tmp = `${filePath}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), "utf8");
  fs.renameSync(tmp, filePath);
}

export function isTikTokTokenExpiringSoon(
  expiresAt?: number,
  nowMs = Date.now(),
  bufferMs = TIKTOK_TOKEN_REFRESH_BUFFER_MS
): boolean {
  // Missing expiresAt → treat as unknown/stale so we refresh whenever refreshToken exists
  if (typeof expiresAt !== "number" || !Number.isFinite(expiresAt)) return true;
  return expiresAt - nowMs <= bufferMs;
}

export function shouldRefreshTikTokTokens(
  tokens: TikTokStoredTokens,
  opts?: { force?: boolean; nowMs?: number; bufferMs?: number }
): boolean {
  if (opts?.force) return Boolean(tokens.refreshToken && isUsableSecret(tokens.refreshToken));
  if (!tokens.refreshToken || !isUsableSecret(tokens.refreshToken)) return false;
  if (!isUsableSecret(tokens.accessToken)) return true;
  return isTikTokTokenExpiringSoon(tokens.expiresAt, opts?.nowMs, opts?.bufferMs);
}

export interface EnsureFreshTikTokTokensResult {
  ok: boolean;
  tokens?: TikTokStoredTokens;
  refreshed: boolean;
  storePath?: string;
  source?: LoadedTikTokTokens["source"];
  error?: string;
}

/**
 * Load store → refresh via OAuth refresh_token when access is missing/expiring/forced → persist JSON.
 * Call before publish (and optionally on server boot).
 */
export async function ensureFreshTikTokTokens(params?: {
  tokenStorePath?: string;
  adapter?: TikTokOAuthAdapter;
  force?: boolean;
}): Promise<EnsureFreshTikTokTokensResult> {
  loadTikTokDotEnvOnce();
  const adapter = params?.adapter ?? new TikTokOAuthAdapter();
  const loaded = loadTikTokTokens(params?.tokenStorePath);
  if (!loaded) {
    return {
      ok: false,
      refreshed: false,
      error:
        "Thiếu server/data/.tiktok_tokens.json (cần accessToken + refreshToken). Chạy: npx tsx src/m811/tiktokOauthCli.ts",
    };
  }
  if (!adapter.isConfigured()) {
    return {
      ok: false,
      refreshed: false,
      source: loaded.source,
      storePath: loaded.storePath,
      error: "TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET chưa được cấu hình",
    };
  }

  let tokens: TikTokStoredTokens = { ...loaded.tokens };
  let refreshed = false;
  const persistPath =
    loaded.source === "json_store" && loaded.storePath
      ? loaded.storePath
      : resolveTikTokTokenStorePath(params?.tokenStorePath);

  if (shouldRefreshTikTokTokens(tokens, { force: params?.force })) {
    if (!tokens.refreshToken || !isUsableSecret(tokens.refreshToken)) {
      return {
        ok: isUsableSecret(tokens.accessToken),
        tokens,
        refreshed: false,
        source: loaded.source,
        storePath: loaded.storePath,
        error: isUsableSecret(tokens.accessToken)
          ? undefined
          : "Access token invalid and no refreshToken — re-run tiktokOauthCli.ts",
      };
    }
    try {
      const next = await adapter.refreshToken(tokens.refreshToken);
      tokens = {
        accessToken: next.accessToken,
        refreshToken: next.refreshToken ?? tokens.refreshToken,
        expiresAt: next.expiresAt,
      };
      saveTikTokTokens(persistPath, tokens);
      refreshed = true;
    } catch (err) {
      return {
        ok: false,
        refreshed: false,
        source: loaded.source,
        storePath: persistPath,
        error: `TikTok token refresh failed: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  if (!isUsableSecret(tokens.accessToken)) {
    return {
      ok: false,
      refreshed,
      source: loaded.source,
      storePath: persistPath,
      error: "Thiếu accessToken hợp lệ sau ensureFreshTikTokTokens",
    };
  }

  return {
    ok: true,
    tokens,
    refreshed,
    source: loaded.source,
    storePath: persistPath,
  };
}

/** TikTok Content Posting API rejected the bearer token (expired / revoked / missing). */
export function isTikTokAccessTokenInvalidError(error?: string | null): boolean {
  if (!error) return false;
  const e = error.toLowerCase();
  return (
    e.includes("access_token_invalid") ||
    (e.includes("publish init failed: 401") && e.includes("access token"))
  );
}

export const TIKTOK_REAUTH_HINTS = [
  "OAuth lại TikTok Login Kit (scopes video.upload + video.publish)",
  "Lưu JSON vào server/data/.tiktok_tokens.json: { accessToken, refreshToken, expiresAt }",
  "Xóa hoặc bỏ qua server/data/.tiktok_access_token (legacy, không refresh được)",
  "Giữ TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET khớp app đã authorize",
] as const;

function readLegacyTokenFile(filePath: string): LoadedTikTokTokens | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf8").trim();
    if (!isUsableSecret(raw)) return null;
    return { tokens: { accessToken: raw }, source: "legacy_file", storePath: filePath };
  } catch {
    return null;
  }
}

export function loadTikTokTokens(overrideStorePath?: string): LoadedTikTokTokens | null {
  if (overrideStorePath?.trim()) {
    const resolved = path.resolve(overrideStorePath.trim());
    const fromOverride = readJsonTokenStore(resolved);
    if (fromOverride) {
      return { tokens: fromOverride, source: "json_store", storePath: resolved };
    }
    // Explicit override miss: allow only TIKTOK_TOKEN_FILE legacy (do not read global json store — isolates tests)
    const legacyOnly = (process.env.TIKTOK_TOKEN_FILE || "").trim();
    if (legacyOnly) return readLegacyTokenFile(path.resolve(legacyOnly));
    return null;
  }

  const fromEnv = (process.env.TIKTOK_ACCESS_TOKEN || "").trim();
  if (isUsableSecret(fromEnv)) {
    return { tokens: { accessToken: fromEnv }, source: "env" };
  }

  const jsonCandidates = [
    process.env.TIKTOK_TOKENS_JSON_FILE,
    path.resolve(process.cwd(), "data", ".tiktok_tokens.json"),
    path.resolve(process.cwd(), "server", "data", ".tiktok_tokens.json"),
  ].filter((p): p is string => Boolean(p && p.trim()));

  for (const filePath of jsonCandidates) {
    const resolved = path.resolve(filePath);
    const parsed = readJsonTokenStore(resolved);
    if (parsed) {
      return { tokens: parsed, source: "json_store", storePath: resolved };
    }
  }

  const legacyCandidates = [
    process.env.TIKTOK_TOKEN_FILE,
    path.resolve(process.cwd(), "data", ".tiktok_access_token"),
    path.resolve(process.cwd(), "server", "data", ".tiktok_access_token"),
  ].filter((p): p is string => Boolean(p));

  for (const filePath of legacyCandidates) {
    const loaded = readLegacyTokenFile(path.resolve(filePath));
    if (loaded) return loaded;
  }
  return null;
}

export function getTikTokAccessToken(): string | null {
  const loaded = loadTikTokTokens();
  return loaded && isUsableSecret(loaded.tokens.accessToken) ? loaded.tokens.accessToken : null;
}

export function resolveTikTokPrivacyLevel(): TikTokPrivacyLevel {
  const raw = (process.env.TIKTOK_PRIVACY_LEVEL || "PUBLIC_TO_EVERYONE").trim().toUpperCase();
  if (
    raw === "PUBLIC_TO_EVERYONE" ||
    raw === "MUTUAL_FOLLOW_FRIENDS" ||
    raw === "FOLLOWER_OF_CREATOR" ||
    raw === "SELF_ONLY"
  ) {
    return raw;
  }
  return "PUBLIC_TO_EVERYONE";
}

export async function autoPublishToTikTok(params: {
  videoPath: string;
  title: string;
  description?: string;
  hashtags?: string[];
  coverPath?: string;
  adapter?: TikTokOAuthAdapter;
  grokVisionQa?: { highCount: number } | null;
  tokenStorePath?: string;
}): Promise<M811TikTokAutoPublishResult> {
  const checkedAt = new Date().toISOString();
  const privacyLevel = resolveTikTokPrivacyLevel();

  if (!isTikTokAutoPublishEnabled()) {
    return {
      enabled: false,
      attempted: false,
      published: false,
      privacyLevel,
      checkedAt,
    };
  }

  if (params.grokVisionQa && params.grokVisionQa.highCount > 0) {
    return {
      enabled: true,
      attempted: false,
      published: false,
      privacyLevel,
      error: "Skipped due to High Grok Vision QA findings",
      checkedAt,
    };
  }

  const adapter = params.adapter ?? new TikTokOAuthAdapter();
  const ensured = await ensureFreshTikTokTokens({
    tokenStorePath: params.tokenStorePath,
    adapter,
  });

  if (!adapter.isConfigured() || !ensured.ok || !ensured.tokens) {
    return {
      enabled: true,
      attempted: false,
      published: false,
      privacyLevel,
      tokenRefreshed: ensured.refreshed,
      error: !adapter.isConfigured()
        ? "TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET chưa được cấu hình"
        : ensured.error ||
          "Thiếu TIKTOK_ACCESS_TOKEN (hoặc file server/data/.tiktok_tokens.json / server/data/.tiktok_access_token)",
      activationHints: adapter.getActivationHints(),
      checkedAt,
    };
  }

  if (!params.videoPath || !fs.existsSync(params.videoPath)) {
    return {
      enabled: true,
      attempted: false,
      published: false,
      privacyLevel,
      tokenRefreshed: ensured.refreshed,
      error: `Không tìm thấy file video: ${params.videoPath}`,
      checkedAt,
    };
  }

  let activeTokens: TikTokStoredTokens = { ...ensured.tokens };
  let tokenRefreshed = ensured.refreshed;
  const loadedSource = ensured.source;
  const persistPath =
    ensured.storePath || resolveTikTokTokenStorePath(params.tokenStorePath);

  let uploadVideoPath = params.videoPath;
  let coverApplied = false;
  if (params.coverPath) {
    if (fs.existsSync(params.coverPath)) {
      uploadVideoPath = path.join(path.dirname(params.videoPath), "tiktok_upload.mp4");
      try {
        await buildTikTokUploadVideo({
          coverPng: params.coverPath,
          videoMp4: params.videoPath,
          outPath: uploadVideoPath,
        });
        coverApplied = true;
      } catch (err) {
        return {
          enabled: true,
          attempted: false,
          published: false,
          privacyLevel,
          coverApplied: false,
          uploadVideoPath: params.videoPath,
          tokenRefreshed,
          error: `Không thể tạo tiktok_upload.mp4: ${err instanceof Error ? err.message : String(err)}`,
          checkedAt,
        };
      }
    } else {
      console.warn(
        `[M811 TikTok] coverPath không tồn tại (${params.coverPath}); upload experience.mp4 gốc.`
      );
    }
  }

  const publishWith = (tokens: TikTokStoredTokens) =>
    adapter.publish(
      {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresAt: tokens.expiresAt,
      },
      {
        videoUrl: "",
        videoPath: uploadVideoPath,
        title: params.title,
        description: params.description,
        hashtags: params.hashtags,
        privacyLevel,
      }
    );

  let res = await publishWith(activeTokens);

  // Access tokens can die before expiresAt (revoke / app reset). Always retry once via refresh.
  if (
    !res.success &&
    isTikTokAccessTokenInvalidError(res.error) &&
    activeTokens.refreshToken &&
    isUsableSecret(activeTokens.refreshToken)
  ) {
    try {
      const refreshed = await adapter.refreshToken(activeTokens.refreshToken);
      activeTokens = {
        accessToken: refreshed.accessToken,
        refreshToken: refreshed.refreshToken ?? activeTokens.refreshToken,
        expiresAt: refreshed.expiresAt,
      };
      saveTikTokTokens(persistPath, activeTokens);
      tokenRefreshed = true;
      res = await publishWith(activeTokens);
    } catch (err) {
      return {
        enabled: true,
        attempted: true,
        published: false,
        privacyLevel,
        coverApplied,
        uploadVideoPath,
        tokenRefreshed: false,
        error: `TikTok access token invalid; refresh failed: ${err instanceof Error ? err.message : String(err)}. Re-OAuth and save server/data/.tiktok_tokens.json (accessToken + refreshToken).`,
        activationHints: adapter.getActivationHints(),
        checkedAt,
      };
    }
  }

  let error = res.error;
  let activationHints = res.activationHints;
  if (!res.success && isTikTokAccessTokenInvalidError(error)) {
    error =
      loadedSource === "legacy_file" || !activeTokens.refreshToken
        ? "TikTok access_token_invalid — token hết hạn/thu hồi và không có refreshToken. Xóa server/data/.tiktok_access_token cũ, OAuth lại, lưu server/data/.tiktok_tokens.json {accessToken, refreshToken, expiresAt}."
        : `${error} — token store có refreshToken nhưng access vẫn invalid; chạy lại OAuth nếu refresh cũng fail.`;
    activationHints = [...TIKTOK_REAUTH_HINTS, ...(activationHints || [])];
  }

  return {
    enabled: true,
    attempted: true,
    published: res.success,
    privacyLevel,
    publishId: res.platformPostId,
    url: res.url,
    error,
    activationHints,
    coverApplied,
    uploadVideoPath,
    tokenRefreshed,
    checkedAt,
  };
}
