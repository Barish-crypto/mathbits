/**
 * Create topic catalog — all wireable subjects for VN secondary grades 6–12.
 * Only concepts with domain/algorithm engines (IMPLEMENTED / EXPERIMENTAL / PARTIAL).
 * UNSUPPORTED domains are omitted (no fake chips).
 */

export type SubjectId =
  | "algorithms"
  | "mathematics"
  | "physics"
  | "biology"
  | "chemistry"
  | "astronomy"
  | "computer_science";

export type SubjectEngine = "algorithm_viz" | "domain_viz";

export type ConceptMaturity = "implemented" | "experimental" | "partial";

/** Vietnamese secondary grades MathBits targets. */
export type GradeLevel = 6 | 7 | 8 | 9 | 10 | 11 | 12;

export const GRADE_LEVELS: readonly GradeLevel[] = [6, 7, 8, 9, 10, 11, 12];

export type SubjectTopic = {
  topic: string;
  engine: SubjectEngine;
  /** Inclusive VN grade band (lớp). */
  gradeMin: GradeLevel;
  gradeMax: GradeLevel;
  maturity: ConceptMaturity;
};

export type SubjectGroup = {
  id: SubjectId;
  labelVi: string;
  labelEn: string;
  blurbVi: string;
  blurbEn: string;
  topics: readonly SubjectTopic[];
};

export const CREATE_SUBJECT_GROUPS: readonly SubjectGroup[] = [
  {
    id: "algorithms",
    labelVi: "Thuật toán",
    labelEn: "Algorithms",
    blurbVi: "Board algorithm_viz — phù hợp CLB tin / lớp 8–12.",
    blurbEn: "algorithm_viz boards — club / grades 8–12.",
    topics: [
      { topic: "Bubble Sort hoạt động thế nào", engine: "algorithm_viz", gradeMin: 8, gradeMax: 12, maturity: "implemented" },
      { topic: "Binary Search tìm kiếm nhị phân", engine: "algorithm_viz", gradeMin: 9, gradeMax: 12, maturity: "implemented" },
      { topic: "Merge Sort chia để trị", engine: "algorithm_viz", gradeMin: 10, gradeMax: 12, maturity: "implemented" },
      { topic: "Quick Sort chia để trị", engine: "algorithm_viz", gradeMin: 10, gradeMax: 12, maturity: "implemented" },
      { topic: "Big O: O(n) vs O(n²)", engine: "algorithm_viz", gradeMin: 10, gradeMax: 12, maturity: "implemented" },
      { topic: "Stack vs Queue", engine: "algorithm_viz", gradeMin: 9, gradeMax: 12, maturity: "implemented" },
      { topic: "Hash map dùng để làm gì", engine: "algorithm_viz", gradeMin: 10, gradeMax: 12, maturity: "implemented" },
      { topic: "BFS vs DFS", engine: "algorithm_viz", gradeMin: 10, gradeMax: 12, maturity: "implemented" },
      { topic: "Recursion giải thích dễ", engine: "algorithm_viz", gradeMin: 10, gradeMax: 12, maturity: "implemented" },
      { topic: "Linked list vs array", engine: "algorithm_viz", gradeMin: 10, gradeMax: 12, maturity: "implemented" },
      { topic: "Gradient Descent là gì", engine: "algorithm_viz", gradeMin: 11, gradeMax: 12, maturity: "implemented" },
    ],
  },
  {
    id: "mathematics",
    labelVi: "Toán học",
    labelEn: "Mathematics",
    blurbVi: "Chương trình phổ thông VN lớp 6→12 (CTGDPT) — board domain_viz; nhiều mục còn thử nghiệm.",
    blurbEn: "VN secondary math curriculum grades 6→12 — domain_viz boards; many still experimental.",
    topics: [
      // —— Lớp 6 ——
      { topic: "Số tự nhiên và phép tính cơ bản", engine: "domain_viz", gradeMin: 6, gradeMax: 6, maturity: "partial" },
      { topic: "Phân số và số thập phân trên đường thẳng số", engine: "domain_viz", gradeMin: 6, gradeMax: 7, maturity: "partial" },
      { topic: "Tỉ lệ và phần trăm", engine: "domain_viz", gradeMin: 6, gradeMax: 7, maturity: "partial" },
      { topic: "Góc và tam giác cơ bản", engine: "domain_viz", gradeMin: 6, gradeMax: 7, maturity: "partial" },
      { topic: "Biểu thức số và thứ tự thực hiện phép tính", engine: "domain_viz", gradeMin: 6, gradeMax: 7, maturity: "partial" },
      // —— Lớp 7 ——
      { topic: "Số hữu tỉ trên đường thẳng số", engine: "domain_viz", gradeMin: 7, gradeMax: 7, maturity: "partial" },
      { topic: "Lũy thừa với số mũ tự nhiên", engine: "domain_viz", gradeMin: 7, gradeMax: 8, maturity: "partial" },
      { topic: "Đa thức một biến — cộng trừ nhân", engine: "domain_viz", gradeMin: 7, gradeMax: 8, maturity: "partial" },
      { topic: "Đường thẳng song song và góc đồng vị", engine: "domain_viz", gradeMin: 7, gradeMax: 8, maturity: "partial" },
      { topic: "Quan hệ trong tam giác — tổng các góc", engine: "domain_viz", gradeMin: 7, gradeMax: 8, maturity: "partial" },
      { topic: "Thu thập và biểu diễn dữ liệu thống kê", engine: "domain_viz", gradeMin: 7, gradeMax: 9, maturity: "partial" },
      // —— Lớp 8 ——
      { topic: "Phương trình bậc nhất một ẩn", engine: "domain_viz", gradeMin: 8, gradeMax: 9, maturity: "partial" },
      { topic: "Bất phương trình bậc nhất một ẩn", engine: "domain_viz", gradeMin: 8, gradeMax: 9, maturity: "partial" },
      { topic: "Hệ phương trình bậc nhất hai ẩn", engine: "domain_viz", gradeMin: 8, gradeMax: 10, maturity: "partial" },
      { topic: "Định lý Pythagore trong tam giác vuông", engine: "domain_viz", gradeMin: 8, gradeMax: 9, maturity: "partial" },
      { topic: "Đường tròn — bán kính và dây cung", engine: "domain_viz", gradeMin: 8, gradeMax: 9, maturity: "partial" },
      // —— Lớp 9 ——
      { topic: "Căn bậc hai và căn bậc ba", engine: "domain_viz", gradeMin: 9, gradeMax: 9, maturity: "partial" },
      { topic: "Hàm số bậc nhất y = ax + b", engine: "domain_viz", gradeMin: 9, gradeMax: 10, maturity: "partial" },
      { topic: "Hệ thức lượng trong tam giác vuông", engine: "domain_viz", gradeMin: 9, gradeMax: 10, maturity: "partial" },
      { topic: "Phương trình bậc hai một ẩn", engine: "domain_viz", gradeMin: 9, gradeMax: 10, maturity: "partial" },
      {
        topic: "Hàm bậc hai y = x² − 2x − 3",
        engine: "domain_viz",
        gradeMin: 9,
        gradeMax: 11,
        maturity: "implemented",
      },
      { topic: "Thể tích hình hộp chữ nhật và hình trụ", engine: "domain_viz", gradeMin: 9, gradeMax: 10, maturity: "partial" },
      // —— Lớp 10 ——
      { topic: "Mệnh đề logic và tập hợp", engine: "domain_viz", gradeMin: 10, gradeMax: 10, maturity: "partial" },
      { topic: "Bất phương trình bậc hai", engine: "domain_viz", gradeMin: 10, gradeMax: 11, maturity: "partial" },
      { topic: "Lượng giác cơ bản trong tam giác", engine: "domain_viz", gradeMin: 10, gradeMax: 11, maturity: "partial" },
      { topic: "Vectơ trong mặt phẳng", engine: "domain_viz", gradeMin: 10, gradeMax: 11, maturity: "partial" },
      { topic: "Thống kê mô tả — số trung bình và phương sai", engine: "domain_viz", gradeMin: 10, gradeMax: 12, maturity: "partial" },
      // —— Lớp 11 ——
      { topic: "Hàm số lượng giác và đồ thị", engine: "domain_viz", gradeMin: 11, gradeMax: 12, maturity: "partial" },
      { topic: "Phương trình lượng giác cơ bản", engine: "domain_viz", gradeMin: 11, gradeMax: 12, maturity: "partial" },
      { topic: "Cấp số cộng và cấp số nhân", engine: "domain_viz", gradeMin: 11, gradeMax: 11, maturity: "partial" },
      { topic: "Giới hạn dãy số và hàm số", engine: "domain_viz", gradeMin: 11, gradeMax: 12, maturity: "partial" },
      {
        topic: "Đạo hàm và tiếp tuyến của hàm bậc hai",
        engine: "domain_viz",
        gradeMin: 11,
        gradeMax: 12,
        maturity: "implemented",
      },
      { topic: "Ứng dụng đạo hàm khảo sát hàm số", engine: "domain_viz", gradeMin: 11, gradeMax: 12, maturity: "partial" },
      { topic: "Tổ hợp chỉnh hợp và xác suất", engine: "domain_viz", gradeMin: 11, gradeMax: 12, maturity: "partial" },
      { topic: "Quan hệ song song trong không gian", engine: "domain_viz", gradeMin: 11, gradeMax: 12, maturity: "partial" },
      // —— Lớp 12 ——
      {
        topic: "Tích phân xác định trên hàm bậc hai",
        engine: "domain_viz",
        gradeMin: 12,
        gradeMax: 12,
        maturity: "partial",
      },
      { topic: "Ứng dụng tích phân — diện tích và thể tích", engine: "domain_viz", gradeMin: 12, gradeMax: 12, maturity: "partial" },
      { topic: "Số phức và mặt phẳng phức", engine: "domain_viz", gradeMin: 12, gradeMax: 12, maturity: "partial" },
      { topic: "Khối đa diện và thể tích khối tròn xoay", engine: "domain_viz", gradeMin: 12, gradeMax: 12, maturity: "partial" },
      { topic: "Phương pháp tọa độ trong không gian", engine: "domain_viz", gradeMin: 12, gradeMax: 12, maturity: "partial" },
      { topic: "Xác suất có điều kiện", engine: "domain_viz", gradeMin: 12, gradeMax: 12, maturity: "partial" },
    ],
  },
  {
    id: "physics",
    labelVi: "Vật lý",
    labelEn: "Physics",
    blurbVi: "Cơ học phổ thông — một số board còn experimental.",
    blurbEn: "Secondary mechanics — some boards still experimental.",
    topics: [
      {
        topic: "Chuyển động ném xiên",
        engine: "domain_viz",
        gradeMin: 10,
        gradeMax: 12,
        maturity: "implemented",
      },
      {
        topic: "Định luật Newton — lực và gia tốc",
        engine: "domain_viz",
        gradeMin: 10,
        gradeMax: 11,
        maturity: "partial",
      },
      {
        topic: "Bảo toàn cơ năng",
        engine: "domain_viz",
        gradeMin: 10,
        gradeMax: 12,
        maturity: "partial",
      },
    ],
  },
  {
    id: "biology",
    labelVi: "Sinh học",
    labelEn: "Biology",
    blurbVi: "Tế bào (THCS) → DNA (THPT).",
    blurbEn: "Cell (middle) → DNA (high school).",
    topics: [
      {
        topic: "Cấu trúc tế bào cơ bản",
        engine: "domain_viz",
        gradeMin: 6,
        gradeMax: 9,
        maturity: "partial",
      },
      {
        topic: "Nhân bản DNA",
        engine: "domain_viz",
        gradeMin: 10,
        gradeMax: 12,
        maturity: "implemented",
      },
    ],
  },
  {
    id: "chemistry",
    labelVi: "Hóa học",
    labelEn: "Chemistry",
    blurbVi: "Phân tử / nguyên tử / liên kết — mức phổ thông.",
    blurbEn: "Molecule / atom / bond — secondary level.",
    topics: [
      {
        topic: "Phân tử nước H₂O",
        engine: "domain_viz",
        gradeMin: 8,
        gradeMax: 11,
        maturity: "implemented",
      },
      {
        topic: "Cấu trúc nguyên tử Bohr",
        engine: "domain_viz",
        gradeMin: 8,
        gradeMax: 10,
        maturity: "partial",
      },
      {
        topic: "Liên kết hóa học trong phân tử",
        engine: "domain_viz",
        gradeMin: 10,
        gradeMax: 11,
        maturity: "partial",
      },
    ],
  },
  {
    id: "astronomy",
    labelVi: "Thiên văn",
    labelEn: "Astronomy",
    blurbVi: "Tỷ lệ hệ Mặt Trời (THCS) → quỹ đạo tròn (THPT).",
    blurbEn: "Solar-system scale (middle) → circular orbit (high).",
    topics: [
      {
        topic: "Tỷ lệ kích thước hệ Mặt Trời",
        engine: "domain_viz",
        gradeMin: 6,
        gradeMax: 9,
        maturity: "partial",
      },
      {
        topic: "Quỹ đạo tròn hành tinh",
        engine: "domain_viz",
        gradeMin: 9,
        gradeMax: 12,
        maturity: "implemented",
      },
    ],
  },
  {
    id: "computer_science",
    labelVi: "Khoa học máy tính",
    labelEn: "Computer Science",
    blurbVi: "Minh họa mạng nơ-ron / bộ nhớ — lớp 11–12 / CLB.",
    blurbEn: "Neural / memory demos — grades 11–12 / club.",
    topics: [
      {
        topic: "Forward pass mạng nơ-ron",
        engine: "domain_viz",
        gradeMin: 11,
        gradeMax: 12,
        maturity: "implemented",
      },
      {
        topic: "Bộ nhớ máy tính: cache và RAM",
        engine: "domain_viz",
        gradeMin: 11,
        gradeMax: 12,
        maturity: "partial",
      },
    ],
  },
] as const;

/** Flat list for Home / legacy imports — order follows subject groups. */
export const ALGORITHM_TOPIC_SUGGESTIONS: readonly string[] = CREATE_SUBJECT_GROUPS.flatMap((g) =>
  g.topics.map((t) => t.topic)
);

export function clampGradeLevel(raw: unknown, fallback: GradeLevel = 10): GradeLevel {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const g = Math.round(n);
  if (g < 6) return 6;
  if (g > 12) return 12;
  return g as GradeLevel;
}

export function topicFitsGrade(topic: SubjectTopic, grade: GradeLevel): boolean {
  return grade >= topic.gradeMin && grade <= topic.gradeMax;
}

/** Groups with topics filtered to the selected grade (empty groups dropped). */
export function subjectGroupsForGrade(grade: GradeLevel): SubjectGroup[] {
  return CREATE_SUBJECT_GROUPS.map((g) => ({
    ...g,
    topics: g.topics.filter((t) => topicFitsGrade(t, grade)),
  })).filter((g) => g.topics.length > 0) as SubjectGroup[];
}

export function subjectGroupById(id: SubjectId): SubjectGroup | undefined {
  return CREATE_SUBJECT_GROUPS.find((g) => g.id === id);
}

export function findSubjectTopic(topic: string): SubjectTopic | undefined {
  const t = topic.trim();
  for (const g of CREATE_SUBJECT_GROUPS) {
    const hit = g.topics.find((x) => x.topic === t);
    if (hit) return hit;
  }
  return undefined;
}

export function findSubjectForTopic(topic: string): SubjectGroup | undefined {
  const t = topic.trim();
  if (!t) return undefined;
  return CREATE_SUBJECT_GROUPS.find((g) => g.topics.some((x) => x.topic === t));
}

export function subjectLabel(group: SubjectGroup, lang: "vi" | "en"): string {
  return lang === "en" ? group.labelEn : group.labelVi;
}

export function subjectBlurb(group: SubjectGroup, lang: "vi" | "en"): string {
  return lang === "en" ? group.blurbEn : group.blurbVi;
}

export function maturityLabel(m: ConceptMaturity, lang: "vi" | "en"): string {
  if (lang === "en") {
    if (m === "implemented") return "ready";
    if (m === "partial") return "partial";
    return "experimental";
  }
  if (m === "implemented") return "sẵn sàng";
  if (m === "partial") return "một phần";
  return "thử nghiệm";
}

export function gradeLabel(grade: GradeLevel, lang: "vi" | "en"): string {
  return lang === "en" ? `Grade ${grade}` : `Lớp ${grade}`;
}

/** Group topics under grade-band headings (for Create math curriculum UX). */
export function groupTopicsByGradeBand(
  topics: readonly SubjectTopic[],
  lang: "vi" | "en"
): Array<{ key: string; label: string; topics: SubjectTopic[] }> {
  const bands = new Map<string, SubjectTopic[]>();
  for (const t of topics) {
    const key = `${t.gradeMin}-${t.gradeMax}`;
    const list = bands.get(key) || [];
    list.push(t);
    bands.set(key, list);
  }
  return [...bands.entries()]
    .sort((a, b) => {
      const [amin] = a[0].split("-").map(Number);
      const [bmin] = b[0].split("-").map(Number);
      return amin - bmin || a[0].localeCompare(b[0]);
    })
    .map(([key, list]) => {
      const [gMin, gMax] = key.split("-").map(Number) as [GradeLevel, GradeLevel];
      const label =
        gMin === gMax
          ? gradeLabel(gMin, lang)
          : lang === "en"
            ? `Grades ${gMin}–${gMax}`
            : `Lớp ${gMin}–${gMax}`;
      return { key, label, topics: list };
    });
}

/** styleHint fragment for free-produce (VN secondary audience). */
export function buildGradeStyleHint(grade: GradeLevel, lang: "vi" | "en"): string {
  if (lang === "en") {
    return `audience: Vietnamese secondary school grade ${grade} (ages ~${grade + 5}–${grade + 6}); clear educational board; music_only; age-appropriate pacing`;
  }
  return `đối tượng: học sinh phổ thông Việt Nam lớp ${grade} (khoảng ${grade + 5}–${grade + 6} tuổi); bảng giáo dục rõ; music_only; nhịp phù hợp lứa tuổi`;
}
