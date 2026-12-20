import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chunkCaption, isCaptionChunkFragment } from "./designPlan.js";

// Regression job băng nổi 009982 + Vacuum 361f87: caption đáy thoại
// Piper bị cắt tại dấu phẩy thành mảnh ("Trong không khí,",
// "Giữ lại rõ rệt.", "Lúc."). Chunk phải là mệnh đề trọn khớp thoại.
const NARRATIONS = [
  "Băng lại nổi trên mặt nước.",
  "Phần lớn cục băng nằm dưới nước.",
  "Mạng hydro mở ra nhiều khoảng trống.",
  "Cá vẫn sống dưới lớp băng.",
  "Bên nào nhẹ hơn: băng hay nước lỏng?",
  "Mật độ băng 0,917 g/cm³ nhỏ hơn nước 1,000 g/cm³.",
  "Mật độ băng là 0,917 g/cm³. Mật độ nước là 1,000 g/cm³. " +
    "Băng nổi vì nhẹ hơn nước.",
  "Lông vũ bị lực cản giữ chậm lại.",
  "Thả lông vũ và búa xuống.",
  "Không còn không khí, vật nào trước?",
  "Lông vũ và búa chạm đất cùng lúc.",
  "Hai m triệt tiêu, còn gia tốc g.",
  // Câu cũ dài hơn cap: chunker không được cắt tại dấu phẩy ra mảnh.
  "Trong không khí, lông vũ bị lực cản giữ lại rõ rệt.",
  "Hút sạch không khí rồi thả lông vũ và búa cùng một lúc.",
];

describe("caption đáy chunk theo mệnh đề trọn", () => {
  it("re-chunk narration hai artifact không mảnh dấu phẩy/một từ", () => {
    for (const narration of NARRATIONS) {
      const chunks = chunkCaption(narration);
      assert.ok(chunks.length >= 1, narration);
      for (const chunk of chunks) {
        assert.ok(!/[,;:]$/.test(chunk), `${narration} -> ${chunk}`);
        assert.ok(chunk.split(/\s+/).length > 1, `${narration} -> ${chunk}`);
        assert.ok(!isCaptionChunkFragment(chunk), `${narration} -> ${chunk}`);
        assert.ok(chunk.split(/\s+/).length <= 8, chunk);
        assert.ok(chunk.length <= 52, chunk);
      }
    }
  });

  it("câu trọn 6-8 từ giữ một chunk, không vỡ chủ-vị (v3 băng nổi)", () => {
    // Artifact v3: "Phần lớn cục băng | Nằm dưới nước", "Mạng hydro
    // mở | Ra nhiều khoảng trống", "Bên nào nhẹ | Hơn..." — bonus
    // câu trọn phải phủ tới cap 8 từ, không chỉ <=5.
    for (const narration of [
      "Phần lớn cục băng nằm dưới nước.",
      "Mạng hydro mở ra nhiều khoảng trống.",
      "Bên nào nhẹ hơn: băng hay nước lỏng?",
      "Phần lớn băng nằm dưới nước.",
      // Vacuum v3: câu 8 từ không vỡ "lực cản | Giữ chậm lại" /
      // "triệt tiêu, còn | Gia tốc g".
      "Lông vũ bị lực cản giữ chậm lại.",
      "Hai m triệt tiêu, còn gia tốc g.",
      "Mạng hydro tạo nhiều khoảng trống.",
      "Băng hay nước lỏng nhẹ hơn?",
    ]) {
      assert.deepEqual(chunkCaption(narration), [narration], narration);
    }
    // Payoff mật độ: mỗi câu ngắn một cue, cue kết luận đứng sau số.
    assert.deepEqual(
      chunkCaption(
        "Mật độ băng là 0,917 g/cm³. Mật độ nước là 1,000 g/cm³. " +
          "Băng nổi vì nhẹ hơn nước."
      ),
      [
        "Mật độ băng là 0,917 g/cm³.",
        "Mật độ nước là 1,000 g/cm³.",
        "Băng nổi vì nhẹ hơn nước.",
      ]
    );
  });

  it("validator fragment chặn mảnh một từ và cụm giới từ dấu phẩy", () => {
    assert.equal(isCaptionChunkFragment("Lúc."), true);
    assert.equal(isCaptionChunkFragment("Trong không khí,"), true);
    assert.equal(isCaptionChunkFragment("Băng nhẹ hơn nước lỏng:"), true);
    assert.equal(isCaptionChunkFragment("Lông vũ bị lực cản giữ chậm lại."), false);
  });
});
