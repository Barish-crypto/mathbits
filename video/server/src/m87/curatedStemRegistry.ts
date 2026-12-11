/**
 * Data-driven Curated STEM Knowledge Registry (single source of truth for Wave 48-49 topics).
 *
 * Consumed by:
 *   - m87/templatesAndPlanner.ts (builds 3-scene experience plans instead of generic 2-scene boilerplate)
 *   - m89/videoLocalization.ts (supplies localized Vietnamese titles, purposes, and narration scripts)
 *   - m89/viralMotionBridge.ts (supplies real 3-step concept cards, quantitative statPills, and KEY formula)
 */

export interface CuratedStemSceneSpec {
  title: string;
  purpose: string;
  script: string;
  cards: [string, string, string];
}

export type CuratedDiagramType =
  | "tree_nodes"
  | "trie_prefix"
  | "merkle_hash"
  | "ring_hash"
  | "lagrange_orbits"
  | "unit_circle"
  | "einstein_lens"
  | "bell_curve"
  | "activation_curve"
  | "loss_valley"
  | "wave_pulse"
  | "doppler_rings"
  | "light_clock"
  | "meissner_levitation"
  | "cmb_skymap"
  | "clusters"
  | "diffusion_denoise"
  | "q_gridworld"
  | "mandelbrot_set"
  | "crypto_exchange"
  | "elliptic_curve"
  | "zkp_cave"
  | "three_doors"
  | "dart_circle"
  | "grid_kernel"
  | "dp_table"
  | "bloom_bits"
  | "molecular_rotor"
  | "hydrogen_lattice"
  | "ribosome_mrna"
  | "epigenetic_switch"
  | "battery_cell"
  | "electrolysis_cell"
  | "nuclear_fusion"
  | "airflow_foil"
  | "pulsar_beam"
  | "concept_map";

/**
 * Truthful generic archetype for topics WITHOUT a curated spec.
 * Nodes are labelled only with the scene's own concept cards (content the pipeline
 * already produced), never with invented numbers or unrelated examples.
 */
export const GENERIC_DIAGRAM_TYPE: CuratedDiagramType = "concept_map";

export type CuratedContentFormat =
  | "explainer"
  | "myth_vs_fact"
  | "surprising_number"
  | "quiz_reveal";

export interface CuratedStemTopicSpec {
  id: string;
  match: RegExp;
  domain: "algorithms" | "mathematics" | "physics" | "ai" | "biology" | "chemistry" | "astronomy" | "cryptography";
  contentFormat?: CuratedContentFormat;
  /** Short 2-line mobile-safe viral hook overlay (each line <= 34 chars) for the first 2 seconds. */
  viralHookLines?: [string, string];
  /** Opening hook narration spoken/read within <= 2 seconds. */
  hookNarration?: string;
  diagramType?: CuratedDiagramType;
  keyFormula: string;
  statPills: [[string, string], [string, string], [string, string]];
  scenes: [CuratedStemSceneSpec, CuratedStemSceneSpec, CuratedStemSceneSpec];
}

const DIAGRAM_TYPE_BY_ID: Record<string, CuratedDiagramType> = {
  huffman_coding: "tree_nodes",
  bloom_filter: "bloom_bits",
  trie_autocomplete: "trie_prefix",
  knapsack_dp: "dp_table",
  merkle_tree: "merkle_hash",
  consistent_hashing: "ring_hash",
  euler_identity: "unit_circle",
  lagrange_points: "lagrange_orbits",
  gravitational_lensing: "einstein_lens",
  central_limit_theorem: "bell_curve",
  catalyst_activation: "activation_curve",
  monte_carlo_pi: "dart_circle",
  gradient_descent: "loss_valley",
  doppler_effect: "doppler_rings",
  special_relativity: "light_clock",
  superconductivity: "meissner_levitation",
  cosmic_microwave_background: "cmb_skymap",
  kmeans_clustering: "clusters",
  diffusion_models: "diffusion_denoise",
  q_learning: "q_gridworld",
  cnn_convolution: "grid_kernel",
  mandelbrot_fractal: "mandelbrot_set",
  diffie_hellman: "crypto_exchange",
  zero_knowledge_proof: "zkp_cave",
  elliptic_curve_crypto: "elliptic_curve",
  monty_hall: "three_doors",
  atp_synthase: "molecular_rotor",
  mrna_vaccine: "ribosome_mrna",
  epigenetics: "epigenetic_switch",
  solid_state_battery: "battery_cell",
  hydrogen_bonding: "hydrogen_lattice",
  electrolysis_water: "electrolysis_cell",
  nuclear_fusion: "nuclear_fusion",
  bernoulli_principle: "airflow_foil",
  neutron_star_pulsar: "pulsar_beam",
  iss_microgravity_myth: "concept_map",
};

export function resolveCuratedDiagramType(spec: CuratedStemTopicSpec | null): CuratedDiagramType {
  // Only the Huffman spec may draw the Huffman tree. Everything else without a dedicated
  // archetype gets the generic concept map (previously it silently drew a fixed Huffman
  // tree with invented "A:45%" data on ~half of all autonomous topics).
  if (!spec) return GENERIC_DIAGRAM_TYPE;
  return spec.diagramType ?? DIAGRAM_TYPE_BY_ID[spec.id] ?? GENERIC_DIAGRAM_TYPE;
}

const CURATED_TITLE_VI_BY_ID: Record<string, string> = {
  huffman_coding: "Mã hóa Nén Dữ liệu Huffman",
  bloom_filter: "Bộ lọc Xác suất Bloom Filter",
  trie_autocomplete: "Cây Tiền tố Trie & Gợi ý Tự động",
  knapsack_dp: "Bài toán Cái túi & Quy hoạch động",
  consistent_hashing: "Băm Nhất quán Consistent Hashing",
  euler_identity: "Đồng nhất thức Euler e^(iπ) + 1 = 0",
  central_limit_theorem: "Định lý Giới hạn Trung tâm",
  monte_carlo_pi: "Mô phỏng Monte Carlo ước lượng số Pi",
  mandelbrot_fractal: "Tập hợp Fractal Mandelbrot",
  monty_hall: "Nghịch lý Xác suất Monty Hall",
  doppler_effect: "Hiệu ứng Doppler Sóng & Ánh sáng",
  bernoulli_principle: "Nguyên lý Bernoulli & Lực nâng Cánh",
  special_relativity: "Thuyết Tương đối Hẹp Einstein",
  superconductivity: "Hiện tượng Siêu dẫn & Hiệu ứng Meissner",
  nuclear_fusion: "Phản ứng Nhiệt hạch Hợp nhân",
  kmeans_clustering: "Thuật toán Phân cụm K-Means",
  gradient_descent: "Tối ưu hóa Gradient Descent",
  cnn_convolution: "Mạng Nơ-ron Tích chập CNN",
  diffusion_models: "Mô hình Khuếch tán AI Diffusion",
  q_learning: "Học Tăng cường Q-Learning",
  atp_synthase: "Động cơ Sinh học ATP Synthase",
  mrna_vaccine: "Cơ chế Vắc-xin mRNA",
  epigenetics: "Di truyền học Biểu sinh Epigenetics",
  catalyst_activation: "Chất Xúc tác & Năng lượng Hoạt hóa",
  solid_state_battery: "Pin Thể rắn Solid-State Battery",
  hydrogen_bonding: "Liên kết Hydro & Tính chất của Nước",
  electrolysis_water: "Điện phân Nước tạo Hydro Xanh",
  gravitational_lensing: "Thấu kính Hấp dẫn & Không-Thời gian",
  neutron_star_pulsar: "Sao Neutron & Xung Pulsar",
  cosmic_microwave_background: "Bức xạ Phông Vi sóng Vũ trụ CMB",
  lagrange_points: "Điểm Cân bằng Hấp dẫn Lagrange",
  diffie_hellman: "Trao đổi Khóa Diffie-Hellman",
  zero_knowledge_proof: "Chứng minh Không Tiết lộ ZKP",
  merkle_tree: "Cây Băm Merkle Tree & Blockchain",
  elliptic_curve_crypto: "Mật mã Đường cong Elliptic ECC",
  iss_microgravity_myth: "Lầm tưởng: ISS Không Có Trọng Lực?",
};

export function resolveCuratedVietnameseTitle(spec: CuratedStemTopicSpec | null): string | null {
  if (!spec) return null;
  return CURATED_TITLE_VI_BY_ID[spec.id] ?? null;
}

const CURATED_DIAGRAM_LABELS_BY_ID: Record<string, [string, string]> = {
  huffman_coding: ["Gốc cây tần suất", "Mã bit ngắn nhất"],
  bloom_filter: ["k hàm băm song song", "Mảng bit O(1)"],
  trie_autocomplete: ["Gốc tiền tố (Root)", "Nhánh ký tự chung"],
  knapsack_dp: ["Bảng quy hoạch động", "Giá trị tối ưu"],
  merkle_tree: ["Merkle Root (1 hash)", "Khối giao dịch lá"],
  consistent_hashing: ["Vòng băm 0..2^32", "Phân tải đều Node"],
  euler_identity: ["Vòng tròn đơn vị", "e^(iπ) = -1"],
  lagrange_points: ["Mặt Trời + Trái Đất", "Điểm cân bằng L1-L5"],
  gravitational_lensing: ["Thiên hà khối lượng M", "Vòng Einstein θ_E"],
  central_limit_theorem: ["Tổng nhiều mẫu độc lập", "Phân phối chuẩn N(μ, σ²)"],
  catalyst_activation: ["Đỏ: Ea cao | Xanh: Ea thấp", "Tốc độ tăng triệu lần"],
  monte_carlo_pi: ["Phân bố điểm ngẫu nhiên", "π ≈ 4 · N_trong / N"],
  gradient_descent: ["Đường cong hàm Loss L(θ)", "Hội tụ đáy cực tiểu"],
  doppler_effect: ["Trước: Sóng nén (f cao)", "Sau: Sóng giãn (f thấp)"],
  special_relativity: ["Tốc độ ánh sáng c bất biến", "Thời gian giãn γ(v)"],
  superconductivity: ["T < Tc: Điện trở R = 0 Ω", "Hiệu ứng Meissner (B = 0)"],
  cosmic_microwave_background: ["Sóng vi ba 2.725 K", "Dư âm Big Bang 13.8 tỷ năm"],
  kmeans_clustering: ["Tâm cụm Centroid", "Cập nhật gom cụm gần nhất"],
  diffusion_models: ["Nhiễu Gaussian ngẫu nhiên", "Khử nhiễu tạo ảnh sắc nét"],
  q_learning: ["Tác tử khám phá trạng thái", "Tối ưu thưởng Q(s,a)"],
  cnn_convolution: ["Bộ lọc Kernel 3×3 trượt", "Trích xuất đặc trưng ảnh"],
  mandelbrot_fractal: ["Mặt phẳng phức z² + c", "Tự đồng dạng vô hạn"],
  diffie_hellman: ["Alice (a) <-> Bob (b)", "Khóa chung g^(ab) mod p"],
  zero_knowledge_proof: ["Người chứng minh <-> Kiểm định", "Xác thực không lộ bí mật"],
  elliptic_curve_crypto: ["Đường cong y² = x³ + ax + b", "Khóa 256-bit siêu gọn"],
  monty_hall: ["3 cửa: 1 xe, 2 dê", "Đổi cửa: 2/3 (66.7%)"],
  atp_synthase: ["Dòng proton H+ quay rotor", "Tổng hợp ~100 ATP/giây"],
  mrna_vaccine: ["mRNA -> Ribosome dịch mã", "Tạo kháng thể miễn dịch"],
  epigenetics: ["Chuỗi DNA giữ nguyên", "Công tắc Methyl / Acetyl"],
  solid_state_battery: ["Điện phân rắn gốm/sulfide", "Chặn nhánh cây Dendrite"],
  hydrogen_bonding: ["Liên kết Hydro O-H...O", "Mạng tinh thể băng rỗng"],
  electrolysis_water: ["2H₂O + Điện năng", "Cathode H₂ | Anode O₂"],
  nuclear_fusion: ["Deuterium + Tritium", "Heli-4 + 17.6 MeV"],
  bernoulli_principle: ["Mặt trên: v nhanh -> P thấp", "Chênh áp tạo Lực nâng"],
  neutron_star_pulsar: ["Sao Neutron quay cực nhanh", "Chùm bức xạ Pulsar"],
  iss_microgravity_myth: ["Độ cao 400 km: g ≈ 89%", "Rơi tự do liên tục 7.66 km/s"],
};

export function resolveCuratedDiagramLabels(spec: CuratedStemTopicSpec | null): [string, string] | null {
  if (!spec) return null;
  return CURATED_DIAGRAM_LABELS_BY_ID[spec.id] ?? null;
}

export const CURATED_STEM_REGISTRY: ReadonlyArray<CuratedStemTopicSpec> = [
  // ── ALGORITHMS ───────────────────────────────────────────────────────────────────────
  {
    id: "huffman_coding",
    match: /huffman/i,
    domain: "algorithms",
    keyFormula: "KEY: L_tb = Σ p_i · l_i >= H(X)  |  Mã tiền tố tối ưu (ZIP / JPEG)",
    statPills: [["CHUẨN ASCII", "8 bit / ký tự"], ["HUFFMAN", "2–5 bit phổ biến"], ["NÉN KHÔNG MẤT", "30% – 60%"]],
    scenes: [
      {
        title: "1. Đếm tần suất: Ký tự hay gặp nhận mã ngắn!",
        purpose: "ASCII cố định 8 bit gây lãng phí; Huffman gán mã ngắn cho chữ xuất hiện nhiều.",
        script: "Thay vì dùng cố định 8 bit như ASCII, Huffman đếm tần suất từng ký tự rồi gán mã nhị phân ngắn nhất cho chữ hay gặp!",
        cards: ["Đếm tần suất xuất hiện của từng ký tự", "Ký tự phổ biến (như e, a) nhận mã 1–2 bit", "Ký tự hiếm nhận mã dài hơn để tiết kiệm dung lượng"],
      },
      {
        title: "2. Dựng cây nhị phân tham lam từ dưới lên",
        purpose: "Luôn gộp 2 nút có tần suất nhỏ nhất bằng Min-Heap với độ phức tạp O(n log n).",
        script: "Thuật toán luôn ghép 2 nút nhỏ nhất thành một nhánh mới, lặp lại đến khi thành cây hoàn chỉnh trong O(n log n).",
        cards: ["Đưa mọi ký tự vào hàng đợi ưu tiên Min-Heap", "Gộp 2 nút tần suất thấp nhất thành nút cha", "Nhánh trái gắn bit 0, nhánh phải gắn bit 1"],
      },
      {
        title: "3. Mã tiền tố không nhập nhằng trong ZIP & PNG",
        purpose: "Không mã nào là tiền tố của mã khác nên giải nén tức thì không cần dấu phân cách.",
        script: "Mọi ký tự nằm ở lá nên không mã nào trùng tiền tố nhau — bước mã hóa không mất dữ liệu của ZIP, PNG và giai đoạn cuối MP3!",
        cards: ["Mọi ký tự chỉ nằm ở nút lá (Prefix-free)", "Giải mã 1 lần duy nhất không bao giờ nhầm", "Ứng dụng: DEFLATE (ZIP/PNG) & tầng entropy của JPEG/MP3"],
      },
    ],
  },
  {
    id: "bloom_filter",
    match: /bloom\s*filter/i,
    domain: "algorithms",
    keyFormula: "KEY: p ≈ (1 - e^(-kn/m))^k  |  Tra cứu O(k) — 0% âm tính giả",
    statPills: [["TỐC ĐỘ", "O(k) — ~1 ms"], ["ÂM TÍNH GIẢ", "0% (Tuyệt đối)"], ["BỘ NHỚ", "Giảm > 90% RAM"]],
    scenes: [
      {
        title: "1. Mảng m bit & k hàm băm siêu nhỏ gọn",
        purpose: "Thay vì lưu 1 tỷ chuỗi tốn hàng chục GB, Bloom Filter chỉ đánh dấu bit 1.",
        script: "Lưu 1 tỷ tài khoản tốn hàng chục GB RAM. Bloom Filter băm mỗi mục qua k hàm rồi chỉ bật đúng k ô bit lên 1!",
        cards: ["Khởi tạo mảng m bit toàn số 0 siêu nhẹ", "Đưa phần tử qua k hàm băm độc lập", "Bật đồng thời k vị trí tương ứng thành bit 1"],
      },
      {
        title: "2. Quy tắc vàng: Không có là CHẮC CHẮN không!",
        purpose: "Chỉ cần 1 bit bằng 0 thì chắc chắn chưa tồn tại; toàn bit 1 có thể trùng nhỏ.",
        script: "Khi kiểm tra: hễ 1 bit bằng 0 thì chắc chắn 100% chưa tồn tại. Nếu cả k bit đều 1, có thể tồn tại với tỉ lệ nhầm rất nhỏ (~1%).",
        cards: ["1 bit = 0 => CHẮC CHẮN không có (0% âm tính giả)", "Cả k bit = 1 => Có thể tồn tại (dương tính giả nhỏ)", "Tối ưu số hàm băm: k = (m/n) · ln(2)"],
      },
      {
        title: "3. Lá chắn chặn truy vấn đĩa cho Chrome & DB",
        purpose: "Chặn hơn 95% truy vấn vô ích trước khi chạm ổ cứng trong Cassandra và RocksDB.",
        script: "Chrome dùng Bloom Filter kiểm tra URL độc hại tức thì, còn Cassandra và Redis dùng nó để giảm tới 95% lượt đọc ổ đĩa!",
        cards: ["Trình duyệt lọc nhanh hàng triệu URL lừa đảo", "Cassandra / RocksDB bỏ qua SSTable không chứa khóa", "Đánh đổi 1% sai số lấy tốc độ O(k) và RAM cực nhỏ"],
      },
    ],
  },
  {
    id: "trie_autocomplete",
    match: /trie|prefix\s*tree/i,
    domain: "algorithms",
    keyFormula: "KEY: Tìm kiếm & chèn O(L) — L là độ dài từ, độc lập tổng số từ N",
    statPills: [["TÌM KIẾM", "O(L) — L ký tự"], ["ĐỘC LẬP N", "10M từ vẫn nhanh"], ["ỨNG DỤNG", "Google / Bàn phím"]],
    scenes: [
      {
        title: "1. Gom chung tiền tố thành cây ký tự",
        purpose: "Các từ chung đầu như 'toán', 'toàn' dùng chung nhánh gốc để tiết kiệm và tìm nhanh.",
        script: "Cây Trie chia mỗi từ thành từng ký tự dọc theo nhánh. Hàng nghìn từ chung tiền tố dùng chung một đường đi từ gốc!",
        cards: ["Mỗi nút đại diện cho 1 ký tự tiếp theo", "Các từ chung đầu dùng chung nhánh tiền tố", "Đánh dấu nút kết thúc từ (isEndOfWord = true)"],
      },
      {
        title: "2. Tốc độ O(L): 10 triệu từ vẫn chỉ đi L bước",
        purpose: "Thời gian tra cứu chỉ phụ thuộc độ dài từ gõ vào, không phụ thuộc cỡ từ điển.",
        script: "Dù từ điển có 10 triệu từ, gõ 3 chữ cái chỉ cần đi đúng 3 bước từ gốc — độ phức tạp O(L), không hề chậm đi khi dữ liệu tăng!",
        cards: ["Gõ 'tr' => nhảy thẳng tới nút con 't' -> 'r'", "Không phải quét từng từ như danh sách O(N)", "Độ phức tạp cố định O(L) theo độ dài chuỗi gõ"],
      },
      {
        title: "3. Gợi ý tìm kiếm, kiểm tra chính tả & IP Router",
        purpose: "Duyệt cây con tại tiền tố để trả về top từ khóa phổ biến trong vài mili-giây.",
        script: "Từ thanh tìm kiếm Google, bàn phím điện thoại đến định tuyến mạng IP, Trie giúp gợi ý tức thì chỉ sau vài mili-giây!",
        cards: ["Autocomplete: duyệt cây con lấy top k từ phổ biến", "Kiểm tra chính tả & gợi ý sửa lỗi theo tiền tố", "Radix / Compressed Trie tối ưu bộ nhớ định tuyến IP"],
      },
    ],
  },
  {
    id: "knapsack_dp",
    match: /knapsack|dynamic\s*programming/i,
    domain: "algorithms",
    keyFormula: "KEY: dp[i][w] = max(dp[i-1][w], dp[i-1][w-w_i] + v_i)  |  O(N·W)",
    statPills: [["VÉT CẠN", "O(2^N) — Bùng nổ"], ["QUY HOẠCH ĐỘNG", "O(N · W)"], ["NGUYÊN LÝ", "Lưu bài toán con"]],
    scenes: [
      {
        title: "1. Bài toán cái túi 0/1: 50 món có 2^50 cách!",
        purpose: "Thử mọi tổ hợp chọn/bỏ tốn O(2^N): với 50 món đã hơn 1 triệu tỷ trường hợp.",
        script: "Với ba lô sức chứa W và 50 món đồ, vét cạn 2 mũ 50 sẽ hơn 1 triệu tỷ phép thử — máy tính thông thường không kham nổi. Tham lam chọn món đắt nhất cũng dễ sai!",
        cards: ["Mỗi món đồ i có khối lượng w_i và giá trị v_i", "Vét cạn 2^50 ≈ 1.13 triệu tỷ tổ hợp — quá tải CPU", "Chiến lược tham lam không đảm bảo tổng giá trị lớn nhất"],
      },
      {
        title: "2. Công thức Quy hoạch động: Chọn hay Bỏ món i?",
        purpose: "Lập bảng dp[i][w] lưu giá trị tối ưu từ các bài toán con trùng lặp.",
        script: "Quy hoạch động lập bảng dp[i][w]: mỗi ô chỉ so sánh 2 nhánh — bỏ qua món i, hoặc chọn món i cộng giá trị phần sức chứa còn lại!",
        cards: ["Nhánh 1 (Bỏ): giữ nguyên dp[i-1][w]", "Nhánh 2 (Chọn): v_i + dp[i-1][w - w_i]", "Lấy max(Nhánh 1, Nhánh 2) — không tính lại bài con"],
      },
      {
        title: "3. Giảm từ O(2^N) xuống O(N·W) & Ứng dụng",
        purpose: "Tìm chính xác nghiệm tối ưu toàn cục cho phân bổ ngân sách, container và Cloud.",
        script: "Nhờ lưu bảng trạng thái, bài toán giảm xuống O(N·W) — ứng dụng trong tối ưu danh mục đầu tư, xếp hàng logistics và cấp phát Cloud!",
        cards: ["Độ phức tạp giả đa thức O(N · W), bộ nhớ O(W)", "Truy vết ngược bảng dp để lấy đúng danh sách món", "Ứng dụng: phân bổ ngân sách, xếp container, cắt vật liệu"],
      },
    ],
  },
  {
    id: "consistent_hashing",
    match: /consistent\s*hashing/i,
    domain: "algorithms",
    keyFormula: "KEY: Dữ liệu di chuyển khi thêm/bớt server ≈ K / N (thay vì ~(N-1)/N)",
    statPills: [["HASH % N CŨ", "Lệch ~(N-1)/N"], ["CONSISTENT HASH", "Chỉ dời ~K/N"], ["VIRTUAL NODES", "Cân bằng tải"]],
    scenes: [
      {
        title: "1. Thảm họa hash(key) % N khi 1 server chết!",
        purpose: "Khi đổi N thành N-1, đa số khóa (tới ~(N-1)/N) đổi vị trí làm sập cache hàng loạt.",
        script: "Nếu chia dữ liệu bằng hash(key) chia lấy dư N, chỉ cần 1 máy chủ sập là tới 75–90% khóa bị lệch chỗ — gây bão truy vấn vào database!",
        cards: ["Đổi hash(key) % 4 sang % 3 làm lệch tới 75% số khóa", "Với N máy, thêm hoặc bớt 1 máy làm xáo trộn ~(N-1)/N cache", "Hàng triệu request dội thẳng vào DB gây sập dây chuyền"],
      },
      {
        title: "2. Vòng băm 0..2^32-1: Dữ liệu đi theo chiều kim đồng hồ",
        purpose: "Cả server lẫn khóa đều băm lên cùng 1 vòng tròn; khóa thuộc về server gần nhất.",
        script: "Consistent Hashing đặt cả server lẫn khóa lên vòng tròn băm. Mỗi khóa chạy theo chiều kim đồng hồ tới server đầu tiên nó gặp!",
        cards: ["Băm cả Server và Key lên vòng 0 đến 2^32 - 1", "Mỗi Key thuộc về Server gần nhất theo chiều kim đồng hồ", "Xóa 1 Server chỉ ảnh hưởng trung bình ~1/N lượng khóa lân cận"],
      },
      {
        title: "3. Nút ảo (Virtual Nodes) trong DynamoDB & CDN",
        purpose: "Mỗi server vật lý nhận 100–200 điểm ảo trên vòng để chia tải đều tăm tắp.",
        script: "Gán mỗi máy chủ hàng trăm nút ảo rải đều quanh vòng giúp tránh điểm nóng — bí quyết chịu tải của DynamoDB, Cassandra và Discord!",
        cards: ["Mỗi server vật lý có 100–200 Virtual Nodes trên vòng", "Độ lệch tải giảm mạnh khi một nút gặp sự cố", "Nền tảng của Amazon DynamoDB, Cassandra, Akamai CDN"],
      },
    ],
  },

  // ── MATHEMATICS ──────────────────────────────────────────────────────────────────────
  {
    id: "monte_carlo_pi",
    match: /monte\s*carlo/i,
    domain: "mathematics",
    keyFormula: "KEY: π ≈ 4 · (N_trong / N_tổng)  |  Sai số chuẩn O(1 / √N)",
    statPills: [["CÔNG THỨC", "π ≈ 4·(N_in/N)"], ["HỘI TỤ", "Sai số ~ 1/√N"], ["ỨNG DỤNG", "Tài chính & Vật lý"]],
    scenes: [
      {
        title: "1. Ném phi tiêu ngẫu nhiên để tính số Pi!",
        purpose: "Hình tròn bán kính 1 nội tiếp hình vuông cạnh 2 có tỉ lệ diện tích đúng bằng π/4.",
        script: "Đặt hình tròn bán kính 1 vào hình vuông cạnh 2. Tỉ lệ diện tích hình tròn trên hình vuông bằng đúng Pi chia 4!",
        cards: ["Diện tích hình vuông cạnh 2 là 4", "Diện tích hình tròn bán kính 1 là π", "Xác suất 1 điểm ngẫu nhiên rơi vào tròn = π / 4"],
      },
      {
        title: "2. Luật số lớn: Càng nhiều mẫu càng sát 3.14159",
        purpose: "Kiểm tra x² + y² <= 1 trên hàng triệu điểm; sai số giảm theo 1/√N.",
        script: "Rải ngẫu nhiên N điểm và đếm số điểm thỏa x² + y² nhỏ hơn 1. Nhân tỉ lệ với 4: ở 1 triệu điểm, kết quả hội tụ sát 3.1416!",
        cards: ["Kiểm tra nhanh từng điểm: x² + y² <= 1", "N = 10.000 => sai số ~0.01; N = 1.000.000 => ~0.001", "Muốn chính xác gấp 10 lần cần tăng mẫu gấp 100 lần"],
      },
      {
        title: "3. Vũ khí giải tích phân nhiều chiều & định giá rủi ro",
        purpose: "Tỏa sáng ở bài toán hàng trăm chiều trong tài chính, AI AlphaGo và vật lý hạt.",
        script: "Monte Carlo không bị chậm theo số chiều — là công cụ cốt lõi trong mô phỏng tài chính, vật lý hạt nhân và cây tìm kiếm của AlphaGo!",
        cards: ["Vượt qua 'lời nguyền số chiều' của lưới tích phân cổ điển", "Mô phỏng rủi ro danh mục & định giá quyền chọn tài chính", "Monte Carlo Tree Search (MCTS) giúp AI AlphaGo chiến thắng"],
      },
    ],
  },
  {
    id: "euler_identity",
    match: /euler'?s?\s*identity/i,
    domain: "mathematics",
    keyFormula: "KEY: e^(iπ) + 1 = 0  |  e^(iθ) = cos(θ) + i·sin(θ)",
    statPills: [["5 HẰNG SỐ", "e, i, π, 1, 0"], ["GÓC QUAY", "θ = π (180°)"], ["CÔNG THỨC", "e^(iθ)=cos+i·sin"]],
    scenes: [
      {
        title: "1. 5 hằng số vĩ đại trong đúng 1 phương trình!",
        purpose: "e^(iπ) + 1 = 0 kết nối Giải tích (e), Số phức (i), Hình học (π) và Số học (1, 0).",
        script: "e mũ i nhân Pi cộng 1 bằng 0 — chỉ 5 ký hiệu ngắn ngủi nhưng nối liền cả Giải tích, Hình học, Đại số và Số phức!",
        cards: ["e ≈ 2.718 (tăng trưởng liên tục) & π ≈ 3.14159 (đường tròn)", "i = √(-1) (đơn vị ảo xoay 90° trên mặt phẳng phức)", "1 và 0 — hai phần tử đơn vị nền tảng của mọi phép toán"],
      },
      {
        title: "2. Ý nghĩa hình học: Nhân với e^(iθ) là phép XOAY!",
        purpose: "Công thức Euler e^(iθ) = cos(θ) + i·sin(θ) di chuyển điểm dọc đường tròn đơn vị.",
        script: "Thay vì tăng lớn ra ngoài, lũy thừa số ảo e mũ i·theta xoay một điểm quanh đường tròn bán kính 1 đúng góc theta!",
        cards: ["Tại θ = 0: e^0 = 1 (nằm ở bên phải trục thực)", "Tại θ = π/2: e^(iπ/2) = i (xoay đúng 90° lên trên)", "Tại θ = π: xoay 180° sang đúng điểm -1 => -1 + 1 = 0!"],
      },
      {
        title: "3. Xương sống của Điện xoay chiều, Fourier & Lượng tử",
        purpose: "Biến dao động sóng sin/cos phức tạp thành phép nhân lũy thừa cực gọn.",
        script: "Nhờ công thức Euler, kỹ sư biến mọi sóng sin phức tạp thành phép nhân gọn gàng — dùng trong mạch điện, Wi-Fi, FFT và cơ học lượng tử!",
        cards: ["Khai triển chuỗi Taylor chứng minh e^(ix) = cos x + i·sin x", "Biến đổi Fourier phân tích âm thanh, ảnh và sóng 5G", "Hàm sóng lượng tử ψ(x,t) viết trực tiếp bằng e^(i(kx-ωt))"],
      },
    ],
  },
  {
    id: "monty_hall",
    match: /monty\s*hall/i,
    domain: "mathematics",
    keyFormula: "KEY: Giữ cửa = 1/3 (33.3%)  |  Đổi cửa = 2/3 (66.7% — GẤP ĐÔI!)",
    statPills: [["GIỮ CỬA", "1/3 (33.3%)"], ["ĐỔI CỬA", "2/3 (66.7%)"], ["LỢI THẾ", "Tăng gấp 2x"]],
    scenes: [
      {
        title: "1. Ba cánh cửa: 1 siêu xe, 2 con dê — Chọn xong có nên đổi?",
        purpose: "Trực giác bảo còn 2 cửa nên 50/50, nhưng thông tin từ MC làm thay đổi hoàn toàn xác suất.",
        script: "Có 3 cửa: 1 xe, 2 dê. Bạn chọn 1 cửa, MC biết chỗ xe và cố tình mở 1 cửa có dê. Đổi cửa không phải 50/50 — mà thắng GẤP ĐÔI!",
        cards: ["Cửa bạn chọn ban đầu có đúng 1/3 xác suất trúng xe", "Hai cửa còn lại gộp chung nắm tới 2/3 xác suất trúng xe", "MC KHÔNG mở ngẫu nhiên — MC luôn tránh cánh cửa có xe"],
      },
      {
        title: "2. Toàn bộ 2/3 xác suất dồn vào cánh cửa còn lại!",
        purpose: "Khi MC loại 1 cửa dê, xác suất 2/3 của nhóm 2 cửa dồn trọn về cửa chưa mở.",
        script: "Lúc đầu bạn chọn sai tới 2 trên 3 lần. Trong cả 2 trường hợp chọn sai đó, MC buộc phải mở cửa dê còn lại — nên đổi cửa chắc chắn trúng xe!",
        cards: ["TH1 (1/3): Chọn trúng xe => Đổi sẽ THUA", "TH2 & TH3 (2/3): Chọn trúng dê => Đổi CHẮC CHẮN THẮNG", "Tổng kết: Đổi thắng 2/3 ≈ 66.7%, Giữ chỉ thắng 1/3 ≈ 33.3%"],
      },
      {
        title: "3. Thử nghĩ với 100 cánh cửa để thấy rõ lập tức!",
        purpose: "Mở rộng lên 100 cửa khiến trực giác đồng ý ngay lập tức với xác suất có điều kiện.",
        script: "Tưởng tượng 100 cửa: bạn chọn 1 (cơ hội 1%), MC mở 98 cửa dê và chỉ chừa lại đúng 1 cửa. Cánh cửa đó đang giữ trọn 99% cơ hội trúng xe!",
        cards: ["100 cửa: cửa bạn chọn giữ 1/100 (1%)", "MC loại 98 cửa dê => cửa cuối gom 99/100 (99%)", "Minh chứng kinh điển của Xác suất có điều kiện & Bayes"],
      },
    ],
  },
  {
    id: "mandelbrot_fractal",
    match: /mandelbrot|fractal/i,
    domain: "mathematics",
    keyFormula: "KEY: z(n+1) = z(n)² + c  (z₀ = 0)  |  |z(n)| <= 2 => Thuộc tập Mandelbrot",
    statPills: [["CÔNG THỨC", "z = z² + c"], ["NGƯỠNG THOÁT", "|z| > 2"], ["TÍNH CHẤT", "Tự đồng dạng vô hạn"]],
    scenes: [
      {
        title: "1. Công thức 5 ký tự sinh ra thế giới vô tận!",
        purpose: "Chỉ lặp z(n+1) = z(n)² + c từ z₀ = 0 trên mặt phẳng phức để kiểm tra điểm có phân kỳ không.",
        script: "Chỉ từ một phép lặp cực ngắn: z mới bằng z bình phương cộng c. Điểm nào lặp mãi không vượt bán kính 2 sẽ tô đen thành tập Mandelbrot!",
        cards: ["Mỗi điểm ảnh là một số phức c = a + bi", "Bắt đầu z₀ = 0, lặp z(n+1) = z(n)² + c", "Nếu |z(n)| > 2 => chạy ra vô cực; giữ giới hạn => thuộc tập"],
      },
      {
        title: "2. Ranh giới phức tạp vô hạn — Phóng to mãi không hết!",
        purpose: "Đường biên có số chiều Hausdorff bằng 2, chứa vô số bản sao Mandelbrot thu nhỏ.",
        script: "Phóng to đường biên lên 1 tỷ lần hay 10 mũ 100 lần, những hình xoắn ốc và bản sao Mandelbrot tí hon vẫn tiếp tục nở ra vô tận!",
        cards: ["Màu sắc ngoài rìa phản ánh số bước trước khi thoát |z| > 2", "Ranh giới có cấu trúc tự đồng dạng ở mọi tỷ lệ phóng đại", "Đường biên dài vô hạn bao quanh diện tích hữu hạn (~1.506)"],
      },
      {
        title: "3. Hình học Fractal trong Tự nhiên & Công nghệ",
        purpose: "Cấu trúc lặp tự đồng dạng xuất hiện từ phổi, mạch máu, bờ biển đến ăng-ten điện thoại.",
        script: "Hình học Fractal của Benoit Mandelbrot giúp mô phỏng mây, núi, mạch máu, phổi người và thiết kế ăng-ten đa băng tần siêu nhỏ gọn!",
        cards: ["Tự nhiên: nhánh cây, tia sét, bông tuyết, hệ mạch máu", "Đồ họa 3D: dựng địa hình núi non & đám mây bằng thuật toán", "Viễn thông: ăng-ten Fractal thu nhiều tần số trong điện thoại"],
      },
    ],
  },
  {
    id: "central_limit_theorem",
    match: /central\s*limit|bell\s*curve/i,
    domain: "mathematics",
    keyFormula: "KEY: X̄ ~ N(μ, σ²/n) khi n đủ lớn  |  Sai số chuẩn SE = σ / √n",
    statPills: [["PHÂN PHỐI", "Chuẩn N(μ, σ²/n)"], ["QUY TẮC 68-95-99", "±1σ / ±2σ / ±3σ"], ["SAI SỐ CHUẨN", "SE = σ / √n"]],
    scenes: [
      {
        title: "1. Vì sao hình chuông xuất hiện ở khắp mọi nơi?",
        purpose: "Dù phân phối gốc méo lệch hay đều nhau, trung bình nhiều mẫu vẫn hóa thành hình chuông!",
        script: "Tung 1 viên xúc xắc thì 6 mặt đều bằng nhau. Nhưng cộng tổng nhiều viên xúc xắc, phân phối lập tức uốn thành đường cong hình chuông hoàn hảo!",
        cards: ["1 biến ngẫu nhiên có thể phân phối đều, lệch hoặc hai đỉnh", "Trung bình của n mẫu độc lập tiến về phân phối Chuẩn", "Chỉ cần phương sai hữu hạn và n >= 30 là rất sát hình chuông"],
      },
      {
        title: "2. Sai số thu hẹp theo 1/√n & Quy tắc 68–95–99.7",
        purpose: "Trung bình mẫu tập trung quanh μ với độ lệch chuẩn σ/√n càng ngày càng nhọn.",
        script: "Cỡ mẫu n càng lớn, đỉnh chuông càng hẹp quanh giá trị thật với độ lệch chuẩn bằng sigma chia căn n — 95% kết quả rơi gọn trong ±2 sai số chuẩn!",
        cards: ["Kỳ vọng trung bình mẫu bằng đúng kỳ vọng thật μ", "Độ lệch chuẩn co lại: SE = σ / √n", "68% trong ±1σ, 95% trong ±2σ, 99.7% trong ±3σ"],
      },
      {
        title: "3. Nền tảng của Khảo sát, Y học & Kiểm định A/B",
        purpose: "Cho phép ước lượng cả dân số triệu người chỉ từ một mẫu ngẫu nhiên vài nghìn người.",
        script: "Nhờ Định lý Giới hạn Trung tâm, chỉ cần khảo sát đúng 1.000 người ngẫu nhiên ta vẫn ước lượng được cả quốc gia với sai số khoảng ±3%!",
        cards: ["Khảo sát xã hội & bầu cử không cần hỏi toàn dân", "Kiểm định A/B test tính p-value và khoảng tin cậy 95%", "Kiểm soát chất lượng công nghiệp (Six Sigma) & thử nghiệm thuốc"],
      },
    ],
  },

  // ── PHYSICS ──────────────────────────────────────────────────────────────────────────
  {
    id: "doppler_effect",
    match: /doppler/i,
    domain: "physics",
    keyFormula: "KEY: f' = f · (v + v_o) / (v - v_s)  |  Tiến lại gần, ~343 m/s",
    statPills: [["LAO TỚI", "Sóng nén -> Cao"], ["CHẠY XA", "Sóng giãn -> Trầm"], ["VŨ TRỤ", "Dịch đỏ Redshift"]],
    scenes: [
      {
        title: "1. Xe cứu thương lao tới cao vút, chạy qua liền trầm xuống!",
        purpose: "Nguồn phát chuyển động làm nén các mặt sóng phía trước và kéo giãn phía sau.",
        script: "Khi xe cứu thương chạy về phía bạn, các vòng sóng âm bị nén sát lại, tần số tăng cao. Vừa chạy qua, sóng bị giãn ra, tiếng còi trầm hẳn xuống!",
        cards: ["Nguồn tiến gần: bước sóng λ co ngắn => tần số f tăng (cao)", "Nguồn đi xa: bước sóng λ kéo dài => tần số f giảm (trầm)", "Tốc độ truyền âm trong không khí vẫn giữ ~343 m/s"],
      },
      {
        title: "2. Công thức Doppler & Tiếng nổ siêu thanh Mach 1",
        purpose: "Tiến lại gần: f' = f·v/(v - v_s). Khi v_s >= v, các mặt sóng dồn thành nón Mach.",
        script: "Nếu vật bay nhanh bằng hoặc vượt tốc độ âm thanh 343 m/s, các mặt sóng dồn lại thành một nón sóng xung kích, nổ vang trời!",
        cards: ["Tiến lại: f' = f·(v + v_o)/(v - v_s); ra xa: f' = f·(v - v_o)/(v + v_s)", "v_s ≥ v: các mặt sóng dồn thành nón Mach (Sonic Boom)", "Sóng âm và sóng ánh sáng đều có hiệu ứng Doppler"],
      },
      {
        title: "3. Từ Súng bắn tốc độ, Siêu âm tim tới Vũ trụ giãn nở",
        purpose: "Đo tần số radar, dòng máu và dịch đỏ của thiên hà xa xôi do không gian giãn nở.",
        script: "Radar đo tốc độ xe, siêu âm đo dòng máu, còn ánh sáng thiên hà xa bị dịch đỏ vì không gian vũ trụ đang giãn nở!",
        cards: ["Radar giao thông & radar thời tiết đo vận tốc", "Siêu âm Doppler y tế đo tốc độ dòng máu", "Thiên hà xa: dịch đỏ do không gian đang giãn nở"],
      },
    ],
  },
  {
    id: "special_relativity",
    match: /special\s*relativity|time\s*dilation/i,
    domain: "physics",
    keyFormula: "KEY: Δt = γ · Δt_0  |  γ = 1 / √(1 - v²/c²)  |  c = 299,792 km/s",
    statPills: [["TỐC ĐỘ ÁNH SÁNG", "c ≈ 3×10⁸ m/s"], ["Ở 0.87c", "Thời gian chậm 2x"], ["GPS VỆ TINH", "Lệch -7 μs/ngày"]],
    scenes: [
      {
        title: "1. Tốc độ ánh sáng c bất biến với mọi người quan sát!",
        purpose: "Dù bạn đứng yên hay bay tên lửa, ánh sáng luôn chạy đúng c ≈ 300.000 km/s.",
        script: "Einstein phát hiện tốc độ ánh sáng c luôn là 300.000 km/s dù bạn chạy nhanh cỡ nào. Để giữ c không đổi, chính thời gian buộc phải co giãn!",
        cards: ["Tiên đề 1: Định luật vật lý giống nhau trong mọi hệ quán tính", "Tiên đề 2: c ≈ 299.792 km/s không đổi theo nguồn phát", "Không gian và thời gian gắn liền thành Không-Thời gian"],
      },
      {
        title: "2. Đồng hồ ánh sáng & Hệ số Lorentz γ",
        purpose: "Tia sáng đi đường chéo dài hơn trên tàu đang bay nên mỗi nhịp tích-tắc lâu hơn.",
        script: "Trên tàu bay với 87% tốc độ ánh sáng, tia sáng nảy theo đường chéo dài gấp đôi — nên 1 năm trên tàu bằng tới 2 năm trên Trái Đất!",
        cards: ["Hệ số giãn nở: γ = 1 / √(1 - v² / c²)", "Tại v = 0.866c => γ = 2 (thời gian trôi chậm gấp đôi)", "Tại v = 0.99c => γ ≈ 7.1 (1 năm tàu ≈ 7.1 năm Trái Đất)"],
      },
      {
        title: "3. Không phải viễn tưởng: Hạt Muon & Định vị GPS!",
        purpose: "Không hiệu chỉnh thuyết tương đối, GPS sẽ lệch tới ~11 km chỉ sau 1 ngày.",
        script: "Vệ tinh GPS bay 14.000 km/h làm đồng hồ chạy chậm 7 micro-giây mỗi ngày. Nếu không chỉnh theo Einstein, bản đồ GPS sẽ sai lệch hàng km!",
        cards: ["Hạt Muon vũ trụ sống lâu hơn 10x khi lao xuống mặt đất", "Đồng hồ nguyên tử trên máy bay & vệ tinh xác nhận trực tiếp", "GPS hiệu chỉnh cả Tương đối hẹp (-7 μs) & Rộng (+45 μs)/ngày"],
      },
    ],
  },
  {
    id: "superconductivity",
    match: /superconduct/i,
    domain: "physics",
    keyFormula: "KEY: R = 0 Ω khi T < Tc  |  Hiệu ứng Meissner: B = 0 bên trong",
    statPills: [["ĐIỆN TRỞ", "0 Ω (Tuyệt đối)"], ["MEISSNER", "Đẩy sạch từ trường"], ["ỨNG DỤNG", "MRI & Tàu Maglev"]],
    scenes: [
      {
        title: "1. Điện trở bằng KHÔNG tuyệt đối dưới nhiệt độ Tc!",
        purpose: "Làm lạnh dưới ngưỡng tới hạn, dòng điện chạy trong vòng siêu dẫn mãi mãi không hao hụt.",
        script: "Khi làm lạnh vật liệu siêu dẫn dưới nhiệt độ tới hạn Tc, điện trở sụp về đúng bằng 0 tuyệt đối — dòng điện có thể chạy vòng tròn hàng tỷ năm không mất năng lượng!",
        cards: ["Dây đồng thường luôn nóng lên vì tổn hao nhiệt I²R", "Dưới Tc (Thủy ngân 4.2K, YBCO 93K): điện trở R = 0 Ω", "Dòng điện duy trì vĩnh viễn không cần nguồn nuôi"],
      },
      {
        title: "2. Cặp Cooper (BCS) & Hiệu ứng Meissner đẩy từ trường",
        purpose: "Electron ghép đôi di chuyển đồng bộ không tán xạ, đẩy từ trường ra ngoài và khóa nam châm lơ lửng.",
        script: "Ở siêu dẫn truyền thống (BCS), hai electron ghép thành cặp Cooper lướt êm qua mạng tinh thể không va chạm — đồng thời hiệu ứng Meissner đẩy sạch từ trường ra ngoài!",
        cards: ["Lý thuyết BCS: 2 electron ghép cặp Cooper qua dao động phonon", "Hiệu ứng Meissner: đẩy sạch đường sức từ (B = 0 bên trong)", "Siêu dẫn loại II (YBCO): khóa từ thông giữ nam châm lơ lửng"],
      },
      {
        title: "3. Máy chụp MRI, Tàu đệm từ 603 km/h & Chip lượng tử",
        purpose: "Tạo từ trường cực mạnh không sinh nhiệt và chế tạo Qubit siêu dẫn.",
        script: "Siêu dẫn là trái tim của máy chụp cộng hưởng từ MRI, tàu đệm từ SCMaglev Nhật Bản kỷ lục 603 km/h và các bộ xử lý máy tính lượng tử!",
        cards: ["Máy MRI bệnh viện tạo từ trường 1.5–3 Tesla cực ổn định", "Tàu Maglev (SCMaglev) lơ lửng đạt kỷ lục 603 km/h", "Qubit siêu dẫn (Transmon) ở 15 mK trong máy tính lượng tử"],
      },
    ],
  },
  {
    id: "bernoulli_principle",
    match: /bernoulli/i,
    domain: "physics",
    keyFormula: "KEY: P + ½ρv² + ρgh = Hằng số  |  v tăng => Áp suất tĩnh P giảm",
    statPills: [["ĐỊNH LUẬT", "Bảo toàn năng lượng"], ["TỐC ĐỘ CAO", "Áp suất tĩnh giảm"], ["LỰC NÂNG", "ΔP + Đổi hướng khí"]],
    scenes: [
      {
        title: "1. Khí chảy càng nhanh, áp suất tĩnh càng GIẢM!",
        purpose: "Phương trình Bernoulli là dạng bảo toàn năng lượng cho dòng chất lưu chảy ổn định.",
        script: "Theo phương trình Bernoulli, tổng áp suất tĩnh và động năng dòng chảy là hằng số. Khi chất khí tăng tốc qua chỗ hẹp, áp suất tĩnh lập tức giảm xuống!",
        cards: ["P + ½ρv² + ρgh = Hằng số dọc theo một đường dòng", "Động năng ½ρv² tăng => áp suất tĩnh P buộc phải giảm", "Bản chất: Định luật bảo toàn năng lượng cho chất lưu"],
      },
      {
        title: "2. Cánh máy bay: Chênh lệch áp suất & Đẩy khí xuống",
        purpose: "Luồng khí trên cánh cong đi nhanh hơn (áp suất thấp) kết hợp góc tấn đẩy khí xuống dưới.",
        script: "Cánh máy bay tạo luồng khí mặt trên chảy nhanh hơn nên áp suất thấp hơn mặt dưới, đồng thời góc nghiêng cánh đẩy khí xuống tạo phản lực nâng hàng trăm tấn!",
        cards: ["Mặt trên cánh: dòng khí nhanh hơn => vùng áp suất thấp", "Mặt dưới cánh: áp suất cao hơn đẩy cánh lên trên", "Kết hợp định luật III Newton: cánh bẻ dòng khí xuống dưới"],
      },
      {
        title: "3. Từ Cánh gió xe F1, Cú sút xoáy đến Bình xịt nước hoa",
        purpose: "Cùng một nguyên lý khí động học xuất hiện trong thể thao, y tế và kỹ thuật.",
        script: "Xe đua F1 đảo ngược cánh để ép sát mặt đường, bóng xoáy bẻ cong nhờ hiệu ứng Magnus, còn ống Venturi ứng dụng Bernoulli trong chế hòa khí và y tế!",
        cards: ["Cánh gió F1 lộn ngược tạo lực ép (Downforce) bám cua", "Bóng đá sút xoáy (Hiệu ứng Magnus) lệch áp suất hai bên", "Ống Venturi đo lưu lượng & tạo lực hút trong bình xịt"],
      },
    ],
  },
  {
    id: "nuclear_fusion",
    match: /nuclear\s*fusion/i,
    domain: "physics",
    keyFormula: "KEY: D + T -> He-4 + n + 17.6 MeV  |  E = Δm · c²",
    statPills: [["NHIỆT ĐỘ", "≈150 triệu °C"], ["NĂNG LƯỢNG", "17.6 MeV / phản ứng"], ["CHẤT THẢI", "Heli — 0 CO₂"]],
    scenes: [
      {
        title: "1. Ép 2 hạt nhân Hydro hợp nhất thành Heli như Mặt Trời!",
        purpose: "Độ hụt khối Δm chuyển hóa thẳng thành năng lượng khổng lồ theo E = Δm·c².",
        script: "Trong lõi Mặt Trời, các hạt nhân Hydro hợp nhất thành Heli. Một phần nhỏ khối lượng biến mất và nổ bùng thành năng lượng khổng lồ theo E = m·c²!",
        cards: ["Deuterium (²H) + Tritium (³H) -> Heli-4 + 1 Neutron", "Tổng khối lượng sau nhỏ hơn trước (Độ hụt khối Δm)", "1 gam nhiên liệu nhiệt hạch ≈ năng lượng đốt 8 tấn dầu!"],
      },
      {
        title: "2. Rào cản Coulomb & 'Lồng từ trường' 150 triệu độ C",
        purpose: "Hai hạt nhân cùng mang điện dương đẩy nhau cực mạnh nên cần Plasma 150 triệu °C.",
        script: "Hai hạt nhân đều dương nên đẩy nhau dữ dội. Để thắng lực đẩy đó, lò Tokamak nung khí thành Plasma 150 triệu độ C rồi giữ lơ lửng bằng nam châm siêu dẫn!",
        cards: ["Lực đẩy tĩnh điện Coulomb ngăn hạt nhân lại gần", "Nung Plasma ~150 triệu °C (gấp 10x tâm Mặt Trời)", "Từ trường Tokamak (ITER) giữ Plasma không chạm thành lò"],
      },
      {
        title: "3. Nguồn điện sạch không CO2 và không lo tan chảy lõi",
        purpose: "Nhiên liệu lấy từ nước biển, sản phẩm là khí trơ Heli, tắt ngay nếu mất ổn định.",
        script: "Nhiệt hạch không phát thải CO2, nhiên liệu dồi dào từ nước biển và an toàn tự ngắt — nếu Plasma chạm thành lò, phản ứng tắt ngay lập tức!",
        cards: ["Sản phẩm chính là khí Heli vô hại, không có rác phân hạch lâu dài", "Không thể xảy ra phản ứng dây chuyền mất kiểm soát", "Cột mốc: NIF (2022) đạt Q > 1 bằng laser hội tụ vào bia"],
      },
    ],
  },

  // ── AI / MACHINE LEARNING ────────────────────────────────────────────────────────────
  {
    id: "gradient_descent",
    match: /gradient\s*descent/i,
    domain: "ai",
    keyFormula: "KEY: θ_(t+1) = θ_t - η · grad L(θ_t)  |  Đi ngược hướng dốc để cực tiểu Loss",
    statPills: [["CẬP NHẬT", "θ = θ - η·grad L"], ["LEARNING RATE", "η quá lớn => Vọt"], ["BIẾN THỂ", "SGD / Adam"]],
    scenes: [
      {
        title: "1. Xuống núi giữa sương mù bằng cách dò độ dốc!",
        purpose: "Mục tiêu huấn luyện AI là tìm trọng số θ sao cho hàm mất mát Loss(θ) thấp nhất.",
        script: "Huấn luyện AI giống như đi xuống đáy thung lũng giữa sương mù. Ta tính đạo hàm Gradient tại chỗ đang đứng rồi bước ngược chiều dốc lên!",
        cards: ["Hàm mất mát L(θ) đo độ sai lệch giữa dự đoán và đáp án", "Gradient grad L(θ) chỉ hướng dốc LÊN nhanh nhất", "Đi ngược chiều -grad L(θ) giúp hạ dần sai số về cực tiểu"],
      },
      {
        title: "2. Tốc độ học η: Quá nhỏ thì lê bước, quá lớn thì văng!",
        purpose: "Chọn Learning Rate η quyết định tốc độ hội tụ hay phân kỳ dao động.",
        script: "Bước nhảy Learning Rate quá nhỏ khiến mô hình học chậm rì; nhưng quá lớn sẽ nhảy vọt qua đáy thung lũng làm sai số nổ tung!",
        cards: ["Công thức cốt lõi: θ_mới = θ_cũ - η · grad L(θ_cũ)", "η quá nhỏ => hội tụ chậm, dễ kẹt ở cực tiểu địa phương", "η quá lớn => dao động mạnh quanh đáy hoặc phân kỳ"],
      },
      {
        title: "3. Mini-Batch SGD & Adam huấn luyện mọi LLM hiện đại",
        purpose: "Tính gradient trên từng lô nhỏ dữ liệu + quán tính Momentum giúp chạy siêu nhanh.",
        script: "Thay vì quét hết hàng tỷ mẫu mỗi bước, Mini-Batch SGD và bộ tối ưu Adam thêm quán tính Momentum — động cơ huấn luyện mọi mô hình AI ngày nay!",
        cards: ["Mini-Batch (32–512 mẫu): vừa nhanh vừa thoát cực tiểu xấu", "Momentum tích lũy vận tốc giúp vượt vùng phẳng (saddle)", "Adam tự điều chỉnh tốc độ học riêng cho từng tham số"],
      },
    ],
  },
  {
    id: "kmeans_clustering",
    match: /k-?means|unsupervised\s*cluster/i,
    domain: "ai",
    keyFormula: "KEY: min Σ ||x_i - μ_k||²  |  Lặp: Gán tâm gần nhất -> Cập nhật tâm μ_k",
    statPills: [["LOẠI HỌC", "Không giám sát"], ["MỤC TIÊU", "Giảm khoảng cách²"], ["CHỌN K", "Phương pháp Elbow"]],
    scenes: [
      {
        title: "1. Không cần nhãn — AI tự gom nhóm dữ liệu theo khoảng cách!",
        purpose: "Học không giám sát tự khám phá K cụm ẩn trong dữ liệu chưa hề được gán nhãn.",
        script: "K-Means không cần ai dạy đáp án trước. Chỉ cần chọn số cụm K, thuật toán tự động gom các điểm dữ liệu gần nhau nhất về cùng một nhóm!",
        cards: ["Đặt ngẫu nhiên K tâm cụm (Centroids) ban đầu (K-Means++)", "Đo khoảng cách Euclid từ mỗi điểm tới cả K tâm", "Không cần dữ liệu gán nhãn thủ công (Unsupervised)"],
      },
      {
        title: "2. Vòng lặp 2 bước: Gán nhãn cụm & Dời tâm về trung bình",
        purpose: "Mỗi vòng lặp luôn giảm tổng bình phương khoảng cách WCSS cho đến khi tâm đứng yên.",
        script: "Thuật toán lặp 2 bước đơn giản: gán mỗi điểm vào tâm gần nhất, rồi dời từng tâm ra chính giữa nhóm của nó — cho đến khi mọi tâm đứng yên!",
        cards: ["Bước 1 (Assign): mỗi điểm chọn tâm μ_k gần nhất", "Bước 2 (Update): tính lại μ_k = trung bình tọa độ cụm k", "Hội tụ khi không còn điểm nào đổi cụm (WCSS giảm dần)"],
      },
      {
        title: "3. Chọn K bằng khuỷu tay Elbow & Ứng dụng thực tế",
        purpose: "Tìm điểm gãy Elbow để chọn K tối ưu; dùng trong phân khúc khách hàng và nén màu ảnh.",
        script: "Vẽ biểu đồ sai số theo K để tìm 'khuỷu tay' Elbow chọn K chuẩn — ứng dụng từ phân khúc khách hàng, nén bảng màu ảnh đến lọc bất thường!",
        cards: ["Elbow Method: chọn K tại điểm đường cong sai số gãy khúc", "K-Means++ tránh chọn nhầm tâm ban đầu quá gần nhau", "Ứng dụng: phân nhóm khách hàng, nén màu ảnh, gợi ý sản phẩm"],
      },
    ],
  },
  {
    id: "diffusion_models",
    match: /diffusion\s*model/i,
    domain: "ai",
    keyFormula: "KEY: Ảnh sạch x₀ -> Thêm nhiễu x(T) -> Mạng dự đoán ε(x(t), t) khử nhiễu",
    statPills: [["CHIỀU THUẬN", "Thêm nhiễu Gauss"], ["CHIỀU NGƯỢC", "Khử nhiễu T bước"], ["ĐIỀU KHIỂN", "Prompt CLIP + CFG"]],
    scenes: [
      {
        title: "1. Phá nát ảnh thành nhiễu trắng để dạy AI đi ngược lại!",
        purpose: "Quá trình thuận thêm dần nhiễu Gauss qua T bước cho tới khi ảnh thành nhiễu thuần.",
        script: "Để học vẽ tranh, mô hình Diffusion cố tình rắc dần nhiễu Gauss lên ảnh thật qua hàng trăm bước cho tới khi biến thành nhiễu TV trắng tinh!",
        cards: ["Bước thuận (Forward): x(t) = √ᾱ(t) · x₀ + √(1-ᾱ(t)) · ε", "Biết chính xác lượng nhiễu ε vừa thêm ở từng bước t", "Ảnh gốc dần tan biến thành phân phối chuẩn N(0, I)"],
      },
      {
        title: "2. Khử nhiễu từng bước: Tạc bức ảnh từ đám mây nhiễu!",
        purpose: "Mạng U-Net / DiT học đoán phần nhiễu ε_θ(x_t, t) để trừ dần ra ảnh sắc nét.",
        script: "Khi tạo ảnh mới, AI bắt đầu từ nhiễu ngẫu nhiên rồi dùng mạng U-Net đoán và bóc từng lớp nhiễu qua 20–50 bước để hiện rõ bức tranh!",
        cards: ["Mạng thần kinh dự đoán nhiễu ε_θ(x_t, t) tại bước t", "Trừ bớt nhiễu từng bước: hình khối thô -> chi tiết sắc nét", "Bản chất toán học: đi theo trường điểm số (Score Matching)"],
      },
      {
        title: "3. Latent Diffusion & Điều hướng bằng chữ (Text Prompt)",
        purpose: "Nén ảnh vào không gian ẩn nhỏ hơn 48 lần và dẫn đường bằng Cross-Attention.",
        script: "Stable Diffusion nén ảnh vào không gian ẩn nhỏ hơn 48 lần rồi gắn vector văn bản qua Cross-Attention, giúp tạo ảnh theo mô tả trong vài giây!",
        cards: ["VAE nén ảnh pixel lớn thành Latent nhỏ gọn hơn nhiều", "Cross-Attention đưa ngữ nghĩa câu lệnh (prompt) vào từng bước", "Classifier-Free Guidance (CFG) cân bằng độ bám prompt & tự nhiên"],
      },
    ],
  },
  {
    id: "q_learning",
    match: /q-?learning|markov\s*decision/i,
    domain: "ai",
    keyFormula: "KEY: Q(s,a) ← Q(s,a) + α·[r + γ·max Q(s',a') - Q(s,a)]",
    statPills: [["PHƯƠNG TRÌNH", "Bellman Update"], ["CHIẾT KHẤU", "0 < γ < 1"], ["CÂN BẰNG", "ε-Greedy Thử / Khai"]],
    scenes: [
      {
        title: "1. Học qua thử–sai & phần thưởng như huấn luyện thú cưng!",
        purpose: "Agent tương tác với môi trường (MDP), nhận thưởng r hoặc phạt mà không cần nhãn mẫu.",
        script: "Không có thầy chỉ đáp án — tác tử AI tự đi trong môi trường, nhận điểm thưởng khi đúng và bị trừ điểm khi đâm tường để tự rút ra chiến lược!",
        cards: ["Môi trường MDP: Trạng thái (s), Hành động (a), Thưởng (r)", "Bảng Q(s, a) ước lượng tổng điểm tương lai nếu chọn a tại s", "Không cần biết trước luật môi trường (Model-Free RL)"],
      },
      {
        title: "2. Phương trình Bellman & Chiết khấu tương lai γ",
        purpose: "Cập nhật giá trị Q dựa trên thưởng tức thì r cộng giá trị tốt nhất của trạng thái kế tiếp.",
        script: "Sau mỗi bước, AI cập nhật Q(s,a) bằng thưởng tức thì r cộng điểm tương lai lớn nhất ở ô kế tiếp nhân hệ số chiết khấu gamma!",
        cards: ["TD Error = [r + γ · max Q(s', a')] - Q(s, a)", "γ gần 1: coi trọng chiến thắng dài hạn hơn lợi ích trước mắt", "Lặp hàng nghìn ván => bảng Q hội tụ về chiến lược tối ưu"],
      },
      {
        title: "3. Thám hiểm ε-Greedy & Deep Q-Network (DQN)",
        purpose: "Cân bằng thử đường mới (Exploration) với đi đường tốt nhất (Exploitation).",
        script: "Với xác suất epsilon, AI cố tình thử nước đi lạ để không bỏ lỡ đường tắt. Thay bảng Q bằng mạng nơ-ron (DQN), AI đánh bại cả cao thủ game Atari!",
        cards: ["ε-Greedy: xác suất ε đi ngẫu nhiên, (1-ε) chọn Q lớn nhất", "Giảm dần ε theo thời gian khi AI đã hiểu rõ bản đồ", "DQN dùng mạng nơ-ron xử lý hàng triệu trạng thái hình ảnh"],
      },
    ],
  },
  {
    id: "cnn_convolution",
    match: /convolutional|\bcnn\b/i,
    domain: "ai",
    keyFormula: "KEY: (I * K)[i,j] = Σ I[i+m, j+n] · K[m,n]  |  Tích chập + Pooling",
    statPills: [["BỘ LỌC KERNEL", "Ma trận 3×3"], ["CHIA SẺ TRỌNG SỐ", "Bất biến dịch chuyển"], ["PHÂN CẤP", "Cạnh -> Vật thể"]],
    scenes: [
      {
        title: "1. Bộ lọc Kernel 3×3 trượt khắp ảnh để săn đường biên!",
        purpose: "Phép tích chập nhân trượt ma trận nhỏ trên ảnh pixel để trích xuất đặc trưng cục bộ.",
        script: "Thay vì nối hàng triệu pixel vào mạng dày đặc, CNN trượt một bộ lọc 3×3 nhỏ gọn khắp bức ảnh để tự động phát hiện cạnh đứng, cạnh ngang và góc!",
        cards: ["Ảnh là ma trận số cường độ sáng (R, G, B)", "Trượt Kernel 3×3 nhân tích vô hướng tạo bản đồ đặc trưng", "Dùng chung 1 bộ lọc cho cả ảnh => giảm hàng nghìn lần tham số"],
      },
      {
        title: "2. Lớp nông thấy Cạnh — Lớp sâu thấy Mắt, Tai, Khuôn mặt!",
        purpose: "Xếp chồng nhiều lớp Conv + ReLU + Pooling tạo biểu diễn phân cấp từ đơn giản tới trừu tượng.",
        script: "Lớp đầu chỉ thấy nét gạch và màu sắc; lớp giữa ghép thành mắt mũi, bánh xe; lớp cuối nhận diện trọn vẹn đó là con mèo hay chiếc ô tô!",
        cards: ["Conv + ReLU tạo tính phi tuyến phát hiện mẫu phức tạp", "Max Pooling giảm kích thước ảnh & chống lệch vị trí nhỏ", "Phân cấp đặc trưng: Pixel -> Cạnh -> Hình khối -> Vật thể"],
      },
      {
        title: "3. Đôi mắt của Xe tự lái, Chẩn đoán X-quang & FaceID",
        purpose: "Kiến trúc ResNet/YOLO đạt độ chính xác vượt mắt người trên nhiều tác vụ thị giác.",
        script: "Từ nhận diện khuôn mặt, phát hiện khối u trên phim X-quang đến xe tự lái quét chướng ngại vật thời gian thực — tất cả đều bắt đầu từ phép tích chập CNN!",
        cards: ["Bất biến dịch chuyển: vật ở góc trái hay phải đều nhận ra", "ResNet thêm kết nối tắt giúp huấn luyện sâu hàng trăm lớp", "YOLO phát hiện nhiều vật thể ở 60 khung hình/giây"],
      },
    ],
  },

  // ── BIOLOGY ──────────────────────────────────────────────────────────────────────────
  {
    id: "mrna_vaccine",
    match: /mrna\s*vaccine/i,
    domain: "biology",
    keyFormula: "KEY: Hạt Lipid (LNP) -> mRNA -> Ribosome tạo gai Spike -> Kháng thể",
    statPills: [["VỎ BỌC", "Lipid Nanoparticle"], ["NHÀ MÁY", "Ribosome bào tương"], ["AN TOÀN", "Không đụng DNA nhân"]],
    scenes: [
      {
        title: "1. Hạt nano Lipid chở 'bản thiết kế' mRNA vào tế bào!",
        purpose: "mRNA chỉ chứa hướng dẫn tạo 1 mảnh protein gai vô hại, được bọc trong giọt mỡ nano.",
        script: "Vắc-xin mRNA không tiêm virus thật. Nó bọc một bản thiết kế ngắn trong giọt mỡ nano Lipid để giao an toàn vào bào tương tế bào!",
        cards: ["mRNA chỉ mã hóa 1 mảnh protein gai (Spike) vô hại", "Vỏ Lipid Nanoparticle bảo vệ mRNA khỏi bị enzyme phân hủy", "mRNA ở ngoài bào tương — KHÔNG đi vào nhân, KHÔNG sửa DNA"],
      },
      {
        title: "2. Ribosome đọc mã tạo protein gai để tập trận miễn dịch!",
        purpose: "Ribosome dịch mã mRNA thành protein gai, sau đó mRNA tự phân hủy trong vài ngày.",
        script: "Ribosome của chính tế bào đọc mRNA để lắp ráp vài mảnh protein gai rồi trình diện lên màng. Bản thân mRNA tự phân hủy sạch sau vài ngày!",
        cards: ["Ribosome đọc từng bộ ba codon tạo protein gai mẫu", "Tế bào trình diện mảnh gai lên bề mặt làm 'bia tập bắn'", "mRNA tự phân rã hoàn toàn chỉ sau 1–3 ngày"],
      },
      {
        title: "3. Tế bào B & T ghi nhớ — Diệt virus thật trong chớp mắt!",
        purpose: "Hệ miễn dịch tạo sẵn kháng thể đặc hiệu và tế bào nhớ bền vững nhiều tháng/năm.",
        script: "Hệ miễn dịch lập tức sản xuất kháng thể đặc hiệu và tế bào nhớ B, T. Khi virus thật xâm nhập, đội quân này nhận mặt và khóa chặt nó ngay lập tức!",
        cards: ["Tế bào B tạo kháng thể bám khóa chặt gai virus", "Tế bào T tiêu diệt tế bào bị nhiễm nếu virus lọt vào", "Tế bào nhớ giúp phản ứng nhanh gấp bội khi gặp mầm bệnh thật"],
      },
    ],
  },
  {
    id: "atp_synthase",
    match: /atp\s*synthase/i,
    domain: "biology",
    keyFormula: "KEY: Dòng H+ quay rotor F0 -> F1 tổng hợp ADP + Pi -> ATP (~100 vòng/giây)",
    statPills: [["TỐC ĐỘ QUAY", "~100 vòng/giây"], ["SẢN LƯỢNG", "3 ATP / 1 vòng"], ["CƠ THỂ NGƯỜI", "~50 kg ATP/ngày"]],
    scenes: [
      {
        title: "1. Tuabin điện siêu nhỏ quay 100 vòng/giây trong ty thể!",
        purpose: "ATP Synthase là động cơ phân tử quay thật sự nhờ chênh lệch nồng độ ion H+.",
        script: "Bên trong mỗi ty thể có hàng nghìn động cơ phân tử ATP Synthase bé hơn sợi tóc 10.000 lần — đang quay tít tới 100 vòng mỗi giây!",
        cards: ["Nằm trên màng trong ty thể (và lục lạp ở thực vật)", "Chênh lệch ion H+ hai bên màng tạo lực đẩy như đập thủy điện", "Mỗi dòng H+ chảy qua làm trục rotor F0 quay cơ học thật sự"],
      },
      {
        title: "2. Ép cơ học ADP + Pi thành phân tử năng lượng ATP",
        purpose: "Trục quay γ làm biến dạng 3 tiểu đơn vị β trên đầu F1 để ép tạo 3 ATP mỗi vòng.",
        script: "Khi trục trung tâm xoay trong đầu F1, nó ép chặt phân tử ADP và gốc Photphat dính lại với nhau — cứ 1 vòng quay hoàn chỉnh tạo đúng 3 phân tử ATP!",
        cards: ["Đầu F1 có 3 vị trí xúc tác luân phiên: Mở -> Lỏng -> Chặt", "Năng lượng quay biến đổi hình dạng protein ép ADP + Pi -> ATP", "Hiệu suất chuyển hóa cơ–hóa lên tới gần 90%"],
      },
      {
        title: "3. Tái chế ~50 kg ATP mỗi ngày để nuôi từng nhịp tim!",
        purpose: "Cơ thể chỉ dự trữ ~50g ATP tại 1 thời điểm nhưng tái chế hơn 1.000 lần mỗi ngày.",
        script: "Cơ thể bạn chỉ giữ vài chục gam ATP mỗi lúc, nhưng ATP Synthase tái chế liên tục tới 50 kg ATP mỗi ngày để nuôi não bộ, cơ bắp và từng nhịp tim!",
        cards: ["ATP là 'đồng tiền năng lượng' chung của mọi sinh vật", "1 phân tử ATP được nạp và xả hàng nghìn lần mỗi ngày", "Ngưng tổng hợp ATP chỉ vài phút là tế bào cạn kiệt sự sống"],
      },
    ],
  },
  {
    id: "epigenetics",
    match: /epigenetics/i,
    domain: "biology",
    keyFormula: "KEY: DNA giữ nguyên  |  Methyl hóa (-CH3) => TẮT gen | Acetyl hóa => BẬT gen",
    statPills: [["TRÌNH TỰ DNA", "Không đổi 100%"], ["METHYL HÓA", "Khóa / Tắt gen"], ["ACETYL HÓA", "Mở xoắn / Bật gen"]],
    scenes: [
      {
        title: "1. Cùng 1 bộ DNA — Vì sao tế bào da khác hẳn tế bào não?",
        purpose: "Di truyền biểu sinh đóng vai trò công tắc bật/tắt gen mà không đổi một chữ DNA nào.",
        script: "Tế bào da và tế bào thần kinh dùng chung cùng một bộ DNA! Điều khiến chúng khác biệt là các 'công tắc' Biểu sinh quyết định gen nào được bật hay tắt!",
        cards: ["Bộ gen giống như 1 cuốn sách có 20.000 chương", "Biểu sinh gắn thẻ đánh dấu: chương nào đọc, chương nào khóa", "Không làm thay đổi trình tự chữ cái A–T–C–G của DNA"],
      },
      {
        title: "2. Hai cơ chế chính: Methyl hóa DNA & Cuộn xoắn Histone",
        purpose: "Nhóm -CH3 gắn lên DNA để khóa gen; nhóm Acetyl làm lỏng lõi Histone để mở đọc gen.",
        script: "Gắn nhóm Methyl (-CH3) lên vùng khởi động sẽ khóa chặt gen lại. Ngược lại, gắn nhóm Acetyl vào lõi Histone làm DNA giãn ra để máy đọc phiên mã!",
        cards: ["Methyl hóa DNA (-CH3): cuộn chặt -> TẮT biểu hiện gen", "Acetyl hóa Histone: nới lỏng chất nhiễm sắc -> BẬT gen", "Cặp song sinh cùng trứng lớn lên khác nhau nhờ dấu ấn này"],
      },
      {
        title: "3. Lối sống, Stress & Dinh dưỡng viết lại công tắc gen!",
        purpose: "Môi trường có thể đảo ngược các dấu ấn biểu sinh, mở hướng điều trị ung thư mới.",
        script: "Khác với đột biến DNA vĩnh viễn, dấu ấn biểu sinh có thể thay đổi theo giấc ngủ, dinh dưỡng và stress — mở ra liệu pháp thuốc 'bật lại' gen ức chế khối u!",
        cards: ["Môi trường, dinh dưỡng & stress ảnh hưởng trực tiếp dấu biểu sinh", "Có tính khả nghịch: nhiều dấu ấn có thể đảo ngược", "Thuốc biểu sinh giúp mở lại gen chống ung thư bị khóa oan"],
      },
    ],
  },

  // ── CHEMISTRY ────────────────────────────────────────────────────────────────────────
  {
    id: "catalyst_activation",
    match: /catalyst|activation\s*energy/i,
    domain: "chemistry",
    keyFormula: "KEY: k = A · e^(-Ea / RT)  |  Xúc tác hạ rào Ea => Phản ứng nhanh gấp triệu lần",
    statPills: [["RÀO CẢN Ea", "Giảm mạnh"], ["NĂNG LƯỢNG ΔH", "Không đổi"], ["XÚC TÁC", "Không bị tiêu hao"]],
    scenes: [
      {
        title: "1. Ngọn đồi năng lượng hoạt hóa Ea ngăn phản ứng xảy ra!",
        purpose: "Phân tử phải có đủ năng lượng vượt đỉnh Ea mới bẻ gãy liên kết cũ để phản ứng.",
        script: "Giữa chất đầu và sản phẩm luôn có một 'ngọn đồi' năng lượng hoạt hóa Ea. Rất ít phân tử đủ mạnh để leo qua nên phản ứng diễn ra cực kỳ chậm!",
        cards: ["Năng lượng hoạt hóa Ea là rào cản khởi phát phản ứng", "Theo phương trình Arrhenius: k = A · e^(-Ea / RT)", "Chỉ cần Ea hơi cao, tốc độ k giảm theo hàm mũ cực nhanh"],
      },
      {
        title: "2. Chất xúc tác đào đường hầm xuyên núi — hạ thấp Ea!",
        purpose: "Xúc tác mở một con đường phản ứng thay thế có rào cản Ea thấp hơn nhiều, giữ nguyên ΔH.",
        script: "Chất xúc tác không đẩy phân tử mạnh hơn — nó mở một con đường mới có đỉnh Ea thấp hơn hẳn! Nhờ hàm mũ Arrhenius, tốc độ vọt lên hàng triệu lần!",
        cards: ["Tạo trạng thái trung gian mới với đỉnh Ea thấp hơn nhiều", "Hiệu năng lượng đầu–cuối ΔH giữ nguyên 100%", "Sau phản ứng, chất xúc tác hoàn nguyên không hề hao hụt"],
      },
      {
        title: "3. Enzyme trong cơ thể & Bộ xúc tác ống xả ô tô",
        purpose: "Enzyme tiêu hóa ở 37°C; xúc tác Pt/Pd biến khí độc thành N2, CO2, H2O vô hại.",
        script: "Không có xúc tác sinh học Enzyme, tiêu hóa 1 bữa ăn sẽ mất hàng trăm năm! Trong công nghiệp, 90% hóa chất và bộ lọc khí thải ô tô đều nhờ chất xúc tác!",
        cards: ["Enzyme sinh học tăng tốc phản ứng tới 10⁶–10¹² lần ở 37°C", "Xúc tác Pt/Pd/Rh trong ống xả khử khí độc CO & NOx", "Quy trình Haber-Bosch dùng xúc tác sắt tạo phân bón nuôi thế giới"],
      },
    ],
  },
  {
    id: "solid_state_battery",
    match: /solid-?state\s*battery|lithium\s*ion/i,
    domain: "chemistry",
    keyFormula: "KEY: Anode Li kim loại | Điện phân rắn (Li+ đi qua) | Cathode oxit",
    statPills: [["MẬT ĐỘ NĂNG LƯỢNG", "~400–500 Wh/kg"], ["AN TOÀN", "Không lỏng dễ cháy"], ["SẠC NHANH", "10–80% ~10–15 phút"]],
    scenes: [
      {
        title: "1. Pin Li-ion thường dùng chất lỏng dễ cháy & dễ mọc gai!",
        purpose: "Chất điện phân lỏng hữu cơ dễ bắt lửa và không chặn được tinh thể nhánh cây (dendrite).",
        script: "Pin Lithium-ion hiện nay dùng dung dịch điện phân lỏng dễ cháy. Khi sạc nhanh, các 'gai kim loại' dendrite có thể đâm xuyên màng ngăn gây chập nổ!",
        cards: ["Pin truyền thống: Anode than chì + điện phân lỏng hữu cơ", "Mật độ năng lượng chạm trần ~250–300 Wh/kg", "Nhánh cây Lithium (Dendrite) gây đoản mạch & cháy pin"],
      },
      {
        title: "2. Pin thể rắn: Thay chất lỏng bằng gốm/sulfide dẫn ion Li+!",
        purpose: "Lớp điện phân rắn không cháy giúp dùng thẳng cực âm Lithium kim loại siêu đặc.",
        script: "Pin thể rắn thay dung dịch lỏng bằng lớp gốm hoặc sulfide rắn chỉ cho ion Li+ đi qua. Nhờ đó ta dùng được cực âm Lithium kim loại tăng dung lượng gần gấp đôi!",
        cards: ["Điện phân rắn (gốm oxit / sulfide / polymer) không bắt lửa", "Dùng được Anode Lithium kim loại thay vì than chì cồng kềnh", "Mật độ năng lượng tiềm năng đạt 400–500 Wh/kg"],
      },
      {
        title: "3. Thách thức sản xuất & Tương lai xe điện 1.000 km",
        purpose: "Cần giải bài toán tiếp xúc bề mặt rắn–rắn và giá thành để thương mại hóa đại trà.",
        script: "Pin thể rắn hứa hẹn xe điện chạy 1.000 km và sạc 15 phút. Thách thức còn lại là giữ tiếp xúc chặt khi pin giãn nở và hạ giá thành sản xuất hàng loạt!",
        cards: ["Ưu điểm: chịu nhiệt cao, ít chai pin, sạc siêu nhanh", "Khó khăn: trở kháng bề mặt rắn–rắn & giãn nở thể tích khi sạc", "Đang bước vào giai đoạn thử nghiệm thương mại cho xe điện"],
      },
    ],
  },
  {
    id: "hydrogen_bonding",
    match: /hydrogen\s*bonding/i,
    domain: "chemistry",
    keyFormula: "KEY: O(δ-) ··· H(δ+)  |  Nước đặc nhất ở 4°C => Băng nhẹ hơn nước 9%!",
    statPills: [["ĐẶC NHẤT Ở", "4°C (1.00 g/cm³)"], ["NƯỚC ĐÁ 0°C", "0.917 g/cm³ (Nổi!)"], ["ĐIỂM SÔI", "100°C (Bất thường)"]],
    scenes: [
      {
        title: "1. Phân tử nước hình chữ V 104.5° tạo nam châm tí hon!",
        purpose: "Oxy hút electron mạnh hơn Hydro nên nước phân cực tạo liên kết Hydro giữa các phân tử.",
        script: "Phân tử H2O gập góc 104.5° với đầu Oxy tích điện âm và hai đầu Hydro tích điện dương — biến mỗi giọt nước thành mạng lưới liên kết Hydro bền chặt!",
        cards: ["Góc liên kết H–O–H = 104.5° tạo lưỡng cực điện mạnh", "O(δ-) phân tử này hút chặt H(δ+) của phân tử bên cạnh", "Liên kết Hydro yếu hơn cộng hóa trị nhưng đông đảo vô cùng"],
      },
      {
        title: "2. Điều kỳ diệu: Nước đá NỔI vì mạng lục giác rỗng!",
        purpose: "Khi đóng băng ở 0°C, liên kết Hydro khóa nước thành tinh thể lục giác nở thể tích 9%.",
        script: "Hầu hết chất lỏng đông lại đều nặng hơn và chìm xuống. Riêng nước khi đóng băng xếp thành mạng tinh thể lục giác rỗng, nở ra 9% nên nhẹ hơn và nổi lên!",
        cards: ["Nước lỏng ở 4°C đạt khối lượng riêng lớn nhất (1.00 g/cm³)", "Đóng băng ở 0°C: cấu trúc lục giác rỗng => chỉ 0.917 g/cm³", "Lớp băng nổi đóng vai trò chăn cách nhiệt giữ ấm đáy hồ"],
      },
      {
        title: "3. Giữ sự sống trên Trái Đất & Dán chặt xoắn kép DNA!",
        purpose: "Liên kết Hydro giúp nước sôi ở 100°C (thay vì -80°C) và giữ ổn định protein, DNA.",
        script: "Không có liên kết Hydro, nước sẽ bốc hơi ở âm 80°C, đại dương đóng băng từ đáy lên và hai mạch xoắn kép DNA cũng chẳng thể dính vào nhau!",
        cards: ["Không có liên kết H: H2O sẽ sôi ở ~ -80°C như H2S!", "Sức căng bề mặt & mao dẫn đưa nước lên đỉnh cây cao 100m", "Giữ ổn định cấu trúc xoắn kép DNA (A=T, G≡C) & protein"],
      },
    ],
  },
  {
    id: "electrolysis_water",
    match: /electrolysis/i,
    domain: "chemistry",
    keyFormula: "KEY: 2H₂O(l) + Điện năng → 2H₂(k) + O₂(k)  |  Thế tối thiểu 1.23 V",
    statPills: [["TỈ LỆ KHÍ", "2 H₂ : 1 O₂"], ["ĐIỆN ÁP TỐI THIỂU", "1.23 V (lý thuyết)"], ["SẢN PHẨM", "Hydro Xanh sạch"]],
    scenes: [
      {
        title: "1. Dùng dòng điện một chiều xé đôi phân tử nước H₂O!",
        purpose: "Phản ứng tách nước thu nhiệt mạnh nên cần nguồn điện DC vượt quá thế phân giải 1.23 V.",
        script: "Phân tử nước cực kỳ bền vững. Nhưng khi đưa dòng điện một chiều vượt ngưỡng 1.23 V qua nước có chất điện ly, điện năng trực tiếp tách H2O thành khí Hydro và Oxy!",
        cards: ["Phương trình tổng: 2H₂O → 2H₂ (cực âm) + O₂ (cực dương)", "Nước tinh khiết dẫn điện kém → thêm ít chất điện ly", "Thế lý thuyết 1.23 V (thực tế ~1.8–2.0 V do quá thế)"],
      },
      {
        title: "2. Hai điện cực: Thể tích Hydro luôn GẤP ĐÔI Oxy!",
        purpose: "Cực âm Cathode khử H⁺ sinh 2 mol H₂; cực dương Anode oxy hóa H₂O sinh 1 mol O₂.",
        script: "Tại cực âm Cathode, electron đổ vào tạo bọt khí Hydro; tại cực dương Anode sinh ra khí Oxy — ống cực âm luôn thu được thể tích khí đúng gấp đôi cực dương!",
        cards: ["Cathode (-): 4H⁺ + 4e⁻ → 2H₂↑ (nhận electron)", "Anode (+): 2H₂O → O₂↑ + 4H⁺ + 4e⁻ (nhường electron)", "Tỉ lệ thể tích khí H₂ : O₂ chính xác bằng 2 : 1"],
      },
      {
        title: "3. Hydro Xanh & Tạo Oxy cho Trạm Vũ trụ ISS!",
        purpose: "Lưu trữ điện mặt trời/gió thành nhiên liệu Hydro sạch và nuôi phi hành gia ngoài không gian.",
        script: "Khi chạy bằng điện mặt trời hoặc điện gió, điện phân tạo ra 'Hydro Xanh' không phát thải carbon — và chính công nghệ này đang tạo Oxy thở trên Trạm Vũ trụ ISS!",
        cards: ["Hydro Xanh lưu trữ điện gió & điện mặt trời dư thừa", "Cung cấp Oxy hô hấp liên tục cho phi hành gia trên ISS", "Điện phân màng PEM đạt hiệu suất thương mại ~65–75%"],
      },
    ],
  },

  // ── ASTRONOMY ────────────────────────────────────────────────────────────────────────
  {
    id: "gravitational_lensing",
    match: /gravitational\s*lensing/i,
    domain: "astronomy",
    keyFormula: "KEY: θ_E = √(4GM / c² · D_ls / (D_l·D_s))  |  Vòng Einstein & Kính thiên văn vũ trụ",
    statPills: [["NGUYÊN NHÂN", "Cong Không-Thời gian"], ["HIỆN TƯỢNG", "Vòng Einstein"], ["KHÁM PHÁ", "Vật chất tối"]],
    scenes: [
      {
        title: "1. Khối lượng khổng lồ bẻ cong chính Không–Thời gian!",
        purpose: "Theo Tương đối rộng, ánh sáng đi thẳng theo đường trắc địa trên không-thời gian bị uốn cong.",
        script: "Ánh sáng không có khối lượng, nhưng thiên hà khổng lồ làm trũng cả tấm lưới không-thời gian. Tia sáng đi qua buộc phải uốn cong hệt như đi qua thấu kính!",
        cards: ["Tương đối rộng (Einstein 1915): vật chất uốn cong không gian", "Góc lệch ánh sáng gần vật khối lượng M: α = 4GM / (c²·b)", "Kiểm chứng lịch sử: nhật thực toàn phần 1919 (Eddington)"],
      },
      {
        title: "2. Vòng Einstein & Ảnh nhân bản của cùng 1 thiên hà!",
        purpose: "Khi nguồn sáng, thiên hà thấu kính và Trái Đất thẳng hàng, ảnh bị kéo thành vòng tròn sáng.",
        script: "Nếu thiên hà xa, cụm thiên hà chắn giữa và Trái Đất thẳng hàng, ánh sáng vòng quanh mọi phía tạo nên 'Vòng Einstein' — hoặc hiện ra 4 ảnh của cùng 1 chuẩn tinh!",
        cards: ["Thẳng hàng hoàn hảo => hiện ra Vòng Einstein sáng rực", "Hơi lệch trục => tách thành cung cong hoặc Chữ thập Einstein", "Phóng đại độ sáng hàng chục lần như kính lúp tự nhiên"],
      },
      {
        title: "3. Kính thiên văn tự nhiên soi Vật chất tối & Vũ trụ sơ khai!",
        purpose: "Độ bẻ cong ánh sáng giúp cân khối lượng vật chất tối vô hình và nhìn thiên hà 13 tỷ năm trước.",
        script: "Kính James Webb lợi dụng thấu kính hấp dẫn để chụp thiên hà cách đây hơn 13 tỷ năm, đồng thời 'cân' được cả vật chất tối vô hình trong vũ trụ!",
        cards: ["Đo góc bẻ cong => lập bản đồ Vật chất tối không phát sáng", "Kính James Webb quan sát thiên hà cổ đại siêu mờ", "Microlensing giúp săn ngoại hành tinh tối không cần ánh sao"],
      },
    ],
  },
  {
    id: "neutron_star_pulsar",
    match: /neutron\s*star|pulsar/i,
    domain: "astronomy",
    keyFormula: "KEY: L = I · ω = Hằng số  |  R ≈ 10–12 km, M ≈ 1.4–2 M_Sun, quay tới 716 vòng/s",
    statPills: [["BÁN KÍNH", "~10 – 12 km"], ["MẬT ĐỘ", "~10¹⁴ g/cm³"], ["TỐC ĐỘ QUAY", "Lên tới 716 Hz"]],
    scenes: [
      {
        title: "1. Nén khối lượng lớn hơn Mặt Trời vào quả cầu rộng 20 km!",
        purpose: "Sau vụ nổ siêu tân tinh, lõi sao sụp đổ ép proton và electron thành neutron siêu đặc.",
        script: "Khi sao khổng lồ phát nổ siêu tân tinh, lực hấp dẫn nghiền lõi sao nặng gấp 1.4 lần Mặt Trời vào một quả cầu chỉ rộng bằng một thành phố 20 km!",
        cards: ["Lực hấp dẫn ép electron + proton thành neutron siêu đặc", "1 thìa cà phê vật chất sao neutron nặng hàng trăm triệu tấn!", "Áp suất suy biến neutron chặn không cho sụp thành hố đen"],
      },
      {
        title: "2. Bảo toàn mô-men động lượng: Quay 700 vòng mỗi giây!",
        purpose: "Bán kính thu nhỏ hàng trăm nghìn lần nên tốc độ quay tăng vọt như vận động viên trượt băng.",
        script: "Giống vận động viên trượt băng khép tay lại, lõi sao thu nhỏ trăm nghìn lần nên xoay tít tới 716 vòng mỗi giây — quét hai chùm sóng vô tuyến như ngọn hải đăng!",
        cards: ["Bảo toàn mô-men động lượng: I₁·ω₁ = I₂·ω₂", "Từ trường cực mạnh (~10⁸–10¹⁵ Gauss) phóng 2 tia bức xạ ở cực", "Trục từ lệch trục quay => chớp nhịp đều đặn về Trái Đất"],
      },
      {
        title: "3. Đồng hồ vũ trụ chính xác ngang đồng hồ nguyên tử!",
        purpose: "Nhịp chớp mili-giây ổn định đến 10⁻¹⁵ giúp dò sóng hấp dẫn và dẫn đường tàu vũ trụ.",
        script: "Pulsar mili-giây phát nhịp đều đặn chính xác chẳng kém đồng hồ nguyên tử — giúp NASA định vị tàu vũ trụ và phát hiện sóng hấp dẫn nền của vũ trụ!",
        cards: ["Pulsar nhanh nhất PSR J1748-2446ad quay 716 vòng/giây", "Độ ổn định chu kỳ dùng dò sóng hấp dẫn (NANOGrav)", "Hệ thống XNAV dùng Pulsar làm 'GPS xuyên thiên hà'"],
      },
    ],
  },
  {
    id: "cosmic_microwave_background",
    match: /cosmic\s*microwave|big\s*bang/i,
    domain: "astronomy",
    keyFormula: "KEY: T_CMB = 2.725 K  |  Phát ra lúc t ≈ 380,000 năm (z ≈ 1100)",
    statPills: [["NHIỆT ĐỘ NAY", "2.725 K (-270.4°C)"], ["THỜI ĐIỂM", "380.000 năm sau BB"], ["ĐỘ LỆCH ΔT/T", "~10⁻⁵ (Mầm thiên hà)"]],
    scenes: [
      {
        title: "1. Bức ảnh 'em bé' của vũ trụ lúc mới 380.000 năm tuổi!",
        purpose: "Trước 380.000 năm, vũ trụ là sương mù plasma đục; khi nguội xuống 3000K ánh sáng mới thoát ra.",
        script: "380.000 năm sau Big Bang, vũ trụ nguội xuống 3.000 độ K để electron kết hợp với hạt nhân. Lớp sương mù tan biến, giải phóng luồng ánh sáng cổ xưa nhất!",
        cards: ["Tái kết hợp: Plasma đục -> Khí hydro trong suốt", "Hạt photon thoát tự do bay khắp vũ trụ suốt 13.8 tỷ năm", "Phát hiện tình cờ năm 1964 bởi Penzias & Wilson (Nobel 1978)"],
      },
      {
        title: "2. Vũ trụ giãn nở 1.100 lần — Ánh sáng nguội về 2.725 K!",
        purpose: "Sự giãn nở không gian kéo dài bước sóng ánh sáng từ hồng ngoại thành vi sóng lạnh 2.725 K.",
        script: "Khi không gian giãn nở gấp 1.100 lần trong 13.8 tỷ năm, luồng ánh sáng nóng rực ngày ấy bị kéo giãn thành sóng vi ba lạnh giá đúng 2.725 độ Kelvin!",
        cards: ["Dịch chuyển đỏ vũ trụ z ≈ 1100 kéo dài bước sóng 1.100 lần", "Phổ bức xạ vật đen hoàn hảo nhất từng đo trong tự nhiên", "Đo chính xác bởi các vệ tinh COBE, WMAP và Planck"],
      },
      {
        title: "3. Gợn sóng 1 phần 100.000 là hạt giống của mọi thiên hà!",
        purpose: "Chênh lệch nhiệt độ tí hon ΔT/T ≈ 10⁻⁵ cho biết thành phần vật chất của vũ trụ.",
        script: "Những đốm xanh–đỏ trên bản đồ CMB chỉ lệch vài chục phần triệu độ, nhưng chính chúng là hạt giống hấp dẫn kết tụ thành mọi ngôi sao và dải Ngân Hà!",
        cards: ["Độ bất đẳng hướng ΔT/T ≈ 10⁻⁵ tạo nên mạng lưới vũ trụ", "Tiết lộ vũ trụ gồm: ~5% thường, ~27% tối, ~68% năng lượng tối", "Bằng chứng vững chắc nhất cho mô hình Big Bang"],
      },
    ],
  },
  {
    id: "lagrange_points",
    match: /lagrange\s*point/i,
    domain: "astronomy",
    keyFormula: "KEY: F_MặtTrời + F_TráiĐất = m · ω² · r  |  5 điểm cân bằng L1–L5",
    statPills: [["SỐ ĐIỂM", "5 điểm (L1 – L5)"], ["JAMES WEBB", "Điểm L2 (1.5M km)"], ["ỔN ĐỊNH TỰ NHIÊN", "L4 & L5 (Góc 60°)"]],
    scenes: [
      {
        title: "1. 'Bãi đỗ xe giữa không gian' nơi lực hấp dẫn cân bằng!",
        purpose: "Trong bài toán 3 vật thể quay quanh nhau, tồn tại 5 điểm vật nhỏ quay đồng bộ cùng Trái Đất.",
        script: "Giữa Mặt Trời và Trái Đất có đúng 5 điểm đặc biệt — gọi là điểm Lagrange — nơi lực hút của cả hai cộng lực ly tâm giữ vệ tinh quay đồng bộ gần như không tốn nhiên liệu!",
        cards: ["Lực hút Mặt Trời + Trái Đất = Lực hướng tâm quỹ đạo 1 năm", "L1, L2, L3 nằm thẳng hàng (ổn định yếu, cần chỉnh nhẹ)", "L4, L5 tạo tam giác đều 60° — ổn định tự nhiên vĩnh viễn"],
      },
      {
        title: "2. Tại sao kính James Webb 'đóng quân' ở điểm L2?",
        purpose: "Cách Trái Đất 1.5 triệu km phía bóng tối, L2 cho phép che nắng 1 hướng duy nhất ở -233°C.",
        script: "Ở điểm L2 cách Trái Đất 1.5 triệu km, cả Mặt Trời, Trái Đất và Mặt Trăng luôn ở cùng một phía — giúp tấm khiên 5 lớp của James Webb giữ kính lạnh âm 233°C!",
        cards: ["L2 nằm phía ngoài Trái Đất, cách 1.5 triệu km", "Tấm chắn nắng 5 lớp che sạch nhiệt từ Mặt Trời & Trái Đất", "Kính JWST quay quỹ đạo Halo quanh L2 để luôn nhận pin mặt trời"],
      },
      {
        title: "3. L1 canh bão Mặt Trời & Hàng nghìn tiểu hành tinh ở L4/L5",
        purpose: "Vệ tinh SOHO/DSCOVR đặt tại L1; các tiểu hành tinh Trojan tụ tập tự nhiên ở L4, L5.",
        script: "Vệ tinh ở L1 báo trước bão Mặt Trời cho Trái Đất sớm 1 tiếng; còn ở L4, L5 của Sao Mộc, hàng nghìn tiểu hành tinh Trojan đã 'đỗ xe' tự nhiên hàng tỷ năm!",
        cards: ["L1 (giữa Mặt Trời & Trái Đất): đài canh bão Mặt Trời SOHO", "L2: Kính James Webb, Euclid, Gaia quan sát vũ trụ sâu", "L4 & L5 Sao Mộc: hàng nghìn tiểu hành tinh nhóm Trojan"],
      },
    ],
  },

  // ── CRYPTOGRAPHY ─────────────────────────────────────────────────────────────────────
  {
    id: "diffie_hellman",
    match: /diffie-?hellman|key\s*exchange/i,
    domain: "cryptography",
    keyFormula: "KEY: A = g^a mod p, B = g^b mod p  =>  K = B^a ≡ A^b ≡ g^(ab) mod p",
    statPills: [["BÍ MẬT CHUNG", "g^(ab) mod p"], ["BÀI TOÁN KHÓ", "Logarit rời rạc"], ["ỨNG DỤNG", "TLS 1.3 / HTTPS"]],
    scenes: [
      {
        title: "1. Tạo chung mật khẩu giữa đám đông mà kẻ nghe lén chịu thua!",
        purpose: "Alice và Bob thống nhất 1 khóa bí mật qua kênh công khai không cần gặp mặt trước.",
        script: "Làm sao hai người thống nhất một mật khẩu chung khi mọi tin nhắn đều bị nghe lén? Diffie-Hellman giải bài toán này giống hệt phép pha màu không thể tách ngược!",
        cards: ["Công khai cùng màu gốc (g, p) cho cả thế giới biết", "Alice chọn bí mật a, Bob chọn bí mật b — giữ kín tuyệt đối", "Chỉ gửi hỗn hợp công khai A = g^a mod p và B = g^b mod p"],
      },
      {
        title: "2. Phép mũ đồng dư: (g^b)^a = (g^a)^b = g^(ab) mod p!",
        purpose: "Tính lũy thừa theo modulo mất mili-giây, nhưng giải ngược logarit rời rạc gần như bất khả thi trên máy tính cổ điển.",
        script: "Alice lấy B nhận được nâng mũ a; Bob lấy A nâng mũ b. Cả hai thu được đúng một khóa chung g mũ (a·b) mod p, còn kẻ nghe lén bó tay trước logarit rời rạc!",
        cards: ["Alice tính: K = B^a mod p = g^(ab) mod p", "Bob tính: K = A^b mod p = g^(ab) mod p (trùng khớp 100%!)", "Kẻ nghe lén biết g, p, g^a, g^b nhưng không tìm nổi a, b"],
      },
      {
        title: "3. ECDHE trong HTTPS & Bảo mật chuyển tiếp (Forward Secrecy)",
        purpose: "Mỗi phiên duyệt web sinh cặp khóa tạm mới; lộ khóa dài hạn vẫn không giải được quá khứ.",
        script: "Mỗi lần bạn mở trang HTTPS, trình duyệt chạy phiên bản Đường cong Elliptic (ECDHE) sinh khóa tạm riêng — bảo vệ trọn vẹn mọi kết nối Internet hiện đại!",
        cards: ["Nền tảng bắt tay bảo mật TLS 1.3 / HTTPS / SSH / Signal", "Forward Secrecy: khóa phiên xóa ngay sau khi ngắt kết nối", "Cần kết hợp chữ ký số (CA) để chống tấn công xen giữa MITM"],
      },
    ],
  },
  {
    id: "zero_knowledge_proof",
    match: /zero\s*knowledge|\bzkp\b/i,
    domain: "cryptography",
    keyFormula: "KEY: Hoàn chỉnh (Completeness) + Vững chắc (Soundness) + Không tiết lộ (ZK)",
    statPills: [["3 TÍNH CHẤT", "Đủ · Chắc · 0 Lộ"], ["XÁC MINH", "Vài mili-giây"], ["ỨNG DỤNG", "zk-SNARK / Rollup"]],
    scenes: [
      {
        title: "1. Chứng minh bạn biết mật khẩu mà KHÔNG HỀ NÓI NÓ RA!",
        purpose: "Bằng chứng không tiết lộ (ZKP) thuyết phục người kiểm tra mà không lộ 1 bit thông tin bí mật.",
        script: "Tưởng tượng hang động chữ U có cửa khóa bí mật ở đáy. Bạn chứng minh mình biết mã mở cửa bằng cách đi ra đúng lối người kiểm tra gọi tên — mà không hề lộ mã!",
        cards: ["Prover (Người chứng minh) biết bí mật w mà không tiết lộ", "Verifier (Người kiểm tra) đặt thử thách ngẫu nhiên", "Đoán mò 1 vòng ăn may 50%; qua 20 vòng xác suất gian < 1/1.000.000"],
      },
      {
        title: "2. Ba trụ cột toán học của Zero-Knowledge Proof",
        purpose: "Người thật luôn vượt qua; kẻ gian gần như không thể lừa; người kiểm tra không học thêm gì.",
        script: "Một giao thức ZKP chuẩn phải đảm bảo 3 tính chất: người nói thật luôn thắng, kẻ gian không thể giả mạo, và người kiểm tra không suy ra được chút bí mật nào!",
        cards: ["Completeness: biết bí mật thật => luôn chứng minh thành công", "Soundness: không biết bí mật => xác suất gian lận gần bằng 0", "Zero-Knowledge: bản chứng minh không rò rỉ thông tin về bí mật"],
      },
      {
        title: "3. Từ Xác minh tuổi kín đáo đến zk-Rollup mở rộng Blockchain",
        purpose: "zk-SNARK / zk-STARK nén hàng nghìn giao dịch thành 1 bằng chứng nhỏ gọn vài trăm byte.",
        script: "Công nghệ zk-SNARK cho phép chứng minh bạn đủ 18 tuổi mà không lộ ngày sinh, và nén hàng nghìn giao dịch Blockchain thành một bằng chứng vài trăm byte xác minh tức thì!",
        cards: ["Xác minh danh tính / số dư mà giữ kín dữ liệu cá nhân", "zk-Rollup tăng tốc Ethereum gấp trăm lần với bằng chứng toán học", "zk-STARK không cần bước thiết lập tin cậy & kháng lượng tử"],
      },
    ],
  },
  {
    id: "elliptic_curve_crypto",
    match: /elliptic\s*curve|\becc\b/i,
    domain: "cryptography",
    keyFormula: "KEY: y² = x³ + ax + b (mod p)  |  Q = k · G  (256-bit ECC ≈ 3072-bit RSA)",
    statPills: [["KHÓA ECC", "256-bit (Siêu gọn)"], ["TƯƠNG ĐƯƠNG RSA", "3072-bit (12x dài)"], ["ỨNG DỤNG", "Bitcoin & TLS 1.3"]],
    scenes: [
      {
        title: "1. Phép 'nhảy bi-a' kỳ diệu trên đường cong y² = x³ + ax + b!",
        purpose: "Kẻ đường thẳng qua 2 điểm P, Q cắt đường cong tại điểm thứ 3 rồi lật đối xứng để định nghĩa P + Q.",
        script: "Trên đường cong Elliptic, cộng hai điểm P và Q là vẽ đường thẳng đi qua chúng, tìm giao điểm thứ ba rồi lật qua trục hoành — tạo thành phép toán nhóm cực chắc!",
        cards: ["Phương trình Weierstrass: y² ≡ x³ + ax + b (mod p)", "Phép cộng điểm P + Q và nhân đôi 2P bằng tiếp tuyến", "Nhân vô hướng Q = k · G: nhảy k bước từ điểm sinh G"],
      },
      {
        title: "2. Cửa sập 1 chiều: Tính k·G mất 1 ms, tìm ngược k mất tỷ năm!",
        purpose: "Bài toán Logarit rời rạc trên đường cong Elliptic (ECDLP) khó hơn phân tích thừa số RSA nhiều.",
        script: "Cho khóa bí mật k, tính khóa công khai Q = k nhân G chỉ tốn 1 mili-giây. Nhưng biết Q và G mà tìm ngược số lần nhảy k thì siêu máy tính cũng bó tay!",
        cards: ["Nhân nhanh Double-and-Add tính k·G chỉ trong ~256 bước", "Tìm k từ Q = k·G (ECDLP) tốn độ phức tạp hàm mũ O(√n)", "Khóa ECC 256-bit đạt độ an toàn ngang khóa RSA 3072-bit!"],
      },
      {
        title: "3. Khóa nhỏ gấp 12 lần — Bảo vệ Bitcoin, SSH & Điện thoại!",
        purpose: "Tiết kiệm băng thông, pin và CPU cho thiết bị di động, IoT và ví tiền mã hóa.",
        script: "Vì khóa ngắn hơn RSA tới 12 lần mà bảo mật ngang ngửa, ECC (như secp256k1 và Curve25519) bảo vệ chữ ký Bitcoin, iMessage, SSH và gần như mọi trang HTTPS!",
        cards: ["secp256k1 ký giao dịch Bitcoin & Ethereum", "Curve25519 / Ed25519 siêu nhanh trong SSH, Signal & TLS 1.3", "Chạy mượt trên chip thẻ ngân hàng và thiết bị IoT pin nhỏ"],
      },
    ],
  },
  {
    id: "merkle_tree",
    match: /merkle\s*tree/i,
    domain: "cryptography",
    keyFormula: "KEY: H_cha = SHA-256(H_trái || H_phải)  |  Chứng minh Merkle: O(log2 N)",
    statPills: [["BẰNG CHỨNG", "Chỉ O(log2 N) băm"], ["1 TRIỆU GIAO DỊCH", "Chỉ cần 20 mã băm"], ["ỨNG DỤNG", "Bitcoin / Git / IPFS"]],
    scenes: [
      {
        title: "1. Đổi đúng 1 dấu phẩy — Gốc Merkle nổ tung lập tức!",
        purpose: "Băm từng khối dữ liệu ở lá, rồi ghép đôi băm dần lên cho đến đúng 1 Merkle Root duy nhất.",
        script: "Cây Merkle băm từng giao dịch thành mã SHA-256, rồi ghép từng cặp băm ngược lên đỉnh tạo 1 dấu vân tay Merkle Root. Sửa dù chỉ 1 bit ở đáy, gốc trên đỉnh đổi hoàn toàn!",
        cards: ["Lá cây: mã băm SHA-256 của từng giao dịch / khối tệp", "Nút cha = SHA-256(băm con trái + băm con phải)", "Merkle Root ở đỉnh tóm gọn toàn vẹn hàng triệu bản ghi"],
      },
      {
        title: "2. Xác minh 1 giao dịch trong 1 triệu bản ghi chỉ bằng 20 mã băm!",
        purpose: "Merkle Proof chỉ cần log2(N) nút anh em dọc đường lên gốc thay vì tải toàn bộ dữ liệu.",
        script: "Muốn kiểm tra 1 giao dịch trong 1 triệu giao dịch? Bạn không cần tải cả triệu bản ghi — chỉ cần đúng 20 mã băm anh em (log2 của 1 triệu) để đối chiếu với Merkle Root!",
        cards: ["Đường dẫn Merkle Proof chỉ gồm log2(N) mã băm anh em", "1.000.000 giao dịch => chỉ cần ~20 mã băm (~640 byte!)", "Kiểm tra độc lập trong vài micro-giây trên điện thoại"],
      },
      {
        title: "3. Trụ cột toàn vẹn dữ liệu của Bitcoin, Git & BitTorrent",
        purpose: "Cho phép ví nhẹ SPV kiểm tra giao dịch và đồng bộ file phân tán phát hiện lỗi tức thì.",
        script: "Nhờ cây Merkle, ví điện thoại xác minh giao dịch Bitcoin mà không tải hàng trăm GB chuỗi khối — và Git, IPFS, BitTorrent cũng dùng nó phát hiện file hỏng ngay lập tức!",
        cards: ["Bitcoin SPV: xác minh giao dịch chỉ với block header 80 byte", "Git dùng Merkle DAG lưu toàn bộ lịch sử mã nguồn không thể sửa lén", "BitTorrent / IPFS tải song song từng mảnh và kiểm băm tức thì"],
      },
    ],
  },

  // ── MYTH VS. FACT VIRAL FORMAT ───────────────────────────────────────────────────────
  {
    id: "iss_microgravity_myth",
    match: /iss\s*microgravity|microgravity\s*myth|zero\s*gravity\s*myth|kh[oô]ng\s*tr[oọ]ng\s*l[uự]c.*iss|tr[oọ]ng\s*l[uự]c\s*tr[eê]n\s*iss/i,
    domain: "astronomy",
    contentFormat: "myth_vs_fact",
    diagramType: "concept_map",
    viralHookLines: ["Không trọng lực trên ISS? SAI!", "Trái Đất vẫn hút mạnh tới 89%!"],
    hookNarration: "Không trọng lực trên ISS? SAI!",
    keyFormula: "KEY: g(h) = g₀ · (R / (R + h))² ≈ 8.69 m/s² (89% g₀)  |  v_quỹ đạo ≈ 7.66 km/s",
    statPills: [["LỰC HÚT Ở 400 KM", "≈ 89% mặt đất"], ["TỐC ĐỘ ISS", "7.66 km/s"], ["BẢN CHẤT", "Rơi tự do liên tục"]],
    scenes: [
      {
        title: "1. Lầm tưởng: Ngoài vũ trụ không có trọng lực?",
        purpose: "Ở độ cao 400 km của trạm ISS, lực hấp dẫn Trái Đất vẫn mạnh khoảng 89% mặt đất.",
        script: "Không trọng lực trên ISS? SAI! Ở độ cao 400 km, lực hút Trái Đất vẫn còn tới 89% so với mặt đất, tức khoảng 8.69 m/s²!",
        cards: ["Lầm tưởng: phi hành gia bay vì hết trọng lực", "Sự thật: ở 400 km, g(h) ≈ 8.69 m/s² (89% mặt đất)", "Công thức: g(h) = g₀ · (R / (R + h))² với R = 6371 km"],
      },
      {
        title: "2. Sự thật: Trạm ISS đang RƠI TỰ DO liên tục!",
        purpose: "ISS bay ngang 7.66 km/s nên rơi trượt vòng quanh độ cong Trái Đất mà không chạm đất.",
        script: "Phi hành gia lơ lửng vì cả trạm ISS và người đều đang rơi tự do cùng nhau! Nhờ bay ngang 7.66 km/s, trạm luôn rơi trượt theo độ cong Trái Đất!",
        cards: ["ISS bay ngang cực nhanh: 7.66 km/s (27.600 km/h)", "Trạm rơi về Trái Đất đúng bằng độ cong bề mặt hành tinh", "Cả trạm và người cùng rơi => trạng thái vi trọng lực"],
      },
      {
        title: "3. Thử nghiệm thang máy & Quỹ đạo Mặt Trăng",
        purpose: "Giống thang máy rơi tự do hay Mặt Trăng quay quanh Trái Đất, mọi quỹ đạo đều là rơi tự do.",
        script: "Y hệt cảm giác bay lên khi thang máy rơi tự do, Mặt Trăng cũng đang rơi quanh Trái Đất mỗi ngày — không phải hết trọng lực, mà là quỹ đạo rơi vĩnh cửu!",
        cards: ["Cơ chế giống hệt trạng thái lơ lửng trong thang máy rơi tự do", "Mặt Trăng cách 384.400 km vẫn chịu lực hút giữ trên quỹ đạo", "Thuật ngữ chuẩn: Vi trọng lực, không phải không trọng lực"],
      },
    ],
  },
];

export function findCuratedStemSpec(topicOrTitle: string): CuratedStemTopicSpec | null {
  const probe = String(topicOrTitle || "").trim();
  if (!probe) return null;
  for (const spec of CURATED_STEM_REGISTRY) {
    if (spec.match.test(probe)) return spec;
  }
  return null;
}

export function findCuratedStemSceneByKey(
  sceneKey: string | undefined
): { spec: CuratedStemTopicSpec; sceneIndex: number; scene: CuratedStemSceneSpec } | null {
  if (!sceneKey) return null;
  const m = /^curated_stem_([a-z0-9_]+)_([0-2])$/.exec(sceneKey);
  if (!m) return null;
  const spec = CURATED_STEM_REGISTRY.find((s) => s.id === m[1]);
  if (!spec) return null;
  const idx = Number(m[2]);
  const scene = spec.scenes[idx];
  return scene ? { spec, sceneIndex: idx, scene } : null;
}
