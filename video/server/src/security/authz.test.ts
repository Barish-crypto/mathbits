import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { closeDb, getDb } from "../db/index.js";
import { ApiRouter, type ApiRequest, type ApiResponse } from "../api/routes.js";
import {
  canAccessResource,
  isAdmin,
  resolveOwnerId,
  scopedUserFilter,
} from "./ownership.js";
import {
  auditSecrets,
  isDemoAuthEnabled,
  isProductionEnv,
  isUsableEncryptionKey,
  looksLikePlaceholder,
} from "./secrets.js";
import type { AuthUser } from "./authMiddleware.js";

const TEST_DB = path.resolve("C:/Project/video/server/data/authz_two_user_test.db");

function mockResponse() {
  let statusCode = 200;
  let payload: unknown;
  const res: ApiResponse = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: unknown) {
      payload = data;
    },
  };
  return {
    res,
    get statusCode() {
      return statusCode;
    },
    get payload() {
      return payload;
    },
  };
}

async function call(router: ApiRouter, req: ApiRequest) {
  const out = mockResponse();
  await router.handle(req, out.res);
  return out;
}

describe("ownership helpers", () => {
  it("isAdmin only for admin role", () => {
    assert.equal(isAdmin({ id: "a", email: "a@b.c", role: "admin" }), true);
    assert.equal(isAdmin({ id: "a", email: "a@b.c", role: "owner" }), false);
    assert.equal(isAdmin(undefined), false);
  });

  it("resolveOwnerId prefers JWT sub over body spoof", () => {
    const user: AuthUser = { id: "user-a", email: "a@x", role: "owner" };
    assert.equal(resolveOwnerId(user, "user-b"), "user-a");
    assert.equal(resolveOwnerId({ ...user, role: "admin" }, "user-b"), "user-b");
    assert.equal(resolveOwnerId(undefined, "user-b"), "user-b");
  });

  it("canAccessResource denies cross-tenant IDOR", () => {
    const user: AuthUser = { id: "user-a", email: "a@x", role: "owner" };
    assert.equal(canAccessResource(user, "user-a"), "allow");
    assert.equal(canAccessResource(user, "user-b"), "deny");
    assert.equal(canAccessResource({ ...user, role: "admin" }, "user-b"), "allow");
    assert.equal(canAccessResource(undefined, "user-b"), "allow");
  });

  it("scopedUserFilter marks open/admin as unscoped", () => {
    assert.deepEqual(scopedUserFilter(undefined), { admin: true });
    assert.deepEqual(scopedUserFilter({ id: "u", email: "e", role: "admin" }), { admin: true });
    assert.deepEqual(scopedUserFilter({ id: "u", email: "e", role: "owner" }), {
      admin: false,
      userId: "u",
    });
  });
});

describe("secrets audit", () => {
  it("rejects placeholders", () => {
    assert.equal(looksLikePlaceholder("change_this_to_a_random_string"), true);
    assert.equal(looksLikePlaceholder("your_secret"), true);
    assert.equal(isUsableEncryptionKey("change_this_to_a_32_byte_hex_string"), false);
    assert.equal(isUsableEncryptionKey("a".repeat(64)), true);
  });

  it("auditSecrets reports warnings without leaking values", () => {
    const audit = auditSecrets({
      AUTH_REQUIRED: "true",
      JWT_SECRET: "change_this",
      ENCRYPTION_KEY: "your_key",
      DEMO_AUTH_ENABLED: "true",
      DEMO_AUTH_ALLOW_ADMIN: "true",
      CORS_ORIGIN: "*",
    } as NodeJS.ProcessEnv);
    assert.equal(audit.jwtSecretOk, false);
    assert.equal(audit.encryptionKeyOk, false);
    assert.ok(audit.warnings.length >= 2);
    assert.ok(audit.warnings.every((w) => !w.includes("change_this")));
    assert.ok(audit.warnings.some((w) => w.includes("DEMO_AUTH_ALLOW_ADMIN")));
  });

  it("isProductionEnv and isDemoAuthEnabled defaults", () => {
    assert.equal(isProductionEnv({} as NodeJS.ProcessEnv), false);
    assert.equal(isProductionEnv({ NODE_ENV: "production" } as NodeJS.ProcessEnv), true);
    assert.equal(isProductionEnv({ PRODUCTION: "true" } as NodeJS.ProcessEnv), true);
    assert.equal(isProductionEnv({ PRODUCTION: "1" } as NodeJS.ProcessEnv), true);
    assert.equal(isProductionEnv({ NODE_ENV: "development" } as NodeJS.ProcessEnv), false);

    // Local/dev default ON
    assert.equal(isDemoAuthEnabled({} as NodeJS.ProcessEnv), true);
    assert.equal(isDemoAuthEnabled({ NODE_ENV: "development" } as NodeJS.ProcessEnv), true);
    // Production default OFF
    assert.equal(
      isDemoAuthEnabled({ NODE_ENV: "production" } as NodeJS.ProcessEnv),
      false
    );
    assert.equal(isDemoAuthEnabled({ PRODUCTION: "true" } as NodeJS.ProcessEnv), false);
    // Explicit wins in both modes
    assert.equal(
      isDemoAuthEnabled({
        NODE_ENV: "production",
        DEMO_AUTH_ENABLED: "true",
      } as NodeJS.ProcessEnv),
      true
    );
    assert.equal(
      isDemoAuthEnabled({ DEMO_AUTH_ENABLED: "false" } as NodeJS.ProcessEnv),
      false
    );
  });

  it("auditSecrets warns when demo mint explicitly on in production", () => {
    const audit = auditSecrets({
      AUTH_REQUIRED: "true",
      JWT_SECRET: "local-test-jwt-secret-ai-reel-2026",
      ENCRYPTION_KEY: "a".repeat(64),
      NODE_ENV: "production",
      DEMO_AUTH_ENABLED: "true",
    } as NodeJS.ProcessEnv);
    assert.equal(audit.demoAuthEnabled, true);
    assert.ok(audit.warnings.some((w) => /explicitly true in production/i.test(w)));
  });
});

describe("demo token mint privilege guard", () => {
  let router: ApiRouter;
  let previousDbPath: string | undefined;
  let previousJwt: string | undefined;
  let previousDemo: string | undefined;
  let previousAllowAdmin: string | undefined;
  const mintDb = path.resolve("C:/Project/video/server/data/demo_mint_guard_test.db");

  before(() => {
    previousDbPath = process.env.DATABASE_PATH;
    previousJwt = process.env.JWT_SECRET;
    previousDemo = process.env.DEMO_AUTH_ENABLED;
    previousAllowAdmin = process.env.DEMO_AUTH_ALLOW_ADMIN;
    process.env.DATABASE_PATH = mintDb;
    process.env.JWT_SECRET = "local-test-jwt-secret-ai-reel-2026";
    process.env.DEMO_AUTH_ENABLED = "true";
    delete process.env.DEMO_AUTH_ALLOW_ADMIN;
    closeDb();
    if (fs.existsSync(mintDb)) fs.unlinkSync(mintDb);
    getDb(mintDb);
    router = new ApiRouter(mintDb);
  });

  after(() => {
    closeDb(mintDb);
    if (previousDbPath === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = previousDbPath;
    if (previousJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousJwt;
    if (previousDemo === undefined) delete process.env.DEMO_AUTH_ENABLED;
    else process.env.DEMO_AUTH_ENABLED = previousDemo;
    if (previousAllowAdmin === undefined) delete process.env.DEMO_AUTH_ALLOW_ADMIN;
    else process.env.DEMO_AUTH_ALLOW_ADMIN = previousAllowAdmin;
    if (fs.existsSync(mintDb)) fs.unlinkSync(mintDb);
  });

  it("refuses admin role from demo mint by default (P0)", async () => {
    const out = await call(router, {
      method: "POST",
      path: "/api/auth/token",
      body: { userId: "evil", role: "admin" },
    });
    assert.equal(out.statusCode, 403);
    const body = out.payload as { error?: string };
    assert.match(String(body.error || ""), /cannot issue admin/i);
  });

  it("still mints owner/viewer demo tokens with unique default emails", async () => {
    const owner = await call(router, {
      method: "POST",
      path: "/api/auth/token",
      body: { userId: "u1", role: "owner" },
    });
    assert.equal(owner.statusCode, 201);
    assert.equal((owner.payload as { user: { role: string; email: string } }).user.role, "owner");
    assert.equal((owner.payload as { user: { email: string } }).user.email, "u1@local.demo");

    const viewer = await call(router, {
      method: "POST",
      path: "/api/auth/token",
      body: { userId: "u2", role: "viewer" },
    });
    assert.equal(viewer.statusCode, 201);
    assert.equal((viewer.payload as { user: { role: string } }).user.role, "viewer");
    assert.equal((viewer.payload as { user: { email: string } }).user.email, "u2@local.demo");
  });

  it("allows admin mint only when DEMO_AUTH_ALLOW_ADMIN=true", async () => {
    process.env.DEMO_AUTH_ALLOW_ADMIN = "true";
    const out = await call(router, {
      method: "POST",
      path: "/api/auth/token",
      body: { userId: "break-glass", role: "admin" },
    });
    assert.equal(out.statusCode, 201);
    assert.equal((out.payload as { user: { role: string } }).user.role, "admin");
    delete process.env.DEMO_AUTH_ALLOW_ADMIN;
  });
});

describe("demo mint production-safe gate", () => {
  let router: ApiRouter;
  let previousDbPath: string | undefined;
  let previousJwt: string | undefined;
  let previousDemo: string | undefined;
  let previousNodeEnv: string | undefined;
  let previousProduction: string | undefined;
  const prodMintDb = path.resolve("C:/Project/video/server/data/demo_mint_prod_gate_test.db");

  before(() => {
    previousDbPath = process.env.DATABASE_PATH;
    previousJwt = process.env.JWT_SECRET;
    previousDemo = process.env.DEMO_AUTH_ENABLED;
    previousNodeEnv = process.env.NODE_ENV;
    previousProduction = process.env.PRODUCTION;
    process.env.DATABASE_PATH = prodMintDb;
    process.env.JWT_SECRET = "local-test-jwt-secret-ai-reel-2026";
    closeDb();
    if (fs.existsSync(prodMintDb)) fs.unlinkSync(prodMintDb);
    getDb(prodMintDb);
    router = new ApiRouter(prodMintDb);
  });

  after(() => {
    closeDb(prodMintDb);
    if (previousDbPath === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = previousDbPath;
    if (previousJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousJwt;
    if (previousDemo === undefined) delete process.env.DEMO_AUTH_ENABLED;
    else process.env.DEMO_AUTH_ENABLED = previousDemo;
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousProduction === undefined) delete process.env.PRODUCTION;
    else process.env.PRODUCTION = previousProduction;
    if (fs.existsSync(prodMintDb)) fs.unlinkSync(prodMintDb);
  });

  it("production default blocks mint with 403", async () => {
    delete process.env.DEMO_AUTH_ENABLED;
    process.env.NODE_ENV = "production";
    delete process.env.PRODUCTION;
    const out = await call(router, {
      method: "POST",
      path: "/api/auth/token",
      body: { userId: "prod-user", role: "owner" },
    });
    assert.equal(out.statusCode, 403);
    assert.match(String((out.payload as { error?: string }).error || ""), /production/i);
  });

  it("PRODUCTION=true also blocks mint unless explicitly enabled", async () => {
    delete process.env.DEMO_AUTH_ENABLED;
    delete process.env.NODE_ENV;
    process.env.PRODUCTION = "true";
    const blocked = await call(router, {
      method: "POST",
      path: "/api/auth/token",
      body: { userId: "flag-user", role: "owner" },
    });
    assert.equal(blocked.statusCode, 403);

    process.env.DEMO_AUTH_ENABLED = "true";
    const allowed = await call(router, {
      method: "POST",
      path: "/api/auth/token",
      body: { userId: "flag-user-ok", role: "owner" },
    });
    assert.equal(allowed.statusCode, 201);
    assert.equal((allowed.payload as { user: { role: string } }).user.role, "owner");
  });

  it("local/dev default still mints owner", async () => {
    delete process.env.DEMO_AUTH_ENABLED;
    delete process.env.NODE_ENV;
    delete process.env.PRODUCTION;
    const out = await call(router, {
      method: "POST",
      path: "/api/auth/token",
      body: { userId: "local-user", role: "owner" },
    });
    assert.equal(out.statusCode, 201);
    assert.equal((out.payload as { user: { role: string } }).user.role, "owner");
  });
});

describe("multi-tenant AuthZ (2 users)", () => {
  let router: ApiRouter;
  let previousDbPath: string | undefined;
  const userA: AuthUser = { id: "user-a", email: "a@example.com", role: "owner" };
  const userB: AuthUser = { id: "user-b", email: "b@example.com", role: "owner" };
  const admin: AuthUser = { id: "admin-1", email: "admin@example.com", role: "admin" };

  before(() => {
    previousDbPath = process.env.DATABASE_PATH;
    process.env.DATABASE_PATH = TEST_DB;
    closeDb();
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
    const db = getDb(TEST_DB);
    for (const u of [userA, userB, admin]) {
      db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(
        u.id,
        u.email,
        u.id
      );
    }
    router = new ApiRouter(TEST_DB);
  });

  after(() => {
    closeDb(TEST_DB);
    if (previousDbPath === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = previousDbPath;
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
  });

  it("POST creates job owned by JWT sub (ignores body.userId spoof)", async () => {
    const out = await call(router, {
      method: "POST",
      path: "/api/jobs",
      user: userA,
      body: { topic: "A private topic", mode: "faceless", language: "en", userId: "user-b" },
    });
    assert.equal(out.statusCode, 201);
    const body = out.payload as { jobId: string; userId: string };
    assert.equal(body.userId, "user-a");
  });

  it("POST still creates jobs when JWT emails collide on users.email UNIQUE", async () => {
    // Historical mint default demo@example.com caused INSERT OR IGNORE skip → FK failure.
    const shared: AuthUser = { id: "collide-1", email: "demo@example.com", role: "owner" };
    const shared2: AuthUser = { id: "collide-2", email: "demo@example.com", role: "owner" };
    const a = await call(router, {
      method: "POST",
      path: "/api/jobs",
      user: shared,
      body: { topic: "collide-a", mode: "faceless" },
    });
    const b = await call(router, {
      method: "POST",
      path: "/api/jobs",
      user: shared2,
      body: { topic: "collide-b", mode: "faceless" },
    });
    assert.equal(a.statusCode, 201, String((a.payload as { error?: string })?.error || ""));
    assert.equal(b.statusCode, 201, String((b.payload as { error?: string })?.error || ""));
    assert.equal((a.payload as { userId: string }).userId, "collide-1");
    assert.equal((b.payload as { userId: string }).userId, "collide-2");
  });

  it("user B cannot list or fetch user A jobs (IDOR → empty / 404)", async () => {
    const created = await call(router, {
      method: "POST",
      path: "/api/jobs",
      user: userA,
      body: { topic: "secret-a", mode: "faceless" },
    });
    const jobId = (created.payload as { jobId: string }).jobId;

    const listB = await call(router, { method: "GET", path: "/api/jobs", user: userB });
    assert.equal(listB.statusCode, 200);
    const jobsB = (listB.payload as { items: Array<{ id: string; topic: string }> }).items;
    assert.ok(Array.isArray(jobsB));
    assert.ok(!jobsB.some((j) => j.id === jobId));
    assert.ok(!jobsB.some((j) => j.topic === "secret-a"));

    const getB = await call(router, {
      method: "GET",
      path: `/api/jobs/${jobId}`,
      user: userB,
    });
    assert.equal(getB.statusCode, 404);

    const getA = await call(router, {
      method: "GET",
      path: `/api/jobs/${jobId}`,
      user: userA,
    });
    assert.equal(getA.statusCode, 200);
  });

  it("stats are tenant-scoped", async () => {
    await call(router, {
      method: "POST",
      path: "/api/jobs",
      user: userB,
      body: { topic: "b-only", mode: "avatar" },
    });
    const statsA = await call(router, { method: "GET", path: "/api/stats", user: userA });
    const statsB = await call(router, { method: "GET", path: "/api/stats", user: userB });
    const a = statsA.payload as { totalVideos: number };
    const b = statsB.payload as { totalVideos: number };
    assert.ok(a.totalVideos >= 1);
    assert.ok(b.totalVideos >= 1);
    // Isolation: each total equals own list total (paginated envelope)
    const listA = (await call(router, { method: "GET", path: "/api/jobs", user: userA }))
      .payload as { items: unknown[]; total: number };
    const listB = (await call(router, { method: "GET", path: "/api/jobs", user: userB }))
      .payload as { items: unknown[]; total: number };
    assert.equal(a.totalVideos, listA.total);
    assert.equal(b.totalVideos, listB.total);
  });

  it("admin can list across tenants", async () => {
    const list = await call(router, { method: "GET", path: "/api/jobs", user: admin });
    assert.equal(list.statusCode, 200);
    const jobs = (list.payload as { items: Array<{ user_id: string }> }).items;
    const owners = new Set(jobs.map((j) => j.user_id));
    assert.ok(owners.has("user-a"));
    assert.ok(owners.has("user-b"));
  });

  it("publish and render refuse foreign videoJobId with 404", async () => {
    const created = await call(router, {
      method: "POST",
      path: "/api/jobs",
      user: userA,
      body: { topic: "render-owner", mode: "faceless" },
    });
    const jobId = (created.payload as { jobId: string }).jobId;

    const pub = await call(router, {
      method: "POST",
      path: "/api/publish",
      user: userB,
      body: { videoJobId: jobId, platform: "tiktok", title: "nope" },
    });
    assert.equal(pub.statusCode, 404);

    const render = await call(router, {
      method: "POST",
      path: "/api/render-jobs",
      user: userB,
      body: {
        videoJobId: jobId,
        scenes: [],
        outputPath: "C:/Project/video/server/outputs/idor.mp4",
      },
    });
    assert.equal(render.statusCode, 404);
  });

  it("retry route returns 404 for unknown / foreign jobs", async () => {
    const missing = await call(router, {
      method: "POST",
      path: "/api/render-jobs/does-not-exist/retry",
      user: userA,
    });
    assert.equal(missing.statusCode, 404);
  });

  it("settings/providers never leaks api_key_encrypted", async () => {
    const db = getDb(TEST_DB);
    db.prepare(
      `INSERT OR REPLACE INTO ai_providers (id, name, type, base_url, api_key_encrypted, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`
    ).run("prov-1", "SecretProvider", "llm", "https://example.invalid", "ciphertext-should-not-leak");

    const out = await call(router, {
      method: "GET",
      path: "/api/settings/providers",
      user: userA,
    });
    assert.equal(out.statusCode, 200);
    const rows = out.payload as Array<Record<string, unknown>>;
    assert.ok(rows.some((r) => r.id === "prov-1"));
    for (const row of rows) {
      assert.equal("api_key_encrypted" in row, false);
      if (row.id === "prov-1") assert.equal(row.has_api_key, 1);
    }
  });

  it("analytics snapshots are tenant-scoped via publish chain", async () => {
    const db = getDb(TEST_DB);
    const created = await call(router, {
      method: "POST",
      path: "/api/jobs",
      user: userA,
      body: { topic: "analytics-owner", mode: "faceless" },
    });
    const videoJobId = (created.payload as { jobId: string }).jobId;
    const pubJobId = "pub-job-a";
    const postId = "post-a";
    const snapId = "snap-a";
    db.prepare(
      `INSERT INTO publishing_jobs (id, video_job_id, platform, status) VALUES (?, ?, 'tiktok', 'published')`
    ).run(pubJobId, videoJobId);
    db.prepare(
      `INSERT INTO published_posts (id, publishing_job_id, platform, platform_post_id, url)
       VALUES (?, ?, 'tiktok', 'ext-1', 'https://example.invalid/p/1')`
    ).run(postId, pubJobId);
    db.prepare(
      `INSERT INTO analytics_snapshots (id, published_post_id, views, likes, comments, shares)
       VALUES (?, ?, 10, 2, 1, 0)`
    ).run(snapId, postId);

    const listA = await call(router, {
      method: "GET",
      path: "/api/analytics/snapshots",
      user: userA,
    });
    const listB = await call(router, {
      method: "GET",
      path: "/api/analytics/snapshots",
      user: userB,
    });
    assert.equal(listA.statusCode, 200);
    assert.equal(listB.statusCode, 200);
    const snapsA = listA.payload as Array<{ id: string }>;
    const snapsB = listB.payload as Array<{ id: string }>;
    assert.ok(snapsA.some((s) => s.id === snapId));
    assert.ok(!snapsB.some((s) => s.id === snapId));
  });
});
