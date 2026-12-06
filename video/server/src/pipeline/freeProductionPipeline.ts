import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { getDb } from "../db/index.js";
import { ProviderManager, providerManager } from "../providers/providerManager.js";
import { QuotaStore, quotaStore } from "../providers/quotaStore.js";
import { RenderJobManager } from "../rendering/renderJobManager.js";
import { QualityChecker } from "../rendering/qualityChecker.js";
import { getFFprobeCommand } from "../utils/platform.js";
import { logger } from "../utils/logger.js";
import type { RenderScene } from "../rendering/types.js";
import {
  allocateSceneDurations,
  buildSceneImagePrompt,
  clampTargetDurationSec,
  sceneRoleForIndex,
  wrapCaption,
} from "./sceneTiming.js";

export interface FreeProduceInput {
  topic: string;
  language?: string; // vi | en
  userId?: string;
  styleHint?: string;
  sceneCount?: number;
  /** Target total length (seconds); clamped to 15–30 with TTS. */
  durationTargetSec?: number;
  dbPath?: string;
  /** Prefer Pollinations first for this job (free_only). Default true. */
  preferPollinations?: boolean;
}

export interface FreeProduceResult {
  jobId: string;
  renderJobId: string;
  outputPath: string;
  script: string;
  providersUsed: Record<string, string>;
  qualityScore?: number;
  ffprobe?: Record<string, unknown>;
  voiceDurationSec?: number;
  sceneDurationsSec?: number[];
  spentCents: 0;
  live: true;
}

function splitScriptToScenes(script: string, count: number): string[] {
  const sentences = script
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length === 0) return Array.from({ length: count }, (_, i) => `Scene ${i + 1}`);
  if (sentences.length <= count) {
    while (sentences.length < count) sentences.push(sentences[sentences.length - 1]);
    return sentences.slice(0, count);
  }
  const chunk = Math.ceil(sentences.length / count);
  const scenes: string[] = [];
  for (let i = 0; i < count; i++) {
    scenes.push(sentences.slice(i * chunk, (i + 1) * chunk).join(" "));
  }
  return scenes;
}

function probeAudioDurationSec(mediaPath: string): number {
  try {
    const out = execFileSync(
      getFFprobeCommand(),
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", mediaPath],
      { encoding: "utf8" }
    ).trim();
    const n = parseFloat(out);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function writeSrt(scenes: Array<{ text: string; durationSec: number }>, srtPath: string): void {
  let t = 0;
  const lines: string[] = [];
  const fmt = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.floor((sec % 1) * 1000);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
  };
  scenes.forEach((sc, i) => {
    const start = t;
    const end = t + sc.durationSec;
    lines.push(String(i + 1));
    lines.push(`${fmt(start)} --> ${fmt(end)}`);
    lines.push(wrapCaption(sc.text));
    lines.push("");
    t = end;
  });
  fs.writeFileSync(srtPath, lines.join("\n"), "utf8");
}

export class FreeProductionPipeline {
  private managers: ProviderManager;
  private quotas: QuotaStore;
  private renders = new RenderJobManager();
  private dbPath?: string;

  constructor(dbPath?: string) {
    this.dbPath = dbPath;
    this.managers = dbPath ? new ProviderManager(dbPath) : providerManager;
    this.quotas = dbPath ? new QuotaStore(dbPath) : quotaStore;
  }

  async produce(input: FreeProduceInput): Promise<FreeProduceResult> {
    this.quotas.assertZeroSpend();
    const daily = this.quotas.getDailyOutput();
    if (daily.paused) {
      throw new Error("Daily production paused (quotas exhausted or manual pause)");
    }
    if (daily.produced >= daily.target) {
      this.quotas.setDailyPaused(true);
      throw new Error(`Daily target reached (${daily.produced}/${daily.target})`);
    }

    const language = (input.language || "vi").toLowerCase();
    const userId = input.userId || "free-pipeline";
    const sceneCount = Math.min(Math.max(input.sceneCount || 3, 2), 6);
    const preferPollinations = input.preferPollinations !== false;
    const jobId = `job-free-${Date.now()}`;
    const workDir = path.resolve(process.cwd(), "outputs", "free", jobId);
    fs.mkdirSync(workDir, { recursive: true });

    const db = getDb(this.dbPath || process.env.DATABASE_PATH || "./data/reel_factory.db");
    db.prepare(`INSERT OR IGNORE INTO users (id, email, name, role) VALUES (?, ?, ?, ?)`).run(
      userId,
      `${userId}@local.demo`,
      "Free Pipeline",
      "owner"
    );
    db.prepare(
      `INSERT INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(jobId, userId, input.topic, "scripting", "faceless", language);

    const providersUsed: Record<string, string> = {};

    // 1) Script — structured hook / body / CTA for ~15–30s
    const scriptRes = await this.managers.generateScript(input.topic, language);
    providersUsed.script = scriptRes.provider;
    const sceneTexts = splitScriptToScenes(scriptRes.script, sceneCount);

    db.prepare(`UPDATE video_jobs SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(
      "generating_assets",
      jobId
    );

    // 2) Voice first so scene durations can sync to TTS
    const voicePath = path.join(workDir, "voice.mp3");
    const voice = await this.managers.generateVoice(scriptRes.script, voicePath, language);
    providersUsed.tts = voice.provider;
    const voiceDurationSec = probeAudioDurationSec(voice.localPath);
    const targetDur = clampTargetDurationSec(
      voiceDurationSec || input.durationTargetSec || 20,
      15,
      30
    );
    const sceneDurations = allocateSceneDurations(sceneTexts, targetDur, 3);
    logger.info("TTS↔scene duration sync", {
      jobId,
      voiceDurationSec,
      targetDur,
      sceneDurations,
    });

    // 3) Images per scene — clear hook/visual/CTA prompts; prefer Pollinations
    const sceneAssets: Array<{ text: string; imagePath: string; durationSec: number; role: string }> =
      [];
    for (let i = 0; i < sceneTexts.length; i++) {
      const role = sceneRoleForIndex(i, sceneTexts.length);
      const prompt = buildSceneImagePrompt({
        topic: input.topic,
        sceneText: sceneTexts[i],
        role,
        styleHint: input.styleHint,
        language,
      });
      const imgPath = path.join(workDir, `scene_${i + 1}.png`);
      const img = await this.managers.generateSceneImage(prompt, imgPath, {
        preferPollinations,
      });
      providersUsed[`image_${i + 1}`] = img.provider;
      sceneAssets.push({
        text: sceneTexts[i],
        imagePath: img.localPath,
        durationSec: sceneDurations[i],
        role,
      });
    }

    // 4) Background tone matching total visual duration
    const totalDur = sceneAssets.reduce((a, s) => a + s.durationSec, 0);
    const musicPath = path.join(workDir, "bed.mp3");
    const music = await this.managers.generateBackgroundAudio(musicPath, Math.max(totalDur, targetDur));
    providersUsed.music = music.provider;

    // 5) Subtitles (also used for burn-in via renderer)
    const srtPath = path.join(workDir, "subs.srt");
    writeSrt(sceneAssets, srtPath);

    // 6) Compose via existing render manager (burn-in captions + BGM ducking)
    const outputPath = path.join(workDir, "final.mp4");
    const scenes: RenderScene[] = sceneAssets.map((s, idx) => ({
      sceneNumber: idx + 1,
      type: "image" as const,
      mediaPath: s.imagePath,
      durationSec: s.durationSec,
      transition: idx === 0 ? "none" : "fade",
    }));

    db.prepare(`UPDATE video_jobs SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(
      "generating_video",
      jobId
    );

    const renderJobId = await this.renders.createJob(jobId, {
      width: 1080,
      height: 1920,
      fps: 30,
      scenes,
      audio: {
        voiceoverPath: voice.localPath,
        musicPath: music.localPath,
        musicVolume: 0.14,
        duckUnderVoice: true,
      },
      subtitles: sceneAssets.map((s, i) => ({
        text: wrapCaption(s.text),
        startSec: sceneAssets.slice(0, i).reduce((a, x) => a + x.durationSec, 0),
        endSec: sceneAssets.slice(0, i + 1).reduce((a, x) => a + x.durationSec, 0),
      })),
      outputPath,
    });

    // Wait for render completion
    const deadline = Date.now() + 180_000;
    let status = "queued";
    while (Date.now() < deadline) {
      const row = db
        .prepare(`SELECT status, error, output_url FROM render_jobs WHERE id = ?`)
        .get(renderJobId) as { status: string; error: string | null; output_url: string | null } | undefined;
      status = row?.status || "missing";
      if (status === "completed") break;
      if (status === "failed" || status === "cancelled") {
        throw new Error(`Render failed: ${row?.error || status}`);
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (status !== "completed") throw new Error(`Render timeout status=${status}`);

    if (!fs.existsSync(outputPath)) {
      throw new Error(`Output MP4 missing at ${outputPath}`);
    }

    let qualityScore: number | undefined;
    try {
      const qc = new QualityChecker();
      const report = await qc.check(outputPath);
      qualityScore = report.overallScore;
    } catch (e) {
      logger.warn("Quality check skipped/failed", {
        error: e instanceof Error ? e.message : String(e),
      });
    }

    this.quotas.incrementDailyProduced();
    this.quotas.assertZeroSpend();
    db.prepare(`UPDATE video_jobs SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(
      "completed",
      jobId
    );

    fs.writeFileSync(
      path.join(workDir, "manifest.json"),
      JSON.stringify(
        {
          jobId,
          renderJobId,
          topic: input.topic,
          language,
          script: scriptRes.script,
          providersUsed,
          outputPath,
          qualityScore,
          voiceDurationSec,
          sceneDurationsSec: sceneDurations,
          sceneRoles: sceneAssets.map((s) => s.role),
          spentCents: 0,
          createdAt: new Date().toISOString(),
        },
        null,
        2
      ),
      "utf8"
    );

    logger.info("Free production complete", {
      jobId,
      outputPath,
      providersUsed,
      voiceDurationSec,
      sceneDurations,
      id: randomUUID(),
    });

    return {
      jobId,
      renderJobId,
      outputPath,
      script: scriptRes.script,
      providersUsed,
      qualityScore,
      voiceDurationSec,
      sceneDurationsSec: sceneDurations,
      spentCents: 0,
      live: true,
    };
  }
}

export const freeProductionPipeline = new FreeProductionPipeline();
