import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  authFailureNeedsRemint,
  decodeJwtExpSec,
  isJwtExpiredOrStale,
} from "./backendAuth.js";

function fakeJwt(exp: number): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub: "user-1", exp })).toString("base64url");
  return `${header}.${payload}.sig`;
}

describe("backendAuth JWT helpers", () => {
  it("decodeJwtExpSec reads exp", () => {
    assert.equal(decodeJwtExpSec(fakeJwt(1_700_000_000)), 1_700_000_000);
    assert.equal(decodeJwtExpSec("not-a-jwt"), null);
    assert.equal(decodeJwtExpSec(""), null);
  });

  it("isJwtExpiredOrStale respects skew", () => {
    const now = 1_000_000;
    assert.equal(isJwtExpiredOrStale(fakeJwt(now + 120), now, 60), false);
    assert.equal(isJwtExpiredOrStale(fakeJwt(now + 30), now, 60), true);
    assert.equal(isJwtExpiredOrStale(fakeJwt(now - 1), now, 60), true);
    assert.equal(isJwtExpiredOrStale("opaque-token", now, 60), false);
  });

  it("authFailureNeedsRemint matches JWT expired", () => {
    assert.equal(authFailureNeedsRemint(401, '{"error":"Unauthorized: JWT expired"}'), true);
    assert.equal(authFailureNeedsRemint(401, "Unauthorized: Invalid JWT signature"), true);
    assert.equal(authFailureNeedsRemint(403, "Forbidden"), false);
    assert.equal(authFailureNeedsRemint(200, "ok"), false);
  });
});
