import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { finiteOr } from "./finiteNumber.js";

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
