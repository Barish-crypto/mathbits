import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { numbersIn } from "./numbers.js";

describe("numbersIn (shared M8.11 implementation)", () => {
  it("decimal vi/en normalize to the same token", () => {
    assert.deepEqual(numbersIn("Vi sóng 2.45 GHz"), ["2.45"]);
    assert.deepEqual(numbersIn("Vi sóng 2,45 GHz"), ["2.45"]);
    assert.deepEqual(numbersIn("50.7% và 50,7%"), ["50.7", "50.7"]);
  });
  it("thousands separators vi/en", () => {
    assert.deepEqual(numbersIn("1.000.000 số"), ["1000000"]);
    assert.deepEqual(numbersIn("1,000,000 numbers"), ["1000000"]);
    assert.deepEqual(numbersIn("253 cặp trong 365 ngày"), ["253", "365"]);
  });
  it("mixed thousands + decimal, both orders", () => {
    assert.deepEqual(numbersIn("1.000,5"), ["1000.5"]);
    assert.deepEqual(numbersIn("1,000.5"), ["1000.5"]);
  });
  it("chemical subscripts are not quantity claims", () => {
    assert.deepEqual(numbersIn("H2O và CO2"), []);
    assert.deepEqual(numbersIn("H2O nặng 18 đơn vị"), ["18"]);
  });
  it("no numbers -> empty; order and duplicates kept", () => {
    assert.deepEqual(numbersIn("không có số"), []);
    assert.deepEqual(numbersIn("20 lần, 20 lần"), ["20", "20"]);
  });
});
