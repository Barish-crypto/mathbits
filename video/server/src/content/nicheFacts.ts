const FACT_STOP = new Set([
  "bạn", "một", "này", "cho", "với", "hơn", "là", "của", "khi", "thì", "và", "các",
  "không", "được", "trong", "đang", "theo", "cách", "ngày", "mỗi", "lại", "sao",
  "tại", "nghĩ", "hay", "nhưng", "nếu", "mình", "thật", "nhỏ", "bước", "làm", "thử",
  "the", "and", "for", "with", "that", "this", "your", "you", "are", "was",
]);

function factTokens(s: string): Set<string> {
  return new Set(
    (s || "")
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((t) => t.length >= 2 && !FACT_STOP.has(t))
  );
}

/** Put facts that share words with the topic first. Stable when nothing overlaps. */
export function orderFactsForTopic(facts: string[], topic: string): string[] {
  const want = factTokens(topic);
  if (!want.size) return facts.slice();
  return facts
    .map((fact, index) => {
      let score = 0;
      for (const t of factTokens(fact)) if (want.has(t)) score += 1;
      return { fact, index, score };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((row) => row.fact);
}

/**
 * Local spoken fact banks — practical claims without fabricated statistics.
 * Used when FreeLLM research is unavailable (AGENT_LLM=off / free offline).
 * Facts that share words with the topic are returned first.
 */
export function nicheSpokenFacts(topic: string, language: string, niche?: string): string[] {
  const vi = language.toLowerCase().startsWith("vi");
  const blob = `${niche || ""} ${topic}`.toLowerCase();

  const finish = (facts: string[]) => orderFactsForTopic(facts, topic);

  if (/nhan ban dna|nhân bản dna|\bdna\b|replication|gene/i.test(blob)) {
    return finish(
      vi
        ? [
            "DNA mở xoắn kép; mỗi mạch làm khuôn để ghép nucleotide bổ sung.",
            "A cặp với T, G cặp với C — hai mạch con giữ thông tin di truyền.",
            "Tách hai mạch → tổng hợp mạch mới → hai phân tử DNA con.",
          ]
        : [
            "DNA unwinds; each strand templates complementary nucleotides.",
            "A pairs with T, G with C — daughter duplexes keep the sequence.",
            "Separate strands → synthesize complements → two daughter DNAs.",
          ]
    );
  }

  if (/nem xien|ném xiên|projectile|đạn đạo/i.test(blob)) {
    return finish(
      vi
        ? [
            "Ném xiên lý tưởng: ax=0, ay=−g; quỹ đạo là parabola trên mặt phẳng.",
            "Tầm xa cực đại gần 45° khi bỏ qua trở lực không khí.",
            "Thành phần ngang vx không đổi; vy giảm tuyến tính vì trọng trường.",
          ]
        : [
            "Ideal projectile: ax=0, ay=−g; path is a parabola in plane.",
            "Max range is near 45° when air drag is ignored.",
            "Horizontal vx stays constant; vy falls linearly under gravity.",
          ]
    );
  }

  if (/newton|f\s*=\s*m\s*a|gia tốc|luc va/i.test(blob)) {
    return finish(
      vi
        ? [
            "Định luật II: gia tốc cùng hướng lực hợp; a = F/m.",
            "Cùng lực, khối lượng lớn hơn → gia tốc nhỏ hơn.",
            "Nếu ΣF = 0 thì a = 0 — vật đứng yên hoặc chuyển động thẳng đều.",
          ]
        : [
            "Newton II: acceleration follows net force; a = F/m.",
            "Same force, larger mass → smaller acceleration.",
            "If ΣF = 0 then a = 0 — rest or uniform straight motion.",
          ]
    );
  }

  if (/bac hai|bậc hai|quadratic|parabola|dao ham|đạo hàm/i.test(blob)) {
    return finish(
      vi
        ? [
            "Hàm bậc hai y=ax²+bx+c có đồ thị parabola; đỉnh tại x=−b/(2a).",
            "Đạo hàm y'=2ax+b là hệ số góc tiếp tuyến tại mỗi điểm.",
            "Nghiệm phương trình ax²+bx+c=0 là giao điểm với trục Ox (nếu có).",
          ]
        : [
            "Quadratic y=ax²+bx+c is a parabola; vertex at x=−b/(2a).",
            "Derivative y'=2ax+b is the tangent slope at each x.",
            "Roots of ax²+bx+c=0 are x-intercepts when they exist.",
          ]
    );
  }

  // CPU memory hierarchy BEFORE generic "cache" (HTTP/WASM) — REGRESSION job-free-1796782337400.
  if (
    /b[oộ]?\s*nh[oớ]|memory hierarchy|\bram\b|cpu cache|l1\b|l2\b|l3\b|cache và ram|cache and ram|bộ nhớ máy tính|bo nho may tinh/i.test(
      blob
    )
  ) {
    return finish(
      vi
        ? [
            "CPU tìm dữ liệu theo thứ tự: thanh ghi → cache L1/L2/L3 → RAM → ổ đĩa; tầng gần CPU nhanh hơn nhưng nhỏ hơn.",
            "Cache giữ bản sao nóng của dữ liệu/RAM để giảm chờ bộ nhớ chính — miss buộc phải xuống tầng chậm hơn.",
            "RAM là bộ nhớ chính dễ mất khi tắt máy; không phải ổ lưu trữ lâu dài như SSD/HDD.",
          ]
        : [
            "CPUs look up data registers → L1/L2/L3 cache → RAM → disk; closer tiers are faster but smaller.",
            "Cache holds hot copies so the CPU waits less on main memory — a miss walks down to a slower tier.",
            "RAM is volatile main memory; it is not long-term storage like an SSD/HDD.",
          ]
    );
  }

  // Do NOT match bare "cache" — that stole memory/RAM topics into WASM tips.
  if (
    /wasm|webassembly|javascript|typescript|http cache|browser cache|caching|\bperformance\b|hiệu năng/.test(
      blob
    ) &&
    !/b[oộ]?\s*nh[oớ]|\bram\b|memory hierarchy/i.test(blob)
  ) {
    return finish(vi
      ? [
          "WebAssembly chạy gần native hơn JavaScript thuần khi vòng lặp tính toán nặng và được biên dịch sẵn.",
          "Giữ phần I/O và DOM ở JavaScript; chỉ đẩy hot loop sang WASM để tránh chi phí chuyển dữ liệu không cần thiết.",
          "Đo thời gian trước và sau khi chuyển vòng lặp — đừng tin cảm giác, tin số đo trên máy bạn.",
        ]
      : [
          "WebAssembly can beat plain JavaScript on heavy numeric loops when the code is precompiled.",
          "Keep DOM and I/O in JavaScript; move only hot loops into WASM to avoid costly data shuttling.",
          "Measure before and after — trust timings on your machine, not vibes.",
        ]
    );
  }

  if (/sleep|ngủ|sleep debt|thiếu ngủ|circadian|insomnia|mất ngủ/.test(blob)) {
    return finish(vi
      ? [
          "Sleep debt tích tụ khi bạn ngủ thiếu nhiều đêm liên tiếp — cơ thể không 'trả hết' chỉ bằng một đêm dài cuối tuần.",
          "Một đêm ngủ đủ hơn giúp tỉnh táo ngày hôm sau rõ hơn là cố thức khuya rồi bù cuối tuần.",
          "Giữ giờ ngủ ổn định giúp nhịp sinh học dễ bắt lại hơn thay đổi giờ thất thường.",
        ]
      : [
          "Sleep debt builds across consecutive short nights — one long weekend sleep rarely clears it all.",
          "One solid night usually beats late nights plus a weekend catch-up for next-day alertness.",
          "A steady sleep schedule helps circadian rhythm more than irregular late nights.",
        ]
    );
  }

  if (/cursor|code review|pull request|\bpr\b|bugbot|saas|workflow/.test(blob)) {
    return finish(vi
      ? [
          "Agent review local hữu ích nhất khi bạn đưa diff nhỏ và hỏi lỗi cụ thể thay vì 'review hết repo'.",
          "Chạy agent trên thay đổi vừa commit giúp bắt bug sớm trước khi merge.",
          "Kết hợp checklist của bạn (null check, auth, edge case) với gợi ý của agent — đừng tin mù.",
        ]
      : [
          "Local agent review works best on a small diff with a specific ask — not 'review the whole repo'.",
          "Running an agent on a just-committed change catches bugs earlier, before merge.",
          "Pair your own checklist (nulls, auth, edge cases) with the agent — never trust blindly.",
        ]
    );
  }

  if (/\bbfs\b|\bdfs\b|đồ thị|do thi|\bgraph\b|traversal|duyệt/.test(blob)) {
    return finish(
      vi
        ? [
            "BFS dùng hàng đợi FIFO — duyệt theo lớp; DFS dùng ngăn xếp LIFO — đi sâu một nhánh trước.",
            "Cùng độ phức tạp O(V+E); khác cấu trúc frontier: queue vs stack.",
            "Trên cây A–E: BFS thăm A B C D E; DFS thăm A B D E C.",
          ]
        : [
            "BFS uses a FIFO queue (layer order); DFS uses a LIFO stack (deep branch first).",
            "Both are O(V+E); the frontier structure differs: queue vs stack.",
            "On tree A–E: BFS visits A B C D E; DFS visits A B D E C.",
          ]
    );
  }

  if (
    /bubble\s*sort|quick\s*sort|merge\s*sort|binary\s*search|linear\s*search|big\s*o|hash\s*map|linked\s*list|stack|queue|recursion|thuật toán|thuat toan|sắp xếp|sap xep|độ phức tạp|do phuc tap|algorithm|sorting|searching/.test(
      blob
    )
  ) {
    return finish(
      vi
        ? [
            "Merge Sort trung bình và tệ nhất khoảng O(n log n); Bubble Sort thường O(n²) nên chậm hơn rõ khi n lớn.",
            "Binary Search cần mảng đã sort; mỗi bước bỏ một nửa khoảng tìm.",
            "Bubble Sort so sánh hai phần tử kề nhau và đổi chỗ nếu sai thứ tự, lặp đến khi hết hoán đổi.",
            "Big O nói tốc độ tăng theo n — O(1) gần như không đổi, O(n²) tăng nhanh khi dữ liệu dài.",
            "Stack là LIFO (vào sau ra trước); Queue là FIFO (vào trước ra trước).",
          ]
        : [
            "Merge Sort is typically O(n log n) average/worst; Bubble Sort is usually O(n²) and slows hard as n grows.",
            "Binary Search needs a sorted array; each step discards half the search range.",
            "Bubble Sort compares adjacent pairs and swaps when out of order until a clean pass.",
            "Big O describes growth with n — O(1) stays flat; O(n²) blows up on long inputs.",
            "Stack is LIFO; Queue is FIFO.",
          ]
    );
  }

  if (/quantum\s*comput|máy\s*tính\s*lượng\s*tử|may\s*tinh\s*luong\s*tu|quantum\s*gate/.test(blob)) {
    return finish(
      vi
        ? [
            "Một qubit tồn tại ở trạng thái chồng chập |ψ⟩ = α|0⟩ + β|1⟩ với |α|² + |β|² = 1; khi đo nó sụp đổ về 0 hoặc 1.",
            "Cổng lượng tử unita như Hadamard và CNOT biến đổi biên độ xác suất để tạo giao thoa tăng cường cho đáp án đúng.",
            "Tăng tốc lượng tử phụ thuộc từng bài toán: Grover đạt O(√N) và Shor phân tích thừa số nguyên tố trong thời gian đa thức.",
          ]
        : [
            "A qubit lives in superposition |ψ⟩ = α|0⟩ + β|1⟩ with |α|² + |β|² = 1, collapsing to 0 or 1 upon measurement.",
            "Unitary quantum gates like Hadamard and CNOT evolve amplitudes to interfere constructively on target answers.",
            "Quantum speedups are problem-specific: Grover gives O(√N) search and Shor factors integers in polynomial time.",
          ]
    );
  }

  if (/eigenvalue|eigenvector|trị\s*riêng|tri\s*rieng|vectơ\s*riêng|vecto\s*rieng/.test(blob)) {
    return finish(
      vi
        ? [
            "Vectơ riêng v ≠ 0 của ma trận vuông A thỏa mãn A·v = λ·v: hướng không đổi, chỉ co giãn theo trị riêng λ.",
            "Trị riêng là nghiệm của phương trình đặc trưng det(A - λI) = 0.",
            "Phân rã phổ A = QΛQᵀ là nền tảng của PCA, PageRank và dao động chuẩn trong vật lý.",
          ]
        : [
            "An eigenvector v ≠ 0 of square matrix A satisfies A·v = λ·v: direction stays invariant while scaling by λ.",
            "Eigenvalues are roots of the characteristic polynomial det(A - λI) = 0.",
            "Spectral decomposition A = QΛQᵀ powers PCA, PageRank, and vibrational normal modes.",
          ]
    );
  }

  if (/maxwell/.test(blob)) {
    return finish(
      vi
        ? [
            "Bốn phương trình Maxwell hợp nhất điện trường và từ trường thành một lý thuyết điện từ thống nhất.",
            "Dòng dịch chuyển μ₀ε₀ ∂E/∂t cho thấy điện trường và từ trường biến thiên tự duy trì thành sóng điện từ.",
            "Phương trình Maxwell dự đoán tốc độ sóng trong chân không c = 1/√(μ₀ε₀) ≈ 2.998×10⁸ m/s — chính là ánh sáng.",
          ]
        : [
            "Maxwell's four equations unify electricity and magnetism into classical electrodynamics.",
            "The displacement current μ₀ε₀ ∂E/∂t shows changing E and B fields sustain propagating electromagnetic waves.",
            "Maxwell's equations predict vacuum wave speed c = 1/√(μ₀ε₀) ≈ 2.998×10⁸ m/s — proving light is electromagnetic.",
          ]
    );
  }

  if (/general\s*relativity|tương\s*đối\s*rộng|tuong\s*doi\s*rong/.test(blob)) {
    return finish(
      vi
        ? [
            "Thuyết Tương đối Rộng mô tả hấp dẫn là độ cong của không-thời gian 4 chiều theo phương trình Einstein.",
            "Vật thể rơi tự do và tia sáng chuyển động theo đường trắc địa, giải thích thấu kính hấp dẫn và giãn nở thời gian.",
            "Vệ tinh GPS phải hiệu chỉnh ròng +38 microgiây/ngày do hiệu ứng tương đối để giữ sai số định vị ở mức mét.",
          ]
        : [
            "General Relativity describes gravity as 4D spacetime curvature governed by Einstein's field equations.",
            "Free-falling bodies and light rays follow geodesics, explaining gravitational lensing and time dilation.",
            "GPS satellites apply a net +38 μs/day relativistic clock correction to maintain meter-level accuracy.",
          ]
    );
  }

  if (/turing\s*machine|halting\s*problem|máy\s*turing|may\s*turing|bài\s*toán\s*dừng|bai\s*toan\s*dung/.test(blob)) {
    return finish(
      vi
        ? [
            "Máy Turing gồm băng vô hạn, đầu đọc/ghi và hàm chuyển trạng thái δ(q, s) → (q', s', L/R), định nghĩa chuẩn về tính toán.",
            "Alan Turing (1936) chứng minh bằng phép chéo hóa rằng Bài toán Dừng là bất khả quyết cho mọi chương trình tổng quát.",
            "Định lý Rice mở rộng: mọi tính chất ngữ nghĩa không tầm thường của ngôn ngữ được máy Turing nhận diện đều bất khả quyết.",
          ]
        : [
            "A Turing Machine pairs an infinite tape, read/write head, and transition function δ(q, s) → (q', s', L/R).",
            "Alan Turing (1936) proved by diagonalization that the Halting Problem is undecidable in general.",
            "Rice's Theorem generalizes this: every non-trivial semantic property of Turing-recognizable languages is undecidable.",
          ]
    );
  }

  if (/plate\s*tectonic|subduction|kiến\s*tạo\s*mảng|kien\s*tao\s*mang|hút\s*chìm|hut\s*chim/.test(blob)) {
    return finish(
      vi
        ? [
            "Thạch quyển Trái Đất chia thành các mảng kiến tạo dịch chuyển 1–10 cm/năm trên quyển mềm nhờ lực kéo mảng chìm và đối lưu manti.",
            "Tại đới hút chìm hội tụ, mảng đại dương đặc hơn chìm xuống dưới mảng lục địa, tạo rãnh đại dương, núi lửa và siêu động đất.",
            "Sống núi giữa đại dương phân kỳ tạo vỏ đại dương bazan mới, còn đứt gãy chuyển dạng trượt ngang.",
          ]
        : [
            "Earth's lithospheric plates drift at 1–10 cm/year over the asthenosphere driven by slab pull and mantle convection.",
            "At convergent subduction zones, denser oceanic crust sinks beneath continental plates, forming trenches and volcanic arcs.",
            "Divergent mid-ocean ridges create new basaltic crust while transform boundaries accommodate lateral shear.",
          ]
    );
  }

  if (/mua|ví|tiền|chi tiêu|cafe|cần gấp|24 giờ|shopping|spend|budget/.test(blob)) {
    return finish(vi
      ? [
          "Rule 24 giờ: muốn mua đồ 'cần gấp' thì ghi vào notes và chờ đến ngày mai — hầu hết cơn gấp tự tắt.",
          "Trước khi bấm mua, viết một câu lý do; sáng hôm sau nếu lý do vẫn vững mới mua.",
          "Cafe mang đi mỗi ngày trông rẻ, nhưng cộng cả tháng thường đắt hơn gói tự pha có chủ đích.",
        ]
      : [
          "24-hour rule: park 'urgent' buys in notes until tomorrow — most urges fade.",
          "Before checkout, write one reason; buy only if it still holds the next morning.",
          "Daily takeaway coffee looks cheap; monthly it often beats a deliberate home brew kit.",
        ]
    );
  }

  return finish(vi
    ? [
        `${topic}: bắt đầu bằng một ví dụ nhỏ bạn làm được trong 2 phút.`,
        `Ghi lại kết quả sau vài lần thử ngắn thay vì nhồi hết lý thuyết một lúc.`,
        `Lặp lại bước rõ ràng mỗi ngày sẽ dễ nhớ hơn xem clip dài một lần.`,
      ]
    : [
        `${topic}: start with a tiny example you can finish in two minutes.`,
        `Write down results after a few short tries instead of cramming theory.`,
        `Repeating one clear step daily sticks better than one long binge.`,
      ]
  );
}
