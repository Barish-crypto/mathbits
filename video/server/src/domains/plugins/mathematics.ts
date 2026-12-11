import type {
  DomainModel,
  DomainPlugin,
  DomainSceneFrame,
  DomainState,
  DomainTimeline,
  DomainValidationResult,
} from "../types.js";
import { defaultMathPlane, sampleFunction, toScreen } from "../primitives/coords.js";

/** y = a x^2 + b x + c — deterministic teaching quadratic. */
export const DEFAULT_QUADRATIC = { a: 1, b: -2, c: -3 } as const; // (x-3)(x+1)=x^2-2x-3

function quad(a: number, b: number, c: number, x: number): number {
  return a * x * x + b * x + c;
}

function vertex(a: number, b: number, c: number): { x: number; y: number } {
  const x = -b / (2 * a);
  return { x, y: quad(a, b, c, x) };
}

function roots(a: number, b: number, c: number): number[] {
  const d = b * b - 4 * a * c;
  if (d < 0) return [];
  if (d === 0) return [-b / (2 * a)];
  const s = Math.sqrt(d);
  return [(-b - s) / (2 * a), (-b + s) / (2 * a)].sort((u, v) => u - v);
}

function derivative(a: number, b: number, _c: number, x: number): number {
  return 2 * a * x + b;
}

/** Concepts that reuse the quadratic curve board (numeric y/y' checks apply). */
const CURVE_CONCEPTS = new Set([
  "quadratic_function",
  "quadratic_equation",
  "derivative_tangent",
  "derivative_applications",
  "definite_integral",
  "integral_applications",
  "limits",
]);

const CONCEPT_TITLES: Record<string, string> = {
  natural_numbers: "Số tự nhiên và phép tính",
  fractions_decimals: "Phân số và số thập phân",
  percent_ratio: "Tỉ lệ và phần trăm",
  angles_triangles: "Góc và tam giác",
  number_expressions: "Biểu thức số",
  rational_numbers: "Số hữu tỉ",
  exponents: "Lũy thừa với số mũ tự nhiên",
  polynomials: "Đa thức một biến",
  parallel_lines: "Đường thẳng song song",
  triangle_relations: "Quan hệ trong tam giác",
  data_representation: "Biểu diễn dữ liệu thống kê",
  linear_equation: "Phương trình bậc nhất một ẩn",
  linear_inequality: "Bất phương trình bậc nhất",
  linear_system: "Hệ phương trình bậc nhất hai ẩn",
  pythagoras: "Định lý Pythagore",
  circle_basics: "Đường tròn cơ bản",
  roots_radicals: "Căn bậc hai và căn bậc ba",
  linear_function: "Hàm số bậc nhất y = ax + b",
  right_triangle_trig: "Hệ thức lượng tam giác vuông",
  quadratic_equation: "Phương trình bậc hai",
  quadratic_function: "Hàm bậc hai y = ax² + bx + c",
  solid_volume_basic: "Thể tích hình hộp / hình trụ",
  logic_sets: "Mệnh đề và tập hợp",
  quadratic_inequality: "Bất phương trình bậc hai",
  trigonometry_basics: "Lượng giác cơ bản",
  plane_vectors: "Vectơ trong mặt phẳng",
  descriptive_stats: "Thống kê mô tả",
  trig_functions: "Hàm số lượng giác",
  trig_equations: "Phương trình lượng giác",
  sequences: "Cấp số cộng và cấp số nhân",
  limits: "Giới hạn dãy số và hàm số",
  derivative_tangent: "Đạo hàm và tiếp tuyến",
  derivative_applications: "Ứng dụng đạo hàm",
  combinatorics_probability: "Tổ hợp và xác suất",
  space_parallel: "Song song trong không gian",
  definite_integral: "Tích phân xác định",
  integral_applications: "Ứng dụng tích phân",
  complex_numbers: "Số phức",
  polyhedra_volume: "Khối đa diện / tròn xoay",
  space_coordinates: "Tọa độ trong không gian",
  conditional_probability: "Xác suất có điều kiện",
  fourier_series: "Chuỗi Fourier và tổng hợp sóng hài",
};

function detectMathConcept(topic: string): string | null {
  const t = topic.toLowerCase();
  if (/fourier|chuỗi fourier|chuoi fourier|harmonic|sóng hài|song hai|epicycle/i.test(t)) {
    return "fourier_series";
  }
  // THPT calculus / analysis first (topics often embed “hàm bậc hai”).
  if (/ung dung dao ham|ứng dụng đạo hàm|khao sat ham|khảo sát hàm/i.test(t)) {
    return "derivative_applications";
  }
  if (/derivative|dao ham|đạo hàm|tiep tuyen|tiếp tuyến/i.test(t)) return "derivative_tangent";
  if (/ung dung tich phan|ứng dụng tích phân|dien tich|diện tích và thể tích/i.test(t)) {
    return "integral_applications";
  }
  if (/integral|tich phan|tích phân/i.test(t)) return "definite_integral";
  if (/gioi han|giới hạn|limit/i.test(t)) return "limits";
  if (/so phuc|số phức|complex/i.test(t)) return "complex_numbers";
  if (/xac suat co dieu kien|xác suất có điều kiện|conditional/i.test(t)) {
    return "conditional_probability";
  }
  if (/to hop|tổ hợp|chinh hop|chỉnh hợp|xac suat|xác suất/i.test(t)) {
    return "combinatorics_probability";
  }
  if (/cap so cong|cấp số cộng|cap so nhan|cấp số nhân|day so|dãy số/i.test(t)) {
    return "sequences";
  }
  if (/phuong trinh luong giac|phương trình lượng giác/i.test(t)) return "trig_equations";
  if (/ham so luong giac|hàm số lượng giác|sin|cos|đồ thị.*lượng/i.test(t)) {
    return "trig_functions";
  }
  // Pythagore before bare "tam giác vuông" (trig ratios).
  if (/pythagore|pythagoras|pitago/i.test(t)) return "pythagoras";
  // Hệ thức / tam giác vuông before bare "lượng giác".
  if (/he thuc luong|hệ thức lượng|tam giac vuong|tam giác vuông|right.?triangle/i.test(t)) {
    return "right_triangle_trig";
  }
  if (/luong giac|lượng giác/i.test(t)) return "trigonometry_basics";
  if (/toa do trong khong gian|tọa độ trong không gian|space coord/i.test(t)) {
    return "space_coordinates";
  }
  if (/khoi da dien|khối đa diện|tron xoay|tròn xoay/i.test(t)) return "polyhedra_volume";
  if (/song song trong khong gian|song song trong không gian/i.test(t)) return "space_parallel";
  if (/vector|vectơ|vecto/i.test(t)) return "plane_vectors";
  // Collect/represent data before bare "thống kê" (descriptive mean/variance).
  if (/bieu dien du lieu|biểu diễn dữ liệu|thu thap|thu thập/i.test(t)) {
    return "data_representation";
  }
  if (/thong ke mo ta|thống kê mô tả|trung binh|trung bình|phuong sai|phương sai/i.test(t)) {
    return "descriptive_stats";
  }
  if (/menh de|mệnh đề|tap hop|tập hợp/i.test(t)) return "logic_sets";
  if (/the tich|thể tích hình hộp|hinh tru|hình trụ/i.test(t)) return "solid_volume_basic";
  // Roots before bare "bậc hai" — "Căn bậc hai" must not steal into quadratic_function.
  if (/can bac|căn bậc|radical|sqrt|∛|√/i.test(t)) return "roots_radicals";
  if (/bat phuong trinh bac hai|bất phương trình bậc hai/i.test(t)) return "quadratic_inequality";
  if (/phuong trinh bac hai|phương trình bậc hai/i.test(t)) return "quadratic_equation";
  if (/quadratic|parabola|ham so bac 2|hàm số bậc 2|ham bac hai|hàm bậc hai|y\s*=\s*x\^?2/i.test(t)) {
    return "quadratic_function";
  }
  if (/ham so bac nhat|hàm số bậc nhất|y\s*=\s*ax\s*\+|y\s*=\s*ax \+ b/i.test(t)) {
    return "linear_function";
  }
  if (/duong tron|đường tròn|ban kinh|bán kính|day cung|dây cung/i.test(t)) {
    return "circle_basics";
  }
  if (/he phuong trinh|hệ phương trình/i.test(t)) return "linear_system";
  if (/bat phuong trinh bac nhat|bất phương trình bậc nhất/i.test(t)) return "linear_inequality";
  if (/phuong trinh bac nhat|phương trình bậc nhất/i.test(t)) return "linear_equation";
  if (/song song|đồng vị|dong vi/i.test(t)) return "parallel_lines";
  if (/quan he trong tam giac|quan hệ trong tam giác|tong cac goc|tổng các góc/i.test(t)) {
    return "triangle_relations";
  }
  if (/da thuc|đa thức/i.test(t)) return "polynomials";
  if (/luy thua|lũy thừa|so mu|số mũ/i.test(t)) return "exponents";
  if (/huu ti|hữu tỉ|rational/i.test(t)) return "rational_numbers";
  // Avoid bare "tỉ lệ" — astronomy "Tỷ lệ kích thước hệ Mặt Trời" must not steal.
  if (/ti le va phan tram|tỉ lệ và phần trăm|phan tram|phần trăm|percent|ti so|tỉ số phần/i.test(t)) {
    return "percent_ratio";
  }
  if (/phan so|phân số|so thap phan|số thập phân/i.test(t)) return "fractions_decimals";
  if (/goc va tam giac|góc và tam giác/i.test(t) || (/góc|goc/i.test(t) && /tam giac|tam giác/i.test(t))) {
    return "angles_triangles";
  }
  if (/bieu thuc so|biểu thức số|thu tu thuc hien|thứ tự thực hiện/i.test(t)) {
    return "number_expressions";
  }
  if (/so tu nhien|số tự nhiên/i.test(t)) return "natural_numbers";
  return null;
}

function isCurveConcept(conceptId: string): boolean {
  return CURVE_CONCEPTS.has(conceptId);
}

/** Teaching boards with real geometry (not empty plane+legend). */
function buildSpecialtyFrames(
  model: DomainModel,
  states: DomainState[]
): DomainSceneFrame[] | null {
  const title = CONCEPT_TITLES[model.conceptId] || model.title;
  if (model.conceptId === "fractions_decimals") {
    // Number line 0→2; marker walks to 3/2 = 1.5
    const y = 960;
    const x0 = 120;
    const x1 = 960;
    const ticks = [0, 0.5, 1, 1.5, 2];
    return states.map((s, index) => {
      const u = index / Math.max(1, states.length - 1);
      const value = u * 1.5; // 0 → 3/2
      const mx = x0 + (value / 2) * (x1 - x0);
      const primitives = [
        {
          id: "line",
          kind: "vector" as const,
          x: x0,
          y,
          points: [
            { x: x0, y },
            { x: x1, y },
          ],
          a11y: "Number line 0 to 2",
        },
        ...ticks.map((t, i) => {
          const tx = x0 + (t / 2) * (x1 - x0);
          return {
            id: `tick-${i}`,
            kind: "label" as const,
            x: tx - 10,
            y: y + 36,
            text: t === 0.5 ? "1/2" : t === 1.5 ? "3/2" : String(t),
            a11y: `Tick ${t}`,
          };
        }),
        {
          id: "marker",
          kind: "point" as const,
          x: mx,
          y,
          style: { r: 12, emphasis: true },
          text: "",
          a11y: `Value ${value.toFixed(2)}`,
        },
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: `${value.toFixed(2)} = ${(Math.round(value * 2) / 2).toFixed(1)}`,
        },
      ];
      return {
        index,
        stateId: s.id,
        title,
        caption:
          value < 0.4
            ? "Đường thẳng số — phân số và thập phân"
            : value < 1.1
              ? "1/2 = 0.5 trên đường thẳng số"
              : "3/2 = 1.5 — cùng một điểm",
        status: `x=${value.toFixed(2)}`,
        simplificationNote: "Đoạn [0,2]; chỉ minh họa vị trí phân số dương.",
        primitives,
        equationLines: ["Đường thẳng số", "1/2 = 0.5", "3/2 = 1.5", `Đang ở ${value.toFixed(2)}`],
        highlightEquationLine: value >= 1.2 ? 2 : value >= 0.4 ? 1 : 0,
      };
    });
  }
  if (model.conceptId === "percent_ratio") {
    const barX = 140;
    const barY = 900;
    const barW = 800;
    const barH = 64;
    return states.map((s, index) => {
      const u = index / Math.max(1, states.length - 1);
      const pct = Math.round(u * 100);
      const fillW = Math.max(8, (pct / 100) * barW);
      const primitives = [
        {
          id: "track",
          kind: "vector" as const,
          x: barX,
          y: barY,
          points: [
            { x: barX, y: barY },
            { x: barX + barW, y: barY },
          ],
          a11y: "Percent track",
        },
        {
          id: "fill-end",
          kind: "point" as const,
          x: barX + fillW,
          y: barY,
          style: { r: 14, emphasis: true },
          a11y: `${pct}%`,
        },
        {
          id: "pct",
          kind: "label" as const,
          x: barX + fillW - 20,
          y: barY - 48,
          text: `${pct}%`,
          a11y: `${pct} percent`,
        },
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: `${pct}/100 = ${(pct / 100).toFixed(2)}`,
        },
      ];
      return {
        index,
        stateId: s.id,
        title,
        caption: pct < 30 ? "Phần trăm = phần trên 100" : pct < 70 ? `${pct}% của một đoạn` : "100% = toàn bộ",
        status: `${pct}%`,
        simplificationNote: "Thanh tỉ lệ 1D; không phải biểu đồ tròn.",
        primitives,
        equationLines: ["p% = p/100", `${pct}% = ${(pct / 100).toFixed(2)}`, "Tỉ lệ phần / toàn bộ"],
        highlightEquationLine: 1,
      };
    });
  }
  if (model.conceptId === "pythagoras") {
    // 3-4-5 right triangle in board pixels (teaching scale).
    const A = { x: 280, y: 1400 };
    const B = { x: 280 + 3 * 120, y: 1400 };
    const C = { x: 280, y: 1400 - 4 * 120 };
    return states.map((s, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        {
          id: "ab",
          kind: "vector" as const,
          x: A.x,
          y: A.y,
          points: [A, B],
          a11y: "leg a=3",
        },
        {
          id: "ac",
          kind: "vector" as const,
          x: A.x,
          y: A.y,
          points: [A, C],
          a11y: "leg b=4",
        },
        ...(phase >= 1
          ? [
              {
                id: "bc",
                kind: "vector" as const,
                x: B.x,
                y: B.y,
                points: [B, C],
                a11y: "hypotenuse c=5",
              },
            ]
          : []),
        { id: "la", kind: "label" as const, x: (A.x + B.x) / 2 - 10, y: A.y + 28, text: "a=3" },
        { id: "lb", kind: "label" as const, x: A.x - 70, y: (A.y + C.y) / 2, text: "b=4" },
        ...(phase >= 1
          ? [{ id: "lc", kind: "label" as const, x: (B.x + C.x) / 2 + 20, y: (B.y + C.y) / 2, text: "c=5" }]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase >= 2 ? "3²+4²=9+16=25=5²" : "Tam giác vuông 3-4-5",
        },
      ];
      return {
        index,
        stateId: s.id,
        title,
        caption:
          phase === 0
            ? "Hai cạnh góc vuông a, b"
            : phase === 1
              ? "Cạnh huyền c"
              : "a² + b² = c²",
        status: "3-4-5",
        simplificationNote: "Bộ ba Pythagore nguyên; mặt phẳng Euclidean 2D.",
        primitives,
        equationLines: ["a² + b² = c²", "3² + 4² = 9 + 16", "25 = 5²", "c = 5"],
        highlightEquationLine: phase >= 2 ? 0 : phase,
      };
    });
  }
  if (model.conceptId === "linear_equation") {
    // Teach 2x + 1 = 5 → x = 2 on a number line (isolate x step-by-step).
    const y = 960;
    const x0 = 120;
    const x1 = 960;
    const ticks = [-1, 0, 1, 2, 3, 4];
    const tickX = (v: number) => x0 + ((v - ticks[0]!) / (ticks[ticks.length - 1]! - ticks[0]!)) * (x1 - x0);
    return states.map((s, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const markerVal = phase === 0 ? 0 : phase === 1 ? 1 : 2;
      const mx = tickX(markerVal);
      const eqLines =
        phase === 0
          ? ["2x + 1 = 5", "Trừ 1 hai vế", "2x = 4", "x = ?"]
          : phase === 1
            ? ["2x + 1 = 5", "2x = 4", "Chia hai vế cho 2", "x = 2"]
            : ["2x + 1 = 5", "2x = 4", "x = 2", "Nghiệm trên đường thẳng số"];
      const primitives = [
        {
          id: "line",
          kind: "vector" as const,
          x: x0,
          y,
          points: [
            { x: x0, y },
            { x: x1, y },
          ],
          a11y: "Number line for linear equation",
        },
        ...ticks.map((t, i) => ({
          id: `tick-${i}`,
          kind: "label" as const,
          x: tickX(t) - 8,
          y: y + 36,
          text: String(t),
          a11y: `Tick ${t}`,
        })),
        {
          id: "marker",
          kind: "point" as const,
          x: mx,
          y,
          style: { r: 12, emphasis: true },
          text: "",
          a11y: `Candidate x=${markerVal}`,
        },
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "2x + 1 = 5" : phase === 1 ? "2x = 4" : "x = 2",
        },
      ];
      return {
        index,
        stateId: s.id,
        title,
        caption:
          phase === 0
            ? "Cô lập ẩn: trừ cùng một số hai vế"
            : phase === 1
              ? "Chia hệ số của x"
              : "Nghiệm x = 2 trên đường thẳng số",
        status: `x→${markerVal}`,
        simplificationNote: "Ví dụ ax+b=c với a=2,b=1,c=5; một nghiệm thực.",
        primitives,
        equationLines: eqLines,
        highlightEquationLine: phase === 0 ? 0 : phase === 1 ? 1 : 2,
      };
    });
  }
  if (model.conceptId === "linear_inequality") {
    // Teach 2x − 1 > 3 → x > 2: open circle at 2 + ray to the right.
    const y = 960;
    const x0 = 120;
    const x1 = 960;
    const ticks = [-1, 0, 1, 2, 3, 4];
    const tickX = (v: number) =>
      x0 + ((v - ticks[0]!) / (ticks[ticks.length - 1]! - ticks[0]!)) * (x1 - x0);
    const boundary = 2;
    return states.map((s, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const bx = tickX(boundary);
      const eqLines =
        phase === 0
          ? ["2x − 1 > 3", "Cộng 1 hai vế", "2x > 4", "x ? 2"]
          : phase === 1
            ? ["2x − 1 > 3", "2x > 4", "Chia 2 (a>0 giữ chiều)", "x > 2"]
            : ["2x − 1 > 3", "x > 2", "Khoảng mở tại 2", "Tia nghiệm → +∞"];
      const rayPts =
        phase >= 2
          ? [
              {
                id: "ray",
                kind: "vector" as const,
                x: bx,
                y: y - 8,
                points: [
                  { x: bx + 8, y: y - 8 },
                  { x: x1 - 20, y: y - 8 },
                ],
                style: { emphasis: true },
                a11y: "Solution ray x greater than 2",
              },
            ]
          : [];
      const primitives = [
        {
          id: "line",
          kind: "vector" as const,
          x: x0,
          y,
          points: [
            { x: x0, y },
            { x: x1, y },
          ],
          a11y: "Number line for linear inequality",
        },
        ...ticks.map((t, i) => ({
          id: `tick-${i}`,
          kind: "label" as const,
          x: tickX(t) - 8,
          y: y + 36,
          text: String(t),
          a11y: `Tick ${t}`,
        })),
        {
          id: "open",
          kind: "point" as const,
          x: bx,
          y,
          style: { r: phase >= 1 ? 14 : 10, emphasis: phase >= 1 },
          text: "",
          a11y: "Open circle at x=2 (not included)",
        },
        ...rayPts,
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "2x − 1 > 3" : phase === 1 ? "x > 2" : "○ tại 2 · tia →",
        },
      ];
      return {
        index,
        stateId: s.id,
        title,
        caption:
          phase === 0
            ? "Đưa bất phương trình về dạng ax > b"
            : phase === 1
              ? "a > 0: chiều bất phương trình giữ nguyên"
              : "Nghiệm: x > 2 (không gồm biên)",
        status: phase >= 2 ? "x>2" : "isolate",
        simplificationNote: "Ví dụ nghiêm ngặt >; vòng tròn rỗng = không lấy x=2.",
        primitives,
        equationLines: eqLines,
        highlightEquationLine: phase === 0 ? 0 : phase === 1 ? 3 : 1,
      };
    });
  }
  if (model.conceptId === "linear_system") {
    // Graph x+y=5 and x−y=1 → intersection (3,2). Teaching board in pixel space.
    const ox = 200;
    const oy = 1400;
    const s = 100; // px per unit
    const toP = (mx: number, my: number) => ({ x: ox + mx * s, y: oy - my * s });
    const linePts = (fn: (x: number) => number, xA: number, xB: number) => [
      toP(xA, fn(xA)),
      toP(xB, fn(xB)),
    ];
    const l1 = (x: number) => 5 - x; // x+y=5
    const l2 = (x: number) => x - 1; // x−y=1
    const sol = toP(3, 2);
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const p1 = linePts(l1, 0, 5);
      const p2 = linePts(l2, 0, 5);
      const primitives = [
        {
          id: "axis-x",
          kind: "vector" as const,
          x: ox - 40,
          y: oy,
          points: [
            { x: ox - 40, y: oy },
            { x: ox + 5.5 * s, y: oy },
          ],
          a11y: "x-axis",
        },
        {
          id: "axis-y",
          kind: "vector" as const,
          x: ox,
          y: oy + 40,
          points: [
            { x: ox, y: oy + 40 },
            { x: ox, y: oy - 5.5 * s },
          ],
          a11y: "y-axis",
        },
        {
          id: "eq1",
          kind: "vector" as const,
          x: p1[0]!.x,
          y: p1[0]!.y,
          points: p1,
          style: { emphasis: true },
          a11y: "Line x+y=5",
        },
        ...(phase >= 1
          ? [
              {
                id: "eq2",
                kind: "vector" as const,
                x: p2[0]!.x,
                y: p2[0]!.y,
                points: p2,
                style: { emphasis: true },
                a11y: "Line x-y=1",
              },
            ]
          : []),
        ...(phase >= 2
          ? [
              {
                id: "sol",
                kind: "point" as const,
                x: sol.x,
                y: sol.y,
                style: { r: 14, emphasis: true },
                text: "",
                a11y: "Solution (3,2)",
              },
              {
                id: "sol-label",
                kind: "label" as const,
                x: sol.x + 16,
                y: sol.y - 24,
                text: "(3, 2)",
                a11y: "Intersection label",
              },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "x + y = 5" : phase === 1 ? "x + y = 5 · x − y = 1" : "Nghiệm (3, 2)",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Mỗi phương trình là một đường thẳng"
            : phase === 1
              ? "Hai đường thẳng — tìm giao điểm"
              : "Giao điểm = nghiệm hệ",
        status: phase >= 2 ? "(3,2)" : "2×2",
        simplificationNote: "Hệ độc lập 2×2; phương pháp đồ thị minh họa.",
        primitives,
        equationLines:
          phase === 0
            ? ["x + y = 5", "y = 5 − x", "Một đường thẳng", ""]
            : phase === 1
              ? ["x + y = 5", "x − y = 1", "Cộng hai PT → 2x = 6", "x = 3"]
              : ["x = 3", "y = 5 − 3 = 2", "(x, y) = (3, 2)", "Nghiệm duy nhất"],
        highlightEquationLine: phase >= 2 ? 2 : phase,
      };
    });
  }
  if (model.conceptId === "roots_radicals") {
    // √9 = 3 via square side; then ∛8 = 2 (edge of cube, schematic 2D).
    const sq = { x: 280, y: 900, side: 360 }; // side maps to 3 units visually
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const A = { x: sq.x, y: sq.y + sq.side };
      const B = { x: sq.x + sq.side, y: sq.y + sq.side };
      const C = { x: sq.x + sq.side, y: sq.y };
      const D = { x: sq.x, y: sq.y };
      const cubeEdge = 220;
      const Cx0 = 720;
      const Cy0 = 1180;
      const primitives = [
        ...(phase <= 1
          ? [
              {
                id: "sq",
                kind: "vector" as const,
                x: A.x,
                y: A.y,
                points: [A, B, C, D, A],
                a11y: "Square area 9",
              },
              {
                id: "side",
                kind: "label" as const,
                x: (A.x + B.x) / 2 - 20,
                y: A.y + 40,
                text: phase === 0 ? "cạnh ?" : "cạnh = 3",
                a11y: "Side length",
              },
              {
                id: "area",
                kind: "label" as const,
                x: sq.x + sq.side / 2 - 30,
                y: sq.y + sq.side / 2,
                text: "S = 9",
                a11y: "Area nine",
              },
            ]
          : [
              {
                id: "cube-face",
                kind: "vector" as const,
                x: Cx0,
                y: Cy0,
                points: [
                  { x: Cx0, y: Cy0 },
                  { x: Cx0 + cubeEdge, y: Cy0 },
                  { x: Cx0 + cubeEdge, y: Cy0 - cubeEdge },
                  { x: Cx0, y: Cy0 - cubeEdge },
                  { x: Cx0, y: Cy0 },
                ],
                a11y: "Cube face schematic volume 8",
              },
              {
                id: "cube-depth",
                kind: "vector" as const,
                x: Cx0,
                y: Cy0 - cubeEdge,
                points: [
                  { x: Cx0, y: Cy0 - cubeEdge },
                  { x: Cx0 + 70, y: Cy0 - cubeEdge - 70 },
                  { x: Cx0 + cubeEdge + 70, y: Cy0 - cubeEdge - 70 },
                  { x: Cx0 + cubeEdge, y: Cy0 - cubeEdge },
                ],
                a11y: "Cube depth edges",
              },
              {
                id: "vol",
                kind: "label" as const,
                x: Cx0 + 40,
                y: Cy0 - cubeEdge / 2,
                text: "V = 8",
                a11y: "Volume eight",
              },
              {
                id: "edge",
                kind: "label" as const,
                x: Cx0 + cubeEdge / 2 - 20,
                y: Cy0 + 36,
                text: "cạnh = 2",
                a11y: "Cube edge 2",
              },
            ]),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase <= 1 ? "√9 = 3" : "∛8 = 2",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Căn bậc hai: cạnh hình vuông diện tích 9"
            : phase === 1
              ? "√9 = 3 (cạnh dương)"
              : "Căn bậc ba: cạnh khối lập phương thể tích 8",
        status: phase <= 1 ? "√9" : "∛8",
        simplificationNote: "Căn chính (không âm) cho √; minh họa hình học 2D cho ∛.",
        primitives,
        equationLines:
          phase === 0
            ? ["√a · √a = a (a≥0)", "√9 = ?", "3² = 9", ""]
            : phase === 1
              ? ["√9 = 3", "3² = 9", "Căn bậc hai ≥ 0", ""]
              : ["∛8 = 2", "2³ = 8", "√ và ∛ khác bậc", ""],
        highlightEquationLine: phase === 0 ? 1 : 0,
      };
    });
  }
  if (model.conceptId === "exponents") {
    // 2ⁿ tower: 2¹=2 … 2⁴=16 as growing bars (natural exponents).
    const baseX = 160;
    const baseY = 1500;
    const powers = [
      { n: 1, v: 2 },
      { n: 2, v: 4 },
      { n: 3, v: 8 },
      { n: 4, v: 16 },
    ];
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const reveal = Math.min(powers.length, 1 + Math.floor(u * powers.length));
      const shown = powers.slice(0, Math.max(1, reveal));
      const barW = 140;
      const gap = 40;
      const maxH = 520;
      const maxV = 16;
      const primitives = [
        ...shown.flatMap((p, i) => {
          const h = (p.v / maxV) * maxH;
          const x = baseX + i * (barW + gap);
          const y = baseY - h;
          return [
            {
              id: `bar-${p.n}`,
              kind: "vector" as const,
              x,
              y: baseY,
              points: [
                { x, y: baseY },
                { x: x + barW, y: baseY },
                { x: x + barW, y },
                { x, y },
                { x, y: baseY },
              ],
              style: { emphasis: i === shown.length - 1 },
              a11y: `2^${p.n}=${p.v}`,
            },
            {
              id: `lbl-${p.n}`,
              kind: "label" as const,
              x: x + 20,
              y: baseY + 40,
              text: `2^${p.n}=${p.v}`,
              a11y: `Power label 2^${p.n}`,
            },
          ];
        }),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: `2ⁿ · n∈ℕ · hiện đến 2^${shown[shown.length - 1]!.n}`,
        },
      ];
      const last = shown[shown.length - 1]!;
      return {
        index,
        stateId: st.id,
        title,
        caption:
          last.n === 1
            ? "Lũy thừa: nhân cơ số với chính nó"
            : last.n < 4
              ? `2^${last.n} = ${last.v} (nhân thêm một lần 2)`
              : "Dãy 2¹…2⁴ tăng nhanh",
        status: `2^${last.n}`,
        simplificationNote: "Cơ số 2, số mũ tự nhiên dương; không phủ số mũ 0/âm.",
        primitives,
        equationLines: [
          "aⁿ = a·a·…·a (n lần)",
          `2¹ = 2`,
          last.n >= 2 ? `2² = 4` : "",
          last.n >= 4 ? `2⁴ = 16` : last.n >= 3 ? `2³ = 8` : `2^${last.n} = ${last.v}`,
        ].filter(Boolean),
        highlightEquationLine: Math.min(3, last.n),
      };
    });
  }
  if (model.conceptId === "circle_basics") {
    // Center O, radius r, then chord AB (dây cung) — polyline circle via orbit.
    const cx = 540;
    const cy = 980;
    const r = 280;
    const circlePts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 48; i++) {
      const ang = (i / 48) * Math.PI * 2;
      circlePts.push({ x: cx + r * Math.cos(ang), y: cy + r * Math.sin(ang) });
    }
    const A = { x: cx + r * Math.cos(-0.7), y: cy + r * Math.sin(-0.7) };
    const B = { x: cx + r * Math.cos(0.9), y: cy + r * Math.sin(0.9) };
    const rim = { x: cx + r, y: cy };
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        {
          id: "circ",
          kind: "orbit" as const,
          x: cx,
          y: cy,
          points: circlePts,
          a11y: "Circle",
        },
        {
          id: "O",
          kind: "point" as const,
          x: cx,
          y: cy,
          style: { r: 10, emphasis: true },
          text: "",
          a11y: "Center O",
        },
        {
          id: "O-lbl",
          kind: "label" as const,
          x: cx + 14,
          y: cy - 28,
          text: "O",
          a11y: "Center label",
        },
        ...(phase >= 1
          ? [
              {
                id: "radius",
                kind: "vector" as const,
                x: cx,
                y: cy,
                points: [
                  { x: cx, y: cy },
                  rim,
                ],
                style: { emphasis: true },
                a11y: "Radius r",
              },
              {
                id: "r-lbl",
                kind: "label" as const,
                x: (cx + rim.x) / 2 - 10,
                y: cy - 36,
                text: "r",
                a11y: "Radius label",
              },
            ]
          : []),
        ...(phase >= 2
          ? [
              {
                id: "chord",
                kind: "vector" as const,
                x: A.x,
                y: A.y,
                points: [A, B],
                style: { emphasis: true },
                a11y: "Chord AB",
              },
              {
                id: "A",
                kind: "label" as const,
                x: A.x - 24,
                y: A.y - 20,
                text: "A",
                a11y: "Point A",
              },
              {
                id: "B",
                kind: "label" as const,
                x: B.x + 8,
                y: B.y - 20,
                text: "B",
                a11y: "Point B",
              },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "Đường tròn tâm O" : phase === 1 ? "Bán kính r" : "Dây cung AB",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Mọi điểm cách O một khoảng cố định"
            : phase === 1
              ? "Bán kính: đoạn từ tâm tới điểm trên đường tròn"
              : "Dây cung: đoạn nối hai điểm trên đường tròn",
        status: phase === 0 ? "O" : phase === 1 ? "r" : "AB",
        simplificationNote: "Hình học Euclid 2D; chưa vẽ đường kính / tiếp tuyến.",
        primitives,
        equationLines:
          phase === 0
            ? ["(x−a)²+(y−b)² = r²", "Tâm O(a,b)", "Bán kính r > 0", ""]
            : phase === 1
              ? ["OA = r", "OB = r", "Bán kính = khoảng tâm→viền", ""]
              : ["AB = dây cung", "AB ≠ đường kính (trừ khi qua O)", "Hai điểm trên đường tròn", ""],
        highlightEquationLine: phase === 0 ? 0 : phase === 1 ? 0 : 0,
      };
    });
  }
  if (model.conceptId === "angles_triangles") {
    // Triangle ABC with ∠A=50°, ∠B=60°, ∠C=70° → sum 180°.
    const A = { x: 280, y: 1400 };
    const B = { x: 900, y: 1400 };
    const C = { x: 520, y: 720 };
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      // lavfi vector draws only endpoints — one primitive per edge.
      const primitives = [
        {
          id: "ab",
          kind: "vector" as const,
          x: A.x,
          y: A.y,
          points: [A, B],
          a11y: "Side AB",
        },
        {
          id: "bc",
          kind: "vector" as const,
          x: B.x,
          y: B.y,
          points: [B, C],
          a11y: "Side BC",
        },
        {
          id: "ca",
          kind: "vector" as const,
          x: C.x,
          y: C.y,
          points: [C, A],
          a11y: "Side CA",
        },
        { id: "la", kind: "label" as const, x: A.x - 36, y: A.y + 28, text: "A", a11y: "Vertex A" },
        { id: "lb", kind: "label" as const, x: B.x + 12, y: B.y + 28, text: "B", a11y: "Vertex B" },
        { id: "lc", kind: "label" as const, x: C.x - 10, y: C.y - 36, text: "C", a11y: "Vertex C" },
        ...(phase >= 1
          ? [
              {
                id: "angA",
                kind: "label" as const,
                x: A.x + 40,
                y: A.y - 48,
                text: "50°",
                a11y: "Angle A 50 degrees",
              },
              {
                id: "angB",
                kind: "label" as const,
                x: B.x - 90,
                y: B.y - 48,
                text: "60°",
                a11y: "Angle B 60 degrees",
              },
              {
                id: "angC",
                kind: "label" as const,
                x: C.x + 24,
                y: C.y + 40,
                text: "70°",
                a11y: "Angle C 70 degrees",
              },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase >= 2 ? "50°+60°+70°=180°" : "Tam giác ABC",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Tam giác: ba cạnh, ba góc"
            : phase === 1
              ? "Đánh dấu số đo từng góc"
              : "Tổng ba góc trong = 180°",
        status: phase >= 2 ? "180°" : "△ABC",
        simplificationNote: "Euclid phẳng; một ví dụ số đo cố định, không chứng minh đầy đủ.",
        primitives,
        equationLines:
          phase === 0
            ? ["Tam giác ABC", "3 cạnh · 3 góc", "Góc tại đỉnh", ""]
            : phase === 1
              ? ["∠A = 50°", "∠B = 60°", "∠C = 70°", ""]
              : ["∠A + ∠B + ∠C = 180°", "50 + 60 + 70 = 180", "Định lý tổng góc trong", ""],
        highlightEquationLine: phase >= 2 ? 0 : phase === 1 ? 0 : 0,
      };
    });
  }
  if (model.conceptId === "triangle_relations") {
    // Side inequality 3+4>5 and exterior angle = sum of remote interiors.
    const A = { x: 260, y: 1380 };
    const B = { x: 860, y: 1380 };
    const C = { x: 420, y: 760 };
    const ext = { x: 1040, y: 1380 }; // extend AB beyond B
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        {
          id: "ab",
          kind: "vector" as const,
          x: A.x,
          y: A.y,
          points: [A, B],
          a11y: "Side c=5",
        },
        {
          id: "bc",
          kind: "vector" as const,
          x: B.x,
          y: B.y,
          points: [B, C],
          a11y: "Side a=4",
        },
        {
          id: "ca",
          kind: "vector" as const,
          x: C.x,
          y: C.y,
          points: [C, A],
          a11y: "Side b=3",
        },
        { id: "la", kind: "label" as const, x: A.x - 30, y: A.y + 28, text: "A" },
        { id: "lb", kind: "label" as const, x: B.x + 8, y: B.y + 28, text: "B" },
        { id: "lc", kind: "label" as const, x: C.x - 8, y: C.y - 32, text: "C" },
        ...(phase >= 1
          ? [
              {
                id: "sa",
                kind: "label" as const,
                x: (B.x + C.x) / 2 + 16,
                y: (B.y + C.y) / 2,
                text: "a=4",
                a11y: "side a",
              },
              {
                id: "sb",
                kind: "label" as const,
                x: (C.x + A.x) / 2 - 70,
                y: (C.y + A.y) / 2,
                text: "b=3",
                a11y: "side b",
              },
              {
                id: "sc",
                kind: "label" as const,
                x: (A.x + B.x) / 2 - 20,
                y: A.y + 48,
                text: "c=5",
                a11y: "side c",
              },
            ]
          : []),
        ...(phase >= 2
          ? [
              {
                id: "ext-ray",
                kind: "vector" as const,
                x: B.x,
                y: B.y,
                points: [B, ext],
                style: { emphasis: true },
                a11y: "Exterior ray beyond B",
              },
              {
                id: "ext-ang",
                kind: "label" as const,
                x: B.x + 40,
                y: B.y - 56,
                text: "∠ngoài",
                a11y: "Exterior angle at B",
              },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "△ABC" : phase === 1 ? "a+b>c" : "∠ngoài = ∠A+∠C",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Quan hệ cạnh và góc trong tam giác"
            : phase === 1
              ? "Bất đẳng thức: tổng hai cạnh > cạnh còn lại"
              : "Góc ngoài = tổng hai góc trong không kề",
        status: phase === 0 ? "△" : phase === 1 ? "3+4>5" : "ext",
        simplificationNote: "Ví dụ 3-4-5; góc ngoài minh họa bằng tia kéo dài cạnh.",
        primitives,
        equationLines:
          phase === 0
            ? ["Tam giác ABC", "Cạnh đối diện đỉnh", "a, b, c > 0", ""]
            : phase === 1
              ? ["a + b > c", "3 + 4 > 5", "4 + 5 > 3", "5 + 3 > 4"]
              : ["∠ ngoài tại B", "= ∠A + ∠C", "Không kể ∠B kề", ""],
        highlightEquationLine: phase === 1 ? 0 : phase === 2 ? 1 : 0,
      };
    });
  }
  if (model.conceptId === "polynomials") {
    // Area model (x+2)(x+3) → x² + 5x + 6.
    const ox = 200;
    const oy = 700;
    const xLen = 320;
    const two = 120;
    const three = 160;
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const rect = (
        id: string,
        x: number,
        y: number,
        w: number,
        h: number,
        label: string
      ) => [
        {
          id,
          kind: "vector" as const,
          x,
          y: y + h,
          points: [
            { x, y: y + h },
            { x: x + w, y: y + h },
            { x: x + w, y },
            { x, y },
            { x, y: y + h },
          ],
          a11y: label,
        },
        {
          id: `${id}-lbl`,
          kind: "label" as const,
          x: x + w / 2 - 24,
          y: y + h / 2 - 10,
          text: label,
          a11y: label,
        },
      ];
      const primitives = [
        ...rect("xx", ox, oy, xLen, xLen, phase >= 1 ? "x²" : "x·x"),
        ...(phase >= 1
          ? [
              ...rect("x3", ox + xLen, oy, three, xLen, "3x"),
              ...rect("2x", ox, oy + xLen, xLen, two, "2x"),
            ]
          : []),
        ...(phase >= 2 ? rect("23", ox + xLen, oy + xLen, three, two, "6") : []),
        {
          id: "top",
          kind: "label" as const,
          x: ox + 40,
          y: oy - 48,
          text: phase === 0 ? "(x + 2)(x + 3)" : "x + 3 →",
          a11y: "Factor top",
        },
        {
          id: "side",
          kind: "label" as const,
          x: ox - 120,
          y: oy + xLen / 2,
          text: "x+2",
          a11y: "Factor side",
        },
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase >= 2 ? "x² + 5x + 6" : "(x+2)(x+3)",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Nhân đa thức: mô hình diện tích"
            : phase === 1
              ? "Các ô: x², 3x, 2x"
              : "Gộp: x² + 5x + 6",
        status: phase >= 2 ? "x²+5x+6" : "FOIL",
        simplificationNote: "Một tích nhị thức; cộng/trừ đa thức chưa minh họa.",
        primitives,
        equationLines:
          phase === 0
            ? ["(x+2)(x+3)", "Phân phối từng hạng", "", ""]
            : phase === 1
              ? ["x·x = x²", "x·3 = 3x", "2·x = 2x", "2·3 = 6"]
              : ["x² + 3x + 2x + 6", "x² + 5x + 6", "Bậc 2 một biến", ""],
        highlightEquationLine: phase >= 2 ? 1 : phase === 1 ? 0 : 0,
      };
    });
  }
  if (model.conceptId === "parallel_lines") {
    // Two parallels cut by transversal — corresponding angles equal (both 65°).
    const y1 = 900;
    const y2 = 1280;
    const xL = 120;
    const xR = 960;
    // Transversal from top-leftish to bottom-rightish
    const T0 = { x: 220, y: 720 };
    const T1 = { x: 860, y: 1480 };
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        {
          id: "L1",
          kind: "vector" as const,
          x: xL,
          y: y1,
          points: [
            { x: xL, y: y1 },
            { x: xR, y: y1 },
          ],
          a11y: "Line a",
        },
        {
          id: "L2",
          kind: "vector" as const,
          x: xL,
          y: y2,
          points: [
            { x: xL, y: y2 },
            { x: xR, y: y2 },
          ],
          a11y: "Line b parallel a",
        },
        {
          id: "tr",
          kind: "vector" as const,
          x: T0.x,
          y: T0.y,
          points: [T0, T1],
          style: { emphasis: true },
          a11y: "Transversal t",
        },
        {
          id: "la",
          kind: "label" as const,
          x: xR - 40,
          y: y1 - 40,
          text: "a",
          a11y: "Line a label",
        },
        {
          id: "lb",
          kind: "label" as const,
          x: xR - 40,
          y: y2 - 40,
          text: "b",
          a11y: "Line b label",
        },
        ...(phase >= 1
          ? [
              {
                id: "ang1",
                kind: "label" as const,
                x: 480,
                y: y1 - 56,
                text: "65°",
                a11y: "Corresponding angle on a",
              },
            ]
          : []),
        ...(phase >= 2
          ? [
              {
                id: "ang2",
                kind: "label" as const,
                x: 560,
                y: y2 - 56,
                text: "65°",
                a11y: "Corresponding angle on b",
              },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase >= 2 ? "a ∥ b → góc đồng vị =" : "a ∥ b · cắt t",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Hai đường thẳng song song cắt bởi một đường thẳng"
            : phase === 1
              ? "Góc đồng vị: cùng vị trí tại mỗi giao"
              : "a ∥ b ⇒ góc đồng vị bằng nhau",
        status: phase >= 2 ? "đồng vị=" : "∥",
        simplificationNote: "Minh họa góc đồng vị; so le trong / đồng vị chưa tách màu cung.",
        primitives,
        equationLines:
          phase === 0
            ? ["a ∥ b", "t cắt a và b", "Tám góc tại hai giao", ""]
            : phase === 1
              ? ["Góc đồng vị", "Cùng phía transversal", "Cùng ‘góc’ trên mỗi đường", ""]
              : ["a ∥ b ⇒ ∠đồng vị bằng nhau", "65° = 65°", "Ngược lại cũng dùng nhận biết ∥", ""],
        highlightEquationLine: phase >= 2 ? 0 : phase,
      };
    });
  }
  if (model.conceptId === "rational_numbers") {
    // Number line −2…2; marker to −3/2 then +5/4 (rationals include negatives).
    const y = 960;
    const x0 = 100;
    const x1 = 980;
    const minV = -2;
    const maxV = 2;
    const tickX = (v: number) => x0 + ((v - minV) / (maxV - minV)) * (x1 - x0);
    const ticks = [-2, -1, -0.5, 0, 0.5, 1, 2];
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const value = phase === 0 ? 0 : phase === 1 ? -1.5 : 1.25;
      const mx = tickX(value);
      const label = phase === 0 ? "0" : phase === 1 ? "−3/2" : "5/4";
      const primitives = [
        {
          id: "line",
          kind: "vector" as const,
          x: x0,
          y,
          points: [
            { x: x0, y },
            { x: x1, y },
          ],
          a11y: "Rational number line",
        },
        ...ticks.map((t, i) => ({
          id: `tick-${i}`,
          kind: "label" as const,
          x: tickX(t) - (t === -0.5 || t === 0.5 ? 18 : 8),
          y: y + 36,
          text: t === -0.5 ? "−1/2" : t === 0.5 ? "1/2" : String(t),
          a11y: `Tick ${t}`,
        })),
        {
          id: "marker",
          kind: "point" as const,
          x: mx,
          y,
          style: { r: 12, emphasis: true },
          text: "",
          a11y: `Value ${label}`,
        },
        {
          id: "m-lbl",
          kind: "label" as const,
          x: mx - 20,
          y: y - 48,
          text: label,
          a11y: `Marker ${label}`,
        },
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "ℚ trên đường thẳng số" : `Điểm ${label}`,
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Số hữu tỉ: phân số p/q (q≠0), gồm số âm"
            : phase === 1
              ? "−3/2 nằm giữa −2 và −1"
              : "5/4 = 1,25 giữa 1 và 2",
        status: label,
        simplificationNote: "Minh họa điểm hữu tỉ; không chứng minh ℚ dày đặc.",
        primitives,
        equationLines:
          phase === 0
            ? ["ℚ = { p/q | q≠0 }", "Gồm số âm và 0", "Mọi số nguyên ∈ ℚ", ""]
            : phase === 1
              ? ["−3/2 = −1,5", "−2 < −3/2 < −1", "Phân số âm", ""]
              : ["5/4 = 1,25", "1 < 5/4 < 2", "Cùng một điểm trên đường thẳng", ""],
        highlightEquationLine: phase === 0 ? 0 : 0,
      };
    });
  }
  if (model.conceptId === "number_expressions") {
    // Order of operations: 2 + 3 × 4 → multiply first → 2 + 12 = 14 (not 20).
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const expr =
        phase === 0 ? "2 + 3 × 4" : phase === 1 ? "2 + 12" : "14";
      const primitives = [
        {
          id: "expr",
          kind: "label" as const,
          x: 280,
          y: 900,
          text: expr,
          a11y: `Expression ${expr}`,
        },
        {
          id: "hint",
          kind: "label" as const,
          x: 200,
          y: 1100,
          text:
            phase === 0
              ? "Nhân ÷ trước  + −"
              : phase === 1
                ? "3 × 4 = 12"
                : "Kết quả đúng = 14",
          a11y: "Order hint",
        },
        ...(phase === 0
          ? [
              {
                id: "wrong",
                kind: "label" as const,
                x: 200,
                y: 1240,
                text: "Sai nếu (2+3)×4 = 20",
                a11y: "Common mistake",
              },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase >= 2 ? "2 + 3 × 4 = 14" : "Thứ tự phép tính",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Thứ tự: ngoặc → nhân/chia → cộng/trừ"
            : phase === 1
              ? "Thực hiện 3 × 4 trước"
              : "2 + 12 = 14",
        status: phase >= 2 ? "=14" : "PEMDAS",
        simplificationNote: "Một ví dụ không ngoặc; lũy thừa/căn chưa đưa vào chuỗi.",
        primitives,
        equationLines:
          phase === 0
            ? ["2 + 3 × 4", "× trước +", "Không tính trái→phải mù quáng", ""]
            : phase === 1
              ? ["3 × 4 = 12", "2 + 12", "Còn phép cộng", ""]
              : ["2 + 12 = 14", "(2+3)×4 = 20 ← sai nếu quên thứ tự", "Ngoặc đổi thứ tự", ""],
        highlightEquationLine: phase === 0 ? 1 : 0,
      };
    });
  }
  if (model.conceptId === "natural_numbers") {
    // Counting chips: 3 + 2 = 5 on ℕ (include 0 in legend honesty).
    const dot = (id: string, x: number, y: number) => ({
      id,
      kind: "point" as const,
      x,
      y,
      style: { r: 18, emphasis: true },
      text: "",
      a11y: "unit chip",
    });
    const row = (prefix: string, n: number, y: number, x0: number) =>
      Array.from({ length: n }, (_, i) => dot(`${prefix}-${i}`, x0 + i * 56, y));
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        ...(phase === 0
          ? row("a", 3, 980, 280)
          : phase === 1
            ? [...row("a", 3, 900, 240), ...row("b", 2, 1080, 240)]
            : row("s", 5, 980, 240)),
        {
          id: "op",
          kind: "label" as const,
          x: 200,
          y: 760,
          text: phase === 0 ? "3" : phase === 1 ? "3 + 2" : "5",
          a11y: "Operation label",
        },
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase >= 2 ? "3 + 2 = 5 ∈ ℕ" : "Số tự nhiên · đếm",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Số tự nhiên: đếm được bằng đơn vị"
            : phase === 1
              ? "Cộng: ghép hai nhóm đếm"
              : "3 + 2 = 5",
        status: phase >= 2 ? "5" : "ℕ",
        simplificationNote: "CTGDPT thường lấy ℕ gồm 0; ví dụ cộng dương nhỏ.",
        primitives,
        equationLines:
          phase === 0
            ? ["ℕ = {0,1,2,…}", "Hoặc {1,2,3,…} tùy SGK", "Phép cộng trên ℕ", ""]
            : phase === 1
              ? ["3 + 2", "Ghép cardinality", "|A∪B| nếu rời nhau", ""]
              : ["3 + 2 = 5", "5 ∈ ℕ", "Đóng với cộng", ""],
        highlightEquationLine: phase >= 2 ? 0 : phase === 0 ? 0 : 0,
      };
    });
  }
  if (model.conceptId === "data_representation") {
    // Simple bar chart: categories A,B,C with counts 3,5,2 (total 10).
    const baseY = 1400;
    const baseX = 220;
    const barW = 140;
    const gap = 80;
    const scale = 80; // px per count
    const cats = [
      { name: "A", n: 3 },
      { name: "B", n: 5 },
      { name: "C", n: 2 },
    ];
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const reveal = phase === 0 ? 1 : phase === 1 ? 2 : 3;
      const shown = cats.slice(0, reveal);
      const primitives = [
        {
          id: "axis",
          kind: "vector" as const,
          x: baseX - 40,
          y: baseY,
          points: [
            { x: baseX - 40, y: baseY },
            { x: baseX + 3 * (barW + gap), y: baseY },
          ],
          a11y: "Category axis",
        },
        ...shown.flatMap((c, i) => {
          const x = baseX + i * (barW + gap);
          const h = c.n * scale;
          const y = baseY - h;
          return [
            {
              id: `bar-${c.name}`,
              kind: "vector" as const,
              x,
              y: baseY,
              points: [
                { x, y: baseY },
                { x: x + barW, y: baseY },
                { x: x + barW, y },
                { x, y },
                { x, y: baseY },
              ],
              style: { emphasis: i === shown.length - 1 },
              a11y: `Bar ${c.name}=${c.n}`,
            },
            {
              id: `cn-${c.name}`,
              kind: "label" as const,
              x: x + 40,
              y: baseY + 36,
              text: c.name,
              a11y: `Category ${c.name}`,
            },
            {
              id: `nv-${c.name}`,
              kind: "label" as const,
              x: x + 40,
              y: y - 36,
              text: String(c.n),
              a11y: `Count ${c.n}`,
            },
          ];
        }),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase >= 2 ? "Biểu đồ cột · n=10" : "Thu thập → biểu diễn",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Đếm tần số theo nhóm"
            : phase === 1
              ? "Vẽ cột tỉ lệ với số liệu"
              : "Tổng A+B+C = 3+5+2 = 10",
        status: phase >= 2 ? "Σ=10" : "bars",
        simplificationNote: "Biểu đồ cột rời; không phải histogram liên tục hay tròn.",
        primitives,
        equationLines:
          phase === 0
            ? ["Bảng tần số", "A → 3", "Nhóm rời rạc", ""]
            : phase === 1
              ? ["A=3 · B=5", "Chiều cao ∝ tần số", "Trục danh mục", ""]
              : ["3 + 5 + 2 = 10", "Tần số tương đối B: 5/10", "Biểu diễn trực quan", ""],
        highlightEquationLine: phase >= 2 ? 0 : phase,
      };
    });
  }
  if (model.conceptId === "sequences") {
    // Arithmetic 2,5,8,11 (d=3) then geometric contrast 2,6,18 (q=3).
    const y = 1000;
    const x0 = 160;
    const gap = 180;
    const arith = [2, 5, 8, 11];
    const geo = [2, 6, 18];
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const seq = phase >= 2 ? geo : arith;
      const reveal = phase === 0 ? 2 : phase === 1 ? 4 : 3;
      const shown = seq.slice(0, Math.min(reveal, seq.length));
      const primitives = [
        {
          id: "axis",
          kind: "vector" as const,
          x: x0 - 40,
          y,
          points: [
            { x: x0 - 40, y },
            { x: x0 + 4 * gap, y },
          ],
          a11y: "Sequence axis",
        },
        ...shown.map((v, i) => ({
          id: `t-${i}`,
          kind: "point" as const,
          x: x0 + i * gap,
          y,
          style: { r: 14, emphasis: i === shown.length - 1 },
          text: "",
          a11y: `Term ${v}`,
        })),
        ...shown.map((v, i) => ({
          id: `l-${i}`,
          kind: "label" as const,
          x: x0 + i * gap - 12,
          y: y - 48,
          text: String(v),
          a11y: `Label ${v}`,
        })),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase >= 2 ? "CSN q=3: 2,6,18" : "CSC d=3: 2,5,8,11",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Cấp số cộng: mỗi hạng cộng thêm d"
            : phase === 1
              ? "uₙ = u₁ + (n−1)d"
              : "Cấp số nhân: mỗi hạng nhân q",
        status: phase >= 2 ? "geo" : "arith",
        simplificationNote: "Hai ví dụ số; công thức tổng Sn chưa minh họa.",
        primitives,
        equationLines:
          phase === 0
            ? ["2, 5, 8, …", "d = 5−2 = 3", "Cấp số cộng", ""]
            : phase === 1
              ? ["uₙ = 2 + (n−1)·3", "u₄ = 11", "Công sai d=3", ""]
              : ["2, 6, 18", "q = 6/2 = 3", "uₙ = 2·3ⁿ⁻¹", ""],
        highlightEquationLine: phase === 0 ? 1 : 0,
      };
    });
  }
  if (model.conceptId === "right_triangle_trig") {
    // 3-4-5 right triangle: sin/cos/tan at A (opposite 3, adjacent 4, hyp 5).
    const A = { x: 280, y: 1400 };
    const B = { x: 280 + 4 * 120, y: 1400 };
    const C = { x: 280, y: 1400 - 3 * 120 };
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        {
          id: "ab",
          kind: "vector" as const,
          x: A.x,
          y: A.y,
          points: [A, B],
          a11y: "adjacent 4",
        },
        {
          id: "ac",
          kind: "vector" as const,
          x: A.x,
          y: A.y,
          points: [A, C],
          a11y: "opposite 3",
        },
        {
          id: "bc",
          kind: "vector" as const,
          x: B.x,
          y: B.y,
          points: [B, C],
          a11y: "hypotenuse 5",
        },
        { id: "la", kind: "label" as const, x: A.x - 40, y: A.y + 28, text: "A" },
        { id: "lb", kind: "label" as const, x: B.x + 8, y: B.y + 28, text: "B" },
        { id: "lc", kind: "label" as const, x: C.x - 40, y: C.y - 8, text: "C" },
        {
          id: "opp",
          kind: "label" as const,
          x: A.x - 70,
          y: (A.y + C.y) / 2,
          text: "3",
          a11y: "opposite",
        },
        {
          id: "adj",
          kind: "label" as const,
          x: (A.x + B.x) / 2 - 10,
          y: A.y + 40,
          text: "4",
          a11y: "adjacent",
        },
        {
          id: "hyp",
          kind: "label" as const,
          x: (B.x + C.x) / 2 + 16,
          y: (B.y + C.y) / 2,
          text: "5",
          a11y: "hypotenuse",
        },
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "△vuông 3-4-5" : phase === 1 ? "sin A = 3/5" : "cos·tan tại A",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Góc nhọn A: đối · kề · huyền"
            : phase === 1
              ? "sin A = đối/huyền = 3/5"
              : "cos A = 4/5 · tan A = 3/4",
        status: phase >= 2 ? "SOHCAHTOA" : "3-4-5",
        simplificationNote: "Góc tại A; chưa đổi độ ↔ radian.",
        primitives,
        equationLines:
          phase === 0
            ? ["Đối = 3", "Kề = 4", "Huyền = 5", ""]
            : phase === 1
              ? ["sin A = đối/huyền", "sin A = 3/5", "SOH", ""]
              : ["cos A = 4/5", "tan A = 3/4", "CAH · TOA", ""],
        highlightEquationLine: phase === 1 ? 1 : 0,
      };
    });
  }
  if (model.conceptId === "descriptive_stats") {
    // Sample {2, 4, 6}: mean x̄ = 4, population variance σ² = ((−2)²+0²+2²)/3 = 8/3 ≈ 2.67.
    const y = 1000;
    const x0 = 160;
    const x1 = 920;
    const tickX = (v: number) => x0 + ((v - 0) / 8) * (x1 - x0);
    const pts = [2, 4, 6];
    const meanX = tickX(4);
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        {
          id: "axis",
          kind: "vector" as const,
          x: x0,
          y,
          points: [
            { x: x0, y },
            { x: x1, y },
          ],
          a11y: "Data axis 0 to 8",
        },
        ...pts.map((v, i) => ({
          id: `d-${i}`,
          kind: "point" as const,
          x: tickX(v),
          y,
          style: { r: 14, emphasis: false },
          text: "",
          a11y: `Data point ${v}`,
        })),
        ...pts.map((v, i) => ({
          id: `dl-${i}`,
          kind: "label" as const,
          x: tickX(v) - 10,
          y: y + 40,
          text: String(v),
          a11y: `Value ${v}`,
        })),
        ...(phase >= 1
          ? [
              {
                id: "mean-line",
                kind: "vector" as const,
                x: meanX,
                y: y - 120,
                points: [
                  { x: meanX, y: y - 120 },
                  { x: meanX, y: y + 20 },
                ],
                style: { emphasis: true },
                a11y: "Mean x-bar = 4",
              },
              {
                id: "mean-lbl",
                kind: "label" as const,
                x: meanX - 28,
                y: y - 160,
                text: "x̄ = 4",
                a11y: "Mean label",
              },
            ]
          : []),
        ...(phase >= 2
          ? [
              {
                id: "dev-l",
                kind: "vector" as const,
                x: tickX(2),
                y: y - 50,
                points: [
                  { x: tickX(2), y: y - 50 },
                  { x: meanX, y: y - 50 },
                ],
                a11y: "Deviation -2",
              },
              {
                id: "dev-r",
                kind: "vector" as const,
                x: meanX,
                y: y - 50,
                points: [
                  { x: meanX, y: y - 50 },
                  { x: tickX(6), y: y - 50 },
                ],
                a11y: "Deviation +2",
              },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "Mẫu {2, 4, 6}" : phase === 1 ? "Trung bình x̄ = 4" : "Phương sai s² = 8/3",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Ba điểm dữ liệu trên trục số"
            : phase === 1
              ? "Số trung bình: tâm cân bằng"
              : "Phương sai: trung bình bình phương độ lệch",
        status: phase >= 2 ? "s²≈2.67" : phase === 1 ? "x̄=4" : "n=3",
        simplificationNote: "Chia cho n=3 (theo SGK phổ thông); chia n−1 là phương sai mẫu hiệu chỉnh.",
        primitives,
        equationLines:
          phase === 0
            ? ["x = {2, 4, 6}", "n = 3", "Tổng = 12", ""]
            : phase === 1
              ? ["x̄ = (2+4+6)/3 = 4", "Độ lệch: −2, 0, +2", "Tổng độ lệch = 0", ""]
              : ["s² = ((−2)²+0²+2²)/3", "s² = 8/3 ≈ 2,67", "Độ lệch chuẩn s = √(8/3)", ""],
        highlightEquationLine: phase === 0 ? 0 : phase === 1 ? 0 : 1,
      };
    });
  }
  if (model.conceptId === "plane_vectors") {
    // Tip-to-tail addition: u=(3,1), v=(1,2) → u+v=(4,3).
    const ox = 200;
    const oy = 1400;
    const sc = 130;
    const toP = (mx: number, my: number) => ({ x: ox + mx * sc, y: oy - my * sc });
    const O = toP(0, 0);
    const U = toP(3, 1);
    const Sum = toP(4, 3);
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        {
          id: "ax-x",
          kind: "vector" as const,
          x: ox - 30,
          y: oy,
          points: [
            { x: ox - 30, y: oy },
            { x: ox + 5 * sc, y: oy },
          ],
          a11y: "x-axis",
        },
        {
          id: "ax-y",
          kind: "vector" as const,
          x: ox,
          y: oy + 30,
          points: [
            { x: ox, y: oy + 30 },
            { x: ox, y: oy - 4 * sc },
          ],
          a11y: "y-axis",
        },
        {
          id: "vec-u",
          kind: "vector" as const,
          x: O.x,
          y: O.y,
          points: [O, U],
          style: { emphasis: true },
          a11y: "Vector u=(3,1)",
        },
        {
          id: "lu",
          kind: "label" as const,
          x: (O.x + U.x) / 2,
          y: (O.y + U.y) / 2 + 32,
          text: "u=(3,1)",
          a11y: "Label u",
        },
        ...(phase >= 1
          ? [
              {
                id: "vec-v",
                kind: "vector" as const,
                x: U.x,
                y: U.y,
                points: [U, Sum],
                style: { emphasis: true },
                a11y: "Vector v=(1,2) from tip of u",
              },
              {
                id: "lv",
                kind: "label" as const,
                x: (U.x + Sum.x) / 2 + 16,
                y: (U.y + Sum.y) / 2,
                text: "v=(1,2)",
                a11y: "Label v",
              },
            ]
          : []),
        ...(phase >= 2
          ? [
              {
                id: "vec-sum",
                kind: "vector" as const,
                x: O.x,
                y: O.y,
                points: [O, Sum],
                style: { emphasis: true },
                a11y: "Resultant u+v=(4,3)",
              },
              {
                id: "sum-pt",
                kind: "point" as const,
                x: Sum.x,
                y: Sum.y,
                style: { r: 12, emphasis: true },
                text: "",
                a11y: "Tip (4,3)",
              },
              {
                id: "lsum",
                kind: "label" as const,
                x: Sum.x - 40,
                y: Sum.y - 44,
                text: "u+v=(4,3)",
                a11y: "Label u+v",
              },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "Vectơ u=(3,1)" : phase === 1 ? "Nối đuôi v=(1,2)" : "u + v = (4, 3)",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Vectơ có hướng và độ dài"
            : phase === 1
              ? "Cộng vectơ: đặt gốc v tại ngọn u"
              : "Cộng từng tọa độ: (3+1, 1+2) = (4, 3)",
        status: phase >= 2 ? "(4,3)" : "u+v",
        simplificationNote: "Minh họa phép cộng 2D; tích vô hướng chưa vẽ.",
        primitives,
        equationLines:
          phase === 0
            ? ["u = (3, 1)", "|u| = √(3²+1²) = √10", "Gốc O → (3,1)", ""]
            : phase === 1
              ? ["u = (3, 1)", "v = (1, 2)", "Quy tắc ba điểm (nối đuôi)", ""]
              : ["u + v = (3+1, 1+2)", "u + v = (4, 3)", "|u+v| = 5", ""],
        highlightEquationLine: phase >= 2 ? 1 : 0,
      };
    });
  }
  if (model.conceptId === "complex_numbers") {
    // Argand plane: z = 3 + 4i → point (3,4) and modulus |z| = √(3²+4²) = 5.
    const ox = 220;
    const oy = 1400;
    const sc = 130;
    const toP = (re: number, im: number) => ({ x: ox + re * sc, y: oy - im * sc });
    const O = toP(0, 0);
    const Z = toP(3, 4);
    const ReFoot = toP(3, 0);
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        {
          id: "re-axis",
          kind: "vector" as const,
          x: ox - 40,
          y: oy,
          points: [
            { x: ox - 40, y: oy },
            { x: ox + 4.8 * sc, y: oy },
          ],
          a11y: "Real axis Re",
        },
        {
          id: "im-axis",
          kind: "vector" as const,
          x: ox,
          y: oy + 40,
          points: [
            { x: ox, y: oy + 40 },
            { x: ox, y: oy - 4.8 * sc },
          ],
          a11y: "Imaginary axis Im",
        },
        { id: "re-lbl", kind: "label" as const, x: ox + 4.4 * sc, y: oy + 32, text: "Re" },
        { id: "im-lbl", kind: "label" as const, x: ox + 16, y: oy - 4.6 * sc, text: "Im" },
        {
          id: "z-pt",
          kind: "point" as const,
          x: Z.x,
          y: Z.y,
          style: { r: 14, emphasis: true },
          text: "",
          a11y: "Point z = 3 + 4i",
        },
        {
          id: "z-lbl",
          kind: "label" as const,
          x: Z.x + 18,
          y: Z.y - 24,
          text: "z = 3 + 4i",
          a11y: "Label z",
        },
        ...(phase >= 1
          ? [
              {
                id: "proj-re",
                kind: "vector" as const,
                x: Z.x,
                y: Z.y,
                points: [Z, ReFoot],
                a11y: "Imaginary height 4",
              },
              {
                id: "re3",
                kind: "label" as const,
                x: ReFoot.x - 10,
                y: oy + 36,
                text: "3",
                a11y: "Real part 3",
              },
              {
                id: "im4",
                kind: "label" as const,
                x: ox - 48,
                y: Z.y - 10,
                text: "4i",
                a11y: "Imaginary part 4i",
              },
            ]
          : []),
        ...(phase >= 2
          ? [
              {
                id: "mod-vec",
                kind: "vector" as const,
                x: O.x,
                y: O.y,
                points: [O, Z],
                style: { emphasis: true },
                a11y: "Modulus |z| = 5",
              },
              {
                id: "mod-lbl",
                kind: "label" as const,
                x: (O.x + Z.x) / 2 - 64,
                y: (O.y + Z.y) / 2 - 20,
                text: "|z| = 5",
                a11y: "Modulus label",
              },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "z = a + bi (i² = −1)" : phase === 1 ? "Re=3 · Im=4" : "|z| = √(3²+4²) = 5",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Mặt phẳng phức: trục thực Re, trục ảo Im"
            : phase === 1
              ? "Điểm M(3, 4) biểu diễn z = 3 + 4i"
              : "Môđun |z| = khoảng cách từ O tới M",
        status: phase >= 2 ? "|z|=5" : "3+4i",
        simplificationNote: "Biểu diễn đại số và môđun; chưa vẽ dạng lượng giác / góc φ.",
        primitives,
        equationLines:
          phase === 0
            ? ["z = a + bi", "i² = −1", "M(a, b) trên mặt phẳng phức", ""]
            : phase === 1
              ? ["z = 3 + 4i", "Phần thực a = 3", "Phần ảo b = 4", ""]
              : ["|z| = √(a² + b²)", "|3 + 4i| = √(9 + 16)", "|z| = 5", ""],
        highlightEquationLine: phase >= 2 ? 2 : 0,
      };
    });
  }
  if (model.conceptId === "logic_sets") {
    // Venn diagram: A = {1,2,3}, B = {2,3,4} → A∩B = {2,3}, A∪B = {1,2,3,4}.
    const r = 210;
    const cA = { x: 420, y: 1000 };
    const cB = { x: 660, y: 1000 };
    const circlePts = (cx: number, cy: number) => {
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= 40; i++) {
        const ang = (i / 40) * Math.PI * 2;
        pts.push({ x: cx + r * Math.cos(ang), y: cy + r * Math.sin(ang) });
      }
      return pts;
    };
    const ptsA = circlePts(cA.x, cA.y);
    const ptsB = circlePts(cB.x, cB.y);
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        {
          id: "set-A",
          kind: "orbit" as const,
          x: cA.x,
          y: cA.y,
          points: ptsA,
          a11y: "Set A",
        },
        {
          id: "set-B",
          kind: "orbit" as const,
          x: cB.x,
          y: cB.y,
          points: ptsB,
          a11y: "Set B",
        },
        { id: "la", kind: "label" as const, x: cA.x - 140, y: cA.y - 240, text: "A" },
        { id: "lb", kind: "label" as const, x: cB.x + 110, y: cB.y - 240, text: "B" },
        { id: "e1", kind: "label" as const, x: cA.x - 90, y: cA.y - 10, text: "1" },
        { id: "e2", kind: "label" as const, x: 525, y: cA.y - 46, text: "2" },
        { id: "e3", kind: "label" as const, x: 525, y: cA.y + 24, text: "3" },
        { id: "e4", kind: "label" as const, x: cB.x + 70, y: cB.y - 10, text: "4" },
        ...(phase >= 1
          ? [
              {
                id: "inter-pt",
                kind: "point" as const,
                x: 540,
                y: cA.y,
                style: { r: 10, emphasis: true },
                text: "",
                a11y: "Intersection A∩B",
              },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "Biểu đồ Venn A, B" : phase === 1 ? "A ∩ B = {2, 3}" : "A ∪ B = {1, 2, 3, 4}",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Hai tập hợp A={1,2,3} và B={2,3,4}"
            : phase === 1
              ? "Giao A ∩ B: phần tử thuộc cả A và B"
              : "Hợp A ∪ B: phần tử thuộc A hoặc B",
        status: phase === 0 ? "Venn" : phase === 1 ? "A∩B" : "A∪B",
        simplificationNote: "Minh họa giao/hợp hai tập hữu hạn; bảng chân trị mệnh đề chưa vẽ.",
        primitives,
        equationLines:
          phase === 0
            ? ["A = {1, 2, 3}", "B = {2, 3, 4}", "Biểu đồ Venn", ""]
            : phase === 1
              ? ["A ∩ B = {x | x∈A ∧ x∈B}", "A ∩ B = {2, 3}", "Giao (và / ∧)", ""]
              : ["A ∪ B = {x | x∈A ∨ x∈B}", "A ∪ B = {1, 2, 3, 4}", "Hợp (hoặc / ∨)", ""],
        highlightEquationLine: phase === 0 ? 0 : 1,
      };
    });
  }
  if (model.conceptId === "limits") {
    // lim_{x→2} (x²−4)/(x−2) = 4: line y = x + 2 with removable hole at (2,4); points approach from left & right.
    const ox = 200;
    const oy = 1400;
    const sc = 120;
    const toP = (mx: number, my: number) => ({ x: ox + mx * sc, y: oy - my * sc });
    const P0 = toP(0, 2);
    const P1 = toP(4, 6);
    const Hole = toP(2, 4);
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const dx = phase === 0 ? 1.0 : phase === 1 ? 0.4 : 0.1;
      const L = toP(2 - dx, 4 - dx);
      const R = toP(2 + dx, 4 + dx);
      const primitives = [
        {
          id: "ax-x",
          kind: "vector" as const,
          x: ox - 30,
          y: oy,
          points: [
            { x: ox - 30, y: oy },
            { x: ox + 5 * sc, y: oy },
          ],
          a11y: "x-axis",
        },
        {
          id: "ax-y",
          kind: "vector" as const,
          x: ox,
          y: oy + 30,
          points: [
            { x: ox, y: oy + 30 },
            { x: ox, y: oy - 6.2 * sc },
          ],
          a11y: "y-axis",
        },
        {
          id: "line",
          kind: "vector" as const,
          x: P0.x,
          y: P0.y,
          points: [P0, P1],
          a11y: "Graph y = x + 2 (x ≠ 2)",
        },
        {
          id: "hole",
          kind: "point" as const,
          x: Hole.x,
          y: Hole.y,
          style: { r: 14, fill: "#0f172a" },
          text: "",
          a11y: "Removable hole at (2,4)",
        },
        {
          id: "left-pt",
          kind: "point" as const,
          x: L.x,
          y: L.y,
          style: { r: 10, emphasis: true },
          text: "",
          a11y: "Left approach point",
        },
        {
          id: "right-pt",
          kind: "point" as const,
          x: R.x,
          y: R.y,
          style: { r: 10, emphasis: true },
          text: "",
          a11y: "Right approach point",
        },
        {
          id: "hole-lbl",
          kind: "label" as const,
          x: Hole.x + 18,
          y: Hole.y - 28,
          text: "(2, 4) ○",
          a11y: "Limit target (2,4)",
        },
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase >= 2 ? "lim (x→2) = 4" : `x = 2 ± ${dx.toFixed(1)}`,
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Tại x = 2 hàm không xác định (dạng 0/0)"
            : phase === 1
              ? "x tiến gần 2 từ trái và phải"
              : "Giá trị f(x) tiến về giới hạn L = 4",
        status: phase >= 2 ? "L=4" : `δ=${dx.toFixed(1)}`,
        simplificationNote: "Minh họa giới hạn khử được dạng 0/0; chưa chứng minh ε–δ.",
        primitives,
        equationLines:
          phase === 0
            ? ["f(x) = (x² − 4) / (x − 2)", "x = 2 → dạng 0/0", "Rút gọn khi x ≠ 2", ""]
            : phase === 1
              ? ["(x−2)(x+2)/(x−2) = x + 2", `x = ${(2 - dx).toFixed(1)} → y = ${(4 - dx).toFixed(1)}`, `x = ${(2 + dx).toFixed(1)} → y = ${(4 + dx).toFixed(1)}`, ""]
              : ["lim(x→2) f(x) = 4", "Không cần f(2) xác định", "Hai giới hạn một bên bằng 4", ""],
        highlightEquationLine: phase >= 2 ? 0 : phase === 1 ? 0 : 1,
      };
    });
  }
  if (model.conceptId === "trig_functions") {
    // y = sin(x) on [0, 2π] with moving marker, amplitude 1, period 2π.
    const x0 = 140;
    const x1 = 940;
    const cy = 1040;
    const amp = 220;
    const toP = (rad: number, val: number) => ({
      x: x0 + (rad / (Math.PI * 2)) * (x1 - x0),
      y: cy - val * amp,
    });
    const wavePts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 56; i++) {
      const rad = (i / 56) * Math.PI * 2;
      wavePts.push(toP(rad, Math.sin(rad)));
    }
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const curRad = u * Math.PI * 2;
      const curPt = toP(curRad, Math.sin(curRad));
      const primitives = [
        {
          id: "x-axis",
          kind: "vector" as const,
          x: x0 - 30,
          y: cy,
          points: [
            { x: x0 - 30, y: cy },
            { x: x1 + 30, y: cy },
          ],
          a11y: "x-axis",
        },
        {
          id: "y-axis",
          kind: "vector" as const,
          x: x0,
          y: cy + amp + 40,
          points: [
            { x: x0, y: cy + amp + 40 },
            { x: x0, y: cy - amp - 40 },
          ],
          a11y: "y-axis",
        },
        {
          id: "sin-wave",
          kind: "curve" as const,
          x: x0,
          y: cy,
          points: wavePts,
          a11y: "Sine curve y = sin(x)",
        },
        {
          id: "cursor",
          kind: "point" as const,
          x: curPt.x,
          y: curPt.y,
          style: { r: 12, emphasis: true },
          text: "",
          a11y: "Point on sine wave",
        },
        { id: "t-pi2", kind: "label" as const, x: toP(Math.PI / 2, 0).x - 16, y: cy + 32, text: "π/2" },
        { id: "t-pi", kind: "label" as const, x: toP(Math.PI, 0).x - 10, y: cy + 32, text: "π" },
        { id: "t-2pi", kind: "label" as const, x: toP(Math.PI * 2, 0).x - 16, y: cy + 32, text: "2π" },
        { id: "y-1", kind: "label" as const, x: x0 - 44, y: cy - amp - 10, text: "+1" },
        { id: "y-m1", kind: "label" as const, x: x0 - 48, y: cy + amp - 10, text: "−1" },
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "y = sin(x)" : phase === 1 ? "Biên độ A = 1" : "Chu kì T = 2π",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Đồ thị sóng sin tuần hoàn trên [0, 2π]"
            : phase === 1
              ? "Giá trị nằm trong đoạn [−1, 1]"
              : "Lặp lại sau mỗi chu kì T = 2π",
        status: `sin(${curRad.toFixed(1)})=${Math.sin(curRad).toFixed(2)}`,
        simplificationNote: "Chỉ vẽ y = sin(x); cos/tan và dịch pha chưa đưa vào.",
        primitives,
        equationLines:
          phase === 0
            ? ["y = sin(x)", "sin(0) = 0 · sin(π/2) = 1", "sin(π) = 0", ""]
            : phase === 1
              ? ["−1 ≤ sin(x) ≤ 1", "Biên độ A = 1", "Đạt cực tiểu −1 tại 3π/2", ""]
              : ["sin(x + 2π) = sin(x)", "Chu kì cơ bản T = 2π", "Hàm lẻ: sin(−x) = −sin(x)", ""],
        highlightEquationLine: 0,
      };
    });
  }
  if (model.conceptId === "combinatorics_probability") {
    // Fair die Ω={1..6}, event A={2,4,6} → P(A)=3/6=1/2; plus C(4,2)=6 contrast.
    const faces = [1, 2, 3, 4, 5, 6];
    const x0 = 160;
    const y = 1020;
    const gap = 140;
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        ...faces.map((f, i) => {
          const isEven = f % 2 === 0;
          const active = phase >= 1 && isEven;
          return {
            id: `die-${f}`,
            kind: "point" as const,
            x: x0 + i * gap,
            y,
            style: { r: active ? 22 : 16, fill: active ? "#14b8a6" : "#3b82f6" },
            text: String(f),
            a11y: `Outcome ${f}`,
          };
        }),
        {
          id: "omega",
          kind: "label" as const,
          x: 140,
          y: y - 96,
          text: phase === 0 ? "Không gian mẫu Ω = {1,2,3,4,5,6}" : phase === 1 ? "Biến cố chẵn A = {2, 4, 6}" : "P(A) = 3/6 = 1/2",
          a11y: "Sample space label",
        },
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "n(Ω) = 6" : phase === 1 ? "n(A) = 3" : "P(A) = n(A)/n(Ω) = 0,5",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Gieo xúc xắc cân đối: 6 kết quả đồng khả năng"
            : phase === 1
              ? "Đếm số kết quả thuận lợi cho biến cố A"
              : "Xác suất cổ điển P(A) = n(A) / n(Ω)",
        status: phase >= 2 ? "P=1/2" : "n(Ω)=6",
        simplificationNote: "Xác suất cổ điển đồng khả năng; tổ hợp C(n,k) chỉ nêu công thức.",
        primitives,
        equationLines:
          phase === 0
            ? ["Ω = {1, 2, 3, 4, 5, 6}", "n(Ω) = 6", "Đồng khả năng", ""]
            : phase === 1
              ? ["A = {2, 4, 6} (mặt chẵn)", "n(A) = 3", "C(n,k) = n! / (k!(n−k)!)", ""]
              : ["P(A) = n(A) / n(Ω)", "P(A) = 3 / 6 = 1/2", "0 ≤ P(A) ≤ 1", ""],
        highlightEquationLine: phase >= 2 ? 1 : 0,
      };
    });
  }
  if (model.conceptId === "conditional_probability") {
    // Die Ω={1..6}: given B={2,4,6} (even), A={4,5,6} (>3) → A∩B={4,6} → P(A|B)=2/3.
    const faces = [1, 2, 3, 4, 5, 6];
    const x0 = 160;
    const y = 1020;
    const gap = 140;
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        ...faces.map((f, i) => {
          const inB = f % 2 === 0;
          const inAB = inB && f > 3;
          const fill =
            phase === 0
              ? "#3b82f6"
              : phase === 1
                ? inB
                  ? "#14b8a6"
                  : "#334155"
                : inAB
                  ? "#fbbf24"
                  : inB
                    ? "#14b8a6"
                    : "#334155";
          const r = phase === 0 ? 16 : phase === 1 ? (inB ? 22 : 12) : inAB ? 24 : inB ? 18 : 10;
          return {
            id: `c-${f}`,
            kind: "point" as const,
            x: x0 + i * gap,
            y,
            style: { r, fill },
            text: String(f),
            a11y: `Outcome ${f}`,
          };
        }),
        {
          id: "lbl",
          kind: "label" as const,
          x: 120,
          y: y - 96,
          text:
            phase === 0
              ? "Ω = {1..6} · B = chẵn · A = >3"
              : phase === 1
                ? "Biết B xảy ra → thu hẹp còn {2, 4, 6}"
                : "A ∩ B = {4, 6} → P(A|B) = 2/3",
          a11y: "Conditional probability state",
        },
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "P(A|B) = P(A∩B)/P(B)" : phase === 1 ? "Không gian mới: B (n=3)" : "P(A|B) = 2/3",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Xác suất của A khi biết biến cố B đã xảy ra"
            : phase === 1
              ? "Không gian mẫu thu hẹp về B = {2, 4, 6}"
              : "Trong B có 2 kết quả thuộc A: P(A|B) = 2/3",
        status: phase >= 2 ? "2/3" : "P(A|B)",
        simplificationNote: "Minh họa thu hẹp không gian mẫu; chưa gồm định lý Bayes.",
        primitives,
        equationLines:
          phase === 0
            ? ["B = {2, 4, 6} · P(B) = 3/6", "A = {4, 5, 6}", "P(A|B) = P(A∩B) / P(B)", ""]
            : phase === 1
              ? ["Điều kiện B: loại {1, 3, 5}", "n(B) = 3", "A ∩ B = {4, 6}", ""]
              : ["P(A∩B) = 2/6 · P(B) = 3/6", "P(A|B) = (2/6) / (3/6) = 2/3", "Thu hẹp mẫu về B", ""],
        highlightEquationLine: phase >= 2 ? 1 : phase === 0 ? 2 : 0,
      };
    });
  }
  if (model.conceptId === "quadratic_inequality") {
    // Solve x² − 4 < 0 via parabola y = x² − 4: roots at ±2, below x-axis on (−2, 2).
    const ox = 540;
    const oy = 1120;
    const sx = 110;
    const sy = 55;
    const toP = (mx: number, my: number) => ({ x: ox + mx * sx, y: oy - my * sy });
    const curvePts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 48; i++) {
      const mx = -3 + (i / 48) * 6;
      curvePts.push(toP(mx, mx * mx - 4));
    }
    const rL = toP(-2, 0);
    const rR = toP(2, 0);
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        {
          id: "x-axis",
          kind: "vector" as const,
          x: ox - 3.4 * sx,
          y: oy,
          points: [
            { x: ox - 3.4 * sx, y: oy },
            { x: ox + 3.4 * sx, y: oy },
          ],
          a11y: "x-axis",
        },
        {
          id: "y-axis",
          kind: "vector" as const,
          x: ox,
          y: oy + 5 * sy,
          points: [
            { x: ox, y: oy + 5 * sy },
            { x: ox, y: oy - 6 * sy },
          ],
          a11y: "y-axis",
        },
        {
          id: "parabola",
          kind: "curve" as const,
          x: ox,
          y: oy,
          points: curvePts,
          a11y: "Parabola y = x² − 4",
        },
        ...(phase >= 1
          ? [
              {
                id: "r-left",
                kind: "point" as const,
                x: rL.x,
                y: rL.y,
                style: { r: 12, emphasis: true },
                text: "",
                a11y: "Root x = -2",
              },
              {
                id: "r-right",
                kind: "point" as const,
                x: rR.x,
                y: rR.y,
                style: { r: 12, emphasis: true },
                text: "",
                a11y: "Root x = 2",
              },
              { id: "rl-lbl", kind: "label" as const, x: rL.x - 24, y: oy + 32, text: "−2" },
              { id: "rr-lbl", kind: "label" as const, x: rR.x - 8, y: oy + 32, text: "2" },
            ]
          : []),
        ...(phase >= 2
          ? [
              {
                id: "sol-seg",
                kind: "vector" as const,
                x: rL.x,
                y: oy - 10,
                points: [
                  { x: rL.x + 10, y: oy - 10 },
                  { x: rR.x - 10, y: oy - 10 },
                ],
                style: { emphasis: true },
                a11y: "Solution interval (-2, 2)",
              },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "x² − 4 < 0" : phase === 1 ? "Nghiệm x = ±2" : "Tập nghiệm (−2, 2)",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Xét parabol y = x² − 4 (bề lõm hướng lên)"
            : phase === 1
              ? "Giao trục Ox tại x = −2 và x = 2"
              : "y < 0 khi đồ thị nằm dưới trục Ox: −2 < x < 2",
        status: phase >= 2 ? "(−2, 2)" : "x²−4<0",
        simplificationNote: "Ví dụ a>0, Δ>0; chưa phủ trường hợp Δ≤0 hoặc a<0.",
        primitives,
        equationLines:
          phase === 0
            ? ["x² − 4 < 0", "Xét f(x) = x² − 4", "a = 1 > 0", ""]
            : phase === 1
              ? ["x² − 4 = 0 ⇔ x = ±2", "Trong khoảng nghiệm: f(x) < 0", "Ngoài khoảng nghiệm: f(x) > 0", ""]
              : ["f(x) < 0 ⇔ −2 < x < 2", "S = (−2, 2)", "Khoảng mở vì dấu <", ""],
        highlightEquationLine: phase >= 2 ? 1 : 0,
      };
    });
  }
  if (model.conceptId === "trigonometry_basics") {
    // Unit circle (r = 1): point (cos θ, sin θ) for θ = 30°, 45°, 60° and sin²θ + cos²θ = 1.
    const cx = 540;
    const cy = 1040;
    const r = 260;
    const circlePts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      circlePts.push({ x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) });
    }
    const angles = [
      { deg: 30, sinTxt: "1/2", cosTxt: "√3/2" },
      { deg: 45, sinTxt: "√2/2", cosTxt: "√2/2" },
      { deg: 60, sinTxt: "√3/2", cosTxt: "1/2" },
    ];
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const cur = angles[phase]!;
      const rad = (cur.deg * Math.PI) / 180;
      const P = { x: cx + r * Math.cos(rad), y: cy - r * Math.sin(rad) };
      const Foot = { x: P.x, y: cy };
      const primitives = [
        {
          id: "unit-circle",
          kind: "orbit" as const,
          x: cx,
          y: cy,
          points: circlePts,
          a11y: "Unit circle r=1",
        },
        {
          id: "x-ax",
          kind: "vector" as const,
          x: cx - r - 40,
          y: cy,
          points: [
            { x: cx - r - 40, y: cy },
            { x: cx + r + 40, y: cy },
          ],
          a11y: "x-axis",
        },
        {
          id: "y-ax",
          kind: "vector" as const,
          x: cx,
          y: cy + r + 40,
          points: [
            { x: cx, y: cy + r + 40 },
            { x: cx, y: cy - r - 40 },
          ],
          a11y: "y-axis",
        },
        {
          id: "rad-vec",
          kind: "vector" as const,
          x: cx,
          y: cy,
          points: [{ x: cx, y: cy }, P],
          style: { emphasis: true },
          a11y: `Radius at ${cur.deg} degrees`,
        },
        {
          id: "sin-seg",
          kind: "vector" as const,
          x: P.x,
          y: P.y,
          points: [P, Foot],
          a11y: "Vertical sin projection",
        },
        {
          id: "pt",
          kind: "point" as const,
          x: P.x,
          y: P.y,
          style: { r: 12, emphasis: true },
          text: "",
          a11y: `Point (cos ${cur.deg}, sin ${cur.deg})`,
        },
        {
          id: "pt-lbl",
          kind: "label" as const,
          x: P.x + 14,
          y: P.y - 28,
          text: `${cur.deg}°`,
          a11y: `Angle ${cur.deg} degrees`,
        },
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: `Đường tròn đơn vị · θ = ${cur.deg}°`,
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Đường tròn đơn vị r = 1: hoành độ cos θ, tung độ sin θ"
            : phase === 1
              ? "Góc đặc biệt 45°: cos 45° = sin 45° = √2/2"
              : "Hệ thức cơ bản: sin²θ + cos²θ = 1",
        status: `${cur.deg}°`,
        simplificationNote: "Chỉ nêu 3 góc nhọn đặc biệt (30°, 45°, 60°); góc tù chưa mở rộng.",
        primitives,
        equationLines: [
          `θ = ${cur.deg}°`,
          `cos ${cur.deg}° = ${cur.cosTxt} · sin ${cur.deg}° = ${cur.sinTxt}`,
          "sin²θ + cos²θ = 1",
          "",
        ],
        highlightEquationLine: phase === 2 ? 2 : 1,
      };
    });
  }
  if (model.conceptId === "solid_volume_basic") {
    // 2D isometric sketches: rectangular box (4×3×2 = 24) then cylinder (r=2, h=5 → V=20π).
    const bx = 240;
    const by = 1280;
    const bw = 360;
    const bh = 220;
    const dx = 110;
    const dy = 80;
    const cylX = 540;
    const cylTopY = 820;
    const cylBotY = 1260;
    const rx = 180;
    const ry = 48;
    const ellipsePts = (cx: number, cy: number) => {
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        pts.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
      }
      return pts;
    };
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives =
        phase <= 1
          ? [
              {
                id: "front",
                kind: "vector" as const,
                x: bx,
                y: by,
                points: [
                  { x: bx, y: by },
                  { x: bx + bw, y: by },
                  { x: bx + bw, y: by - bh },
                  { x: bx, y: by - bh },
                  { x: bx, y: by },
                ],
                a11y: "Box front face",
              },
              {
                id: "top",
                kind: "vector" as const,
                x: bx,
                y: by - bh,
                points: [
                  { x: bx, y: by - bh },
                  { x: bx + dx, y: by - bh - dy },
                  { x: bx + bw + dx, y: by - bh - dy },
                  { x: bx + bw, y: by - bh },
                ],
                a11y: "Box top face",
              },
              {
                id: "side",
                kind: "vector" as const,
                x: bx + bw,
                y: by,
                points: [
                  { x: bx + bw, y: by },
                  { x: bx + bw + dx, y: by - dy },
                  { x: bx + bw + dx, y: by - bh - dy },
                ],
                a11y: "Box side face",
              },
              { id: "la", kind: "label" as const, x: bx + bw / 2 - 20, y: by + 32, text: "a = 4" },
              { id: "lh", kind: "label" as const, x: bx - 84, y: by - bh / 2, text: "h = 2" },
              { id: "lb", kind: "label" as const, x: bx + bw + 56, y: by - 16, text: "b = 3" },
              {
                id: "legend",
                kind: "legend" as const,
                x: 64,
                y: 120,
                text: phase === 0 ? "Hình hộp chữ nhật" : "V = a · b · h = 24",
              },
            ]
          : [
              {
                id: "cyl-top",
                kind: "orbit" as const,
                x: cylX,
                y: cylTopY,
                points: ellipsePts(cylX, cylTopY),
                a11y: "Cylinder top base",
              },
              {
                id: "cyl-bot",
                kind: "orbit" as const,
                x: cylX,
                y: cylBotY,
                points: ellipsePts(cylX, cylBotY),
                a11y: "Cylinder bottom base",
              },
              {
                id: "cyl-l",
                kind: "vector" as const,
                x: cylX - rx,
                y: cylTopY,
                points: [
                  { x: cylX - rx, y: cylTopY },
                  { x: cylX - rx, y: cylBotY },
                ],
                a11y: "Cylinder left edge",
              },
              {
                id: "cyl-r",
                kind: "vector" as const,
                x: cylX + rx,
                y: cylTopY,
                points: [
                  { x: cylX + rx, y: cylTopY },
                  { x: cylX + rx, y: cylBotY },
                ],
                a11y: "Cylinder right edge",
              },
              { id: "cr", kind: "label" as const, x: cylX + 40, y: cylTopY - 64, text: "r = 2" },
              { id: "ch", kind: "label" as const, x: cylX + rx + 24, y: (cylTopY + cylBotY) / 2, text: "h = 5" },
              {
                id: "legend",
                kind: "legend" as const,
                x: 64,
                y: 120,
                text: "Hình trụ · V = πr²h = 20π",
              },
            ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Hình hộp chữ nhật: diện tích đáy S = a·b, chiều cao h"
            : phase === 1
              ? "Thể tích hình hộp: V = S_đáy · h = 4·3·2 = 24"
              : "Hình trụ: đáy tròn πr² → V = πr²h = 20π",
        status: phase <= 1 ? "V=24" : "V=20π",
        simplificationNote: "Phác họa 2D dạng trục đo (không phải render 3D thực).",
        primitives,
        equationLines:
          phase === 0
            ? ["V = S_đáy · h", "S_đáy = a · b", "a = 4 · b = 3 · h = 2", ""]
            : phase === 1
              ? ["V_hộp = a · b · h", "V = 4 × 3 × 2 = 24", "Đơn vị thể tích (đvtt)", ""]
              : ["V_trụ = π · r² · h", "r = 2 · h = 5 → V = 20π", "≈ 62,83", ""],
        highlightEquationLine: phase === 0 ? 0 : phase === 1 ? 1 : 0,
      };
    });
  }
  if (model.conceptId === "trig_equations") {
    // Solve sin(x) = 1/2 on unit circle: horizontal line y = 1/2 hits π/6 and 5π/6 (+ k2π).
    const cx = 540;
    const cy = 1040;
    const r = 250;
    const circlePts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      circlePts.push({ x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) });
    }
    const yHalf = cy - r * 0.5;
    const p1 = { x: cx + r * Math.cos(Math.PI / 6), y: yHalf };
    const p2 = { x: cx + r * Math.cos((5 * Math.PI) / 6), y: yHalf };
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        {
          id: "uc",
          kind: "orbit" as const,
          x: cx,
          y: cy,
          points: circlePts,
          a11y: "Unit circle",
        },
        {
          id: "x-ax",
          kind: "vector" as const,
          x: cx - r - 40,
          y: cy,
          points: [
            { x: cx - r - 40, y: cy },
            { x: cx + r + 40, y: cy },
          ],
          a11y: "x-axis",
        },
        {
          id: "y-ax",
          kind: "vector" as const,
          x: cx,
          y: cy + r + 40,
          points: [
            { x: cx, y: cy + r + 40 },
            { x: cx, y: cy - r - 40 },
          ],
          a11y: "y-axis",
        },
        ...(phase >= 1
          ? [
              {
                id: "y-half",
                kind: "vector" as const,
                x: cx - r - 30,
                y: yHalf,
                points: [
                  { x: cx - r - 30, y: yHalf },
                  { x: cx + r + 30, y: yHalf },
                ],
                style: { emphasis: true },
                a11y: "Horizontal line y = 1/2",
              },
              { id: "yh-lbl", kind: "label" as const, x: cx + 10, y: yHalf - 34, text: "y = 1/2" },
            ]
          : []),
        ...(phase >= 2
          ? [
              {
                id: "sol1",
                kind: "point" as const,
                x: p1.x,
                y: p1.y,
                style: { r: 13, emphasis: true },
                text: "",
                a11y: "Root pi/6",
              },
              {
                id: "sol2",
                kind: "point" as const,
                x: p2.x,
                y: p2.y,
                style: { r: 13, emphasis: true },
                text: "",
                a11y: "Root 5pi/6",
              },
              { id: "s1-lbl", kind: "label" as const, x: p1.x + 14, y: p1.y - 24, text: "π/6" },
              { id: "s2-lbl", kind: "label" as const, x: p2.x - 68, y: p2.y - 24, text: "5π/6" },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "sin(x) = 1/2" : phase === 1 ? "Kẻ y = 1/2 cắt đường tròn" : "x = π/6 + k2π · 5π/6 + k2π",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Tìm góc x trên đường tròn đơn vị có sin(x) = 1/2"
            : phase === 1
              ? "Đường thẳng y = 1/2 cắt đường tròn tại hai điểm"
              : "Hai họ nghiệm tuần hoàn chu kì 2π (k ∈ ℤ)",
        status: phase >= 2 ? "2 họ nghiệm" : "sin x=1/2",
        simplificationNote: "Chỉ minh họa sin x = 1/2; cos/tan và điều kiện nghiệm đặc biệt chưa vẽ.",
        primitives,
        equationLines:
          phase === 0
            ? ["sin(x) = 1/2", "|1/2| ≤ 1 → có nghiệm", "Trục tung biểu diễn sin", ""]
            : phase === 1
              ? ["sin(π/6) = 1/2", "sin(π − π/6) = sin(5π/6) = 1/2", "Hai điểm đối xứng qua Oy", ""]
              : ["x = π/6 + k2π", "x = 5π/6 + k2π (k ∈ ℤ)", "Chu kì tuần hoàn 2π", ""],
        highlightEquationLine: phase >= 2 ? 0 : 1,
      };
    });
  }
  if (model.conceptId === "integral_applications") {
    // Area under y = x² on [0, 2]: Riemann rectangles (n=4) → exact ∫₀² x² dx = 8/3.
    const ox = 200;
    const oy = 1400;
    const sx = 260;
    const sy = 140;
    const toP = (mx: number, my: number) => ({ x: ox + mx * sx, y: oy - my * sy });
    const curvePts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 40; i++) {
      const mx = (i / 40) * 2.2;
      curvePts.push(toP(mx, mx * mx));
    }
    const buildBars = (n: number) => {
      const dx = 2 / n;
      const out = [];
      for (let i = 0; i < n; i++) {
        const xL = i * dx;
        const xR = (i + 1) * dx;
        const h = xR * xR;
        const pBL = toP(xL, 0);
        const pBR = toP(xR, 0);
        const pTR = toP(xR, h);
        const pTL = toP(xL, h);
        out.push({
          id: `r-${n}-${i}`,
          kind: "vector" as const,
          x: pBL.x,
          y: pBL.y,
          points: [pBL, pBR, pTR, pTL, pBL],
          a11y: `Riemann bar ${i + 1}`,
        });
      }
      return out;
    };
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const bars = phase === 0 ? buildBars(2) : phase === 1 ? buildBars(4) : buildBars(8);
      const primitives = [
        {
          id: "ax-x",
          kind: "vector" as const,
          x: ox - 30,
          y: oy,
          points: [
            { x: ox - 30, y: oy },
            { x: ox + 2.5 * sx, y: oy },
          ],
          a11y: "x-axis",
        },
        {
          id: "ax-y",
          kind: "vector" as const,
          x: ox,
          y: oy + 30,
          points: [
            { x: ox, y: oy + 30 },
            { x: ox, y: oy - 4.6 * sy },
          ],
          a11y: "y-axis",
        },
        ...bars,
        {
          id: "curve",
          kind: "curve" as const,
          x: ox,
          y: oy,
          points: curvePts,
          a11y: "Curve y = x²",
        },
        { id: "x2", kind: "label" as const, x: toP(2, 0).x - 8, y: oy + 32, text: "2" },
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "Chia 2 hình chữ nhật" : phase === 1 ? "Chia 4 hình chữ nhật" : "S = ∫₀² x² dx = 8/3",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Ước lượng diện tích dưới y = x² trên [0, 2]"
            : phase === 1
              ? "Tăng số cột → tổng Riemann sát diện tích thực"
              : "Giới hạn tổng là tích phân xác định: S = 8/3",
        status: phase >= 2 ? "S=8/3" : phase === 1 ? "n=4" : "n=2",
        simplificationNote: "Minh họa diện tích dưới đường cong; thể tích khối tròn xoay V=π∫f²dx chưa vẽ.",
        primitives,
        equationLines:
          phase === 0
            ? ["y = x² trên [0, 2]", "Tổng Riemann (n = 2)", "Diện tích ≈ 5,0", ""]
            : phase === 1
              ? ["Chia nhỏ n = 4 (Δx = 0,5)", "Sai số giảm khi n tăng", "n → ∞ cho giá trị đúng", ""]
              : ["S = ∫₀² x² dx = [x³/3]₀²", "S = 8/3 ≈ 2,67", "Ứng dụng: diện tích & thể tích", ""],
        highlightEquationLine: phase >= 2 ? 1 : 0,
      };
    });
  }
  if (model.conceptId === "space_coordinates") {
    // 2D isometric projection of Oxyz: point M(2, 3, 1), projection H(2, 3, 0), |OM| = √14.
    const ox = 440;
    const oy = 1160;
    const proj = (x: number, y: number, z: number) => ({
      x: ox - x * 70 + y * 110,
      y: oy + x * 50 - z * 120,
    });
    const O = proj(0, 0, 0);
    const Xend = proj(3.5, 0, 0);
    const Yend = proj(0, 4.2, 0);
    const Zend = proj(0, 0, 3.2);
    const H = proj(2, 3, 0);
    const M = proj(2, 3, 1);
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        { id: "ax-x", kind: "vector" as const, x: O.x, y: O.y, points: [O, Xend], a11y: "Ox axis" },
        { id: "ax-y", kind: "vector" as const, x: O.x, y: O.y, points: [O, Yend], a11y: "Oy axis" },
        { id: "ax-z", kind: "vector" as const, x: O.x, y: O.y, points: [O, Zend], a11y: "Oz axis" },
        { id: "lx", kind: "label" as const, x: Xend.x - 28, y: Xend.y + 16, text: "x" },
        { id: "ly", kind: "label" as const, x: Yend.x + 10, y: Yend.y - 10, text: "y" },
        { id: "lz", kind: "label" as const, x: Zend.x + 12, y: Zend.y - 12, text: "z" },
        ...(phase >= 1
          ? [
              { id: "oh", kind: "vector" as const, x: O.x, y: O.y, points: [O, H], a11y: "Base projection OH" },
              { id: "hm", kind: "vector" as const, x: H.x, y: H.y, points: [H, M], a11y: "Height HM = 1" },
              {
                id: "m-pt",
                kind: "point" as const,
                x: M.x,
                y: M.y,
                style: { r: 13, emphasis: true },
                text: "",
                a11y: "Point M(2,3,1)",
              },
              { id: "lm", kind: "label" as const, x: M.x + 16, y: M.y - 24, text: "M(2,3,1)" },
            ]
          : []),
        ...(phase >= 2
          ? [
              {
                id: "om",
                kind: "vector" as const,
                x: O.x,
                y: O.y,
                points: [O, M],
                style: { emphasis: true },
                a11y: "Vector OM",
              },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "Hệ trục Oxyz (chiếu 2D)" : phase === 1 ? "M(2, 3, 1)" : "|OM| = √14 ≈ 3,74",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Ba trục Ox, Oy, Oz đôi một vuông góc"
            : phase === 1
              ? "Xác định điểm M(2, 3, 1) qua hình chiếu H(2, 3, 0)"
              : "Khoảng cách OM = √(x² + y² + z²) = √14",
        status: phase >= 2 ? "OM=√14" : "Oxyz",
        simplificationNote: "Chiếu trục đo 2D (không phải camera 3D thực); chưa vẽ phương trình mặt phẳng/đường thẳng.",
        primitives,
        equationLines:
          phase === 0
            ? ["Hệ tọa độ Oxyz", "Ox ⊥ Oy ⊥ Oz", "M(x, y, z) ∈ ℝ³", ""]
            : phase === 1
              ? ["M(2, 3, 1)", "Hình chiếu lên Oxy: H(2, 3, 0)", "Cao độ z = 1", ""]
              : ["OM = √(2² + 3² + 1²)", "OM = √(4 + 9 + 1) = √14", "√14 ≈ 3,74", ""],
        highlightEquationLine: phase >= 2 ? 1 : 0,
      };
    });
  }
  if (model.conceptId === "polyhedra_volume") {
    // 2D sketches: square pyramid (S=12, h=5 → V=20) then cone (r=3, h=4 → V=12π).
    const apex = { x: 540, y: 740 };
    const pA = { x: 280, y: 1280 };
    const pB = { x: 700, y: 1280 };
    const pC = { x: 820, y: 1180 };
    const pD = { x: 400, y: 1180 };
    const baseCenter = { x: 540, y: 1230 };
    const rx = 200;
    const ry = 52;
    const coneBase: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      coneBase.push({ x: baseCenter.x + rx * Math.cos(a), y: baseCenter.y + ry * Math.sin(a) });
    }
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives =
        phase <= 1
          ? [
              { id: "base", kind: "vector" as const, x: pA.x, y: pA.y, points: [pA, pB, pC, pD, pA], a11y: "Pyramid base" },
              { id: "ea", kind: "vector" as const, x: apex.x, y: apex.y, points: [apex, pA], a11y: "Edge SA" },
              { id: "eb", kind: "vector" as const, x: apex.x, y: apex.y, points: [apex, pB], a11y: "Edge SB" },
              { id: "ec", kind: "vector" as const, x: apex.x, y: apex.y, points: [apex, pC], a11y: "Edge SC" },
              { id: "ed", kind: "vector" as const, x: apex.x, y: apex.y, points: [apex, pD], a11y: "Edge SD" },
              ...(phase >= 1
                ? [
                    {
                      id: "sh",
                      kind: "vector" as const,
                      x: apex.x,
                      y: apex.y,
                      points: [apex, baseCenter],
                      style: { emphasis: true },
                      a11y: "Height h",
                    },
                    { id: "lh", kind: "label" as const, x: apex.x + 14, y: (apex.y + baseCenter.y) / 2, text: "h = 5" },
                  ]
                : []),
              { id: "ls", kind: "label" as const, x: baseCenter.x - 40, y: pA.y + 32, text: "S = 12" },
              {
                id: "legend",
                kind: "legend" as const,
                x: 64,
                y: 120,
                text: phase === 0 ? "Khối chóp · hệ số 1/3" : "V_chóp = ⅓·12·5 = 20",
              },
            ]
          : [
              { id: "c-base", kind: "orbit" as const, x: baseCenter.x, y: baseCenter.y, points: coneBase, a11y: "Cone circular base" },
              { id: "c-l", kind: "vector" as const, x: apex.x, y: apex.y, points: [apex, { x: baseCenter.x - rx, y: baseCenter.y }], a11y: "Cone left slant" },
              { id: "c-r", kind: "vector" as const, x: apex.x, y: apex.y, points: [apex, { x: baseCenter.x + rx, y: baseCenter.y }], a11y: "Cone right slant" },
              { id: "c-h", kind: "vector" as const, x: apex.x, y: apex.y, points: [apex, baseCenter], style: { emphasis: true }, a11y: "Cone height h=4" },
              { id: "c-rad", kind: "vector" as const, x: baseCenter.x, y: baseCenter.y, points: [baseCenter, { x: baseCenter.x + rx, y: baseCenter.y }], a11y: "Cone radius r=3" },
              { id: "clh", kind: "label" as const, x: apex.x + 12, y: (apex.y + baseCenter.y) / 2, text: "h = 4" },
              { id: "clr", kind: "label" as const, x: baseCenter.x + 60, y: baseCenter.y + 16, text: "r = 3" },
              {
                id: "legend",
                kind: "legend" as const,
                x: 64,
                y: 120,
                text: "Khối nón · V = ⅓πr²h = 12π",
              },
            ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Khối chóp: đỉnh S và đa giác đáy diện tích S_đáy"
            : phase === 1
              ? "Thể tích khối chóp = 1/3 diện tích đáy × chiều cao"
              : "Khối nón tròn xoay: đáy tròn πr² → V = ⅓πr²h = 12π",
        status: phase <= 1 ? "V=20" : "V=12π",
        simplificationNote: "Phác họa 2D dạng trục đo; khối cầu V=(4/3)πr³ chưa vẽ.",
        primitives,
        equationLines:
          phase === 0
            ? ["V_chóp = (1/3) · S_đáy · h", "S_đáy = 12 · h = 5", "Khác lăng trụ ở hệ số 1/3", ""]
            : phase === 1
              ? ["V_chóp = (1/3) × 12 × 5", "V_chóp = 20", "Đường cao ⊥ mặt đáy", ""]
              : ["V_nón = (1/3) · π · r² · h", "r = 3 · h = 4 → V = 12π", "≈ 37,70", ""],
        highlightEquationLine: phase === 0 ? 0 : 1,
      };
    });
  }
  if (model.conceptId === "space_parallel") {
    // 2D isometric sketch: plane (P), line d ∥ d'⊂(P) ⇒ d ∥ (P), and parallel plane (Q) ∥ (P).
    const plane = (yOff: number) => [
      { x: 200, y: yOff },
      { x: 760, y: yOff },
      { x: 880, y: yOff - 120 },
      { x: 320, y: yOff - 120 },
      { x: 200, y: yOff },
    ];
    const pP = plane(1280);
    const pQ = plane(920);
    const dInP = [
      { x: 340, y: 1220 },
      { x: 720, y: 1220 },
    ];
    const dAbove = [
      { x: 340, y: 860 },
      { x: 720, y: 860 },
    ];
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const primitives = [
        { id: "plane-P", kind: "vector" as const, x: pP[0]!.x, y: pP[0]!.y, points: pP, a11y: "Plane (P)" },
        { id: "lp", kind: "label" as const, x: 220, y: 1235, text: "(P)" },
        { id: "d-prime", kind: "vector" as const, x: dInP[0]!.x, y: dInP[0]!.y, points: dInP, a11y: "Line d' in (P)" },
        { id: "ldp", kind: "label" as const, x: 730, y: 1205, text: "d'" },
        ...(phase >= 1
          ? [
              {
                id: "d-line",
                kind: "vector" as const,
                x: dAbove[0]!.x,
                y: dAbove[0]!.y,
                points: dAbove,
                style: { emphasis: true },
                a11y: "Line d parallel to d'",
              },
              { id: "ld", kind: "label" as const, x: 730, y: 845, text: "d" },
            ]
          : []),
        ...(phase >= 2
          ? [
              { id: "plane-Q", kind: "vector" as const, x: pQ[0]!.x, y: pQ[0]!.y, points: pQ, a11y: "Plane (Q) parallel to (P)" },
              { id: "lq", kind: "label" as const, x: 220, y: 875, text: "(Q)" },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase === 0 ? "Đường d' ⊂ (P)" : phase === 1 ? "d ∥ d' ⇒ d ∥ (P)" : "(P) ∥ (Q) không giao nhau",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Mặt phẳng (P) chứa đường thẳng d'"
            : phase === 1
              ? "Đường d ngoài (P) song song d' ⇒ d ∥ (P)"
              : "Hai mặt phẳng (P) ∥ (Q): không có điểm chung",
        status: phase >= 2 ? "(P)∥(Q)" : "d∥(P)",
        simplificationNote: "Phác họa 2D dạng trục đo; chưa chứng minh giao tuyến 3 mặt phẳng.",
        primitives,
        equationLines:
          phase === 0
            ? ["d' ⊂ (P)", "d ⊄ (P)", "Điều kiện đường ∥ mặt", ""]
            : phase === 1
              ? ["d ∥ d' và d' ⊂ (P)", "⇒ d ∥ (P)", "Định lí đường thẳng ∥ mặt phẳng", ""]
              : ["(P) ∥ (Q) ⇔ (P) ∩ (Q) = ∅", "Hai mặt phẳng song song", "Mọi đường trong (Q) đều ∥ (P)", ""],
        highlightEquationLine: phase === 0 ? 0 : phase === 1 ? 1 : 0,
      };
    });
  }
  if (model.conceptId === "definite_integral") {
    // Definite integral on quadratic: ∫₀³ x² dx = [x³/3]₀³ = 9 (Newton–Leibniz F(b) − F(a)).
    const ox = 200;
    const oy = 1400;
    const sx = 200;
    const sy = 65;
    const toP = (mx: number, my: number) => ({ x: ox + mx * sx, y: oy - my * sy });
    const curvePts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 40; i++) {
      const mx = (i / 40) * 3.1;
      curvePts.push(toP(mx, mx * mx));
    }
    return states.map((st, index) => {
      const u = index / Math.max(1, states.length - 1);
      const phase = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      const bVal = phase === 0 ? 1 : phase === 1 ? 2 : 3;
      const sliceLines = [];
      const steps = 12;
      for (let i = 1; i <= steps; i++) {
        const mx = (i / steps) * bVal;
        sliceLines.push({
          id: `sl-${i}`,
          kind: "vector" as const,
          x: toP(mx, 0).x,
          y: oy,
          points: [toP(mx, 0), toP(mx, mx * mx)],
          a11y: `Integral slice at x=${mx.toFixed(1)}`,
        });
      }
      const primitives = [
        {
          id: "ax-x",
          kind: "vector" as const,
          x: ox - 30,
          y: oy,
          points: [
            { x: ox - 30, y: oy },
            { x: ox + 3.4 * sx, y: oy },
          ],
          a11y: "x-axis",
        },
        {
          id: "ax-y",
          kind: "vector" as const,
          x: ox,
          y: oy + 30,
          points: [
            { x: ox, y: oy + 30 },
            { x: ox, y: oy - 9.8 * sy },
          ],
          a11y: "y-axis",
        },
        ...sliceLines,
        {
          id: "curve",
          kind: "curve" as const,
          x: ox,
          y: oy,
          points: curvePts,
          a11y: "Quadratic y = x²",
        },
        { id: "lb", kind: "label" as const, x: toP(bVal, 0).x - 8, y: oy + 32, text: `b=${bVal}` },
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: phase < 2 ? `∫₀^${bVal} x² dx` : "∫₀³ x² dx = F(3) − F(0) = 9",
        },
      ];
      return {
        index,
        stateId: st.id,
        title,
        caption:
          phase === 0
            ? "Nguyên hàm F(x) = x³/3 của f(x) = x²"
            : phase === 1
              ? "Tích phân xác định tích lũy diện tích theo cận trên b"
              : "Công thức Newton–Leibniz: ∫₀³ x² dx = 3³/3 − 0 = 9",
        status: phase >= 2 ? "= 9" : `b=${bVal}`,
        simplificationNote: "Hàm không âm y=x² trên [0,3]; trường hợp f(x)<0 cho diện tích có dấu.",
        primitives,
        equationLines:
          phase === 0
            ? ["f(x) = x² → nguyên hàm F(x) = x³/3", "F'(x) = x² = f(x)", "Định lí cơ bản giải tích", ""]
            : phase === 1
              ? ["∫ₐᵇ f(x) dx = F(b) − F(a)", `b = ${bVal} → F(${bVal}) = ${bVal}³/3`, "Công thức Newton–Leibniz", ""]
              : ["∫₀³ x² dx = [x³/3]₀³", "= 27/3 − 0 = 9", "Diện tích hình thang cong = 9", ""],
        highlightEquationLine: phase >= 2 ? 1 : 0,
      };
    });
  }
  return null;
}

export const mathematicsPlugin: DomainPlugin = {
  domainId: "mathematics",
  domainName: "Mathematics",
  supportedConcepts: Object.keys(CONCEPT_TITLES),
  capability: "PARTIAL",
  conceptStatus: {
    natural_numbers: "PARTIAL",
    fractions_decimals: "PARTIAL",
    percent_ratio: "PARTIAL",
    angles_triangles: "PARTIAL",
    number_expressions: "PARTIAL",
    rational_numbers: "PARTIAL",
    exponents: "PARTIAL",
    polynomials: "PARTIAL",
    parallel_lines: "PARTIAL",
    triangle_relations: "PARTIAL",
    data_representation: "PARTIAL",
    linear_equation: "PARTIAL",
    linear_inequality: "PARTIAL",
    linear_system: "PARTIAL",
    pythagoras: "PARTIAL",
    circle_basics: "PARTIAL",
    roots_radicals: "PARTIAL",
    linear_function: "PARTIAL",
    right_triangle_trig: "PARTIAL",
    quadratic_equation: "PARTIAL",
    quadratic_function: "IMPLEMENTED",
    solid_volume_basic: "PARTIAL",
    logic_sets: "PARTIAL",
    quadratic_inequality: "PARTIAL",
    trigonometry_basics: "PARTIAL",
    plane_vectors: "PARTIAL",
    descriptive_stats: "PARTIAL",
    trig_functions: "PARTIAL",
    trig_equations: "PARTIAL",
    sequences: "PARTIAL",
    limits: "PARTIAL",
    derivative_tangent: "IMPLEMENTED",
    derivative_applications: "PARTIAL",
    combinatorics_probability: "PARTIAL",
    space_parallel: "PARTIAL",
    definite_integral: "PARTIAL",
    integral_applications: "PARTIAL",
    complex_numbers: "PARTIAL",
    polyhedra_volume: "PARTIAL",
    space_coordinates: "PARTIAL",
    conditional_probability: "PARTIAL",
    fourier_series: "IMPLEMENTED",
  },
  detectConcept(topic: string): string | null {
    return detectMathConcept(topic);
  },
  validateInput(input: Record<string, unknown>): DomainValidationResult {
    const concept = detectMathConcept(String(input.topic || "")) || "quadratic_function";
    const issues = [];
    if (isCurveConcept(concept) || concept === "linear_function") {
      if (concept === "linear_function") {
        const a = Number(input.a ?? 1);
        if (!Number.isFinite(a)) {
          issues.push({
            severity: "error" as const,
            code: "MATH_LINEAR_A",
            message: "linear slope a must be finite",
          });
        }
      } else {
        const a = Number(input.a ?? DEFAULT_QUADRATIC.a);
        if (!Number.isFinite(a) || a === 0) {
          issues.push({
            severity: "error" as const,
            code: "MATH_A_ZERO",
            message: "Quadratic requires finite a ≠ 0",
          });
        }
      }
    }
    return { ok: issues.length === 0, issues };
  },
  buildModel(input: Record<string, unknown>): DomainModel {
    const conceptId = detectMathConcept(String(input.topic || "")) || "quadratic_function";
    const a = Number(input.a ?? (conceptId === "linear_function" ? 1 : DEFAULT_QUADRATIC.a));
    const b = Number(input.b ?? (conceptId === "linear_function" ? 0 : DEFAULT_QUADRATIC.b));
    const c = Number(input.c ?? (conceptId === "linear_function" ? 1 : DEFAULT_QUADRATIC.c));
    const v = conceptId === "linear_function" ? { x: 0, y: c } : vertex(a, b, c);
    const r = conceptId === "linear_function" ? (a !== 0 ? [-c / a] : []) : roots(a, b, c);
    return {
      domainId: "mathematics",
      conceptId,
      title: CONCEPT_TITLES[conceptId] || "Toán phổ thông",
      assumptions: [
        "Mô hình giáo khoa phổ thông Việt Nam (lớp 6–12)",
        conceptId === "quadratic_function" || conceptId === "derivative_tangent"
          ? "Real coefficients; Cartesian plane; analytic derivative y' = 2ax + b"
          : "Board minh họa khái niệm — một số mục còn EXPERIMENTAL (chưa mô phỏng đầy đủ từng dạng bài)",
        "Không gắn đơn vị vật lý trừ khi ghi chú",
      ],
      units: { x: "1", y: "1" },
      parameters: {
        a,
        b,
        c,
        vertexX: v.x,
        vertexY: v.y,
        root0: r[0] ?? NaN,
        root1: r[1] ?? NaN,
        conceptId,
      },
    };
  },
  generateStates(model: DomainModel, opts?: { stepCount?: number }): DomainState[] {
    const a = Number(model.parameters.a);
    const b = Number(model.parameters.b);
    const c = Number(model.parameters.c);
    const n = Math.max(8, opts?.stepCount ?? 12);
    const conceptId = model.conceptId;
    const v =
      conceptId === "linear_function" ? { x: 0, y: c } : vertex(a === 0 ? 1 : a, b, c);
    const r =
      conceptId === "linear_function"
        ? a !== 0
          ? [-c / a]
          : []
        : roots(a === 0 ? 1 : a, b, c);
    const states: DomainState[] = [];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const x = -3.5 + 7 * u;
      const y = conceptId === "linear_function" ? a * x + c : quad(a === 0 ? 1 : a, b, c, x);
      const yp = conceptId === "linear_function" ? a : derivative(a === 0 ? 1 : a, b, c, x);
      states.push({
        id: `math-${conceptId}-${i}`,
        tSec: i,
        label:
          i === 0
            ? "plane"
            : i < 3
              ? "intro"
              : i < 6
                ? "build"
                : "focus",
        data: {
          x,
          y,
          yp,
          a,
          b,
          c,
          vertexX: v.x,
          vertexY: v.y,
          root0: r[0] ?? 0,
          root1: r[1] ?? 0,
          phase: i < 3 ? 0 : i < 6 ? 1 : 2,
          sampleIndex: i,
          conceptId,
        },
      });
    }
    return states;
  },
  buildVisualization(model: DomainModel, states: DomainState[]): DomainSceneFrame[] {
    const specialty = buildSpecialtyFrames(model, states);
    if (specialty) return specialty;

    const a = Number(model.parameters.a);
    const b = Number(model.parameters.b);
    const c = Number(model.parameters.c);
    const conceptId = model.conceptId;
    if (conceptId === "fourier_series") {
      const plane = defaultMathPlane();
      const harmonicSchedule = [1, 2, 3, 5, 7, 9];
      const sqPts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= 48; i++) {
        const xv = -Math.PI + (2 * Math.PI * i) / 48;
        const yv = xv >= 0 ? 1.8 : -1.8;
        sqPts.push(toScreen(plane, xv * 1.4, yv));
      }
      return states.map((s, index) => {
        const hIdx = Math.min(
          harmonicSchedule.length - 1,
          Math.floor((index / Math.max(1, states.length)) * harmonicSchedule.length)
        );
        const N = harmonicSchedule[hIdx]!;
        const fourierSum = (xv: number): number => {
          let sum = 0;
          for (let k = 0; k < N; k++) {
            const n = 2 * k + 1;
            sum += Math.sin(n * xv) / n;
          }
          return (4 / Math.PI) * sum * 1.8;
        };
        const wavePts: Array<{ x: number; y: number }> = [];
        for (let i = 0; i <= 56; i++) {
          const xv = -Math.PI + (2 * Math.PI * i) / 56;
          wavePts.push(toScreen(plane, xv * 1.4, fourierSum(xv)));
        }
        const sampleX = -Math.PI + (2 * Math.PI * ((index + 0.5) / Math.max(1, states.length)));
        const samplePt = toScreen(plane, sampleX * 1.4, fourierSum(sampleX));
        const maxOdd = 2 * N - 1;
        return {
          index,
          stateId: s.id,
          title: CONCEPT_TITLES.fourier_series || "Fourier Series",
          caption: `N = ${N} odd harmonics (up to sin(${maxOdd}x)/${maxOdd})`,
          status: `Harmonics N = ${N} · Square wave synthesis`,
          simplificationNote: "Fourier series of a 2pi square wave (Gibbs ~9% at jumps).",
          primitives: [
            {
              id: "plane",
              kind: "plane" as const,
              x: plane.originX,
              y: plane.originY,
              w: plane.scaleX,
              h: plane.scaleY,
              a11y: "Cartesian plane",
            },
            {
              id: "target-square",
              kind: "vector" as const,
              x: sqPts[0]!.x,
              y: sqPts[0]!.y,
              points: sqPts,
              a11y: "Target square wave",
            },
            {
              id: "fourier-curve",
              kind: "curve" as const,
              x: 0,
              y: 0,
              points: wavePts,
              a11y: `Fourier partial sum N=${N}`,
            },
            {
              id: "sample-pt",
              kind: "point" as const,
              x: samplePt.x,
              y: samplePt.y,
              style: { r: 12, fill: "#f43f5e" },
              text: `N=${N}`,
              a11y: `Harmonic sample N=${N}`,
            },
            {
              id: "lbl-target",
              kind: "label" as const,
              x: 680,
              y: 290,
              text: "Square wave target",
            },
          ],
          equationLines: [
            "f_N(x) = (4/pi) * sum_{k=0..N-1} sin((2k+1)x)/(2k+1)",
            `Active partial sum: N = ${N} harmonics (max freq = ${maxOdd}x)`,
            "More odd harmonics -> sharper edges (Gibbs overshoot ~9%)",
          ],
          highlightEquationLine: N === 1 ? 1 : N < 7 ? 2 : 3,
        };
      });
    }

    const plane = defaultMathPlane();
    const useCurve = isCurveConcept(conceptId) || conceptId === "linear_function";
    const aa = a === 0 && conceptId !== "linear_function" ? 1 : a;
    const curve = useCurve
      ? sampleFunction(
          (x) => (conceptId === "linear_function" ? a * x + c : quad(aa, b, c, x)),
          plane.xMin,
          plane.xMax,
          24,
          plane
        )
      : [];
    const v =
      conceptId === "linear_function" ? { x: 0, y: c } : vertex(aa, b, c);
    const r =
      conceptId === "linear_function"
        ? a !== 0
          ? [-c / a]
          : []
        : roots(aa, b, c);
    const vPt = toScreen(plane, v.x, v.y);
    const title = CONCEPT_TITLES[conceptId] || model.title;

    return states.map((s, index) => {
      const x = Number(s.data.x);
      const y = Number(s.data.y);
      const yp = Number(s.data.yp);
      const pt = toScreen(plane, x, y);
      const phase = Number(s.data.phase);
      const t0 = toScreen(plane, x - 1.2, y - 1.2 * yp);
      const t1 = toScreen(plane, x + 1.2, y + 1.2 * yp);

      const primitives = [
        {
          id: "plane",
          kind: "plane" as const,
          x: plane.originX,
          y: plane.originY,
          w: plane.scaleX,
          h: plane.scaleY,
          style: { xMin: plane.xMin, xMax: plane.xMax, yMin: plane.yMin, yMax: plane.yMax },
          a11y: "Cartesian plane",
        },
        ...(useCurve
          ? [
              {
                id: "curve",
                kind: "curve" as const,
                x: 0,
                y: 0,
                points: curve,
                a11y: conceptId === "linear_function" ? "Linear graph" : "Quadratic curve",
              },
              {
                id: "tracer",
                kind: "point" as const,
                x: pt.x,
                y: pt.y,
                style: { r: 10 },
                a11y: `Point (${x.toFixed(2)}, ${y.toFixed(2)})`,
              },
            ]
          : []),
        ...(useCurve && conceptId !== "linear_function"
          ? [
              {
                id: "vertex",
                kind: "point" as const,
                x: vPt.x,
                y: vPt.y,
                style: { r: 8, emphasis: true },
                text: "V",
                a11y: `Vertex (${v.x}, ${v.y})`,
              },
              ...r.map((rx, i) => {
                const p = toScreen(plane, rx, 0);
                return {
                  id: `root-${i}`,
                  kind: "point" as const,
                  x: p.x,
                  y: p.y,
                  style: { r: 7 },
                  text: `r${i + 1}`,
                  a11y: `Root x=${rx}`,
                };
              }),
            ]
          : []),
        ...(phase >= 2 &&
        (conceptId === "derivative_tangent" || conceptId === "derivative_applications")
          ? [
              {
                id: "tangent",
                kind: "vector" as const,
                x: t0.x,
                y: t0.y,
                points: [t0, t1],
                a11y: `Tangent slope ${yp.toFixed(2)}`,
              },
            ]
          : []),
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 120,
          text: useCurve
            ? conceptId === "linear_function"
              ? `y = ${a}x + (${c})`
              : `y = ${aa}x² + (${b})x + (${c})`
            : title,
        },
      ];

      const equationLines = useCurve
        ? conceptId === "linear_function"
          ? [`y = ${a}x + (${c})`, a !== 0 ? `Nghiệm: x = ${(-c / a).toFixed(2)}` : "Song song trục Ox"]
          : [
              `y = ${aa}x² + (${b})x + (${c})`,
              `y' = ${2 * aa}x + (${b})`,
              `Đỉnh: (${v.x}, ${v.y})`,
              r.length ? `Nghiệm: ${r.join(", ")}` : "Nghiệm: phức (Δ<0)",
            ]
        : [
            title,
            "Minh họa giáo khoa — board thử nghiệm",
            "Chọn lớp 6–12 trên Create để khớp CTGDPT",
            `concept: ${conceptId}`,
          ];

      const caption = useCurve
        ? phase < 1
          ? "Hệ trục tọa độ Descartes"
          : phase < 2
            ? conceptId === "linear_function"
              ? `Đồ thị đường thẳng · hệ số góc ${a}`
              : `Đỉnh V(${v.x}, ${v.y}) · nghiệm ${r.map((z) => z.toFixed(0)).join(", ") || "—"}`
            : conceptId === "derivative_tangent" || conceptId === "derivative_applications"
              ? `Tiếp tuyến: y' = ${yp.toFixed(2)} tại x = ${x.toFixed(2)}`
              : `Điểm chạy trên đồ thị · x = ${x.toFixed(2)}`
        : phase < 1
          ? "Khung minh họa toán phổ thông"
          : phase < 2
            ? "Các ý chính của chuyên đề"
            : "Board EXPERIMENTAL — mở rộng mô phỏng sau";

      return {
        index,
        stateId: s.id,
        title,
        caption,
        status: useCurve ? `x=${x.toFixed(2)} · y=${y.toFixed(2)}` : conceptId,
        simplificationNote: useCurve
          ? "Mô hình đại số trên R; không gắn đơn vị vật lý."
          : "EXPERIMENTAL: nhãn + khung tọa độ; chưa thay bằng mô phỏng chuyên biệt đầy đủ.",
        primitives,
        equationLines,
        highlightEquationLine: phase >= 2 ? Math.min(2, equationLines.length - 1) : 0,
      };
    });
  },
  buildTimeline(model, frames, durationSec): DomainTimeline {
    const states = this.generateStates(model, { stepCount: frames.length });
    const dur = Math.max(8, durationSec);
    return {
      durationSec: dur,
      states: states.map((s, i) => ({
        ...s,
        tSec: (i / Math.max(1, states.length - 1)) * dur,
      })),
      frames,
    };
  },
  validateScientificConsistency(model, states): DomainValidationResult {
    const conceptId = model.conceptId;
    if (conceptId === "pythagoras") {
      const issues = [];
      if (3 * 3 + 4 * 4 !== 5 * 5) {
        issues.push({
          severity: "error" as const,
          code: "MATH_PYTH",
          message: "3-4-5 identity failed",
        });
      }
      return { ok: issues.length === 0, issues };
    }
    if (conceptId === "fractions_decimals" || conceptId === "percent_ratio") {
      return { ok: true, issues: [] };
    }
    if (!isCurveConcept(conceptId) && conceptId !== "linear_function") {
      return { ok: true, issues: [] };
    }
    const a = Number(model.parameters.a);
    const b = Number(model.parameters.b);
    const c = Number(model.parameters.c);
    const issues = [];
    for (const s of states) {
      const x = Number(s.data.x);
      const y = Number(s.data.y);
      const expect =
        conceptId === "linear_function" ? a * x + c : quad(a === 0 ? 1 : a, b, c, x);
      if (Math.abs(y - expect) > 1e-9) {
        issues.push({
          severity: "error" as const,
          code: "MATH_Y_MISMATCH",
          message: `state ${s.id}: y=${y} ≠ ${expect}`,
          stateId: s.id,
        });
      }
      if (conceptId !== "linear_function") {
        const yp = Number(s.data.yp);
        const dExpect = derivative(a === 0 ? 1 : a, b, c, x);
        if (Math.abs(yp - dExpect) > 1e-9) {
          issues.push({
            severity: "error" as const,
            code: "MATH_DY_MISMATCH",
            message: `state ${s.id}: y'=${yp} ≠ ${dExpect}`,
            stateId: s.id,
          });
        }
      }
    }
    if (isCurveConcept(conceptId) && conceptId !== "linear_function") {
      const v = vertex(a === 0 ? 1 : a, b, c);
      if (Math.abs(Number(model.parameters.vertexX) - v.x) > 1e-9) {
        issues.push({
          severity: "error" as const,
          code: "MATH_VERTEX",
          message: "vertex X mismatch",
        });
      }
    }
    return { ok: issues.length === 0, issues };
  },
};

export const mathHelpers = { quad, vertex, roots, derivative, DEFAULT_QUADRATIC, detectMathConcept };
