import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { unwrapList } from "./unwrapList.js";

describe("unwrapList", () => {
  it("accepts legacy bare arrays", () => {
    assert.deepEqual(unwrapList([{ id: 1 }]), [{ id: 1 }]);
  });

  it("unwraps M17 paginated items", () => {
    assert.deepEqual(
      unwrapList({ items: [{ id: "a" }], limit: 50, offset: 0, returned: 1, total: 1, hasMore: false }),
      [{ id: "a" }]
    );
  });

  it("returns empty for junk", () => {
    assert.deepEqual(unwrapList(null), []);
    assert.deepEqual(unwrapList({ error: "x" }), []);
  });
});
