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
import { loadLearnedRules } from "../m811/dynamicQaLearner.js";
import type { M87ComposedExperience, M87ComposedScene, M87SubtitleCueRecord } from "../m87/types.js";
import { isChemistryOrbitalTopic } from "../m85/unitsAndValidation.js";
import {
  findCuratedStemSceneByKey,
  findCuratedStemSpec,
  resolveCuratedVietnameseTitle,
} from "../m87/curatedStemRegistry.js";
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
  | "algorithms"
  | "computer_science"
  | "economics"
  | "finance"
  | "science";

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
    computer_science: "KHOA HỌC MÁY TÍNH",
    economics: "KINH TẾ",
    finance: "TÀI CHÍNH",
    science: "KHOA HỌC",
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
    computer_science: "COMPUTER SCIENCE",
    economics: "ECONOMICS",
    finance: "FINANCE",
    science: "SCIENCE",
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
    algorithmsHeader: "MÔ PHỎNG THỰC THI · O(n log n)",
    sortingHeader: "SẮP XẾP CHIA ĐỂ TRỊ · O(n log n)",
    astarHeader: "LƯỚI TÌM ĐƯỜNG A* · f(n) = g(n) + h(n)",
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
    algorithmsHeader: "LIVE EXECUTION TRACE · O(n log n)",
    sortingHeader: "DIVIDE & CONQUER SORT · O(n log n)",
    astarHeader: "A* GRID SEARCH · f(n) = g(n) + h(n)",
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
  { pattern: /transformer|self attention|neural attention|co che chu y/, title: "Kiến trúc Transformer & Cơ chế Self-Attention trong AI" },
  { pattern: /neural network|forward propagation|mang no ron/, title: "Lan truyền thuận của mạng nơ-ron & Huấn luyện" },
  { pattern: /\ba\*|\bastar\b|pathfinding/, title: "Thuật toán tìm đường A* — Heuristic & Tránh vật cản" },
  { pattern: /crispr|cas9|gene\s*edit|chinh sua gen/, title: "CRISPR-Cas9 — Chiếc kéo Sinh học Chỉnh sửa Gen" },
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
  { pattern: /entanglement|vuong viu luong tu|bell inequality/, title: "Vướng víu Lượng tử — Liên kết Bí ẩn Xuyên Vũ trụ" },
  { pattern: /double\s*slit|two\s*slit|khe\s*kep/, title: "Thí nghiệm Hai Khe — Lưỡng tính Sóng-Hạt Lượng tử" },
  { pattern: /quantum\s*comput|qubit|quantum\s*gate|may\s*tinh\s*luong\s*tu/, title: "Máy tính Lượng tử — Qubit, Chồng chập & Cổng Lượng tử" },
  { pattern: /quantum|wave particle duality/, title: "Lưỡng tính sóng-hạt trong Vật lý lượng tử" },
  { pattern: /molecular\s*orbital|atomic\s*orbital|electron\s*orbital|orbital\s*hybridization|hybridization\s*of\s*atomic\s*orbital|hybrid\s*orbital|obitan\s*phan\s*tu|obitan\s*nguyen\s*tu|lai\s*hoa\s*obitan/, title: "Obitan Phân tử & Nguyên tử — Liên kết σ, π và Lai hóa" },
  { pattern: /solar system|kepler|planetary orbit/, title: "Hệ Mặt Trời — Quỹ đạo hành tinh theo Kepler" },
  { pattern: /atomic structure|ph scale|bohr/, title: "Cấu tạo Nguyên tử Bohr & Thang đo pH" },
  { pattern: /action\s*potential|dien the hoat dong|xung than kinh/, title: "Điện thế Hoạt động Nơ-ron — Tín hiệu Thần kinh" },
  { pattern: /sha-?256|cryptographic hash/, title: "Hàm băm mật mã SHA-256 & Hiệu ứng tuyết lở" },
  { pattern: /chemical kinetics|reaction rate|arrhenius/, title: "Động hóa học — Tốc độ phản ứng & Phương trình Arrhenius" },
  { pattern: /acid base|ph titration/, title: "Cân bằng axit-bazơ & Thang đo pH" },
  { pattern: /pendulum|con lac/, title: "Dao động con lắc đơn & Bảo toàn cơ năng" },
  { pattern: /fourier/, title: "Biến đổi Fourier — Phân tích phổ tần số" },
  { pattern: /bayes|bayesian|dinh ly bayes/, title: "Định lý Bayes — Cập nhật Xác suất & Bẫy Tỉ lệ nền" },
  { pattern: /black\s*hole|event\s*horizon|schwarzschild|ho den/, title: "Hố Đen & Chân Trời Sự Kiện — Bán kính Schwarzschild" },
  { pattern: /pagerank|page\s*rank|xep hang trang/, title: "Thuật toán PageRank — Cách Google xếp hạng cả Internet" },
  { pattern: /fibonacci|golden\s*ratio|ty le vang/, title: "Dãy Fibonacci & Tỷ lệ Vàng φ = 1.618 trong Tự nhiên" },
  { pattern: /game\s*theory|prisoner\s*dilemma|nash\s*equilibrium|ly\s*thuyet\s*tro\s*choi/, title: "Lý thuyết Trò chơi & Thế tiến thoái lưỡng nan của Tù nhân" },
  { pattern: /\brsa\b|public\s*key|asymmetric\s*encrypt|ma\s*hoa\s*khoa\s*cong\s*khai/, title: "Mã hóa Khóa Công khai RSA — Bí mật Bảo vệ cả Internet" },
  { pattern: /chaos\s*theory|butterfly\s*effect|lorenz\s*attractor|ly\s*thuyet\s*hon\s*loan|hieu\s*ung\s*canh\s*buom/, title: "Lý thuyết Hỗn loạn & Hiệu ứng Cánh bướm — Hệ Lorenz" },
  { pattern: /eigenvalue|eigenvector|tri\s*rieng|vecto\s*rieng/, title: "Trị riêng & Vectơ riêng (Eigenvalues & Eigenvectors)" },
  { pattern: /euler\s*'?s?\s*identity|dong\s*nhat\s*thuc\s*euler/, title: "Đồng nhất thức Euler — e^(iπ) + 1 = 0" },
  { pattern: /maxwell\s*'?s?\s*equation|phuong\s*trinh\s*maxwell/, title: "Phương trình Maxwell — Điện từ trường & Sóng ánh sáng" },
  { pattern: /general\s*relativity|tuong\s*doi\s*rong/, title: "Thuyết Tương đối Rộng — Không-Thời gian Cong & Hấp dẫn" },
  { pattern: /turing\s*machine|halting\s*problem|may\s*turing|bai\s*toan\s*dung/, title: "Máy Turing & Bài toán Dừng — Giới hạn của Tính toán" },
  { pattern: /plate\s*tectonic|subduction|kien\s*tao\s*mang/, title: "Kiến tạo Mảng & Đới Hút chìm — Động lực học Vỏ Trái Đất" },
  { pattern: /cosmic\s*microwave|buc\s*xa\s*vi\s*ba|\bcmb\b/, title: "Bức xạ vi ba vũ trụ — Dư âm Big Bang" },
];

export function localizeTopicTitle(
  rawTitle: string,
  rawTopic: string,
  locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE
): string {
  if (locale !== "vi") return rawTitle || rawTopic;
  // Họ goldfish-memory: title curated "Lầm tưởng: Cá Vàng Chỉ Nhớ 3
  // Giây?" dài 8 từ bị biến thể caption cắt 7 từ thành mảnh "Cá Vàng
  // Chỉ Nhớ 3" (mất đơn vị giây). Title hiển thị là mệnh đề trọn 6 từ.
  const goldfishProbe = foldKey(`${rawTopic} ${rawTitle}`);
  if (/goldfish/.test(goldfishProbe) ||
      (/ca vang/.test(goldfishProbe) && /(3 giay|tri nho|nho)/.test(goldfishProbe))) {
    return "Cá vàng chỉ nhớ 3 giây?";
  }
  // Check exact Wave 48-49 curated STEM registry FIRST (matched strictly on rawTopic before rawTitle)
  // so legacy broad patterns (e.g. "dna", "chemistry") can never hijack Epigenetics or Solid-State Battery.
  const curatedViTitle = resolveCuratedVietnameseTitle(findCuratedStemSpec(rawTopic || rawTitle));
  if (curatedViTitle) {
    return curatedViTitle;
  }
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
    title: "1. Vì sao không ai làm giả được Bitcoin?",
    purpose: "Mọi giao dịch được đóng gói & khóa cứng bằng hàm băm SHA-256.",
    script:
      "Vì sao cả thế giới không thể làm giả dù chỉ 1 đồng Bitcoin? Mọi giao dịch đều bị khóa cứng trong tiêu đề khối bằng hàm băm SHA-256!",
  },
  btc_nonce_input: {
    title: "2. Nonce — Chiếc chìa khóa duy nhất",
    purpose: "Thợ đào chỉ được đổi 1 con số duy nhất để dò mã băm hợp lệ.",
    script:
      "Thợ đào không được sửa giao dịch — họ chỉ được đổi đúng 1 con số: Nonce! Đổi 1 giá trị thôi, mã băm đầu ra lập tức xoay chuyển hoàn toàn.",
  },
  btc_sha256_hash: {
    title: "3. Hiệu ứng tuyết lở SHA-256 kép",
    purpose: "Đổi đúng 1 bit đầu vào làm đảo ~50% bit đầu ra khó đoán.",
    script:
      "Hiệu ứng tuyết lở: chỉ đổi 1 đơn vị Nonce, khoảng 50% số bit mã băm đảo lộn ngẫu nhiên! Không thể đoán trước — chỉ có thể thử hàng tỷ lần.",
  },
  btc_target_rejection: {
    title: "4. Luật chơi số 0 khắc nghiệt",
    purpose: "Mã băm phải bắt đầu bằng chuỗi số 0 theo độ khó mạng lưới.",
    script:
      "Luật chơi tàn nhẫn: mã băm bắt buộc phải bắt đầu bằng chuỗi số 0 mục tiêu. Trượt dù chỉ 1 chữ số? Vứt bỏ ngay và thử lại từ đầu!",
  },
  btc_valid_pow_verification: {
    title: "5. Khó đào cực đại — Xác minh 1 giây!",
    purpose: "Tìm Nonce mất hàng tỷ phép thử, nhưng xác minh chỉ tốn đúng O(1).",
    script:
      "Tìm ra 1 Nonce chuẩn mất hàng tỷ phép thử — nhưng cả mạng lưới Bitcoin kiểm tra lại chỉ tốn đúng 1 phép băm SHA-256 duy nhất!",
  },

  // 2. Neural Network Forward Propagation
  nn_inputs_weights: {
    title: "1. AI thực sự 'suy nghĩ' bằng cách nào?",
    purpose: "Tín hiệu đầu vào nhân với trọng số học được qua từng khớp nối.",
    script:
      "AI thực sự suy nghĩ thế nào? Bí mật nằm ở hàng triệu phép nhân trọng số nối giữa các nơ-ron, biến dữ liệu thô thành tín hiệu số!",
  },
  nn_weighted_sum_activation: {
    title: "2. Tổng trọng số & Hàm kích hoạt ReLU",
    purpose: "Tính z = Sum(w*x) + b rồi bẻ cong không gian bằng hàm phi tuyến.",
    script:
      "Mỗi nơ-ron gom tổng trọng số cộng độ lệch b, rồi đi qua hàm kích hoạt ReLU hoặc Sigmoid để học những quy luật phi tuyến cực phức tạp.",
  },
  nn_forward_loss: {
    title: "3. Dự đoán y^ & Đo sai số MSE",
    purpose: "Đối chiếu dự đoán của mạng với đáp án thật để chấm độ lệch.",
    script:
      "Từ tầng ẩn, mạng xuất ra dự đoán y^ và so trực tiếp với đáp án thật. Sai số bình phương trung bình MSE cho biết AI đang đoán lệch bao xa!",
  },
  nn_training_update: {
    title: "4. Hạ Gradient — Cách AI tự thông minh lên",
    purpose: "Dò theo đạo hàm để điều chỉnh trọng số giảm dần sai số MSE.",
    script:
      "Hạ gradient dò theo độ dốc đạo hàm để tinh chỉnh từng trọng số. Sau hàng nghìn vòng lặp, sai số MSE tụt xuống đáy và AI dự đoán cực chuẩn!",
  },

  // 3. A* Pathfinding
  astar_grid_heuristic: {
    title: "1. Công thức tìm đường của Google Maps & Game",
    purpose: "Xếp hạng mọi ô theo f(n) = g(n) + h(n) — vừa ngắn vừa đúng hướng.",
    script:
      "Google Maps và nhân vật game tìm đường nhanh như chớp nhờ đúng 1 công thức: f(n) = g(n) + h(n) — kết hợp quãng đã đi và hướng tới đích!",
  },
  astar_open_closed_expansion: {
    title: "2. Ưu tiên thông minh — Không mò mẫm thừa",
    purpose: "Luôn mở rộng ô có f(n) nhỏ nhất để chạm đích nhanh nhất.",
    script:
      "Thay vì lan tỏa mù quáng mọi hướng, A* luôn chọn ô tiềm năng nhất từ tập Mở và khóa tập Đóng để tìm đường ngắn nhất cực nhanh!",
  },
  astar_obstacle_detour: {
    title: "3. Gặp tường chắn? Tự bẻ lái tối ưu!",
    purpose: "Định tuyến lại ngay lập tức quanh vật cản mà vẫn ngắn nhất.",
    script:
      "Khi tường vật cản chặn ngang lối đi, A* lập tức mở rộng biên vòng qua chướng ngại vật và tìm ra lộ trình ngắn nhất khả thi!",
  },

  // 4. DNA Replication
  dna_helix_pairing: {
    title: "1. 3 tỷ cặp base DNA ghép đôi bổ sung đặc hiệu",
    purpose: "Hai mạch xoắn kép bắt cặp nghiêm ngặt theo luật A-T và C-G.",
    script:
      "Cơ thể bạn chứa 3 TỶ cặp base DNA xoắn kép! Mọi bậc thang đều tuân theo luật ghép đôi bổ sung: A đi với T, C đi với G.",
  },
  dna_strand_separation: {
    title: "2. Enzyme Helicase kéo mở khóa DNA",
    purpose: "Tách mạch khuôn để tổng hợp 2 chuỗi DNA mới theo cơ chế bán bảo toàn.",
    script:
      "Enzyme Helicase kéo mở chuỗi xoắn kép hệt như dây kéo áo! Ngay phía sau, DNA Polymerase lắp ghép 2 mạch mới song song cực chuẩn xác.",
  },
  dna_interactive_translation: {
    title: "3. Từ mã di truyền sang chuỗi sự sống",
    purpose: "Phiên mã DNA -> mRNA rồi dịch từng bộ ba codon thành axit amin.",
    script:
      "Từ trình tự DNA, tế bào phiên mã sang mRNA rồi dịch từng bộ 3 chữ cái codon thành chuỗi axit amin tạo nên mọi protein trong cơ thể!",
  },

  // 5. Physics Projectile Motion
  phys_launch_vectors: {
    title: "1. Vì sao góc 45° ném xa nhất?",
    purpose: "Vận tốc đầu tách làm 2 trục ngang & dọc hoàn toàn độc lập.",
    script:
      "Cùng 1 lực ném, tại sao góc 45° bay xa nhất? Vì vận tốc tách làm 2 chuyển động độc lập: bay đều theo phương ngang và rơi tự do theo phương dọc!",
  },
  phys_gravity_comparison: {
    title: "2. Ném trên Sao Hỏa: Bay xa gấp 2.6 lần!",
    purpose: "Trọng trường Sao Hỏa (3.71) yếu hơn Trái Đất (9.81) tạo tầm xa khổng lồ.",
    script:
      "Đổi trọng trường từ Trái Đất 9.81 sang Sao Hỏa 3.71 m/s^2: cùng 1 cú ném nhưng bóng bay XA GẤP 2.6 LẦN — đạt tới 107.8 mét!",
  },
  phys_drag_energy: {
    title: "3. Lực cản không khí bẻ cong parabol thế nào?",
    purpose: "Động năng tiêu hao dần làm quỹ đạo mất đối xứng và rơi sớm hơn.",
    script:
      "Trong chân không, quỹ đạo là parabol đối xứng hoàn hảo. Nhưng ngoài đời thực, lực cản không khí ăn mòn động năng khiến bóng rơi sớm hơn hẳn!",
  },

  // 5b. Genetic Algorithm
  ga_population_fitness: {
    title: "1. Máy tính giải toán bằng Thuyết Tiến Hóa!",
    purpose: "Khởi tạo quần thể lời giải và chấm điểm độ thích nghi sinh tồn.",
    script:
      "Làm sao máy tính giải bài toán cực khó bằng thuyết tiến hóa? Nó tạo hàng trăm lời giải ứng viên rồi chấm điểm xem cá thể nào sống sót mạnh nhất!",
  },
  ga_selection_crossover_mutation: {
    title: "2. Lai ghép & Đột biến qua từng thế hệ",
    purpose: "Giữ gen ưu tú, lai ghép chéo và đột biến để tiến tới tối ưu.",
    script:
      "Những lời giải xuất sắc nhất được lai ghép gen với nhau, kết hợp đột biến ngẫu nhiên để qua nhiều thế hệ, máy tính tự tiến hóa ra đáp án tối ưu!",
  },

  // 5b2. Binary Search
  bs_sorted_halving: {
    title: "1. Tìm 1 số trong 1 TRIỆU ô mà không cần dò?",
    purpose: "Điều kiện vàng: mảng đã sắp xếp -> mỗi bước vứt ngay 1 nửa!",
    script:
      "Tìm 1 số trong 1 TRIỆU phần tử mà không cần dò từng ô? Bí quyết chỉ có 1: mảng đã sắp xếp cho phép bạn vứt bỏ ngay một nửa sau mỗi bước!",
  },
  bs_mid_compare: {
    title: "2. Chặt đôi liên tục — Khóa đích chỉ 2 bước!",
    purpose: "So sánh arr[3]=17 < 31 -> bỏ toàn bộ nửa trái, trúng ngay 31.",
    script:
      "So sánh phần tử giữa 17 nhỏ hơn 31 — lập tức gạch bỏ toàn bộ nửa trái [0..3]! Ngay bước kế tiếp, con trỏ mid chạm trúng 31 ở vị trí 5!",
  },
  bs_log_complexity: {
    title: "3. Sức mạnh hủy diệt của O(log n)!",
    purpose: "1.000.000 phần tử: Tuyến tính mất 1 triệu bước — Nhị phân chỉ 20 bước!",
    script:
      "Mỗi bước chặt đôi dữ liệu tạo nên sức mạnh O(log n): với 1 TRIỆU phần tử, tìm kiếm nhị phân chỉ cần tối đa đúng 20 bước — nhanh gấp 50.000 lần!",
  },

  // 6a. QuickSort
  qs_pivot_partition: {
    title: "1. Chọn Pivot & Phân hoạch siêu tốc tại chỗ",
    purpose: "Đẩy số nhỏ hơn Pivot sang trái, số lớn hơn sang phải ngay lập tức.",
    script:
      "QuickSort nhanh thần tốc nhờ 1 mẹo: chọn 1 phần tử chốt Pivot, đẩy hết số nhỏ hơn sang trái và số lớn hơn sang phải ngay trong mảng!",
  },
  qs_recursive_sort: {
    title: "2. Khóa chặt Pivot — Đệ quy hai nửa",
    purpose: "Mỗi Pivot sau phân hoạch đã đứng đúng vị trí cuối cùng mãi mãi.",
    script:
      "Xong 1 vòng phân hoạch, Pivot đã đứng đúng vị trí cuối cùng mãi mãi! QuickSort chỉ việc đệ quy tiếp 2 bên cho tới khi cả mảng gọn sạch!",
  },
  qs_complexity_tradeoff: {
    title: "3. Nhanh O(n log n) — Nhưng coi chừng bẫy O(n^2)!",
    purpose: "Rất tiết kiệm RAM nhưng không ổn định nếu chọn nhầm Pivot xấu.",
    script:
      "QuickSort trung bình cực nhanh O(n log n) và ít tốn RAM — nhưng chọn nhầm Pivot xấu trên mảng đã sắp xếp sẽ rơi thẳng xuống bẫy O(n^2)!",
  },

  // 6b. Bubble Sort
  bsort_adjacent_swap: {
    title: "1. Thuật toán sắp xếp dễ hiểu nhất thế giới",
    purpose: "So sánh 2 số đứng kề nhau — bên trái lớn hơn thì đổi chỗ ngay.",
    script:
      "Thuật toán sắp xếp dễ hiểu nhất thế giới: cứ so sánh 2 số đứng cạnh nhau, số bên trái lớn hơn thì đổi chỗ ngay lập tức!",
  },
  bsort_pass_bubble: {
    title: "2. Số lớn nhất tự 'nổi bọt' về cuối mảng",
    purpose: "Mỗi lượt quét khóa chắc phần tử lớn nhất còn lại về phía phải.",
    script:
      "Sau mỗi lượt quét, con số lớn nhất còn lại tự nổi dần về cuối mảng — hệt như bong bóng khí trồi lên mặt nước!",
  },
  bsort_complexity: {
    title: "3. Code cực ngắn — Nhưng cái giá là O(n^2)!",
    purpose: "Ổn định và dễ học nhưng quá chậm khi dữ liệu lên hàng nghìn phần tử.",
    script:
      "Viết code cực ngắn và ổn định, nhưng cái giá là O(n^2): chỉ 10.000 phần tử đã cần tới hàng chục triệu phép so sánh!",
  },

  // 6. Merge Sort / Divide & Conquer Sorting
  ms_divide_halves: {
    title: "1. Vì sao Merge Sort KHÔNG BAO GIỜ rơi bẫy O(n^2)?",
    purpose: "Luôn chặt đôi mảng đều tăm tắp xuống từng phần tử đơn lẻ.",
    script:
      "Tại sao Merge Sort KHÔNG BAO GIỜ bị tụt xuống O(n^2)? Vì bất kể dữ liệu xấu cỡ nào, nó vẫn luôn chặt đôi mảng đều tăm tắp!",
  },
  ms_sort_subarrays: {
    title: "2. Trộn siêu mượt 2 nửa bằng 2 con trỏ",
    purpose: "Nhặt số nhỏ hơn ở đầu mỗi nửa — ghép tăng dần chỉ tốn đúng O(n).",
    script:
      "Khi ghép ngược lại, 2 con trỏ lần lượt nhặt số nhỏ hơn ở đầu mỗi nửa đã sắp xếp — trộn cực mượt chỉ tốn đúng O(n) thao tác!",
  },
  ms_merge_verify: {
    title: "3. Cam kết O(n log n) & Giữ nguyên thứ tự ổn định",
    purpose: "Đều đặn log n tầng chia — đảm bảo tốc độ trong MỌI tình huống.",
    script:
      "Với đúng log n tầng chia đều đặn, Merge Sort cam kết O(n log n) trong MỌI trường hợp — đồng thời giữ nguyên thứ tự ổn định!",
  },

  // 7. Calculus — Derivatives & Integrals
  calc_secant_limit: {
    title: "1. Đạo hàm thực ra siêu dễ hình dung!",
    purpose: "Kéo 2 điểm cát tuyến sát lại gần 0 trên đường cong f(x) = x^2.",
    script:
      "Đạo hàm thực ra rất dễ hình dung: kéo 2 điểm cắt đường cong parabol f(x) = x^2 sát lại gần 0 — cát tuyến lập tức xoay thành tiếp tuyến!",
  },
  calc_tangent_slope: {
    title: "2. Độ dốc tức thời tại đúng 1 khoảnh khắc",
    purpose: "Tại x = 1.5, độ dốc tiếp tuyến f'(x) = 2x đạt chính xác 3.00.",
    script:
      "Độ dốc của đường tiếp tuyến f'(x) = 2x chính là tốc độ thay đổi tức thời tại đúng 1 điểm duy nhất! Tại x = 1.5, độ dốc bằng đúng 3.00.",
  },
  calc_simpson_integral: {
    title: "3. Tích phân — Mảnh ghép ngược hoàn hảo!",
    purpose: "Ghép vô số dải diện tích dưới f(x) = x^2 trên [0..3] bằng đúng 9.00.",
    script:
      "Còn tích phân là ghép vô số dải mảnh để tính diện tích dưới đường cong: từ 0 đến 3 bằng đúng 9.00 — mảnh ghép ngược hoàn hảo của đạo hàm!",
  },

  // 8. Chemistry — Atomic Structure, pH Scale & Balanced Reaction
  chem_bohr_atom: {
    title: "1. Bên trong nguyên tử Carbon có gì?",
    purpose: "Lớp K có 2e-, lớp ngoài L có 4e- hóa trị quanh hạt nhân 6p+.",
    script:
      "Mọi sự sống đều xoay quanh nguyên tử Carbon! Hạt nhân mang 6 proton, lớp trong giữ 2 electron còn lớp ngoài có đúng 4 electron hóa trị sẵn sàng liên kết.",
  },
  chem_ph_scale: {
    title: "2. Bí mật thang đo pH — Mỗi bậc gấp 10 lần!",
    purpose: "pH = -log10[H+]: từ axit mạnh (0..6) qua trung tính (7) đến bazơ mạnh (8..14).",
    script:
      "Thang đo pH từ 0 đến 14 chạy theo hàm logarit! Nghĩa là mỗi khi pH giảm 1 đơn vị, độ axit trong dung dịch lập tức tăng vọt GẤP 10 LẦN!",
  },
  chem_water_reaction: {
    title: "3. Phản ứng cân bằng: 2H2 + O2 tạo ra 2H2O",
    purpose: "Bảo toàn nguyên tử: 4 nguyên tử H và 2 O tạo thành 2 phân tử nước.",
    script:
      "Khi 2 phân tử Hydro va chạm 1 phân tử Oxy, không một nguyên tử nào biến mất — 4 Hydro và 2 Oxy tái cấu trúc thành đúng 2 phân tử nước H2O!",
  },

  chem_atomic_orbitals: {
    title: "1. Obitan nguyên tử s, p là đám mây xác suất lượng tử!",
    purpose: "Electron không quay tròn phẳng mà phân bố trong obitan cầu s và hình số 8 của obitan p.",
    script:
      "Electron không quay theo vòng tròn phẳng mà tồn tại trong đám mây xác suất 3D gọi là obitan nguyên tử — gồm obitan s hình cầu và obitan p hình quả tạ đối xứng!",
  },
  chem_molecular_bonding: {
    title: "2. Chồng lấn tạo Obitan phân tử liên kết σ, π và phản liên kết σ*, π*",
    purpose: "Chồng lấn cùng pha tăng mật độ electron giữa hai hạt nhân; ngược pha tạo nút phản liên kết.",
    script:
      "Khi hai obitan nguyên tử chồng lấn cùng pha, mật độ electron tập trung giữa hai hạt nhân tạo obitan phân tử liên kết σ và π bền vững; ngược pha tạo obitan phản liên kết σ* và π* năng lượng cao hơn!",
  },
  chem_orbital_hybridization: {
    title: "3. Lai hóa obitan sp, sp², sp³ quyết định hình học phân tử!",
    purpose: "Tổ hợp obitan s và p tạo các obitan lai hóa giải thích góc liên kết 109.5° của CH4 và 120° của C2H4.",
    script:
      "Sự lai hóa giữa obitan s và p tạo ra các obitan sp, sp² và sp³ — chính là chìa khóa giải thích vì sao phân tử metan CH4 có cấu trúc tứ diện với góc liên kết 109.5 độ!",
  },

  // 9. Astronomy — Solar System, Kepler II & Escape Velocity
  astro_solar_orbits: {
    title: "1. Tại sao hành tinh gần Mặt Trời quay siêu nhanh?",
    purpose: "Theo v = sqrt(GM/r), Sao Thủy & Sao Kim quay nhanh hơn Trái Đất.",
    script:
      "Trong Hệ Mặt Trời, hành tinh càng gần Mặt Trời chịu lực hấp dẫn càng mạnh nên phải quay càng nhanh — Sao Thủy hoàn thành 1 năm chỉ trong 88 ngày!",
  },
  astro_kepler_second: {
    title: "2. Định luật Kepler II — Quỹ đạo Elip tăng tốc!",
    purpose: "Hành tinh đi qua điểm Cận Nhật cực nhanh và chậm lại khi ra xa điểm Viễn Nhật.",
    script:
      "Các hành tinh không quay tròn mà đi theo quỹ đạo Elip! Càng tiến sát điểm Cận Nhật, nó càng tăng tốc vọt lên để quét diện tích bằng nhau trong thời gian bằng nhau.",
  },
  astro_escape_velocity: {
    title: "3. Vận tốc thoát vũ trụ: Trái Đất vs Sao Mộc!",
    purpose: "Trái Đất cần 11.2 km/s, nhưng thoát khỏi Sao Mộc cần tới 59.5 km/s!",
    script:
      "Để tên lửa thoát khỏi lực hút Trái Đất cần đạt 11.2 km mỗi giây — còn trên Sao Mộc khổng lồ, con số đó tăng vọt lên tới 59.5 km mỗi giây!",
  },

  // 10. Photosynthesis — Light Reaction, Calvin Cycle & Equation
  photo_light_capture: {
    title: "1. Diệp lục hấp thụ ánh sáng Mặt Trời thế nào?",
    purpose: "Lục lạp tách phân tử nước H2O bằng quang năng để tạo ATP và giải phóng Oxy.",
    script:
      "Trong mỗi chiếc lá xanh, hàng triệu lục lạp hứng tia nắng Mặt Trời để tách phân tử nước — vừa tạo năng lượng ATP vừa nhả khí Oxy cho Trái Đất!",
  },
  photo_calvin_cycle: {
    title: "2. Chu trình Calvin — Biến CO2 thành đường Glucose!",
    purpose: "Dùng năng lượng ATP cố định khí CO2 từ không khí thành chuỗi carbon C6H12O6.",
    script:
      "Ngay sau đó, chu trình Calvin hút khí CO2 từ không khí rồi dùng chính năng lượng ATP để ghép thành phân tử đường Glucose nuôi sống cả hệ sinh thái!",
  },
  photo_equation_summary: {
    title: "3. Phương trình vàng: 6CO2 + 6H2O -> C6H12O6 + 6O2",
    purpose: "Toàn bộ oxy bạn đang hít thở đều bắt nguồn từ phản ứng kỳ diệu này.",
    script:
      "6 phân tử CO2 cộng 6 phân tử nước dưới ánh sáng tạo ra 1 phân tử đường Glucose và 6 phân tử Oxy — nhà máy năng lượng sạch lớn nhất hành tinh!",
  },

  // 11. Genetic Algorithm — Population, Crossover & Mutation
  genalg_population: {
    title: "1. Quần thể AI khởi tạo ngẫu nhiên trăm lời giải",
    purpose: "Mỗi cá thể mang một bộ gen tham số và được chấm điểm thích nghi.",
    script:
      "Thuật toán Di truyền bắt đầu bằng hàng trăm lời giải ngẫu nhiên! Mỗi cá thể đều được chấm điểm thích nghi để xem ai tiến gần mục tiêu nhất.",
  },
  genalg_crossover_mutation: {
    title: "2. Chọn lọc, lai ghép & đột biến qua từng thế hệ",
    purpose: "Giữ lại cá thể mạnh nhất, lai ghép gen tốt và thêm đột biến nhẹ để tránh kẹt cực trị.",
    script:
      "Các cá thể điểm cao nhất được chọn để lai ghép bộ gen với nhau, kèm một chút đột biến ngẫu nhiên giúp AI thoát khỏi các bẫy tối ưu cục bộ!",
  },
  genalg_convergence: {
    title: "3. Hội tụ lời giải tối ưu nhờ chọn lọc tự nhiên",
    purpose: "Sau vài chục thế hệ, điểm thích nghi tăng vọt và hội tụ sát đáp án hoàn hảo.",
    script:
      "Chỉ sau vài chục thế hệ chọn lọc liên tiếp, quần thể lời giải tự tiến hóa từ hỗn loạn thành đáp án tối ưu — đúng nguyên lý tiến hóa của tự nhiên!",
  },

  // 12. Newtonian Mechanics — Inertia, F=ma & Action-Reaction
  newton_first_law: {
    title: "1. Định luật I — Quán tính giữ nguyên trạng thái!",
    purpose: "Vật giữ nguyên trạng thái đứng yên hay thẳng đều khi tổng lực = 0.",
    script:
      "Ngoài không gian không có ma sát, một vệ tinh đẩy nhẹ 1 lần sẽ bay thẳng mãi mãi — đó chính là định luật Quán tính của Isaac Newton!",
  },
  newton_second_law: {
    title: "2. Công thức kinh điển F = m · a quyết định gia tốc!",
    purpose: "Lực càng lớn gia tốc càng nhanh; khối lượng lớn càng khó đổi tốc.",
    script:
      "Công thức nổi tiếng nhất vật lý cổ điển: F bằng m nhân a! Muốn phóng tên lửa nặng hàng trăm tấn lên quỹ đạo, động cơ phải tạo lực đẩy khổng lồ.",
  },
  newton_third_law: {
    title: "3. Định luật III — Mọi lực đều có phản lực ngược chiều!",
    purpose: "Tên lửa đẩy khí nóng xuống dưới thì khí nóng đẩy ngược tên lửa vút lên trời.",
    script:
      "Khi tên lửa phụt luồng khí nóng cực mạnh xuống dưới, chính phản lực ngược chiều sẽ đẩy toàn bộ con tàu vút thẳng vào vũ trụ!",
  },

  // 13. Dijkstra Shortest Path — Weighted Graph, Min-Heap Relaxation & Non-Negative Guarantee
  dijkstra_graph_init: {
    title: "1. Google Maps tìm đường ngắn nhất thế nào?",
    purpose: "Gán khoảng cách nguồn bằng 0, mọi đỉnh khác bằng vô cực trên đồ thị trọng số.",
    script:
      "Google Maps tìm tuyến đường nhanh nhất giữa hàng triệu ngã tư bằng cách nào? Dijkstra khởi đầu bằng cách gán điểm xuất phát bằng 0 và mọi điểm khác bằng vô cực!",
  },
  dijkstra_greedy_relax: {
    title: "2. Chọn đỉnh gần nhất & Nới lỏng cạnh!",
    purpose: "Dùng hàng đợi ưu tiên min-heap cập nhật dist[v] = min(dist[v], dist[u] + w).",
    script:
      "Mỗi bước, thuật toán chọn đỉnh có khoảng cách nhỏ nhất từ min-heap rồi kiểm tra mọi cạnh kề — nếu tìm ra lối đi ngắn hơn thì lập tức cập nhật ngay!",
  },
  dijkstra_optimal_limit: {
    title: "3. Tốc độ O((V+E) log V) — Nhưng kỵ trọng số âm!",
    purpose: "Luôn cho đường đi ngắn nhất chuẩn xác khi mọi trọng số cạnh đều >= 0.",
    script:
      "Nhờ min-heap, Dijkstra chạy siêu nhanh O((V+E) log V) và đảm bảo tối ưu tuyệt đối — miễn là đồ thị không có cạnh trọng số âm!",
  },

  // 14. Fourier Transform — Composite Wave, Frequency Spectrum & FFT
  fourier_signal_mix: {
    title: "1. Tách 1 bản nhạc thành từng nốt sóng sin?",
    purpose: "Mọi tín hiệu phức tạp đều là tổng hợp của nhiều sóng sin tần số khác nhau.",
    script:
      "Làm sao máy tính tách 1 đoạn âm thanh hỗn độn thành từng nốt nhạc riêng biệt? Bí mật nằm ở Biến đổi Fourier — biến sóng theo thời gian thành phổ tần số!",
  },
  fourier_spectrum_split: {
    title: "2. Công thức kỳ diệu chiếu lên miền tần số",
    purpose: "Nhân tín hiệu với e^{-iωt} và tích phân để làm nổi bật đúng tần số cộng hưởng.",
    script:
      "Khi quấn tín hiệu quanh vòng tròn phức với từng tần số thử, chỉ đúng tần số có mặt trong âm thanh mới tạo đỉnh nhọn vút lên trên đồ thị phổ!",
  },
  fourier_fft_world: {
    title: "3. Thuật toán FFT O(N log N) vận hành cả thế giới!",
    purpose: "Từ Wi-Fi, 5G, MP3 đến máy chụp MRI đều chạy nhờ thuật toán FFT.",
    script:
      "Nhờ thuật toán FFT giảm tốc độ từ O(N^2) xuống O(N log N), Biến đổi Fourier đang âm thầm vận hành cả Wi-Fi, 5G, nhạc MP3 lẫn máy chụp MRI!",
  },

  // 15. Ideal Gas Law — PV = nRT, Boyle/Charles & Real Gas Limits
  idealgas_pv_nrt: {
    title: "1. Phương trình PV = nRT điều khiển mọi chất khí!",
    purpose: "Liên kết áp suất P, thể tích V, số mol n và nhiệt độ tuyệt đối T (Kelvin).",
    script:
      "Tại sao lốp xe dễ nổ hơn vào mùa hè nóng bức? Tất cả gói gọn trong phương trình vàng của hóa lý: PV = nRT với hằng số khí R = 8.314!",
  },
  idealgas_boyle_charles: {
    title: "2. Nén nhỏ thể tích — Áp suất lập tức tăng vọt!",
    purpose: "Ở nhiệt độ không đổi (Boyle): P tỷ lệ nghịch V; đốt nóng (Charles): khí nở ra.",
    script:
      "Giữ nguyên nhiệt độ rồi ép thể tích giảm một nửa, các phân tử va đập dày gấp đôi làm áp suất tăng vọt gấp 2 — còn đốt nóng thì khí lập tức giãn nở mạnh!",
  },
  idealgas_real_limits: {
    title: "3. Chuẩn 22.4 Lít/mol & Giới hạn của khí thực",
    purpose: "1 mol khí chuẩn chiếm 22.414 L; áp suất cực cao cần hiệu chỉnh.",
    script:
      "Ở điều kiện chuẩn, 1 mol khí lý tưởng luôn chiếm đúng 22.414 lít — nhưng khi nén ở áp suất cực lớn gần hóa lỏng, khí thực sẽ lệch khỏi PV = nRT!",
  },

  // 16. Simple Pendulum — Period Formula, Energy Swap & Small-Angle Approximation
  pendulum_period_formula: {
    title: "1. Bí mật gây sốc: Quả nặng hơn KHÔNG lắc nhanh hơn!",
    purpose: "Chu kỳ T = 2π·sqrt(L/g) chỉ phụ thuộc chiều dài dây L và trọng trường g.",
    script:
      "Treo quả nặng gấp 10 lần vào con lắc đơn thì nó có lắc nhanh hơn không? KHÔNG! Công thức T = 2π·sqrt(L/g) chỉ phụ thuộc chiều dài dây và trọng trường g!",
  },
  pendulum_energy_swap: {
    title: "2. Vũ điệu bảo toàn Thế năng & Động năng",
    purpose: "Ở điểm cao nhất thế năng cực đại; qua đáy động năng đạt đỉnh rồi đổi ngược lại.",
    script:
      "Ở hai biên cao nhất, quả nặng dừng lại với thế năng cực đại — rồi lao xuống đáy đạt vận tốc lớn nhất khi toàn bộ thế năng hóa thành động năng!",
  },
  pendulum_small_angle: {
    title: "3. Góc nhỏ sin(θ) ≈ θ & Dao động phi tuyến",
    purpose: "Góc nhỏ cho dao động điều hòa chuẩn xác; góc lớn làm chu kỳ thực kéo dài hơn.",
    script:
      "Khi góc lệch đủ nhỏ, sin(θ) xấp xỉ θ tạo nhịp đồng hồ chuẩn xác từng giây — còn thả từ góc quá lớn, chu kỳ thực sẽ chậm dần theo phương trình phi tuyến!",
  },

  // 17. Bayes Theorem — Base Rate Fallacy, Posterior Update & Real-World Applications
  bayes_prior_trap: {
    title: "1. Xét nghiệm chuẩn 99% — Nhưng dương tính chỉ 16.7%?!",
    purpose: "Bẫy tỉ lệ nền: bệnh hiếm 1% khiến số ca dương tính giả áp đảo.",
    script:
      "Xét nghiệm chính xác 99% báo bạn dương tính — xác suất mắc bệnh có phải 99% không? KHÔNG! Nếu bệnh chỉ chiếm 1% dân số, xác suất thật chỉ khoảng 16.7%!",
  },
  bayes_formula_update: {
    title: "2. Công thức Bayes: P(A|B) = P(B|A)·P(A) / P(B)",
    purpose: "Kết hợp xác suất tiên nghiệm P(A) với bằng chứng mới P(B|A) để tính hậu nghiệm.",
    script:
      "Định lý Bayes kết hợp xác suất nền P(A) với độ tin cậy bằng chứng mới P(B|A) rồi chia cho tổng xác suất P(B) — biến trực giác mơ hồ thành con số chuẩn xác!",
  },
  bayes_real_world: {
    title: "3. Vũ khí bí mật của AI, lọc thư rác & Y khoa!",
    purpose: "Mỗi khi có dữ liệu mới, bộ lọc Bayes lập tức cập nhật lại xác suất chính xác hơn.",
    script:
      "Từ bộ lọc thư rác email, chẩn đoán y khoa đến xe tự lái và AI hiện đại — tất cả đều dùng Định lý Bayes để tự cập nhật niềm tin sau mỗi dữ liệu mới!",
  },

  // 18. Black Hole Event Horizon — Schwarzschild Radius, Time Dilation & Spaghettification
  bh_schwarzschild_radius: {
    title: "1. Ranh giới không lối về — Chân trời sự kiện!",
    purpose: "Tại r_s = 2GM/c^2, vận tốc thoát chạm ngưỡng tốc độ ánh sáng c.",
    script:
      "Chân trời sự kiện là ranh giới không thể quay đầu của Hố Đen! Tại bán kính Schwarzschild r_s = 2GM/c^2, ngay cả ánh sáng 300.000 km/giây cũng không thể thoát ra!",
  },
  bh_time_dilation: {
    title: "2. Nén Trái Đất thành Hố Đen? Nhỏ hơn viên bi!",
    purpose: "Mặt Trời nén còn 2.95 km, Trái Đất 8.87 mm — thời gian gần r_s chậm hẳn.",
    script:
      "Nén toàn bộ Trái Đất thành Hố Đen, nó chỉ nhỏ đúng 8.87 milimét! Càng tiến sát ranh giới này, lực hấp dẫn bẻ cong không-thời gian khiến đồng hồ chạy chậm gần như đứng yên!",
  },
  bh_spaghettification: {
    title: "3. Hiệu ứng Mì Ý — Bị kéo giãn bởi lực thủy triều!",
    purpose: "Chênh lệch lực hút giữa đầu và chân tăng cực đại tạo hiệu ứng Spaghettification.",
    script:
      "Khi rơi quá gần Hố Đen, lực hút ở chân mạnh hơn ở đầu hàng triệu lần khiến vật chất bị kéo dài như sợi mì Ý — hiện tượng Spaghettification kỳ dị của Thuyết Tương đối!",
  },

  // 19. PageRank Algorithm — Link Votes, Random Surfer d=0.85 & Power Iteration
  pr_link_votes: {
    title: "1. Bí mật giúp Google thống trị cả Internet!",
    purpose: "Mỗi liên kết là 1 phiếu bầu — phiếu từ trang uy tín có giá trị hơn.",
    script:
      "Làm sao Google biết trang web nào đáng tin nhất giữa hàng tỷ trang web? PageRank coi mỗi liên kết là 1 phiếu bầu — nhưng phiếu từ trang uy tín nặng ký hơn gấp nhiều lần!",
  },
  pr_damping_surfer: {
    title: "2. Người lướt web ngẫu nhiên & Hệ số d = 0.85",
    purpose: "85% bấm liên kết tiếp theo, 15% nhảy ngẫu nhiên để tránh vòng lặp vô tận.",
    script:
      "Thuật toán mô phỏng người lướt web ngẫu nhiên với hệ số d = 0.85: 85% bấm liên kết tiếp theo và 15% nhảy sang trang bất kỳ để không bao giờ bị kẹt trong ngõ cụt!",
  },
  pr_power_iteration: {
    title: "3. Lặp lũy thừa hội tụ Vector riêng ổn định!",
    purpose: "Lặp PR(u) = (1-d)/N + d·Sum(PR(v)/L(v)) vài chục vòng là hội tụ chuẩn.",
    script:
      "Chỉ cần chạy lặp lũy thừa công thức PR(u) qua vài chục vòng, điểm xếp hạng cả mạng lưới tự hội tụ về một phân bố dừng duy nhất của chuỗi Markov!",
  },

  // 20. Fibonacci & Golden Ratio — Recurrence, Phi 1.618 & Golden Angle 137.5°
  fib_sequence_growth: {
    title: "1. Quy luật cộng đơn giản tạo nên cả vũ trụ!",
    purpose: "Mỗi số bằng tổng 2 số trước: 1, 1, 2, 3, 5, 8, 13, 21...",
    script:
      "Bắt đầu từ 1 và 1, cứ lấy 2 số trước cộng lại thành số sau: 2, 3, 5, 8, 13, 21! Quy luật siêu đơn giản này chính là Dãy Fibonacci huyền thoại.",
  },
  fib_golden_ratio_phi: {
    title: "2. Tỷ lệ Vàng φ = 1.618034 xuất hiện bất ngờ!",
    purpose: "Tỷ số F(n+1)/F(n) hội tụ chính xác về φ = (1 + √5) / 2.",
    script:
      "Lấy số sau chia số trước trong dãy Fibonacci, kết quả tiến sát một hằng số kỳ diệu: Tỷ lệ Vàng φ = 1.618 — nghiệm dương của phương trình φ² = φ + 1!",
  },
  fib_nature_spiral: {
    title: "3. Góc vàng 137.5° — Thiết kế tối ưu của tự nhiên!",
    purpose: "Hoa hướng dương xếp hạt theo góc 137.5° để đón nắng tối đa không che nhau.",
    script:
      "Từ bông hoa hướng dương đến quả thông, tự nhiên xoay mỗi hạt đúng góc vàng 137.5 độ — giúp xếp tối đa số hạt mà không hề lãng phí khoảng trống!",
  },

  // 20b. Neuron Action Potential — Resting -70mV, Na+/K+ Spike +40mV & Myelin Saltatory Conduction
  action_potential_resting: {
    title: "1. Điện thế nghỉ -70 mV & Ngưỡng kích -55 mV",
    purpose: "Bơm Na+/K+ giữ màng nơ-ron ở -70 mV; vượt -55 mV mới phát xung tất cả hoặc không.",
    script:
      "Khi nghỉ, màng nơ-ron giữ mức âm 70 milivôn. Chỉ khi kích thích vượt ngưỡng âm 55 milivôn, xung điện mới bùng phát theo quy luật tất cả hoặc không!",
  },
  action_potential_depolarization: {
    title: "2. Kênh Na+ mở vọt lên +40 mV & K+ tái phân cực",
    purpose: "Ion Na+ tràn vào gây khử cực +40 mV, rồi K+ thoát ra hạ xuống -80 mV.",
    script:
      "Kênh Na+ bật mở để ion dương tràn vào, kéo điện thế vọt lên dương 40 milivôn. Ngay sau đó kênh K+ mở ra, kéo điện thế tụt về âm 80 milivôn rồi hồi phục!",
  },
  action_potential_myelin: {
    title: "3. Bao Myelin giúp xung nhảy cóc 100 m/s!",
    purpose: "Xung điện nhảy giữa các eo Ranvier nhanh gấp 100 lần sợi không có myelin.",
    script:
      "Nhờ lớp vỏ cách điện Myelin, xung thần kinh nhảy cóc qua từng eo Ranvier với tốc độ tới 100 mét mỗi giây — giúp bạn phản xạ trong chớp mắt!",
  },

  // 21. CRISPR Gene Editing — Guide RNA, Cas9 PAM Cut & NHEJ/HDR Repair
  crispr_guide_rna: {
    title: "1. Chiếc kéo sinh học cắt DNA đúng điểm mục tiêu!",
    purpose: "RNA dẫn đường 20 bazơ định vị đúng đoạn gen lỗi giữa 3 tỷ cặp DNA.",
    script:
      "Làm sao sửa đúng 1 chữ cái lỗi giữa 3 TỶ cặp base DNA? CRISPR dùng đoạn RNA dẫn đường 20 bazơ như GPS để khóa trúng mục tiêu!",
  },
  crispr_cas9_cut: {
    title: "2. Enzyme Cas9 nhận diện PAM 5'-NGG-3' & Cắt đôi!",
    purpose: "Khớp đúng vị trí PAM, Cas9 lập tức cắt đứt cả hai mạch xoắn kép DNA.",
    script:
      "Khi RNA dẫn đường khớp đúng trình tự và gặp mã khóa PAM 5'-NGG-3', enzyme Cas9 lập tức ra tay cắt đứt cả hai mạch xoắn kép DNA!",
  },
  crispr_dna_repair: {
    title: "3. Tự sửa gen: Tắt gen NHEJ hay Chép mẫu HDR!",
    purpose: "Tế bào tự vá DNA bằng NHEJ hoặc chép đúng đoạn gen khỏe mạnh theo mẫu HDR.",
    script:
      "Sau nhát cắt, tế bào tự kích hoạt cơ chế vá DNA: hoặc tắt gen lỗi qua NHEJ, hoặc chép nguyên mẫu gen khỏe mạnh qua HDR — mở kỷ nguyên y học mới!",
  },

  // 22. Quantum Entanglement — Bell Pair, Bell Inequality & No-Communication Theorem
  qe_spooky_pair: {
    title: "1. Hai hạt cách nhau cả thiên hà vẫn đồng bộ tức thì!",
    purpose: "Trạng thái Bell |Φ+> khóa chặt spin 2 hạt bất chấp khoảng cách không gian.",
    script:
      "Tạo ra một cặp hạt vướng víu lượng tử rồi tách xa hàng tỷ km — ngay khi đo spin hạt thứ nhất, trạng thái hạt còn lại lập tức được xác định tức thì!",
  },
  qe_bell_inequality: {
    title: "2. Bất đẳng thức Bell chứng minh Einstein đã nhầm!",
    purpose: "Thí nghiệm Bell phá vỡ giới hạn cổ điển S <= 2 đạt 2√2 ≈ 2.83 (Nobel 2022).",
    script:
      "Einstein từng gọi đây là tác động ma quái từ xa. Nhưng thí nghiệm Bell đoạt Nobel Vật lý 2022 đã phá vỡ giới hạn cổ điển 2, chứng minh lượng tử là có thật!",
  },
  qe_no_ftl_limit: {
    title: "3. Có truyền tin nhanh hơn ánh sáng được không? KHÔNG!",
    purpose: "Định lý Không truyền tin giữ vững tốc độ ánh sáng c — nền tảng mật mã lượng tử.",
    script:
      "Nhưng vướng víu lượng tử KHÔNG thể truyền tin nhanh hơn ánh sáng vì kết quả đo tại mỗi đầu vẫn ngẫu nhiên — mà lại trở thành chìa khóa của máy tính và mật mã lượng tử!",
  },

  // 23. Game Theory Prisoner Dilemma — Payoff Matrix, Nash Equilibrium & Tit-for-Tat
  gt_payoff_matrix: {
    title: "1. Ma trận thưởng phạt: Hợp tác hay Phản bội?",
    purpose: "Cả hai im lặng chỉ ngồi 1 năm, nhưng phản bội có cơ hội thoát án.",
    script:
      "Hai nghi phạm bị thẩm vấn riêng: cả hai cùng im lặng thì chỉ ngồi tù 1 năm — nhưng nếu bạn phản bội trong khi người kia im lặng, bạn lập tức được thả tự do!",
  },
  gt_nash_equilibrium: {
    title: "2. Cân bằng Nash — Cái bẫy của sự ích kỷ lý trí!",
    purpose: "Phản bội là chiến lược trội khiến cả hai cùng thiệt thay vì hợp tác.",
    script:
      "Dù đối phương chọn gì, phản bội luôn lợi hơn cho riêng bạn! Thế nên hai người lý trí lại cùng phản bội và chịu án nặng hơn — đó là Cân bằng Nash nổi tiếng!",
  },
  gt_tit_for_tat: {
    title: "3. Lặp lại ván chơi & Chiến lược Ăn miếng trả miếng!",
    purpose: "Khi chơi nhiều vòng, chiến lược Tit-for-Tat giúp hợp tác thắng thế.",
    script:
      "Nhưng khi ván chơi lặp lại nhiều lần, chiến lược Tit-for-Tat — mở đầu hợp tác rồi đáp trả y hệt đối thủ — lại thắng áp đảo và duy trì niềm tin bền vững!",
  },

  // 24. Double Slit Experiment — Wave Fringes, Single Electron Superposition & Decoherence
  ds_wave_fringes: {
    title: "1. Bắn từng hạt — Lại hiện vân giao thoa sóng?!",
    purpose: "Hạt đi qua hai khe tạo dải sáng tối tuân theo d·sin(θ) = m·λ.",
    script:
      "Bắn từng electron một qua hai khe hẹp, lẽ ra phải hiện 2 vạch thẳng — nhưng màn chắn lại hiện lên hàng loạt vân sáng tối giao thoa y hệt sóng nước!",
  },
  ds_single_electron: {
    title: "2. Một hạt tự giao thoa với chính mình!",
    purpose: "Biên độ xác suất chồng chập |ψ1 + ψ2|² tạo nên các vân cực đại và cực tiểu.",
    script:
      "Theo cơ học lượng tử, mỗi hạt đơn lẻ lan truyền như sóng xác suất đi qua đồng thời cả hai khe — và tự giao thoa với chính mình theo công thức |ψ1 + ψ2|²!",
  },
  ds_observer_collapse: {
    title: "3. Đặt máy dò — Vân sóng lập tức biến mất!",
    purpose: "Đo đường đi làm mất kết hợp pha, đưa hạt về 2 dải cổ điển.",
    script:
      "Kỳ lạ hơn: chỉ cần đặt cảm biến theo dõi hạt đi qua khe nào, vân giao thoa lập tức biến mất và co lại thành 2 vạch hạt cổ điển — do tương tác đo phá vỡ pha sóng!",
  },

  // 25. Neural Attention Transformer — Q/K/V, Scaled Dot-Product & Multi-Head Attention
  tf_qkv_tokens: {
    title: "1. Bí mật giúp AI hiểu ngữ cảnh cả câu!",
    purpose: "Mỗi từ biến thành 3 vector Query (Q), Key (K) và Value (V).",
    script: "Mỗi từ thành 3 vector: Query để hỏi, Key để khớp và Value chứa nghĩa!",
  },
  tf_scaled_attention: {
    title: "2. Công thức vàng: softmax(Q·K^T / √d_k) · V",
    purpose: "Chấm điểm mức độ liên quan giữa mọi cặp từ rồi chia √d_k ổn định gradient.",
    script: "Q nhân K đo độ liên quan giữa các từ. Chia √d_k để softmax ổn định, rồi nhân V!",
  },
  tf_multihead_llm: {
    title: "3. Multi-Head Attention — Xử lý song song siêu tốc!",
    purpose: "Nhiều đầu chú ý đọc đồng thời ngữ pháp, ngữ nghĩa thay vì tuần tự như RNN.",
    script: "Nhiều đầu chú ý chạy song song bắt cả ngữ pháp lẫn ý nghĩa xa nhau, nền tảng của LLM!",
  },

  // 26. RSA Public Key Encryption — Prime Trapdoor, Public/Private Keys & HTTPS
  rsa_trapdoor_primes: {
    title: "1. Phép nhân 1 giây — Tách ngược mất hàng tỷ năm!",
    purpose: "Nhân 2 số nguyên tố lớn p × q = n cực dễ, nhưng phân tích ngược n gần như bất khả thi trên máy tính cổ điển.",
    script:
      "Nhân hai số nguyên tố khổng lồ p và q thành n = p·q chỉ tốn 1 phần triệu giây — nhưng cho trước n 2048 bit rồi tách ngược lại p và q sẽ khiến siêu máy tính mất hàng tỷ năm!",
  },
  rsa_public_private_keys: {
    title: "2. Ổ khóa Công khai (e, n) & Chìa Bí mật (d, n)",
    purpose: "Từ hàm Euler φ(n) = (p-1)(q-1), chọn e và d thỏa e·d ≡ 1 (mod φ(n)).",
    script:
      "Từ hàm Euler φ(n) = (p-1)(q-1), RSA tạo ra 2 khóa: Khóa công khai (e, n) gửi khắp thế giới để khóa tin bằng c = m^e mod n, nhưng chỉ Khóa bí mật d thỏa e·d ≡ 1 (mod φ(n)) mới mở được!",
  },
  rsa_modular_https: {
    title: "3. Chiếc khiên HTTPS bảo vệ ngân hàng & cả Internet!",
    purpose: "Giải mã m = c^d mod n bảo mật giao dịch TLS, chữ ký số và đối mặt kỷ nguyên lượng tử.",
    script:
      "Mỗi khi bạn mở trang HTTPS hay chuyển khoản ngân hàng, phép tính m = c^d mod n của RSA âm thầm bảo vệ dữ liệu — cho đến khi máy tính lượng tử với thuật toán Shor thách thức nó!",
  },

  // 27. Chaos Theory Butterfly Effect — Deterministic Sensitivity, Lorenz Attractor & Lyapunov Horizon
  chaos_butterfly_sensitivity: {
    title: "1. Sai số 0.0001 — Kết quả khác nhau 1 trời 1 vực!",
    purpose: "Hệ tất định phi tuyến nhạy cảm cực độ với điều kiện ban đầu (Hiệu ứng Cánh bướm).",
    script:
      "Hỗn loạn KHÔNG phải là ngẫu nhiên! Ngay cả khi phương trình hoàn toàn chính xác, chỉ cần sai số ban đầu 0.0001 thôi, hai quỹ đạo sẽ tách xa nhau hoàn toàn — đó là Hiệu ứng Cánh bướm!",
  },
  chaos_lorenz_attractor: {
    title: "2. Hấp dẫn tử Lorenz — Đôi cánh bướm toán học!",
    purpose: "Hệ 3 phương trình vi phân Lorenz (σ=10, ρ=28, β=8/3) vẽ quỹ đạo không bao giờ lặp lại.",
    script:
      "Nhà khí tượng Edward Lorenz phát hiện hệ 3 phương trình với σ=10, ρ=28, β=8/3 tạo nên Hấp dẫn tử Lorenz hình đôi cánh bướm: quỹ đạo bị giam mãi trong vùng hữu hạn nhưng chẳng bao giờ lặp lại!",
  },
  chaos_lyapunov_horizon: {
    title: "3. Vì sao dự báo thời tiết không thể chuẩn sau 2 tuần?",
    purpose: "Số mũ Lyapunov dương λ > 0 khiến sai số phóng đại theo hàm mũ e^(λt).",
    script:
      "Vì số mũ Lyapunov λ dương khiến sai số nhỏ nhất phóng đại theo hàm mũ e^(λt), ngay cả siêu máy tính mạnh nhất cũng không thể dự báo chính xác từng cơn bão quá 2 tuần!",
  },
};

const DANGLING_VI_ENDINGS = new Set([
  "và",
  "hoặc",
  "hay",
  "nhưng",
  "nên",
  "rồi",
  "mà",
  "vì",
  "vẫn",
  "của",
  "với",
  "cho",
  "các",
  "mỗi",
  "một",
  "để",
  "khi",
  "là",
  "ở",
  "tại",
  "vào",
  "trong",
  "kích",
  "hàm",
  "trọng",
  "mã",
  "tìm",
  "sắp",
  "độ",
  "số",
  "tốc",
  "diện",
  "tích",
  "đạo",
  "tiếp",
  "cát",
  "đường",
  "cặp",
  "mảnh",
  "nguyên",
  "chuyển",
  "thời",
  "khoảng",
  "hệ",
  "giá",
  "bán",
  "bảo",
  "tính",
  "lực",
  "động",
  "quỹ",
  "dải",
  "chính",
  "vô",
  "đến",
  "phân",
  "hạt",
  "hóa",
  "liên",
  "thang",
  "dung",
  "phản",
  "hành",
  "mặt",
  "trái",
  "sao",
  "hấp",
  "tên",
  "cận",
  "viễn",
  "vận",
  "khối",
  "lớp",
  "càng",
  "không",
  "máy",
  "lượng",
  "trị",
  "vectơ",
  "phương",
  "tương",
  "bài",
  "kiến",
  "đới",
  "hút",
  "cổng",
  "sóng",
  "điện",
  "từ",
  "tí",
  "kính",
  "giúp",
  // Đầu cụm ghép sinh học: caption không được kết thúc ở các từ này
  // (ca dơi: "chúng bổ / Sung", "Mắt vẫn hoạt / Động").
  "bổ",
  "hoạt",
  "vật",
  "sinh",
  "siêu",
  "thị",
  "thành",
  "khoảng",
  "hình",
  "bóng",
  "ánh",
  "định",
  "săn",
  "côn",
  "kiểm",
  "hoàn",
  "thực",
  "cơ",
  "lầm",
  "chứng",
  "ứng",
  "giới",
  "trường",
  "điều",
  "nhân",
  "biến",
  "quá",
  "nguyên",
  "ảnh",
  "tác",
  "khả",
  "đặc",
  // Đầu cụm ghép vacuum-fall không kết thúc chunk.
  "lông", "bi", "chân", "lực", "chạm", "cùng", "triệt", "mặt", "hay",
  // Đầu cụm ghép goldfish-memory không kết thúc chunk: "cá | vàng",
  // "bể | cá", "thức | ăn", "lịch | thí nghiệm", "trí | nhớ",
  // "hồi | hải mã", "căng | thẳng mạn | tính".
  "cá", "bể", "thức", "lịch", "trí", "hồi", "vùng", "môi", "căng",
  "thẳng", "mạn", "nhiều", "bình",
]);

/**
 * Splits a Vietnamese educational script into clean, punchy clause-based cues
 * (never ending a caption card on a dangling conjunction like "hợp lệ và" or "thao tác mỗi").
 */
const VI_COMPOUND_PAIRS = new Set([
  "phát hiện", "hấp dẫn", "chính xác", "nguyên tử", "định vị", "vũ trụ",
  "siêu tân", "tân tinh", "mô-men", "động lượng", "bảo toàn", "liên kết",
  "tinh thể", "lục giác", "xoắn kép", "bề mặt", "mao dẫn", "khối lượng",
  "nhiệt độ", "bức xạ", "từ trường", "thành phố", "mặt trời", "mặt nước",
  "trái đất", "đồng hồ", "trượt băng", "vận động", "cộng hóa", "phân tử",
  "điện tích", "vật chất", "năng lượng", "tốc độ", "áp suất", "trọng lực",
  "quỹ đạo", "hố đen", "lượng tử", "thuật toán", "độ phức", "trực quan",
  "sóng hấp", "sóng vô", "vô tuyến", "hải đăng", "mili-giây", "nguyên lý",
  // Astronomy / cosmology & common STEM narration compounds
  "kết tụ", "kết hợp", "tái kết", "hạt giống", "giãn nở", "dịch chuyển", "bất đẳng",
  "sương mù", "hạt nhân", "tiểu hành", "hạt photon", "khí hydro", "thiên hà",
  "big bang",
  // Kinh tế/tài chính: không cắt giữa cụm danh từ (lỗi live COFER:
  // "La chiếm", "Trữ ngoại hối" vì thiếu các cụm này).
  "đô la", "dự trữ", "ngoại hối", "tỷ trọng", "tỉ trọng", "phần trăm",
  "tỷ giá", "ngân hàng", "trung ương", "toàn cầu", "mạng lưới",
  "điểm phần", "hằng tỷ", "định giá", "khóa mạng", "xói mòn",
  "lãi suất", "lạm phát", "tăng trưởng", "thị trường", "chứng khoán",
  // Sinh học/cảm giác + cụm động từ thường (lỗi live dơi 2026-12-15:
  // "bổ / Sung", "hoạt / Động", "vật / Thể", "sinh / Học").
  "bổ sung", "hoạt động", "vật thể", "sinh học", "siêu âm", "thị giác",
  "thành ngữ", "khoảng cách", "hình dạng", "con mồi", "vật cản", "bóng tối",
  "ánh sáng", "định hướng", "săn mồi", "côn trùng", "nông nghiệp",
  "kiểm soát", "bản đồ", "dội lại", "phát sóng", "nghe echo", "ăn quả",
  "ăn côn", "hoàn toàn", "thực tế", "cơ chế", "hệ quả", "lầm tưởng",
  "sự thật", "chứng minh", "kiểm chứng", "ứng dụng", "giới hạn",
  "trường hợp", "điều kiện", "nhân quả", "biến đổi", "trạng thái",
  "quá trình", "kết quả", "nguyên nhân", "ảnh hưởng", "tác động",
  "khả năng", "đặc biệt", "thông thường", "chủ yếu", "hầu hết",
  // Vật lý/nhiệt học (lỗi Mpemba 2026-12-18: "Ứng Mpemba", "Độ C và 20 độ C").
  "hiệu ứng", "bay hơi", "bốc hơi", "đối lưu", "siêu lạnh", "đóng băng",
  "kết tinh", "nhiệt học", "nhiệt động", "mặt thoáng", "khối lượng",
  "đậy kín", "khuấy đều", "tủ đông", "nước nóng", "nước lạnh", "nước ấm",
  "nội tiếp", "ngoại tiếp", "đa giác", "kẹp chặt", "hằng số",
  // Vòng 3 (job sét): đồng bộ CAPTION_COMPOUNDS của designPlan chunkCaption
  // — downstream re-chunk không được phá cụm plan đã bảo vệ ("Ngột tạo
  // sóng xung" / "Kích đó là tiếng sấm"). Cụm 3-4 từ khai mọi cặp kề để
  // biên cắt ở bất kỳ vị trí nào trong cụm đều bị phạt: sóng xung kích,
  // không khí bị ion hóa, kênh plasma sét, quang cầu mặt trời,
  // dòng điện cực mạnh, nhiệt độ kênh sét, mạng liên kết.
  "đột ngột", "sóng xung", "xung kích", "ion hóa", "không khí", "khí bị",
  "bị ion", "kênh plasma", "plasma sét", "quang cầu", "cầu mặt",
  "tiếng sấm", "dòng điện", "điện cực", "cực mạnh", "độ kênh", "kênh sét",
  "mạng liên", "chuyển động", "cơ chế", "hiện tượng", "mật độ", "đáy hồ",
  "lớp băng", "trực giác", "phóng điện", "khoảng trống", "tinh thể",
  "cách nhiệt", "phân tầng", "nguyên nhân", "kết luận", "đối tượng",
  "điều kiện", "ứng dụng", "giới hạn", "quy mô", "khoảnh khắc", "trực tiếp",
  "quyết định", "hiểu lầm", "con số", "thể tích", "vận tốc", "gia tốc",
  "tần số", "bước sóng", "âm thanh",
  // Họ quỹ đạo/ISS: không cắt "vận tốc | ngang", "lực | hấp dẫn",
  // "tốc | độ quỹ đạo", "phi | hành gia", "trạm | ISS".
  "vận tốc", "tốc ngang", "lực hấp", "tốc độ", "độ quỹ", "phi hành",
  "hành gia", "trạm iss", "vòng quỹ", "độ cao", "rơi tự", "tự do",
  // Họ vacuum-fall/free-fall: không cắt "lông | vũ", "bi | sắt",
  // "chân | không", "lực | cản", "chạm | đất", "cùng | lúc",
  // "triệt | tiêu", "a | = | g" qua biên chunk downstream.
  "lông vũ", "lông chim", "chim ưng", "bi sắt", "chân không",
  "lực cản", "cản không", "chạm đất", "cùng lúc", "tự triệt",
  "triệt tiêu", "mặt đất", "mặt trăng", "định luật", "trọng trường",
  "a =", "= g",
  // Họ goldfish-memory: khai mọi cặp kề của cụm 3-4 từ để downstream
  // re-chunk không phá cụm plan đã bảo vệ ("cá | vàng", "thức | ăn",
  // "lịch | thí | nghiệm", "trí | nhớ | dài | hạn", "hồi | hải | mã",
  // "môi | trường | phong | phú", "căng | thẳng | mạn | tính",
  // "sinh | học | hành | vi").
  "cá vàng", "bể cá", "thức ăn", "lịch thí", "thí nghiệm", "lịch ăn",
  "cần gạt", "gạt thức", "trí nhớ", "nhớ dài", "dài hạn", "hồi hải",
  "hải mã", "vùng não", "não ghi", "ghi nhớ", "môi trường",
  "trường phong", "phong phú", "căng thẳng", "thẳng mạn", "mạn tính",
  "học hành", "hành vi", "học liên", "màu sắc", "không gian",
  "nhiều tháng", "hình khối", "khuôn mặt", "bình cá", "vật cản",
]);

/**
 * Mảnh cuối từ ghép không bao giờ mở đầu chunk caption (đồng bộ
 * isCaptionChunkFragment của designPlan): chunk bắt đầu "Ngột..."/"Kích..."
 * là vỡ cụm. "hóa" chỉ là mảnh khi không mở cụm thật ("hóa học"/"hóa chất"
 * đứng đầu chunk là hợp lệ) — xử lý ở isCaptionFragmentStarter.
 */
const CAPTION_FRAGMENT_STARTERS = new Set([
  "ngột", "kích", "hóa", "trời", "đốt", "giác",
  // Mảnh cuối cụm vacuum-fall đứng đầu chunk là vỡ cụm.
  "vũ", "sắt",
]);

export function isCaptionFragmentStarter(word: string, nextWord = ""): boolean {
  const first = String(word ?? "").toLowerCase().replace(/^[^\p{L}\p{N}-]+|[^\p{L}\p{N}-]+$/gu, "");
  if (!CAPTION_FRAGMENT_STARTERS.has(first)) return false;
  if (first === "hóa" && /^(học|chất|hóa|trị|đơn)$/i.test(
    String(nextWord ?? "").replace(/[^\p{L}\p{N}-]+$/gu, ""))) return false;
  if (first === "trời" && /^(mưa|nắng|đất)$/i.test(
    String(nextWord ?? "").replace(/[^\p{L}\p{N}-]+$/gu, ""))) return false;
  return true;
}

/** Normalize approximate-prefix glyphs for on-screen pills (tilde reads as minus in bold UI fonts). */
export function localizeViralStatPillValue(rawVal: string, locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE): string {
  const base = localizeMetricValue(rawVal, locale);
  if (locale !== "vi") return base;
  // Leading ~ and ~ used as "approximately" before digits/paren/idents (not a minus sign).
  return base.replace(/^~\s*/, "\u2248 ").replace(/~\s*(?=[\d(A-Za-zÀ-ỹ])/g, "\u2248");
}

/** Per-scene KEY footer line when a curated stem exposes multiple pipe-separated takeaways. */
export function resolveCuratedSceneKeyLine(keyFormula: string, sceneIndex: number): string {
  const parts = keyFormula
    .split(/\s*\|\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 1) return keyFormula;
  return parts[sceneIndex % parts.length]!;
}

/** Localize on-screen viral concept card / diagram node text for Vietnamese exports. */
export function localizeViralConceptCardLine(text: string, locale: M89VideoLocale): string {
  if (locale !== "vi") return text;
  let s = String(text || "").trim();
  if (!s) return s;
  s = s.replace(/~\s*(\d)/g, "\u2248$1");
  s = s.replace(/\s*\((?:Recombination|Photon|Cosmic Microwave(?: Background)?)\)\s*:?\s*/gi, ": ");
  s = s.replace(/\bRecombination\b/gi, "Tái kết hợp");
  s = s.replace(/\bCosmic Microwave Background\b/gi, "Bức xạ vi ba vũ trụ");
  s = s.replace(/\bCosmic Microwave\b/gi, "Bức xạ vi ba vũ trụ");
  s = s.replace(/\bPhoton\b/g, "Hạt photon");
  s = s.replace(/\bDeuterium\b/gi, "Deuteri (²H)");
  s = s.replace(/\bTritium\b/gi, "Triti (³H)");
  s = s.replace(/\bCoulomb\b/gi, "Coulomb (điện tích)");
  s = s.replace(/\bTokamak\b/gi, "Lò Tokamak");
  s = s.replace(/\bITER\b/g, "ITER");
  s = s.replace(/\bNIF\b/g, "NIF (laser Mỹ)");
  s = s.replace(/\bPlasma\b/gi, "Plasma");
  const learned = loadLearnedRules();
  for (const [en, vi] of Object.entries(learned.labelTranslations)) {
    if (!en || !vi) continue;
    const escaped = en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    s = s.replace(new RegExp(`\\b${escaped}\\b`, "gi"), vi);
  }
  s = s.replace(/:\s*:/g, ":");
  s = s.replace(/\s{2,}/g, " ").trim();
  return s;
}

function isSplitInsideViCompound(leftWord: string, rightWord: string): boolean {
  // Biên câu thật (cue kết thúc .!?) không bao giờ là tách từ ghép:
  // "...điều kiện quyết định." | "Dơi phát..." là hai câu/scene khác nhau,
  // không phải "định Dơi" bị cắt ngang.
  if (/[.!?]$/.test(String(leftWord ?? "").trim())) return false;
  const a = leftWord.toLowerCase().replace(/^[^\p{L}\p{N}-]+|[^\p{L}\p{N}-]+$/gu, "");
  const b = rightWord.toLowerCase().replace(/^[^\p{L}\p{N}-]+|[^\p{L}\p{N}-]+$/gu, "");
  const pair = `${a} ${b}`;
  if (VI_COMPOUND_PAIRS.has(pair)) return true;
  // Số + đơn vị không tách: "70 | độ C", "20 | độ", "5 | giây".
  if (/^\d[\d.,-]*$/.test(a) && /^(độ|°[cf]?|%|phần|giây|phút|giờ|lần|bước|mét|km|kg|gam|năm|m\/s²|m\/s2|m\/s|km\/s|km\/h)$/.test(b)) return true;
  if (a === "độ" && /^[cf]$/.test(b)) return true;
  // Tên riêng sau danh từ chung: "Hiệu ứng | Mpemba" (tên riêng ASCII
  // viết hoa). Chunk caption luôn viết hoa đầu chunk nên từ Việt có dấu
  // viết hoa ("giả định | Cần nhớ") không phải tên riêng bị tách.
  if (["ứng", "định", "nguyên", "hiệu"].includes(a) &&
      /^[A-Z][a-z]+$/.test(rightWord.trim().replace(/[^\p{L}\p{N}-]+$/gu, ""))) return true;
  return loadLearnedRules().viCompoundPairs.includes(pair);
}

/** Move a Vietnamese compound's first word back across a cue boundary so the compound stays in one cue. */
export function repairVietnameseCueBoundaries(cues: Array<{ text: string }>): {
  repairs: string[];
  unresolved: string[];
} {
  const repairs: string[] = [];
  const splitAt = (i: number): { last: string; first: string; leftWords: string[]; rightWords: string[] } | null => {
    const leftWords = cues[i]!.text.trim().split(/\s+/).filter(Boolean);
    const rightWords = cues[i + 1]!.text.trim().split(/\s+/).filter(Boolean);
    if (leftWords.length === 0 || rightWords.length === 0) return null;
    const last = leftWords[leftWords.length - 1]!;
    const first = rightWords[0]!;
    if (!isSplitInsideViCompound(last, first)) return null;
    return { last, first, leftWords, rightWords };
  };

  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (let i = 0; i < cues.length - 1; i++) {
      const hit = splitAt(i);
      if (!hit || hit.leftWords.length < 2) continue;
      hit.leftWords.pop();
      cues[i]!.text = hit.leftWords.join(" ");
      cues[i + 1]!.text = `${hit.last} ${hit.rightWords.join(" ")}`;
      repairs.push(`cue ${i + 1}→${i + 2}: moved "${hit.last}" so "${hit.last} ${hit.first}" stays in one cue`);
      changed = true;
    }
    if (!changed) break;
  }

  const unresolved: string[] = [];
  for (let i = 0; i < cues.length - 1; i++) {
    const hit = splitAt(i);
    if (hit) unresolved.push(`${hit.last} | ${hit.first}`);
  }
  return { repairs, unresolved };
}

/** QA check: detect if adjacent subtitle cues split a Vietnamese compound word across boundary. */
export function auditVietnameseSubtitleCues(
  cues: ReadonlyArray<{ text: string }>
): { passed: boolean; splitPairs: string[] } {
  const splitPairs: string[] = [];
  for (let i = 0; i < cues.length - 1; i++) {
    const leftWords = cues[i]!.text.trim().split(/\s+/).filter(Boolean);
    const rightWords = cues[i + 1]!.text.trim().split(/\s+/).filter(Boolean);
    if (leftWords.length === 0 || rightWords.length === 0) continue;
    const last = leftWords[leftWords.length - 1]!;
    const first = rightWords[0]!;
    if (isSplitInsideViCompound(last, first)) {
      splitPairs.push(`${last} | ${first}`);
    }
  }
  return { passed: splitPairs.length === 0, splitPairs };
}

/**
 * Nhãn vai/beat storyboard (đồng bộ GENERIC_ROLE_LABELS của
 * designPlan — không import chéo m811 để tránh vòng phụ thuộc):
 * tiền tố vai trò đứng đầu caption đáy ("Cơ chế nhân quả: Không
 * khí", "Biến đổi tiếp theo:", "Điều kiện quyết định:") là caption
 * cụt vai trò, không phải mệnh đề trọn nghĩa (job Vacuum).
 */
const CAPTION_ROLE_LABELS = new Set([
  "co che nhan qua", "gioi han can nho", "hieu lam thuong gap",
  "bien doi tiep theo", "vi du cu the", "con so co nguon",
  "kiem chung lai", "truong hop nguoc", "ung dung thuc te",
  "dieu kien quyet dinh", "chuoi nhan qua", "moc so sanh",
  "dieu kien bien", "chuoi he qua", "bang chung bo sung",
  "ket luan tung phan", "co che", "gioi han", "ket luan", "vi du",
  "ung dung", "kiem chung", "hook", "payoff", "comment", "comment prompt",
  "than bai", "mo dau", "tong ket", "giai thich", "noi dung chinh",
  "khai niem chinh", "y chinh", "diem chinh",
  "ket qua", "dap an", "tom lai", "luu y", "diem can nho",
  "dieu can nho", "can nho", "buoc tiep theo", "phan tiep theo",
  "trong tam", "nguyen nhan", "he qua", "bai hoc", "dinh nghia",
  "cau hoi", "tra loi", "phan tich", "so sanh", "doi chieu",
  "minh hoa", "tong hop", "nhan xet", "danh gia",
]);

function isCaptionRoleLabel(text: string): boolean {
  return CAPTION_ROLE_LABELS.has(foldKey(String(text || "")));
}

/** Cue/chunk caption mang tiền tố vai trò storyboard cụt. */
export function hasCaptionRolePrefix(text: string): boolean {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (!t) return false;
  if (isCaptionRoleLabel(t)) return true;
  const m = t.match(/^(.{2,40}?)\s*(?::|：|\s+[—–-])\s*(.*)$/);
  return Boolean(m && isCaptionRoleLabel(m[1]!));
}

/**
 * Gỡ tiền tố vai trò khỏi chữ caption trước khi chunk downstream
 * (đồng bộ stripCaptionRolePrefixes của designPlan): đầu chuỗi và
 * sau biên câu/mệnh đề; đoạn chỉ gồm nhãn vai bị bỏ hẳn, còn lại
 * mệnh đề nội dung trọn nghĩa.
 */
export function stripCaptionRolePrefixes(text: string): string {
  let t = String(text || "").replace(/\s+/g, " ").trim();
  if (!t) return t;
  if (isCaptionRoleLabel(t)) return "";
  t = t.replace(/([.!?])\s+([^.!?:：]{2,40}?)\s*[:：]?\s*$/, (whole, punct, label) =>
    isCaptionRoleLabel(label) ? punct : whole);
  t = t.replace(
    /(^|[.!?;,]\s+)([^.!?;,:：]{2,40}?)\s*(?::|：|\s+[—–-])\s+/g,
    (whole, boundary, label) =>
      isCaptionRoleLabel(label) ? boundary : whole
  );
  t = t.trim();
  if (isCaptionRoleLabel(t)) return "";
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

/** Caption cue bắt đầu bằng mảnh câu viết thường / token cụt. */
export function auditCaptionCueFragments(
  cues: ReadonlyArray<{ text: string }>
): string[] {
  const out: string[] = [];
  cues.forEach((cue, i) => {
    const t = cue.text.trim();
    if (!t) return;
    if (/^[a-zàáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/.test(t)) {
      out.push(`cue[${i}] bắt đầu bằng mảnh câu viết thường: "${t}"`);
    }
    if (/\|/.test(t)) out.push(`cue[${i}] chứa ký tự phân đoạn "|": "${t}"`);
    if (/^[—\-–]/.test(t)) out.push(`cue[${i}] bắt đầu bằng dấu gạch mảnh cụt: "${t}"`);
    if (/^\d{1,2}[.)]\s/.test(t) || /^bước\s+\d{1,2}\s*[:.)]/i.test(t)) {
      out.push(`cue[${i}] còn tiền tố số thứ tự thừa: "${t}"`);
    }
    if (hasCaptionRolePrefix(t)) {
      out.push(`cue[${i}] caption đáy mang tiền tố vai trò cụt: "${t}"`);
    }
    const cueWords = t.split(/\s+/);
    if (isCaptionFragmentStarter(cueWords[0]!, cueWords[1] ?? "")) {
      out.push(`cue[${i}] bắt đầu bằng mảnh từ ghép: "${t}"`);
    }
    if (t.split(/\s+/).length === 1 && !/^\d/.test(t)) out.push(`cue[${i}] một từ cụt: "${t}"`);
    if (/^[A-Za-z]\s*=\s*[A-Za-z0-9][?.!,;:]?$/.test(t)) {
      out.push(`cue[${i}] công thức trần không mệnh đề: "${t}"`);
    }
    if (/^\d[\d.,]*\s+(thả|rơi|chạm|bay|đi|đến)/i.test(t)) {
      out.push(`cue[${i}] số trần mở đầu tách khỏi tên riêng: "${t}"`);
    }
    const foldedCue = t.toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
    if (/\sva\s/.test(foldedCue) && cueWords.length <= 6 &&
        !/[?.!]$/.test(t) &&
        !/\b(roi|cham|la|co|khong|duoc|bi|nho|tang|giam|doi|giu|can|hut|tha|bay|noi|chim|bang|hon|tiep|deu|len|gap|tru|xuong|vao|ra|di|den|ve)\b/.test(foldedCue)) {
      out.push(`cue[${i}] cụm danh từ trần không vị ngữ: "${t}"`);
    }
  });
  return out;
}

/**
 * Caption theo cụm nghĩa (Abigail 2026-12-15 tối, ca dơi): cụm đầy 4-7 từ
 * đọc được trọn ý, đổi nhịp thường xuyên, KHÔNG cắt giữa cụm ghép tiếng
 * Việt ("bổ sung", "hoạt động", "vật thể", "sinh học") và không để mảnh
 * 1-2 từ đứng riêng. Ưu tiên cắt ở dấu câu mệnh đề (, ; :) trong cửa sổ,
 * sau đó mới tới biên từ an toàn gần mục tiêu nhất. Timing chia theo tỉ lệ
 * số từ trong cue gốc — không bịa timing từng từ khi nguồn không có.
 */
/** Bỏ tiền tố số thứ tự thừa của script ("1. ...", "Bước 2: ...") khỏi caption. */
export function stripCaptionEnumerationPrefix(text: string): string {
  return String(text || "")
    .replace(/^\s*\d{1,2}[.)]\s+/, "")
    .replace(/([.!?]\s+)\d{1,2}[.)]\s+/g, "$1")
    .replace(/^\s*bước\s+\d{1,2}\s*[:.)]\s*/i, "")
    .replace(/([.!?]\s+)bước\s+\d{1,2}\s*[:.)]\s*/gi, "$1");
}

export function splitKaraokeCaptionChunks(text: string, maxWords = 7): string[] {
  // Gỡ tiền tố vai trò trước khi cắt: downstream re-chunk không được
  // sinh chunk vai trần ("Biến đổi tiếp theo:") từ objective/script.
  const clean = stripCaptionRolePrefixes(stripCaptionEnumerationPrefix(text))
    .replace(/\s+[—–-]\s+/g, ", ").replace(/^[—–-]\s*/, "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const ws = clean.split(" ");
  const cap = Math.max(4, maxWords);
  // Cue đã qua chunker plan (chunkCaption: cụm nghĩa <=8 từ, <=52 ký tự,
  // từ ghép đã bảo vệ) thì giữ nguyên biên — downstream re-chunk chỉ phá
  // cụm. Caller ép maxWords nhỏ hơn mặc định (karaoke 4 từ) vẫn được tôn
  // trọng và cắt tiếp theo cap đó.
  if (ws.length <= cap && clean.length <= 52) return [clean];
  if (maxWords >= 7 && ws.length <= 8 && clean.length <= 52 &&
      !isCaptionFragmentStarter(ws[0]!, ws[1] ?? "")) return [clean];
  const target = Math.min(6, cap);
  const chunks: string[] = [];
  let i = 0;
  while (i < ws.length) {
    const remaining = ws.length - i;
    if (remaining <= cap + 1 && ws.slice(i).join(" ").length <= 52) {
      // Phần còn lại vừa một cụm đầy (nới 1 từ) thay vì tách mảnh cuối.
      chunks.push(ws.slice(i).join(" "));
      break;
    }
    // Chọn biên cắt tốt nhất trong [4..cap]: điểm cao khi cắt sau dấu
    // mệnh đề, phạt nặng khi cắt giữa cụm ghép/từ treo/đầu nối.
    let bestTake = target;
    let bestScore = -Infinity;
    // A short remainder that is over the char limit must split balanced
    // (e.g. 3+4), never 6+1 leaving a one-word fragment cue.
    // minTake 3: biên 4 từ có thể cắt giữa số+đơn vị ("2,75 | lần") khi
    // phần còn lại ngắn; điểm phạt cụm ghép sẽ chỉ chọn 3 khi thật cần.
    const minTake = remaining > cap + 1 ? 3 : remaining >= 4 ? 2 : 1;
    const maxTake = remaining >= 4 ? Math.min(cap, remaining - 2) : remaining - 1;
    for (let take = minTake; take <= maxTake; take++) {
      const left = ws[i + take - 1]!;
      // Remaining words can be <= cap yet exceed the 52-char cue limit, so
      // take === remaining has no right-hand word: taking the rest is a
      // valid boundary, not a compound split.
      const right = ws[i + take];
      let score = -Math.abs(take - target);
      // Trần ký tự 2 dòng caption: cụm đầy nhưng không tràn khung.
      const chunkChars = ws.slice(i, i + take).join(" ").length;
      if (chunkChars > 48) score -= (chunkChars - 48) * 2;
      // 52 chars is the caption-cue hard limit: never keep an over-long
      // remainder as one chunk just to avoid a short final fragment.
      if (chunkChars > 52) score -= 1000;
      if (/[,;:]$/.test(left)) score += 3;
      if (/[.!?]$/.test(left)) score += 5;
      if (right && isSplitInsideViCompound(left, right)) score -= 100;
      // Chunk sau không mở đầu bằng mảnh từ ghép (ngột/kích/hóa/trời...).
      if (right && isCaptionFragmentStarter(right, ws[i + take + 1] ?? "")) score -= 100;
      if (DANGLING_VI_ENDINGS.has(left.toLowerCase().replace(/[,:;.!?]+$/, ""))) score -= 50;
      // Không tách tên riêng+số hiệu ("Apollo | 15 thả..."), loại từ+
      // danh từ ("một cây | búa"), "chữ m | tự triệt tiêu", công thức
      // khỏi vị ngữ ("F = m·g | tỷ lệ với..."), động từ treo cuối
      // chunk ("quán tính chống | gia tốc", "...thả | cùng lúc").
      const leftBare = left.replace(/[,:;.!?]+$/, "");
      const rightBare = (right ?? "").replace(/[,:;.!?]+$/, "");
      if (right && /^\d/.test(rightBare)) score -= 100;
      if (/^(cây|cái|chiếc|con|quả|tấm|chữ|cùng|chống|thả|hai)$/i.test(leftBare)) score -= 100;
      if (/^[A-Z][a-z]+$/.test(leftBare)) score -= 80;
      if (/^[A-Za-z]$/.test(leftBare)) score -= 80;
      if (/^[=·×+]$/.test(leftBare) || /^[A-Za-z][·×][A-Za-z]$/.test(rightBare)) score -= 100;
      if (/^(tỷ|tỉ)$/i.test(rightBare)) score -= 60;
      if (/^(vũ|sắt|đất|lúc|tiêu|quyển)$/i.test(rightBare)) score -= 100;
      if (right && /^(và|nhưng|mà|thì|nên|vì|rồi|là|để|khi|với)$/i.test(right.replace(/[,:;.!?]+$/, ""))) score -= 20;
      // Không để phần còn lại thành mảnh 1-3 từ.
      const rest = remaining - take;
      if (rest > 0 && rest < 4) score -= 60;
      if (score > bestScore) { bestScore = score; bestTake = take; }
    }
    // Biên vẫn vướng cụm ghép/mảnh từ (mọi lựa chọn đều xấu): nới qua cụm.
    let take = bestTake;
    while (ws.length - (i + take) > 2 &&
        (isSplitInsideViCompound(ws[i + take - 1]!, ws[i + take]!) ||
         isCaptionFragmentStarter(ws[i + take]!, ws[i + take + 1] ?? ""))) take += 1;
    chunks.push(ws.slice(i, i + take).join(" "));
    i += take;
  }
  // Sửa chunk bắt đầu mảnh từ còn sót (phần còn lại ngắn bị ép cắt): gộp
  // vào chunk trước thay vì để "Ngột..."/"Kích..." đứng riêng.
  const repaired: string[] = [];
  for (const chunk of chunks) {
    const chunkWords = chunk.split(/\s+/);
    if (repaired.length > 0 &&
        isCaptionFragmentStarter(chunkWords[0]!, chunkWords[1] ?? "")) {
      repaired[repaired.length - 1] =
        `${repaired[repaired.length - 1]} ${chunk.charAt(0).toLowerCase()}${chunk.slice(1)}`;
    } else {
      repaired.push(chunk);
    }
  }
  return repaired.map((c) => {
    const t = c.trim();
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
  }).filter((c) => Boolean(c) && !hasCaptionRolePrefix(c));
}

/**
 * Mở rộng cue caption sẵn có thành cụm karaoke, timing tỉ lệ theo từ.
 * Cue đã qua chunker plan (cụm nghĩa <=8 từ, <=52 ký tự — validator
 * designPlan chặn cue dài hơn) giữ nguyên biên + timing gốc: re-chunk
 * downstream là đường phá từ ghép plan đã bảo vệ. Chỉ cue dài hơn chuẩn
 * plan (script compose chưa chunk) mới bị cắt tiếp.
 */
export function expandCaptionCuesToKaraoke<T extends { startSec: number; endSec: number; text: string }>(
  cues: T[]
): T[] {
  const out: T[] = [];
  for (const rawCue of cues) {
    // Cue đáy mang tiền tố vai trò ("Điều kiện quyết định: Khối
    // lượng...") gỡ vai trò, giữ mệnh đề; cue chỉ gồm nhãn vai bị
    // bỏ hẳn thay vì hiện caption cụt cho người xem.
    const strippedText = stripCaptionRolePrefixes(rawCue.text);
    if (!strippedText) continue;
    const cue = strippedText === rawCue.text.trim()
      ? rawCue
      : { ...rawCue, text: strippedText };
    const cueWords = cue.text.trim().split(/\s+/).filter(Boolean);
    if (cueWords.length <= 8 && cue.text.trim().length <= 52 &&
        !isCaptionFragmentStarter(cueWords[0] ?? "", cueWords[1] ?? "")) {
      out.push(cue);
      continue;
    }
    const chunks = splitKaraokeCaptionChunks(cue.text);
    if (chunks.length <= 1) {
      out.push(cue);
      continue;
    }
    const totalWords = chunks.reduce((n, c) => n + c.split(/\s+/).length, 0);
    const span = Math.max(0.1, cue.endSec - cue.startSec);
    let cursor = cue.startSec;
    chunks.forEach((chunk, idx) => {
      const wordsInChunk = chunk.split(/\s+/).length;
      const end = idx === chunks.length - 1
        ? cue.endSec
        : Number((cursor + (span * wordsInChunk) / Math.max(1, totalWords)).toFixed(3));
      out.push({ ...cue, startSec: Number(cursor.toFixed(3)), endSec: end, text: chunk });
      cursor = end;
    });
  }
  return out;
}

export function splitViralVietnameseCues(
  script: string,
  totalDurSec: number,
  maxCharsPerCue = 68
): Array<{ text: string; startSec: number; endSec: number }> {
  const clean = stripCaptionRolePrefixes(stripCaptionEnumerationPrefix(script))
    .replace(/\s+/g, " ").trim();
  if (!clean) return [];

  // 1. Split first on strong sentence / dramatic pause boundaries (. ! ? —)
  const rawClauses = clean
    .split(/(?<=[.!?])\s+|\s+—\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const splitClauseToFit = (clause: string): string[] => {
    const trimmed = clause.trim();
    if (!trimmed) return [];
    if (trimmed.length <= maxCharsPerCue) return [trimmed];

    // Try splitting on comma / colon / semicolon first if balanced
    const subParts = trimmed.split(/(?<=[,:;])\s+/).map((s) => s.trim()).filter(Boolean);
    if (subParts.length > 1 && subParts.every((p) => p.length >= 14)) {
      return subParts.flatMap((p) => (p.length <= maxCharsPerCue ? [p] : splitClauseToFit(p)));
    }

    // Otherwise split cleanly near midpoint avoiding dangling Vietnamese conjunctions & compound splits
    const words = trimmed.split(" ");
    if (words.length <= 2) return [trimmed];
    let splitIdx = Math.ceil(words.length / 2);
    while (
      splitIdx > 2 &&
      (DANGLING_VI_ENDINGS.has(words[splitIdx - 1]!.toLowerCase().replace(/[,:;.!?]+$/, "")) ||
        /^[&/+—–-]$/.test(words[splitIdx]!) ||
        isSplitInsideViCompound(words[splitIdx - 1]!, words[splitIdx]!))
    ) {
      splitIdx--;
    }
    const left = words.slice(0, splitIdx).join(" ").trim();
    const right = words.slice(splitIdx).join(" ").trim();
    const out: string[] = [];
    if (left) out.push(...(left.length <= maxCharsPerCue ? [left] : splitClauseToFit(left)));
    if (right) out.push(...(right.length <= maxCharsPerCue ? [right] : splitClauseToFit(right)));
    return out;
  };

  const chunks: string[] = [];
  for (const clause of rawClauses) {
    chunks.push(...splitClauseToFit(clause));
  }

  // Merge tiny trailing fragments (< 16 chars) back into previous cue,
  // NEVER merging across a completed sentence boundary (! . ?) and NEVER exceeding maxCharsPerCue
  const merged: string[] = [];
  for (const ch of chunks) {
    const prev = merged.length > 0 ? merged[merged.length - 1]! : "";
    const prevEndsSentence = /[.!?]$/.test(prev);
    // Cue một từ kiểu "SAI!" là nhịp nhấn có chủ ý nhưng đứng một mình bị
    // audit chặn là mảnh cụt: gộp vào cue trước (kể cả sau dấu ?) khi còn chỗ.
    const oneWord = ch.split(/\s+/).length === 1;
    if (merged.length > 0 && (oneWord || !prevEndsSentence) && ch.length < 16 && prev.length + ch.length + 1 <= maxCharsPerCue) {
      merged[merged.length - 1] = `${prev} ${ch}`;
    } else {
      merged.push(ch);
    }
  }

  // Mảnh nối câu viết thường ("— không phải màu ống nghiệm.",
  // "ánh xanh tán ra...") không được đứng riêng thành caption cụt đầu câu:
  // gộp lại vào cue trước khi vẫn trong giới hạn độ dài caption; nếu gộp
  // sẽ vượt maxCharsPerCue thì viết hoa mảnh đó thành câu caption độc lập
  // (giữ hợp đồng cue <= maxCharsPerCue mà renderer/QA dựa vào).
  const rejoined: string[] = [];
  for (const ch of merged) {
    const startsLower = /^[a-zàáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/.test(ch.trim());
    const prev = rejoined[rejoined.length - 1];
    const combined = prev ? `${prev.replace(/[,;:]+$/, "")} — ${ch.trim()}` : "";
    if (startsLower && prev && !/[.!?]$/.test(prev.trim()) && combined.length <= maxCharsPerCue) {
      rejoined[rejoined.length - 1] = combined;
    } else if (startsLower) {
      // Sau dấu chấm câu, là cue đầu tiên, hoặc gộp sẽ quá dài: viết hoa
      // để không hiện như mảnh vụn viết thường đầu câu.
      rejoined.push(ch.trim().charAt(0).toUpperCase() + ch.trim().slice(1));
    } else {
      rejoined.push(ch);
    }
  }

  // Strip dangling clause-break punctuation (, ; :) from end and stray leading connectors (& /) from visual caption cards
  const polished = rejoined
    .map((c) => stripCaptionRolePrefixes(c.replace(/^[\s&/]+|[,;:]+$/g, "").trim()))
    .filter((c) => Boolean(c) && !hasCaptionRolePrefix(c));

  const weights = polished.map((c) => Math.max(8, c.length));
  const totalW = weights.reduce((a, b) => a + b, 0);
  const minShare = Math.min(1.1, totalDurSec / Math.max(1, polished.length));
  let cursor = 0;
  return polished.map((text, idx) => {
    const startSec = Number(cursor.toFixed(3));
    const endSec =
      idx === polished.length - 1
        ? Number(totalDurSec.toFixed(3))
        : Number(
            Math.min(
              totalDurSec - (polished.length - 1 - idx) * minShare,
              cursor + Math.max(minShare, (weights[idx]! / totalW) * totalDurSec)
            ).toFixed(3)
          );
    cursor = endSec;
    return { text, startSec, endSec };
  });
}

function extractSceneKey(sceneId: string): string | null {
  const m = /-sc-\d+-(.+)$/.exec(sceneId);
  return m ? m[1]! : null;
}

export interface LocalizedSceneContent {
  title: string;
  purpose: string;
  subtitleCues: M87SubtitleCueRecord[];
}

/**
 * Beat curated tiến triển theo tổng số cảnh (Abigail 2026-12-15, ca dơi):
 * 15 cảnh từ 3 beat curated phải đi 1→2→3 theo đoạn (5 cảnh/beat, mỗi
 * cảnh một sub-beat), TUYỆT ĐỐI không `sceneIndex % 3` quay vòng
 * 1→2→3→1→2→3 năm lần như video lỗi.
 */
export function curatedBeatForScene(
  sceneIndex: number,
  totalScenes: number,
  beatCount: number
): { beat: number; subBeat: number; subBeatCount: number } {
  const beats = Math.max(1, beatCount);
  const total = Math.max(1, totalScenes);
  const idx = Math.max(0, Math.min(total - 1, sceneIndex));
  const beat = Math.min(beats - 1, Math.floor((idx * beats) / total));
  const beatStart = Math.ceil((beat * total) / beats);
  const beatEnd = Math.ceil(((beat + 1) * total) / beats);
  return {
    beat,
    subBeat: Math.max(0, idx - beatStart),
    subBeatCount: Math.max(1, beatEnd - beatStart),
  };
}

/** Chia script curated thành mệnh đề để rải cho các sub-beat trong beat. */
export function splitScriptClauses(script: string): string[] {
  const parts = String(script || "")
    .split(/(?<=[.!?])\s+|\s+—\s+|(?<=[;:])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const part of parts) {
    if (part.split(/\s+/).length <= 14) { out.push(part); continue; }
    // Mệnh đề dài: tách ở dấu phẩy thành hai nửa cân bằng.
    const words = part.split(/\s+/);
    let splitAt = -1;
    for (let i = 5; i < words.length - 4; i++) {
      if (/,$/.test(words[i]!)) { splitAt = i + 1; break; }
    }
    if (splitAt > 0) {
      out.push(words.slice(0, splitAt).join(" "), words.slice(splitAt).join(" "));
    } else {
      out.push(part);
    }
  }
  return out.length ? out : [String(script || "").trim()].filter(Boolean);
}

/**
 * Script cho một sub-beat: mỗi cảnh trong beat nhận mệnh đề riêng; cảnh
 * cuối beat nhận phần kết. Không cảnh nào lặp nguyên script của cảnh khác.
 */
export function curatedSubBeatScript(
  script: string,
  subBeat: number,
  subBeatCount: number,
  focusCard?: string
): string {
  const clauses = splitScriptClauses(script);
  if (subBeatCount <= 1 || clauses.length <= 1) {
    return subBeat === 0 || !focusCard ? script : `${focusCard}. ${clauses[clauses.length - 1]}`;
  }
  if (clauses.length >= subBeatCount) {
    const start = Math.floor((subBeat * clauses.length) / subBeatCount);
    const end = Math.max(start + 1, Math.floor(((subBeat + 1) * clauses.length) / subBeatCount));
    return clauses.slice(start, end).join(" ");
  }
  // Ít mệnh đề hơn số cảnh: cảnh đầu mở beat, các cảnh sau đào sâu bằng
  // card trọng tâm riêng + mệnh đề chốt, không phát lại nguyên văn.
  if (subBeat === 0) return clauses.join(" ");
  // Tổ hợp card trọng tâm x mệnh đề xoay vòng: mỗi sub-beat một script
  // riêng, không hai cảnh nào phát lại cùng một đoạn.
  const clause = clauses[subBeat % clauses.length]!;
  return focusCard ? `${focusCard}. ${clause}` : clause;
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

  // Probe ONLY the topic & title — never experience.domain — so e.g. Gravitational Lensing (astronomy)
  // never gets hijacked by Solar System/Kepler scripts, and Catalyst/Battery (chemistry) never gets Bohr/pH scripts.
  const topicProbe = `${experience.topic} ${experience.title}`.toLowerCase();
  const totalScenes = experience.scenes?.length ?? 3;
  const domainFallbackKey =
    /\brsa\b|public\s*key|asymmetric\s*encrypt|mã hóa khóa công khai|ma hoa khoa cong khai/.test(topicProbe)
      ? (["rsa_trapdoor_primes", "rsa_public_private_keys", "rsa_modular_https"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
      : /chaos\s*theory|butterfly\s*effect|lorenz|hỗn loạn|hon loan|cánh bướm|canh buom/.test(topicProbe)
        ? (["chaos_butterfly_sensitivity", "chaos_lorenz_attractor", "chaos_lyapunov_horizon"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
        : /game\s*theory|prisoner'?s?\s*dilemma|nash\s*equilibrium|lý thuyết trò chơi|ly thuyet tro choi|tù nhân/.test(topicProbe)
      ? (["gt_payoff_matrix", "gt_nash_equilibrium", "gt_tit_for_tat"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
      : /double\s*slit|two\s*slit|hai khe|khe kép|khe kep/.test(topicProbe)
        ? (["ds_wave_fringes", "ds_single_electron", "ds_observer_collapse"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
        : /transformer|self-?attention|neural\s*attention|chú ý|chu y/.test(topicProbe)
          ? (["tf_qkv_tokens", "tf_scaled_attention", "tf_multihead_llm"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
          : /fibonacci|golden\s*ratio|tỷ lệ vàng|ty le vang/.test(topicProbe)
      ? (["fib_sequence_growth", "fib_golden_ratio_phi", "fib_nature_spiral"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
      : /action\s*potential|neuron\s*action|xung\s*thần\s*kinh|điện\s*thế\s*hoạt\s*động/.test(topicProbe)
        ? (["action_potential_resting", "action_potential_depolarization", "action_potential_myelin"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
      : /crispr|cas9|gene\s*edit|chỉnh sửa gen|chinh sua gen/.test(topicProbe)
        ? (["crispr_guide_rna", "crispr_cas9_cut", "crispr_dna_repair"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
        : /entanglement|vướng víu lượng tử|vuong viu luong tu|bell'?s?\s*inequality/.test(topicProbe)
          ? (["qe_spooky_pair", "qe_bell_inequality", "qe_no_ftl_limit"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
          : /bayes|bayesian|xác suất có điều kiện|định lý bayes/.test(topicProbe)
      ? (["bayes_prior_trap", "bayes_formula_update", "bayes_real_world"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
      : /black\s*hole|event\s*horizon|schwarzschild|hố đen|chân trời sự kiện/.test(topicProbe)
        ? (["bh_schwarzschild_radius", "bh_time_dilation", "bh_spaghettification"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
        : /pagerank|page\s*rank|xếp hạng trang/.test(topicProbe)
          ? (["pr_link_votes", "pr_damping_surfer", "pr_power_iteration"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
          : /\bdna\b|adn|double helix|nhân đôi dna/.test(topicProbe)
            ? (["dna_helix_pairing", "dna_strand_separation", "dna_interactive_translation"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
            : /dijkstra/.test(topicProbe)
              ? (["dijkstra_graph_init", "dijkstra_greedy_relax", "dijkstra_optimal_limit"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
              : /fourier/.test(topicProbe)
                ? (["fourier_signal_mix", "fourier_spectrum_split", "fourier_fft_world"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
                : /ideal\s*gas|pv\s*=\s*nrt|khí lý tưởng/.test(topicProbe)
                  ? (["idealgas_pv_nrt", "idealgas_boyle_charles", "idealgas_real_limits"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
                  : /pendulum|con lắc/.test(topicProbe)
                    ? (["pendulum_period_formula", "pendulum_energy_swap", "pendulum_small_angle"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
                    : /photosynthesis|quang hợp/.test(topicProbe)
                      ? (["photo_light_capture", "photo_calvin_cycle", "photo_equation_summary"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
                      : /genetic\s*algorithm|di truyền/.test(topicProbe)
                        ? (["genalg_population", "genalg_crossover_mutation", "genalg_convergence"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
                        : /newton|cơ học newton/.test(topicProbe)
                          ? (["newton_first_law", "newton_second_law", "newton_third_law"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
                          : isChemistryOrbitalTopic(topicProbe)
                            ? (["chem_atomic_orbitals", "chem_molecular_bonding", "chem_orbital_hybridization"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
                            : /atomic\s*structure|bohr|acid[- ]?base|\bph\s*(?:scale|=|level)|thang\s*ph|cấu trúc nguyên tử|nguyên tử bohr/.test(topicProbe)
                              ? (["chem_bohr_atom", "chem_ph_scale", "chem_water_reaction"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
                              : !isChemistryOrbitalTopic(topicProbe) && /solar\s*system|kepler|planetary\s*orbit|hệ\s*mặt\s*trời|quỹ\s*đạo\s*hành\s*tinh/.test(topicProbe)
                                ? (["astro_solar_orbits", "astro_kepler_second", "astro_escape_velocity"][curatedBeatForScene(sceneIndex, totalScenes, 3).beat] ?? null)
                                : null;
  // Vacuum-fall: cue của plan đã neo đúng scene (kết quả chạm đất
  // trước, giải thích a = g sau); script curated 3 beat rải theo đoạn
  // cảnh làm công thức/Apollo lộ trước kết quả và caption vỡ mảnh
  // ("15 thả cùng lúc một cây") — giữ nguyên cue plan khi đã có.
  const isVacuumTopic = /vacuum\s*fall|feather\s*(?:and|vs)\s*(?:hammer|iron)|bi\s*s[aắ]t.*l[oô]ng\s*v[uũ]|ch[aâ]n\s*kh[oô]ng.*l[oô]ng\s*v[uũ]/i
    .test(`${experience.topic} ${experience.title}`);
  if (isVacuumTopic && scene.subtitleCues.length > 0 &&
      scene.subtitleCues.some((c) => /[àáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(c.text))) {
    return {
      title: scene.title || title,
      purpose: scene.purpose || purpose,
      subtitleCues: scene.subtitleCues,
    };
  }
  const curatedByKey = findCuratedStemSceneByKey(key ?? undefined);
  const exactTplKey = key && SCENE_TEMPLATES_VI_BY_KEY[key] ? key : null;
  const curatedByTopic = !exactTplKey && !curatedByKey ? findCuratedStemSpec(experience.topic) : null;
  const resolvedTplKey = exactTplKey ?? (curatedByKey || curatedByTopic ? null : domainFallbackKey);

  if (resolvedTplKey && SCENE_TEMPLATES_VI_BY_KEY[resolvedTplKey]) {
    const tpl = SCENE_TEMPLATES_VI_BY_KEY[resolvedTplKey]!;
    title = tpl.title;
    purpose = tpl.purpose;
    localizedScript = tpl.script;
  } else if (curatedByKey) {
    title = curatedByKey.scene.title;
    purpose = curatedByKey.scene.purpose;
    localizedScript = curatedByKey.scene.script;
  } else if (curatedByTopic) {
    // Beat tiến triển 1->2->3 theo đoạn cảnh + sub-beat riêng từng cảnh:
    // không quay vòng 3 beat năm lần ở video 15 cảnh (ca dơi 2026-12-15).
    const { beat, subBeat, subBeatCount } = curatedBeatForScene(
      sceneIndex, totalScenes, curatedByTopic.scenes.length
    );
    const scSpec = curatedByTopic.scenes[beat]!;
    // Sub-beat vượt số card: trọng tâm lấy từ mệnh đề script của chính
    // beat, không quay lại card đầu trong cùng đoạn.
    const focusCard = subBeat < scSpec.cards.length
      ? scSpec.cards[subBeat]
      : splitScriptClauses(scSpec.script)[subBeat % Math.max(1, splitScriptClauses(scSpec.script).length)]
          ?.split(/\s+/).slice(0, 7).join(" ").replace(/[.!?;:]$/, "");
    title = subBeatCount > 1 && focusCard
      ? `${scSpec.title.replace(/^\d+\.\s*/, "")} — ${focusCard}`
      : scSpec.title;
    purpose = focusCard ?? scSpec.purpose;
    localizedScript = curatedSubBeatScript(scSpec.script, subBeat, subBeatCount, focusCard);
  } else if (key === "gen_concept_intro" || /^1\.\s*Core Concepts of/i.test(scene.title)) {
    title = `1. Khái niệm cốt lõi: ${shortTopic}`;
    purpose = `Giới thiệu cơ chế nền tảng của ${shortTopic} gắn với mô hình tính toán thực.`;
    localizedScript = `Khám phá ${shortTopic} qua mô hình tính toán trực quan. Mọi thông số và đồ thị đều phản ánh đúng công thức khoa học thực tế.`;
  } else if (key === "gen_interactive_lab" || /^2\.\s*Live Parameter Exploration/i.test(scene.title)) {
    title = `2. Khảo sát tham số trực tiếp`;
    purpose = `Thay đổi tham số đầu vào và quan sát kết quả tính toán cập nhật tức thì.`;
    localizedScript = `Điều chỉnh các tham số của ${shortTopic} để kiểm chứng giả thuyết. Hệ thống tự động tính lại toàn bộ trạng thái và hiển thị kết quả ngay lập tức.`;
  } else if (key === "gen_synthesis_applications" || /^3\.\s*Key Takeaway & Applications/i.test(scene.title)) {
    title = `3. Tổng kết & Ứng dụng thực tế`;
    purpose = `Tổng hợp bản chất cốt lõi và các ứng dụng thực tiễn của ${shortTopic}.`;
    localizedScript = `Kết nối nguyên lý nền tảng của ${shortTopic} với các hệ thống trong thực tế và kiểm chứng cách thay đổi giả định làm biến đổi kết quả.`;
  } else {
    // Best-effort cleanup of common English step prefixes when custom scenes are provided
    title = title.replace(/^Step\s+(\d+)/i, "Bước $1");
  }

  let subtitleCues = scene.subtitleCues;
  if (localizedScript) {
    const safeDur = Math.max(1.5, Number(scene.durationSec) || 6);
    const rawCues = splitViralVietnameseCues(localizedScript, safeDur, 68);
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
  avalanchebitschanged: "BIT ĐỔI (TUYẾT LỞ)",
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
  opensetcount: "TẬP MỞ",
  closedsetcount: "TẬP ĐÓNG",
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
  integralarea: "DIỆN TÍCH",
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
  rateconstantuncatalyzed: "TỐC ĐỘ KHÔNG XÚC TÁC",
  rateconstantcatalyzed: "TỐC ĐỘ CÓ XÚC TÁC",
  speedupfactor: "HỆ SỐ TĂNG TỐC",
  halflifecatalyzeds: "BÁN RÃ CÓ XÚC TÁC (s)",
  halflifeuncatalyzeds: "BÁN RÃ KHÔNG XÚC TÁC (s)",
  activationenergykj: "NĂNG LƯỢNG HOẠT HÓA (kJ)",
  qubits: "SỐ QUBIT",
  eigenvalue: "TRỊ RIÊNG (λ)",
  eigenvector: "VECTƠ RIÊNG",
  determinant: "ĐỊNH THỨC det(A)",
  frequency: "TẦN SỐ (Hz)",
  wavelength: "BƯỚC SÓNG (λ)",
  entropy: "ENTROPY",
  states: "TRẠNG THÁI",
  platevelocity: "TỐC ĐỘ MẢNG (cm/năm)",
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
  converged: "HỘI TỤ",
  diverged: "PHÂN KỲ",
  stable: "ỔN ĐỊNH",
  unstable: "KHÔNG ỔN ĐỊNH",
  pass: "ĐẠT",
  fail: "KHÔNG ĐẠT",
  valid: "HỢP LỆ",
  invalid: "KHÔNG HỢP LỆ",
  quantum: "LƯỢNG TỬ",
  classical: "CỔ ĐIỂN",
  subduction: "HÚT CHÌM",
  convergent: "HỘI TỤ",
  divergent: "PHÂN KỲ",
  transform: "TRƯỢT NGANG",
};

export function localizeMetricLabel(rawKey: string, locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE): string {
  const clean = rawKey.replace(/_/g, " ").trim();
  if (locale !== "vi") return clean.toUpperCase();
  const compact = clean.toLowerCase().replace(/[^a-z0-9]/g, "");
  return METRIC_KEY_LABELS_VI[compact] ?? clean.toUpperCase();
}

export function localizeMetricValue(rawVal: string, locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE): string {
  const trimmed = rawVal.trim();
  if (/^-?\d+\.\d{3,}$/.test(trimmed)) {
    const rounded = Number(trimmed).toFixed(2).replace(/\.?0+$/, "");
    return rounded;
  }
  if (locale !== "vi") return rawVal;
  const key = trimmed.toLowerCase();
  return METRIC_VALUE_LABELS_VI[key] ?? rawVal;
}
