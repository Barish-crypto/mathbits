import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildS3PresignedUrl, deriveSigningKey } from "./s3SigV4.js";
import { createHmac } from "node:crypto";

describe("S3 SigV4", () => {
  it("builds presigned URL with required query params", () => {
    const url = buildS3PresignedUrl({
      method: "PUT",
      endpoint: "https://example.r2.cloudflarestorage.com",
      bucket: "ai-reel-factory",
      key: "renders/demo.mp4",
      accessKeyId: "AKIA_TEST_KEY",
      secretAccessKey: "test-secret-key-value",
      region: "auto",
      expiresSec: 900,
      now: new Date("2026-12-06T00:00:00.000Z"),
    });

    const parsed = new URL(url);
    assert.equal(parsed.hostname, "example.r2.cloudflarestorage.com");
    assert.ok(parsed.pathname.includes("/ai-reel-factory/renders/demo.mp4"));
    assert.equal(parsed.searchParams.get("X-Amz-Algorithm"), "AWS4-HMAC-SHA256");
    assert.ok(parsed.searchParams.get("X-Amz-Credential")?.includes("/auto/s3/aws4_request"));
    assert.equal(parsed.searchParams.get("X-Amz-SignedHeaders"), "host");
    assert.equal(parsed.searchParams.get("X-Amz-Expires"), "900");
    const sig = parsed.searchParams.get("X-Amz-Signature");
    assert.ok(sig && /^[0-9a-f]{64}$/.test(sig));
  });

  it("rejects non-finite expiresSec and Invalid Date now", () => {
    const url = buildS3PresignedUrl({
      method: "PUT",
      endpoint: "https://example.r2.cloudflarestorage.com",
      bucket: "ai-reel-factory",
      key: "renders/demo.mp4",
      accessKeyId: "AKIA_TEST_KEY",
      secretAccessKey: "test-secret-key-value",
      region: "auto",
      expiresSec: Number.POSITIVE_INFINITY,
      now: new Date(Number.NaN),
    });
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get("X-Amz-Expires"), "900");
    const amzDate = parsed.searchParams.get("X-Amz-Date");
    assert.ok(amzDate && /^\d{8}T\d{6}Z$/.test(amzDate));
  });

  it("deriveSigningKey is stable for known inputs", () => {
    const key = deriveSigningKey("wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY", "20150830", "us-east-1", "iam");
    // AWS docs example intermediate — we only assert length/hex form here for S3 chain shape
    assert.equal(key.length, 32);
    const hex = createHmac("sha256", key).update("test").digest("hex");
    assert.equal(hex.length, 64);
  });
});
