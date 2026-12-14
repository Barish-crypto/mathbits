import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { ApiRouter, type ApiRequest, type ApiResponse } from "./routes.js";
import { closeDb, getDb } from "../db/index.js";

const TEST_DB = path.join(os.tmpdir(), `health-auth-test-${process.pid}-${Date.now()}.db`);

async function invoke(
  router: ApiRouter,
  req: Partial<ApiRequest> & { method: string; path: string; remoteAddress?: string }
): Promise<{ statusCode: number; payload: unknown }> {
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
    sendFile() {},
    setHeader() {},
  };
  await router.handle(
    {
      method: req.method,
      path: req.path,
      body: req.body,
      params: req.params || {},
      query: req.query || {},
      headers: req.headers || {},
      user: req.user,
      rawReq: {
        socket: { remoteAddress: req.remoteAddress || "127.0.0.1" },
      } as ApiRequest["rawReq"],
    },
    res
  );
  return { statusCode, payload };
}

describe("Core /health and /api/auth/token routes", () => {
  let router: ApiRouter;
  const prevDbPath = process.env.DATABASE_PATH;
  const prevJwt = process.env.JWT_SECRET;

  before(() => {
    process.env.DATABASE_PATH = TEST_DB;
    process.env.JWT_SECRET = "test-jwt-secret-for-health-auth-route-check-2026";
    getDb(TEST_DB);
    router = new ApiRouter(TEST_DB);
  });

  after(() => {
    closeDb(TEST_DB);
    if (prevDbPath === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = prevDbPath;
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
  });

  it("GET /health returns 200 with healthy status and database ok", async () => {
    const out = await invoke(router, { method: "GET", path: "/health" });
    assert.equal(out.statusCode, 200);
    const body = out.payload as { status: string; database: string; version: string };
    assert.equal(body.status, "healthy");
    assert.equal(body.database, "ok");
    assert.ok(typeof body.version === "string" && body.version.length > 0);
  });

  it("POST /api/auth/token mints a demo owner JWT for local dashboard", async () => {
    const out = await invoke(router, {
      method: "POST",
      path: "/api/auth/token",
      body: { userId: "user-1", role: "owner" },
    });
    assert.equal(out.statusCode, 201);
    const body = out.payload as { token: string; tokenType: string; user: { id: string; role: string } };
    assert.equal(body.tokenType, "Bearer");
    assert.ok(typeof body.token === "string" && body.token.split(".").length === 3);
    assert.equal(body.user.id, "user-1");
    assert.equal(body.user.role, "owner");
  });

  it("POST /api/auth/token rejects non-loopback (LAN) mint attempts", async () => {
    const out = await invoke(router, {
      method: "POST",
      path: "/api/auth/token",
      body: { userId: "user-1", role: "owner" },
      remoteAddress: "192.168.1.50",
    });
    assert.equal(out.statusCode, 403);
  });

  it("POST /api/auth/token accepts IPv4-mapped loopback mint attempts", async () => {
    const out = await invoke(router, {
      method: "POST",
      path: "/api/auth/token",
      body: { userId: "user-1", role: "owner" },
      remoteAddress: "::ffff:127.0.0.1",
    });
    assert.equal(out.statusCode, 201);
  });

  it("POST /api/auth/token blocks admin mint without DEMO_AUTH_ALLOW_ADMIN", async () => {
    const out = await invoke(router, {
      method: "POST",
      path: "/api/auth/token",
      body: { userId: "user-1", role: "admin" },
    });
    assert.equal(out.statusCode, 403);
  });
});
