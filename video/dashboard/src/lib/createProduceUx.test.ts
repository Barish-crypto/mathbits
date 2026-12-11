import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CREATE_DURATION_DEFAULT_SEC,
  CREATE_DURATION_MAX_SEC,
  CREATE_DURATION_MIN_SEC,
  FREE_PRODUCE_ACCEPT_TIMEOUT_MS,
  clampCreateDurationSec,
  freeProduceNetworkError,
  freeProduceProgressHint,
  isProduceNetworkFailure,
  parseDurationTargetInput,
} from "./createProduceUx.js";

describe("createProduceUx async produce timeout copy", () => {
  it("exposes accept timeout under a minute (async accept, not full render)", () => {
    assert.ok(FREE_PRODUCE_ACCEPT_TIMEOUT_MS >= 30_000);
    assert.ok(FREE_PRODUCE_ACCEPT_TIMEOUT_MS <= 60_000);
  });

  it("progress hints escalate without claiming 30–90s full produce", () => {
    assert.match(freeProduceProgressHint(5), /async|Pollinations|3–5/i);
    assert.doesNotMatch(freeProduceProgressHint(5), /30–90/);
    assert.match(freeProduceProgressHint(25), /\/jobs/);
    assert.match(freeProduceProgressHint(50), /health|Timeout|render/i);
  });

  it("network errors point to /jobs and discourage spam", () => {
    assert.equal(isProduceNetworkFailure("AbortError: timeout"), true);
    assert.equal(isProduceNetworkFailure("connect ECONNREFUSED 127.0.0.1:3000"), true);
    assert.equal(isProduceNetworkFailure("validation failed"), false);
    const msg = freeProduceNetworkError("Failed to fetch");
    assert.match(msg, /\/jobs/);
    assert.match(msg, /async|BE|proxy/i);
    assert.match(msg, /Không spam|spam/i);
  });

  it("progress hint clamps NaN/negative elapsed", () => {
    assert.match(freeProduceProgressHint(Number.NaN), /async|Pollinations/i);
    assert.match(freeProduceProgressHint(-5), /async|Pollinations/i);
  });

  it("parseDurationTargetInput rejects NaN (never 0)", () => {
    assert.equal(parseDurationTargetInput("60"), 60);
    assert.equal(parseDurationTargetInput(""), CREATE_DURATION_DEFAULT_SEC);
    assert.equal(parseDurationTargetInput("abc"), CREATE_DURATION_DEFAULT_SEC);
    assert.notEqual(parseDurationTargetInput("x"), 0);
  });

  it("clampCreateDurationSec mirrors free-path 15–120", () => {
    assert.equal(clampCreateDurationSec(22), 22);
    assert.equal(clampCreateDurationSec(10), CREATE_DURATION_MIN_SEC);
    assert.equal(clampCreateDurationSec(999), CREATE_DURATION_MAX_SEC);
    assert.equal(clampCreateDurationSec("45"), 45);
    assert.equal(clampCreateDurationSec(Number.NaN), CREATE_DURATION_DEFAULT_SEC);
  });

  it("parseDurationTargetInput rejects 0 / Infinity fallback", () => {
    assert.equal(parseDurationTargetInput("0"), CREATE_DURATION_DEFAULT_SEC);
    assert.equal(parseDurationTargetInput("-5"), CREATE_DURATION_DEFAULT_SEC);
    assert.equal(parseDurationTargetInput("Infinity"), CREATE_DURATION_DEFAULT_SEC);
    assert.equal(parseDurationTargetInput("45", Number.NaN), 45);
    assert.equal(parseDurationTargetInput("x", Number.POSITIVE_INFINITY), CREATE_DURATION_DEFAULT_SEC);
  });
});
