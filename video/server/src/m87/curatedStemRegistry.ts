/** SINGULARITY_VIRAL_FORMATS — myth_vs_fact / quiz_reveal / surprising_number balance */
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
  | "vein_skin"
  | "body_heat"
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
  everest_boiling_myth: "concept_map",
  goldfish_memory_myth: "concept_map",
  brain_ten_percent_myth: "concept_map",
  lightning_twice_myth: "concept_map",
  glass_liquid_myth: "concept_map",
  seasons_distance_myth: "concept_map",
  dark_side_moon_myth: "concept_map",
  sugar_hyper_myth: "concept_map",
  microwave_radiation_myth: "concept_map",
  vacuum_fall_quiz: "concept_map",
  paper_fold_moon_quiz: "concept_map",
  birthday_paradox_quiz: "concept_map",
  hot_water_freeze_quiz: "concept_map",
  sound_in_space_quiz: "concept_map",
};

export function resolveCuratedDiagramType(spec: CuratedStemTopicSpec | null): CuratedDiagramType {
  // Only the Huffman spec may draw the Huffman tree. Everything else without a dedicated
  // archetype gets the generic concept map (previously it silently drew a fixed Huffman
  // tree with invented "A:45%" data on about half of all autonomous topics).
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
  everest_boiling_myth: "Lầm tưởng: Nước Luôn Sôi Ở 100°C?",
  goldfish_memory_myth: "Lầm tưởng: Cá Vàng Chỉ Nhớ 3 Giây?",
  brain_ten_percent_myth: "Lầm tưởng: Chỉ Dùng 10% Não Bộ?",
  lightning_twice_myth: "Lầm tưởng: Sét Không Đánh 2 Lần?",
  glass_liquid_myth: "Lầm tưởng: Kính Là Chất Lỏng?",
  seasons_distance_myth: "Lầm tưởng: Hè Nóng Vì Gần Mặt Trời?",
  dark_side_moon_myth: "Lầm tưởng: Mặt Tối Của Mặt Trăng?",
  sugar_hyper_myth: "Lầm tưởng: Ăn Đường Gây Tăng Động?",
  microwave_radiation_myth: "Lầm tưởng: Lò Vi Sóng Gây Phóng Xạ?",
  vacuum_fall_quiz: "Thử thách: Bi Sắt Hay Lông Vũ Rơi Trước?",
  paper_fold_moon_quiz: "Thử thách: Gấp Giấy 42 Lần Dày Tới Đâu?",
  birthday_paradox_quiz: "Thử thách: Bao Nhiêu Người Trùng Sinh Nhật?",
  hot_water_freeze_quiz: "Thử thách: Nước Ấm Đông Nhanh Hơn?",
  sound_in_space_quiz: "Thử thách: Vụ Nổ Vũ Trụ Kêu To Cỡ Nào?",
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
  atp_synthase: ["Dòng proton H+ quay rotor", "Tổng hợp ≈ 100 ATP/giây"],
  mrna_vaccine: ["mRNA -> Ribosome dịch mã", "Tạo kháng thể miễn dịch"],
  epigenetics: ["Chuỗi DNA giữ nguyên", "Công tắc Methyl / Acetyl"],
  solid_state_battery: ["Điện phân rắn gốm/sulfide", "Chặn nhánh cây Dendrite"],
  hydrogen_bonding: ["Liên kết Hydro O-H...O", "Mạng tinh thể băng rỗng"],
  electrolysis_water: ["2H₂O + Điện năng", "Cathode H₂ | Anode O₂"],
  nuclear_fusion: ["Deuterium + Tritium", "Heli-4 + 17.6 MeV"],
  bernoulli_principle: ["Mặt trên: v nhanh -> P thấp", "Chênh áp tạo Lực nâng"],
  neutron_star_pulsar: ["Sao Neutron quay cực nhanh", "Chùm bức xạ Pulsar"],
  iss_microgravity_myth: ["Độ cao 400 km: g ≈ 89%", "Rơi tự do liên tục 7.66 km/s"],
  everest_boiling_myth: ["Đỉnh Everest: 0.33 atm", "Nước sôi chỉ ở ≈ 68–70°C"],
  goldfish_memory_myth: ["Thí nghiệm huấn luyện cá vàng", "Ghi nhớ nhiều tháng liền"],
  brain_ten_percent_myth: ["Não chiếm 2% khối lượng", "Tiêu thụ 20% năng lượng cơ thể"],
  lightning_twice_myth: ["Cột thu lôi hút tia sét", "Empire State: ≈ 25 lần/năm"],
  glass_liquid_myth: ["Chất rắn vô định hình", "Không chảy ở nhiệt độ phòng"],
  seasons_distance_myth: ["Trục Trái Đất nghiêng 23.44°", "Góc chiếu nắng quyết định mùa"],
  dark_side_moon_myth: ["Khóa thủy triều 27.3 ngày", "Cả hai mặt đều đón nắng"],
  sugar_hyper_myth: ["23 thử nghiệm mù đôi", "Đường không gây tăng động"],
  microwave_radiation_myth: ["Vi sóng 2.45 GHz không ion hóa", "Chỉ làm rung phân tử nước"],
  vacuum_fall_quiz: ["Chân không: không lực cản", "Gia tốc g = 9.81 m/s² như nhau"],
  paper_fold_moon_quiz: ["Lũy thừa 2^42 lần gấp", "Độ dày ≈ 439.800 km > Mặt Trăng"],
  birthday_paradox_quiz: ["23 người = 253 cặp ghép", "Xác suất trùng đạt 50.7%"],
  hot_water_freeze_quiz: ["Hiệu ứng Mpemba đặc thù", "Bay hơi + đối lưu + siêu lạnh"],
  sound_in_space_quiz: ["Chân không vũ trụ: 0 hạt khí", "Sóng âm không thể lan truyền"],
  tongue_taste_map_myth: ["Thụ thể T1R/T2R khắp lưỡi", "Bản đồ vùng vị = đơn giản hóa sai"],
  swallow_spiders_myth: ["Giấc ngủ: nuốt nhện? Không", "Nhện tránh rung động người"],
  mirror_left_right_quiz: ["Phản xạ: đảo trước ↔ sau", "Trái/phải là ảo giác quay người"],
  light_earth_laps_number: ["c ≈ 3×10⁸ m/s", "≈ 7.5 vòng Trái Đất / giây"],
  bee_wingbeat_number: ["Ong mật ≈ 230 Hz", "Tiếng vo ve = tần số cánh"],
  human_atoms_number: ["≈ 7×10²⁷ nguyên tử", "N = n · N_A từ khối lượng mol"],
  dna_length_number: ["DNA 1 tế bào ≈ 2 m", "Cuộn trong nhân micromet"],
  heart_daily_volume_number: ["≈ 7.500 L máu / ngày", "CO × nhịp × thể tích nhát đập"],
  neutron_star_teaspoon_number: ["ρ ≈ mật độ hạt nhân", "1 thìa ≈ 110 triệu tấn"],
  speed_of_sound_number: ["Không khí 20°C ≈ 343 m/s", "v ≈ √(γRT/M)"],
  avogadro_number: ["N_A ≈ 6.022×10²³ / mol", "1 mol = đúng N_A thực thể"],
  ice_floats_quiz: ["Băng: mạng H-bond rỗng", "ρ_băng < ρ_nước lỏng"],
  blood_blue_veins_myth: ["Máu luôn đỏ (Hb-O₂/deoxy)", "Da + tán xạ làm tĩnh mạch xanh"],
  earth_spin_equator_number: ["v = 2πR/T tại xích đạo", "≈ 1.670 km/h (bạn đang 'bay')"],
  lightning_hotter_sun_quiz: ["Kênh sét ≈ 30.000 K", "Nóng hơn quang cầu Mặt Trời"],
  chameleon_camouflage_myth: ["Đổi màu ≠ chỉ ngụy trang", "Tín hiệu xã hội + nhiệt + tâm trạng"],
  nerve_signal_speed_number: ["Sợi myelin: tới ≈ 100 m/s", "Nhanh hơn xe trong phố"],
  human_blink_rate_number: ["Chớp mắt ≈ 15–20 lần/phút", "Phản xạ bảo vệ giác mạc"],
  ice_vs_water_colder_quiz: ["T = 0°C giống nhau", "Đá 'lạnh hơn' vì ΔH nóng chảy"],
  bats_blind_myth: ["Dơi có mắt + siêu âm", "Echolocation ≠ mù hoàn toàn"],
  salt_boiling_point_quiz: ["ΔT_b = K_b · m", "Muối nâng điểm sôi (nhẹ)"],
  sneeze_speed_number: ["Hắt xì ≈ 160 km/h", "Phản xạ bảo vệ đường thở"],
  heat_loss_head_myth: ["Mất nhiệt tỷ lệ diện tích", "Đầu ≠ mất hầu hết nhiệt"],
  metal_colder_wood_quiz: ["Cùng T — dẫn nhiệt khác", "Kim loại rút nhiệt tay nhanh"],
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
    statPills: [["TỐC ĐỘ", "O(k) — ≈1 ms"], ["ÂM TÍNH GIẢ", "0% (Tuyệt đối)"], ["BỘ NHỚ", "Giảm > 90% RAM"]],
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
        script: "Khi kiểm tra: hễ 1 bit bằng 0 thì chắc chắn 100% chưa tồn tại. Nếu cả k bit đều 1, có thể tồn tại với tỉ lệ nhầm rất nhỏ (≈1%).",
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
    keyFormula: "KEY: Dữ liệu di chuyển khi thêm/bớt server ≈ K / N (thay vì ≈(N-1)/N)",
    statPills: [["HASH % N CŨ", "Lệch ≈(N-1)/N"], ["CONSISTENT HASH", "Chỉ dời ≈K/N"], ["VIRTUAL NODES", "Cân bằng tải"]],
    scenes: [
      {
        title: "1. Thảm họa hash(key) % N khi 1 server chết!",
        purpose: "Khi đổi N thành N-1, đa số khóa (tới ≈(N-1)/N) đổi vị trí làm sập cache hàng loạt.",
        script: "Nếu chia dữ liệu bằng hash(key) chia lấy dư N, chỉ cần 1 máy chủ sập là tới 75–90% khóa bị lệch chỗ — gây bão truy vấn vào database!",
        cards: ["Đổi hash(key) % 4 sang % 3 làm lệch tới 75% số khóa", "Với N máy, thêm hoặc bớt 1 máy làm xáo trộn ≈(N-1)/N cache", "Hàng triệu request dội thẳng vào DB gây sập dây chuyền"],
      },
      {
        title: "2. Vòng băm 0..2^32-1: Dữ liệu đi theo chiều kim đồng hồ",
        purpose: "Cả server lẫn khóa đều băm lên cùng 1 vòng tròn; khóa thuộc về server gần nhất.",
        script: "Consistent Hashing đặt cả server lẫn khóa lên vòng tròn băm. Mỗi khóa chạy theo chiều kim đồng hồ tới server đầu tiên nó gặp!",
        cards: ["Băm cả Server và Key lên vòng 0 đến 2^32 - 1", "Mỗi Key thuộc về Server gần nhất theo chiều kim đồng hồ", "Xóa 1 Server chỉ ảnh hưởng trung bình ≈1/N lượng khóa lân cận"],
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
    statPills: [["CÔNG THỨC", "π ≈ 4·(N_in/N)"], ["HỘI TỤ", "Sai số ≈ 1/√N"], ["ỨNG DỤNG", "Tài chính & Vật lý"]],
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
        cards: ["Kiểm tra nhanh từng điểm: x² + y² <= 1", "N = 10.000 => sai số ≈0.01; N = 1.000.000 => ≈0.001", "Muốn chính xác gấp 10 lần cần tăng mẫu gấp 100 lần"],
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
        cards: ["Màu sắc ngoài rìa phản ánh số bước trước khi thoát |z| > 2", "Ranh giới có cấu trúc tự đồng dạng ở mọi tỷ lệ phóng đại", "Đường biên dài vô hạn bao quanh diện tích hữu hạn (≈1.506)"],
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
    keyFormula: "KEY: f' = f · (v + v_o) / (v - v_s)  |  Tiến lại gần, ≈ 343 m/s",
    statPills: [["LAO TỚI", "Sóng nén -> Cao"], ["CHẠY XA", "Sóng giãn -> Trầm"], ["VŨ TRỤ", "Dịch đỏ Redshift"]],
    scenes: [
      {
        title: "1. Xe cứu thương lao tới cao vút, chạy qua liền trầm xuống!",
        purpose: "Nguồn phát chuyển động làm nén các mặt sóng phía trước và kéo giãn phía sau.",
        script: "Khi xe cứu thương chạy về phía bạn, các vòng sóng âm bị nén sát lại, tần số tăng cao. Vừa chạy qua, sóng bị giãn ra, tiếng còi trầm hẳn xuống!",
        cards: ["Nguồn tiến gần: bước sóng λ co ngắn => tần số f tăng (cao)", "Nguồn đi xa: bước sóng λ kéo dài => tần số f giảm (trầm)", "Tốc độ truyền âm trong không khí vẫn giữ ≈ 343 m/s"],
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
        purpose: "Không hiệu chỉnh thuyết tương đối, GPS sẽ lệch tới ≈11 km chỉ sau 1 ngày.",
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
        cards: ["Lực đẩy tĩnh điện Coulomb ngăn hạt nhân lại gần", "Nung Plasma ≈150 triệu °C (gấp 10x tâm Mặt Trời)", "Từ trường Tokamak (ITER) giữ Plasma không chạm thành lò"],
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
    keyFormula: "KEY: Dòng H+ quay rotor F0 -> F1 tổng hợp ADP + Pi -> ATP (≈ 100 vòng/giây)",
    statPills: [["TỐC ĐỘ QUAY", "≈ 100 vòng/giây"], ["SẢN LƯỢNG", "3 ATP / 1 vòng"], ["CƠ THỂ NGƯỜI", "≈ 50 kg ATP/ngày"]],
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
        title: "3. Tái chế ≈ 50 kg ATP mỗi ngày để nuôi từng nhịp tim!",
        purpose: "Cơ thể chỉ dự trữ ≈ 50g ATP tại 1 thời điểm nhưng tái chế hơn 1.000 lần mỗi ngày.",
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
    statPills: [["MẬT ĐỘ NĂNG LƯỢNG", "≈400–500 Wh/kg"], ["AN TOÀN", "Không lỏng dễ cháy"], ["SẠC NHANH", "10–80% ≈10–15 phút"]],
    scenes: [
      {
        title: "1. Pin Li-ion thường dùng chất lỏng dễ cháy & dễ mọc gai!",
        purpose: "Chất điện phân lỏng hữu cơ dễ bắt lửa và không chặn được tinh thể nhánh cây (dendrite).",
        script: "Pin Lithium-ion hiện nay dùng dung dịch điện phân lỏng dễ cháy. Khi sạc nhanh, các 'gai kim loại' dendrite có thể đâm xuyên màng ngăn gây chập nổ!",
        cards: ["Pin truyền thống: Anode than chì + điện phân lỏng hữu cơ", "Mật độ năng lượng chạm trần ≈250–300 Wh/kg", "Nhánh cây Lithium (Dendrite) gây đoản mạch & cháy pin"],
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
        cards: ["Không có liên kết H: H2O sẽ sôi ở ≈ −80°C như H2S!", "Sức căng bề mặt & mao dẫn đưa nước lên đỉnh cây cao 100m", "Giữ ổn định cấu trúc xoắn kép DNA (A=T, G≡C) & protein"],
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
        cards: ["Phương trình tổng: 2H₂O → 2H₂ (cực âm) + O₂ (cực dương)", "Nước tinh khiết dẫn điện kém → thêm ít chất điện ly", "Thế lý thuyết 1.23 V (thực tế ≈1.8–2.0 V do quá thế)"],
      },
      {
        title: "2. Hai điện cực: Thể tích Hydro luôn GẤP ĐÔI Oxy!",
        purpose: "Cực âm Cathode khử H+ sinh 2 mol H₂; cực dương Anode oxy hóa H₂O sinh 1 mol O₂.",
        script: "Tại cực âm Cathode, electron đổ vào tạo bọt khí Hydro; tại cực dương Anode sinh ra khí Oxy — ống cực âm luôn thu được thể tích khí đúng gấp đôi cực dương!",
        cards: ["Cathode (-): 4H+ + 4e- → 2H₂↑ (nhận electron)", "Anode (+): 2H₂O → O₂↑ + 4H+ + 4e- (nhường electron)", "Tỉ lệ thể tích khí H₂ : O₂ chính xác bằng 2 : 1"],
      },
      {
        title: "3. Hydro Xanh & Tạo Oxy cho Trạm Vũ trụ ISS!",
        purpose: "Lưu trữ điện mặt trời/gió thành nhiên liệu Hydro sạch và nuôi phi hành gia ngoài không gian.",
        script: "Khi chạy bằng điện mặt trời hoặc điện gió, điện phân tạo ra 'Hydro Xanh' không phát thải carbon — và chính công nghệ này đang tạo Oxy thở trên Trạm Vũ trụ ISS!",
        cards: ["Hydro Xanh lưu trữ điện gió & điện mặt trời dư thừa", "Cung cấp Oxy hô hấp liên tục cho phi hành gia trên ISS", "Điện phân màng PEM đạt hiệu suất thương mại ≈65–75%"],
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
    // Exclude teaspoon/110 Mt surprising_number topic (matched by neutron_star_teaspoon_number).
    match: /pulsar|(?:neutron\s*star|sao\s*neutron)(?!.*(?:teaspoon|th[iì]a|110\s*m))/i,
    domain: "astronomy",
    keyFormula: "KEY: L = I · ω = Hằng số  |  R ≈ 10–12 km, M ≈ 1.4–2 M_Sun, quay tới 716 vòng/s",
    statPills: [["BÁN KÍNH", "≈ 10 – 12 km"], ["MẬT ĐỘ", "≈ 10¹⁴ g/cm³"], ["TỐC ĐỘ QUAY", "Lên tới 716 Hz"]],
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
        cards: ["Bảo toàn mô-men động lượng: I₁·ω₁ = I₂·ω₂", "Từ trường cực mạnh (≈ 10⁸–10¹⁵ Gauss) phóng 2 tia bức xạ ở cực", "Trục từ lệch trục quay => chớp nhịp đều đặn về Trái Đất"],
      },
      {
        title: "3. Đồng hồ vũ trụ chính xác ngang đồng hồ nguyên tử!",
        purpose: "Nhịp chớp mili-giây ổn định đến 10^-15 giúp dò sóng hấp dẫn và dẫn đường tàu vũ trụ.",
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
    statPills: [["NHIỆT ĐỘ NAY", "2.725 K (-270.4°C)"], ["THỜI ĐIỂM", "380.000 năm sau BB"], ["ĐỘ LỆCH ΔT/T", "≈ 10^-5 (mầm TG)"]],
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
        purpose: "Chênh lệch nhiệt độ tí hon ΔT/T ≈ 10^-5 cho biết thành phần vật chất của vũ trụ.",
        script: "Những đốm xanh–đỏ trên bản đồ CMB chỉ lệch vài chục phần triệu độ, nhưng chính chúng là hạt giống hấp dẫn kết tụ thành mọi ngôi sao và dải Ngân Hà!",
        cards: ["Độ bất đẳng hướng ΔT/T ≈ 10^-5 tạo nên mạng lưới vũ trụ", "Tiết lộ vũ trụ gồm: ≈ 5% thường, ≈ 27% tối, ≈ 68% năng lượng tối", "Bằng chứng vững chắc nhất cho mô hình Big Bang"],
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
        cards: ["Nhân nhanh Double-and-Add tính k·G chỉ trong ≈256 bước", "Tìm k từ Q = k·G (ECDLP) tốn độ phức tạp hàm mũ O(√n)", "Khóa ECC 256-bit đạt độ an toàn ngang khóa RSA 3072-bit!"],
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
        cards: ["Đường dẫn Merkle Proof chỉ gồm log2(N) mã băm anh em", "1.000.000 giao dịch => chỉ cần ≈20 mã băm (≈640 byte!)", "Kiểm tra độc lập trong vài micro-giây trên điện thoại"],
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
  {
    id: "everest_boiling_myth",
    match: /everest\s*boil|boiling\s*point\s*myth|n[uư][oớ]c\s*s[oô]i.*everest|s[oô]i\s*[oở]\s*100/i,
    domain: "physics",
    contentFormat: "myth_vs_fact",
    diagramType: "concept_map",
    viralHookLines: ["Nước luôn sôi ở 100°C? SAI!", "Trên Everest chỉ sôi ở 68°C!"],
    hookNarration: "Nước luôn sôi ở 100°C? SAI!",
    keyFormula: "KEY: P_hơi(T_sôi) = P_khí quyển  |  Everest 0.33 atm => T_sôi ≈ 68–70°C",
    statPills: [["MỰC NƯỚC BIỂN", "1 atm -> 100°C"], ["ĐỈNH EVEREST", "0.33 atm -> ≈68°C"], ["NỒI ÁP SUẤT", "2 atm -> ≈120°C"]],
    scenes: [
      {
        title: "1. Lầm tưởng: Nước ở đâu cũng sôi đúng 100°C?",
        purpose: "Nhiệt độ sôi không cố định mà phụ thuộc trực tiếp vào áp suất khí quyển bên ngoài.",
        script: "Nước luôn sôi ở 100°C? SAI! Trên đỉnh Everest cao 8.849 m, nước sôi ùng ục khi mới đạt khoảng 68 đến 70 độ C!",
        cards: ["Lầm tưởng: 100°C là hằng số sôi tuyệt đối của nước", "Thực tế: ở độ cao 8.849 m, áp suất chỉ còn khoảng 0.33 atm", "Áp suất thấp làm nước sôi sớm ở 68–70°C, không luộc chín trứng"],
      },
      {
        title: "2. Cơ chế: Sôi khi áp suất hơi thắng áp suất khí quyển!",
        purpose: "Khi áp suất khí quyển giảm, phân tử nước cần ít nhiệt năng hơn để thoát thành bọt hơi.",
        script: "Nước chỉ sôi khi áp suất hơi bão hòa bằng áp suất không khí đè lên mặt thoáng. Không khí càng loãng, bọt hơi càng dễ bung lên ở nhiệt độ thấp!",
        cards: ["Điều kiện sôi: P_hơi(T) = P_khí quyển (phương trình Clausius-Clapeyron)", "Cứ lên cao thêm 300 m, nhiệt độ sôi của nước giảm khoảng 1°C", "Trong buồng chân không, nước có thể sôi ngay ở nhiệt độ phòng"],
      },
      {
        title: "3. Ứng dụng ngược lại: Nồi áp suất nấu nhừ trong 15 phút!",
        purpose: "Khóa nắp tăng áp suất lên 2 atm đẩy điểm sôi lên 120°C giúp thức ăn chín nhanh gấp nhiều lần.",
        script: "Nồi áp suất làm điều ngược lại: giữ hơi nước đẩy áp suất lên 2 atm, nâng điểm sôi tới 120 độ C giúp hầm xương mềm rục trong tích tắc!",
        cards: ["Nồi áp suất giữ hơi => P tăng ≈ 2 atm => nước sôi ở ≈ 120°C", "Nhiệt độ cao hơn 20°C làm tốc độ phản ứng chín tăng gấp nhiều lần", "Người leo núi Everest phải dùng nồi áp suất để nấu chín thức ăn"],
      },
    ],
  },
  {
    id: "goldfish_memory_myth",
    match: /goldfish\s*memory|c[aá]\s*v[aà]ng.*3\s*gi[aâ]y|tr[ií]\s*nh[oớ]\s*c[aá]\s*v[aà]ng/i,
    domain: "biology",
    contentFormat: "myth_vs_fact",
    diagramType: "concept_map",
    viralHookLines: ["Cá vàng chỉ nhớ 3 giây? SAI!", "Chúng nhớ đường tới nhiều tháng!"],
    hookNarration: "Cá vàng nhớ 3 giây? SAI!",
    keyFormula: "KEY: Học liên kết có điều kiện => Ghi nhớ không gian & màu sắc nhiều tháng",
    statPills: [["LẦM TƯỞNG", "3 giây (Sai!)"], ["THỰC TẾ", "Nhiều tháng liền"], ["KHẢ NĂNG", "Nhớ màu & mê cung"]],
    scenes: [
      {
        title: "1. Lầm tưởng: Cá vàng bơi một vòng là quên sạch?",
        purpose: "Các thí nghiệm sinh học hành vi chứng minh cá vàng có trí nhớ dài hạn kéo dài nhiều tháng.",
        script: "Cá vàng nhớ 3 giây? SAI! Thí nghiệm cho thấy cá vàng có thể nhớ lịch ăn, màu sắc và đường thoát mê cung suốt nhiều tháng liền!",
        cards: ["Lầm tưởng phổ biến: não cá nhỏ nên chỉ nhớ được 3 giây", "Thí nghiệm cần gạt: cá tự ấn đúng giờ cố định để lấy thức ăn", "Trí nhớ dài hạn của cá vàng duy trì từ nhiều tuần tới nhiều tháng"],
      },
      {
        title: "2. Thí nghiệm khoa học: Nhận diện hình dạng & âm thanh!",
        purpose: "Cá vàng có vùng não tương đương hồi hải mã giúp định vị không gian và học liên kết.",
        script: "Khi huấn luyện cá vàng bơi qua vòng màu hoặc phản xạ theo tiếng chuông, chúng vẫn nhớ chính xác bài học sau nhiều tháng không tập lại!",
        cards: ["Vùng não trước của cá xử lý định vị không gian & học liên kết", "Cá phân biệt được màu sắc, hình khối và thậm chí khuôn mặt người nuôi", "Khả năng học phản xạ có điều kiện giúp cá sống sót ngoài tự nhiên"],
      },
      {
        title: "3. Ý nghĩa: Đừng nuôi cá vàng trong bình tròn quá chật!",
        purpose: "Vì có trí nhớ và cảm nhận không gian, cá vàng cần bể rộng và môi trường phong phú.",
        script: "Vì cá vàng nhớ rất lâu chứ không hề quên sau 3 giây, nuôi chúng trong lọ tròn chật hẹp sẽ gây căng thẳng — chúng cần bể rộng và cây thủy sinh!",
        cards: ["Căng thẳng mạn tính xảy ra khi cá bị nhốt trong bình quá nhỏ", "Môi trường có vật cản giúp kích thích trí nhớ không gian của cá", "Một lầm tưởng cũ đã khiến hàng triệu con cá bị chăm sóc sai cách"],
      },
    ],
  },
  {
    id: "brain_ten_percent_myth",
    match: /10%\s*(?:of\s*)?brain|ten\s*percent\s*brain|10%\s*n[aã]o/i,
    domain: "biology",
    contentFormat: "myth_vs_fact",
    diagramType: "concept_map",
    viralHookLines: ["Ta chỉ dùng 10% não bộ? SAI!", "Não đang chạy gần 100% mỗi ngày!"],
    hookNarration: "Chỉ dùng 10% não bộ? SAI!",
    keyFormula: "KEY: Khối lượng não ≈ 2% cơ thể  |  Tiêu thụ ≈ 20% tổng năng lượng nghỉ",
    statPills: [["KHỐI LƯỢNG NÃO", "≈ 2% cơ thể"], ["NĂNG LƯỢNG DÙNG", "≈ 20% tổng calo"], ["HOẠT ĐỘNG fMRI", "Toàn bộ các vùng"]],
    scenes: [
      {
        title: "1. Lầm tưởng: Con người chỉ dùng 10% não bộ?",
        purpose: "Ảnh chụp cộng hưởng từ chức năng cho thấy gần như mọi vùng não đều hoạt động suốt ngày đêm.",
        script: "Chỉ dùng 10% não bộ? SAI! Ảnh chụp não fMRI chứng minh gần như toàn bộ các vùng não đều hoạt động, ngay cả lúc bạn đang ngủ say!",
        cards: ["Lầm tưởng phim ảnh: còn 90% não bị khóa chờ siêu năng lực", "Sự thật fMRI: mọi vùng não đều luân phiên hoạt động trong ngày", "Ngay cả khi ngủ, não vẫn xử lý ký ức, hô hấp và nhịp tim"],
      },
      {
        title: "2. Bằng chứng tiến hóa & năng lượng: 2% nặng nhưng ăn 20% calo!",
        purpose: "Não chỉ nặng khoảng 1.4 kg nhưng ngốn tới 20% oxy và glucose của toàn bộ cơ thể.",
        script: "Não chỉ chiếm 2% cân nặng nhưng tiêu tốn tới 20% tổng năng lượng cơ thể. Tiến hóa không bao giờ nuôi một cơ quan đắt đỏ mà bỏ không 90%!",
        cards: ["Não nặng khoảng 1.4 kg nhưng tiêu thụ khoảng 20% lượng oxy và đường", "Tổn thương dù chỉ một vùng nhỏ cũng gây mất chức năng rõ rệt", "Tế bào thần kinh không hoạt động lâu ngày sẽ bị thoái hóa dần"],
      },
      {
        title: "3. Vậy tại sao ta không bật 100% nơ-ron cùng một giây?",
        purpose: "Tối ưu hóa mạng thần kinh là kích hoạt đúng mạch cần thiết thay vì bắn xung hỗn loạn.",
        script: "Mọi vùng não đều được dùng, nhưng chúng chỉ bật luân phiên theo nhiệm vụ — vì nếu toàn bộ nơ-ron phóng điện cùng một lúc, đó là cơn động kinh!",
        cards: ["Bộ não hoạt động theo nguyên lý mã hóa thưa để tiết kiệm điện năng", "Học kỹ năng mới tạo thêm khớp nối xináp chứ không mở vùng não chết", "Ngủ đủ giấc và tập thể dục giúp tối ưu hóa mạng kết nối sẵn có"],
      },
    ],
  },
  {
    id: "lightning_twice_myth",
    match: /lightning\s*(?:never\s*)?strikes?\s*twice|s[eé]t\s*kh[oô]ng\s*[dđ][aá]nh\s*2\s*l[aầ]n/i,
    domain: "physics",
    contentFormat: "myth_vs_fact",
    diagramType: "concept_map",
    viralHookLines: ["Sét không đánh 2 lần 1 chỗ? SAI!", "Empire State bị đánh 25 lần/năm!"],
    hookNarration: "Sét chỉ đánh 1 lần? SAI!",
    keyFormula: "KEY: E = V / d  |  Đỉnh cao nhọn tăng cường độ điện trường => Hút tia sét lặp lại",
    statPills: [["EMPIRE STATE", "≈ 25 lần / năm"], ["ĐIỆN ÁP SÉT", "Hàng trăm triệu V"], ["NHIỆT ĐỘ TIA", "≈ 30.000 °C"]],
    scenes: [
      {
        title: "1. Lầm tưởng: Sét không bao giờ đánh hai lần một chỗ?",
        purpose: "Tia sét không có trí nhớ; nó luôn ưu tiên đường có điện trở thấp nhất tới vật cao và nhọn.",
        script: "Sét chỉ đánh 1 lần? SAI! Tòa nhà Empire State ở Mỹ bị sét đánh trung bình khoảng 25 lần mỗi năm — thậm chí nhiều lần trong cùng một cơn bão!",
        cards: ["Lầm tưởng: nơi vừa bị sét đánh sẽ an toàn về sau", "Thực tế: tháp cao và cột thu lôi bị sét đánh lặp lại liên tục", "Tòa nhà Empire State từng hứng tới 8 cú sét trong đúng 24 phút"],
      },
      {
        title: "2. Vật lý phóng điện: Hiệu ứng mũi nhọn hút đường dẫn sét!",
        purpose: "Điện trường tập trung cực mạnh quanh đỉnh nhọn dẫn điện, tạo kênh plasma ion hóa không khí.",
        script: "Sét đơn giản chỉ tìm con đường ngắn nhất để giải phóng điện tích giữa mây và đất. Vật càng cao và nhọn, điện trường càng mạnh nên càng dễ bị đánh lặp lại!",
        cards: ["Đám mây giông tích điện âm ở đáy hút điện tích dương lên đỉnh cao", "Điện trường vượt ngưỡng đánh thủng không khí (≈ 3 triệu V/m)", "Tia sét nóng tới khoảng 30.000°C, gấp 5 lần bề mặt Mặt Trời"],
      },
      {
        title: "3. Quy tắc an toàn thật sự khi gặp giông sét!",
        purpose: "Tránh xa cây đơn độc, gò cao; tìm nơi kín có hệ thống tiếp địa hoặc ngồi trong ô tô vỏ kim loại.",
        script: "Đừng bao giờ trú dưới cây cao đơn độc khi có giông! Nơi an toàn là tòa nhà có cột thu lôi hoặc trong ô tô đóng kín nhờ hiệu ứng lồng Faraday!",
        cards: ["Cột thu lôi chủ động hút sét rồi dẫn dòng an toàn xuống đất", "Vỏ kim loại ô tô tạo lồng Faraday dẫn dòng điện đi vòng bên ngoài", "Đếm giây từ lúc chớp đến tiếng sấm: mỗi 3 giây tương ứng khoảng 1 km"],
      },
    ],
  },
  {
    id: "glass_liquid_myth",
    match: /glass\s*(?:is\s*a\s*)?liquid|k[ií]nh\s*l[aà]\s*ch[aấ]t\s*l[oỏ]ng/i,
    domain: "chemistry",
    contentFormat: "myth_vs_fact",
    diagramType: "concept_map",
    viralHookLines: ["Kính là chất lỏng chảy chậm? SAI!", "Kính cổ dày đáy là do thợ lắp!"],
    hookNarration: "Kính là chất lỏng? SAI!",
    keyFormula: "KEY: Chất rắn vô định hình (SiO₂)  |  Thời gian chảy ở 25°C > tuổi vũ trụ",
    statPills: [["TRẠNG THÁI", "Rắn vô định hình"], ["NHIỆT CHUYỂN Tg", "≈ 550–600 °C"], ["ĐỘ DÀY ĐÁY", "Do kỹ thuật thổi"]],
    scenes: [
      {
        title: "1. Lầm tưởng: Kính cửa sổ cổ dày ở đáy vì chảy xuống?",
        purpose: "Kính ở nhiệt độ phòng là chất rắn vô định hình, không chảy thành dòng sau hàng trăm năm.",
        script: "Kính là chất lỏng? SAI! Kính nhà thờ cổ dày hơn ở đáy không phải do chảy xuống, mà vì thợ thời xưa cố tình lắp cạnh dày xuống dưới cho vững!",
        cards: ["Lầm tưởng: kính cửa sổ cổ chảy dần xuống đáy suốt 500 năm", "Sự thật: nhiều tấm kính cổ lại có cạnh dày nằm ở phía trên hoặc bên hông", "Kỹ thuật thổi đĩa thời trung cổ tạo ra tấm kính không đều độ dày"],
      },
      {
        title: "2. Hóa học vật liệu: Chất rắn vô định hình là gì?",
        purpose: "Phân tử SiO₂ trong kính bị đóng băng ngẫu nhiên ở trạng thái rắn mà không xếp thành tinh thể đều.",
        script: "Khi làm nguội nhanh thủy tinh nóng chảy, các phân tử SiO₂ bị khóa cứng tại chỗ mà không kịp xếp hàng thành tinh thể — tạo nên chất rắn vô định hình!",
        cards: ["Dưới nhiệt độ chuyển thủy tinh Tg (≈ 550°C), liên kết bị khóa cứng", "Kính thiên văn cổ hàng trăm năm vẫn giữ độ chính xác cỡ nanomet", "Tính toán cho thấy kính chảy ở 25°C mất thời gian dài hơn tuổi vũ trụ"],
      },
      {
        title: "3. Công nghệ hiện đại: Kính nổi phẳng tuyệt đối!",
        purpose: "Quy trình kính nổi trên thiếc lỏng tạo ra những tấm kính phẳng đồng đều ngày nay.",
        script: "Ngày nay, công nghệ kính nổi đổ thủy tinh nóng chảy lên bề mặt bể thiếc lỏng phẳng lì — tạo ra những tấm kính dày đều tăm tắp từng milimét!",
        cards: ["Phương pháp Pilkington (1959) tạo kính phẳng bằng bể thiếc lỏng", "Kính cường lực tôi nhiệt tạo ứng suất nén bề mặt chịu lực gấp nhiều lần", "Cấu trúc vô định hình đồng nhất giúp ánh sáng truyền qua, không tán xạ"],
      },
    ],
  },
  {
    id: "seasons_distance_myth",
    match: /seasons?\s*distance\s*myth|m[uù]a\s*h[eè].*g[aầ]n\s*m[aặ]t\s*tr[oờ]i/i,
    domain: "astronomy",
    contentFormat: "myth_vs_fact",
    diagramType: "concept_map",
    viralHookLines: ["Hè nóng vì gần Mặt Trời? SAI!", "Tháng 1 Trái Đất mới gần nhất!"],
    hookNarration: "Hè gần Mặt Trời? SAI!",
    keyFormula: "KEY: Độ nghiêng trục = 23.44°  |  Cận nhật tháng 1 (147.1M km) < Viễn nhật tháng 7",
    statPills: [["NGHIÊNG TRỤC", "23.44 độ"], ["THÁNG 1 (GẦN)", "147.1 triệu km"], ["THÁNG 7 (XA)", "152.1 triệu km"]],
    scenes: [
      {
        title: "1. Lầm tưởng: Mùa hè nóng vì Trái Đất bay gần Mặt Trời?",
        purpose: "Thực tế Trái Đất ở gần Mặt Trời nhất vào đầu tháng 1 — giữa mùa đông Bắc bán cầu.",
        script: "Hè gần Mặt Trời? SAI! Trái Đất thực ra ở gần Mặt Trời nhất vào tháng 1 — đúng lúc Bắc bán cầu đang rét cắt da giữa mùa đông!",
        cards: ["Điểm cận nhật (tháng 1): cách Mặt Trời khoảng 147.1 triệu km", "Điểm viễn nhật (tháng 7): cách xa hơn tới 152.1 triệu km", "Nếu mùa do khoảng cách thì hai bán cầu không thể trái mùa nhau"],
      },
      {
        title: "2. Thủ phạm thật sự: Trục Trái Đất nghiêng 23.44 độ!",
        purpose: "Góc nghiêng trục làm thay đổi góc chiếu nắng và số giờ ban ngày giữa hai bán cầu.",
        script: "Nguyên nhân tạo ra bốn mùa là trục Trái Đất nghiêng 23.44 độ! Bán cầu nào nghiêng về Mặt Trời sẽ nhận tia nắng chiếu thẳng góc và ngày dài hơn hẳn!",
        cards: ["Nắng chiếu thẳng góc tập trung năng lượng trên diện tích nhỏ => Nóng", "Nắng chiếu xiên trải rộng năng lượng và đi qua lớp khí quyển dày => Lạnh", "Tháng 6 Bắc bán cầu là mùa hè, đồng thời Nam bán cầu là mùa đông"],
      },
      {
        title: "3. Điều gì xảy ra nếu trục Trái Đất dựng thẳng 0 độ?",
        purpose: "Không có độ nghiêng trục, Trái Đất sẽ mất hoàn toàn bốn mùa xuân hạ thu đông.",
        script: "Nếu trục Trái Đất không nghiêng 23.44 độ mà dựng thẳng đứng, mỗi vĩ độ sẽ giữ nguyên một kiểu thời tiết quanh năm và bốn mùa biến mất hoàn toàn!",
        cards: ["Ngày và đêm sẽ luôn bằng nhau 12 giờ ở mọi nơi quanh năm", "Vùng xích đạo nóng rực liên tục, hai cực lạnh giá không có mùa hè", "Chính góc nghiêng 23.44° tạo nhịp sinh học và mùa vụ cho sự sống"],
      },
    ],
  },
  {
    id: "dark_side_moon_myth",
    match: /dark\s*side\s*(?:of\s*the\s*)?moon|m[aặ]t\s*t[oố]i.*m[aặ]t\s*tr[aă]ng/i,
    domain: "astronomy",
    contentFormat: "myth_vs_fact",
    diagramType: "concept_map",
    viralHookLines: ["Mặt Trăng có mặt tối mãi? SAI!", "Mặt khuất vẫn đón nắng 14 ngày!"],
    hookNarration: "Mặt Trăng có mặt tối? SAI!",
    keyFormula: "KEY: T_tự quay = T_quỹ đạo = 27.3 ngày  |  Chu kỳ sáng-tối = 29.5 ngày",
    statPills: [["CHU KỲ QUAY", "27.3 ngày (Khóa)"], ["NGÀY TRÊN TRĂNG", "≈ 14.7 ngày sáng"], ["TÊN ĐÚNG", "Mặt khuất (Xa)"]],
    scenes: [
      {
        title: "1. Lầm tưởng: Mặt Trăng có một mặt tối đen vĩnh viễn?",
        purpose: "Cả hai bán cầu Mặt Trăng đều nhận lượng ánh sáng Mặt Trời gần như bằng nhau mỗi tháng.",
        script: "Mặt Trăng có mặt tối? SAI! Mặt phía sau của Mặt Trăng vẫn đón ánh nắng rực rỡ suốt gần 15 ngày mỗi tháng — hệt như mặt ta nhìn thấy!",
        cards: ["Lầm tưởng: một bên Mặt Trăng không bao giờ thấy ánh Mặt Trời", "Sự thật: ngày Trăng non, mặt khuất được chiếu sáng 100%", "Gọi đúng khoa học là Mặt Khuất (Far Side), không phải Mặt Tối"],
      },
      {
        title: "2. Tại sao từ Trái Đất ta chỉ thấy đúng một mặt?",
        purpose: "Hiện tượng khóa thủy triều khiến chu kỳ tự quay của Mặt Trăng bằng đúng chu kỳ quay quanh Trái Đất.",
        script: "Ta chỉ thấy một mặt vì hiện tượng khóa thủy triều: Mặt Trăng tự quay quanh trục mất đúng 27.3 ngày — trùng khớp với thời gian nó bay một vòng quanh Trái Đất!",
        cards: ["Lực hấp dẫn Trái Đất làm chậm tự quay của Mặt Trăng hàng tỷ năm", "Kết quả: T_tự quay = T_quỹ đạo = 27.3 ngày (đồng bộ 1:1)", "Nhờ dao động nhỏ (libration), thực tế ta quan sát được tới 59% bề mặt"],
      },
      {
        title: "3. Địa hình mặt khuất khác hẳn mặt gần!",
        purpose: "Mặt khuất có vỏ dày hơn, ít biển dung nham tối màu và dày đặc hố thiên thạch.",
        script: "Tàu vũ trụ chụp ảnh cho thấy mặt khuất có lớp vỏ dày hơn, đầy hố thiên thạch và gần như không có các vùng biển tối màu như mặt nhìn về Trái Đất!",
        cards: ["Mặt khuất chắn sóng vô tuyến từ Trái Đất => lý tưởng đặt kính thiên văn", "Tàu Hằng Nga 4 (2019) lần đầu hạ cánh mềm xuống mặt khuất Mặt Trăng", "Khóa thủy triều cũng xảy ra ở nhiều vệ tinh Sao Mộc và ngoại hành tinh"],
      },
    ],
  },
  {
    id: "sugar_hyper_myth",
    match: /sugar\s*hyper|hyperactiv.*sugar|[aă]n\s*[dđ][uư][oờ]ng.*t[aă]ng\s*[dđ][oộ]ng/i,
    domain: "biology",
    contentFormat: "myth_vs_fact",
    diagramType: "concept_map",
    viralHookLines: ["Ăn đường làm trẻ tăng động? SAI!", "23 nghiên cứu chứng minh là KHÔNG!"],
    hookNarration: "Đường gây tăng động? SAI!",
    keyFormula: "KEY: Phân tích gộp 23 thử nghiệm mù đôi => Ảnh hưởng đường lên tăng động ≈ 0",
    statPills: [["THỬ NGHIỆM", "23 mẫu mù đôi"], ["TÁC ĐỘNG", "Không khác giả dược"], ["NGUYÊN NHÂN", "Kỳ vọng & Bối cảnh"]],
    scenes: [
      {
        title: "1. Lầm tưởng: Ăn kẹo ngọt khiến trẻ lập tức tăng động?",
        purpose: "Tổng hợp 23 nghiên cứu mù đôi đối chứng giả dược không tìm thấy mối liên hệ nhân quả này.",
        script: "Đường gây tăng động? SAI! Phân tích gộp 23 thí nghiệm mù đôi chứng minh trẻ ăn đường không hề hiếu động hơn nhóm dùng chất tạo ngọt giả dược!",
        cards: ["Lầm tưởng: ăn bánh kẹo kích hoạt cơn chạy nhảy mất kiểm soát", "Trong thí nghiệm mù đôi, không ai biết trẻ uống đường thật hay giả dược", "Kết quả đo hành vi & nhận thức giữa hai nhóm hoàn toàn như nhau"],
      },
      {
        title: "2. Hiệu ứng kỳ vọng: Cha mẹ tin có đường liền thấy con quậy!",
        purpose: "Thí nghiệm tâm lý cho thấy chỉ cần nói trẻ vừa uống đường, phụ huynh đã đánh giá con hiếu động hơn.",
        script: "Trong một thí nghiệm nổi tiếng, toàn bộ trẻ chỉ uống giả dược, nhưng nhóm phụ huynh bị nói dối là con vừa uống đường lập tức đánh giá con quậy hơn hẳn!",
        cards: ["Thiên kiến xác nhận: trẻ hay ăn ngọt vào tiệc sinh nhật vốn đã náo nhiệt", "Bối cảnh vui chơi kích thích hưng phấn, không phải do đường máu", "Đường tinh luyện vẫn hại răng và thừa cân, nhưng không gây tăng động"],
      },
      {
        title: "3. Sinh lý thật: Glucose được cơ thể điều hòa bằng Insulin!",
        purpose: "Tuyến tụy tiết Insulin giữ đường huyết ổn định; ăn quá nhiều đường đôi khi còn gây buồn ngủ.",
        script: "Khi bạn ăn ngọt, tuyến tụy lập tức tiết Insulin điều hòa đường huyết chứ không bơm chất kích thích lên não — thậm chí ăn nhiều đường còn dễ gây mệt buồn ngủ!",
        cards: ["Insulin nhanh chóng đưa glucose vào tế bào giữ đường huyết ổn định", "Giảm đường tự do vẫn cần thiết để phòng sâu răng và béo phì", "Tổ chức Y tế khuyến nghị đường tự do dưới 10% tổng năng lượng ngày"],
      },
    ],
  },
  {
    id: "microwave_radiation_myth",
    match: /microwave\s*radiation|l[oò]\s*vi\s*s[oó]ng.*ph[oó]ng\s*x[aạ]|vi\s*s[oó]ng.*ung\s*th[uư]/i,
    domain: "physics",
    contentFormat: "myth_vs_fact",
    diagramType: "concept_map",
    viralHookLines: ["Lò vi sóng gây phóng xạ? SAI!", "Nó yếu hơn ánh sáng đèn bàn!"],
    hookNarration: "Lò vi sóng phóng xạ? SAI!",
    keyFormula: "KEY: E = h · f  |  Vi sóng 2.45 GHz (≈10^-5 eV) << Ngưỡng ion hóa DNA (≈10 eV)",
    statPills: [["TẦN SỐ LÒ", "2.45 GHz (Vi sóng)"], ["PHÂN LOẠI", "Không ion hóa"], ["CƠ CHẾ", "Xoay phân tử H₂O"]],
    scenes: [
      {
        title: "1. Lầm tưởng: Lò vi sóng làm thức ăn nhiễm phóng xạ?",
        purpose: "Sóng 2.45 GHz thuộc bức xạ không ion hóa, hoàn toàn không đủ năng lượng phá vỡ liên kết DNA.",
        script: "Lò vi sóng phóng xạ? SAI! Photon trong lò vi sóng có năng lượng còn thấp hơn cả ánh sáng từ bóng đèn bàn — không thể bẻ gãy DNA hay làm nhiễm xạ đồ ăn!",
        cards: ["Lầm tưởng: nghe chữ 'bức xạ' liền đánh đồng với phóng xạ hạt nhân", "Năng lượng 1 photon 2.45 GHz chỉ ≈ 0.00001 eV (thấp hơn tia X tỷ lần)", "Khi tắt lò, sóng biến mất tức thì — không hề tồn dư trong thức ăn"],
      },
      {
        title: "2. Cách làm nóng thật sự: Bắt phân tử nước xoay 2.45 tỷ lần/giây!",
        purpose: "Điện trường xoay chiều làm các lưỡng cực nước H₂O đảo chiều liên tục và sinh nhiệt ma sát.",
        script: "Phân tử nước là một nam châm điện tí hon. Sóng 2.45 GHz đổi chiều điện trường hàng tỷ lần mỗi giây, bắt phân tử nước xoay tít và cọ xát sinh nhiệt!",
        cards: ["Nước (H₂O) có đầu âm O và đầu dương H (lưỡng cực phân cực)", "Sóng vi ba làm các phân tử nước xoay và va chạm truyền nhiệt", "Tấm lưới kim loại ở cửa lò có lỗ nhỏ hơn bước sóng 12 cm để chắn sóng"],
      },
      {
        title: "3. Giữ dinh dưỡng tốt hơn nhiều kiểu nấu lâu!",
        purpose: "Thời gian làm nóng ngắn và dùng ít nước giúp hạn chế thất thoát vitamin tan trong nước.",
        script: "Vì làm nóng nhanh và ít cần ngâm nước, hấp bằng lò vi sóng thường giữ được nhiều vitamin C hơn cả luộc lâu trên bếp — chỉ cần dùng hộp chịu nhiệt an toàn!",
        cards: ["Nhiệt nhanh + ít nước => ít hao hụt vitamin B và C tan trong nước", "Không cho vật kim loại sắc nhọn vào lò để tránh phóng tia lửa điện", "Dùng hộp thủy tinh hoặc nhựa có ký hiệu an toàn cho lò vi sóng"],
      },
    ],
  },
  {
    id: "tongue_taste_map_myth",
    match:
      /tongue\s*taste\s*map|taste\s*(?:bud\s*)?map|v[uù]ng\s*l[uư][oơ]i|l[uư][oơ]i\s*(?:c[oó]\s*)?v[uù]ng\s*v[iị]|taste\s*zones?\s*myth/i,
    domain: "biology",
    contentFormat: "myth_vs_fact",
    diagramType: "concept_map",
    viralHookLines: ["Lưỡi có vùng vị riêng?", "SAI — vị khắp lưỡi!"],
    hookNarration: "Lưỡi vùng vị riêng? SAI!",
    keyFormula:
      "KEY: Thụ thể T1R/T2R phân bố rộng trên lưỡi  |  Bản đồ vị 'ngọt–đắng–chua–mặn' kiểu sách giáo khoa cũ là đơn giản hóa sai",
    statPills: [["THỤ THỂ", "T1R / T2R"], ["VỊ CƠ BẢN", "≥ 5 loại"], ["PHÂN BỐ", "Khắp lưỡi"]],
    scenes: [
      {
        title: "1. Lầm tưởng: mỗi vùng lưỡi chỉ nếm một vị?",
        purpose:
          "Sơ đồ vùng vị giác phổ biến trong sách cũ gán ngọt/đắng/chua/mặn vào từng khu vực — không khớp sinh lý hiện đại.",
        script:
          "Lưỡi vùng vị riêng? SAI! Thụ thể vị nằm rải khắp lưỡi; bạn vẫn nếm được ngọt ở phía sau và đắng ở đầu lưỡi!",
        cards: [
          "Lầm tưởng: bản đồ 'vùng vị' kiểu sách giáo khoa cũ",
          "Thụ thể vị nằm trong nụ vị giác trên hầu hết bề mặt lưỡi",
          "Mọi vùng lưỡi đều phát hiện được nhiều vị cơ bản"],
      },
      {
        title: "2. Cơ chế: thụ thể T1R/T2R + tín hiệu về não",
        purpose:
          "Các thụ thể G-protein (T1R cho ngọt/umami, T2R cho đắng) kích hoạt cascade tín hiệu đưa về vỏ vị giác.",
        script:
          "Phân tử vị khóa vào thụ thể T1R hoặc T2R trên tế bào vị giác, mở kênh ion và gửi xung thần kinh lên não — không cần 'đúng vùng' mới nếm được!",
        cards: [
          "T1R2+T1R3 → ngọt; T1R1+T1R3 → umami",
          "T2R → đắng (hàng chục biến thể)",
          "Dây thần kinh VII/IX/X đưa tín hiệu về nhân tractus solitarius"],
      },
      {
        title: "3. Đời thường: vì sao vẫn 'cảm' vùng khác nhau?",
        purpose:
          "Mật độ nụ vị giác và trải nghiệm văn hóa tạo ảo giác vùng; mất khứu giác làm món ăn 'nhạt' hơn nhiều so với mất một vùng lưỡi.",
        script:
          "Bạn tưởng đầu lưỡi ngọt hơn vì mật độ nụ và thói quen ăn — nhưng mất khứu giác khi cảm cúm mới làm món ăn nhạt đi rõ rệt nhất!",
        cards: [
          "Khứu giác đóng góp lớn vào 'hương vị' tổng thể",
          "Umami (glutamate) cũng là vị cơ bản, không có trên bản đồ cũ",
          "Vệ sinh răng miệng ảnh hưởng cảm nhận vị nhiều hơn 'đúng vùng'"],
      },
    ],
  },
  {
    id: "swallow_spiders_myth",
    match:
      /swallow\s*(?:eight|8)\s*spiders|8\s*spiders?\s*(?:a\s*)?year|nu[oố]t\s*8\s*nh[eệ]n|nh[eệ]n.*(?:ng[uủ]|ngủ)|spiders?\s*myth/i,
    domain: "biology",
    contentFormat: "myth_vs_fact",
    diagramType: "concept_map",
    viralHookLines: ["Nuốt 8 nhện mỗi năm?", "SAI — tin đồn đô thị!"],
    hookNarration: "Nuốt 8 nhện/năm? SAI!",
    keyFormula:
      "KEY: Không có bằng chứng quan sát/thống kê  |  Nguồn lan truyền: thư điện tử chuỗi thập niên 1990 (tin đồn đô thị)",
    statPills: [["NGUỒN", "Tin đồn đô thị"], ["BẰNG CHỨNG", "0 nghiên cứu"], ["NHỆN", "Tránh người"]],
    scenes: [
      {
        title: "1. Lầm tưởng: mỗi người nuốt 8 nhện khi ngủ mỗi năm?",
        purpose:
          "Tin đồn lan trên thư điện tử khẳng định con số cố định — không xuất phát từ nghiên cứu sinh học có kiểm chứng.",
        script:
          "Nuốt 8 nhện/năm? SAI! Không có khảo sát hay thí nghiệm nào đếm được '8 nhện/người/năm' — đây là tin đồn đô thị trên mạng!",
        cards: [
          "Lầm tưởng: con số '8' nghe cụ thể nên dễ tin",
          "Lan truyền mạnh qua thư điện tử chuỗi thập niên 1990",
          "Không có bài phản biện chuyên gia xác nhận tần suất đó",
        ],
      },
      {
        title: "2. Cơ chế: giác quan + hành vi tránh của nhện",
        purpose:
          "Nhện cảm nhận rung động và không khí; miệng người thở và cử động — giường không phải nơi săn mồi lý tưởng.",
        script:
          "Nhện săn bằng rung động và tránh vật lớn chuyển động. Bạn thở, nuốt nước bọt, trở mình — đó không phải chỗ nhện thích chui vào!",
        cards: [
          "Nhiều nhện cảm nhận rung động qua mạng và chân",
          "Động vật nhỏ thường tránh động vật lớn hơn",
          "Giường khô thoáng ít phù hợp làm bãi săn",
        ],
      },
      {
        title: "3. Đời thường: phân biệt tin đồn với bằng chứng",
        purpose:
          "Con số cụ thể không thay bằng chứng; hãy kiểm tra nguồn trước khi chia sẻ lầm tưởng khoa học.",
        script:
          "Khoa học cần nguồn và phương pháp. Thấy con số tròn trên mạng — hãy hỏi: ai đo, đo thế nào, mẫu bao nhiêu? Đừng nuốt tin đồn như nuốt nhện!",
        cards: [
          "Tin đồn đô thị khác dữ liệu đã kiểm chứng",
          "Con số tròn thường là dấu hiệu tin đồn",
          "Kiểm tra nguồn trước khi đăng lại",
        ],
      },
    ],
  },

  // ── QUIZ REVEAL VIRAL FORMAT ─────────────────────────────────────────────────────────
  {
    id: "vacuum_fall_quiz",
    match: /vacuum\s*fall|feather\s*(?:and|vs)\s*(?:hammer|iron|bowling)|bi\s*s[aắ]t.*l[oô]ng\s*v[uũ]/i,
    domain: "physics",
    contentFormat: "quiz_reveal",
    diagramType: "concept_map",
    viralHookLines: ["Bi sắt & lông vũ trong chân không:", "Vật nào chạm đất trước?!"],
    hookNarration: "Bi sắt hay lông rơi trước?",
    keyFormula: "KEY: F = m·g = m·a  =>  a = g = 9.81 m/s² (Khối lượng m tự triệt tiêu!)",
    statPills: [["GIA TỐC RƠI", "g = 9.81 m/s²"], ["CHÂN KHÔNG", "Chạm đất CÙNG LÚC"], ["KIỂM CHỨNG", "Apollo 15 (1971)"]],
    scenes: [
      {
        title: "1. Thử thách 2 giây: Bi sắt 10 kg hay lông vũ rơi trước?",
        purpose: "Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí.",
        script: "Bi sắt hay lông rơi trước? Nếu hút sạch không khí thành chân không tuyệt đối, bạn đoán bi sắt nặng 10 kg sẽ rơi nhanh gấp mấy lần lông vũ?",
        cards: ["Trực giác hằng ngày: vật nặng hơn luôn rơi nhanh hơn vật nhẹ", "Lý do trên Trái Đất: không khí đẩy ngược lên lông vũ rất mạnh", "Nhưng khi hút sạch không khí (chân không), chuyện gì sẽ xảy ra?"],
      },
      {
        title: "2. Đáp án: Chạm đất CÙNG MỘT KHOẢNH KHẮC!",
        purpose: "Trong định luật II Newton, khối lượng m xuất hiện ở cả hai vế nên bị triệt tiêu hoàn toàn.",
        script: "Đáp án: Cả hai chạm đất CÙNG LÚC! Vì trọng lực F = m·g tỷ lệ với khối lượng, nhưng quán tính chống gia tốc cũng tỷ lệ với m — hai chữ m tự triệt tiêu!",
        cards: ["Phương trình chuyển động: m · a = m · g => a = g = 9.81 m/s²", "Vật nặng hơn bị hút mạnh hơn 1000 lần nhưng cũng khó đẩy hơn 1000 lần", "Mọi vật trong chân không rơi với cùng gia tốc g bất kể nặng nhẹ"],
      },
      {
        title: "3. Thí nghiệm lịch sử trên Mặt Trăng năm 1971!",
        purpose: "Phi hành gia David Scott (Apollo 15) đã thả búa và lông chim ưng ngay trên Mặt Trăng.",
        script: "Năm 1971, phi hành gia Apollo 15 thả cùng lúc một cây búa và lông chim ưng ngay trên Mặt Trăng không khí quyển — cả hai chạm cát cùng một tích tắc!",
        cards: ["Galileo phát hiện từ thế kỷ 17, Einstein nâng thành Tương đương", "Mặt Trăng không có không khí nên không tồn tại lực cản khí động", "Bình luận xem lúc đầu bạn đã đoán đúng hay bị trực giác đánh lừa!"],
      },
    ],
  },
  {
    id: "paper_fold_moon_quiz",
    match: /paper\s*fold.*(?:42|moon)|g[aấ]p\s*gi[aấ]y\s*42\s*l[aầ]n/i,
    domain: "mathematics",
    contentFormat: "quiz_reveal",
    diagramType: "concept_map",
    viralHookLines: ["Gấp đôi tờ giấy đúng 42 lần:", "Bằng tòa nhà hay tới Mặt Trăng?"],
    hookNarration: "Gấp giấy 42 lần tới đâu?",
    keyFormula: "KEY: h(n) = 0.1 mm · 2^n  |  n = 42 => h ≈ 439.805 km (> 384.400 km tới Mặt Trăng!)",
    statPills: [["ĐỘ DÀY BAN ĐẦU", "0.1 mm (1 tờ)"], ["SAU 42 LẦN GẤP", "≈ 439.805 km"], ["TỚI MẶT TRĂNG", "384.400 km"]],
    scenes: [
      {
        title: "1. Thử thách 2 giây: Gấp đôi tờ giấy 0.1 mm đúng 42 lần?",
        purpose: "Kiểm tra trực giác con người trước sức mạnh bùng nổ của hàm số mũ 2^n.",
        script: "Gấp giấy 42 lần tới đâu? Giả sử có tờ giấy siêu rộng dày 0.1 mm, nếu gấp đôi liên tiếp đúng 42 lần thì chồng giấy cao cỡ nào?",
        cards: ["1 tờ giấy in chuẩn chỉ mỏng 0.1 mm", "Mỗi lần gấp đôi, độ dày nhân lên đúng 2 lần: h = 0.1 mm × 2^n", "Đoán nhanh: cao bằng cái bàn, tòa nhà 100 tầng, hay chạm vũ trụ?"],
      },
      {
        title: "2. Đáp án gây sốc: VƯỢT XA CẢ MẶT TRĂNG!",
        purpose: "2^42 bằng hơn 4.39 nghìn tỷ lớp, nhân 0.1 mm cho ra 439.805 km, vượt khoảng cách 384.400 km.",
        script: "Đáp án: Vượt xa cả Mặt Trăng! Vì 2 mũ 42 bằng hơn 4.39 nghìn tỷ lớp — nhân 0.1 mm ra tận 439.805 km, dài hơn quãng đường 384.400 km tới Mặt Trăng!",
        cards: ["Sau 10 lần gấp: dày 10 cm; sau 20 lần: vượt 100 m", "Sau 30 lần: vượt 107 km (chạm rìa không gian Kármán)", "Sau 42 lần: 0.1 mm × 4.398.046.511.104 ≈ 439.805 km!"],
      },
      {
        title: "3. Bài học toán học: Não người rất kém ước lượng hàm mũ!",
        purpose: "Tăng trưởng lũy thừa là động cơ của lãi kép, lây lan dịch bệnh và thuật toán nhị phân.",
        script: "Thực tế vật lý giấy thường chỉ gấp được khoảng 7 đến 12 lần, nhưng bài toán này cho thấy sức mạnh khủng khiếp của tăng trưởng hàm mũ trong lãi kép và mật mã!",
        cards: ["Kỷ lục thế giới (Britney Gallivan): gấp 12 lần với cuộn giấy dài 1.2 km", "Gấp thêm 1 lần (lần 43) là đủ đi tới Mặt Trăng rồi quay về!", "Đó là lý do lãi kép và độ dài khóa bit tăng sức mạnh cực nhanh"],
      },
    ],
  },
  {
    id: "birthday_paradox_quiz",
    match: /birthday\s*paradox|tr[uù]ng\s*sinh\s*nh[aậ]t.*23|ngh[iị]ch\s*l[yý]\s*sinh\s*nh[aậ]t/i,
    domain: "mathematics",
    contentFormat: "quiz_reveal",
    diagramType: "concept_map",
    viralHookLines: ["Bao nhiêu người để 50% trùng", "sinh nhật? 183 hay chỉ 23 người?!"],
    hookNarration: "Mấy người để trùng sinh nhật?",
    keyFormula: "KEY: P(trùng) = 1 - (365/365)·(364/365)...(343/365) ≈ 50.7%  |  C(23,2) = 253 cặp",
    statPills: [["SỐ NGƯỜI CẦN", "Chỉ 23 người!"], ["SỐ CẶP GHÉP", "253 cặp (C(23,2))"], ["XÁC SUẤT TRÙNG", "50.7% (70: 99.9%)"]],
    scenes: [
      {
        title: "1. Thử thách 2 giây: Cần bao nhiêu người để 50% có cặp trùng ngày sinh?",
        purpose: "Trực giác thường chia đôi 365 ra 183 người, nhưng xác suất ghép cặp tăng nhanh hơn nhiều.",
        script: "Mấy người để trùng sinh nhật? Một năm có 365 ngày — bạn đoán cần khoảng 180 người hay ít hơn để cơ hội có 2 người trùng ngày sinh vượt 50%?",
        cards: ["Một năm chuẩn có 365 ngày sinh có thể xảy ra", "Lưu ý: bất kỳ 2 người nào trùng nhau cũng tính, không chỉ trùng với bạn", "Trực giác hay đoán 183 người — nhưng đáp án sẽ khiến bạn giật mình!"],
      },
      {
        title: "2. Đáp án: CHỈ CẦN ĐÚNG 23 NGƯỜI (50.7%)!",
        purpose: "23 người tạo ra C(23,2) = 253 cặp so sánh độc lập, đẩy xác suất không trùng tụt xuống dưới 50%.",
        script: "Đáp án: Chỉ cần đúng 23 người! Vì 23 người ghép thành tận 253 cặp so sánh với nhau — xác suất để cả 253 cặp đều khác ngày sinh chỉ còn 49.3%!",
        cards: ["Số cặp ghép tăng theo bậc hai: C(n,2) = n·(n-1)/2 => 23 người = 253 cặp", "P(không trùng) = (365/365)·(364/365)...(343/365) ≈ 0.493", "Suy ra P(có ít nhất 1 cặp trùng) = 1 - 0.493 = 50.7%!"],
      },
      {
        title: "3. Ứng dụng mật mã: Tấn công Sinh nhật vào hàm băm!",
        purpose: "Chỉ cần 70 người xác suất đã là 99.9%; trong mật mã, nghịch lý này định cỡ độ dài mã băm.",
        script: "Lên tới 70 người, xác suất trùng đã đạt 99.9%! Trong an ninh mạng, tin tặc lợi dụng chính Nghịch lý Sinh nhật này để tìm va chạm hàm băm nhanh hơn bậc căn hai!",
        cards: ["Lớp học 30 người có tới 70.6% cơ hội có cặp trùng sinh nhật", "Mật mã: hàm băm n-bit cần khoảng 2^(n/2) phép thử để va chạm", "Vì thế SHA-256 phải dài tới 256 bit để chống tấn công sinh nhật"],
      },
    ],
  },
  {
    id: "hot_water_freeze_quiz",
    match: /mpemba|hot\s*water\s*freez|n[uư][oớ]c\s*[aấ]m.*[dđ][oô]ng\s*nhanh/i,
    domain: "physics",
    contentFormat: "quiz_reveal",
    diagramType: "concept_map",
    viralHookLines: ["Nước ấm hay nước lạnh đóng băng", "nhanh hơn? Hiệu ứng Mpemba!"],
    hookNarration: "Nước ấm đông nhanh hơn không?",
    keyFormula: "KEY: Hiệu ứng Mpemba => Xảy ra trong điều kiện đặc thù (bay hơi, đối lưu, siêu lạnh)",
    statPills: [["HIỆN TƯỢNG", "Hiệu ứng Mpemba"], ["ĐIỀU KIỆN", "Không phải mọi lúc"], ["CƠ CHẾ CHÍNH", "Bay hơi & Đối lưu"]],
    scenes: [
      {
        title: "1. Thử thách 2 giây: Nước ấm có thể đông nhanh hơn nước lạnh?",
        purpose: "Đặt câu hỏi về Hiệu ứng Mpemba — hiện tượng vật lý nổi tiếng và vẫn được nghiên cứu sâu.",
        script: "Nước ấm đông nhanh hơn không? Đổ hai cốc nước 70 độ C và 20 độ C vào tủ đông cùng lúc — liệu cốc nước nóng có bao giờ đóng băng trước?",
        cards: ["Trực giác nhiệt học: nước nóng phải nguội qua 20°C nên luôn chậm hơn", "Năm 1963, Erasto Mpemba thấy hỗn hợp kem nóng đông trước", "Vậy điều này luôn đúng, luôn sai, hay chỉ xảy ra trong điều kiện đặc biệt?"],
      },
      {
        title: "2. Đáp án: CÓ THỂ — nhưng chỉ trong điều kiện đặc thù!",
        purpose: "Hiệu ứng Mpemba không vi phạm nhiệt động lực học vì nước nóng thay đổi khối lượng và dòng đối lưu.",
        script: "Đáp án: CÓ THỂ trong điều kiện thích hợp! Khi làm lạnh, nước nóng bốc hơi làm giảm khối lượng nước còn lại, tạo dòng đối lưu mạnh và ít bị siêu lạnh hơn!",
        cards: ["Bay hơi: cốc nóng mất khối lượng nước nên ít nước cần đóng băng", "Đối lưu mạnh đưa nước nóng lên mặt thoáng tỏa nhiệt nhanh hơn", "Nước lạnh dễ rơi vào trạng thái siêu lạnh dưới 0°C mà chưa kết tinh"],
      },
      {
        title: "3. Trung thực khoa học: Hiệu ứng vẫn phụ thuộc mạnh vào thí nghiệm!",
        purpose: "Nếu đậy kín chống bay hơi và khuấy đều, nước lạnh vẫn đóng băng trước theo đúng quy luật.",
        script: "Lưu ý quan trọng: Hiệu ứng Mpemba không xảy ra mọi lúc! Nếu đậy kín hộp chống bay hơi và khống chế kết tinh, nước lạnh vẫn luôn đóng băng trước!",
        cards: ["Không có phép màu nào phá vỡ định luật nhiệt động lực học", "Kết quả phụ thuộc mạnh vào hình dạng cốc, khí hòa tan và độ kín nắp", "Các nhà vật lý vẫn đang mô phỏng hiệu ứng tương tự ở hệ lượng tử"],
      },
    ],
  },
  {
    id: "sound_in_space_quiz",
    match: /sound\s*in\s*space|v[uụ]\s*n[oổ]\s*v[uũ]\s*tr[uụ].*k[eê]u|[aâ]m\s*thanh\s*ngo[aà]i\s*v[uũ]\s*tr[uụ]/i,
    domain: "astronomy",
    contentFormat: "quiz_reveal",
    diagramType: "concept_map",
    viralHookLines: ["Vụ nổ tàu ngoài vũ trụ kêu to", "cỡ nào? Phim Hollywood nói dối!"],
    hookNarration: "Nổ vũ trụ kêu cỡ nào?",
    keyFormula: "KEY: Sóng âm là sóng cơ dọc  |  Chân không (ρ ≈ 0) => Cường độ âm = 0 dB",
    statPills: [["NGOÀI VŨ TRỤ", "0 dB (Im lặng)"], ["SÓNG ÂM", "Cần môi trường khí"], ["SÓNG RADIO", "Sóng điện từ (Được)"]],
    scenes: [
      {
        title: "1. Thử thách 2 giây: Vụ nổ tàu vũ trụ ngoài không gian kêu to cỡ nào?",
        purpose: "So sánh hiệu ứng âm thanh bùng nổ trong phim khoa học viễn tưởng với vật lý sóng cơ thật.",
        script: "Nổ vũ trụ kêu cỡ nào? Trong phim viễn tưởng tàu nổ rung trời, nhưng nếu bạn đứng cách đó vài mét ngoài không gian, bạn sẽ nghe thấy gì?",
        cards: ["Phim ảnh thường lồng tiếng nổ gầm vang khi tàu chiến bị phá hủy", "Ngoài không gian gần như là chân không, mật độ khí cực thấp", "Bạn đoán sẽ nghe tiếng nổ điếc tai, tiếng ù nhỏ, hay im phăng phắc?"],
      },
      {
        title: "2. Đáp án: 0 dB — IM LẶNG TUYỆT ĐỐI!",
        purpose: "Sóng âm là dao động cơ học truyền qua va chạm giữa các phân tử; không có phân tử thì không có âm.",
        script: "Đáp án: Im lặng tuyệt đối 0 dB! Sóng âm là sóng cơ cần các phân tử không khí va chạm truyền dao động — trong chân không vũ trụ không có khí để truyền âm!",
        cards: ["Trong không khí: âm thanh truyền qua dao động nén–giãn ở 343 m/s", "Trong chân không: không có hạt khí va chạm => sóng âm bị chặn đứng", "Mặt Trời bùng nổ dữ dội mỗi giây nhưng Trái Đất không nghe thấy gì"],
      },
      {
        title: "3. Vậy phi hành gia nói chuyện ngoài vũ trụ bằng cách nào?",
        purpose: "Họ dùng sóng vô tuyến (sóng điện từ) truyền qua chân không rồi đổi lại thành âm thanh trong mũ.",
        script: "Phi hành gia nói chuyện nhờ sóng vô tuyến — là sóng điện từ truyền thoải mái trong chân không với tốc độ ánh sáng, rồi loa trong mũ có không khí mới phát ra tiếng!",
        cards: ["Micro trong mũ thu giọng nói => chuyển thành sóng điện từ (Radio)", "Sóng điện từ không cần môi trường vật chất để truyền đi", "Hai mũ bảo hộ chạm nhau thì âm thanh vẫn truyền qua vỏ rắn!"],
      },
    ],
  },
  {
    id: "mirror_left_right_quiz",
    match:
      /mirror\s*(?:left|right|flip)|g[uươ]ng\s*[dđ][aả]o|left[\s-]*right\s*flip|tr[aá]i[\s-]*ph[aả]i.*g[uươ]ng/i,
    domain: "physics",
    contentFormat: "quiz_reveal",
    diagramType: "concept_map",
    viralHookLines: ["Gương đảo trái–phải?", "Hay đảo trước–sau?"],
    hookNarration: "Gương đảo trái-phải?",
    keyFormula:
      "KEY: Gương phẳng đảo trục pháp tuyến (trước↔sau)  |  Trái/phải là hệ quả của phép quay cơ thể + phản xạ",
    statPills: [["PHẢN XẠ", "i = r"], ["TRỤC ĐẢO", "Trước ↔ Sau"], ["ẢO ẢNH", "Trái/phải"]],
    scenes: [
      {
        title: "1. Thử thách 2 giây: Gương đảo trái–phải hay trên–dưới?",
        purpose: "Đặt câu hỏi về ảo giác phổ biến khi nhìn chữ viết trong gương.",
        script:
          "Gương đảo trái-phải? Giơ tay phải trước gương — tại sao bạn thấy 'tay trái', nhưng đầu vẫn ở trên chứ không bị lộn ngược?",
        cards: [
          "Trực giác: gương 'đảo trái phải' vì chữ viết bị ngược",
          "Nhưng trên–dưới vẫn đúng chỗ — mâu thuẫn?",
          "Bạn đoán: đảo trái–phải, đảo trên–dưới, hay đảo trước–sau?",
        ],
      },
      {
        title: "2. Đáp án: đảo TRƯỚC–SAU theo pháp tuyến gương",
        purpose:
          "Gương phẳng phản xạ đảo thành phần vuông góc với mặt gương; trục đứng và ngang song song mặt gương được bảo toàn.",
        script:
          "Đáp án: gương đảo trước–sau! Điểm trước mặt bạn bị phản xạ ra sau mặt gương; trái/phải chỉ xuất hiện khi bạn quay người để 'khớp' với ảnh!",
        cards: [
          "Pháp tuyến gương: tọa độ z → −z (trước↔sau)",
          "Trục x (ngang) và y (đứng) không bị đảo bởi phản xạ phẳng",
          "Chữ ngược vì bạn quay tờ giấy quanh trục đứng",
        ],
      },
      {
        title: "3. Quy luật: phản xạ i = r và ảnh ảo",
        purpose:
          "Ảnh trong gương phẳng là ảnh ảo đối xứng qua mặt gương; khoảng cách ảnh = khoảng cách vật.",
        script:
          "Ánh sáng đập vào gương với góc tới bằng góc phản xạ. Ảnh nằm đối xứng sau gương — hiểu trước–sau giúp bạn hết bối rối mỗi lần chỉnh tóc!",
        cards: [
          "Định luật phản xạ: góc tới = góc phản xạ",
          "Ảnh ảo: tia kéo dài giao nhau sau gương",
          "Gương cầu/lõm mới phóng đại hoặc thu nhỏ ảnh",
        ],
      },
    ],
  },
  {
    id: "light_earth_laps_number",
    match: /light\s*travels\s*earth|light\s*earth\s*(?:laps|7[,.]?5)|(?:laps|7[,.]?5)\s*(?:laps\s*)?number|[aá]nh\s*s[aá]ng.*7[,.]?5|light\s*speed\s*number|t[oố]c\s*[dđ][oộ]\s*[aá]nh\s*s[aá]ng.*tr[aá]i\s*[dđ][aấ]t/i,
    domain: "physics",
    contentFormat: "surprising_number",
    diagramType: "wave_pulse",
    viralHookLines: ["Ánh sáng vòng Trái Đất?", "≈ 7,5 vòng mỗi giây!"],
    hookNarration: "Ánh sáng: 7,5 vòng/giây!",
    keyFormula: "KEY: c ≈ 2.998×10⁸ m/s  |  C_Earth ≈ 4.0075×10⁷ m  |  c/C ≈ 7.5 vòng/s",
    statPills: [["c", "≈ 299.792 km/s"], ["CHU VI TRÁI ĐẤT", "≈ 40.075 km"], ["VÒNG / GIÂY", "≈ 7,5"]],
    scenes: [
      {
        title: "1. Con số sốc: 7,5 vòng Trái Đất mỗi giây",
        purpose: "Tốc độ ánh sáng trong chân không đủ để “lượn” quanh xích đạo khoảng bảy lần rưỡi trong một nhịp đếm.",
        script: "Ánh sáng: 7,5 vòng/giây! c ≈ 299.792 km/s chia chu vi ≈ 40.075 km cho ra gần 7,5 vòng Trái Đất mỗi giây!",
        cards: ["Hook số: ≈ 7,5 vòng xích đạo / giây", "c ≈ 299.792 km/s (định nghĩa mét gắn với c)", "Chu vi xích đạo ≈ 40.075 km"],
      },
      {
        title: "2. Cơ chế: c cố định, mét được neo vào c",
        purpose: "Mét SI được định nghĩa qua khoảng cách ánh sáng đi trong 1/299.792.458 giây — c không “ước lượng” nữa.",
        script: "Từ 1983, một mét là quãng đường ánh sáng đi trong đúng 1/299.792.458 giây. Vì thế c = 299.792.458 m/s theo định nghĩa, không phải đo lại mỗi lần!",
        cards: ["Mét SI neo vào c và đồng hồ nguyên tử", "Trong chân không c là cận trên tốc độ nhân quả", "Trong nước/thủy tinh ánh sáng chậm hơn vì tương tác môi trường"],
      },
      {
        title: "3. Đời thường: tín hiệu GPS và độ trễ ánh sáng",
        purpose: "Một giây ánh sáng ≈ 300.000 km — khoảng cách Mặt Trăng ≈ 1,3 giây ánh sáng.",
        script: "Mặt Trăng cách khoảng 1,3 giây ánh sáng; nói chuyện với tàu vũ trụ xa phải tính độ trễ. GPS cũng hiệu chỉnh thời gian vì ánh sáng và tương đối tính!",
        cards: ["1 giây ánh sáng ≈ 299.792 km", "Mặt Trăng ≈ 1,3 giây ánh sáng", "Hệ thống định vị phụ thuộc đồng bộ thời gian cực chính xác"],
      },
    ],
  },
  {
    id: "bee_wingbeat_number",
    match: /bee\s*wing|honeybee\s*wing|c[aá]nh\s*ong.*230|wingbeat\s*number|ong\s*m[aậ]t.*[dđ][aậ]p\s*c[aá]nh/i,
    domain: "biology",
    contentFormat: "surprising_number",
    diagramType: "wave_pulse",
    viralHookLines: ["Ong đập cánh bao nhanh?", "≈ 230 lần mỗi giây!"],
    hookNarration: "Ong mật: 230 nhịp/giây!",
    keyFormula: "KEY: f_wing ≈ 200–250 Hz  |  âm vo ve ≈ f_wing (cùng bậc)",
    statPills: [["TẦN SỐ CÁNH", "≈ 230 Hz"], ["CHU KỲ", "≈ 4,3 ms"], ["ÂM VO", "≈ cùng bậc Hz"]],
    scenes: [
      {
        title: "1. Con số sốc: ≈ 230 nhịp cánh / giây",
        purpose: "Ong mật (Apis) duy trì tần số đập cánh khoảng 200–250 Hz — tai người nghe thành tiếng vo đặc trưng.",
        script: "Ong mật: 230 nhịp/giây! Mỗi chu kỳ chỉ khoảng 4 mili giây — đủ nhanh để tạo tiếng vo ve bạn nghe thấy!",
        cards: ["Hook số: ≈ 230 Hz (nhịp/giây)", "Chu kỳ ≈ 1/230 ≈ 4,3 ms", "Tần số nằm trong dải nghe của người"],
      },
      {
        title: "2. Cơ chế: cơ gián tiếp + cộng hưởng ngực",
        purpose: "Cơ bay gián tiếp biến dạng bộ xương ngực; cánh được phóng theo cộng hưởng chứ không phải từng nhịp cơ 1:1 như tay người.",
        script: "Cơ bay của ong không kéo cánh từng cái như cơ tay: chúng bóp lồng ngực, cánh gắn vào khung cứng phóng theo cộng hưởng — nên đạt hàng trăm Hz!",
        cards: ["Cơ bay gián tiếp → biến dạng thorax", "Cộng hưởng giúp tiết kiệm năng lượng", "Tần số cao tạo lực nâng và kiểm soát ổn định"],
      },
      {
        title: "3. Đời thường: vì sao camera thường bị “nhòe cánh”",
        purpose: "Shutter chậm hơn chu kỳ cánh sẽ ghi vệt mờ; quay chậm hàng nghìn fps mới “đóng băng” từng nhịp.",
        script: "Máy ảnh thường mở màn trập lâu hơn 4 ms nên cánh ong thành vệt mờ. Muốn thấy từng nhịp cần quay chậm hàng nghìn khung hình mỗi giây!",
        cards: ["Chu kỳ cánh ngắn hơn thời gian phơi sáng thường gặp", "High-speed camera mới đóng băng chuyển động", "Âm vo ≈ dấu hiệu tần số cánh ngoài đồng"],
      },
    ],
  },
  {
    id: "human_atoms_number",
    match: /human\s*(?:body\s*)?atoms?|atoms?\s*in\s*(?:a\s*)?body|[aá]tom\s*c[oơ]\s*th[eể]|7\s*(?:e27|[×x]\s*10\^?27)|bao\s*nhi[eê]u\s*[aá]tom/i,
    domain: "chemistry",
    contentFormat: "surprising_number",
    diagramType: "molecular_rotor",
    viralHookLines: ["Cơ thể có bao nhiêu atom?", "≈ 7×10²⁷ — số khổng lồ!"],
    hookNarration: "Cơ thể: ≈ 7×10²⁷ atom!",
    keyFormula: "KEY: N ≈ (m / M) · N_A  |  ≈ 7×10²⁷ atom (người ≈70 kg, chủ yếu H₂O)",
    statPills: [["KHỐI LƯỢNG", "≈70 kg"], ["CHỦ YẾU", "H, O, C, N"], ["SỐ ATOM", "≈ 7×10²⁷"]],
    scenes: [
      {
        title: "1. Con số sốc: ≈ 7×10²⁷ atom",
        purpose: "Ước lượng bậc độ lớn: phần lớn khối lượng là nước và hợp chất hữu cơ — số hạt nguyên tử khoảng 10²⁷–10²⁸.",
        script: "Cơ thể: ≈ 7×10²⁷ atom! Viết ra là 7 theo sau 27 chữ số 0 — nhiều hơn cả số sao ước tính trong thiên hà gần!",
        cards: ["Hook số: ≈ 7×10²⁷ atom", "Bậc độ lớn phụ thuộc cân nặng & thành phần", "Đa số là hydrogen trong nước và mô"],
      },
      {
        title: "2. Cơ chế: mol × số Avogadro",
        purpose: "N = n · N_A với n = m/M; nước 18 g/mol và N_A ≈ 6.022×10²³ cho ra thang 10²⁷ khi nhân cả cơ thể.",
        script: "Lấy khối lượng từng nguyên tố chia khối lượng mol rồi nhân số Avogadro 6.022×10²³. Cộng hydrogen, oxy, carbon, nitơ… ra tổng ≈ 7×10²⁷!",
        cards: ["N_A ≈ 6.022×10²³ hạt / mol", "Nước ≈ 18 g/mol → số phân tử khổng lồ", "Mỗi phân tử H₂O có 3 atom → nhân thêm hệ số"],
      },
      {
        title: "3. Đời thường: thở một hơi cũng “đổi” vô số atom",
        purpose: "Trao đổi khí và ăn uống liên tục thay nguyên tử; sau năm bạn không còn cùng một tập hợp atom như lúc sinh.",
        script: "Bạn thở, uống nước, ăn uống — hàng tỷ tỷ atom ra vào mỗi ngày. Con số 10²⁷ không đứng yên: cơ thể là dòng chảy vật chất có tổ chức!",
        cards: ["Hô hấp & tiêu hóa đổi tập hợp nguyên tử", "Đồng vị đánh dấu cho thấy mô tái tạo theo thời gian", "Hằng số Avogadro biến gram nhỏ thành số hạt khổng lồ"],
      },
    ],
  },
  {
    id: "dna_length_number",
    match: /dna\s*length|unwound\s*dna|2\s*m(?:eters?)?\s*dna|adn.*2\s*m[eé]t|chi[eề]u\s*d[aà]i\s*adn/i,
    domain: "biology",
    contentFormat: "surprising_number",
    diagramType: "ribosome_mrna",
    viralHookLines: ["ADN trong mỗi tế bào?", "Kéo ra dài ≈ 2 mét!"],
    hookNarration: "ADN tế bào: ≈ 2 mét!",
    keyFormula: "KEY: L ≈ N_bp · 0.34 nm  |  ≈ 6×10⁹ bp → L ≈ 2 m (nhân tế bào người lưỡng bội)",
    statPills: [["CẶP BAZƠ", "≈ 6×10⁹"], ["BƯỚC XOẮN", "0.34 nm/bp"], ["CHIỀU DÀI", "≈ 2 m"]],
    scenes: [
      {
        title: "1. Con số sốc: ≈ 2 mét ADN trong nhân tế bào",
        purpose: "Genome người lưỡng bội khoảng 6 tỷ cặp bazơ; mỗi cặp cách ≈ 0.34 nm trên chuỗi B-DNA.",
        script: "ADN tế bào: ≈ 2 mét! Khoảng 6 tỷ cặp bazơ nhân 0.34 nanomet cho chiều dài nếu kéo thẳng sợi double helix!",
        cards: ["Hook số: ≈ 2 m ADN / tế bào lưỡng bội", "≈ 6×10⁹ cặp bazơ (order of magnitude)", "Khoảng cách dọc trục ≈ 0.34 nm mỗi cặp bazơ"],
      },
      {
        title: "2. Cơ chế: đóng gói chromatin siêu đặc",
        purpose: "Histone + cuộn nucleosome rồi loop/domain nhét 2 m vào nhân chỉ khoảng micromet.",
        script: "Nhân tế bào chỉ khoảng vài micromet: ADN cuộn quanh histone thành nucleosome, rồi nén thành chromatin — giống cuộn dây cực dài vào hộp siêu nhỏ!",
        cards: ["Nucleosome: ADN quấn lõi histone", "Chromatin loop giúp điều hòa gen", "Không phải 'sợi rối' — có tổ chức theo vùng"],
      },
      {
        title: "3. Đời thường: mỗi lần phân bào phải sao chép toàn bộ",
        purpose: "Trước khi tế bào chia, toàn bộ ≈ 2 m được sao chép một lần với enzyme polymerase.",
        script: "Trước khi chia đôi, tế bào phải sao chép gần như toàn bộ 2 mét ADN đó. Sai một chữ cũng có thể thành đột biến — nên sửa lỗi DNA cực quan trọng!",
        cards: ["Nhân đôi ADN trước phân bào", "Polymerase + proofreading giảm lỗi", "Đột biến = thay đổi trình tự bazơ"],
      },
    ],
  },
  {
    id: "heart_daily_volume_number",
    match: /heart\s*(?:pumps?|daily)|7500\s*l|tim\s*b[oơ]m|7[,.]?500\s*l[ií]t|blood\s*volume\s*day/i,
    domain: "biology",
    contentFormat: "surprising_number",
    diagramType: "wave_pulse",
    viralHookLines: ["Tim bơm bao nhiêu máu/ngày?", "Khoảng 7.500 lít!"],
    hookNarration: "Tim: ≈ 7.500 L/ngày!",
    keyFormula: "KEY: V_ngày ≈ HR · SV · 1440 min  |  ≈ 70·70·1440 mL ≈ 7.0×10⁶ mL ≈ 7.000–7.500 L",
    statPills: [["NHỊP NGHỈ", "≈ 70 bpm"], ["THỂ TÍCH NHÁT", "≈ 70 mL"], ["/ NGÀY", "≈ 7.500 L"]],
    scenes: [
      {
        title: "1. Con số sốc: ≈ 7.500 lít máu mỗi ngày",
        purpose: "Ở nhịp nghỉ ≈ 70 nhịp/phút và thể tích nhát bóp ≈ 70 mL, lưu lượng ngày đạt hàng nghìn lít.",
        script: "Tim: ≈ 7.500 L/ngày! Khoảng 70 nhịp mỗi phút nhân 70 mililit mỗi nhát, nhân 1.440 phút — tương đương vài tấn chất lỏng bơm quanh cơ thể!",
        cards: ["Hook số: ≈ 7.500 L / ngày (bậc độ lớn)", "Công suất nghỉ: HR × SV", "1440 phút trong một ngày"],
      },
      {
        title: "2. Cơ chế: cung lượng tim = nhịp × thể tích nhát",
        purpose: "Cardiac output CO = HR × SV; tích phân theo thời gian cho thể tích ngày.",
        script: "Bác sĩ gọi là cung lượng tim: nhịp nhân thể tích máu mỗi nhát bóp. Khi chạy, cả hai tăng — tổng máu bơm trong ngày còn lớn hơn mức nghỉ!",
        cards: ["CO = HR × SV", "Vận động làm tăng HR và thường cả SV", "Van tim một chiều giữ dòng chảy đúng chiều"],
      },
      {
        title: "3. Đời thường: vì sao nghỉ ngơi và muối quan trọng",
        purpose: "Tim làm việc liên tục; huyết áp và thể tích tuần hoàn ảnh hưởng gánh nặng cơ tim.",
        script: "Tim không được nghỉ cả ngày như cơ tay. Ngủ đủ, vận động đều và kiểm soát huyết áp giúp giảm gánh nặng cho cái bơm 7.500 lít này!",
        cards: ["Cơ tim cần oxy liên tục qua mạch vành", "Huyết áp cao = hậu tải lớn hơn", "Thói quen sống tác động trực tiếp lên CO"],
      },
    ],
  },
  {
    id: "neutron_star_teaspoon_number",
    match:
      /neutron\s*star\s*teaspoon|teaspoon\s*(?:of\s*)?neutron|110\s*m(?:illion)?\s*t(?:ons?)?|th[iì]a\s*(?:sao\s*)?neutron|sao\s*neutron.*(?:th[iì]a|110)/i,
    domain: "astronomy",
    contentFormat: "surprising_number",
    diagramType: "pulsar_beam",
    viralHookLines: ["1 thìa sao neutron?", "≈ 110 triệu tấn!"],
    hookNarration: "1 thìa neutron: 110 triệu tấn!",
    keyFormula:
      "KEY: m ≈ ρ_nuc · V  |  ρ_nuc ≈ 10¹⁷–10¹⁸ kg/m³  |  V_thìa ≈ 5 mL → m ≈ 10¹¹–10¹² kg (≈ 10⁸–10⁹ tấn)",
    statPills: [["ρ HẠT NHÂN", "≈ 10¹⁷ kg/m³"], ["V THÌA", "≈ 5 mL"], ["KHỐI LƯỢNG", "≈ 110×10⁶ t"]],
    scenes: [
      {
        title: "1. Con số sốc: ≈ 110 triệu tấn trong một thìa",
        purpose:
          "Mật độ vật chất sao neutron gần mật độ hạt nhân; vài mililit đã có khối lượng kiểu núi.",
        script:
          "1 thìa neutron: 110 triệu tấn! Vật chất sao neutron đặc gần mức hạt nhân — chỉ khoảng 5 mililit đã nặng cỡ hàng trăm triệu tấn!",
        cards: [
          "Hook số: ≈ 110 triệu tấn / thìa (bậc độ lớn phổ biến)",
          "ρ ≈ 10¹⁷ kg/m³ (gần mật độ hạt nhân)",
          "V_thìa ≈ 5 cm³ = 5×10^-6 m³",
        ],
      },
      {
        title: "2. Cơ chế: suy biến neutron sau siêu tân tinh",
        purpose:
          "Lõi sao sụp đổ ép proton+electron thành neutron; áp suất suy biến chống sụp thành hố đen trong dải khối lượng điển hình.",
        script:
          "Sau siêu tân tinh, lực hấp dẫn ép proton và electron thành neutron siêu đặc. Áp suất suy biến neutron giữ ngôi sao không sụp hết — trừ khi khối lượng vượt ngưỡng!",
        cards: [
          "e- + p+ → n + ν (trong lõi sụp)",
          "Áp suất suy biến fermion chống hấp dẫn",
          "Khối lượng điển hình ≈ 1.4 M_Sun; bán kính ≈ 10–14 km",
        ],
      },
      {
        title: "3. Đời thường: vì sao không 'cầm' được thìa đó",
        purpose:
          "Trên Trái Đất không tồn tại mẫu vật tự do — hấp dẫn và phóng xạ; ẩn dụ giúp hình dung mật độ, không phải đồ gia dụng.",
        script:
          "Không ai xúc được thìa sao neutron trên Trái Đất — nó sẽ xuyên nền và phát bức xạ cực mạnh. Con số chỉ để bạn cảm nhận mật độ hạt nhân lớn cỡ nào!",
        cards: [
          "Ẩn dụ mật độ, không phải vật cầm tay",
          "Sao neutron thật: từ trường + bức xạ cực mạnh",
          "Pulsar = sao neutron quay + chùm sóng vô tuyến",
        ],
      },
    ],
  },
  {
    id: "speed_of_sound_number",
    match:
      /speed\s*of\s*sound|343\s*m\s*\/?\s*s|t[oố]c\s*[dđ][oộ]\s*[aâ]m\s*thanh|[aâ]m\s*thanh.*343/i,
    domain: "physics",
    contentFormat: "surprising_number",
    diagramType: "wave_pulse",
    viralHookLines: ["Tốc độ âm thanh?", "≈ 343 m/s (không khí)!"],
    hookNarration: "Âm thanh: 343 m/s!",
    keyFormula:
      "KEY: v ≈ √(γRT/M)  |  Không khí khô 20°C: v ≈ 343 m/s ≈ 1.235 km/h ≈ 1 km / 2.9 s",
    statPills: [["20°C", "≈ 343 m/s"], ["≈ km/h", "≈ 1.235"], ["1 km", "≈ 2.9 s"]],
    scenes: [
      {
        title: "1. Con số sốc: ≈ 343 m/s trong không khí",
        purpose:
          "Ở 20°C, sóng âm trong không khí khô lan khoảng 343 mét mỗi giây — nhanh hơn xe đua nhưng chậm hơn ánh sáng gấp triệu lần.",
        script:
          "Âm thanh: 343 m/s! Trong không khí khoảng 20°C, tiếng nói của bạn đi gần 1.235 km/h — đủ để vượt 1 km trong khoảng 3 giây!",
        cards: [
          "Hook số: ≈ 343 m/s (không khí khô, ≈ 20°C)",
          "≈ 1.235 km/h — nhanh hơn hầu hết phương tiện mặt đất",
          "Ánh sáng vẫn nhanh hơn khoảng 874.000 lần",
        ],
      },
      {
        title: "2. Cơ chế: v phụ thuộc nhiệt độ và môi trường",
        purpose:
          "Công thức xấp xỉ khí lý tưởng v = √(γRT/M); không khí nóng → phân tử nhanh hơn → âm nhanh hơn.",
        script:
          "Âm là sóng nén–giãn: phân tử không khí đụng nhau truyền dao động. Trời nóng hơn thì chúng chuyển động nhanh hơn — tốc độ âm tăng khoảng 0.6 m/s mỗi độ C!",
        cards: [
          "v ≈ √(γRT/M) với γ ≈ 1.4 cho không khí",
          "Nước: âm ≈ 1.480 m/s — nhanh hơn không khí nhiều",
          "Chân không: không có hạt → không truyền sóng âm",
        ],
      },
      {
        title: "3. Đời thường: sấm, máy bay và độ trễ",
        purpose:
          "Đếm giây giữa chớp và sấm ước khoảng cách; máy bay vượt âm tạo sóng xung kích.",
        script:
          "Thấy chớp rồi mới nghe sấm vì ánh sáng tới gần như tức thì còn âm chậm. Mỗi 3 giây trễ ≈ thêm 1 km — và máy bay siêu thanh phải vượt bức tường 343 m/s đó!",
        cards: [
          "Quy tắc sấm: ≈ 1 km mỗi 3 giây trễ",
          "Mach 1 ≈ tốc độ âm tại điều kiện địa phương",
          "Độ cao/nhiệt độ thay đổi Mach 1 trên máy bay",
        ],
      },
    ],
  },
  {
    id: "avogadro_number",
    match:
      /avogadro|6[,.]?022\s*[×x*]?\s*10\s*\^?\s*23|s[oố]\s*avogadro|m[oộ]t\s*mol.*10\s*\^?\s*23/i,
    domain: "chemistry",
    contentFormat: "surprising_number",
    diagramType: "concept_map",
    viralHookLines: ["Một mol có bao nhiêu?", "6,022×10²³ hạt!"],
    hookNarration: "Một mol: 6,022×10²³!",
    keyFormula:
      "KEY: N_A ≈ 6.02214076×10²³ mol^-1  |  Định nghĩa SI: 1 mol chứa đúng N_A thực thể",
    statPills: [["N_A", "6.022×10²³"], ["1 MOL", "N_A hạt"], ["SI", "Định nghĩa cố định"]],
    scenes: [
      {
        title: "1. Con số sốc: 6,022×10²³ hạt trong một mol",
        purpose:
          "Hằng số Avogadro biến gam trên bàn cân thành số hạt khổng lồ — cầu nối khối lượng vĩ mô và nguyên tử.",
        script:
          "Một mol: 6,022×10²³! Đó là số nguyên tử carbon-12 trong đúng 12 gam — nhiều hơn số cát trên mọi bãi biển bạn tưởng tượng!",
        cards: [
          "Hook số: N_A ≈ 6,022×10²³ / mol",
          "1 mol C-12 = 12 g chứa đúng N_A nguyên tử",
          "Con số lớn đến mức không đếm tay được trong đời người",
        ],
      },
      {
        title: "2. Cơ chế: định nghĩa SI neo vào N_A",
        purpose:
          "Từ 2019, mol được định nghĩa bằng cách cố định N_A — không còn phụ thuộc 'khối lượng nguyên tử carbon' theo kiểu cũ.",
        script:
          "Hệ SI neo N_A = 6.02214076×10²³ mol^-1. Một mol là lượng chất chứa đúng bấy nhiêu thực thể — nguyên tử, phân tử, hay ion!",
        cards: [
          "N_A cố định theo định nghĩa SI (2019)",
          "Khối lượng mol M nối gam ↔ số hạt qua n = N/N_A",
          "Dùng cho khí lý tưởng, dung dịch, phản ứng hóa học",
        ],
      },
      {
        title: "3. Đời thường: viên thuốc và hơi thở",
        purpose:
          "Một thìa muối hay một hơi thở chứa hàng tỷ tỷ phân tử — hóa học định lượng bắt đầu từ N_A.",
        script:
          "Một thìa muối ăn cũng chứa hàng tỷ tỷ phân tử NaCl. Biết N_A, bạn chuyển từ 'gam trên cân' sang 'số hạt đang phản ứng'!",
        cards: [
          "Dược sĩ/kỹ sư dùng mol để định lượng chính xác",
          "Phương trình hóa học cân bằng theo mol, không theo gam",
          "N_A là cầu nối thế giới nhìn thấy và thế giới nguyên tử",
        ],
      },
    ],
  },
  {
    id: "ice_floats_quiz",
    match:
      /ice\s*float|why\s*(?:does\s*)?ice\s*float|b[aă]ng\s*n[oổ]i|t[aạ]i\s*sao\s*b[aă]ng\s*n[oổ]i|density\s*of\s*ice/i,
    domain: "chemistry",
    contentFormat: "quiz_reveal",
    diagramType: "concept_map",
    viralHookLines: ["Vì sao băng nổi?", "Nhẹ hơn nước lỏng!"],
    hookNarration: "Vì sao băng nổi?",
    keyFormula:
      "KEY: ρ_băng ≈ 0.917 g/cm³ < ρ_nước ≈ 1.000 g/cm³  |  Mạng liên kết hydro mở rộng thể tích khi đông đặc",
    statPills: [["ρ BĂNG", "≈ 0.917"], ["ρ NƯỚC", "≈ 1.000"], ["ΔV", "Nở khi đông"]],
    scenes: [
      {
        title: "1. Thử thách 2 giây: Vì sao cục đá nổi trên nước?",
        purpose:
          "Hầu hết chất rắn chìm trong chính chất lỏng của chúng — nước là ngoại lệ phổ biến khiến băng nổi.",
        script:
          "Vì sao băng nổi? Đa số chất đặc hơn khi đông đặc rồi chìm — vậy đá viên trên ly nước đang phá quy tắc nào?",
        cards: [
          "Trực giác: rắn thường đặc hơn lỏng → chìm",
          "Nhưng đá viên nổi — mâu thuẫn?",
          "Bạn đoán: không khí trong băng, hay cấu trúc phân tử?",
        ],
      },
      {
        title: "2. Đáp án: mạng H-bond làm băng 'rỗng' hơn",
        purpose:
          "Khi đông, phân tử H₂O xếp thành mạng liên kết hydro dạng mở — cùng khối lượng chiếm thể tích lớn hơn → mật độ thấp hơn.",
        script:
          "Đáp án: cấu trúc tinh thể! Liên kết hydro giữ các phân tử nước xa nhau hơn trong băng so với nước lỏng — mật độ giảm còn khoảng 0.917 g/cm³!",
        cards: [
          "ρ_băng ≈ 0.917 g/cm³ < ρ_nước lỏng ≈ 1.0",
          "Mạng H-bond dạng mở → thể tích tăng khi đông",
          "Không phải 'bọt khí' quyết định việc nổi",
        ],
      },
      {
        title: "3. Đời thường: hồ đóng băng từ trên xuống",
        purpose:
          "Lớp băng nổi cách nhiệt giúp nước dưới còn lỏng — sinh thái mùa đông phụ thuộc ngoại lệ này.",
        script:
          "Hồ đóng băng từ mặt trước: lớp nổi cách nhiệt, cá vẫn sống dưới nước lỏng. Nếu băng chìm, hồ sẽ đông đặc từ đáy lên!",
        cards: [
          "Băng mặt hồ = lớp cách nhiệt tự nhiên",
          "Nước đặc nhất quanh ≈ 4°C chìm xuống đáy",
          "Ngoại lệ của nước nuôi sống hệ sinh thái mùa đông",
        ],
      },
    ],
  },
  {
    id: "blood_blue_veins_myth",
    match:
      /blood\s*(?:is\s*)?blue|blue\s*veins?|m[aá]u\s*xanh|t[iĩ]nh\s*m[aạ]ch\s*xanh|veins?\s*blue\s*myth/i,
    domain: "biology",
    contentFormat: "myth_vs_fact",
    diagramType: "vein_skin",
    viralHookLines: ["Máu trong tĩnh mạch xanh?", "SAI — máu vẫn đỏ!"],
    hookNarration: "Máu tĩnh mạch xanh? SAI!",
    keyFormula:
      "KEY: Hb-O₂ đỏ tươi | deoxy-Hb đỏ thẫm  |  'Xanh' = tán xạ ánh sáng qua da + thành mạch",
    statPills: [["ĐỘNG MẠCH", "Đỏ tươi"], ["TĨNH MẠCH", "Đỏ thẫm"], ["NHÌN XANH", "Ảo giác da"]],
    scenes: [
      {
        title: "1. Lầm tưởng: máu xanh trong tĩnh mạch?",
        purpose:
          "Nhiều sơ đồ sách vẽ tĩnh mạch xanh và động mạch đỏ — người xem hiểu nhầm máu đổi màu thành xanh.",
        script:
          "Máu tĩnh mạch xanh? SAI! Máu thiếu oxy vẫn đỏ thẫm, không phải xanh — màu xanh bạn thấy dưới da là ảo giác quang học!",
        cards: [
          "Lầm tưởng: sơ đồ xanh/đỏ = máu đổi thành xanh",
          "Máu rút từ tĩnh mạch thực tế vẫn đỏ sẫm",
          "Không có 'máu xanh' kiểu cua móng ngựa ở người",
        ],
      },
      {
        title: "2. Cơ chế: hemoglobin + tán xạ qua da",
        purpose:
          "Oxy gắn Hb làm đỏ tươi; deoxy-Hb đỏ sẫm hơn. Da hấp thụ đỏ và tán xạ xanh nên mạch nông trông xanh.",
        script:
          "Hemoglobin mang oxy thì đỏ tươi; thiếu oxy vẫn đỏ thẫm. Ánh sáng đỏ bị da hấp thụ nhiều hơn — ánh xanh tán xạ ra khiến tĩnh mạch trông xanh!",
        cards: [
          "Hb-O₂: đỏ tươi | deoxy-Hb: đỏ thẫm (không xanh)",
          "Da + mô: tán xạ Rayleigh/Mie lệch về xanh",
          "Độ sâu mạch nông càng làm lệch màu quan sát",
        ],
      },
      {
        title: "3. Đời thường: sách giáo khoa và xét nghiệm",
        purpose:
          "Mã màu đỏ/xanh trên hình minh họa chỉ để phân biệt chiều dòng chảy, không phải màu máu thật.",
        script:
          "Sơ đồ xanh/đỏ giúp học sinh nhớ chiều máu — không phải màu ống nghiệm. Lấy máu tĩnh mạch, bạn luôn thấy đỏ!",
        cards: [
          "Minh họa xanh/đỏ = chiều dòng, không phải sắc máu",
          "Ống nghiệm máu tĩnh mạch: đỏ sẫm rõ ràng",
          "Cua móng ngựa mới dùng hemocyanin xanh đồng",
        ],
      },
    ],
  },
  {
    id: "heat_loss_head_myth",
    match:
      /heat\s*loss.*head|m[aấ]t\s*nhi[eệ]t.*[dđ][aầ]u|nhi[eệ]t.*qua\s*[dđ][aầ]u|40\s*%.*(?:heat|nhi[eệ]t).*(?:head|[dđ][aầ]u)/i,
    domain: "biology",
    contentFormat: "myth_vs_fact",
    diagramType: "body_heat",
    viralHookLines: ["Mất 40% nhiệt qua đầu?", "SAI — chỉ khoảng 7-10%!"],
    hookNarration: "40% nhiệt qua đầu? SAI!",
    keyFormula:
      "KEY: Đầu ≈ 7-10% diện tích da | Mất nhiệt theo diện tích vùng lộ",
    statPills: [["ĐẦU", "≈7-10% da"], ["40%", "Lầm tưởng"], ["CHE VÙNG LỘ", "Giảm mất nhiệt"]],
    scenes: [
      {
        title: "1. Lầm tưởng: 40% nhiệt thoát qua đầu?",
        purpose: "Đầu trần sáng nóng nhưng chỉ chiếm khoảng 7-10% diện tích da, không phải 40%.",
        script: "40% nhiệt qua đầu? SAI! Đầu chỉ chiếm khoảng bảy đến mười phần trăm diện tích da!",
        cards: ["Đầu ≈ 7-10% diện tích da", "Hạt nhiệt bay khỏi vùng lộ", "Không phải 40% cố định"],
      },
      {
        title: "2. Cơ chế: vùng nào lộ, vùng đó mất nhiệt",
        purpose: "Mất nhiệt tỉ lệ diện tích vùng lộ: đầu, tay, chân hay thân lộ đều thoát nhiệt tương ứng.",
        script: "Vùng nào lộ, vùng đó mất nhiệt! Tay, chân hay thân lộ ra đều thoát nhiệt theo diện tích của chúng!",
        cards: ["Mất nhiệt theo diện tích vùng lộ", "Tay/chân lộ cũng thoát nhiệt", "Thân lộ diện tích lớn mất nhiều hơn"],
      },
      {
        title: "3. Đời thường: mũ và găng che vùng lộ",
        purpose: "Đội mũ, đeo găng che vùng lộ làm hạt nhiệt giảm rõ rệt.",
        script: "Đội mũ, đeo găng là che vùng lộ! Hạt nhiệt giảm ngay — giữ ấm đúng chỗ đang hở!",
        cards: ["Mũ che đầu: hạt nhiệt giảm", "Găng che tay: hạt nhiệt giảm", "Giữ ấm vùng đang lộ"],
      },
    ],
  },
  {
    id: "earth_spin_equator_number",
    match:
      /earth\s*(?:spin|rotation|equator)|1[,.]?670\s*km\s*\/?\s*h|t[oố]c\s*[dđ][oộ]\s*quay.*x[ií]ch\s*[dđ][aạ]o|x[ií]ch\s*[dđ][aạ]o.*1[,.]?670/i,
    domain: "astronomy",
    contentFormat: "surprising_number",
    diagramType: "concept_map",
    viralHookLines: ["Bạn đang bay nhanh cỡ nào?", "≈ 1.670 km/h ở xích đạo!"],
    hookNarration: "Xích đạo: ≈ 1.670 km/h!",
    keyFormula:
      "KEY: v = 2πR/T  |  R_eq ≈ 6.378 km, T_sidereal ≈ 86.164 s → v_eq ≈ 465 m/s ≈ 1.670 km/h",
    statPills: [["v XÍCH ĐẠO", "≈ 1.670 km/h"], ["v POLE", "≈ 0"], ["T SIDEREAL", "≈ 23h 56m"]],
    scenes: [
      {
        title: "1. Con số sốc: ≈ 1.670 km/h khi đứng yên ở xích đạo",
        purpose:
          "Trái Đất tự quay mang bạn theo vòng lớn nhất tại xích đạo — nhanh hơn hầu hết máy bay thương mại.",
        script:
          "Xích đạo: ≈ 1.670 km/h! Bạn đứng yên trên bãi biển vẫn đang 'bay' quanh trục Trái Đất nhanh hơn tàu siêu tốc!",
        cards: [
          "Hook số: v_eq ≈ 1.670 km/h ≈ 465 m/s",
          "Chu vi xích đạo ≈ 40.075 km mỗi ngày sao",
          "Nhanh hơn nhiều máy bay dân dụng hành trình",
        ],
      },
      {
        title: "2. Cơ chế: v = 2πR/T — phụ thuộc vĩ độ",
        purpose:
          "Bán kính quỹ đạo quay = R·cos(φ); cực có v ≈ 0, xích đạo cực đại.",
        script:
          "Công thức v = 2πR/T với ngày sidereal ≈ 23 giờ 56 phút. Càng gần cực, vòng quay nhỏ hơn — tốc độ tuyến tính giảm theo cos(vĩ độ)!",
        cards: [
          "T_sidereal ≈ 86.164 s (không phải 86.400 s mặt trời)",
          "v(φ) ≈ v_eq · cos(φ)",
          "Việt Nam ≈ 10–23°N: vẫn hàng trăm m/s",
        ],
      },
      {
        title: "3. Đời thường: tại sao không bị thổi bay?",
        purpose:
          "Bạn và không khí cùng quay; cảm giác đứng yên vì cùng hệ quy chiếu quay.",
        script:
          "Không khí, đất, và bạn quay cùng tốc độ nên không có gió 'quay Trái Đất' thổi bay bạn. Tên lửa vẫn phải cộng vận tốc này khi phóng gần xích đạo!",
        cards: [
          "Cùng hệ quay → cảm giác đứng yên",
          "Sân bay vũ trụ gần xích đạo tận dụng v_eq",
          "Coriolis xuất hiện khi chuyển động tương đối",
        ],
      },
    ],
  },
  {
    id: "lightning_hotter_sun_quiz",
    match:
      /lightning\s*(?:hotter|temperature)|sét\s*n[oó]ng\s*h[oơ]n|30[,.]?000\s*K|hotter\s*than\s*(?:the\s*)?sun.*lightning|lightning.*sun\s*surface/i,
    domain: "physics",
    contentFormat: "quiz_reveal",
    diagramType: "concept_map",
    viralHookLines: ["Sét nóng hơn Mặt Trời?", "Có — kênh ≈ 30.000 K!"],
    hookNarration: "Sét nóng hơn Mặt Trời?",
    keyFormula:
      "KEY: T_sét ≈ 20.000–30.000 K  |  Quang cầu Mặt Trời ≈ 5.772 K  |  Plasma kênh sét ion hóa mạnh",
    statPills: [["T SÉT", "≈ 30.000 K"], ["T MẶT TRỜI", "≈ 5.772 K"], ["ΔT", "Gấp ≈ 5×"]],
    scenes: [
      {
        title: "1. Thử thách 2 giây: Sét có nóng hơn bề mặt Mặt Trời?",
        purpose:
          "Trực giác thường nghĩ Mặt Trời luôn 'nóng nhất' — nhưng kênh plasma sét đạt nhiệt độ cực cao trong tích tắc.",
        script:
          "Sét nóng hơn Mặt Trời? Một tia sét kéo dài chưa đầy một giây — liệu lõi kênh đó có thể nóng hơn quang cầu Mặt Trời không?",
        cards: [
          "Quang cầu Mặt Trời ≈ 5.772 K",
          "Sét: dòng điện khổng lồ qua không khí",
          "Bạn đoán: sét mát hơn, ngang bằng, hay nóng hơn?",
        ],
      },
      {
        title: "2. Đáp án: CÓ — kênh sét ≈ 20.000–30.000 K",
        purpose:
          "Dòng cực mạnh đốt nóng và ion hóa không khí thành plasma; nhiệt độ kênh vượt xa bề mặt Mặt Trời nhìn thấy.",
        script:
          "Đáp án: Có! Kênh sét đạt khoảng 20.000–30.000 K — nóng gấp khoảng 5 lần quang cầu Mặt Trời — dù chỉ tồn tại trong tích tắc!",
        cards: [
          "T_sét ≈ 20.000–30.000 K (plasma kênh)",
          "T_quang cầu ≈ 5.772 K",
          "Lõi Mặt Trời vẫn nóng hơn nhiều (≈ 15×10⁶ K)",
        ],
      },
      {
        title: "3. Đời thường: tiếng nổ và ánh chớp",
        purpose:
          "Không khí nở nóng tạo sóng xung kích (sấm); ánh sáng xanh-trắng từ plasma nóng cực nhanh.",
        script:
          "Không khí bị nung nở đột ngột tạo sóng xung kích — đó là tiếng sấm. Ánh chớp trắng-xanh chính là bức xạ từ plasma siêu nóng đó!",
        cards: [
          "Sấm = sóng xung kích từ không khí nở nóng",
          "Ánh chớp: bức xạ continuum + vạch khí ion hóa",
          "An toàn: tránh chỗ cao/hở khi có sét",
        ],
      },
    ],
  },
  {
    id: "chameleon_camouflage_myth",
    match:
      /chameleon\s*camouflage|chameleon\s*color|t[aă]c\s*k[eè]\s*(?:[dđ][oổ]i\s*m[aà]u|ng[uụ]y\s*trang)|camouflage\s*chameleon/i,
    domain: "biology",
    contentFormat: "myth_vs_fact",
    diagramType: "concept_map",
    viralHookLines: ["Đổi màu để ẩn nấp?", "SAI — để giao tiếp!"],
    hookNarration: "Đổi màu để ẩn? SAI!",
    keyFormula:
      "KEY: Sắc tố + tinh thể iridophore  |  Đổi màu = tín hiệu xã hội / nhiệt / tâm trạng > ngụy trang thuần",
    statPills: [["NGỤY TRANG", "Phụ"], ["TÍN HIỆU", "Chính"], ["CƠ CHẾ", "Iridophore"]],
    scenes: [
      {
        title: "1. Lầm tưởng: đổi màu chỉ để ngụy trang?",
        purpose:
          "Phim ảnh gắn tắc kè với 'biến hình theo nền' — thực tế ưu tiên giao tiếp và điều nhiệt hơn là khớp màu nền mọi lúc.",
        script:
          "Đổi màu để ẩn? SAI! Chúng đổi màu chủ yếu để báo hiệu đồng loại, thể hiện tâm trạng và điều nhiệt — không phải sao chép màu nền!",
        cards: [
          "Lầm tưởng: luôn khớp màu lá/đất như áo tàng hình",
          "Quan sát thực địa: tín hiệu xã hội rõ hơn 'copy nền'",
          "Nhiều loài vẫn lộ hình khi đứng yên trên nền tương phản",
        ],
      },
      {
        title: "2. Cơ chế: iridophore + tế bào sắc tố",
        purpose:
          "Lớp tinh thể nano đổi khoảng cách → phản xạ bước sóng khác; melanophore/chromatophore điều chỉnh độ tối.",
        script:
          "Dưới da có iridophore: tinh thể nano xếp lại khoảng cách để đổi màu phản xạ. Kết hợp sắc tố, chúng 'vẽ' tín hiệu chứ không quét nền theo thời gian thực!",
        cards: [
          "Iridophore: tinh thể chỉnh khoảng cách → đổi màu",
          "Melanophore làm tối/sáng nhanh",
          "Não + hormone điều khiển theo ngữ cảnh xã hội",
        ],
      },
      {
        title: "3. Đời thường: xem đúng tín hiệu, đừng chờ 'tàng hình'",
        purpose:
          "Đỏ/vàng có thể báo hung hăng hoặc giao phối; xanh/nhạt liên quan nhiệt và stress.",
        script:
          "Thấy tắc kè sáng màu giữa hai con đực? Đó thường là tín hiệu tranh chấp hoặc khoe mẽ — không phải đang 'ẩn' khỏi bạn!",
        cards: [
          "Màu sáng: khoe mẽ / tranh chấp / giao phối",
          "Màu tối hơn: stress hoặc điều nhiệt",
          "Ngụy trang có, nhưng không phải mục đích duy nhất",
        ],
      },
    ],
  },
  {
    id: "nerve_signal_speed_number",
    match:
      /nerve\s*(?:signal|impulse)(?:\s*speed)?|conduction\s*velocity|nerve.*100\s*m\s*\/?\s*s|100\s*m\s*\/?\s*s.*(?:nerve|axon)|t[oố]c\s*[dđ][oộ]\s*(?:t[ií]n\s*hi[eệ]u|xung)\s*th[aầ]n\s*kinh/i,
    domain: "biology",
    contentFormat: "surprising_number",
    diagramType: "concept_map",
    viralHookLines: ["Xung thần kinh nhanh cỡ nào?", "≈ 100 m/s trên sợi myelin!"],
    hookNarration: "Xung thần kinh: ≈ 100 m/s!",
    keyFormula:
      "KEY: v_conduction (myelin) ≈ 50–120 m/s  |  Unmyelinated chậm hơn nhiều  |  Saltatory conduction",
    statPills: [["MYELIN", "≈ 100 m/s"], ["KHÔNG MYELIN", "≈ 0.5–10"], ["CƠ CHẾ", "Nhảy nút"]],
    scenes: [
      {
        title: "1. Con số sốc: ≈ 100 m/s trên sợi có myelin",
        purpose:
          "Xung điện hóa chạy dọc axon myelinated đạt tốc độ ngang xe đô thị — đủ để phản xạ kịp thời.",
        script:
          "Xung thần kinh: ≈ 100 m/s! Trên sợi myelin lớn, tín hiệu nhảy giữa các nút Ranvier nhanh ngang xe trong phố!",
        cards: [
          "Hook số: v ≈ 50–120 m/s (sợi myelin lớn)",
          "Nhanh hơn nhiều so với khuếch tán hóa học thuần",
          "Phản xạ rút tay dựa trên tốc độ này",
        ],
      },
      {
        title: "2. Cơ chế: saltatory conduction + myelin",
        purpose:
          "Myelin cách điện; điện thế 'nhảy' nút Ranvier → tăng tốc và tiết kiệm năng lượng.",
        script:
          "Vỏ myelin cách điện; điện thế 'nhảy' từ nút Ranvier này sang nút kia — saltatory conduction — vừa nhanh vừa đỡ tốn ATP!",
        cards: [
          "Myelin: bao cách điện quanh axon",
          "Nút Ranvier: chỗ ion kênh mở để 'tái tạo' xung",
          "Sợi không myelin: lan truyền liên tục, chậm hơn",
        ],
      },
      {
        title: "3. Đời thường: tê bì và bệnh demyelin",
        purpose:
          "Khi myelin bị tổn thương (ví dụ xơ cứng rải rác), tín hiệu chậm/loạn → yếu, tê, mất phối hợp.",
        script:
          "Ngồi lâu 'tê chân' vì đè dây; bệnh làm mất myelin khiến xung chậm hoặc lạc — cơ thể phản ứng chậm hơn bình thường!",
        cards: [
          "Chèn ép tạm thời: cảm giác kim châm rồi hết",
          "Mất myelin mạn: dẫn truyền kém ổn định",
          "Phản xạ nhanh cần cả tốc độ lẫn khớp nối synapse",
        ],
      },
    ],
  },
  {
    id: "human_blink_rate_number",
    match:
      /human\s*blink|blink\s*(?:rate|15|20)|ch[oớ]p\s*m[aắ]t|15\s*[-–]\s*20\s*(?:l[aầ]n|times).*ph[uú]t|blink.*per\s*minute/i,
    domain: "biology",
    contentFormat: "surprising_number",
    diagramType: "concept_map",
    viralHookLines: ["Chớp mắt bao nhiêu lần?", "≈ 15–20 lần mỗi phút!"],
    hookNarration: "Chớp mắt: ≈ 15–20/phút!",
    keyFormula:
      "KEY: ≈ 15–20 lần/phút lúc nghỉ  |  Mỗi lần ≈ 100–150 ms  |  Phản xạ bảo vệ + bôi trơn giác mạc",
    statPills: [["TẦN SUẤT", "≈ 15–20/phút"], ["THỜI LƯỢNG", "≈ 0.1–0.15 s"], ["CHỨC NĂNG", "Bôi trơn"]],
    scenes: [
      {
        title: "1. Con số sốc: ≈ 15–20 lần chớp mỗi phút",
        purpose:
          "Người lớn khi nghỉ chớp mắt khoảng 15–20 lần/phút — đủ để giữ giác mạc ẩm mà gần như không nhận ra.",
        script:
          "Chớp mắt: ≈ 15–20/phút! Bạn gần như không nhận ra, nhưng mỗi phút mí mắt đóng mở cả chục lần để bôi trơn mắt!",
        cards: [
          "Hook số: ≈ 15–20 lần/phút (lúc nghỉ)",
          "Mỗi lần chớp ≈ 100–150 ms",
          "Màn hình làm giảm tần suất → khô mắt",
        ],
      },
      {
        title: "2. Cơ chế: phản xạ + tuyến lệ",
        purpose:
          "Nhịp chớp kết hợp phản xạ giác mạc và điều khiển trung ương; nước mắt trải đều trên bề mặt mắt.",
        script:
          "Chớp mắt là phản xạ bảo vệ: trải nước mắt, quét bụi, và đóng nhanh khi vật lạ đến gần — não điều nhịp theo độ ẩm và tập trung!",
        cards: [
          "Phản xạ giác mạc: chạm nhẹ → nhắm ngay",
          "Nước mắt = bôi trơn + kháng khuẩn nhẹ",
          "Tập trung nhìn màn hình → chớp ít hơn",
        ],
      },
      {
        title: "3. Đời thường: quy tắc 20-20-20",
        purpose:
          "Cứ 20 phút nhìn xa ≈ 20 feet trong 20 giây giúp giảm mỏi mắt do giảm chớp khi dùng thiết bị.",
        script:
          "Ngồi máy tính lâu? Áp dụng 20-20-20: mỗi 20 phút nhìn vật cách ≈ 6 m trong 20 giây — giúp mắt chớp lại đều và đỡ khô!",
        cards: [
          "20-20-20: nghỉ nhìn gần định kỳ",
          "Độ ẩm phòng thấp làm khô mắt nhanh hơn",
          "Kính/áp lực công việc cũng đổi nhịp chớp",
        ],
      },
    ],
  },
  {
    id: "ice_vs_water_colder_quiz",
    match:
      /ice\s*vs\s*water|water\s*(?:or\s*)?ice\s*colder|0\s*°?\s*C.*(?:ice|water|đá|nước)|đá\s*(?:hay|vs)\s*nước.*l[aạ]nh|nước\s*0\s*°?\s*C.*đá/i,
    domain: "physics",
    contentFormat: "quiz_reveal",
    diagramType: "concept_map",
    viralHookLines: ["Đá 0°C lạnh hơn nước?", "Cảm giác có — nhiệt độ không!"],
    hookNarration: "Đá 0°C lạnh hơn nước?",
    keyFormula:
      "KEY: T_đá = T_nước = 0°C khi cân bằng  |  Cảm giác lạnh hơn vì đá hấp thụ ΔH_fusion khi tan",
    statPills: [["T ĐÁ", "0°C"], ["T NƯỚC", "0°C"], ["ΔH FUSION", "≈ 334 J/g"]],
    scenes: [
      {
        title: "1. Thử thách 2 giây: Đá 0°C có lạnh hơn nước 0°C?",
        purpose:
          "Nhiều người nghĩ đá luôn 'lạnh hơn' nước cùng nhiệt độ — cần tách cảm giác da và nhiệt độ nhiệt động lực.",
        script:
          "Đá 0°C lạnh hơn nước? Chạm viên đá và nước đá tan cùng 0°C — cái nào khiến tay bạn 'buốt' hơn, và vì sao?",
        cards: [
          "Cùng 0°C trên nhiệt kế?",
          "Hay đá luôn lạnh hơn nước một bậc?",
          "Bạn đoán: đá lạnh hơn, nước lạnh hơn, hay bằng nhau?",
        ],
      },
      {
        title: "2. Đáp án: nhiệt độ bằng — cảm giác khác vì nóng chảy",
        purpose:
          "Ở cân bằng pha, đá và nước cùng 0°C. Đá lấy nhiệt nóng chảy từ da → rút nhiệt nhanh hơn → cảm giác lạnh hơn.",
        script:
          "Đáp án: Nhiệt độ bằng nhau 0°C! Nhưng đá đang tan hút ≈ 334 J mỗi gam từ tay bạn — rút nhiệt nhanh nên cảm giác buốt hơn nước!",
        cards: [
          "Cân bằng pha: T_đá = T_nước = 0°C",
          "ΔH_fusion ≈ 334 J/g — năng lượng tan đá",
          "Da mất nhiệt nhanh → não báo 'lạnh hơn'",
        ],
      },
      {
        title: "3. Đời thường: túi đá và đồ uống",
        purpose:
          "Túi đá làm lạnh nhanh nhờ nóng chảy; nước đá 0°C làm lạnh chậm hơn khi không còn đá.",
        script:
          "Túi đá hạ sốt nhanh vì vừa lạnh vừa tan — hút nhiệt liên tục. Hết đá rồi chỉ còn nước 0°C thì hiệu quả giảm rõ!",
        cards: [
          "Có đá: vừa T thấp vừa hút ΔH_fusion",
          "Hết đá: chỉ còn nước lạnh, hút nhiệt chậm hơn",
          "Nhiệt độ ≠ cảm giác lạnh trên da",
        ],
      },
    ],
  },
  {
    id: "bats_blind_myth",
    match:
      /bats?\s*(?:are\s*)?blind|blind\s*bats?|dơi\s*(?:bị\s*)?m[uù]|m[uù].*dơi|dơi.*si[eê]u\s*[aâ]m/i,
    domain: "biology",
    contentFormat: "myth_vs_fact",
    diagramType: "concept_map",
    viralHookLines: ["Dơi bị mù hoàn toàn?", "SAI — thấy + siêu âm!"],
    hookNarration: "Dơi bị mù? SAI!",
    keyFormula:
      "KEY: Echolocation (siêu âm) + thị giác hoạt động  |  Nhiều loài dơi thấy rõ ban ngày/đêm  |  'Blind as a bat' = thành ngữ sai khoa học",
    statPills: [["THỊ GIÁC", "Có"], ["SIÊU ÂM", "Echolocation"], ["LẦM TƯỞNG", "Mù hoàn toàn"]],
    scenes: [
      {
        title: "1. Lầm tưởng: dơi hoàn toàn mù?",
        purpose:
          "Thành ngữ 'blind as a bat' khiến nhiều người tin dơi không có mắt hữu dụng — thực tế hầu hết loài dơi đều thấy được.",
        script:
          "Dơi bị mù? SAI! Chúng có mắt và nhìn được; ban đêm chúng bổ sung bằng siêu âm để 'nhìn' không gian trong bóng tối!",
        cards: [
          "Lầm tưởng: dơi không nhìn thấy gì",
          "Thành ngữ tiếng Anh không phải sự thật sinh học",
          "Nhiều loài dơi ăn quả dựa mạnh vào thị giác",
        ],
      },
      {
        title: "2. Cơ chế: echolocation + mắt thật",
        purpose:
          "Dơi phát tiếng siêu âm và đọc echo để lập bản đồ 3D; mắt vẫn dùng cho ánh sáng yếu và định hướng ngày.",
        script:
          "Chúng kêu siêu âm, nghe echo dội lại để biết khoảng cách và hình dạng — như sonar sống. Mắt vẫn hoạt động, đặc biệt với loài dơi ăn quả!",
        cards: [
          "Echolocation: phát sóng → nghe echo → bản đồ 3D",
          "Mắt: ánh sáng yếu, màu (một số loài), tránh vật cản ngày",
          "Não ghép âm thanh + thị giác thành hành trình săn mồi",
        ],
      },
      {
        title: "3. Đời thường: đừng tin thành ngữ thay khoa học",
        purpose:
          "Hiểu đúng giúp giảm sợ hãi vô lý và tôn trọng vai trò kiểm soát côn trùng của dơi.",
        script:
          "Gặp dơi ban đêm? Chúng không 'mù lao vào bạn' — sonar cực nhạy giúp chúng né vật thể nhỏ hơn sợi tóc. Thành ngữ sai, sinh học đúng!",
        cards: [
          "Sonar giúp né vật rất nhỏ, rất nhanh",
          "Dơi ăn côn trùng = đồng minh nông nghiệp",
          "Thành ngữ ≠ bằng chứng khoa học",
        ],
      },
    ],
  },
  {
    id: "salt_boiling_point_quiz",
    match:
      /salt\s*(?:water\s*)?boil(?:ing)?(?:\s*point)?|boil(?:ing)?\s*point.*salt|mu[oố]i.*(?:s[oô]i|đi[eể]m\s*s[oô]i)|(?:s[oô]i|đi[eể]m\s*s[oô]i).*mu[oố]i|boiling.?point.?elevation/i,
    domain: "chemistry",
    contentFormat: "quiz_reveal",
    diagramType: "concept_map",
    viralHookLines: ["Muối làm nước sôi nóng hơn?", "Có — nhưng rất ít!"],
    hookNarration: "Muối làm nước sôi nóng hơn?",
    keyFormula:
      "KEY: ΔT_b = K_b · m (boiling-point elevation)  |  Nước: K_b ≈ 0.51 °C·kg/mol  |  Muối bếp loãng → ΔT chỉ ≈ vài phần mười °C",
    statPills: [["K_b NƯỚC", "≈ 0.51"], ["ΔT BẾP", "Nhỏ"], ["CƠ CHẾ", "Hạ P hơi"]],
    scenes: [
      {
        title: "1. Thử thách 2 giây: Muối có làm nước sôi nóng hơn?",
        purpose:
          "Nhiều người nghe 'nêm muối để sôi nhanh hơn' — cần tách tốc độ đun và nhiệt độ sôi thật.",
        script:
          "Muối làm nước sôi nóng hơn? Một nhúm muối trong nồi — điểm sôi có tăng, giảm, hay gần như không đổi?",
        cards: [
          "Muối làm nước sôi ở nhiệt độ cao hơn?",
          "Hay muối giúp nước sôi nhanh hơn?",
          "Bạn đoán: tăng / giảm / gần như không đổi?",
        ],
      },
      {
        title: "2. Đáp án: có nâng điểm sôi — lượng bếp thì rất nhỏ",
        purpose:
          "Boiling-point elevation: chất tan làm giảm áp suất hơi → cần T cao hơn để P_hơi = P_khí quyển.",
        script:
          "Đáp án: Có, điểm sôi tăng! Công thức ΔT_b = K_b · m. Nhưng một thìa muối trong nồi lớn chỉ nâng khoảng vài phần mười độ — gần như không cảm nhận!",
        cards: [
          "ΔT_b = K_b · molality",
          "K_b nước ≈ 0.51 °C·kg/mol",
          "Muối bếp loãng → ΔT rất nhỏ",
        ],
      },
      {
        title: "3. Đời thường: muối để vị, không để 'sôi nhanh'",
        purpose:
          "Muối chủ yếu tạo vị và thẩm thấu; muốn sôi nhanh hơn thì đậy nắp / tăng công suất bếp.",
        script:
          "Nêm muối vì vị ngon — đừng kỳ vọng nồi sôi nhanh hơn rõ rệt. Muốn nhanh: đậy nắp giữ nhiệt, hoặc tăng lửa!",
        cards: [
          "Muối = gia vị + bảo quản, không phải 'turbo sôi'",
          "Đậy nắp giảm mất nhiệt → sôi nhanh hơn muối",
          "Đường cũng nâng điểm sôi theo cùng nguyên lý",
        ],
      },
    ],
  },
  {
    id: "sneeze_speed_number",
    match:
      /sneeze\s*(?:speed|160)|160\s*km\s*\/?\s*h.*sneeze|h[aắ]t\s*x[iì].*(?:160|t[oố]c\s*[dđ][oộ])|t[oố]c\s*[dđ][oộ]\s*h[aắ]t\s*x[iì]/i,
    domain: "biology",
    contentFormat: "surprising_number",
    diagramType: "concept_map",
    viralHookLines: ["Hắt xì nhanh cỡ nào?", "≈ 160 km/h ra khỏi mũi!"],
    hookNarration: "Hắt xì: ≈ 160 km/h!",
    keyFormula:
      "KEY: v_sneeze ≈ 50–160 km/h (đo tia hơi + hạt)  |  Phản xạ brainstem bảo vệ đường thở  |  Giọt aerosol lan vài mét",
    statPills: [["TỐC ĐỘ", "≈ 160 km/h"], ["PHẢN XẠ", "Não thất"], ["TẦM XA", "Vài mét"]],
    scenes: [
      {
        title: "1. Con số sốc: hơi hắt xì ≈ 160 km/h",
        purpose:
          "Đo tốc độ dòng khí/hạt khi hắt xì cho thấy cú bắn ngang xe đô thị — đủ mạnh để phun giọt xa.",
        script:
          "Hắt xì: ≈ 160 km/h! Một phản xạ ngắn bắn hơi và giọt từ mũi/miệng nhanh ngang xe trong phố!",
        cards: [
          "Hook số: v ≈ 50–160 km/h tùy đo",
          "Nhanh hơn nhiều so với thở bình thường",
          "Giọt nhỏ bay xa hơn giọt lớn",
        ],
      },
      {
        title: "2. Cơ chế: phản xạ brainstem + cơ hô hấp",
        purpose:
          "Kích thích mũi → tín hiệu lên hành não → cơ hoành, liên sườn, thanh quản co đồng bộ đẩy khí ra.",
        script:
          "Ngứa mũi kích hoạt hành não; cơ hoành và lồng ngực co mạnh, thanh môn mở đột ngột — khí bị ép thành tia tốc độ cao!",
        cards: [
          "Thụ thể mũi → brainstem",
          "Cơ hô hấp tạo áp lực dương lớn",
          "Thanh môn mở = 'van' xả tia hơi",
        ],
      },
      {
        title: "3. Đời thường: che khuỷu tay, khoảng cách",
        purpose:
          "Aerosol có thể mang mầm bệnh; che bằng khuỷu tay/khẩu trang giảm lan và bảo vệ người quanh.",
        script:
          "Vì tốc độ cao, hắt xì trần có thể rải giọt vài mét. Che bằng khuỷu tay hoặc khẩu trang — vừa lịch sự vừa khoa học!",
        cards: [
          "Che khuỷu tay > che bàn tay (rồi nắm tay nắm)",
          "Khẩu trang chặn phần lớn giọt lớn",
          "Phản xạ không tắt được — chỉ kiểm soát hướng",
        ],
      },
    ],
  },
  {
    id: "heat_loss_head_myth",
    match:
      /heat\s*(?:loss|escape).*head|lose\s*(?:most\s*)?heat.*head|most\s*heat.*(?:through|via)\s*(?:the\s*)?head|m[aấ]t\s*nhi[eệ]t.*[dđ][aầ]u|[dđ][aầ]u.*m[aấ]t\s*(?:h[aầ]u\s*h[eế]t\s*)?nhi[eệ]t/i,
    domain: "physics",
    contentFormat: "myth_vs_fact",
    diagramType: "concept_map",
    viralHookLines: ["Mất hầu hết nhiệt qua đầu?", "SAI — tỷ lệ diện tích!"],
    hookNarration: "Mất nhiệt qua đầu? SAI!",
    keyFormula:
      "KEY: Q tăng theo A · ΔT (mất nhiệt tỷ lệ diện tích lộ)  |  Đầu ≈ 7–10% diện tích da  |  Mẹo quân đội cũ đo khi thân đã mặc áo",
    statPills: [["DIỆN TÍCH ĐẦU", "≈ 7–10%"], ["CƠ CHẾ", "Q ~ A·ΔT"], ["LẦM TƯỞNG", "Hầu hết qua đầu"]],
    scenes: [
      {
        title: "1. Lầm tưởng: đội mũ vì mất gần hết nhiệt qua đầu?",
        purpose:
          "Lời khuyên phổ biến từ thử nghiệm cũ khi cơ thể đã mặc áo ấm còn đầu trần — không chứng minh 'hầu hết nhiệt thoát qua đầu'.",
        script:
          "Mất nhiệt qua đầu? SAI! Bạn không mất gần hết nhiệt cơ thể qua đầu — mất nhiệt tỷ lệ với diện tích da đang lộ!",
        cards: [
          "Lầm tưởng: đầu = lỗ thủng nhiệt chính",
          "Nguồn gốc: đo khi thân đã ấm, đầu trần",
          "Đầu chỉ ≈ 7–10% diện tích da",
        ],
      },
      {
        title: "2. Cơ chế: truyền nhiệt tỷ lệ diện tích lộ",
        purpose:
          "Đối lưu/bức xạ da–không khí tăng theo diện tích bề mặt và ΔT; bất kỳ vùng da trần nào cũng mất nhiệt tương tự.",
        script:
          "Công thức đơn giản: tốc độ mất nhiệt tỷ lệ diện tích lộ × chênh nhiệt. Tay, chân, thân trần cũng 'thủng' nhiệt như đầu!",
        cards: [
          "Q̇ tăng khi A lộ lớn hơn",
          "ΔT lớn (lạnh) → mất nhanh hơn",
          "Mũ hữu ích vì đầu thường lộ, không vì 'đặc biệt'",
        ],
      },
      {
        title: "3. Đời thường: giữ ấm vùng đang lộ",
        purpose:
          "Mũ/găng/áo vẫn đúng khi trời lạnh — ưu tiên che chỗ đang trần, không chỉ sùng bái 'mũ cứu mạng'.",
        script:
          "Trời lạnh: đội mũ vẫn khôn ngoan vì đầu hay lộ. Nhưng đừng quên găng và cổ — mọi da trần đều mất nhiệt!",
        cards: [
          "Ưu tiên che vùng đang lộ ra gió",
          "Lớp áo khô + chắn gió quan trọng hơn 'bí mật đầu'",
          "Thành ngữ quân đội ≠ định luật vật lý",
        ],
      },
    ],
  },
  {
    id: "metal_colder_wood_quiz",
    match:
      /metal\s*(?:feels?\s*)?colder|colder\s*(?:than\s*)?wood|kim\s*lo[aạ]i\s*l[aạ]nh\s*h[oơ]n\s*g[oỗ]|g[oỗ].*kim\s*lo[aạ]i.*l[aạ]nh|thermal\s*conductivity.*(?:metal|wood)/i,
    domain: "physics",
    contentFormat: "quiz_reveal",
    diagramType: "concept_map",
    viralHookLines: ["Kim loại lạnh hơn gỗ?", "Cùng T — dẫn nhiệt khác!"],
    hookNarration: "Kim loại lạnh hơn gỗ?",
    keyFormula:
      "KEY: T_metal = T_wood (cùng phòng)  |  k_metal >> k_wood  |  Cảm giác lạnh = tốc độ rút nhiệt từ da",
    statPills: [["T", "Bằng nhau"], ["k KIM LOẠI", "Cao"], ["CẢM GIÁC", "Rút nhiệt nhanh"]],
    scenes: [
      {
        title: "1. Thử thách 2 giây: Kim loại có lạnh hơn gỗ?",
        purpose:
          "Chạm tay nắm cửa kim loại và bàn gỗ cùng phòng — cảm giác khác nhau dù nhiệt kế có thể đọc gần như nhau.",
        script:
          "Kim loại lạnh hơn gỗ? Cùng một phòng, tay chạm thép rồi chạm gỗ — cái nào 'buốt' hơn, và vì sao?",
        cards: [
          "Nhiệt độ thật khác nhau?",
          "Hay chỉ cảm giác da khác?",
          "Bạn đoán: kim loại lạnh hơn / gỗ lạnh hơn / bằng nhau?",
        ],
      },
      {
        title: "2. Đáp án: cùng nhiệt độ — dẫn nhiệt khác nhau",
        purpose:
          "Độ dẫn nhiệt k của kim loại cao hơn gỗ rất nhiều → rút nhiệt từ da nhanh → thụ thể lạnh báo 'lạnh hơn'.",
        script:
          "Đáp án: Nhiệt độ bằng nhau! Nhưng kim loại dẫn nhiệt mạnh — rút nhiệt từ tay nhanh nên não báo lạnh hơn gỗ cách nhiệt!",
        cards: [
          "Cùng phòng → T gần bằng nhau",
          "k_metal >> k_wood",
          "Cảm giác = tốc độ mất nhiệt da, không chỉ số T",
        ],
      },
      {
        title: "3. Đời thường: tay vịn, sàn gạch, bếp",
        purpose:
          "Gạch/đá/kim loại 'lạnh chân' mùa đông cùng lý do; gỗ/thảm cảm giác ấm hơn dù T phòng giống.",
        script:
          "Sàn gạch 'lạnh hơn' thảm không phải vì phòng lạnh hơn — vật liệu rút nhiệt chân nhanh hơn. Cảm giác ≠ nhiệt kế!",
        cards: [
          "Vật dẫn tốt: cảm giác lạnh/nóng mạnh hơn",
          "Cách nhiệt: cảm giác 'dịu' hơn",
          "Nhiệt kế đo T; da đo dòng nhiệt",
        ],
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
