import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { finiteOr, nonNegativeIntOr, positiveIntOr } from "./finiteNumber.js";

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
});

describe("nonNegativeIntOr", () => {
  it("allows 0; rejects NaN/negative", () => {
    assert.equal(nonNegativeIntOr(0, 5), 0);
    assert.equal(nonNegativeIntOr("3", 5), 3);
    assert.equal(nonNegativeIntOr(Number.NaN, 5), 5);
    assert.equal(nonNegativeIntOr(-1, 5), 5);
  });
});
