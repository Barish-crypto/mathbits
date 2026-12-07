import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { getDb } from "../db/index.js";
import { VIDEO_JOB_IN_PROGRESS_STATUSES } from "../utils/videoJobStatuses.js";
import {
  abandonStaleFreeJobs,
  decideStatus,
  reconcileStaleFreeJobs,
  STALE_RECONCILE_STATUSES,
} from "./staleJobReconcile.js";

describe("staleJobReconcile", () => {
  let tmp = "";
  let dbPath = "";

  before(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "stale-job-"));
    dbPath = path.join(tmp, "test.db");
  });

  after(() => {
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  it("flips generating_video → qa_failed when final.mp4 + divergence trace exist", () => {
    const db = getDb(dbPath);
    const jobId = `job-free-stale-${Date.now()}`;
    db.prepare(
      `INSERT INTO users (id, email, name, role) VALUES (?, ?, ?, ?)`
    ).run("u1", "u1@test.local", "t", "owner");
    // Force old updated_at via raw SQL after insert
    db.prepare(
      `INSERT INTO video_jobs (id, user_id, topic, status, mode, language, duration_target)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(jobId, "u1", "stale", "generating_video", "faceless", "vi", 30);

    const workDir = path.join(tmp, "outputs", "free", jobId);
    fs.mkdirSync(workDir, { recursive: true });
    // >50KB so decideStatus accepts as real MP4
    fs.writeFileSync(path.join(workDir, "final.mp4"), Buffer.alloc(60_000, 1));
    fs.writeFileSync(
      path.join(workDir, "duration_trace.json"),
      JSON.stringify({
        requestedDurationSec: 30,
        voiceDurationSec: 22,
        ffprobeDurationSec: 21.8,
        firstDivergenceStage: "voice",
      })
    );
    fs.writeFileSync(
      path.join(workDir, "manifest.json"),
      JSON.stringify({ productionSuccess: false })
    );

    // Backdate updated_at
    db.prepare(`UPDATE video_jobs SET updated_at = datetime('now', '-15 minutes') WHERE id = ?`).run(
      jobId
    );

    const r = reconcileStaleFreeJobs(db, { cwd: tmp, maxAgeMs: 5 * 60_000 });
    assert.ok(r.updated >= 1, JSON.stringify(r));
    const row = db.prepare(`SELECT status FROM video_jobs WHERE id = ?`).get(jobId) as {
      status: string;
    };
    assert.equal(row.status, "qa_failed");
  });

  it("includes generating_voice in stale scan set", () => {
    const db = getDb(dbPath);
    const jobId = `job-free-voice-${Date.now()}`;
    db.prepare(
      `INSERT INTO video_jobs (id, user_id, topic, status, mode, language, duration_target)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(jobId, "u1", "voice-stale", "generating_voice", "faceless", "vi", 30);
    const workDir = path.join(tmp, "outputs", "free", jobId);
    fs.mkdirSync(workDir, { recursive: true });
    fs.writeFileSync(path.join(workDir, "final.mp4"), Buffer.alloc(60_000, 1));
    fs.writeFileSync(
      path.join(workDir, "manifest.json"),
      JSON.stringify({ productionSuccess: true })
    );
    db.prepare(`UPDATE video_jobs SET updated_at = datetime('now', '-15 minutes') WHERE id = ?`).run(
      jobId
    );
    const r = reconcileStaleFreeJobs(db, { cwd: tmp, maxAgeMs: 5 * 60_000 });
    assert.ok(
      r.jobs.some((j) => j.id === jobId),
      `expected generating_voice job scanned/updated: ${JSON.stringify(r)}`
    );
    const row = db.prepare(`SELECT status FROM video_jobs WHERE id = ?`).get(jobId) as {
      status: string;
    };
    assert.equal(row.status, "completed");
  });

  it("STALE_RECONCILE_STATUSES stay inside VIDEO_JOB_IN_PROGRESS (drift lock)", () => {
    const inProgress = new Set(VIDEO_JOB_IN_PROGRESS_STATUSES as readonly string[]);
    for (const s of STALE_RECONCILE_STATUSES) {
      assert.ok(inProgress.has(s), `stale status missing from in-progress: ${s}`);
    }
  });

  it("decideStatus prefers unrecovered duration_trace failure over productionSuccess=true", () => {
    const workDir = path.join(tmp, "decide-honesty");
    fs.mkdirSync(workDir, { recursive: true });
    fs.writeFileSync(path.join(workDir, "final.mp4"), Buffer.alloc(60_000, 1));
    fs.writeFileSync(
      path.join(workDir, "manifest.json"),
      JSON.stringify({ productionSuccess: true })
    );
    fs.writeFileSync(
      path.join(workDir, "duration_trace.json"),
      JSON.stringify({
        requestedDurationSec: 30,
        ffprobeDurationSec: 21.8,
        firstDivergenceStage: "voice",
      })
    );
    assert.equal(decideStatus(workDir), "qa_failed");
  });

  it("decideStatus ignores recovered mid-pipeline voice divergence when final MP4 matches request", () => {
    const workDir = path.join(tmp, "decide-recovered-voice");
    fs.mkdirSync(workDir, { recursive: true });
    fs.writeFileSync(path.join(workDir, "final.mp4"), Buffer.alloc(60_000, 1));
    fs.writeFileSync(
      path.join(workDir, "manifest.json"),
      JSON.stringify({ productionSuccess: true })
    );
    fs.writeFileSync(
      path.join(workDir, "duration_trace.json"),
      JSON.stringify({
        requestedDurationSec: 15,
        voiceDurationSec: 25.272,
        ffprobeDurationSec: 15.033,
        firstDivergenceStage: "voice",
        firstDivergenceDetail: "voice=25.272 vs requested=15",
      })
    );
    assert.equal(decideStatus(workDir), "completed");
  });

  it("decideStatus defers fresh MP4 without manifest (in-flight after ffmpeg)", () => {
    const workDir = path.join(tmp, "decide-inflight-mp4");
    fs.mkdirSync(workDir, { recursive: true });
    fs.writeFileSync(path.join(workDir, "final.mp4"), Buffer.alloc(60_000, 1));
    fs.writeFileSync(
      path.join(workDir, "duration_trace.json"),
      JSON.stringify({
        requestedDurationSec: 15,
        ffprobeDurationSec: 15.0,
        firstDivergenceStage: "voice",
      })
    );
    assert.equal(decideStatus(workDir), null);
  });

  it("reconcileStaleFreeJobs tolerates NaN maxAgeMs/limit (fail-closed defaults)", () => {
    const db = getDb(dbPath);
    assert.doesNotThrow(() =>
      reconcileStaleFreeJobs(db, {
        cwd: tmp,
        maxAgeMs: Number.NaN,
        limit: Number.NaN,
      })
    );
  });

  it("decideStatus ignores non-finite duration mismatch without divergence stage", () => {
    const workDir = path.join(tmp, "decide-nan-trace");
    fs.mkdirSync(workDir, { recursive: true });
    fs.writeFileSync(path.join(workDir, "final.mp4"), Buffer.alloc(60_000, 1));
    fs.writeFileSync(
      path.join(workDir, "manifest.json"),
      JSON.stringify({ productionSuccess: true })
    );
    fs.writeFileSync(
      path.join(workDir, "duration_trace.json"),
      JSON.stringify({
        requestedDurationSec: Number.NaN,
        ffprobeDurationSec: Number.NaN,
      })
    );
    assert.equal(decideStatus(workDir), "completed");
  });

  it("abandonStaleFreeJobs marks generating_* → failed when no final.mp4", () => {
    const db = getDb(dbPath);
    const jobId = `job-free-abandon-${Date.now()}`;
    db.prepare(
      `INSERT INTO users (id, email, name, role) VALUES (?, ?, ?, ?)`
    ).run("u-abandon", "abandon@test.local", "t", "owner");
    db.prepare(
      `INSERT INTO video_jobs (id, user_id, topic, status, mode, language, duration_target)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(jobId, "u-abandon", "abandon", "generating_video", "faceless", "vi", 30);
    // Force old updated_at
    db.prepare(`UPDATE video_jobs SET updated_at = datetime('now', '-2 hours') WHERE id = ?`).run(
      jobId
    );

    const result = abandonStaleFreeJobs(db, {
      cwd: tmp,
      maxAgeMs: 60_000,
    });
    assert.ok(result.updated >= 1);
    const row = db.prepare(`SELECT status FROM video_jobs WHERE id = ?`).get(jobId) as {
      status: string;
    };
    assert.equal(row.status, "failed");
  });

  it("abandonStaleFreeJobs skips jobs that already have a sizeable final.mp4", () => {
    const db = getDb(dbPath);
    const jobId = `job-free-abandon-mp4-${Date.now()}`;
    db.prepare(
      `INSERT INTO users (id, email, name, role) VALUES (?, ?, ?, ?)`
    ).run("u-abandon-mp4", "u-abandon-mp4@test.local", "t", "owner");
    db.prepare(
      `INSERT INTO video_jobs (id, user_id, topic, status, mode, language, duration_target)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(jobId, "u-abandon-mp4", "keep", "generating_video", "faceless", "vi", 30);
    db.prepare(`UPDATE video_jobs SET updated_at = datetime('now', '-2 hours') WHERE id = ?`).run(
      jobId
    );
    const workDir = path.join(tmp, "outputs", "free", jobId);
    fs.mkdirSync(workDir, { recursive: true });
    fs.writeFileSync(path.join(workDir, "final.mp4"), Buffer.alloc(60_000, 1));

    const result = abandonStaleFreeJobs(db, { cwd: tmp, maxAgeMs: 60_000 });
    assert.ok(!result.jobs.some((j) => j.id === jobId), JSON.stringify(result));
    const row = db.prepare(`SELECT status FROM video_jobs WHERE id = ?`).get(jobId) as {
      status: string;
    };
    assert.equal(row.status, "generating_video");
  });
});
