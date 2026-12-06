import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { requireAuth, requireRole, type AuthRequest, type AuthResponse } from "./authMiddleware.js";
import { rateLimit, resolveRateLimitConfig } from "./rateLimiter.js";
import { checkHealth } from "./healthCheck.js";
import { getDb, closeDb } from "../db/index.js";
import { isUsableJwtSecret, signJwt, verifyJwt } from "./jwt.js";
import { encryptSecret, decryptSecret } from "./tokenCrypto.js";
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

describe("JWT HS256", () => {
  it("signs and verifies payload", () => {
    const secret = "nightly-test-jwt-secret-key";
    const token = signJwt({ sub: "user-1", email: "a@b.c", role: "owner" }, secret, 60);
    const payload = verifyJwt(token, secret);
    assert.equal(payload.sub, "user-1");
    assert.equal(payload.email, "a@b.c");
    assert.ok(typeof payload.exp === "number");
  });

  it("rejects tampered token", () => {
    const secret = "nightly-test-jwt-secret-key";
    const token = signJwt({ sub: "user-1" }, secret, 60);
    const tampered = token.slice(0, -4) + "xxxx";
    assert.throws(() => verifyJwt(tampered, secret));
  });

  it("rejects non-finite exp (JSON 1e309 → Infinity)", () => {
    const secret = "nightly-test-jwt-secret-key";
    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    // Keep 1e309 as JSON text so JSON.parse yields Infinity (stringify would null it).
    const body = Buffer.from('{"sub":"user-1","exp":1e309}', "utf8").toString("base64url");
    const signingInput = `${header}.${body}`;
    const signature = createHmac("sha256", secret).update(signingInput).digest("base64url");
    assert.throws(() => verifyJwt(`${signingInput}.${signature}`, secret), /exp must be finite/);
  });

  it("detects placeholder secrets", () => {
    assert.equal(isUsableJwtSecret("change_this_to_a_random_string"), false);
    assert.equal(isUsableJwtSecret("short"), false);
    assert.equal(isUsableJwtSecret("nightly-test-jwt-secret-key"), true);
  });
});

describe("Auth middleware", () => {
  it("rejects missing bearer token", () => {
    const previous = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "nightly-test-jwt-secret-key";
    try {
      const out = mockRes();
      let nextCalled = false;
      requireAuth({ headers: {} }, out.res, () => {
        nextCalled = true;
      });
      assert.equal(out.statusCode, 401);
      assert.equal(nextCalled, false);
    } finally {
      if (previous === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = previous;
    }
  });

  it("rejects short token", () => {
    const previous = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "nightly-test-jwt-secret-key";
    try {
      const out = mockRes();
      requireAuth({ headers: { authorization: "Bearer short" } }, out.res, () => {});
      assert.equal(out.statusCode, 401);
    } finally {
      if (previous === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = previous;
    }
  });

  it("accepts valid JWT and attaches user", () => {
    const previous = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "nightly-test-jwt-secret-key";
    try {
      const token = signJwt(
        { sub: "user-42", email: "demo@example.com", role: "admin" },
        process.env.JWT_SECRET,
        120
      );
      const out = mockRes();
      const req: AuthRequest = { headers: { authorization: `Bearer ${token}` } };
      let nextCalled = false;
      requireAuth(req, out.res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true);
      assert.equal(req.user?.id, "user-42");
      assert.equal(req.user?.role, "admin");
    } finally {
      if (previous === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = previous;
    }
  });

  it("rejects bearer that is not a valid JWT for usable JWT_SECRET", () => {
    const previous = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "production-shared-secret-value";
    try {
      const out = mockRes();
      let nextCalled = false;
      requireAuth({ headers: { authorization: "Bearer wrong-token-here-long" } }, out.res, () => {
        nextCalled = true;
      });
      assert.equal(out.statusCode, 401);
      assert.equal(nextCalled, false);

      const token = signJwt({ sub: "user-1", role: "owner" }, process.env.JWT_SECRET!, 60);
      const ok = mockRes();
      requireAuth({ headers: { authorization: `Bearer ${token}` } }, ok.res, () => {
        nextCalled = true;
      });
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

describe("OAuth token crypto", () => {
  it("round-trips AES-GCM secrets", () => {
    const previousEnc = process.env.ENCRYPTION_KEY;
    const previousJwt = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "nightly-test-jwt-secret-key";
    process.env.ENCRYPTION_KEY = "a".repeat(64);
    try {
      const enc = encryptSecret("access-token-value");
      assert.notEqual(enc, "access-token-value");
      assert.equal(decryptSecret(enc), "access-token-value");
    } finally {
      if (previousEnc === undefined) delete process.env.ENCRYPTION_KEY;
      else process.env.ENCRYPTION_KEY = previousEnc;
      if (previousJwt === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = previousJwt;
    }
  });
});

describe("Rate limiter", () => {
  it("allows requests under the limit then returns 429", () => {
    const limiter = rateLimit({
      windowMs: 60_000,
      maxRequests: 2,
      keyGenerator: () => "m8-rate-key-nightly",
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

  it("resolveRateLimitConfig rejects NaN window/max (fail-closed defaults)", () => {
    const bad = resolveRateLimitConfig({ windowMs: Number.NaN, maxRequests: Number.NaN });
    assert.equal(bad.windowMs, 60_000);
    assert.equal(bad.maxRequests, 60);
    const ok = resolveRateLimitConfig({ windowMs: 5_000, maxRequests: 3 });
    assert.equal(ok.windowMs, 5_000);
    assert.equal(ok.maxRequests, 3);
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
    assert.ok(typeof health.version === "string" && health.version.length > 0);
    assert.ok(health.build);
    assert.equal(health.build.version, health.version);
    assert.ok(typeof health.startedAt === "string");
    closeDb(dbPath);
    if (previous === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = previous;
  });
});
