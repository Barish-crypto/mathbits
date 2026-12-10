/**
 * M8.9 / M8.11 — Vietnamese Video Localization Layer
 *
 * Translates all on-screen video text (header pills, domain badges, topic titles,
 * scene headlines, takeaways, synced captions/SRT, domain centerpiece labels, and
 * telemetry metric cards) to faithful Vietnamese while preserving scientific accuracy
 * and standard technical notation (O(n log n), SHA-256, RK4, MSE, m/s^2, etc.).
 *
 * Brand badge ("MathBits") is intentionally NOT translated.
 */
import type { M87ComposedExperience, M87ComposedScene, M87SubtitleCueRecord } from "../m87/types.js";
import { buildVoiceSyncedSubtitles, clampSubtitleCuesToMediaCap } from "../pipeline/subtitleTiming.js";

export type M89VideoLocale = "vi" | "en";

export const DEFAULT_M89_VIDEO_LOCALE: M89VideoLocale = "vi";

export type VisualDomainBadgeKey =
  | "cryptography"
  | "ai"
  | "physics"
  | "astronomy"
  | "biology"
  | "chemistry"
  | "mathematics"
  | "algorithms";

const DOMAIN_BADGE_MAP: Record<M89VideoLocale, Record<VisualDomainBadgeKey, string>> = {
  vi: {
    cryptography: "MẬT MÃ",
    ai: "TRÍ TUỆ NHÂN TẠO",
    physics: "VẬT LÝ",
    astronomy: "THIÊN VĂN",
    biology: "SINH HỌC",
    chemistry: "HÓA HỌC",
    mathematics: "TOÁN HỌC",
    algorithms: "THUẬT TOÁN",
  },
  en: {
    cryptography: "CRYPTOGRAPHY",
    ai: "AI & ML",
    physics: "PHYSICS",
    astronomy: "ASTRONOMY",
    biology: "BIOLOGY",
    chemistry: "CHEMISTRY",
    mathematics: "MATHEMATICS",
    algorithms: "ALGORITHMS",
  },
};

export interface CenterpieceStrings {
  algorithmsHeader: string;
  sortingHeader: string;
  astarHeader: string;
  mathematicsHeader: string;
  calculusHeader: string;
  physicsHeader: string;
  projectileHeader: string;
  astronomyHeader: string;
  cryptographyHeader: string;
  cryptoStages: [string, string, string];
  cryptoVerifiedSuffix: string;
  aiHeader: string;
  biologyHeader: string;
  dnaHeader: string;
  chemistryHeader: string;
}

const CENTERPIECE_STRINGS: Record<M89VideoLocale, CenterpieceStrings> = {
  vi: {
    algorithmsHeader: "MÔ PHỎNG THỰC THI | O(n log n)",
    sortingHeader: "SẮP XẾP CHIA ĐỂ TRỊ | MERGE SORT O(n log n)",
    astarHeader: "LƯỚI TÌM ĐƯỜNG A* | f(n) = g(n) + h(n)",
    mathematicsHeader: "ĐỒ THỊ HÀM SỐ | f(x) & TIẾP TUYẾN",
    calculusHeader: "GIẢI TÍCH THỰC | f(x)=x^2, f'(x)=2x & TÍCH PHÂN",
    physicsHeader: "QUỸ ĐẠO ĐỘNG LỰC | VẬN TỐC & LỰC",
    projectileHeader: "QUỸ ĐẠO NÉM XIÊN RK4 | y(t) & TRỌNG TRƯỜNG g",
    astronomyHeader: "QUỸ ĐẠO THIÊN THỂ | VẬN TỐC QUỸ ĐẠO",
    cryptographyHeader: "QUY TRÌNH BĂM | VÒNG SHA-256",
    cryptoStages: ["ĐẦU VÀO", "VÒNG BĂM", "MÃ BĂM"],
    cryptoVerifiedSuffix: "(ĐÃ XÁC MINH)",
    aiHeader: "LAN TRUYỀN THUẬN | LỚP & TRỌNG SỐ",
    biologyHeader: "CẤU TRÚC PHÂN TỬ | LIÊN KẾT ĐỘNG",
    dnaHeader: "NHÂN ĐÔI DNA & DỊCH MÃ | A-T, C-G -> PROTEIN",
    chemistryHeader: "PHẢN ỨNG HÓA HỌC | CẤU TRÚC PHÂN TỬ",
  },
  en: {
    algorithmsHeader: "LIVE EXECUTION TRACE | O(n log n)",
    sortingHeader: "DIVIDE & CONQUER SORT | MERGE SORT O(n log n)",
    astarHeader: "A* GRID SEARCH | f(n) = g(n) + h(n)",
    mathematicsHeader: "FUNCTION CURVE | f(x) & TANGENT",
    calculusHeader: "REAL CALCULUS | f(x)=x^2, f'(x)=2x & INTEGRAL",
    physicsHeader: "DYNAMICAL TRAJECTORY | ORBIT & VELOCITY",
    projectileHeader: "RK4 PROJECTILE ARC | y(t) & GRAVITY g",
    astronomyHeader: "ORBITAL DYNAMICS | TRAJECTORY & VELOCITY",
    cryptographyHeader: "HASH PIPELINE | SHA-256 ROUNDS",
    cryptoStages: ["INPUT", "ROUNDS", "DIGEST"],
    cryptoVerifiedSuffix: "(VERIFIED)",
    aiHeader: "NEURAL FORWARD PASS | LAYERS & WEIGHTS",
    biologyHeader: "MOLECULAR STRUCTURE | DYNAMIC BONDS",
    dnaHeader: "DNA REPLICATION & CODONS | A-T, C-G -> PROTEIN",
    chemistryHeader: "MOLECULAR STRUCTURE | CHEMICAL BONDS",
  },
};

export function getSceneEditorialCue(
  sceneIndex: number,
  totalScenes: number,
  locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE
): { kind: "hook" | "body" | "cta"; label: string } {
  if (sceneIndex === 0) {
    return {
      kind: "hook",
      label: locale === "vi" ? "MỞ ĐẦU · CƠ CHẾ CỐT LÕI" : "OPENING HOOK · CORE MECHANISM",
    };
  }
  if (totalScenes > 1 && sceneIndex === totalScenes - 1) {
    return {
      kind: "cta",
      label:
        locale === "vi"
          ? "TÓM TẮT · LƯU LẠI & THEO DÕI MATHBITS"
          : "TAKEAWAY · SAVE & FOLLOW MATHBITS",
    };
  }
  return {
    kind: "body",
    label: locale === "vi" ? `BƯỚC ${sceneIndex + 1} / ${totalScenes}` : `STEP ${sceneIndex + 1} / ${totalScenes}`,
  };
}

export function resolveDomainBadgeLabel(key: VisualDomainBadgeKey, locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE): string {
  return DOMAIN_BADGE_MAP[locale][key];
}

export function formatHeaderPillText(
  badge: string,
  sceneIndex: number,
  totalScenes: number,
  locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE
): string {
  if (locale === "vi") {
    return `LĨNH VỰC: ${badge} | CẢNH ${sceneIndex + 1}/${totalScenes}`;
  }
  return `${badge} | SCENE ${sceneIndex + 1}/${totalScenes}`;
}

export function getCenterpieceStrings(locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE): CenterpieceStrings {
  return CENTERPIECE_STRINGS[locale];
}

function foldKey(input: string): string {
  return String(input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9*+]+/g, " ")
    .trim();
}

const CURATED_TOPIC_TITLES_VI: ReadonlyArray<{ pattern: RegExp; title: string }> = [
  { pattern: /bitcoin|proof of work|thuat toan bitcoin/, title: "Bằng chứng công việc Bitcoin — SHA-256 & Xác minh khối" },
  { pattern: /neural network|forward propagation|mang no ron/, title: "Lan truyền thuận của mạng nơ-ron & Huấn luyện" },
  { pattern: /\ba\*|\bastar\b|pathfinding/, title: "Thuật toán tìm đường A* — Heuristic & Tránh vật cản" },
  { pattern: /\bdna\b|double helix|base pairing|replication/, title: "Nhân đôi DNA, Bắt cặp bổ sung & Dịch mã gen" },
  { pattern: /projectile motion|nem xien|ballistic/, title: "Chuyển động ném xiên — Động lực học RK4 & Trọng trường" },
  { pattern: /genetic algorithm|thuat toan di truyen/, title: "Thuật toán di truyền — Tiến hóa quần thể có kiểm soát" },
  { pattern: /photosynthesis|quang hop/, title: "Quang hợp — Chuyển hóa quang năng ở thực vật" },
  { pattern: /newtonian mechanics|co hoc newton/, title: "Cơ học Newton — Định luật chuyển động & Lực" },
  { pattern: /calculus|derivatives and integrals/, title: "Giải tích — Đạo hàm & Tích phân" },
  { pattern: /binary search|tim kiem nhi phan/, title: "Tìm kiếm nhị phân — Độ phức tạp O(log n)" },
  { pattern: /merge sort|sap xep tron/, title: "Sắp xếp trộn (Merge Sort) — Chia để trị O(n log n)" },
  { pattern: /quick\s*sort|sap xep nhanh/, title: "Sắp xếp nhanh (QuickSort) — Phân hoạch & Đệ quy" },
  { pattern: /bubble sort|sap xep noi bot/, title: "Sắp xếp nổi bọt (Bubble Sort)" },
  { pattern: /dijkstra/, title: "Thuật toán Dijkstra — Đường đi ngắn nhất trên đồ thị" },
  { pattern: /gradient descent|ha gradient/, title: "Hạ gradient (Gradient Descent) — Tối ưu hàm mục tiêu" },
  { pattern: /ideal gas|khi ly tuong/, title: "Định luật khí lý tưởng — Phương trình PV = nRT" },
  { pattern: /quantum|wave particle duality/, title: "Lưỡng tính sóng-hạt trong Vật lý lượng tử" },
  { pattern: /solar system|kepler|planetary orbit/, title: "Hệ Mặt Trời — Quỹ đạo hành tinh theo Kepler" },
  { pattern: /sha-?256|cryptographic hash/, title: "Hàm băm mật mã SHA-256 & Hiệu ứng tuyết lở" },
  { pattern: /chemical kinetics|reaction rate|arrhenius/, title: "Động hóa học — Tốc độ phản ứng & Phương trình Arrhenius" },
  { pattern: /acid base|ph titration/, title: "Cân bằng axit-bazơ & Thang đo pH" },
  { pattern: /pendulum|con lac/, title: "Dao động con lắc đơn & Bảo toàn cơ năng" },
  { pattern: /fourier/, title: "Biến đổi Fourier — Phân tích phổ tần số" },
];

export function localizeTopicTitle(
  rawTitle: string,
  rawTopic: string,
  locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE
): string {
  if (locale !== "vi") return rawTitle || rawTopic;
  const combined = foldKey(`${rawTopic} ${rawTitle}`);
  for (const entry of CURATED_TOPIC_TITLES_VI) {
    if (entry.pattern.test(combined)) {
      return entry.title;
    }
  }
  const cleaned = (rawTitle || rawTopic)
    .replace(/\s*[—-]\s*Multi-Modal Interactive Experience$/i, "")
    .trim();
  return cleaned || rawTopic;
}

interface LocalizedSceneTemplate {
  title: string;
  purpose: string;
  script: string;
}

const SCENE_TEMPLATES_VI_BY_KEY: Record<string, LocalizedSceneTemplate> = {
  // 1. Bitcoin Proof of Work
  btc_block_data: {
    title: "1. Dữ liệu khối & Gói giao dịch",
    purpose: "Giới thiệu tiêu đề khối gồm giao dịch, mã băm khối trước và ô Nonce.",
    script:
      "Mỗi khối Bitcoin gom các giao dịch hợp lệ và siêu dữ liệu vào tiêu đề khối. Thợ đào không thể làm giả giao dịch nên phải chuẩn bị dữ liệu này trước khi tìm bằng chứng hợp lệ.",
  },
  btc_nonce_input: {
    title: "2. Nonce — Tham số đầu vào biến đổi",
    purpose: "Minh họa cách tăng số nguyên Nonce làm thay đổi đầu vào SHA-256.",
    script:
      "Nonce là bộ đếm số nguyên mà thợ đào thay đổi ở mỗi lần thử. Chỉ cần đổi Nonce, dữ liệu đầu vào của hàm băm SHA-256 lập tức biến đổi hoàn toàn.",
  },
  btc_sha256_hash: {
    title: "3. Băm SHA-256 kép & Hiệu ứng tuyết lở",
    purpose: "Thực thi băm SHA-256 kép thực và quan sát chuỗi thập lục phân 64 ký tự.",
    script:
      "Đưa tiêu đề khối cùng Nonce qua hàm băm SHA-256 kép tạo ra chuỗi 256-bit xác định. Đổi Nonce đi 1 đơn vị làm đảo khoảng 50% số bit đầu ra một cách khó đoán.",
  },
  btc_target_rejection: {
    title: "4. Độ khó mục tiêu & Loại bỏ mã băm",
    purpose: "Giải thích ngưỡng số 0 ở đầu và lý do mã băm không đạt bị loại bỏ.",
    script:
      "Giao thức Bitcoin yêu cầu mã băm nhỏ hơn ngưỡng mục tiêu, thể hiện qua số chữ số 0 ở đầu. Mọi mã băm không đạt ngưỡng này đều bị loại ngay lập tức.",
  },
  btc_valid_pow_verification: {
    title: "5. Tìm thấy Proof of Work & Xác minh O(1)",
    purpose: "Tìm Nonce thỏa mãn độ khó và xác minh lại chỉ với một phép băm SHA-256.",
    script:
      "Khi tìm được Nonce cho mã băm đạt ngưỡng số 0, bằng chứng công việc thành công. Mọi nút mạng xác minh kết quả chỉ bằng một phép băm SHA-256 duy nhất.",
  },

  // 2. Neural Network Forward Propagation
  nn_inputs_weights: {
    title: "1. Tầng đầu vào, Trọng số & Độ lệch",
    purpose: "Nhân đầu vào (x0, x1) với trọng số (w11, w22) và cộng độ lệch b1.",
    script:
      "Mạng nơ-ron truyền thẳng bắt đầu từ các đầu vào số x0 và x1. Mỗi liên kết nhân tín hiệu với trọng số học được rồi cộng độ lệch trước khi vào tầng ẩn.",
  },
  nn_weighted_sum_activation: {
    title: "2. Tổng trọng số & Hàm kích hoạt phi tuyến",
    purpose: "Tính z = Sum(w*x) + b và áp dụng hàm kích hoạt ReLU hoặc Sigmoid.",
    script:
      "Mỗi nơ-ron ẩn cộng tổng các đầu vào có trọng số cùng độ lệch để tạo z, sau đó qua hàm kích hoạt phi tuyến như ReLU hoặc Sigmoid giúp mạng học quan hệ phức tạp.",
  },
  nn_forward_loss: {
    title: "3. Lan truyền thuận & Tính hàm mất mát MSE",
    purpose: "Lan truyền tầng ẩn tới dự đoán y^ và tính sai số bình phương trung bình MSE.",
    script:
      "Lan truyền thuận kết hợp các giá trị kích hoạt tầng ẩn thành dự đoán y^. So sánh y^ với nhãn mục tiêu cho ra hàm mất mát MSE đo lường sai số dự đoán.",
  },
  nn_training_update: {
    title: "4. Cập nhật trọng số bằng Hạ gradient",
    purpose: "Thực hiện các bước huấn luyện điều chỉnh trọng số để giảm mất mát MSE.",
    script:
      "Trong lúc huấn luyện, đạo hàm theo từng trọng số dẫn đường cho các bước cập nhật theo tốc độ học. Qua từng vòng lặp, trọng số hội tụ giúp hàm mất mát giảm dần.",
  },

  // 3. A* Pathfinding
  astar_grid_heuristic: {
    title: "1. Điểm đầu, Đích & Hàm f(n) = g(n) + h(n)",
    purpose: "Kết hợp chi phí đã đi g(n) và ước lượng heuristic hợp lệ h(n).",
    script:
      "Thuật toán A* xếp hạng các ô trên lưới theo f(n) = g(n) + h(n), cân bằng giữa quãng đường thực đã đi g(n) và khoảng cách ước lượng hợp lệ h(n) đến đích.",
  },
  astar_open_closed_expansion: {
    title: "2. Mở rộng tập Mở (Open) & tập Đóng (Closed)",
    purpose: "Duyệt nút có f(n) nhỏ nhất và khôi phục đường đi tối ưu ngắn nhất.",
    script:
      "Ở mỗi bước, A* lấy nút có f(n) nhỏ nhất từ tập Mở, chuyển sang tập Đóng và cập nhật các ô lân cận cho đến khi tìm được đường đi ngắn nhất tới đích.",
  },
  astar_obstacle_detour: {
    title: "3. Vật cản & Tìm đường vòng tối ưu",
    purpose: "Quan sát A* tự động định tuyến lại khi xuất hiện tường vật cản.",
    script:
      "Khi thêm vật cản chặn lối đi trực tiếp, A* mở rộng biên vòng qua chướng ngại vật và tính toán lại ngay lập tức lộ trình ngắn nhất khả thi.",
  },

  // 4. DNA Replication
  dna_helix_pairing: {
    title: "1. Chuỗi xoắn kép DNA & Bắt cặp bổ sung",
    purpose: "Quan sát cấu trúc xoắn kép và nguyên tắc bổ sung Watson-Crick (A-T, C-G).",
    script:
      "DNA gồm hai mạch xoắn kép ngược chiều liên kết bằng cầu nối hydro theo nguyên tắc bổ sung nghiêm ngặt: Adenin bắt cặp với Timin (A-T), Xitozin với Guanin (C-G).",
  },
  dna_strand_separation: {
    title: "2. Tách mạch & Chạc ba tái bản",
    purpose: "Enzyme helicase tháo xoắn để tổng hợp hai mạch mới theo cơ chế bán bảo toàn.",
    script:
      "Tại chạc ba tái bản, enzyme helicase tách hai mạch khuôn để DNA polymerase tổng hợp mạch mới theo chiều 5' đến 3' một cách bán bảo toàn.",
  },
  dna_interactive_translation: {
    title: "3. Phiên mã mRNA & Dịch mã axit amin",
    purpose: "Theo dõi trình tự DNA phiên mã sang mRNA và dịch mã bộ ba codon.",
    script:
      "Từ trình tự mã hóa DNA, tế bào phiên mã thành phân tử mRNA rồi dịch từng bộ ba codon theo bảng mã di truyền chuẩn thành chuỗi axit amin.",
  },

  // 5. Physics Projectile Motion
  phys_launch_vectors: {
    title: "1. Vận tốc đầu, Góc ném & Thành phần vận tốc",
    purpose: "Phân tích vận tốc theo phương ngang vx = v0 cos(theta) và đứng vy = v0 sin(theta).",
    script:
      "Vật ném xiên với vận tốc đầu v0 và góc theta tách thành chuyển động thẳng đều theo phương ngang và biến đổi đều theo phương thẳng đứng dưới trọng trường.",
  },
  phys_gravity_comparison: {
    title: "2. Độ nhạy quỹ đạo theo gia tốc trọng trường g",
    purpose: "So sánh tầm xa và độ cao cực đại bằng bộ giải số RK4 khi g thay đổi.",
    script:
      "Khi thay đổi gia tốc trọng trường g, ví dụ từ Trái Đất 9.81 m/s^2 sang Sao Hỏa 3.71 m/s^2, bộ giải Runge-Kutta RK4 tính lại tầm xa, độ cao cực đại và thời gian bay.",
  },
  phys_drag_energy: {
    title: "3. Lực cản không khí & Bảo toàn cơ năng",
    purpose: "Đối chiếu quỹ đạo parabol chân không với quỹ đạo suy hao do lực cản.",
    script:
      "Trong chân không lý tưởng, tổng cơ năng được bảo toàn dọc parabol. Khi có lực cản không khí, động năng tiêu hao dần làm giảm tầm xa và quỹ đạo mất đối xứng.",
  },

  // 5b. Genetic Algorithm
  ga_population_fitness: {
    title: "1. Quần thể & Đánh giá độ thích nghi",
    purpose: "Khởi tạo quần thể lời giải ứng viên và chấm điểm hàm thích nghi.",
    script:
      "Thuật toán di truyền khởi tạo một quần thể các nhiễm sắc thể ứng viên và đánh giá từng cá thể bằng hàm độ thích nghi với hạt giống ngẫu nhiên tái lập được.",
  },
  ga_selection_crossover_mutation: {
    title: "2. Chọn lọc, Lai ghép & Đột biến",
    purpose: "Kết hợp chọn lọc cá thể ưu tú, lai ghép gen và đột biến lật bit.",
    script:
      "Các cá thể có độ thích nghi cao được chọn lọc và lai ghép gen, trong khi đột biến tạo đa dạng sinh học giúp quần thể tiến hóa qua nhiều thế hệ.",
  },

  // 5b2. Binary Search
  bs_sorted_halving: {
    title: "1. Mảng đã sắp xếp & Chia đôi khoảng tìm",
    purpose: "Kiểm tra phần tử giữa arr[mid] để loại bỏ ngay nửa mảng.",
    script:
      "Tìm kiếm nhị phân yêu cầu mảng đã sắp xếp. Chỉ với một phép so sánh tại phần tử giữa, thuật toán loại bỏ ngay một nửa không gian tìm kiếm.",
  },
  bs_mid_compare: {
    title: "2. Thu hẹp [low..high] & Khóa đúng mục tiêu",
    purpose: "Dịch low = mid + 1 khi arr[mid] < target đến khi khớp 31.",
    script:
      "Vì arr[3] = 17 nhỏ hơn 31, ta bỏ toàn bộ nửa trái và dịch low sang vị trí 4. Ngay ở bước kế tiếp, mid rơi chính xác vào phần tử 31.",
  },
  bs_log_complexity: {
    title: "3. Vì sao O(log n) vượt trội tuyến tính O(n)",
    purpose: "So sánh tốc độ chia đôi logarit với duyệt tuần tự khi n lớn.",
    script:
      "Mỗi bước giảm một nửa dữ liệu giúp đạt độ phức tạp O(log n). Ngay cả với một triệu phần tử đã sắp xếp, thuật toán chỉ cần tối đa 20 bước.",
  },

  // 6a. QuickSort
  qs_pivot_partition: {
    title: "1. Chọn Pivot & Phân hoạch tại chỗ",
    purpose: "Đưa số nhỏ hơn pivot sang trái, lớn hơn sang phải ngay trong mảng.",
    script:
      "QuickSort chọn một phần tử chốt pivot rồi phân hoạch tại chỗ: số nhỏ hơn dạt sang trái, số lớn hơn dạt sang phải.",
  },
  qs_recursive_sort: {
    title: "2. Đệ quy khóa chặt từng vị trí Pivot",
    purpose: "Mỗi pivot sau phân hoạch đã nằm đúng chỗ cuối cùng mãi mãi.",
    script:
      "Sau mỗi lần phân hoạch, pivot đứng đúng vị trí cuối cùng! QuickSort lặp lại đệ quy trên hai nửa trái phải cực nhanh.",
  },
  qs_complexity_tradeoff: {
    title: "3. Trung bình O(n log n) vs Bẫy Pivot O(n^2)",
    purpose: "Cực nhanh thực tế nhưng không ổn định và dễ tụt O(n^2) nếu chọn pivot xấu.",
    script:
      "QuickSort trung bình đạt O(n log n) tốn rất ít RAM, nhưng chọn pivot xấu trên mảng đã sắp xếp sẽ rơi vào bẫy O(n^2).",
  },

  // 6b. Bubble Sort
  bsort_adjacent_swap: {
    title: "1. So sánh từng cặp kề & Đổi chỗ",
    purpose: "Nếu phần tử bên trái lớn hơn bên phải thì đổi chỗ ngay lập tức.",
    script:
      "Bubble Sort duyệt từng cặp phần tử đứng kề nhau và đổi chỗ ngay nếu số bên trái lớn hơn số bên phải.",
  },
  bsort_pass_bubble: {
    title: "2. Số lớn nhất nổi bọt về cuối mảng",
    purpose: "Mỗi vòng lặp khóa chắc phần tử lớn nhất còn lại về phía bên phải.",
    script:
      "Sau mỗi lượt quét, giá trị lớn nhất còn lại sẽ nổi dần sang phải giống như bong bóng trồi lên mặt nước.",
  },
  bsort_complexity: {
    title: "3. Đơn giản, ổn định — Nhưng chậm O(n^2)",
    purpose: "Dễ học và ổn định nhưng quá chậm khi dữ liệu lên hàng nghìn phần tử.",
    script:
      "Bubble Sort ổn định và chỉ tốn O(1) bộ nhớ phụ, nhưng độ phức tạp O(n^2) khiến nó rất chậm với mảng lớn.",
  },

  // 6. Merge Sort / Divide & Conquer Sorting
  ms_divide_halves: {
    title: "1. Chia mảng thành các mảng con",
    purpose: "Chia đệ quy mảng 8 phần tử thành hai nửa cho đến trường hợp cơ sở 1 phần tử.",
    script:
      "Merge Sort chia mảng chưa sắp xếp thành hai nửa liên tiếp cho đến khi mỗi mảng con chỉ còn đúng một phần tử đã tự sắp xếp.",
  },
  ms_sort_subarrays: {
    title: "2. Trộn tuyến tính hai nửa đã sắp xếp",
    purpose: "So sánh phần tử đầu hai nửa trái-phải và ghép thành mảng tăng dần O(n).",
    script:
      "Ở bước trộn, hai con trỏ so sánh phần tử nhỏ nhất còn lại của nửa trái và nửa phải để đặt từng giá trị theo đúng thứ tự tăng dần.",
  },
  ms_merge_verify: {
    title: "3. Đảm bảo O(n log n) & Kiểm chứng thứ tự",
    purpose: "Hoàn tất phép trộn cấp cao nhất và xác minh toàn bộ mảng tăng dần ổn định.",
    script:
      "Với log n tầng đệ quy và O(n) thao tác mỗi tầng, Merge Sort luôn đảm bảo độ phức tạp O(n log n) trong mọi trường hợp và giữ tính ổn định.",
  },

  // 7. Calculus — Derivatives & Integrals
  calc_secant_limit: {
    title: "1. Đồ thị f(x) = x^2 & Cát tuyến Δx -> 0",
    purpose: "Tính tốc độ biến thiên trung bình (f(x0+Δx) - f(x0)) / Δx trên parabol y = x^2.",
    script:
      "Xét đường cong parabol f(x) bằng x bình phương. Cát tuyến nối hai điểm cách nhau Δx cho biết độ dốc trung bình trên đoạn khảo sát.",
  },
  calc_tangent_slope: {
    title: "2. Đạo hàm tức thời f'(x0) = 2x0 & Tiếp tuyến",
    purpose: "Khi Δx tiến về 0, cát tuyến hội tụ thành tiếp tuyến có hệ số góc chính xác f'(x0).",
    script:
      "Khi Δx tiến dần về 0, cát tuyến xoay mượt thành đường tiếp tuyến. Tại x0 bằng 1.5, đạo hàm tức thời f'(x0) đạt chính xác 3.00.",
  },
  calc_simpson_integral: {
    title: "3. Tích phân xác định & Diện tích dưới đường cong",
    purpose: "Tính diện tích ∫_0^3 x^2 dx = 9.00 bằng quy tắc cầu phương Simpson.",
    script:
      "Cộng dồn các dải diện tích hẹp dưới đồ thị f(x) từ 0 đến 3 cho ra tích phân xác định. Theo quy tắc Simpson và định lý cơ bản giải tích, diện tích bằng đúng 9.00.",
  },
};

function extractSceneKey(sceneId: string): string | null {
  const m = /-sc-\d+-(.+)$/.exec(sceneId);
  return m ? m[1]! : null;
}

export interface LocalizedSceneContent {
  title: string;
  purpose: string;
  subtitleCues: M87SubtitleCueRecord[];
}

export function localizeSceneContent(
  scene: M87ComposedScene,
  experience: M87ComposedExperience,
  sceneIndex: number,
  locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE
): LocalizedSceneContent {
  if (locale !== "vi") {
    return {
      title: scene.title || `Step ${sceneIndex + 1}`,
      purpose: scene.purpose || scene.conceptsCovered.slice(0, 3).join(" | "),
      subtitleCues: scene.subtitleCues,
    };
  }

  const key = extractSceneKey(scene.sceneId);
  const localizedTopic = localizeTopicTitle(experience.title || experience.topic, experience.topic, "vi");
  const shortTopic = localizedTopic.split("—")[0]!.trim();

  let title = scene.title || `Bước ${sceneIndex + 1}`;
  let purpose = scene.purpose || scene.conceptsCovered.slice(0, 3).join(" | ");
  let localizedScript: string | null = null;

  if (key && SCENE_TEMPLATES_VI_BY_KEY[key]) {
    const tpl = SCENE_TEMPLATES_VI_BY_KEY[key]!;
    title = tpl.title;
    purpose = tpl.purpose;
    localizedScript = tpl.script;
  } else if (key === "gen_concept_intro" || /^1\.\s*Core Concepts of/i.test(scene.title)) {
    title = `1. Khái niệm cốt lõi: ${shortTopic}`;
    purpose = `Giới thiệu cơ chế nền tảng của ${shortTopic} gắn với mô hình tính toán thực.`;
    localizedScript = `Khám phá ${shortTopic} qua mô hình tính toán trực quan. Mọi thông số và đồ thị đều phản ánh đúng công thức khoa học thực tế.`;
  } else if (key === "gen_interactive_lab" || /^2\.\s*Live Parameter Exploration/i.test(scene.title)) {
    title = `2. Khảo sát tham số trực tiếp`;
    purpose = `Thay đổi tham số đầu vào và quan sát kết quả tính toán cập nhật tức thì.`;
    localizedScript = `Điều chỉnh các tham số của ${shortTopic} để kiểm chứng giả thuyết. Hệ thống tự động tính lại toàn bộ trạng thái và hiển thị kết quả ngay lập tức.`;
  } else {
    // Best-effort cleanup of common English step prefixes when custom scenes are provided
    title = title.replace(/^Step\s+(\d+)/i, "Bước $1");
  }

  let subtitleCues = scene.subtitleCues;
  if (localizedScript) {
    const safeDur = Math.max(1.5, Number(scene.durationSec) || 6);
    const rawCues = buildVoiceSyncedSubtitles(localizedScript, safeDur, {
      maxChars: 68,
      minCueSec: 1.4,
      maxCueSec: 4.5,
    });
    const clamped = clampSubtitleCuesToMediaCap(rawCues, safeDur);
    let prevEnd = 0;
    const rebuilt: M87SubtitleCueRecord[] = [];
    for (let i = 0; i < clamped.length; i++) {
      const c = clamped[i]!;
      const start = Number(Math.max(prevEnd, c.startSec).toFixed(3));
      const end = Number(Math.min(safeDur, Math.max(start + 0.1, c.endSec)).toFixed(3));
      if (end <= start) continue;
      prevEnd = end;
      rebuilt.push({
        cueId: `${scene.sceneId}-vi-cue-${i + 1}`,
        sceneId: scene.sceneId,
        segmentId: `${scene.sceneId}-nar-1`,
        text: c.text,
        startSec: start,
        endSec: end,
        safeZone: "bottom_center",
        preservesNotation: true,
      });
    }
    if (rebuilt.length > 0) {
      subtitleCues = rebuilt;
    }
  }

  return { title, purpose, subtitleCues };
}

const METRIC_KEY_LABELS_VI: Record<string, string> = {
  nonce: "NONCE",
  doublesha256: "MÃ BĂM SHA-256",
  singlesha256: "SHA-256 ĐƠN",
  leadingzeros: "SỐ 0 Ở ĐẦU",
  isvalidblock: "KHỐI HỢP LỆ",
  avalanchebitschanged: "BIT ĐỔI (AVALANCHE)",
  attemptschecked: "LẦN THỬ",
  epoch: "KỶ HUẤN LUYỆN",
  z10: "TỔNG TRỌNG SỐ z1",
  a10: "KÍCH HOẠT a1",
  zout: "ĐẦU RA z",
  yhat: "DỰ ĐOÁN y^",
  mseloss: "MẤT MÁT MSE",
  generation: "THẾ HỆ",
  bestfitness: "THÍCH NGHI MAX",
  averagefitness: "THÍCH NGHI TB",
  bestbits: "CHUỖI GEN TỐI ƯU",
  mutationsapplied: "SỐ ĐỘT BIẾN",
  searchstatus: "TRẠNG THÁI TÌM",
  opensetcount: "TẬP MỞ (OPEN)",
  closedsetcount: "TẬP ĐÓNG (CLOSED)",
  currentnode: "NÚT HIỆN TẠI",
  pathlength: "ĐỘ DÀI ĐƯỜNG ĐI",
  pathcost: "CHI PHÍ ĐƯỜNG ĐI",
  time: "THỜI GIAN (s)",
  position: "VỊ TRÍ (m)",
  velocity: "VẬN TỐC (m/s)",
  acceleration: "GIA TỐC (m/s^2)",
  kineticenergy: "ĐỘNG NĂNG (J)",
  range: "TẦM XA (m)",
  maxheight: "ĐỘ CAO MAX (m)",
  flighttime: "THỜI GIAN BAY (s)",
  impactspeed: "VẬN TỐC CHẠM ĐẤT",
  energydriftpct: "SAI LỆCH NĂNG LƯỢNG",
  energydriftj: "HAO HỤT CƠ NĂNG (J)",
  gravity: "TRỌNG TRƯỜNG g",
  dragcoeff: "HỆ SỐ CẢN (kg/s)",
  comparisons: "SỐ PHÉP SO SÁNH",
  assignments: "SỐ PHÉP GÁN",
  arraysize: "SỐ PHẦN TỬ (n)",
  x0: "ĐIỂM XÉT x0",
  fx0: "GIÁ TRỊ f(x0)",
  derivative: "ĐẠO HÀM f'(x0)",
  secantslope: "HỆ SỐ CÁT TUYẾN",
  integralarea: "TÍCH PHÂN (DIỆN TÍCH)",
  codons: "BỘ BA CODON",
  complementarityverified: "BẮT CẶP BỔ SUNG",
  gccontentpct: "TỈ LỆ G-C (%)",
  sequencelength: "ĐỘ DÀI CHUỖI",
  mrnasequence: "CHUỖI mRNA",
  aminoacids: "AXIT AMIN",
  validationpassed: "KIỂM CHỨNG",
  verified: "ĐÃ XÁC MINH",
  totalsteps: "TỔNG SỐ BƯỚC",
  level: "CẤP ĐỘ",
  scenes: "SỐ CẢNH",
  complexity: "ĐỘ PHỨC TẠP",
  celltype: "LOẠI TẾ BÀO",
  radiusum: "BÁN KÍNH (um)",
  organellecount: "SỐ BÀO QUAN",
  haschloroplasts: "CÓ LỤC LẠP",
  periodyears: "CHU KỲ (NĂM)",
  perihelionau: "CẬN NHẬT (AU)",
  aphelionau: "VIỄN NHẬT (AU)",
  surfacetempk: "NHIỆT ĐỘ (K)",
  surfacetempc: "NHIỆT ĐỘ (°C)",
  ph: "ĐỘ pH",
  poh: "ĐỘ pOH",
  atomicnumber: "SỐ HIỆU NGUYÊN TỬ",
  massnumber: "SỐ KHỐI",
  protons: "PROTON",
  neutrons: "NEUTRON",
  electrons: "ELECTRON",
  pressurepa: "ÁP SUẤT (Pa)",
  pvproductj: "TÍCH PV (J)",
  nrtproductj: "TÍCH nRT (J)",
  result: "KẾT QUẢ",
};

const METRIC_VALUE_LABELS_VI: Record<string, string> = {
  true: "ĐÚNG",
  false: "SAI",
  beginner: "CƠ BẢN",
  intermediate: "TRUNG CẤP",
  advanced: "NÂNG CAO",
  core: "CỐT LÕI",
  path_found: "ĐÃ TÌM THẤY",
  searching: "ĐANG TÌM",
  no_path: "KHÔNG CÓ ĐƯỜNG",
  plant: "THỰC VẬT",
  animal: "ĐỘNG VẬT",
  acidic: "AXIT",
  basic: "BAZƠ",
  neutral: "TRUNG TÍNH",
};

export function localizeMetricLabel(rawKey: string, locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE): string {
  const clean = rawKey.replace(/_/g, " ").trim();
  if (locale !== "vi") return clean.toUpperCase();
  const compact = clean.toLowerCase().replace(/[^a-z0-9]/g, "");
  return METRIC_KEY_LABELS_VI[compact] ?? clean.toUpperCase();
}

export function localizeMetricValue(rawVal: string, locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE): string {
  if (locale !== "vi") return rawVal;
  const key = rawVal.trim().toLowerCase();
  return METRIC_VALUE_LABELS_VI[key] ?? rawVal;
}
