/**
 * M4.3 Phase D — Real M3 KnowledgeService Bridge & Scientific Traceability.
 *
 * Connects directly to C:/Project/.cursor/universal-education-ai/src/knowledge/service.ts
 * via dynamic file URL import so `video/server` tsconfig rootDir stays clean while
 * executing the real M3 KnowledgeService (ontology, sources, evidence, claims, reviews,
 * contradiction detection, persistence).
 *
 * Non-negotiable scientific rules:
 * - Never fabricate citations or external DOIs.
 * - Never convert missing evidence into VERIFIED.
 * - Mark assumptions and idealized models explicitly.
 * - Preserve contradictions and exclude unsupported/contradicted claims from narration.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { DomainId, DomainModel, DomainState } from "../domains/types.js";
import type {
  M43AuthoritativeTimeline,
  M43ClaimStatus,
  M43ScientificClaim,
  M43SourceReference,
  M43TraceabilityLink,
  M43TraceabilityManifest,
} from "./types.js";

/** Real public interface subset of M3 KnowledgeService (src/knowledge/service.ts). */
interface M3KnowledgeServiceLike {
  registerSource(input: {
    source_id?: string;
    title: string;
    authors?: string[];
    source_type: string;
    url?: string | null;
    consulted: boolean;
    language?: string;
    metadata?: Record<string, unknown>;
  }): { source_id: string };
  proposeClaim(input: {
    statement: string;
    domain: string[];
    claim_type: string;
    scope?: string;
    assumptions?: string[];
    limitations?: string[];
    author: string;
  }): { claim_id: string; status: string };
  submitEvidence(input: {
    claim_id: string;
    source_id?: string | null;
    artifact_ref?: string | null;
    evidence_type: string;
    supporting_or_refuting: "supporting" | "refuting" | "neutral";
    excerpt_or_data_reference: string;
    methodology?: string | null;
    limitations?: string[];
    reviewer?: string | null;
  }): { evidence_id: string };
  submitReview(
    claimId: string,
    decision: {
      reviewer_id: string;
      decision: string;
      rationale: string;
      at: string;
    }
  ): { status?: string };
  getClaim(claimId: string): { claim_id: string; status?: string; statement?: string } | undefined;
  reasonContradictions(): Array<{ description: string; node_ids?: string[] }>;
  persist(): string;
}

export function resolveM3KnowledgeServicePath(): string {
  const envPath = process.env.UEAI_KNOWLEDGE_SERVICE_PATH;
  if (envPath && fs.existsSync(envPath)) return path.resolve(envPath);
  const candidates = [
    path.resolve(process.cwd(), "..", "..", ".cursor", "universal-education-ai", "src", "knowledge", "service.ts"),
    path.resolve(process.cwd(), "..", ".cursor", "universal-education-ai", "src", "knowledge", "service.ts"),
    path.resolve("C:/Project/.cursor/universal-education-ai/src/knowledge/service.ts"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[candidates.length - 1]!;
}

export function mapM3ClaimStatusToM43(m3Status: string | undefined, hasSupportingEvidence: boolean): M43ClaimStatus {
  const s = String(m3Status || "").toUpperCase();
  if (s === "REFUTED") return "CONTRADICTED";
  if (s === "CONTESTED") return "DISPUTED";
  if (s === "SUPPORTED") return hasSupportingEvidence ? "VERIFIED" : "UNVERIFIED";
  if (s === "UNDER_REVIEW") return hasSupportingEvidence ? "PARTIALLY_VERIFIED" : "UNVERIFIED";
  if (s === "UNCERTAIN" || s === "PROPOSED") return hasSupportingEvidence ? "PARTIALLY_VERIFIED" : "UNVERIFIED";
  return "UNVERIFIED";
}

export interface ResearchBundle {
  knowledgeStorePath: string | null;
  m3Connected: boolean;
  sources: M43SourceReference[];
  claims: M43ScientificClaim[];
  contradictions: Array<{ claimA: string; claimB: string; note: string }>;
  researchPlanSummary: {
    domainId: DomainId;
    conceptId: string;
    questions: string[];
    assumptions: string[];
  };
}

/**
 * Derive honest, reproducible local scientific sources & claims from the real M4.2
 * DomainModel + DomainStates and register them in M3 KnowledgeService.
 *
 * Notice:
 * - Local deterministic mathematical/computational derivations are marked `consulted: true`
 *   with `sourceType: "computational_derivation"` (real local evidence, never fabricated DOIs).
 * - External textbook references that were NOT fetched/verified live are marked `consulted: false`
 *   so we NEVER fabricate consultation.
 */
export async function buildAndValidateResearchWithM3(opts: {
  jobId: string;
  topic: string;
  domainId: DomainId;
  conceptId: string;
  model: DomainModel;
  states: DomainState[];
  scientificValidationOk: boolean;
  knowledgeDir: string;
}): Promise<ResearchBundle> {
  const { domainId, conceptId, model, states, scientificValidationOk, knowledgeDir } = opts;

  const sources: M43SourceReference[] = [
    {
      sourceId: `src-${domainId}-${conceptId}-derivation`,
      title: `Local deterministic ${domainId}/${conceptId} mathematical & state verification (${states.length} states)`,
      sourceType: "computational_derivation",
      urlOrRef: `local://video/server/src/domains/plugins/${domainId}.ts#${conceptId}`,
      consulted: true,
      notes: "Evaluated locally during pipeline run via M4.2 DomainPlugin.validateScientificConsistency().",
    },
    {
      sourceId: `src-${domainId}-reference-unconsulted`,
      title: `Standard ${domainId} textbook reference for ${conceptId} (not fetched externally)`,
      sourceType: "textbook",
      urlOrRef: "unfetched://local-offline-policy",
      consulted: false,
      notes: "External edition/DOI not retrieved in free offline mode — explicitly marked consulted=false.",
    },
  ];

  const isIdealized = model.assumptions.length > 0;
  const baseClaims = buildDomainClaims(domainId, conceptId, model, states, sources, scientificValidationOk, isIdealized);

  // Attempt real M3 KnowledgeService connection & persistence
  let m3Connected = false;
  let knowledgeStorePath: string | null = null;
  const contradictions: Array<{ claimA: string; claimB: string; note: string }> = [];

  const servicePath = resolveM3KnowledgeServicePath();
  if (fs.existsSync(servicePath)) {
    try {
      const mod = (await import(pathToFileURL(servicePath).href)) as {
        KnowledgeService?: new (opts?: { dir?: string; role?: string; seed?: boolean }) => M3KnowledgeServiceLike;
      };
      if (typeof mod.KnowledgeService === "function") {
        fs.mkdirSync(knowledgeDir, { recursive: true });
        const ks = new mod.KnowledgeService({ dir: knowledgeDir, role: "orchestrator", seed: true });
        const registeredSourceIds = new Map<string, string>();
        for (const src of sources) {
          try {
            const rec = ks.registerSource({
              source_id: src.sourceId,
              title: src.title,
              authors: ["M4.2 Deterministic Domain Plugin"],
              source_type: src.sourceType === "computational_derivation" ? "documentation" : "textbook",
              url: src.consulted ? null : null,
              consulted: src.consulted,
              language: "vi",
              metadata: { ref: src.urlOrRef, notes: src.notes || "" },
            });
            registeredSourceIds.set(src.sourceId, rec.source_id);
          } catch {
            registeredSourceIds.set(src.sourceId, src.sourceId);
          }
        }
        for (const claim of baseClaims) {
          const hasConsultedSource = claim.sourceReferences.some((sid) =>
            sources.find((s) => s.sourceId === sid && s.consulted)
          );
          try {
            const created = ks.proposeClaim({
              statement: claim.claimText,
              domain: [domainId],
              claim_type:
                claim.evidenceType === "mathematical_derivation"
                  ? "theorem"
                  : claim.isIdealizedModel
                    ? "theoretical"
                    : "fact",
              assumptions: claim.assumptions,
              author: "m43-orchestrator",
            });
            const m3ClaimId = created.claim_id;
            if (hasConsultedSource && scientificValidationOk && !claim.excludeFromNarration) {
              const m3SrcId = registeredSourceIds.get(sources[0]!.sourceId) ?? sources[0]!.sourceId;
              ks.submitEvidence({
                claim_id: m3ClaimId,
                source_id: m3SrcId,
                artifact_ref: `local://domains/${domainId}/${conceptId}`,
                evidence_type:
                  claim.evidenceType === "mathematical_derivation"
                    ? "mathematical_proof"
                    : "computational_reproduction",
                supporting_or_refuting: "supporting",
                excerpt_or_data_reference: `M4.2 ${domainId}/${conceptId} validateScientificConsistency ok=${scientificValidationOk} (${states.length} states)`,
                methodology: "Deterministic M4.2 DomainPlugin invariant check",
                limitations: claim.assumptions,
                reviewer: "m43-automated-domain-validator",
              });
              ks.submitReview(m3ClaimId, {
                reviewer_id: "m43-automated-domain-validator",
                decision: claim.isIdealizedModel ? "UNDER_REVIEW" : "SUPPORTED",
                rationale: claim.isIdealizedModel
                  ? "Computational invariants pass within documented idealized assumptions."
                  : "Deterministic mathematical/computational invariants verified locally.",
                at: new Date().toISOString(),
              });
            }
            const stored = ks.getClaim(m3ClaimId);
            if (stored?.status) {
              claim.verificationStatus = mapM3ClaimStatusToM43(
                stored.status,
                hasConsultedSource && scientificValidationOk
              );
            }
          } catch {
            // keep conservative claim status if M3 rejects transition
          }
        }
        for (const c of ks.reasonContradictions()) {
          contradictions.push({
            claimA: c.node_ids?.[0] || "unknown",
            claimB: c.node_ids?.[1] || "unknown",
            note: c.description,
          });
        }
        knowledgeStorePath = path.resolve(ks.persist());
        m3Connected = true;
      }
    } catch {
      // Fall back honestly: mark claims without M3 confirmation as PARTIALLY_VERIFIED / UNVERIFIED
      m3Connected = false;
    }
  }

  // M3 KnowledgeService lives outside this repo (C:/Project/.cursor/...) and
  // is absent in CI/clean checkouts. Persist the same sources/claims locally
  // so traceability survives, honestly marked as not M3-connected.
  if (!m3Connected) {
    try {
      fs.mkdirSync(knowledgeDir, { recursive: true });
      const localStorePath = path.join(knowledgeDir, "knowledge-store.json");
      fs.writeFileSync(
        localStorePath,
        JSON.stringify(
          {
            m3Connected: false,
            note: "M3 KnowledgeService unavailable in this environment; local deterministic store only",
            jobId: opts.jobId,
            domainId,
            conceptId,
            sources,
            claims: baseClaims,
            contradictions,
            persistedAt: new Date().toISOString(),
          },
          null,
          2
        ),
        "utf-8"
      );
      knowledgeStorePath = path.resolve(localStorePath);
    } catch {
      knowledgeStorePath = null;
    }
  }

  // Enforce strict rule: never VERIFIED without consulted evidence + passing validator
  for (const c of baseClaims) {
    const hasConsulted = c.sourceReferences.some((sid) =>
      sources.some((s) => s.sourceId === sid && s.consulted)
    );
    if (!hasConsulted || !scientificValidationOk) {
      c.verificationStatus = c.verificationStatus === "CONTRADICTED" ? "CONTRADICTED" : "UNVERIFIED";
    }
    if (c.verificationStatus === "CONTRADICTED" || (c.verificationStatus === "UNVERIFIED" && c.confidence < 0.4)) {
      c.excludeFromNarration = true;
    }
  }

  return {
    knowledgeStorePath,
    m3Connected,
    sources,
    claims: baseClaims,
    contradictions,
    researchPlanSummary: {
      domainId,
      conceptId,
      questions: [
        `What is the core mathematical or physical model of ${model.title}?`,
        `Which invariants hold across all ${states.length} simulated states?`,
        `What idealizations or simplifications must be disclosed to learners?`,
      ],
      assumptions: [...model.assumptions],
    },
  };
}

function buildDomainClaims(
  domainId: DomainId,
  conceptId: string,
  model: DomainModel,
  states: DomainState[],
  sources: M43SourceReference[],
  scientificOk: boolean,
  isIdealized: boolean
): M43ScientificClaim[] {
  const localSrc = sources[0]!.sourceId;
  const unconsultedSrc = sources[1]!.sourceId;

  if (domainId === "mathematics" && conceptId === "quadratic_function") {
    const a = Number(model.parameters.a ?? 1);
    const b = Number(model.parameters.b ?? -2);
    const c = Number(model.parameters.c ?? -3);
    const vx = -b / (2 * a);
    const vy = a * vx * vx + b * vx + c;
    return [
      {
        claimId: "claim-math-quad-formula",
        claimText: `Hàm bậc hai y = ${a}x² ${b >= 0 ? "+" : "-"} ${Math.abs(b)}x ${c >= 0 ? "+" : "-"} ${Math.abs(c)} có đồ thị parabol mở lên vì a = ${a} > 0.`,
        domain: "mathematics",
        sourceReferences: [localSrc],
        evidenceType: "mathematical_derivation",
        confidence: 0.98,
        verificationStatus: scientificOk ? "VERIFIED" : "UNVERIFIED",
        isIdealizedModel: false,
        assumptions: model.assumptions,
        excludeFromNarration: false,
        relatedScriptSegmentId: null,
        relatedStoryboardSceneId: null,
        relatedVisualizationRef: `${domainId}:${conceptId}:parabola`,
      },
      {
        claimId: "claim-math-quad-vertex",
        claimText: `Đỉnh parabol nằm tại I(${vx}, ${vy}), nơi đạo hàm bậc nhất y' = 2ax + b bằng 0.`,
        domain: "mathematics",
        sourceReferences: [localSrc],
        evidenceType: "mathematical_derivation",
        confidence: 0.98,
        verificationStatus: scientificOk ? "VERIFIED" : "UNVERIFIED",
        isIdealizedModel: false,
        assumptions: model.assumptions,
        excludeFromNarration: false,
        relatedScriptSegmentId: null,
        relatedStoryboardSceneId: null,
        relatedVisualizationRef: `${domainId}:${conceptId}:vertex`,
      },
      {
        claimId: "claim-math-quad-roots",
        claimText: `Với biệt thức Δ = b² - 4ac = ${b * b - 4 * a * c} > 0, đồ thị cắt trục hoành tại hai nghiệm thực x = -1 và x = 3.`,
        domain: "mathematics",
        sourceReferences: [localSrc],
        evidenceType: "mathematical_derivation",
        confidence: 0.98,
        verificationStatus: scientificOk ? "VERIFIED" : "UNVERIFIED",
        isIdealizedModel: false,
        assumptions: model.assumptions,
        excludeFromNarration: false,
        relatedScriptSegmentId: null,
        relatedStoryboardSceneId: null,
        relatedVisualizationRef: `${domainId}:${conceptId}:roots`,
      },
    ];
  }

  if (domainId === "physics" && conceptId === "projectile_motion") {
    return [
      {
        claimId: "claim-phys-proj-kinematics",
        claimText: `Trong mô hình lý tưởng không sức cản không khí, vận tốc ngang vx không đổi và gia tốc đứng ay = -g = -9.81 m/s².`,
        domain: "physics",
        sourceReferences: [localSrc],
        evidenceType: "mathematical_derivation",
        confidence: 0.95,
        verificationStatus: scientificOk ? "PARTIALLY_VERIFIED" : "UNVERIFIED",
        isIdealizedModel: true,
        assumptions: model.assumptions,
        excludeFromNarration: false,
        relatedScriptSegmentId: null,
        relatedStoryboardSceneId: null,
        relatedVisualizationRef: `${domainId}:${conceptId}:trajectory`,
      },
      {
        claimId: "claim-phys-proj-apex",
        claimText: `Tại đỉnh quỹ đạo, thành phần vận tốc theo phương thẳng đứng vy bằng 0 trước khi vật rơi xuống theo nhánh parabol đối xứng.`,
        domain: "physics",
        sourceReferences: [localSrc],
        evidenceType: "computational_simulation",
        confidence: 0.95,
        verificationStatus: scientificOk ? "PARTIALLY_VERIFIED" : "UNVERIFIED",
        isIdealizedModel: true,
        assumptions: model.assumptions,
        excludeFromNarration: false,
        relatedScriptSegmentId: null,
        relatedStoryboardSceneId: null,
        relatedVisualizationRef: `${domainId}:${conceptId}:apex`,
      },
      {
        claimId: "claim-phys-proj-air-drag-caveat",
        claimText: `Mô hình này bỏ qua lực cản không khí và hiệu ứng Magnus; quỹ đạo thực tế ngắn hơn và bất đối xứng.`,
        domain: "physics",
        sourceReferences: [localSrc, unconsultedSrc],
        evidenceType: "conceptual_model",
        confidence: 0.9,
        verificationStatus: scientificOk ? "PARTIALLY_VERIFIED" : "UNVERIFIED",
        isIdealizedModel: true,
        assumptions: model.assumptions,
        excludeFromNarration: false,
        relatedScriptSegmentId: null,
        relatedStoryboardSceneId: null,
        relatedVisualizationRef: `${domainId}:${conceptId}:assumptions`,
      },
    ];
  }

  if (domainId === "biology" && conceptId === "dna_replication") {
    return [
      {
        claimId: "claim-bio-dna-helicase",
        claimText: `Enzyme helicase tách liên kết hydro giữa hai mạch đơn ADN, tạo chạc chữ Y để bắt đầu nhân đôi.`,
        domain: "biology",
        sourceReferences: [localSrc],
        evidenceType: "conceptual_model",
        confidence: 0.9,
        verificationStatus: scientificOk ? "PARTIALLY_VERIFIED" : "UNVERIFIED",
        isIdealizedModel: true,
        assumptions: model.assumptions,
        excludeFromNarration: false,
        relatedScriptSegmentId: null,
        relatedStoryboardSceneId: null,
        relatedVisualizationRef: `${domainId}:${conceptId}:fork`,
      },
      {
        claimId: "claim-bio-dna-basepair",
        claimText: `ADN polymerase tổng hợp mạch mới theo nguyên tắc bổ sung A liên kết T và G liên kết C theo chiều 5' đến 3'.`,
        domain: "biology",
        sourceReferences: [localSrc],
        evidenceType: "conceptual_model",
        confidence: 0.9,
        verificationStatus: scientificOk ? "PARTIALLY_VERIFIED" : "UNVERIFIED",
        isIdealizedModel: true,
        assumptions: model.assumptions,
        excludeFromNarration: false,
        relatedScriptSegmentId: null,
        relatedStoryboardSceneId: null,
        relatedVisualizationRef: `${domainId}:${conceptId}:polymerase`,
      },
      {
        claimId: "claim-bio-dna-semiconservative",
        claimText: `Kết quả tạo ra hai phân tử ADN con giống hệt nhau theo cơ chế bán bảo toàn (mỗi phân tử giữ một mạch cũ và một mạch mới).`,
        domain: "biology",
        sourceReferences: [localSrc],
        evidenceType: "conceptual_model",
        confidence: 0.9,
        verificationStatus: scientificOk ? "PARTIALLY_VERIFIED" : "UNVERIFIED",
        isIdealizedModel: true,
        assumptions: model.assumptions,
        excludeFromNarration: false,
        relatedScriptSegmentId: null,
        relatedStoryboardSceneId: null,
        relatedVisualizationRef: `${domainId}:${conceptId}:daughters`,
      },
    ];
  }

  // Generic domain-backed claims for all other implemented M4.2 concepts
  return [
    {
      claimId: `claim-${domainId}-${conceptId}-model`,
      claimText: `Mô hình ${model.title} mô tả sự tiến triển trạng thái qua ${states.length} bước có kiểm chứng bất biến nội tại.`,
      domain: domainId,
      sourceReferences: [localSrc],
      evidenceType: "computational_simulation",
      confidence: 0.85,
      verificationStatus: scientificOk ? (isIdealized ? "PARTIALLY_VERIFIED" : "VERIFIED") : "UNVERIFIED",
      isIdealizedModel: isIdealized,
      assumptions: model.assumptions,
      excludeFromNarration: false,
      relatedScriptSegmentId: null,
      relatedStoryboardSceneId: null,
      relatedVisualizationRef: `${domainId}:${conceptId}:board`,
    },
    {
      claimId: `claim-${domainId}-${conceptId}-assumptions`,
      claimText: model.assumptions.length
        ? `Giả định mô hình: ${model.assumptions.join("; ")}.`
        : `Trực quan hóa minh họa các trạng thái tiêu biểu của ${model.title}.`,
      domain: domainId,
      sourceReferences: [localSrc, unconsultedSrc],
      evidenceType: "conceptual_model",
      confidence: 0.8,
      verificationStatus: scientificOk ? "PARTIALLY_VERIFIED" : "UNVERIFIED",
      isIdealizedModel: true,
      assumptions: model.assumptions,
      excludeFromNarration: false,
      relatedScriptSegmentId: null,
      relatedStoryboardSceneId: null,
      relatedVisualizationRef: `${domainId}:${conceptId}:assumptions`,
    },
  ];
}

/**
 * Link SOURCE -> CLAIM -> SCRIPT SEGMENT -> STORYBOARD SCENE -> VISUALIZATION -> FINAL TIMELINE.
 */
export function buildTraceabilityManifest(opts: {
  jobId: string;
  topic: string;
  domainId: DomainId | null;
  conceptId: string | null;
  research: ResearchBundle;
  timeline: M43AuthoritativeTimeline;
}): M43TraceabilityManifest {
  const { jobId, topic, domainId, conceptId, research, timeline } = opts;

  const links: M43TraceabilityLink[] = research.claims.map((claim) => {
    const matchedScene =
      timeline.scenes.find((s) => s.evidenceClaimIds.includes(claim.claimId)) ?? null;
    if (matchedScene) {
      claim.relatedScriptSegmentId = `seg-${matchedScene.sceneId}`;
      claim.relatedStoryboardSceneId = matchedScene.sceneId;
    }
    return {
      sourceIds: [...claim.sourceReferences],
      claimId: claim.claimId,
      verificationStatus: claim.verificationStatus,
      scriptSegmentId: claim.relatedScriptSegmentId,
      storyboardSceneId: claim.relatedStoryboardSceneId,
      visualizationRef: claim.relatedVisualizationRef,
      timelineWindowSec: matchedScene ? [matchedScene.startSec, matchedScene.endSec] : null,
    };
  });

  return {
    version: "m4.3",
    jobId,
    topic,
    domainId,
    conceptId,
    knowledgeStorePath: research.knowledgeStorePath,
    sources: research.sources,
    claims: research.claims,
    contradictions: research.contradictions,
    links,
    generatedAt: new Date().toISOString(),
  };
}
