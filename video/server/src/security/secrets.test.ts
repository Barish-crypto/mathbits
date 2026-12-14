import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  auditSecrets,
  isDemoAuthEnabled,
  isLoopbackAddress,
  isLoopbackBindHost,
  resolveBindHost,
} from "./secrets.js";

describe("Loopback bind defaults (P0: no accidental LAN exposure)", () => {
  it("defaults the bind host to 127.0.0.1 when HOST is unset or blank", () => {
    assert.equal(resolveBindHost({}), "127.0.0.1");
    assert.equal(resolveBindHost({ HOST: "  " }), "127.0.0.1");
    assert.equal(isLoopbackBindHost({}), true);
  });

  it("honours an explicit HOST", () => {
    assert.equal(resolveBindHost({ HOST: "0.0.0.0" }), "0.0.0.0");
    assert.equal(isLoopbackBindHost({ HOST: "0.0.0.0" }), false);
    assert.equal(isLoopbackBindHost({ HOST: "192.168.1.10" }), false);
    assert.equal(isLoopbackBindHost({ HOST: "::1" }), true);
    assert.equal(isLoopbackBindHost({ HOST: "localhost" }), true);
  });

  it("classifies loopback remote addresses, including IPv4-mapped IPv6", () => {
    for (const addr of ["127.0.0.1", "127.5.0.9", "::1", "[::1]", "::ffff:127.0.0.1", "localhost"]) {
      assert.equal(isLoopbackAddress(addr), true, addr);
    }
    for (const addr of ["0.0.0.0", "::", "192.168.1.10", "10.0.0.5", "::ffff:192.168.1.10", "", undefined, null]) {
      assert.equal(isLoopbackAddress(addr), false, String(addr));
    }
  });
});

describe("Demo auth gate", () => {
  it("stays on for local loopback dev (dashboard bootstrap)", () => {
    assert.equal(isDemoAuthEnabled({}), true);
    assert.equal(isDemoAuthEnabled({ HOST: "127.0.0.1" }), true);
  });

  it("turns itself off when HOST exposes the server beyond loopback", () => {
    assert.equal(isDemoAuthEnabled({ HOST: "0.0.0.0" }), false);
    assert.equal(isDemoAuthEnabled({ HOST: "192.168.1.10" }), false);
    assert.equal(isDemoAuthEnabled({ HOST: "::" }), false);
  });

  it("explicit DEMO_AUTH_ENABLED always wins", () => {
    assert.equal(isDemoAuthEnabled({ HOST: "0.0.0.0", DEMO_AUTH_ENABLED: "true" }), true);
    assert.equal(isDemoAuthEnabled({ HOST: "127.0.0.1", DEMO_AUTH_ENABLED: "false" }), false);
  });

  it("stays off by default in production", () => {
    assert.equal(isDemoAuthEnabled({ NODE_ENV: "production" }), false);
    assert.equal(isDemoAuthEnabled({ PRODUCTION: "true" }), false);
  });

  it("audit warns only for explicitly risky demo-auth configs", () => {
    const local = auditSecrets({ JWT_SECRET: "x".repeat(32), ENCRYPTION_KEY: "a".repeat(64) });
    assert.equal(local.demoAuthEnabled, true);
    assert.ok(!local.warnings.some((w) => w.includes("DEMO_AUTH_ENABLED")));

    const exposed = auditSecrets({
      HOST: "0.0.0.0",
      DEMO_AUTH_ENABLED: "true",
      JWT_SECRET: "x".repeat(32),
      ENCRYPTION_KEY: "a".repeat(64),
    });
    assert.ok(exposed.warnings.some((w) => w.includes("non-loopback HOST")));
  });
});
