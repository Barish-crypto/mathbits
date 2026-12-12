import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { autoPublishToTikTok } from "./tiktokAutoPublisher.js";
import { TikTokOAuthAdapter } from "../publishing/oauth/tiktok.js";

describe("M8.11 TikTok Auto-Publisher", () => {
  it("stays disabled by default when M811_TIKTOK_AUTO_PUBLISH is not set", async () => {
    const prev = process.env.M811_TIKTOK_AUTO_PUBLISH;
    delete process.env.M811_TIKTOK_AUTO_PUBLISH;
    try {
      const res = await autoPublishToTikTok({
        videoPath: "/nonexistent.mp4",
        title: "Test",
      });
      assert.equal(res.enabled, false);
      assert.equal(res.attempted, false);
      assert.equal(res.published, false);
    } finally {
      if (prev === undefined) delete process.env.M811_TIKTOK_AUTO_PUBLISH;
      else process.env.M811_TIKTOK_AUTO_PUBLISH = prev;
    }
  });

  it("caption uses description body when set; else title; appends normalized hashtags", async () => {
    const { buildTikTokCaption } = await import("../publishing/oauth/tiktok.js");
    assert.equal(
      buildTikTokCaption("Bức xạ nền vũ trụ", ["MathBits", "#STEM", "#MathBits", " ThiênVăn "]),
      "Bức xạ nền vũ trụ #MathBits #STEM #ThiênVăn"
    );
    assert.equal(buildTikTokCaption("Hi", []), "Hi");
    const fullBody =
      "Bức xạ nền vũ trụ là ánh sáng sóng thấp nhất trong chân trời radio — MathBits giải thích nhanh.";
    assert.equal(
      buildTikTokCaption("Bức xạ nền vũ trụ", ["#MathBits", "#ThienVan"], fullBody),
      `${fullBody} #MathBits #ThienVan`
    );
    assert.equal(buildTikTokCaption("Short title", ["tag"], "   "), "Short title #tag");
  });

  it("uploads local MP4 via TikTok FILE_UPLOAD init + PUT when enabled", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-tt-"));
    const mp4 = path.join(tmpDir, "experience.mp4");
    fs.writeFileSync(mp4, Buffer.from("fake-mp4-bytes-123456"));

    const prevFlag = process.env.M811_TIKTOK_AUTO_PUBLISH;
    const prevKey = process.env.TIKTOK_CLIENT_KEY;
    const prevSecret = process.env.TIKTOK_CLIENT_SECRET;
    const prevToken = process.env.TIKTOK_ACCESS_TOKEN;
    const prevPrivacy = process.env.TIKTOK_PRIVACY_LEVEL;
    const origFetch = globalThis.fetch;

    process.env.M811_TIKTOK_AUTO_PUBLISH = "1";
    process.env.TIKTOK_CLIENT_KEY = "real_client_key_123456";
    process.env.TIKTOK_CLIENT_SECRET = "real_client_secret_123456";
    process.env.TIKTOK_ACCESS_TOKEN = "act.real_tiktok_token_123456";
    process.env.TIKTOK_PRIVACY_LEVEL = "PUBLIC_TO_EVERYONE";

    const calls: Array<{ url: string; method: string; body?: string; contentRange?: string | null }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || "GET";
      const headers = new Headers(init?.headers);
      if (url.includes("/v2/post/publish/video/init/")) {
        calls.push({ url, method, body: typeof init?.body === "string" ? init.body : undefined });
        return new Response(
          JSON.stringify({ data: { publish_id: "pub_123", upload_url: "https://upload.tiktok.test/put/1" } }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      calls.push({ url, method, contentRange: headers.get("Content-Range") });
      return new Response("", { status: 201 });
    }) as typeof fetch;

    try {
      const captionBody =
        "Bức xạ nền vũ trụ là ánh sáng sóng thấp nhất trong chân trời radio — đây là phần mô tả đầy đủ cho TikTok.";
      const res = await autoPublishToTikTok({
        videoPath: mp4,
        title: "Bức xạ nền vũ trụ",
        description: captionBody,
        hashtags: ["#MathBits", "#ThienVan"],
        adapter: new TikTokOAuthAdapter(),
      });
      assert.equal(res.enabled, true);
      assert.equal(res.attempted, true);
      assert.equal(res.published, true);
      assert.equal(res.publishId, "pub_123");
      assert.equal(res.privacyLevel, "PUBLIC_TO_EVERYONE");
      assert.equal(calls.length, 2);
      const initPayload = JSON.parse(calls[0]!.body || "{}");
      assert.equal(initPayload.source_info.source, "FILE_UPLOAD");
      assert.equal(initPayload.post_info.privacy_level, "PUBLIC_TO_EVERYONE");
      assert.equal(
        initPayload.post_info.title,
        `${captionBody} #MathBits #ThienVan`
      );
      assert.equal(calls[1]!.method, "PUT");
      assert.match(calls[1]!.contentRange || "", /^bytes 0-\d+\/\d+$/);
    } finally {
      globalThis.fetch = origFetch;
      if (prevFlag === undefined) delete process.env.M811_TIKTOK_AUTO_PUBLISH; else process.env.M811_TIKTOK_AUTO_PUBLISH = prevFlag;
      if (prevKey === undefined) delete process.env.TIKTOK_CLIENT_KEY; else process.env.TIKTOK_CLIENT_KEY = prevKey;
      if (prevSecret === undefined) delete process.env.TIKTOK_CLIENT_SECRET; else process.env.TIKTOK_CLIENT_SECRET = prevSecret;
      if (prevToken === undefined) delete process.env.TIKTOK_ACCESS_TOKEN; else process.env.TIKTOK_ACCESS_TOKEN = prevToken;
      if (prevPrivacy === undefined) delete process.env.TIKTOK_PRIVACY_LEVEL; else process.env.TIKTOK_PRIVACY_LEVEL = prevPrivacy;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("skips TikTok auto-publish when Grok Vision QA has High findings", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-tt-grok-high-"));
    const mp4 = path.join(tmpDir, "experience.mp4");
    fs.writeFileSync(mp4, Buffer.from("fake-mp4-bytes-123456"));

    const prevFlag = process.env.M811_TIKTOK_AUTO_PUBLISH;
    const prevKey = process.env.TIKTOK_CLIENT_KEY;
    const prevSecret = process.env.TIKTOK_CLIENT_SECRET;
    const prevToken = process.env.TIKTOK_ACCESS_TOKEN;
    const prevPrivacy = process.env.TIKTOK_PRIVACY_LEVEL;
    const origFetch = globalThis.fetch;

    process.env.M811_TIKTOK_AUTO_PUBLISH = "1";
    process.env.TIKTOK_CLIENT_KEY = "real_client_key_123456";
    process.env.TIKTOK_CLIENT_SECRET = "real_client_secret_123456";
    process.env.TIKTOK_ACCESS_TOKEN = "act.real_tiktok_token_123456";
    process.env.TIKTOK_PRIVACY_LEVEL = "SELF_ONLY";

    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return new Response("", { status: 200 });
    }) as typeof fetch;

    try {
      const res = await autoPublishToTikTok({
        videoPath: mp4,
        title: "Merge Sort",
        hashtags: ["#MathBits"],
        grokVisionQa: { highCount: 2 },
        adapter: new TikTokOAuthAdapter(),
      });
      assert.equal(res.enabled, true);
      assert.equal(res.attempted, false);
      assert.equal(res.published, false);
      assert.equal(res.privacyLevel, "SELF_ONLY");
      assert.equal(res.error, "Skipped due to High Grok Vision QA findings");
      assert.equal(fetchCalls, 0, "TikTok upload API must not be called when Grok QA has High findings");
    } finally {
      globalThis.fetch = origFetch;
      if (prevFlag === undefined) delete process.env.M811_TIKTOK_AUTO_PUBLISH; else process.env.M811_TIKTOK_AUTO_PUBLISH = prevFlag;
      if (prevKey === undefined) delete process.env.TIKTOK_CLIENT_KEY; else process.env.TIKTOK_CLIENT_KEY = prevKey;
      if (prevSecret === undefined) delete process.env.TIKTOK_CLIENT_SECRET; else process.env.TIKTOK_CLIENT_SECRET = prevSecret;
      if (prevToken === undefined) delete process.env.TIKTOK_ACCESS_TOKEN; else process.env.TIKTOK_ACCESS_TOKEN = prevToken;
      if (prevPrivacy === undefined) delete process.env.TIKTOK_PRIVACY_LEVEL; else process.env.TIKTOK_PRIVACY_LEVEL = prevPrivacy;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("ensureFreshTikTokTokens refreshes when expiresAt missing and persists new access+refresh", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-tt-ensure-"));
    const tokenStorePath = path.join(tmpDir, ".tiktok_tokens.json");
    fs.writeFileSync(
      tokenStorePath,
      JSON.stringify({
        accessToken: "act.old_without_expiry_123456",
        refreshToken: "rft.ensure_refresh_token_123456",
      }),
      "utf8"
    );

    const prevKey = process.env.TIKTOK_CLIENT_KEY;
    const prevSecret = process.env.TIKTOK_CLIENT_SECRET;
    const prevToken = process.env.TIKTOK_ACCESS_TOKEN;
    const origFetch = globalThis.fetch;

    process.env.TIKTOK_CLIENT_KEY = "real_client_key_123456";
    process.env.TIKTOK_CLIENT_SECRET = "real_client_secret_123456";
    delete process.env.TIKTOK_ACCESS_TOKEN;

    let refreshCalls = 0;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/v2/oauth/token/")) {
        refreshCalls += 1;
        return new Response(
          JSON.stringify({
            access_token: "act.ensured_fresh_token_999",
            refresh_token: "rft.ensured_rotated_999",
            expires_in: 7200,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("unexpected", { status: 500 });
    }) as typeof fetch;

    try {
      const { ensureFreshTikTokTokens, shouldRefreshTikTokTokens } = await import(
        "./tiktokAutoPublisher.js"
      );
      assert.equal(
        shouldRefreshTikTokTokens({
          accessToken: "act.x",
          refreshToken: "rft.y",
        }),
        true,
        "missing expiresAt must trigger refresh"
      );

      const ensured = await ensureFreshTikTokTokens({
        tokenStorePath,
        adapter: new TikTokOAuthAdapter(),
      });
      assert.equal(ensured.ok, true);
      assert.equal(ensured.refreshed, true);
      assert.equal(refreshCalls, 1);
      assert.equal(ensured.tokens?.accessToken, "act.ensured_fresh_token_999");
      const persisted = JSON.parse(fs.readFileSync(tokenStorePath, "utf8")) as {
        accessToken: string;
        refreshToken: string;
        expiresAt: number;
      };
      assert.equal(persisted.accessToken, "act.ensured_fresh_token_999");
      assert.equal(persisted.refreshToken, "rft.ensured_rotated_999");
      assert.ok(persisted.expiresAt > Date.now());
    } finally {
      globalThis.fetch = origFetch;
      if (prevKey === undefined) delete process.env.TIKTOK_CLIENT_KEY;
      else process.env.TIKTOK_CLIENT_KEY = prevKey;
      if (prevSecret === undefined) delete process.env.TIKTOK_CLIENT_SECRET;
      else process.env.TIKTOK_CLIENT_SECRET = prevSecret;
      if (prevToken === undefined) delete process.env.TIKTOK_ACCESS_TOKEN;
      else process.env.TIKTOK_ACCESS_TOKEN = prevToken;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("maps 401 access_token_invalid on legacy token file to reconnect guidance (no refreshToken)", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-tt-legacy401-"));
    const mp4 = path.join(tmpDir, "experience.mp4");
    const legacyToken = path.join(tmpDir, ".tiktok_access_token");
    fs.writeFileSync(mp4, Buffer.from("fake-mp4-bytes-legacy401"));
    fs.writeFileSync(legacyToken, "act.stale_legacy_token_without_refresh_123456\n", "utf8");

    const prevFlag = process.env.M811_TIKTOK_AUTO_PUBLISH;
    const prevKey = process.env.TIKTOK_CLIENT_KEY;
    const prevSecret = process.env.TIKTOK_CLIENT_SECRET;
    const prevToken = process.env.TIKTOK_ACCESS_TOKEN;
    const prevTokenFile = process.env.TIKTOK_TOKEN_FILE;
    const prevPrivacy = process.env.TIKTOK_PRIVACY_LEVEL;
    const origFetch = globalThis.fetch;

    process.env.M811_TIKTOK_AUTO_PUBLISH = "1";
    process.env.TIKTOK_CLIENT_KEY = "real_client_key_123456";
    process.env.TIKTOK_CLIENT_SECRET = "real_client_secret_123456";
    delete process.env.TIKTOK_ACCESS_TOKEN;
    process.env.TIKTOK_TOKEN_FILE = legacyToken;
    process.env.TIKTOK_PRIVACY_LEVEL = "SELF_ONLY";

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/v2/post/publish/video/init/")) {
        return new Response(
          JSON.stringify({
            error: {
              code: "access_token_invalid",
              message: "The access token is invalid or not found in the request.",
              log_id: "test-log-id",
            },
            data: {},
          }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("unexpected", { status: 500 });
    }) as typeof fetch;

    try {
      const { isTikTokAccessTokenInvalidError } = await import("./tiktokAutoPublisher.js");
      assert.equal(
        isTikTokAccessTokenInvalidError(
          'TikTok publish init failed: 401 {"error":{"code":"access_token_invalid"}}'
        ),
        true
      );

      const res = await autoPublishToTikTok({
        videoPath: mp4,
        title: "Stale Token Topic",
        adapter: new TikTokOAuthAdapter(),
        tokenStorePath: path.join(tmpDir, "missing-json-store.json"),
      });

      assert.equal(res.enabled, true);
      assert.equal(res.attempted, true);
      assert.equal(res.published, false);
      assert.equal(res.tokenRefreshed, false);
      assert.match(String(res.error), /access_token_invalid/i);
      assert.match(String(res.error), /refreshToken|\.tiktok_tokens\.json/i);
      assert.ok((res.activationHints || []).some((h) => /OAuth|\.tiktok_tokens\.json/i.test(h)));
    } finally {
      globalThis.fetch = origFetch;
      if (prevFlag === undefined) delete process.env.M811_TIKTOK_AUTO_PUBLISH; else process.env.M811_TIKTOK_AUTO_PUBLISH = prevFlag;
      if (prevKey === undefined) delete process.env.TIKTOK_CLIENT_KEY; else process.env.TIKTOK_CLIENT_KEY = prevKey;
      if (prevSecret === undefined) delete process.env.TIKTOK_CLIENT_SECRET; else process.env.TIKTOK_CLIENT_SECRET = prevSecret;
      if (prevToken === undefined) delete process.env.TIKTOK_ACCESS_TOKEN; else process.env.TIKTOK_ACCESS_TOKEN = prevToken;
      if (prevTokenFile === undefined) delete process.env.TIKTOK_TOKEN_FILE; else process.env.TIKTOK_TOKEN_FILE = prevTokenFile;
      if (prevPrivacy === undefined) delete process.env.TIKTOK_PRIVACY_LEVEL; else process.env.TIKTOK_PRIVACY_LEVEL = prevPrivacy;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("automatically refreshes expiring token from JSON token store and persists refreshed tokens before publish", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-tt-refresh-"));
    const mp4 = path.join(tmpDir, "experience.mp4");
    const tokenStorePath = path.join(tmpDir, ".tiktok_tokens.json");
    fs.writeFileSync(mp4, Buffer.from("fake-mp4-bytes-refresh-test"));
    fs.writeFileSync(
      tokenStorePath,
      JSON.stringify(
        {
          accessToken: "act.expiring_soon_token_123456",
          refreshToken: "rft.initial_refresh_token_123456",
          expiresAt: Date.now() + 2 * 60 * 1000, // 2 minutes left (< 5 min buffer)
        },
        null,
        2
      ),
      "utf8"
    );

    const prevFlag = process.env.M811_TIKTOK_AUTO_PUBLISH;
    const prevKey = process.env.TIKTOK_CLIENT_KEY;
    const prevSecret = process.env.TIKTOK_CLIENT_SECRET;
    const prevToken = process.env.TIKTOK_ACCESS_TOKEN;
    const prevPrivacy = process.env.TIKTOK_PRIVACY_LEVEL;
    const origFetch = globalThis.fetch;

    process.env.M811_TIKTOK_AUTO_PUBLISH = "1";
    process.env.TIKTOK_CLIENT_KEY = "real_client_key_123456";
    process.env.TIKTOK_CLIENT_SECRET = "real_client_secret_123456";
    delete process.env.TIKTOK_ACCESS_TOKEN;
    process.env.TIKTOK_PRIVACY_LEVEL = "PUBLIC_TO_EVERYONE";

    let refreshRequestBody = "";
    let initAuthHeader = "";
    let refreshCalls = 0;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      if (url.includes("/v2/oauth/token/")) {
        refreshCalls += 1;
        refreshRequestBody = init?.body ? String(init.body) : "";
        return new Response(
          JSON.stringify({
            access_token: "act.refreshed_token_987654",
            refresh_token: "rft.rotated_refresh_token_987654",
            expires_in: 7200,
            token_type: "Bearer",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/v2/post/publish/video/init/")) {
        initAuthHeader = headers.get("Authorization") || "";
        return new Response(
          JSON.stringify({
            data: {
              publish_id: "pub_refreshed_456",
              upload_url: "https://upload.tiktok.test/put/refreshed",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("", { status: 201 });
    }) as typeof fetch;

    try {
      const res = await autoPublishToTikTok({
        videoPath: mp4,
        title: "Bayes Theorem",
        hashtags: ["#MathBits"],
        adapter: new TikTokOAuthAdapter(),
        tokenStorePath,
      });

      assert.equal(res.enabled, true);
      assert.equal(res.attempted, true);
      assert.equal(res.published, true);
      assert.equal(res.tokenRefreshed, true);
      assert.equal(res.publishId, "pub_refreshed_456");
      assert.equal(refreshCalls, 1);

      const form = new URLSearchParams(refreshRequestBody);
      assert.equal(form.get("grant_type"), "refresh_token");
      assert.equal(form.get("client_key"), "real_client_key_123456");
      assert.equal(form.get("client_secret"), "real_client_secret_123456");
      assert.equal(form.get("refresh_token"), "rft.initial_refresh_token_123456");

      assert.equal(initAuthHeader, "Bearer act.refreshed_token_987654");

      const persisted = JSON.parse(fs.readFileSync(tokenStorePath, "utf8")) as {
        accessToken: string;
        refreshToken: string;
        expiresAt: number;
      };
      assert.equal(persisted.accessToken, "act.refreshed_token_987654");
      assert.equal(persisted.refreshToken, "rft.rotated_refresh_token_987654");
      assert.ok(persisted.expiresAt > Date.now() + 7000 * 1000);

      // Second publish with fresh token (> 5 min left) must NOT trigger another refresh
      const res2 = await autoPublishToTikTok({
        videoPath: mp4,
        title: "Bayes Theorem Part 2",
        hashtags: ["#MathBits"],
        adapter: new TikTokOAuthAdapter(),
        tokenStorePath,
      });
      assert.equal(res2.published, true);
      assert.equal(res2.tokenRefreshed, false);
      assert.equal(refreshCalls, 1, "Fresh token should not trigger refresh");
    } finally {
      globalThis.fetch = origFetch;
      if (prevFlag === undefined) delete process.env.M811_TIKTOK_AUTO_PUBLISH; else process.env.M811_TIKTOK_AUTO_PUBLISH = prevFlag;
      if (prevKey === undefined) delete process.env.TIKTOK_CLIENT_KEY; else process.env.TIKTOK_CLIENT_KEY = prevKey;
      if (prevSecret === undefined) delete process.env.TIKTOK_CLIENT_SECRET; else process.env.TIKTOK_CLIENT_SECRET = prevSecret;
      if (prevToken === undefined) delete process.env.TIKTOK_ACCESS_TOKEN; else process.env.TIKTOK_ACCESS_TOKEN = prevToken;
      if (prevPrivacy === undefined) delete process.env.TIKTOK_PRIVACY_LEVEL; else process.env.TIKTOK_PRIVACY_LEVEL = prevPrivacy;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
