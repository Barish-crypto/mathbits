/**
 * M8.11 TikTok Auto-Publisher (Official Content Posting API — FILE_UPLOAD).
 *
 * Opt-in via M811_TIKTOK_AUTO_PUBLISH=1.
 * Reads OAuth access token from TIKTOK_ACCESS_TOKEN or gitignored server/data/.tiktok_access_token.
 * Defaults privacy_level to PUBLIC_TO_EVERYONE (override with TIKTOK_PRIVACY_LEVEL=SELF_ONLY before app audit).
 */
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

export function getTikTokAccessToken(): string | null {
  const fromEnv = (process.env.TIKTOK_ACCESS_TOKEN || "").trim();
  if (isUsableSecret(fromEnv)) return fromEnv;

  const candidates = [
    process.env.TIKTOK_TOKEN_FILE,
    path.resolve(process.cwd(), "data", ".tiktok_access_token"),
    path.resolve(process.cwd(), "server", "data", ".tiktok_access_token"),
  ].filter((p): p is string => Boolean(p));

  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, "utf8").trim();
        if (isUsableSecret(raw)) return raw;
      }
    } catch {
      // ignore unreadable token file
    }
  }
  return null;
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
  const accessToken = getTikTokAccessToken();

  if (!adapter.isConfigured() || !accessToken) {
    return {
      enabled: true,
      attempted: false,
      published: false,
      privacyLevel,
      error: !adapter.isConfigured()
        ? "TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET chưa được cấu hình"
        : "Thiếu TIKTOK_ACCESS_TOKEN (hoặc file server/data/.tiktok_access_token)",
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
      error: `Không tìm thấy file video: ${params.videoPath}`,
      checkedAt,
    };
  }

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

  const res = await adapter.publish(
    { accessToken },
    {
      videoUrl: "",
      videoPath: uploadVideoPath,
      title: params.title,
      description: params.description,
      hashtags: params.hashtags,
      privacyLevel,
    }
  );

  return {
    enabled: true,
    attempted: true,
    published: res.success,
    privacyLevel,
    publishId: res.platformPostId,
    url: res.url,
    error: res.error,
    activationHints: res.activationHints,
    coverApplied,
    uploadVideoPath,
    checkedAt,
  };
}
