import type { ChannelBrandPack } from "./types.js";

/**
 * Brand pack — "Sóng Ngầm Kinh Tế": kênh ẩn danh cho gói nội dung GHI
 * (kinh tế vĩ mô có nguồn + falsifier). Gói ghi-topic-package.v1 mặc định
 * đóng dấu brand này, không phải MathBits (issue #3, 2026-12-15).
 */
export const SONG_NGAM_KINH_TE: ChannelBrandPack = {
  id: "song-ngam-kinh-te",
  displayName: "Sóng Ngầm Kinh Tế",
  language: "vi",
  tagline: "Kinh tế vĩ mô có nguồn — số liệu, cơ chế, điều kiện bác bỏ.",
  tone: {
    voice: [
      "Điềm, rõ, như người trong nghề kể lại dòng chảy tiền",
      "Hook bằng con số có nguồn, payoff trả đúng lời hứa",
      "Phân biệt fact / suy luận / giả thuyết, nêu falsifier",
      "Không hô hào đầu tư, không hứa lợi nhuận",
    ],
    do: [
      "Mỗi claim kèm nguồn + vintage số liệu",
      "Hình trực quan đúng cơ chế: cột tỷ lệ, cân hai lớp, mạng lưới",
      "Nêu điều kiện làm luận điểm sai",
      "CTA nhẹ: lưu lại đối chiếu kỳ số liệu sau",
    ],
    dont: [
      "Khuyến nghị mua/bán, hứa lợi nhuận",
      "Số liệu không nguồn hoặc trộn vintage lặng lẽ",
      "Giật tít sụp đổ khi dữ kiện chỉ là mòn chậm",
      "Lộ mặt / tương tác khách hàng",
    ],
    energy: "calm-analytical",
  },
  visualStyleHint:
    "faceless vertical macro-economics explainer, proportional bars and network diagrams, gold/teal accent, no faces",
  niches: [
    {
      id: "macro-reserves",
      labelVi: "Dự trữ & tiền tệ toàn cầu",
      audience: "Người quan tâm kinh tế vĩ mô, vàng, đô la",
      sampleTopics: [
        "Vì sao đô la vẫn chiếm đa số dự trữ ngoại hối toàn cầu",
        "Ngân hàng trung ương mua vàng kỷ lục nói lên điều gì",
      ],
    },
    {
      id: "public-debt",
      labelVi: "Nợ công & lãi suất",
      audience: "Người theo dõi chính sách tiền tệ",
      sampleTopics: ["Nợ công tăng thì lãi suất bị ép thế nào"],
    },
  ],
  hooks: [
    {
      style: "doi_lap",
      templateVi: "Ai cũng nói {label} sắp sụp. Số liệu có nguồn kể câu chuyện khác.",
      example: "Ai cũng nói đô la sắp sụp. Số liệu IMF kể câu chuyện khác.",
    },
    {
      style: "cau_hoi",
      templateVi: "{label} đang mòn bao nhiêu mỗi năm, sau khi bóc lớp tỷ giá?",
      example: "Đô la đang mòn bao nhiêu mỗi năm, sau khi bóc lớp tỷ giá?",
    },
  ],
  scriptTemplates: [
    {
      id: "song-ngam-so-lieu",
      nameVi: "Số liệu → cơ chế → falsifier",
      beats: ["hook_xam", "doi_lap", "tip_that", "vi_du", "cta_am"],
      skeletonVi:
        "{tipA} Cơ chế thật nằm ở {label}. {tipB} Lưu lại đối chiếu kỳ số liệu sau cùng Sóng Ngầm Kinh Tế.",
      preferStyle: "educational",
    },
  ],
  ctaBank: [
    "Lưu lại, kỳ số liệu sau đối chiếu tiếp.",
    "Theo dõi Sóng Ngầm Kinh Tế để xem dòng tiền chảy ngầm.",
    "Bạn nghĩ ngưỡng nào làm luận điểm này sai? Comment nhé.",
  ],
  hashtagMix: ["#songngamkinhte", "#kinhte", "#vimo", "#dola", "#vang", "#taichinh"],
};
