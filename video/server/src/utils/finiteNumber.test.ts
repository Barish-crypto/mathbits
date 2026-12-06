import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { finiteOr, nonNegativeIntOr, parsePositiveDurationSec, positiveIntOr } from "./finiteNumber.js";

describe("finiteOr", () => {
  it("passes finite numbers", () => {
    assert.equal(finiteOr(4, 1), 4);
    assert.equal(finiteOr("12.5", 1), 12.5);
  });

  it("falls back on NaN / empty / null", () => {
    assert.equal(finiteOr(Number.NaN, 7), 7);
    assert.equal(finiteOr("nope", 7), 7);
    assert.equal(finiteOr(null, 7), 7);
    assert.equal(finiteOr("", 7), 7);
    assert.equal(finiteOr(undefined, 7), 7);
  });

  it("rejects non-finite fallback (never returns Infinity)", () => {
    assert.equal(finiteOr(Number.NaN, Number.POSITIVE_INFINITY), 0);
    assert.equal(finiteOr(null, Number.NaN), 0);
    assert.equal(finiteOr(5, Number.POSITIVE_INFINITY), 5);
  });
});

describe("positiveIntOr", () => {
  it("floors positive ints and rejects NaN/≤0", () => {
    assert.equal(positiveIntOr(12.9, 3), 12);
    assert.equal(positiveIntOr("8", 3), 8);
    assert.equal(positiveIntOr(Number.NaN, 3), 3);
    assert.equal(positiveIntOr(0, 3), 3);
    assert.equal(positiveIntOr(-2, 3), 3);
    assert.equal(positiveIntOr("abc", 3), 3);
  });

  it("rejects non-finite / non-positive fallback", () => {
    assert.equal(positiveIntOr(Number.NaN, Number.POSITIVE_INFINITY), 1);
    assert.equal(positiveIntOr("x", 0), 1);
    assert.equal(positiveIntOr("x", -3), 1);
  });
});

describe("nonNegativeIntOr", () => {
  it("allows 0; rejects NaN/negative", () => {
    assert.equal(nonNegativeIntOr(0, 5), 0);
    assert.equal(nonNegativeIntOr("3", 5), 3);
    assert.equal(nonNegativeIntOr(Number.NaN, 5), 5);
    assert.equal(nonNegativeIntOr(-1, 5), 5);
  });

  it("rejects non-finite fallback", () => {
    assert.equal(nonNegativeIntOr(Number.NaN, Number.NaN), 0);
    assert.equal(nonNegativeIntOr("x", Number.POSITIVE_INFINITY), 0);
  });
});

describe("parsePositiveDurationSec", () => {
  it("accepts positive finite durations", () => {
    assert.equal(parsePositiveDurationSec(12.5), 12.5);
    assert.equal(parsePositiveDurationSec("8.25"), 8.25);
  });

  it("returns 0 for NaN / ≤0 / missing", () => {
    assert.equal(parsePositiveDurationSec(Number.NaN), 0);
    assert.equal(parsePositiveDurationSec(0), 0);
    assert.equal(parsePositiveDurationSec(-1), 0);
    assert.equal(parsePositiveDurationSec("N/A"), 0);
    assert.equal(parsePositiveDurationSec(undefined), 0);
    assert.equal(parsePositiveDurationSec(null), 0);
    assert.equal(parsePositiveDurationSec(Number.POSITIVE_INFINITY), 0);
  });
});
