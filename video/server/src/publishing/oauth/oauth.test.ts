import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { TikTokOAuthAdapter } from "./tiktok.js";
import { InstagramOAuthAdapter } from "./instagram.js";
import { YouTubeOAuthAdapter } from "./youtube.js";
import { getAllOAuthAdapters, getPublishMode } from "./index.js";
import { expiresAtFromExpiresIn } from "./types.js";
import { Publisher } from "../publisher.js";
import { closeDb, getDb } from "../../db/index.js";

describe("expiresAtFromExpiresIn", () => {
  it("rejects NaN/Infinity expires_in", () => {
    const now = 1_700_000_000_000;
    assert.equal(expiresAtFromExpiresIn(3600, now), now + 3600 * 1000);
    assert.equal(expiresAtFromExpiresIn(Number.NaN, now), undefined);
    assert.equal(expiresAtFromExpiresIn(Number.POSITIVE_INFINITY, now), undefined);
    assert.equal(expiresAtFromExpiresIn(0, now), undefined);
    assert.equal(expiresAtFromExpiresIn(-5, now), undefined);
  });
});

function ensureVideoJob(id: string): void {
  const dbPath = path.resolve("C:/Project/video/server/data/oauth_authz_fk_test.db");
  process.env.DATABASE_PATH = dbPath;
  closeDb();
  const db = getDb(dbPath);
  db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(
    "user-1",
    "demo@example.com",
    "Demo"
  );
  db.prepare(
    "INSERT OR IGNORE INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(id, "user-1", "oauth fk topic", "created", "faceless", "en");
}

function withEnv(vars: Record<string, string | undefined>, fn: () => void | Promise<void>) {
  const previous: Record<string, string | undefined> = {};
  for (const key of Object.keys(vars)) {
    previous[key] = process.env[key];
    const value = vars[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const key of Object.keys(vars)) {
        if (previous[key] === undefined) delete process.env[key];
        else process.env[key] = previous[key];
      }
    });
}

const PLACEHOLDER_ENV = {
  PUBLISH_PROVIDER: "real",
  TIKTOK_CLIENT_KEY: "your_tiktok_client_key",
  TIKTOK_CLIENT_SECRET: "your_tiktok_client_secret",
  INSTAGRAM_APP_ID: "your_instagram_app_id",
  INSTAGRAM_APP_SECRET: "your_instagram_app_secret",
  YOUTUBE_CLIENT_ID: "your_youtube_client_id",
  YOUTUBE_CLIENT_SECRET: "your_youtube_client_secret",
};

describe("OAuth adapters activation", () => {
  it("reports all three adapters", () => {
    const adapters = getAllOAuthAdapters();
    assert.deepEqual(
      adapters.map((a) => a.platform).sort(),
      ["instagram", "tiktok", "youtube"]
    );
  });

  it("tiktok/instagram/youtube are not configured with placeholders", async () => {
    await withEnv(PLACEHOLDER_ENV, () => {
      assert.equal(new TikTokOAuthAdapter().isConfigured(), false);
      assert.equal(new InstagramOAuthAdapter().isConfigured(), false);
      assert.equal(new YouTubeOAuthAdapter().isConfigured(), false);
      assert.ok(new TikTokOAuthAdapter().getActivationHints().length >= 3);
      assert.ok(new InstagramOAuthAdapter().getActivationHints().length >= 3);
      assert.ok(new YouTubeOAuthAdapter().getActivationHints().length >= 3);
    });
  });

  it("getAuthorizationUrl throws when credentials missing", async () => {
    await withEnv(PLACEHOLDER_ENV, () => {
      assert.throws(() => new TikTokOAuthAdapter().getAuthorizationUrl("s", "http://localhost/cb"), /not configured/i);
      assert.throws(() => new InstagramOAuthAdapter().getAuthorizationUrl("s", "http://localhost/cb"), /not configured/i);
      assert.throws(() => new YouTubeOAuthAdapter().getAuthorizationUrl("s", "http://localhost/cb"), /not configured/i);
    });
  });

  it("builds auth URLs when credentials look real", async () => {
    await withEnv(
      {
        PUBLISH_PROVIDER: "real",
        TIKTOK_CLIENT_KEY: "tiktok-key-abc",
        TIKTOK_CLIENT_SECRET: "tiktok-secret-abc",
        INSTAGRAM_APP_ID: "ig-app-123",
        INSTAGRAM_APP_SECRET: "ig-secret-123",
        YOUTUBE_CLIENT_ID: "yt-client-123.apps.googleusercontent.com",
        YOUTUBE_CLIENT_SECRET: "yt-secret-123",
      },
      () => {
        const tt = new TikTokOAuthAdapter().getAuthorizationUrl("state-1", "http://127.0.0.1/cb", {
          codeChallenge: "challenge_test_abc",
          codeChallengeMethod: "S256",
        });
        assert.match(tt, /client_key=tiktok-key-abc/);
        assert.match(tt, /state=state-1/);
        assert.match(tt, /code_challenge=challenge_test_abc/);
        assert.match(tt, /code_challenge_method=S256/);
        const begun = new TikTokOAuthAdapter().beginAuthorization("state-pkce", "http://127.0.0.1/cb");
        assert.match(begun.url, /code_challenge=/);
        assert.ok(begun.codeVerifier.length >= 32);

        const ig = new InstagramOAuthAdapter().getAuthorizationUrl("state-2", "http://127.0.0.1/cb");
        assert.match(ig, /client_id=ig-app-123/);

        const yt = new YouTubeOAuthAdapter().getAuthorizationUrl("state-3", "http://127.0.0.1/cb");
        assert.match(yt, /client_id=yt-client-123/);
        assert.match(yt, /youtube\.upload/);
      }
    );
  });

  it("publish without credentials returns activationRequired (no fake success)", async () => {
    await withEnv(PLACEHOLDER_ENV, async () => {
      ensureVideoJob("video-job-m10");
      const publisher = new Publisher();
      assert.equal(getPublishMode(), "real");

      for (const platform of ["tiktok", "instagram", "youtube"] as const) {
        const job = await publisher.createPublishingJob("video-job-m10", platform);
        const result = await publisher.publishVideo(job, {
          title: "Should not publish",
          description: "missing creds",
          hashtags: [],
        });
        assert.equal(result.success, false, platform);
        assert.equal(result.mode, "real", platform);
        assert.equal(result.activationRequired, true, platform);
        assert.ok((result.activationHints || []).length > 0, platform);
      }

      const report = publisher.getActivationReport();
      assert.equal(report.length, 3);
      assert.ok(report.every((r) => r.configured === false));
    });
  });

  it("adapter.publish returns activationRequired when unconfigured", async () => {
    await withEnv(PLACEHOLDER_ENV, async () => {
      const tokens = { accessToken: "x".repeat(20) };
      const req = { videoUrl: "https://example.com/v.mp4", title: "t" };
      for (const Adapter of [TikTokOAuthAdapter, InstagramOAuthAdapter, YouTubeOAuthAdapter]) {
        const result = await new Adapter().publish(tokens, req);
        assert.equal(result.success, false);
        assert.equal(result.activationRequired, true);
      }
    });
  });

  it("connectAccount in real mode marks error + hints when unconfigured", async () => {
    await withEnv(PLACEHOLDER_ENV, async () => {
      const publisher = new Publisher();
      const account = await publisher.connectAccount("youtube", "code");
      assert.equal(account.status, "error");
      assert.equal(account.activationRequired, true);
      assert.ok((account.activationHints || []).length > 0);
    });
  });
});
