import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { expandPronunciation, prepareTtsText, viDecimalWords, viNumberWords } from "./pronunciation.js";

describe("phát âm kinh tế/COFER (Vương Voice)", () => {
  it("đọc số thập phân phần trăm thành chữ", () => {
    assert.equal(viDecimalWords("56,70"), "năm mươi sáu phẩy bảy mươi");
    assert.equal(viDecimalWords("20,6"), "hai mươi phẩy sáu");
    assert.equal(viNumberWords(2026), "hai nghìn không trăm hai mươi sáu");
    const out = expandPronunciation("Đô la chiếm 56,70% dự trữ, euro 20,60%.", "vi");
    assert.match(out, /năm mươi sáu phẩy bảy mươi phần trăm/);
    assert.match(out, /hai mươi phẩy sáu mươi phần trăm/);
    assert.doesNotMatch(out, /56,70|20,60/);
  });

  it("mở rộng USD/EUR/IMF/COFER và mốc quý", () => {
    const out = expandPronunciation("Theo IMF, COFER 2026Q2: USD giảm, EUR tăng.", "vi");
    assert.match(out, /i em ép/);
    assert.match(out, /cô phơ/);
    assert.match(out, /quý hai năm hai nghìn không trăm hai mươi sáu/);
    assert.match(out, /đô la Mỹ/);
    assert.match(out, /euro/);
    assert.doesNotMatch(out, /USD|EUR|IMF|COFER|2026Q2/);
  });

  it("đọc khoảng giá trị và đơn vị tỷ", () => {
    const out = expandPronunciation("Tỷ trọng trượt 58,62→56,52, quy mô 12,5 tỷ USD.", "vi");
    assert.match(out, /năm mươi tám phẩy sáu mươi hai xuống năm mươi sáu phẩy năm mươi hai/);
    assert.match(out, /mười hai phẩy năm tỷ đô la Mỹ/);
  });

  it("prepareTtsText giữ ngắt nghỉ khớp câu cho caption", () => {
    const out = prepareTtsText("Đô la chiếm 56,70% dự trữ ngoại hối. Euro chỉ chiếm 20,60%.", "vi");
    assert.match(out, /phần trăm dự trữ ngoại hối\. … Euro/);
  });
});
