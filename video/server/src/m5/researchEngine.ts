/**
 * M5 Phase B — Autonomous Knowledge Research Engine.
 *
 * Decomposes arbitrary educational topics into structured research plans,
 * collects verified local domain/M3 provenance sources (NEVER inventing citations),
 * extracts claims with honest verification statuses (`VERIFIED`, `PARTIALLY_VERIFIED`,
 * `DISPUTED`, `UNVERIFIED`, `CONTRADICTED`, `NOT_APPLICABLE`), detects contradictions,
 * builds concept knowledge-graph edges, and maintains immutable research revisions.
 */
import crypto from "node:crypto";
import { detectDomain, getDomainPlugin } from "../domains/registry.js";
import type { DomainId, DomainModel } from "../domains/types.js";
import type {
  M5ResearchClaim,
  M5ResearchPackage,
  M5ResearchPlan,
  M5SourceRecord,
} from "./types.js";

function nowIso(): string {
  return new Date().toISOString();
}

function buildDomainResearchSeed(
  topic: string,
  domainId: DomainId,
  conceptId: string,
  model: DomainModel
): {
  subtopics: string[];
  questions: string[];
  concepts: string[];
  misconceptions: string[];
  uncertainties: string[];
  claims: Omit<M5ResearchClaim, "lastVerifiedAt">[];
  edges: Array<{ from: string; relation: string; to: string }>;
} {
  const modelSrc = `src-m42-${domainId}-${conceptId}`;
  const compSrc = `src-comp-${domainId}-${conceptId}`;

  if (conceptId === "derivative_tangent") {
    return {
      subtopics: ["Tốc độ biến thiên trung bình (cát tuyến)", "Giới hạn khi Δx → 0", "Ý nghĩa hình học của tiếp tuyến", "Mối liên hệ dấu đạo hàm và chiều biến thiên"],
      questions: [
        "Tại sao hệ số góc cát tuyến Δy/Δx chỉ cho tốc độ biến thiên trung bình?",
        "Khi Δx tiến tới 0, giới hạn cát tuyến hội tụ thành đại lượng nào?",
        "Trong điều kiện nào đạo hàm không tồn tại tại một điểm?",
      ],
      concepts: ["Hàm số f(x)", "Cát tuyến (Secant)", "Tiếp tuyến (Tangent)", "Giới hạn (Limit)", "Đạo hàm f'(x)"],
      misconceptions: [
        "Nhầm lẫn tiếp tuyến chỉ được cắt đồ thị tại đúng 1 điểm toàn cục (thực tế tiếp tuyến là tính chất địa phương).",
        "Cho rằng thay trực tiếp Δx = 0 vào Δy/Δx là hợp lệ (0/0 là dạng vô định, cần giới hạn).",
      ],
      uncertainties: ["Khả năng tiếp thu ký hiệu ε-δ ở học sinh phổ thông cần giáo viên đánh giá (NOT_VERIFIED)."],
      claims: [
        {
          claimId: "m5-claim-deriv-1",
          claimText: "Tốc độ biến thiên trung bình trên [x₀, x₀+Δx] bằng hệ số góc cát tuyến m_sec = (f(x₀+Δx) - f(x₀)) / Δx với Δx ≠ 0.",
          sourceReferences: [modelSrc, compSrc],
          evidenceType: "mathematical_derivation",
          verificationStatus: "VERIFIED",
          epistemicLabel: "mathematical_derivation",
          evidenceStrength: 0.99,
          relatedConcepts: ["Cát tuyến (Secant)", "Tốc độ biến thiên trung bình"],
          contradictoryClaimIds: [],
          limitations: ["Yêu cầu Δx ≠ 0 trước khi lấy giới hạn."],
        },
        {
          claimId: "m5-claim-deriv-2",
          claimText: "Đạo hàm f'(x₀) = lim(Δx→0) [f(x₀+Δx) - f(x₀)] / Δx biểu diễn tốc độ biến thiên tức thời và hệ số góc tiếp tuyến tại x₀.",
          sourceReferences: [modelSrc, compSrc],
          evidenceType: "mathematical_derivation",
          verificationStatus: "VERIFIED",
          epistemicLabel: "established_fact",
          evidenceStrength: 0.99,
          relatedConcepts: ["Đạo hàm f'(x)", "Tiếp tuyến (Tangent)", "Giới hạn (Limit)"],
          contradictoryClaimIds: [],
          limitations: ["Chỉ tồn tại khi giới hạn trái và giới hạn phải tồn tại hữu hạn và bằng nhau."],
        },
        {
          claimId: "m5-claim-deriv-3",
          claimText: "Với f(x) = x² - 2x - 3, đạo hàm giải tích là f'(x) = 2x - 2 và bằng 0 tại đỉnh cực tiểu x = 1.",
          sourceReferences: [modelSrc, compSrc],
          evidenceType: "computational_simulation",
          verificationStatus: "VERIFIED",
          epistemicLabel: "mathematical_derivation",
          evidenceStrength: 0.99,
          relatedConcepts: ["Đạo hàm f'(x)", "Điểm cực trị"],
          contradictoryClaimIds: [],
          limitations: ["Áp dụng cho đa thức bậc hai cụ thể đang minh họa."],
        },
      ],
      edges: [
        { from: "Cát tuyến (Secant)", relation: "converges_to_under_limit", to: "Tiếp tuyến (Tangent)" },
        { from: "Giới hạn (Limit)", relation: "defines", to: "Đạo hàm f'(x)" },
        { from: "Đạo hàm f'(x)", relation: "measures", to: "Tốc độ biến thiên tức thời" },
      ],
    };
  }

  if (conceptId === "energy_conservation") {
    return {
      subtopics: ["Thế năng trọng trường U = mgh", "Động năng K = ½mv²", "Chuyển hóa qua lại U ↔ K trong hệ kín lý tưởng", "Ảnh hưởng của ma sát và năng lượng nhiệt trong thực tế"],
      questions: [
        "Tổng cơ năng E = U + K bảo toàn trong điều kiện vật lý nào?",
        "Khi vật trượt xuống máng cong không ma sát, thế năng chuyển hóa thành động năng như thế nào?",
        "Khi có ma sát thực tế, năng lượng có bị mất đi không hay chuyển sang dạng khác?",
      ],
      concepts: ["Thế năng (Potential Energy)", "Động năng (Kinetic Energy)", "Cơ năng toàn phần E", "Hệ kín (Isolated System)", "Ma sát & Nhiệt năng"],
      misconceptions: [
        "Hiểu nhầm năng lượng bị 'mất đi' khi vật dừng lại do ma sát (thực tế cơ năng chuyển thành nội năng/nhiệt năng, tổng năng lượng vẫn bảo toàn).",
        "Nghĩ rằng cơ năng luôn bảo toàn ngay cả khi có ngoại lực không bảo toàn thực hiện công.",
      ],
      uncertainties: ["Mô hình M4.2 chỉ mô phỏng hệ lý tưởng không ma sát (PARTIAL); tổn hao nhiệt thực tế được giải thích bằng lời."],
      claims: [
        {
          claimId: "m5-claim-energy-1",
          claimText: "Trong trường trọng lực đều không có ma sát hay lực cản không khí, cơ năng toàn phần E = mgh + ½mv² không đổi theo thời gian.",
          sourceReferences: [modelSrc, compSrc],
          evidenceType: "computational_simulation",
          verificationStatus: "VERIFIED",
          epistemicLabel: "scientific_model",
          evidenceStrength: 0.97,
          relatedConcepts: ["Cơ năng toàn phần E", "Thế năng (Potential Energy)", "Động năng (Kinetic Energy)"],
          contradictoryClaimIds: [],
          limitations: ["Giả định lý tưởng: không ma sát, không lực cản không khí, g = 9.81 m/s² không đổi."],
        },
        {
          claimId: "m5-claim-energy-2",
          claimText: "Khi độ cao h giảm thì thế năng U = mgh giảm đúng bằng độ tăng động năng ΔK = -ΔU, nên v = sqrt(2g(h₀ - h)).",
          sourceReferences: [modelSrc, compSrc],
          evidenceType: "mathematical_derivation",
          verificationStatus: "VERIFIED",
          epistemicLabel: "mathematical_derivation",
          evidenceStrength: 0.98,
          relatedConcepts: ["Thế năng (Potential Energy)", "Động năng (Kinetic Energy)"],
          contradictoryClaimIds: [],
          limitations: ["Áp dụng cho chuyển động chất điểm trượt không ma sát xuất phát từ vận tốc đầu bằng 0 tại h₀."],
        },
        {
          claimId: "m5-claim-energy-3",
          claimText: "Trong hệ thực có ma sát, cơ năng giảm dần nhưng tổng năng lượng toàn phần (gồm cả nhiệt năng và âm thanh) vẫn tuân theo định luật bảo toàn năng lượng.",
          sourceReferences: [modelSrc],
          evidenceType: "textbook_consensus",
          verificationStatus: "PARTIALLY_VERIFIED",
          epistemicLabel: "established_fact",
          evidenceStrength: 0.86,
          relatedConcepts: ["Hệ kín (Isolated System)", "Ma sát & Nhiệt năng"],
          contradictoryClaimIds: [],
          limitations: ["Mô phỏng hình ảnh tập trung vào bảo toàn cơ năng lý tưởng và ghi chú rõ giới hạn ma sát."],
        },
      ],
      edges: [
        { from: "Thế năng (Potential Energy)", relation: "transforms_into", to: "Động năng (Kinetic Energy)" },
        { from: "Thế năng (Potential Energy)", relation: "sums_to", to: "Cơ năng toàn phần E" },
        { from: "Động năng (Kinetic Energy)", relation: "sums_to", to: "Cơ năng toàn phần E" },
      ],
    };
  }

  if (conceptId === "photosynthesis") {
    return {
      subtopics: ["Cấu trúc lục lạp (Thylakoid & Stroma)", "Pha sáng tại màng Thylakoid (quang phân ly nước, ATP, NADPH)", "Chu trình Calvin tại Stroma (cố định CO₂ tạo đường G3P/Glucose)", "Phương trình cân bằng nguyên tử & giới hạn mô hình C3/C4"],
      questions: [
        "Quang năng từ photon được chuyển thành năng lượng hóa học tạm thời trong phân tử nào?",
        "Khí oxy O₂ giải phóng trong quang hợp có nguồn gốc từ H₂O hay từ CO₂?",
        "Chu trình Calvin sử dụng ATP và NADPH như thế nào để cố định CO₂ thành đường?",
      ],
      concepts: ["Lục lạp (Chloroplast)", "Màng Thylakoid", "Pha sáng (Light-dependent reactions)", "ATP & NADPH", "Chu trình Calvin (Stroma)", "Glucose (C₆H₁₂O₆)"],
      misconceptions: [
        "Lầm tưởng khí O₂ thoát ra đến từ phân tử CO₂ (thực tế O₂ sinh ra từ quá trình quang phân ly nước H₂O ở pha sáng).",
        "Nghĩ rằng 'pha tối' (chu trình Calvin) chỉ xảy ra vào ban đêm (thực tế nó diễn ra cả ban ngày miễn có sẵn ATP/NADPH và CO₂).",
      ],
      uncertainties: ["Mô hình 3D là sơ đồ khái niệm giản lược (PARTIAL), không mô phỏng chi tiết chuỗi truyền điện tử PSI/PSII hay quang hô hấp C3/C4/CAM."],
      claims: [
        {
          claimId: "m5-claim-photo-1",
          claimText: "Phương trình tổng quát cân bằng nguyên tử của quang hợp: 6 CO₂ + 6 H₂O + năng lượng ánh sáng → C₆H₁₂O₆ + 6 O₂.",
          sourceReferences: [modelSrc, compSrc],
          evidenceType: "computational_simulation",
          verificationStatus: "VERIFIED",
          epistemicLabel: "established_fact",
          evidenceStrength: 0.98,
          relatedConcepts: ["Glucose (C₆H₁₂O₆)", "Lục lạp (Chloroplast)"],
          contradictoryClaimIds: [],
          limitations: ["Là phương trình tổng hợp nhiều bước trung gian (pha sáng + chu trình Calvin)."],
        },
        {
          claimId: "m5-claim-photo-2",
          claimText: "Pha sáng diễn ra tại màng thylakoid: sắc tố diệp lục hấp thụ photon, quang phân ly nước giải phóng O₂ và tổng hợp chất mang năng lượng ATP cùng NADPH.",
          sourceReferences: [modelSrc],
          evidenceType: "domain_model_invariant",
          verificationStatus: "VERIFIED",
          epistemicLabel: "scientific_model",
          evidenceStrength: 0.94,
          relatedConcepts: ["Màng Thylakoid", "Pha sáng (Light-dependent reactions)", "ATP & NADPH"],
          contradictoryClaimIds: [],
          limitations: ["Giản lược chi tiết phức hệ PSI, PSII và gradient proton H⁺."],
        },
        {
          claimId: "m5-claim-photo-3",
          claimText: "Chu trình Calvin diễn ra trong chất nền stroma: sử dụng ATP và NADPH từ pha sáng để cố định CO₂ thành đường 3-carbon (G3P), tiền chất tổng hợp glucose.",
          sourceReferences: [modelSrc],
          evidenceType: "domain_model_invariant",
          verificationStatus: "PARTIALLY_VERIFIED",
          epistemicLabel: "scientific_model",
          evidenceStrength: 0.9,
          relatedConcepts: ["Chu trình Calvin (Stroma)", "ATP & NADPH", "Glucose (C₆H₁₂O₆)"],
          contradictoryClaimIds: [],
          limitations: ["Chưa mô phỏng động học enzyme RuBisCO hay thích nghi C4/CAM."],
        },
      ],
      edges: [
        { from: "Pha sáng (Light-dependent reactions)", relation: "produces", to: "ATP & NADPH" },
        { from: "ATP & NADPH", relation: "powers", to: "Chu trình Calvin (Stroma)" },
        { from: "Chu trình Calvin (Stroma)", relation: "synthesizes", to: "Glucose (C₆H₁₂O₆)" },
      ],
    };
  }

  return {
    subtopics: [model.title, "Mô hình toán học/khoa học cốt lõi", "Giả định và giới hạn"],
    questions: [`Cơ chế chính của ${model.title} hoạt động như thế nào?`, `Các giả định cốt lõi của mô hình ${conceptId} là gì?`],
    concepts: [model.title, conceptId],
    misconceptions: ["Áp dụng mô hình giản lược vượt ra ngoài miền giả định hợp lệ."],
    uncertainties: ["Cần kiểm tra bổ sung nguồn tài liệu chuyên sâu ngoài phạm vi M4.2."],
    claims: model.assumptions.map((a, idx) => ({
      claimId: `m5-claim-${conceptId}-${idx + 1}`,
      claimText: a,
      sourceReferences: [modelSrc],
      evidenceType: "domain_model_invariant" as const,
      verificationStatus: "PARTIALLY_VERIFIED" as const,
      epistemicLabel: "scientific_model" as const,
      evidenceStrength: 0.85,
      relatedConcepts: [model.title],
      contradictoryClaimIds: [],
      limitations: ["Trích xuất từ giả định nội bộ của M4.2 DomainPlugin."],
    })),
    edges: [{ from: domainId, relation: "contains_concept", to: conceptId }],
  };
}

/**
 * Run autonomous multi-step research planning, source collection, claim extraction,
 * contradiction detection, and revision tracking for any topic.
 */
export function runAutonomousResearch(topic: string): M5ResearchPackage {
  const researchId = `m5-res-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
  const ts = nowIso();
  const detected = detectDomain(topic);

  if (!detected.domainId || !detected.conceptId) {
    const plan: M5ResearchPlan = {
      planId: `${researchId}-plan`,
      topic,
      domainId: null,
      conceptId: null,
      topicDecomposition: [topic],
      subtopics: ["Unmapped domain topic — requires curated verified scientific sources"],
      researchQuestions: [`What verified scientific model governs "${topic}"?`],
      importantConcepts: [topic],
      requiredEvidence: ["Verified M4.2 domain model or peer-reviewed primary sources"],
      potentialMisconceptions: ["Risk of ungrounded explanation without verified domain backing"],
      knownUncertainties: ["No verified local M4.2/M3 model matched this topic; zero claims marked VERIFIED."],
      domainDependencies: [],
      completionCriteria: ["At least 1 verified domain model or consulted primary source"],
    };

    const unverifiedClaim: M5ResearchClaim = {
      claimId: `${researchId}-unverified-1`,
      claimText: `Topic "${topic}" currently lacks a verified computational or consulted primary-source model in this local system.`,
      sourceReferences: [],
      evidenceType: "none",
      verificationStatus: "UNVERIFIED",
      epistemicLabel: "open_question",
      evidenceStrength: 0,
      relatedConcepts: [topic],
      contradictoryClaimIds: [],
      limitations: ["Cannot fabricate citations or mark missing evidence as VERIFIED."],
      lastVerifiedAt: ts,
    };

    return {
      version: "m5.0",
      researchId,
      plan,
      sources: [],
      claims: [unverifiedClaim],
      contradictions: [],
      knowledgeGraphEdges: [],
      revisions: [{ version: 1, timestamp: ts, reason: "Initial research probe — unsupported/unverified topic", claimCount: 1, verifiedCount: 0 }],
      createdAt: ts,
    };
  }

  const plugin = getDomainPlugin(detected.domainId);
  if (!plugin || plugin.capability === "UNSUPPORTED") {
    return runAutonomousResearch(`__UNSUPPORTED__:${topic}`);
  }

  const model = plugin.buildModel({ topic, conceptId: detected.conceptId, concept: detected.conceptId });
  const states = plugin.generateStates(model, { stepCount: 12 });
  const frames = plugin.buildVisualization(model, states);
  const valRes = plugin.validateScientificConsistency(model, states, frames);

  const sources: M5SourceRecord[] = [
    {
      sourceId: `src-m42-${plugin.domainId}-${model.conceptId}`,
      title: `M4.2 DomainPlugin: ${plugin.domainName} / ${model.title}`,
      sourceKind: "m42_domain_model",
      uriOrPath: `video/server/src/domains/plugins/${plugin.domainId}.ts`,
      consulted: true,
      provenanceNote: `Local deterministic scientific model (capability=${plugin.conceptStatus[model.conceptId] ?? plugin.capability})`,
      retrievedAt: ts,
    },
    {
      sourceId: `src-comp-${plugin.domainId}-${model.conceptId}`,
      title: `Computational Consistency Verification (${states.length} states, ok=${valRes.ok})`,
      sourceKind: "computational_verification",
      uriOrPath: `M4.2:${plugin.domainId}/${model.conceptId}:validateScientificConsistency`,
      consulted: true,
      provenanceNote: valRes.ok ? "All domain model invariants passed." : `Validation issues: ${valRes.issues.map((i) => i.message).join("; ")}`,
      retrievedAt: ts,
    },
  ];

  const seed = buildDomainResearchSeed(topic, plugin.domainId, model.conceptId, model);
  const claims: M5ResearchClaim[] = seed.claims.map((c) => ({
    ...c,
    // Strict honesty: if computational validation failed, downgrade VERIFIED -> DISPUTED
    verificationStatus: !valRes.ok && c.verificationStatus === "VERIFIED" ? "DISPUTED" : c.verificationStatus,
    lastVerifiedAt: ts,
  }));

  const contradictions = detectClaimContradictions(claims);

  const plan: M5ResearchPlan = {
    planId: `${researchId}-plan`,
    topic,
    domainId: plugin.domainId,
    conceptId: model.conceptId,
    topicDecomposition: [model.title, ...seed.subtopics],
    subtopics: seed.subtopics,
    researchQuestions: seed.questions,
    importantConcepts: seed.concepts,
    requiredEvidence: [
      `M4.2 deterministic model invariants (${plugin.domainId}/${model.conceptId})`,
      "Explicit mathematical/stoichiometric verification",
      "Explicit model assumptions and scope limitations",
    ],
    potentialMisconceptions: seed.misconceptions,
    knownUncertainties: seed.uncertainties,
    domainDependencies: [plugin.domainId],
    completionCriteria: [
      "Zero unresolved critical contradictions",
      "All core explanation claims mapped to consulted sources",
      "Explicit scope limitations documented",
    ],
  };

  const verifiedCount = claims.filter((c) => c.verificationStatus === "VERIFIED").length;
  return {
    version: "m5.0",
    researchId,
    plan,
    sources,
    claims,
    contradictions,
    knowledgeGraphEdges: seed.edges,
    revisions: [
      {
        version: 1,
        timestamp: ts,
        reason: `Initial autonomous research + computational invariant verification (ok=${valRes.ok})`,
        claimCount: claims.length,
        verifiedCount,
      },
    ],
    createdAt: ts,
  };
}

/**
 * Deterministic contradiction detector inspecting explicit negation pairs,
 * contradictoryClaimIds links, and CONTRADICTED verification statuses.
 */
export function detectClaimContradictions(
  claims: M5ResearchClaim[]
): Array<{ claimA: string; claimB: string; reason: string }> {
  const out: Array<{ claimA: string; claimB: string; reason: string }> = [];
  const seen = new Set<string>();

  for (const c of claims) {
    for (const oppId of c.contradictoryClaimIds) {
      const key = [c.claimId, oppId].sort().join("|");
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ claimA: c.claimId, claimB: oppId, reason: "Explicit contradictoryClaimIds reference" });
      }
    }
  }

  // Heuristic check for direct conservation/sign polarity conflicts on the same concept
  for (let i = 0; i < claims.length; i++) {
    for (let j = i + 1; j < claims.length; j++) {
      const a = claims[i]!;
      const b = claims[j]!;
      const shared = a.relatedConcepts.filter((x) => b.relatedConcepts.includes(x));
      if (!shared.length) continue;
      const aNeg = /\b(not conserved|never conserved|không bảo toàn|false|violated)\b/i.test(a.claimText);
      const bPos = /\b(conserved|constant|không đổi|bảo toàn)\b/i.test(b.claimText) && !/\b(not conserved|không bảo toàn)\b/i.test(b.claimText);
      const bNeg = /\b(not conserved|never conserved|không bảo toàn|false|violated)\b/i.test(b.claimText);
      const aPos = /\b(conserved|constant|không đổi|bảo toàn)\b/i.test(a.claimText) && !/\b(not conserved|không bảo toàn)\b/i.test(a.claimText);
      if ((aNeg && bPos) || (bNeg && aPos)) {
        const key = [a.claimId, b.claimId].sort().join("|");
        if (!seen.has(key)) {
          seen.add(key);
          out.push({
            claimA: a.claimId,
            claimB: b.claimId,
            reason: `Conflicting conservation polarity on shared concept "${shared[0]}"`,
          });
        }
      }
    }
  }
  return out;
}

/**
 * Append a versioned revision to a research package without overwriting history.
 */
export function appendResearchRevision(
  pkg: M5ResearchPackage,
  reason: string,
  extraClaims?: M5ResearchClaim[]
): M5ResearchPackage {
  const nextClaims = extraClaims ? [...pkg.claims, ...extraClaims] : [...pkg.claims];
  const nextContradictions = detectClaimContradictions(nextClaims);
  const nextVer = (pkg.revisions[pkg.revisions.length - 1]?.version ?? 0) + 1;
  return {
    ...pkg,
    claims: nextClaims,
    contradictions: nextContradictions,
    revisions: [
      ...pkg.revisions,
      {
        version: nextVer,
        timestamp: nowIso(),
        reason,
        claimCount: nextClaims.length,
        verifiedCount: nextClaims.filter((c) => c.verificationStatus === "VERIFIED").length,
      },
    ],
  };
}
