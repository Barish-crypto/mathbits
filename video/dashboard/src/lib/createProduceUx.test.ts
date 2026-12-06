import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FREE_PRODUCE_ACCEPT_TIMEOUT_MS,
  freeProduceNetworkError,
  freeProduceProgressHint,
  isProduceNetworkFailure,
  parseDurationTargetInput,
} from "./createProduceUx.js";

describe("createProduceUx FreeLLM timeout copy", () => {
  it("exposes accept timeout under a minute (async accept, not full render)", () => {
    assert.ok(FREE_PRODUCE_ACCEPT_TIMEOUT_MS >= 30_000);
    assert.ok(FREE_PRODUCE_ACCEPT_TIMEOUT_MS <= 60_000);
  });

  it("progress hints escalate without claiming 30–90s full produce", () => {
    assert.match(freeProduceProgressHint(5), /async|FreeLLM|3–5/i);
    assert.doesNotMatch(freeProduceProgressHint(5), /30–90/);
    assert.match(freeProduceProgressHint(25), /\/jobs/);
    assert.match(freeProduceProgressHint(50), /health|FreeLLM|Timeout/i);
  });

  it("network errors point to /jobs and discourage spam", () => {
    assert.equal(isProduceNetworkFailure("AbortError: timeout"), true);
    assert.equal(isProduceNetworkFailure("connect ECONNREFUSED 127.0.0.1:3000"), true);
    assert.equal(isProduceNetworkFailure("validation failed"), false);
    const msg = freeProduceNetworkError("Failed to fetch");
    assert.match(msg, /\/jobs/);
    assert.match(msg, /FreeLLM|async/i);
    assert.match(msg, /Không spam|spam/i);
  });

  it("progress hint clamps NaN/negative elapsed", () => {
    assert.match(freeProduceProgressHint(Number.NaN), /async|FreeLLM/i);
    assert.match(freeProduceProgressHint(-5), /async|FreeLLM/i);
  });

  it("parseDurationTargetInput rejects NaN (never 0)", () => {
    assert.equal(parseDurationTargetInput("60"), 60);
    assert.equal(parseDurationTargetInput(""), 30);
    assert.equal(parseDurationTargetInput("abc"), 30);
    assert.notEqual(parseDurationTargetInput("x"), 0);
  });

  it("parseDurationTargetInput rejects 0 / Infinity fallback", () => {
    assert.equal(parseDurationTargetInput("0"), 30);
    assert.equal(parseDurationTargetInput("-5"), 30);
    assert.equal(parseDurationTargetInput("Infinity"), 30);
    assert.equal(parseDurationTargetInput("45", Number.NaN), 45);
    assert.equal(parseDurationTargetInput("x", Number.POSITIVE_INFINITY), 30);
  });
});
