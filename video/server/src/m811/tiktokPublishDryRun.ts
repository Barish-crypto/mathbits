/**
 * M8.11 — TikTok upload dry-run / safety plan.
 *
 * Builds the exact upload plan (privacy, cover, metadata, file hash/size, readiness)
 * WITHOUT calling TikTok or touching the network. This is for preflight/audit only;
 * real publishing remains an explicit authenticated action.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { analyzeTikTokReadiness } from "./tiktokReadiness.js";
import { resolveTikTokPrivacyLevel, type TikTokPrivacyLevel } from "./tiktokAutoPublisher.js";
import { TikTokOAuthAdapter } from "../publishing/oauth/tiktok.js";

export interface TikTokDryRunParams {
  videoPath: string;
  title: string;
  description?: string;
  hashtags?: string[];
  coverPath?: string;
  privacyLevel?: TikTokPrivacyLevel;
}

export interface TikTokDryRunPlan {
  schemaVersion: "m811.tiktok-dry-run.v1";
  dryRun: true;
  publishCalled: false;
  checkedAt: string;
  ok: boolean;
  video: {
    path: string;
    bytes: number;
    sha256: string;
    durationSec: number | null;
    width: number | null;
    height: number | null;
    fps: number | null;
    freezeEvents: number;
    freezeRatio: number;
    status: string;
    score: number;
  };
  auth: {
    configured: boolean;
    note: string;
  };
  cover: {
    path: string | null;
    exists: boolean;
    note: string;
  };
  privacyLevel: TikTokPrivacyLevel;
  payload: {
    videoUrl: string;
    videoPath: string;
    title: string;
    description?: string;
    hashtags?: string[];
    privacyLevel: TikTokPrivacyLevel;
  };
  checks: string[];
  blockers: string[];
  warnings: string[];
  disclaimer: string;
}

function sha256File(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

export async function buildTikTokDryRunPlan(
  params: TikTokDryRunParams,
): Promise<TikTokDryRunPlan> {
  const checkedAt = new Date().toISOString();
  const privacyLevel = params.privacyLevel ?? resolveTikTokPrivacyLevel();
  const checks: string[] = [];
  const blockers: string[] = [];
  const warnings: string[] = [];

  const exists = fs.existsSync(params.videoPath);
  checks.push(`video_exists=${exists}`);
  if (!exists) blockers.push(`video_not_found:${params.videoPath}`);

  let report = null;
  if (exists) {
    report = await analyzeTikTokReadiness({
      mp4Path: params.videoPath,
      safeZoneCompliant: true,
      voiceUsed: true,
    });
    checks.push(`readiness=${report.status} score=${report.score}`);
    if (report.blockers.length > 0) blockers.push(...report.blockers);
    if (report.status === "NEEDS_REVIEW") {
      blockers.push("readiness_needs_review");
    }
    for (const warning of report.warnings) warnings.push(warning);
  }

  const adapter = new TikTokOAuthAdapter();
  const authConfigured = adapter.isConfigured();
  checks.push(`auth_configured=${authConfigured}`);
  if (!authConfigured) {
    warnings.push("OAuth chưa cấu hình; dry-run vẫn dựng kế hoạch, publish thật sẽ bị chặn.");
  }

  let cover: TikTokDryRunPlan["cover"];
  if (params.coverPath) {
    const coverExists = fs.existsSync(params.coverPath);
    cover = { path: params.coverPath, exists: coverExists, note: coverExists ? "cover available; real publisher applies it" : "cover missing" };
    checks.push(`cover_exists=${coverExists}`);
    if (!coverExists) warnings.push("coverPath không tồn tại; upload sẽ dùng video gốc.");
  } else {
    cover = { path: null, exists: false, note: "no cover; upload will use source video" };
    warnings.push("Không có cover; publisher sẽ không prepend cover still.");
  }

  const bytes = exists ? fs.statSync(params.videoPath).size : 0;
  const sha256 = exists ? sha256File(params.videoPath) : "";
  const plan: TikTokDryRunPlan = {
    schemaVersion: "m811.tiktok-dry-run.v1",
    dryRun: true,
    publishCalled: false,
    checkedAt,
    ok: blockers.length === 0 && exists,
    video: {
      path: params.videoPath,
      bytes,
      sha256,
      durationSec: report?.metrics.durationSec ?? null,
      width: report?.metrics.width ?? null,
      height: report?.metrics.height ?? null,
      fps: report?.metrics.fps ?? null,
      freezeEvents: report?.metrics.freezeEvents ?? 0,
      freezeRatio: report?.metrics.freezeRatio ?? 0,
      status: report?.status ?? "MISSING",
      score: report?.score ?? 0,
    },
    auth: {
      configured: authConfigured,
      note: authConfigured
        ? "OAuth credentials present; dry-run did not call TikTok."
        : "OAuth not configured; dry-run only, real publish would be blocked.",
    },
    cover,
    privacyLevel,
    payload: {
      videoUrl: "",
      videoPath: params.videoPath,
      title: params.title,
      ...(params.description ? { description: params.description } : {}),
      ...(params.hashtags ? { hashtags: params.hashtags } : {}),
      privacyLevel,
    },
    checks,
    blockers,
    warnings,
    disclaimer:
      "Dry-run only. No TikTok API call, no upload, no publish. Real publishing requires explicit auth and user action.",
  };
  return plan;
}