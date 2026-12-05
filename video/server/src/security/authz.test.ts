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
import { auditSecrets, isUsableEncryptionKey, looksLikePlaceholder } from "./secrets.js";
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
      CORS_ORIGIN: "*",
    } as NodeJS.ProcessEnv);
    assert.equal(audit.jwtSecretOk, false);
    assert.equal(audit.encryptionKeyOk, false);
    assert.ok(audit.warnings.length >= 2);
    assert.ok(audit.warnings.every((w) => !w.includes("change_this")));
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
    const jobsB = listB.payload as Array<{ id: string; topic: string }>;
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
    // Isolation: each total equals own list length
    const listA = (await call(router, { method: "GET", path: "/api/jobs", user: userA }))
      .payload as unknown[];
    const listB = (await call(router, { method: "GET", path: "/api/jobs", user: userB }))
      .payload as unknown[];
    assert.equal(a.totalVideos, listA.length);
    assert.equal(b.totalVideos, listB.length);
  });

  it("admin can list across tenants", async () => {
    const list = await call(router, { method: "GET", path: "/api/jobs", user: admin });
    assert.equal(list.statusCode, 200);
    const jobs = list.payload as Array<{ user_id: string }>;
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
});
