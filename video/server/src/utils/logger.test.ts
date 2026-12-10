import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Logger, redactLogMeta, type LogEntry } from "./logger.js";

describe("logger secret redaction & circular safety", () => {
  it("redacts sensitive keys and Bearer/JWT/API-key values while keeping operational fields", () => {
    const redacted = redactLogMeta({
      jobId: "job-123",
      stage: "rendering",
      durationMs: 420,
      retryCount: 1,
      apiKey: "sk-live-1234567890abcdef1234567890",
      authorization: "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1MSJ9.signaturesignature",
      nested: {
        password: "super-secret-password",
        header: "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1MSJ9.signaturesignature",
        safeNote: "completed ok",
      },
    });

    assert.equal(redacted?.jobId, "job-123");
    assert.equal(redacted?.stage, "rendering");
    assert.equal(redacted?.durationMs, 420);
    assert.equal(redacted?.retryCount, 1);
    assert.equal(redacted?.apiKey, "[REDACTED]");
    assert.equal(redacted?.authorization, "[REDACTED]");
    const nested = redacted?.nested as Record<string, unknown>;
    assert.equal(nested.password, "[REDACTED]");
    assert.equal(nested.header, "[REDACTED]");
    assert.equal(nested.safeNote, "completed ok");
  });

  it("handles circular references without throwing", () => {
    const obj: Record<string, unknown> = { jobId: "job-circ" };
    obj.self = obj;
    const redacted = redactLogMeta(obj);
    assert.equal(redacted?.jobId, "job-circ");
    assert.equal(redacted?.self, "[Circular]");
  });

  it("redacts inline JWT/Bearer tokens inside log messages passed to handlers", () => {
    const captured: LogEntry[] = [];
    const custom = new Logger();
    custom.addHandler((e) => captured.push(e));
    custom.info("Upstream call failed with Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1MSJ9.signaturesignature", {
      token: "raw-secret-token",
      component: "test",
    });
    assert.equal(captured.length, 1);
    assert.doesNotMatch(captured[0].message, /eyJhbGci/);
    assert.match(captured[0].message, /\[REDACTED\]/);
    assert.equal(captured[0].meta?.token, "[REDACTED]");
    assert.equal(captured[0].meta?.component, "test");
  });
});
