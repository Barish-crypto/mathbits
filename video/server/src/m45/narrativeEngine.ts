/**
 * M4.5 Phase C — Educational Narrative Intelligence Engine.
 *
 * Understands 8 distinct pedagogical narrative structures, maps verified domain
 * concepts & claims into structured non-repetitive explanation sequences,
 * and validates progression, density, claim grounding, and visual alignment.
 */
import type { DomainId, DomainModel } from "../domains/types.js";
import type { M43ScientificClaim } from "../m43/types.js";
import type {
  M45NarrativePlan,
  M45NarrativeSceneSpec,
  M45NarrativeStructureId,
  M45NarrativeValidationResult,
  M45VariantType,
} from "./types.js";

export const M45_NARRATIVE_STRUCTURES: Record<
  M45NarrativeStructureId,
  { name: string; stages: readonly [string, string, string, string] }
> = {
  question_discovery_explanation_conclusion: {
    name: "Question → Discovery → Explanation → Conclusion",
    stages: ["Câu hỏi mở đầu", "Khám phá trực quan", "Giải thích cơ chế", "Kết luận cốt lõi"],
  },
  problem_mechanism_solution: {
    name: "Problem → Mechanism → Solution",
    stages: ["Bài toán đặt ra", "Phân tích cơ chế", "Lời giải trực quan", "Tổng kết áp dụng"],
  },
  observation_hypothesis_experiment_result: {
    name: "Observation → Hypothesis → Experiment → Result",
    stages: ["Quan sát hiện tượng", "Giả thuyết mô hình", "Thử nghiệm trực quan", "Kết quả & giới hạn"],
  },
  concept_example_visualization_application: {
    name: "Concept → Example → Visualization → Application",
    stages: ["Khái niệm nền tảng", "Ví dụ cụ thể", "Trực quan hóa động", "Ứng dụng thực tiễn"],
  },
  historical_development_modern_impact: {
    name: "Historical context → Development → Modern impact",
    stages: ["Bối cảnh lịch sử", "Bước ngoặt lý thuyết", "Minh họa mô hình", "Tác động hiện đại"],
  },
  abstract_analogy_formal_explanation: {
    name: "Abstract concept → Concrete analogy → Formal explanation",
    stages: ["Khái niệm trừu tượng", "Phép tương tự trực giác", "Mô hình chính xác", "Giới hạn & tổng kết"],
  },
  cause_process_effect: {
    name: "Cause → Process → Effect",
    stages: ["Nguyên nhân khởi phát", "Diễn biến quá trình", "Kết quả hình thành", "Ý nghĩa hệ thống"],
  },
  comparison_difference_implication: {
    name: "Comparison → Difference → Implication",
    stages: ["Đặt hai góc nhìn", "Điểm khác biệt cốt lõi", "Chứng minh trực quan", "Hệ quả thực tiễn"],
  },
};

export function selectNarrativeStructure(
  domainId: DomainId,
  conceptId: string,
  variantType: M45VariantType = "scientific"
): M45NarrativeStructureId {
  if (variantType === "documentary") return "historical_development_modern_impact";
  if (variantType === "conceptual") return "abstract_analogy_formal_explanation";
  if (variantType === "technical") return "problem_mechanism_solution";
  if (variantType === "cinematic") return "question_discovery_explanation_conclusion";

  if (conceptId === "spacetime_curvature") return "abstract_analogy_formal_explanation";
  if (conceptId === "protein_synthesis" || conceptId === "dna_replication") return "cause_process_effect";
  if (conceptId === "derivative_tangent") return "question_discovery_explanation_conclusion";
  if (domainId === "physics") return "observation_hypothesis_experiment_result";
  if (domainId === "mathematics") return "concept_example_visualization_application";
  return "question_discovery_explanation_conclusion";
}

function conceptCopyBank(
  domainId: DomainId,
  conceptId: string,
  model: DomainModel,
  structureId: M45NarrativeStructureId,
  claimIds: string[]
): {
  mainQuestion: string;
  audience: string[];
  prerequisites: string[];
  keyConcepts: string[];
  summary: string;
  furtherQuestions: string[];
  scenes: Array<{
    title: string;
    goal: string;
    narration: string;
    visualFocus: string;
    terms: string[];
  }>;
} {
  const stages = M45_NARRATIVE_STRUCTURES[structureId].stages;

  if (conceptId === "derivative_tangent") {
    return {
      mainQuestion: "Làm sao xác định độ dốc chính xác tại đúng một điểm trên đường cong?",
      audience: ["Học sinh THPT", "Sinh viên năm nhất STEM", "Người tự học giải tích trực quan"],
      prerequisites: ["Hệ trục tọa độ Oxy", "Hệ số góc đường thẳng Δy/Δx", "Khái niệm giới hạn hàm số"],
      keyConcepts: ["Cát tuyến (secant)", "Tiếp tuyến (tangent)", "Giới hạn Δx → 0", "Đạo hàm f'(x)"],
      summary: "Đạo hàm f'(x₀) chính là giới hạn hệ số góc cát tuyến khi Δx tiến về 0, cho biết độ dốc tiếp tuyến tức thời.",
      furtherQuestions: [
        "Điều gì xảy ra nếu hàm có góc nhọn như |x| tại x = 0?",
        "Đạo hàm bậc hai f''(x) mô tả độ cong đồ thị như thế nào?",
      ],
      scenes: [
        {
          title: `${stages[0]}: Bài toán độ dốc tại một điểm`,
          goal: "Đặt câu hỏi cốt lõi về tốc độ biến thiên tức thời trên parabol.",
          narration:
            "Đường thẳng có độ dốc không đổi, nhưng trên đường cong y bằng x bình trừ 2x trừ 3, độ dốc thay đổi ở mọi điểm. Vậy làm sao đo độ dốc tại đúng một điểm duy nhất?",
          visualFocus: "Đồ thị f(x)=x²-2x-3 với điểm gốc P(x₀, y₀) và điểm Q(x₀+Δx, y).",
          terms: ["Đường cong", "Độ dốc tức thời"],
        },
        {
          title: `${stages[1]}: Cát tuyến PQ và tam giác Δx, Δy`,
          goal: "Trực quan hóa cát tuyến đi qua hai điểm phân biệt P và Q.",
          narration:
            "Ta bắt đầu bằng đường cát tuyến nối P với điểm Q cách một khoảng delta x. Tỉ số delta y chia delta x đo tốc độ biến thiên trung bình trên đoạn đó.",
          visualFocus: "Đường cát tuyến màu đỏ cùng hai cạnh tam giác vuông Δx (vàng) và Δy (xanh lá).",
          terms: ["Cát tuyến", "Δx", "Δy"],
        },
        {
          title: `${stages[2]}: Cho Δx tiến dần về 0 thành tiếp tuyến`,
          goal: "Biểu diễn quá trình giới hạn cát tuyến hội tụ thành tiếp tuyến duy nhất.",
          narration:
            "Bây giờ hãy cho Q trượt lại sát P để delta x thu nhỏ dần về không. Cát tuyến xoay mượt mà và hội tụ thành đúng một đường tiếp tuyến có hệ số góc f phẩy x bằng 2x trừ 2.",
          visualFocus: "Hoạt ảnh thu nhỏ Δx → 0, điểm Q nhập vào P, cát tuyến trở thành tiếp tuyến chuẩn.",
          terms: ["Giới hạn Δx→0", "Tiếp tuyến", "Đạo hàm f'(x)"],
        },
        {
          title: `${stages[3]}: Trượt tiếp tuyến & ý nghĩa hình học`,
          goal: "Tổng hợp mối liên hệ giữa dấu đạo hàm và chiều biến thiên hàm số.",
          narration:
            "Khi trượt P dọc theo parabol, đạo hàm âm cho nhánh đi xuống, bằng không đúng tại đỉnh, và dương ở nhánh đi lên. Đạo hàm biến hình học thành công cụ tính toán chính xác.",
          visualFocus: "Điểm P trượt liên tục kèm tiếp tuyến xoay theo f'(x)=2x-2 qua đỉnh x=1.",
          terms: ["Chiều biến thiên", "Điểm cực trị"],
        },
      ],
    };
  }

  if (conceptId === "spacetime_curvature") {
    return {
      mainQuestion: "Tại sao Einstein mô tả trọng lực là độ cong của không-thời gian thay vì một lực hút tức thời?",
      audience: ["Học sinh THPT yêu vật lý", "Người học phổ thông khoa học", "Sinh viên đại cương"],
      prerequisites: ["Khái niệm quỹ đạo và vận tốc", "Trọng lực Newton cơ bản", "Hệ tọa độ không gian 3D"],
      keyConcepts: ["Không-thời gian cong", "Phương trình Einstein", "Đường trắc địa (geodesic)", "Giới hạn phép tương tự 2D"],
      summary: "Khối lượng-năng lượng làm cong hình học không-thời gian, khiến vật thể chuyển động theo đường trắc địa cong; lưới 2D chỉ là phép tương tự hình học.",
      furtherQuestions: [
        "Vì sao giãn nở thời gian trong trường hấp dẫn ảnh hưởng tới vệ tinh GPS?",
        "Sóng hấp dẫn truyền biến dạng không-thời gian với vận tốc nào?",
      ],
      scenes: [
        {
          title: `${stages[0]}: Từ lực kéo Newton tới hình học Einstein`,
          goal: "Giới thiệu câu hỏi vì sao trọng lực bẻ cong cả quỹ đạo hành tinh lẫn tia sáng.",
          narration:
            "Trong vật lý cổ điển, trọng lực được xem như sợi dây kéo vô hình. Nhưng Einstein đề xuất một cách nhìn sâu sắc hơn: chính hình học của không-thời gian bị uốn cong bởi khối lượng.",
          visualFocus: "Lưới tọa độ 3D phẳng ban đầu trước khi xuất hiện khối lượng trung tâm.",
          terms: ["Không-thời gian", "Trọng lực hình học"],
        },
        {
          title: `${stages[1]}: Khối lượng làm võng lưới không gian`,
          goal: "Trực quan hóa hố thế hình học z(r) quanh khối lượng lớn M.",
          narration:
            "Khi đặt một khối lượng lớn vào trung tâm, lưới không gian xung quanh bị lõm sâu theo độ gần tâm. Lưu ý rằng mặt lưới 2D nhúng trong 3D là phép tương tự trực quan để hình dung độ cong.",
          visualFocus: "Quả cầu khối lượng M phát sáng làm võng sâu lưới không gian 3D z(r) = -k/sqrt(r²+r_s²).",
          terms: ["Độ cong không gian", "Phép tương tự nhúng 2D"],
        },
        {
          title: `${stages[2]}: Đường trắc địa và chuyển động quỹ đạo`,
          goal: "Giải thích vật thử tự do chuyển động theo đường thẳng nhất trên mặt cong.",
          narration:
            "Một vật thể bay ngang qua vùng cong sẽ tự nhiên đổi hướng theo đường trắc địa, tức là đường thẳng nhất có thể trên bề mặt cong, tạo nên quỹ đạo cong mà không cần lực kéo chạm trực tiếp.",
          visualFocus: "Vật thử màu xanh dương lướt dọc hố cong với vệt quỹ đạo trắc địa màu đỏ hồng.",
          terms: ["Đường trắc địa (geodesic)", "Quỹ đạo cong"],
        },
        {
          title: `${stages[3]}: Giới hạn phép tương tự & ứng dụng hiện đại`,
          goal: "Nêu rõ giới hạn khoa học (4D Lorentz) và giá trị thực tế.",
          narration:
            "Điều quan trọng cần nhớ: không-thời gian thực có bốn chiều gồm cả thời gian, không chỉ là tấm cao su hai chiều. Thuyết tương đối rộng là nền tảng không thể thiếu của định vị GPS và thiên văn hiện đại.",
          visualFocus: "Góc quay 3D toàn cảnh lưới cong cùng nhãn cảnh báo giới hạn mô hình 2D và phương trình Einstein.",
          terms: ["Không-thời gian 4D Lorentz", "GPS & thấu kính hấp dẫn"],
        },
      ],
    };
  }

  if (conceptId === "protein_synthesis") {
    return {
      mainQuestion: "Tế bào đọc mã di truyền trên DNA để lắp ráp một phân tử protein hoàn chỉnh bằng cách nào?",
      audience: ["Học sinh THCS/THPT", "Sinh viên đại cương sinh học"],
      prerequisites: ["Cấu trúc DNA và 4 loại base A, T, C, G", "Khái niệm tế bào có nhân và tế bào chất"],
      keyConcepts: ["Học thuyết trung tâm (Central Dogma)", "Phiên mã (Transcription)", "mRNA & Codon", "Ribosome & Dịch mã (Translation)", "Chuỗi Polypeptide"],
      summary: "Thông tin di truyền đi từ DNA qua phiên mã tạo mRNA, rồi Ribosome dịch từng bộ ba codon thành chuỗi acid amin tạo nên protein.",
      furtherQuestions: [
        "Một đột biến thay thế 1 nucleotide trên codon có thể làm thay đổi protein như thế nào?",
        "Quá trình cắt nối intron/exon diễn ra khác gì ở sinh vật nhân thực?",
      ],
      scenes: [
        {
          title: `${stages[0]}: Bản thiết kế DNA nằm trong nhân`,
          goal: "Đặt vấn đề tế bào cần bản sao trung gian mRNA để bảo vệ DNA gốc.",
          narration:
            "Mọi tế bào đều cần hàng nghìn loại protein để sống, nhưng bản thiết kế DNA luôn nằm an toàn trong nhân. Vì vậy tế bào phải chép từng đoạn gen thành bản tin di động.",
          visualFocus: "Chuỗi xoắn DNA mạch khuôn TAC-CGG-AAG-CTC-ATT ở vùng trên.",
          terms: ["Gen DNA", "Mạch khuôn"],
        },
        {
          title: `${stages[1]}: Phiên mã tạo phân tử mRNA`,
          goal: "Minh họa RNA Polymerase lắp mạch mRNA theo nguyên tắc bổ sung A-U, T-A, C-G.",
          narration:
            "Ở bước phiên mã, enzyme RNA Polymerase trượt dọc mạch khuôn DNA và tổng hợp sợi mRNA bổ sung, trong đó base U thay cho T, tạo nên chuỗi bộ ba codon AUG, GCC, UUC, GAG và UAA.",
          visualFocus: "Enzyme RNA Polymerase màu vàng trượt dọc DNA, sợi mRNA màu hồng mọc dần xuống.",
          terms: ["Phiên mã", "RNA Polymerase", "mRNA", "Codon"],
        },
        {
          title: `${stages[2]}: Ribosome dịch mã từng bộ ba codon`,
          goal: "Trực quan hóa Ribosome trượt dọc mRNA và ghép từng acid amin.",
          narration:
            "Sợi mRNA đi tới Ribosome ở tế bào chất. Tại đây Ribosome đọc từng bộ ba codon và ghép nối đúng acid amin tương ứng: bắt đầu bằng Met ở AUG, tiếp theo là Ala, Phe và Glu.",
          visualFocus: "Phức hợp Ribosome 3D hai tiểu phần màu tím trượt dọc mRNA, chuỗi hạt acid amin mọc dần.",
          terms: ["Ribosome", "Dịch mã", "tRNA", "Acid amin"],
        },
        {
          title: `${stages[3]}: Kết thúc tại UAA & chuỗi Polypeptide`,
          goal: "Hoàn tất quy trình tổng hợp protein kèm lưu ý giản lược khoa học.",
          narration:
            "Khi gặp mã kết thúc UAA, quá trình dịch mã dừng lại và giải phóng chuỗi polypeptide để gấp cuộn thành protein. Đây là sơ đồ giản lược của Học thuyết trung tâm, chưa mô phỏng cắt nối intron chi tiết.",
          visualFocus: "Toàn cảnh 3 tầng DNA → mRNA → Ribosome + chuỗi 4 acid amin hoàn chỉnh.",
          terms: ["Codon kết thúc UAA", "Polypeptide", "Central Dogma"],
        },
      ],
    };
  }

  return {
    mainQuestion: `Bản chất và cơ chế hoạt động của ${model.title} là gì?`,
    audience: ["Học sinh THPT", "Người tự học STEM"],
    prerequisites: ["Kiến thức nền tảng môn học liên quan"],
    keyConcepts: [model.title, ...model.assumptions.slice(0, 2)],
    summary: `Nắm vững mô hình ${model.title} cùng các giả định khoa học cốt lõi.`,
    furtherQuestions: [`Điều gì thay đổi khi nới lỏng giả định đầu tiên của ${model.title}?`],
    scenes: [
      {
        title: `${stages[0]}: Giới thiệu ${model.title}`,
        goal: "Đặt câu hỏi và ngữ cảnh khái niệm.",
        narration: `Hãy cùng khám phá ${model.title} qua mô hình trực quan bám sát phương trình khoa học chuẩn.`,
        visualFocus: `Toàn cảnh mô hình ${domainId}/${conceptId}.`,
        terms: [model.title],
      },
      {
        title: `${stages[1]}: Cơ chế biến thiên`,
        goal: "Trình bày mối quan hệ giữa các đại lượng chính.",
        narration: `Mỗi trạng thái trong mô hình tuân thủ chặt chẽ các giả định đã công bố và thể hiện sự biến thiên liên tục theo thời gian.`,
        visualFocus: `Chuỗi biến thiên trạng thái của ${conceptId}.`,
        terms: ["Trạng thái mô hình"],
      },
      {
        title: `${stages[2]}: Minh họa chi tiết`,
        goal: "Tập trung vào bước chuyển quan trọng nhất.",
        narration: `Quan sát cận cảnh bước chuyển mấu chốt giúp kết nối công thức toán học với trực giác hình học rõ ràng.`,
        visualFocus: `Cận cảnh thành phần trọng tâm của ${conceptId}.`,
        terms: ["Bất biến mô hình"],
      },
      {
        title: `${stages[3]}: Tổng kết & giới hạn`,
        goal: "Khái quát kiến thức và nêu rõ giới hạn mô hình.",
        narration: `Tóm lại, mô hình giúp hiểu nhanh bản chất cốt lõi của ${model.title} trong phạm vi các giả định khoa học minh bạch.`,
        visualFocus: `Tổng hợp kết quả và giả định của ${model.title}.`,
        terms: ["Giới hạn mô hình"],
      },
    ],
  };
}

export function buildNarrativePlan(opts: {
  planId: string;
  topic: string;
  domainId: DomainId;
  conceptId: string;
  model: DomainModel;
  claims: M43ScientificClaim[];
  language?: string;
  targetDurationSec?: number;
  structureId?: M45NarrativeStructureId;
  variantType?: M45VariantType;
}): M45NarrativePlan {
  const structureId =
    opts.structureId ?? selectNarrativeStructure(opts.domainId, opts.conceptId, opts.variantType ?? "scientific");
  const dur = Math.max(20, opts.targetDurationSec ?? 52);
  const allowedClaimIds = opts.claims.filter((c) => !c.excludeFromNarration).map((c) => c.claimId);
  const bank = conceptCopyBank(opts.domainId, opts.conceptId, opts.model, structureId, allowedClaimIds);
  const weights = [0.22, 0.27, 0.29, 0.22];
  let acc = 0;

  const scenes: M45NarrativeSceneSpec[] = bank.scenes.map((sc, i) => {
    const isLast = i === bank.scenes.length - 1;
    const d = isLast ? Number((dur - acc).toFixed(2)) : Number((dur * (weights[i] ?? 0.25)).toFixed(2));
    acc += d;
    return {
      sceneId: `scene-${i + 1}`,
      index: i,
      stageLabel: M45_NARRATIVE_STRUCTURES[structureId].stages[i] ?? `Phần ${i + 1}`,
      title: sc.title,
      explanationGoal: sc.goal,
      narrationDraft: sc.narration,
      visualFocus: sc.visualFocus,
      claimIds: allowedClaimIds.length ? [allowedClaimIds[i % allowedClaimIds.length]!] : [],
      terminologyIntroduced: sc.terms,
      targetDurationSec: d,
    };
  });

  return {
    planId: opts.planId,
    topic: opts.topic,
    domainId: opts.domainId,
    conceptId: opts.conceptId,
    language: opts.language ?? "vi",
    structureId,
    coreLearningObjective: `Giúp người xem hiểu rõ bản chất trực quan, cơ chế và giới hạn khoa học của ${opts.model.title}.`,
    audienceAssumptions: bank.audience,
    prerequisiteKnowledge: bank.prerequisites,
    mainQuestion: bank.mainQuestion,
    keyConcepts: bank.keyConcepts,
    explanationStrategy: M45_NARRATIVE_STRUCTURES[structureId].name,
    scenes,
    summary: bank.summary,
    furtherQuestions: bank.furtherQuestions,
  };
}

/**
 * Validate narrative plan for repetition, unsupported claim refs, density,
 * missing visual alignment, and incomplete explanation progression.
 */
export function validateNarrativePlan(
  plan: M45NarrativePlan,
  validClaimIds?: Set<string>
): M45NarrativeValidationResult {
  const warnings: string[] = [];
  const errors: string[] = [];

  if (plan.scenes.length < 3) {
    errors.push(`Narrative must contain at least 3 scenes, got ${plan.scenes.length}`);
  }
  if (!plan.coreLearningObjective?.trim() || !plan.mainQuestion?.trim() || !plan.summary?.trim()) {
    errors.push("Narrative missing required coreLearningObjective, mainQuestion, or summary");
  }

  // Detect near-duplicate narration across scenes (Jaccard bigram overlap)
  const bigrams = (text: string): Set<string> => {
    const words = text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter(Boolean);
    const out = new Set<string>();
    for (let i = 0; i < words.length - 1; i++) out.add(`${words[i]} ${words[i + 1]}`);
    return out;
  };
  let maxOverlap = 0;
  for (let i = 0; i < plan.scenes.length; i++) {
    const a = bigrams(plan.scenes[i]!.narrationDraft);
    for (let j = i + 1; j < plan.scenes.length; j++) {
      const b = bigrams(plan.scenes[j]!.narrationDraft);
      let inter = 0;
      for (const g of a) if (b.has(g)) inter++;
      const union = a.size + b.size - inter;
      const jaccard = union > 0 ? inter / union : 0;
      if (jaccard > maxOverlap) maxOverlap = jaccard;
    }
  }
  if (maxOverlap > 0.45) {
    errors.push(`Excessive repetitive narration detected across scenes (bigram Jaccard=${maxOverlap.toFixed(2)})`);
  } else if (maxOverlap > 0.25) {
    warnings.push(`Moderate phrasing overlap across scenes (bigram Jaccard=${maxOverlap.toFixed(2)})`);
  }

  let maxWps = 0;
  for (const sc of plan.scenes) {
    if (!sc.visualFocus?.trim()) {
      errors.push(`Scene ${sc.sceneId} lacks visualFocus aligned to narration`);
    }
    const words = sc.narrationDraft.trim().split(/\s+/).filter(Boolean).length;
    const wps = words / Math.max(1, sc.targetDurationSec);
    if (wps > maxWps) maxWps = wps;
    if (wps > 4.8) {
      errors.push(`Scene ${sc.sceneId} excessive information density (${wps.toFixed(2)} words/sec > 4.8)`);
    } else if (wps > 3.6) {
      warnings.push(`Scene ${sc.sceneId} dense narration (${wps.toFixed(2)} words/sec)`);
    }
    if (validClaimIds) {
      for (const cid of sc.claimIds) {
        if (!validClaimIds.has(cid)) {
          errors.push(`Scene ${sc.sceneId} references unverified/unknown claim ${cid}`);
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    warnings,
    errors,
    repetitionScore: Number(maxOverlap.toFixed(3)),
    maxWordsPerSec: Number(maxWps.toFixed(2)),
  };
}
