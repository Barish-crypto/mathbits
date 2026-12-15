/**
 * Visual grammar tổng quát M8.11: hình ảnh trực quan theo cơ chế học thuật
 * (Abigail 2026-12-15: bỏ đường mắt, thay bằng hình trực quan).
 * Mỗi cảnh chọn grammar theo claim/cơ chế của chính cảnh đó — tỷ trọng thì
 * cột/khối tỷ lệ, khóa mạng lưới thì nút kết nối, trượt giảm thì cột trượt —
 * không một grammar (timeline chấm tròn) cho mọi cảnh.
 */
export type VisualGrammar =
  | "flow" | "ratio_area" | "comparison" | "transformation" | "cycle"
  | "force_motion" | "structure" | "algorithm" | "timeline";

export const VISUAL_GRAMMARS: VisualGrammar[] = [
  "flow", "ratio_area", "comparison", "transformation", "cycle",
  "force_motion", "structure", "algorithm", "timeline",
];

/**
 * Thứ tự rule là thứ tự ưu tiên cơ chế: tỷ trọng/%/so sánh thắng mốc năm —
 * claim "giảm 58,62% ở 2024Q1 xuống 56,52% ở 2026Q2" là cột tỷ lệ trượt,
 * không phải timeline lịch sử (lỗi live COFER 2026-12-15: rule `năm \d`
 * thắng ratio_area nên 15 cảnh đều chấm timeline).
 */
const RULES: Array<[VisualGrammar, RegExp]> = [
  ["algorithm", /binary search|tìm kiếm nhị phân|sort|sắp xếp|algorithm|thuật toán|đệ quy|recursion|hash|graph|đồ thị/i],
  ["structure", /khóa mạng lưới|network lock|mạng lưới kết nối|kết nối mạng|nút mạng|cấu trúc|structure|lớp|layer|tế bào|cell|nguyên tử|atom|phân tử|molecule|kiến trúc/i],
  ["ratio_area", /tỷ trọng|tỉ trọng|tỷ lệ|tỉ lệ|phần trăm|percent|%|diện tích|area|lạm phát|inflation|lãi suất|interest|tăng giá|xác suất|probability|dự trữ|reserve share/i],
  ["comparison", /so sánh|compare|vs\.?|khác nhau|difference|lớn hơn|nhỏ hơn|gấp|trước.*sau|before.*after|ngưỡng|falsifier|bác bỏ/i],
  ["cycle", /chu trình|cycle|vòng lặp|tuần hoàn|mùa|season|orbit|quỹ đạo|dao động|oscillat/i],
  ["flow", /dòng chảy|dòng|flow|sóng|wave|ánh sáng|light|nhiệt|heat|điện|electric|nước|water|khí|gas|bức xạ|radiation|vi sóng|microwave|tán xạ|scatter/i],
  ["force_motion", /lực|force|gravity|trọng lực|gia tốc|acceleration|chuyển động|motion|ném|projectile|ma sát|friction/i],
  ["transformation", /biến đổi|transform|tan chảy|melt|đông đặc|bay hơi|evapor|phản ứng|reaction|trạng thái|state change/i],
  ["timeline", /lịch sử|history|thế kỷ|milestone|cột mốc|phát minh|invention|dòng thời gian/i],
];

export function chooseVisualGrammar(text: string): VisualGrammar {
  const t = String(text || "");
  for (const [grammar, re] of RULES) if (re.test(t)) return grammar;
  return "flow";
}

/**
 * Grammar từng cảnh theo claim của cảnh: cảnh nào cơ chế nấy. Khi nhiều
 * cảnh cùng một claim, xoay sang grammar bổ trợ đúng cơ chế (tỷ lệ ->
 * so sánh -> cấu trúc mạng) thay vì lặp một hình 15 lần.
 */
const COMPLEMENT: Partial<Record<VisualGrammar, VisualGrammar[]>> = {
  ratio_area: ["ratio_area", "comparison", "structure", "ratio_area"],
  comparison: ["comparison", "ratio_area", "structure"],
  structure: ["structure", "ratio_area", "comparison"],
  flow: ["flow", "transformation", "comparison"],
  transformation: ["transformation", "comparison", "flow"],
  cycle: ["cycle", "comparison", "structure", "cycle"],
  force_motion: ["force_motion", "comparison", "flow"],
  timeline: ["timeline", "comparison", "structure"],
  algorithm: ["algorithm", "comparison", "structure"],
};

export function chooseSceneVisualGrammar(
  claimText: string,
  sceneIndex: number,
  topicText = ""
): VisualGrammar {
  const base = chooseVisualGrammar(`${claimText} ${topicText}`);
  const seq = COMPLEMENT[base];
  if (!seq) return base;
  return seq[Math.abs(sceneIndex) % seq.length]!;
}

/** Grammar kế tiếp khi repair visual: đổi hẳn cách kể hình, không lật caption. */
export function nextVisualGrammar(current: VisualGrammar | undefined): VisualGrammar {
  const i = current ? VISUAL_GRAMMARS.indexOf(current) : -1;
  return VISUAL_GRAMMARS[(i + 1) % VISUAL_GRAMMARS.length]!;
}
