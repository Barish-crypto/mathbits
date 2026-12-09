/**
 * M5 Phase D — Educational Explanation Intelligence Engine.
 *
 * Converts verified research packages into pedagogically sound, scientifically
 * faithful explanation plans across 11 explanation strategies while strictly
 * distinguishing established facts, derivations, models, approximations, and analogies.
 */
import crypto from "node:crypto";
import type {
  M5ExplanationPlan,
  M5ExplanationStep,
  M5ExplanationStrategyId,
  M5ResearchPackage,
} from "./types.js";

export const M5_EXPLANATION_STRATEGIES: readonly M5ExplanationStrategyId[] = [
  "first_principles",
  "step_by_step_derivation",
  "visual_analogy",
  "concrete_example",
  "mathematical_proof",
  "mechanism_explanation",
  "comparative_explanation",
  "historical_development",
  "simulation_based",
  "cause_and_effect",
  "experimental_explanation",
] as const;

export function buildExplanationPlan(pkg: M5ResearchPackage): M5ExplanationPlan {
  const domainId = pkg.plan.domainId ?? "mathematics";
  const conceptId = pkg.plan.conceptId ?? pkg.plan.topic;
  const verifiedClaims = pkg.claims.filter(
    (c) => c.verificationStatus === "VERIFIED" || c.verificationStatus === "PARTIALLY_VERIFIED"
  );
  const claimIds = verifiedClaims.map((c) => c.claimId);

  let primaryStrategy: M5ExplanationStrategyId = "first_principles";
  let secondaryStrategies: M5ExplanationStrategyId[] = ["concrete_example", "simulation_based"];
  let mathRequirements: string[] = ["Preserve exact symbolic definitions without distorting units or constraints"];
  let visualRequirements: string[] = ["Synchronize on-screen annotations with verified model state"];
  let steps: M5ExplanationStep[] = [];

  if (conceptId === "derivative_tangent") {
    primaryStrategy = "step_by_step_derivation";
    secondaryStrategies = ["first_principles", "concrete_example", "simulation_based"];
    mathRequirements = [
      "Explicitly show secant slope Δy/Δx with Δx ≠ 0 before taking lim(Δx→0)",
      "Verify live parabola f(x) = x² - 2x - 3 and exact derivative f'(x) = 2x - 2",
    ];
    visualRequirements = [
      "2D Euclidean coordinate grid with P(x₀, y₀), moving Q(x₀+Δx, y), Δx/Δy right triangle, and tangent line",
      "Progressive collapse Δx → 0 showing secant converging into tangent",
    ];
    steps = [
      {
        stepIndex: 1,
        title: "Tốc độ biến thiên trung bình trên đoạn [x₀, x₀+Δx]",
        epistemicLabel: "mathematical_derivation",
        conceptFocus: "Cát tuyến (Secant)",
        explanationSummary: "Tính độ dốc cát tuyến PQ = Δy/Δx với hai điểm phân biệt (Δx ≠ 0).",
        supportingClaimIds: claimIds.slice(0, 1),
        visualRequirement: "Hiển thị đường cát tuyến đỏ cùng hai cạnh tam giác Δx, Δy.",
      },
      {
        stepIndex: 2,
        title: "Thu hẹp khoảng Δx → 0 bằng giới hạn",
        epistemicLabel: "established_fact",
        conceptFocus: "Giới hạn (Limit)",
        explanationSummary: "Cho Q trượt sát P mà không đặt Δx = 0 trực tiếp; cát tuyến xoay dần thành tiếp tuyến.",
        supportingClaimIds: claimIds.slice(1, 2),
        visualRequirement: "Hoạt ảnh thu nhỏ Δx → 0 mượt mà với giá trị hệ số góc cập nhật theo thời gian thực.",
      },
      {
        stepIndex: 3,
        title: "Công thức đạo hàm tức thời f'(x) = 2x - 2",
        epistemicLabel: "mathematical_derivation",
        conceptFocus: "Đạo hàm f'(x)",
        explanationSummary: "Xác nhận độ dốc tiếp tuyến tại mọi điểm khớp chính xác f'(x) = 2x - 2 và bằng 0 tại đỉnh x = 1.",
        supportingClaimIds: claimIds.slice(2, 3),
        visualRequirement: "Trượt tiếp tuyến dọc parabol qua đỉnh x=1 kèm nhãn dấu f'(x) < 0, = 0, > 0.",
      },
    ];
  } else if (conceptId === "energy_conservation") {
    primaryStrategy = "simulation_based";
    secondaryStrategies = ["first_principles", "cause_and_effect", "mathematical_proof"];
    mathRequirements = [
      "Enforce U = mgh, K = ½mv², and invariant E = U + K = mgh₀ at every animated frame",
      "Explicitly state frictionless idealization vs real-world thermal dissipation",
    ];
    visualRequirements = [
      "3D frictionless parabolic track with moving sphere and tangent velocity vector",
      "Synchronized 3D energy pillars (U amber, K emerald, E cyan constant) + live numerical HUD",
    ];
    steps = [
      {
        stepIndex: 1,
        title: "Thiết lập hệ kín lý tưởng & mốc thế năng h = 0",
        epistemicLabel: "scientific_model",
        conceptFocus: "Thế năng trọng trường U = mgh",
        explanationSummary: "Tại độ cao cực đại h₀, vận tốc bằng 0 nên toàn bộ cơ năng là thế năng U = mgh₀.",
        supportingClaimIds: claimIds.slice(0, 1),
        visualRequirement: "Quả cầu tại đỉnh máng cong, cột U đạt 100%, cột K = 0, cột E = 100%.",
      },
      {
        stepIndex: 2,
        title: "Chuyển hóa liên tục Thế năng ↔ Động năng",
        epistemicLabel: "mathematical_derivation",
        conceptFocus: "ΔK = -ΔU",
        explanationSummary: "Khi trượt xuống đáy máng, h giảm kéo U giảm còn v tăng làm K tăng đúng bằng phần hụt của U.",
        supportingClaimIds: claimIds.slice(1, 2),
        visualRequirement: "Cột U hạ xuống đồng bộ với cột K dâng lên trong khi tổng cột E đứng yên tuyệt đối.",
      },
      {
        stepIndex: 3,
        title: "Phạm vi thực tế: Ma sát và Nhiệt năng",
        epistemicLabel: "approximation",
        conceptFocus: "Bảo toàn năng lượng toàn phần",
        explanationSummary: "Ngoài đời thực có ma sát nên cơ năng chuyển hóa dần thành nhiệt năng, nhưng tổng năng lượng vũ trụ vẫn bảo toàn.",
        supportingClaimIds: claimIds.slice(2, 3),
        visualRequirement: "Nhãn chú thích rõ giả định không ma sát và giới hạn mô hình cơ năng lý tưởng.",
      },
    ];
  } else if (conceptId === "photosynthesis") {
    primaryStrategy = "mechanism_explanation";
    secondaryStrategies = ["cause_and_effect", "simulation_based", "visual_analogy"];
    mathRequirements = [
      "Maintain exact atomic balance: 6 CO₂ + 6 H₂O + light → C₆H₁₂O₆ + 6 O₂ (6 C, 12 H, 18 O)",
    ];
    visualRequirements = [
      "3D cutaway chloroplast distinguishing Thylakoid grana (left) and Stroma Calvin cycle (right)",
      "Animated incoming photons, O₂ release from H₂O photolysis, ATP/NADPH shuttle, and glucose cluster output",
    ];
    steps = [
      {
        stepIndex: 1,
        title: "Pha sáng tại màng Thylakoid: Hấp thụ Photon & Tách nước",
        epistemicLabel: "scientific_model",
        conceptFocus: "Pha sáng (Light-dependent reactions)",
        explanationSummary: "Diệp lục hấp thụ quang năng, tách H₂O giải phóng O₂ và nạp năng lượng vào ATP & NADPH.",
        supportingClaimIds: claimIds.slice(1, 2),
        visualRequirement: "Photon vàng chiếu vào chồng đĩa Thylakoid xanh, phân tử O₂ bay lên.",
      },
      {
        stepIndex: 2,
        title: "Vận chuyển năng lượng trung gian ATP & NADPH sang Stroma",
        epistemicLabel: "scientific_model",
        conceptFocus: "ATP & NADPH",
        explanationSummary: "ATP và NADPH đóng vai trò cầu nối mang hóa năng từ màng Thylakoid ra chất nền Stroma.",
        supportingClaimIds: claimIds.slice(1, 3),
        visualRequirement: "Các hạt mang năng lượng cam/hồng di chuyển theo mũi tên từ Thylakoid sang vòng Calvin.",
      },
      {
        stepIndex: 3,
        title: "Chu trình Calvin cố định CO₂ thành đường Glucose & Cân bằng nguyên tử",
        epistemicLabel: "established_fact",
        conceptFocus: "Chu trình Calvin & 6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂",
        explanationSummary: "Chu trình Calvin dùng năng lượng ATP/NADPH cố định CO₂ tạo đường glucose, bảo toàn chính xác số nguyên tử C, H, O.",
        supportingClaimIds: claimIds.slice(0, 1),
        visualRequirement: "Vòng Calvin xoay tạo cụm phân tử Glucose kèm ghi chú giản lược chưa mô phỏng C4/CAM.",
      },
    ];
  } else {
    steps = verifiedClaims.slice(0, 3).map((c, idx) => ({
      stepIndex: idx + 1,
      title: `Bước ${idx + 1}: ${c.relatedConcepts[0] ?? conceptId}`,
      epistemicLabel: c.epistemicLabel,
      conceptFocus: c.relatedConcepts[0] ?? conceptId,
      explanationSummary: c.claimText,
      supportingClaimIds: [c.claimId],
      visualRequirement: `Minh họa trực quan cho ${c.relatedConcepts[0] ?? conceptId}.`,
    }));
  }

  return {
    version: "m5.0",
    planId: `m5-exp-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    targetConcept: conceptId,
    domainId,
    requiredPrerequisites: pkg.plan.importantConcepts.slice(0, 3),
    primaryStrategy,
    secondaryStrategies,
    supportingEvidenceIds: claimIds,
    mathematicalRequirements: mathRequirements,
    visualRequirements,
    commonMisconceptions: [...pkg.plan.potentialMisconceptions],
    knownLimitations: [...pkg.plan.knownUncertainties, ...verifiedClaims.flatMap((c) => c.limitations)],
    validationCriteria: [
      "Every step references at least 1 VERIFIED or PARTIALLY_VERIFIED claim",
      "Simplifications never reverse or distort underlying physical/mathematical laws",
      "Epistemic label distinguishes fact, derivation, model, and approximation explicitly",
    ],
    steps,
    preservesScientificMeaning: verifiedClaims.length > 0 && pkg.contradictions.length === 0,
  };
}
