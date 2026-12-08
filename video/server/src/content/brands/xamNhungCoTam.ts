import type { ChannelBrandPack } from "./types.js";

/**
 * Brand pack — TikTok “MathBits” (algorithm short explainers).
 * Internal id kept as `xam-nhung-co-tam` for preference / style compatibility.
 */
export const XAM_NHUNG_CO_TAM: ChannelBrandPack = {
  id: "xam-nhung-co-tam",
  displayName: "MathBits",
  language: "vi",
  tagline: "Thuật toán 15 giây — rõ, nhanh, nhớ được.",
  tone: {
    voice: [
      "Giảng ngắn như bạn học CS kể cho bạn mình",
      "Hook tò mò → định nghĩa đơn giản → 1 ví dụ",
      "Tránh jargon nặng; nếu dùng thì giải thích ngay",
      "Ngắn, rõ, nhịp TikTok",
    ],
    do: [
      "Hook 1–2 câu về thuật toán / độ phức tạp / cấu trúc dữ liệu",
      "Chỉ 1 ý chính mỗi clip",
      "Ví dụ nhỏ (mảng 4 phần tử, tìm kiếm 1 số…)",
      "CTA nhẹ: save / follow series thuật toán",
      "Giọng VI tự nhiên",
    ],
    dont: [
      "Clickbait 'hack phỏng vấn 100%' / số liệu bịa",
      "Nhồi 5 thuật toán trong một clip",
      "Giọng mentor cao ngạo",
      "Promise đậu phỏng vấn / giàu nhanh",
    ],
    energy: "curious → clear-educational",
  },
  visualStyleHint:
    "cinematic vertical algorithm diagram explainer, teal accent array bars and board overlays, deliberate camera move, no faces no portrait no lifestyle stock",
  niches: [
    {
      id: "sorting",
      labelVi: "Sorting",
      audience: "Người mới học CS / ôn phỏng vấn nhẹ",
      sampleTopics: [
        "Bubble Sort hoạt động thế nào",
        "Quick Sort chia để trị trong 15 giây",
        "Merge Sort vs Bubble Sort",
      ],
    },
    {
      id: "searching",
      labelVi: "Searching",
      audience: "Ai cần hiểu tìm kiếm cơ bản",
      sampleTopics: [
        "Binary Search trong 15 giây",
        "Linear Search khi nào đủ dùng",
        "Binary Search cần mảng đã sort",
      ],
    },
    {
      id: "complexity",
      labelVi: "Độ phức tạp",
      audience: "Người mới gặp Big O",
      sampleTopics: [
        "Big O: O(n) vs O(n²)",
        "O(1) nghĩa là gì",
        "Tại sao O(n log n) nhanh hơn O(n²)",
      ],
    },
    {
      id: "data-structures",
      labelVi: "Cấu trúc dữ liệu",
      audience: "Fresher / tự học",
      sampleTopics: [
        "Stack vs Queue",
        "Hash map dùng để làm gì",
        "Linked list vs array",
      ],
    },
    {
      id: "graphs-ml",
      labelVi: "Graph & ML cơ bản",
      audience: "Ai tò mò BFS/DFS / gradient",
      sampleTopics: [
        "BFS vs DFS",
        "Gradient Descent là gì",
        "Recursion giải thích dễ",
      ],
    },
  ],
  hooks: [
    {
      style: "xam_mo",
      templateVi: "Nghe đơn giản nha — nhưng {label} là thứ hay ra phỏng vấn.",
      example: "Nghe đơn giản nha — nhưng Binary Search là thứ hay ra phỏng vấn.",
    },
    {
      style: "doi_lap",
      templateVi: "Mọi người tưởng {label} phức tạp. Thực ra chỉ cần 1 hình dung này.",
      example: "Mọi người tưởng Big O phức tạp. Thực ra chỉ cần 1 hình dung này.",
    },
    {
      style: "tu_thu",
      templateVi: "Mình từng sợ {label}. Giờ giải thích được trong 15 giây.",
      example: "Mình từng sợ recursion. Giờ giải thích được trong 15 giây.",
    },
    {
      style: "cau_hoi",
      templateVi: "Bạn phân biệt được {label} chưa? Ba giây nữa có đáp án ngắn.",
      example: "Bạn phân biệt được Stack vs Queue chưa? Ba giây nữa có đáp án ngắn.",
    },
    {
      style: "list_nhanh",
      templateVi: "{label}: 1 ý mở, 1 tip nhớ lâu — đủ dùng hôm nay.",
      example: "Hash map: 1 ý mở, 1 tip nhớ lâu — đủ dùng hôm nay.",
    },
  ],
  scriptTemplates: [
    {
      id: "xam-lat-tip",
      nameVi: "Hook → giải thích thuật toán",
      beats: ["hook_xam", "doi_lap", "tip_that", "vi_du", "cta_am"],
      skeletonVi:
        "{tipA} Đó chính là {label}. {tipB} Follow MathBits để lấy clip thuật toán ngắn kiểu này.",
      preferStyle: "curiosity",
    },
    {
      id: "tu-thu-co-tam",
      nameVi: "Từng rối → giờ rõ",
      beats: ["hook_xam", "tip_that", "vi_du", "cta_am"],
      skeletonVi:
        "{label}: {tipA} {tipB} Follow MathBits nếu muốn bản ngắn hơn.",
      preferStyle: "storytelling",
    },
    {
      id: "hai-y-nho",
      nameVi: "Hai ý đủ nhớ",
      beats: ["hook_xam", "tip_that", "tip_that", "cta_am"],
      skeletonVi:
        "{label}. Một: {tipA} Hai: {tipB} Follow MathBits để series thuật toán tiếp.",
      preferStyle: "educational",
    },
  ],
  ctaBank: [
    "Save lại — lần sau ôn thuật toán mở clip này.",
    "Follow MathBits: thuật toán ngắn, nhớ được.",
    "Comment thuật toán bạn muốn clip tiếp.",
    "Chia cho bạn đang ôn CS / phỏng vấn.",
  ],
  hashtagMix: [
    "#mathbits",
    "#thuattoan",
    "#algorithms",
    "#hoclaptrinh",
    "#bigO",
    "#codingvietnam",
  ],
};

/** Default pilot topic for ~60s free-produce matching brand. */
export const XAM_PILOT_TOPIC =
  "Binary Search trong 15 giây — tại sao phải sort trước";

export function isXamBrandHint(hint?: string): boolean {
  const h = (hint || "").toLowerCase();
  return (
    h.includes("xam-nhung-co-tam") ||
    h.includes("xàm nhưng có tâm") ||
    h.includes("xam nhung co tam") ||
    h.includes("mathbits") ||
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
