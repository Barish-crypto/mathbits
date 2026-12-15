/**
 * Visual grammar tổng quát M8.11: mọi chủ đề (kể cả generic/sourced/
 * explainer) đều có cảnh trực quan động dẫn mắt theo loại cơ chế.
 * Archetype riêng chỉ là tăng cường, không phải điều kiện đạt chuẩn;
 * concept-map hộp chữ tĩnh không còn là mặc định.
 */
export type VisualGrammar =
  | "flow" | "ratio_area" | "comparison" | "transformation" | "cycle"
  | "force_motion" | "structure" | "algorithm" | "timeline";

export const VISUAL_GRAMMARS: VisualGrammar[] = [
  "flow", "ratio_area", "comparison", "transformation", "cycle",
  "force_motion", "structure", "algorithm", "timeline",
];

const RULES: Array<[VisualGrammar, RegExp]> = [
  ["algorithm", /binary search|tìm kiếm nhị phân|sort|sắp xếp|algorithm|thuật toán|đệ quy|recursion|hash|graph|đồ thị/i],
  ["timeline", /lịch sử|history|năm \d{3,4}|thế kỷ|milestone|cột mốc|phát minh|invention/i],
  ["cycle", /chu trình|cycle|vòng lặp|tuần hoàn|mùa|season|orbit|quỹ đạo|dao động|oscillat/i],
  ["flow", /dòng|flow|sóng|wave|ánh sáng|light|nhiệt|heat|điện|electric|nước|water|khí|gas|bức xạ|radiation|vi sóng|microwave|tán xạ|scatter/i],
  ["force_motion", /lực|force|gravity|trọng lực|gia tốc|acceleration|chuyển động|motion|ném|projectile|ma sát|friction/i],
  ["ratio_area", /tỉ lệ|tỷ lệ|phần trăm|percent|%|diện tích|area|lạm phát|inflation|lãi suất|interest|tăng giá|xác suất|probability/i],
  ["comparison", /so sánh|compare|vs\.?|khác nhau|difference|lớn hơn|nhỏ hơn|trước.*sau|before.*after/i],
  ["transformation", /biến đổi|transform|tan chảy|melt|đông đặc|bay hơi|evapor|phản ứng|reaction|trạng thái|state change/i],
  ["structure", /cấu trúc|structure|lớp|layer|tế bào|cell|nguyên tử|atom|phân tử|molecule|kiến trúc/i],
];

export function chooseVisualGrammar(text: string): VisualGrammar {
  const t = String(text || "");
  for (const [grammar, re] of RULES) if (re.test(t)) return grammar;
  return "flow";
}

/** Grammar kế tiếp khi repair visual: đổi hẳn cách kể hình, không lật caption. */
export function nextVisualGrammar(current: VisualGrammar | undefined): VisualGrammar {
  const i = current ? VISUAL_GRAMMARS.indexOf(current) : -1;
  return VISUAL_GRAMMARS[(i + 1) % VISUAL_GRAMMARS.length]!;
}
