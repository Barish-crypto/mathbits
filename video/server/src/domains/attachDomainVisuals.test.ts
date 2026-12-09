import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shouldAttachDomainVisuals } from "./attachDomainVisuals.js";
import { detectDomain } from "./registry.js";

describe("attachDomainVisuals Create wiring", () => {
  it("selects IMPLEMENTED math/physics/biology topics for Create domain path", () => {
    assert.equal(shouldAttachDomainVisuals("Hàm bậc hai y = x² − 2x − 3"), true);
    assert.equal(shouldAttachDomainVisuals("Chuyển động ném xiên"), true);
    assert.equal(shouldAttachDomainVisuals("Nhân bản DNA"), true);
    assert.equal(detectDomain("Hàm bậc hai y = x²").domainId, "mathematics");
    assert.equal(detectDomain("Ném xiên").domainId, "physics");
  });

  it("does not steal algorithm Create topics into domain path", () => {
    assert.equal(shouldAttachDomainVisuals("Merge Sort chia để trị"), false);
    assert.equal(shouldAttachDomainVisuals("Bubble Sort hoạt động thế nào"), false);
    assert.equal(shouldAttachDomainVisuals("BFS vs DFS"), false);
    assert.equal(shouldAttachDomainVisuals("Binary Search tìm kiếm nhị phân"), false);
  });

  it("rejects unsupported / empty topics", () => {
    assert.equal(shouldAttachDomainVisuals(""), false);
    assert.equal(shouldAttachDomainVisuals("Random lifestyle cafe tip"), false);
  });
});
