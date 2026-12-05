import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { requireAuth, requireRole, type AuthRequest, type AuthResponse } from "./authMiddleware.js";
import { rateLimit } from "./rateLimiter.js";
import { checkHealth } from "./healthCheck.js";
import { getDb, closeDb } from "../db/index.js";
import path from "node:path";

function mockRes() {
  let statusCode = 200;
  let body: unknown;
  const res: AuthResponse = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: unknown) {
      body = data;
    },
  };
  return {
    res,
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
  };
}

describe("Auth middleware", () => {
  it("rejects missing bearer token", () => {
    const out = mockRes();
    let nextCalled = false;
    requireAuth({ headers: {} }, out.res, () => {
      nextCalled = true;
    });
    assert.equal(out.statusCode, 401);
    assert.equal(nextCalled, false);
  });

  it("rejects short token", () => {
    const out = mockRes();
    requireAuth({ headers: { authorization: "Bearer short" } }, out.res, () => {});
    assert.equal(out.statusCode, 401);
  });

  it("accepts valid bearer and attaches user", () => {
    const out = mockRes();
    const req: AuthRequest = { headers: { authorization: "Bearer 1234567890abcdef" } };
    let nextCalled = false;
    requireAuth(req, out.res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(req.user?.id, "user-1");
    assert.equal(req.user?.role, "owner");
  });

  it("rejects bearer that does not match usable JWT_SECRET", () => {
    const previous = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "production-shared-secret-value";
    try {
      const out = mockRes();
      let nextCalled = false;
      requireAuth({ headers: { authorization: "Bearer wrong-token-here" } }, out.res, () => {
        nextCalled = true;
      });
      assert.equal(out.statusCode, 401);
      assert.equal(nextCalled, false);

      const ok = mockRes();
      requireAuth(
        { headers: { authorization: "Bearer production-shared-secret-value" } },
        ok.res,
        () => {
          nextCalled = true;
        }
      );
      assert.equal(nextCalled, true);
    } finally {
      if (previous === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = previous;
    }
  });

  it("requireRole forbids insufficient role", () => {
    const out = mockRes();
    const guard = requireRole("owner");
    let nextCalled = false;
    guard({ headers: {}, user: { id: "u", email: "a@b.c", role: "viewer" } }, out.res, () => {
      nextCalled = true;
    });
    assert.equal(out.statusCode, 403);
    assert.equal(nextCalled, false);
  });

  it("requireRole allows matching hierarchy", () => {
    const out = mockRes();
    const guard = requireRole("admin");
    let nextCalled = false;
    guard({ headers: {}, user: { id: "u", email: "a@b.c", role: "owner" } }, out.res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
  });
});

describe("Rate limiter", () => {
  it("allows requests under the limit then returns 429", () => {
    const limiter = rateLimit({
      windowMs: 60_000,
      maxRequests: 2,
      keyGenerator: () => "m8-rate-key",
    });
    const calls: number[] = [];
    for (let i = 0; i < 3; i++) {
      const out = mockRes();
      limiter({ ip: "1.2.3.4" }, out.res, () => calls.push(i));
      if (i < 2) {
        assert.equal(out.statusCode, 200);
      } else {
        assert.equal(out.statusCode, 429);
      }
    }
    assert.deepEqual(calls, [0, 1]);
  });
});

describe("Health check", () => {
  it("reports healthy when database responds", () => {
    const dbPath = path.resolve("C:/Project/video/server/data/m8_health_test.db");
    const previous = process.env.DATABASE_PATH;
    process.env.DATABASE_PATH = dbPath;
    closeDb();
    getDb(dbPath);
    const health = checkHealth();
    assert.equal(health.database, "ok");
    assert.equal(health.status, "healthy");
    assert.ok(health.timestamp);
    closeDb(dbPath);
    if (previous === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = previous;
  });
});
