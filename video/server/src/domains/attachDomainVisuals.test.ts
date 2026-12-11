import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shouldAttachDomainVisuals } from "./attachDomainVisuals.js";
import { detectDomain } from "./registry.js";

describe("attachDomainVisuals Create wiring", () => {
  it("selects IMPLEMENTED math/physics/biology topics for Create domain path", () => {
    assert.equal(shouldAttachDomainVisuals("Hàm bậc hai y = x² − 2x − 3"), true);
    assert.equal(shouldAttachDomainVisuals("Chuyển động ném xiên"), true);
    assert.equal(shouldAttachDomainVisuals("Nhân bản DNA"), true);
    assert.equal(shouldAttachDomainVisuals("Forward pass mạng nơ-ron"), true);
    assert.equal(detectDomain("Hàm bậc hai y = x²").domainId, "mathematics");
    assert.equal(detectDomain("Ném xiên").domainId, "physics");
  });

  it("also wires EXPERIMENTAL / PARTIAL Create catalog topics", () => {
    assert.equal(shouldAttachDomainVisuals("Cấu trúc tế bào cơ bản"), true);
    assert.equal(shouldAttachDomainVisuals("Tỷ lệ kích thước hệ Mặt Trời"), true);
    assert.equal(shouldAttachDomainVisuals("Định luật Newton — lực và gia tốc"), true);
    assert.equal(shouldAttachDomainVisuals("Bảo toàn cơ năng"), true);
    assert.equal(shouldAttachDomainVisuals("Cấu trúc nguyên tử Bohr"), true);
    assert.equal(shouldAttachDomainVisuals("Bộ nhớ máy tính: cache và RAM"), true);
    assert.equal(shouldAttachDomainVisuals("Phân số và số thập phân trên đường thẳng số"), true);
    assert.equal(shouldAttachDomainVisuals("Phương trình bậc nhất một ẩn"), true);
    assert.equal(shouldAttachDomainVisuals("Bất phương trình bậc nhất một ẩn"), true);
    assert.equal(shouldAttachDomainVisuals("Hệ phương trình bậc nhất hai ẩn"), true);
    assert.equal(shouldAttachDomainVisuals("Căn bậc hai và căn bậc ba"), true);
    assert.equal(shouldAttachDomainVisuals("Lũy thừa với số mũ tự nhiên"), true);
    assert.equal(shouldAttachDomainVisuals("Đường tròn — bán kính và dây cung"), true);
    assert.equal(shouldAttachDomainVisuals("Góc và tam giác cơ bản"), true);
    assert.equal(shouldAttachDomainVisuals("Quan hệ trong tam giác — tổng các góc"), true);
    assert.equal(shouldAttachDomainVisuals("Đa thức một biến — cộng trừ nhân"), true);
    assert.equal(shouldAttachDomainVisuals("Đường thẳng song song và góc đồng vị"), true);
    assert.equal(shouldAttachDomainVisuals("Số hữu tỉ trên đường thẳng số"), true);
    assert.equal(shouldAttachDomainVisuals("Biểu thức số và thứ tự thực hiện phép tính"), true);
    assert.equal(shouldAttachDomainVisuals("Số tự nhiên và phép tính cơ bản"), true);
    assert.equal(shouldAttachDomainVisuals("Thu thập và biểu diễn dữ liệu thống kê"), true);
    assert.equal(shouldAttachDomainVisuals("Cấp số cộng và cấp số nhân"), true);
    assert.equal(shouldAttachDomainVisuals("Hệ thức lượng trong tam giác vuông"), true);
    assert.equal(shouldAttachDomainVisuals("Thống kê mô tả — số trung bình và phương sai"), true);
    assert.equal(shouldAttachDomainVisuals("Vectơ trong mặt phẳng"), true);
    assert.equal(shouldAttachDomainVisuals("Số phức và mặt phẳng phức"), true);
    assert.equal(shouldAttachDomainVisuals("Hàm số bậc nhất y = ax + b"), true);
    assert.equal(shouldAttachDomainVisuals("Số phức và mặt phẳng phức"), true);
    assert.equal(detectDomain("Tỷ lệ kích thước hệ Mặt Trời").conceptId, "solar_system_scale");
    assert.equal(detectDomain("Tỷ lệ kích thước hệ Mặt Trời").domainId, "astronomy");
    assert.equal(detectDomain("Bảo toàn cơ năng").conceptId, "energy_conservation");
    assert.equal(detectDomain("Phân số và số thập phân trên đường thẳng số").domainId, "mathematics");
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
