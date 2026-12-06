import type { ChannelBrandPack } from "./types.js";

/**
 * Brand pack — TikTok “Xàm nhưng có tâm”
 * Tone: mở đầu hơi xàm / đời thường → kết bằng tip chân thành, không clickbait độc.
 */
export const XAM_NHUNG_CO_TAM: ChannelBrandPack = {
  id: "xam-nhung-co-tam",
  displayName: "Xàm nhưng có tâm",
  language: "vi",
  tagline: "Nói chuyện hơi xàm — nhưng tip thì có tâm.",
  tone: {
    voice: [
      "Bạn thân kể chuyện: gần gũi, không diễn thuyết",
      "Hài nhẹ / tự chế giễu bản thân — không công kích người khác",
      "Sau punchline xàm luôn có 1 ý thật dùng được ngay",
      "Ngắn, rõ, nói như đang nhắn tin voice",
    ],
    do: [
      "Hook 1–2 câu hơi vô lý hoặc đời thường quá mức",
      "Lật sang tip cụ thể trong 5–8 giây",
      "Dùng ví dụ nhỏ (2 phút làm được)",
      "CTA ấm: save / follow phần tiếp — không ép",
      "Giọng VI tự nhiên, tránh jargon nặng",
    ],
    dont: [
      "Clickbait 'bác sĩ ghét' / '100% chắc chắn' / số liệu bịa",
      "Xàm độc, miệt thị, body-shame, politics nóng",
      "List 10 ý nhồi trong 60s — chỉ 1–2 tip sâu",
      "Giọng mentor cao ngạo hoặc quảng cáo cứng",
      "Promise giàu nhanh / chữa bệnh",
    ],
    energy: "warm-chaotic → sincere-clear",
  },
  visualStyleHint:
    "faceless vertical bright playful typography, warm contrast, silly-then-sincere B-roll, no faces",
  niches: [
    {
      id: "doi-thuong-meo",
      labelVi: "Đời thường & mẹo hơi xàm",
      audience: "Gen Z / đi làm sớm — cần tip nhanh, cười được",
      sampleTopics: [
        "Tại sao bạn hay quên mang sạc — và mẹo 10 giây",
        "Cách thoát họp zoom mà không mất mặt",
        "Thói quen sáng 'xàm' nhưng tỉnh táo hơn",
      ],
    },
    {
      id: "tien-tui",
      labelVi: "Tiền túi & chi tiêu có tâm",
      audience: "Người mới tự quản lý tiền, không thích finance nặng",
      sampleTopics: [
        "Tại sao cafe mang đi 'rẻ' lại đắt hơn bạn nghĩ",
        "Rule 24 giờ trước khi mua đồ 'cần gấp'",
        "Chia lương kiểu không hoàn hảo nhưng sống được",
      ],
    },
    {
      id: "nao-va-cam-xuc",
      labelVi: "Não bộ & cảm xúc nhẹ",
      audience: "Ai hay overthink, cần nhắc nhở chân thành",
      sampleTopics: [
        "Não bạn thích drama hơn giải pháp — đây là cách cắt",
        "Tại sao scroll đêm làm bạn 'đói' sáng hôm sau",
        "Một câu nói với bản thân khi sắp bỏ cuộc giữa chừng",
      ],
    },
    {
      id: "viec-lam-gen-z",
      labelVi: "Việc làm Gen Z (không toxic hustle)",
      audience: "Nhân viên văn phòng / fresher",
      sampleTopics: [
        "Cách trả lời 'em làm được không?' khi chưa chắc",
        "Inbox zero kiểu lười nhưng vẫn kịp deadline",
        "Họp 15 phút: câu hỏi duy nhất cần hỏi",
      ],
    },
    {
      id: "quan-he-nhe",
      labelVi: "Quan hệ nhẹ — nói thật không sến",
      audience: "Bạn bè / crush / đồng nghiệp gần",
      sampleTopics: [
        "Cách từ chối lời mời mà người kia không giận",
        "Tin nhắn 'oke' đang phá mối quan hệ thế nào",
        "Khi nào im lặng là có tâm hơn giải thích dài",
      ],
    },
  ],
  hooks: [
    {
      style: "xam_mo",
      templateVi: "Nghe xàm nha — nhưng {label} đang phá ngày bạn theo cách này.",
      example: "Nghe xàm nha — nhưng quên mang sạc đang phá ngày bạn theo cách này.",
    },
    {
      style: "doi_lap",
      templateVi: "Mọi người bảo {label} phải nghiêm túc. Mình thử cách hơi ngớ — hiệu quả hơn.",
      example: "Mọi người bảo quản lý tiền phải nghiêm túc. Mình thử cách hơi ngớ — hiệu quả hơn.",
    },
    {
      style: "tu_thu",
      templateVi: "Mình từng làm {label} kiểu drama. Giờ chỉ giữ 1 thói quen nhỏ.",
      example: "Mình từng làm việc kiểu drama. Giờ chỉ giữ 1 thói quen nhỏ.",
    },
    {
      style: "cau_hoi",
      templateVi: "Bạn có hay {label} rồi hối không? Ba giây nữa có mẹo cắt vòng đó.",
      example: "Bạn có hay mua đồ rồi hối không? Ba giây nữa có mẹo cắt vòng đó.",
    },
    {
      style: "list_nhanh",
      templateVi: "{label}: 1 ý xàm mở đầu, 1 tip có tâm — đủ dùng hôm nay.",
      example: "Inbox: 1 ý xàm mở đầu, 1 tip có tâm — đủ dùng hôm nay.",
    },
  ],
  scriptTemplates: [
    {
      id: "xam-lat-tip",
      nameVi: "Xàm mở → lật tip",
      beats: ["hook_xam", "doi_lap", "tip_that", "vi_du", "cta_am"],
      skeletonVi:
        "Nghe hơi xàm — nhưng {label} đang làm bạn chậm hơn bạn nghĩ. " +
        "Thật ra không cần kế hoạch 10 bước. Chỉ cần: {tipA} " +
        "Ví dụ nhỏ: {tipB} " +
        "Save clip này; follow Xàm nhưng có tâm để lấy tip thật, nói chuyện hơi xàm.",
      preferStyle: "curiosity",
    },
    {
      id: "tu-thu-co-tam",
      nameVi: "Tự thú → có tâm",
      beats: ["hook_xam", "tip_that", "vi_du", "cta_am"],
      skeletonVi:
        "Tuần trước mình suýt bỏ cuộc vì {label}. " +
        "Mình đổi cách: {tipA} Sau vài lần thử ngắn, {tipB} " +
        "Nếu bạn cũng đang kẹt, follow để đi tiếp cùng nhau — xàm một chút, có tâm một chút.",
      preferStyle: "storytelling",
    },
    {
      id: "hai-y-nho",
      nameVi: "Hai ý nhỏ đủ dùng",
      beats: ["hook_xam", "tip_that", "tip_that", "cta_am"],
      skeletonVi:
        "{label}: 2 ý cần nhớ — một ý xàm, một ý có tâm. " +
        "Một: {tipA} Hai: {tipB} " +
        "Follow để nhận thêm giải thích ngắn, dễ nhớ, không giảng đạo.",
      preferStyle: "educational",
    },
  ],
  ctaBank: [
    "Save lại — lần sau não drama thì mở clip này.",
    "Follow Xàm nhưng có tâm: tip thật, giọng hơi xàm.",
    "Comment 'có tâm' nếu bạn cũng từng làm sai kiểu này.",
    "Chia cho đứa bạn đang overthink hộ cái.",
  ],
  hashtagMix: [
    "#xamnhungcotam",
    "#meohangngay",
    "#genzvietnam",
    "#doisong",
    "#tipnhanh",
    "#noithat",
  ],
};

/** Default pilot topic for ~60s free-produce matching brand. */
export const XAM_PILOT_TOPIC =
  "Rule 24 giờ trước khi mua đồ 'cần gấp' — nghe xàm nhưng cứu ví";

export function isXamBrandHint(hint?: string): boolean {
  const h = (hint || "").toLowerCase();
  return (
    h.includes("xam-nhung-co-tam") ||
    h.includes("xàm nhưng có tâm") ||
    h.includes("xam nhung co tam") ||
    h.includes("silly-sincere") ||
    h.includes("xam_brand")
  );
}

function cycleIndex(index: number, length: number): number {
  if (!(length > 0)) return 0;
  const i = typeof index === "number" && Number.isFinite(index) ? Math.trunc(index) : 0;
  return ((i % length) + length) % length;
}

export function pickXamNicheTopic(index = 0): string {
  const all = XAM_NHUNG_CO_TAM.niches.flatMap((n) => n.sampleTopics);
  if (!all.length) return XAM_PILOT_TOPIC;
  return all[cycleIndex(index, all.length)]!;
}

export function renderXamHook(label: string, styleIndex = 0): string {
  const hooks = XAM_NHUNG_CO_TAM.hooks;
  const tpl = hooks[cycleIndex(styleIndex, hooks.length)]!;
  return tpl.templateVi.replace(/\{label\}/g, label).replace(/\{topic\}/g, label);
}

export function renderXamScript(opts: {
  label: string;
  tipA: string;
  tipB: string;
  templateId?: string;
}): { fullText: string; preferStyle: "curiosity" | "storytelling" | "educational"; templateId: string } {
  const tpl =
    XAM_NHUNG_CO_TAM.scriptTemplates.find((t) => t.id === opts.templateId) ||
    XAM_NHUNG_CO_TAM.scriptTemplates[0]!;
  const fullText = tpl.skeletonVi
    .replace(/\{label\}/g, opts.label)
    .replace(/\{tipA\}/g, opts.tipA)
    .replace(/\{tipB\}/g, opts.tipB);
  return { fullText, preferStyle: tpl.preferStyle, templateId: tpl.id };
}
