import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parsePageParams, slicePage, sqlLimitOffset } from "./listPagination.js";

describe("listPagination", () => {
  it("defaults limit 50 offset 0", () => {
    assert.deepEqual(parsePageParams({}), { limit: 50, offset: 0 });
  });

  it("clamps limit to max 200 and rejects NaN", () => {
    assert.equal(parsePageParams({ limit: "999" }).limit, 200);
    assert.equal(parsePageParams({ limit: "NaN" }).limit, 50);
    assert.equal(parsePageParams({ offset: "-3" }).offset, 0);
  });

  it("slicePage reports hasMore", () => {
    const rows = [1, 2, 3, 4, 5];
    const page = slicePage(rows, { limit: 2, offset: 0 });
    assert.deepEqual(page.items, [1, 2]);
    assert.equal(page.hasMore, true);
    const last = slicePage(rows, { limit: 2, offset: 4 });
    assert.deepEqual(last.items, [5]);
    assert.equal(last.hasMore, false);
  });

  it("sqlLimitOffset binds limit then offset", () => {
    assert.deepEqual(sqlLimitOffset({ limit: 10, offset: 20 }), {
      sql: " LIMIT ? OFFSET ?",
      params: [10, 20],
    });
  });
});
