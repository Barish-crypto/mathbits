/**
 * M8.11 — Canonical 9-Agent Pipeline Integration
 *
 * Connects all 9 canonical BaseAgent subclasses from `src/agents/agentRegistry.ts`
 * into the M8.11 Autonomous Creator lifecycle so every agent actively executes
 * at its matching stage, passes structured state downstream, and produces
 * auditable logical consistency receipts.
 */
import { AGENT_CATALOG } from "../agents/agentRegistry.js";
import { RECURSIVE_INTELLIGENCE_GENERATION } from "../agents/selfImproveRails.js";
import { isValidTopologicalPlan, isViralContentFormat, ManagerAgent, type ManagerJobPlan } from "../agents/manager.js";
import { TrendHunterAgent } from "../agents/trendHunter.js";
import { ResearchAgent } from "../agents/research.js";
import { ScriptwriterAgent } from "../agents/scriptwriter.js";
import type {
  NarrationClaimInput,
  NarrationMetrics,
  NarrationSegment,
} from "./narrationScript.js";
export type { NarrationClaimInput, NarrationMetrics, NarrationSegment };
import { StoryboardAgent } from "../agents/storyboard.js";
import { VisualGeneratorAgent } from "../agents/visualGenerator.js";
import { VideoGeneratorAgent, type RenderReceipt } from "../agents/videoGenerator.js";
import { buildViralFormatQaChecks, QAInspectorAgent } from "../agents/qaInspector.js";
import { GrowthOptimizerAgent } from "../agents/growthOptimizer.js";
import { auditVietnameseSubtitleCues } from "../m89/videoLocalization.js";
import type {
  AgentContext,
  AgentResult,
  Metadata,
  QualityCheckResult,
  ResearchClaim,
  Script,
  Storyboard,
  TrendItem,
  VideoClip,
  VisualAsset,
} from "../agents/types.js";
import type { M811GrokVisionQaResult } from "./grokVisionQa.js";
import type { M811JobState } from "./types.js";
import { loadLessons, promptPatchesFromLessons, recordAndPatch, type SelfImproveReport } from "../agents/selfImprove.js";
import { railsFor, type CreateSuiteAgentName } from "../agents/selfImproveRails.js";
import {
  CONTENT_VISUAL_FORCE_MARKER,
  CREATE_BASELINE_MARKER,
  mergeContentVisualForceRails,
} from "../agents/contentVisualForce.js";
import { evaluateContentVisualQualityGates } from "./m811Complexity.js";
import { findCuratedStemSpec, type CuratedContentFormat } from "../m87/curatedStemRegistry.js";
import { resolveVisualAtomsEnabled } from "../m89/viralMotionBridge.js";
import { loadLearnedRules } from "./dynamicQaLearner.js";
import { resolveM811AudioMode } from "./topicAndResearch.js";
import {
  adaptResearchClaims,
  isNonCitationSource,
  type RankedTrendCandidate,
  type ResearchGateResult,
  type TrendCandidateInput,
} from "./trendResearchGate.js";
import { runScientificFactCheck, type StatPillInput, type UnifiedVerificationIssue } from "./unifiedContentVerifier.js";

export interface ContentFormatPromptGuidance {
  contentFormat: CuratedContentFormat;
  hookHint?: string;
  storyboardHint?: string;
  patches: string[];
}

/**
 * Build format-specific hook/storyboard guidance so creative agents follow viral short-form
 * structures (e.g. `myth_vs_fact` with a <=2s misconception hook) while staying scientifically accurate.
 */
export function buildContentFormatPromptGuidance(
  topic: string,
  role: "ScriptwriterAgent" | "StoryboardAgent" | "GrowthOptimizerAgent",
  formatOverride?: CuratedContentFormat
): ContentFormatPromptGuidance {
  const curated = findCuratedStemSpec(topic);
  const contentFormat: CuratedContentFormat = formatOverride ?? curated?.contentFormat ?? "explainer";
  if (contentFormat === "myth_vs_fact") {
    const sampleHook = curated?.hookNarration ?? "Lầm tưởng phổ biến? SAI!";
    if (role === "GrowthOptimizerAgent") {
      return {
        contentFormat,
        patches: [
          `[format:myth_vs_fact] TikTok title opens with myth bust; include #LamTuongVsSuThat / #STEMViral.`,
        ],
      };
    }
    if (role === "ScriptwriterAgent") {
      return {
        contentFormat,
        hookHint: `Myth-vs-Fact <=2s hook (<=6-10 words, e.g. "${sampleHook}") -> immediate verified counter-fact -> mechanism -> everyday payoff.`,
        patches: [
          `[format:myth_vs_fact] Open in <=2.0s with a crisp misconception challenge ("Myth? SAI!"), then immediately state the verified quantitative truth and governing formula.`,
          `[format:vi_hygiene] Never use ASCII '~' before numbers (use '≈' or 'khoảng') and keep all on-screen labels localized in Vietnamese.`,
        ],
      };
    }
    return {
      contentFormat,
      storyboardHint:
        "15 scenes x ~6s (90s): Scene 1 = Myth + immediate 2s counter-fact hook; Scene 2 = Visual mechanism & governing equation; Scene 3 = Everyday analogy & surprising payoff.",
      patches: [
        `[format:myth_vs_fact] Structure 15 short scenes in 90s: S1 Myth & 2s Refutation -> S2 Scientific Proof & Formula -> S3 Everyday Payoff.`,
      ],
    };
  }
  if (contentFormat === "quiz_reveal") {
    const sampleHook = curated?.hookNarration ?? "Bạn đoán đúng trong 2 giây?";
    if (role === "GrowthOptimizerAgent") {
      return {
        contentFormat,
        patches: [
          `[format:quiz_reveal] TikTok title as 2s quiz + reveal; include #ThuThach2Giay / #STEMViral.`,
        ],
      };
    }
    if (role === "ScriptwriterAgent") {
      return {
        contentFormat,
        hookHint: `Quiz-Reveal <=2s hook (<=6-10 words, e.g. "${sampleHook}") -> pause tension -> surprising verified reveal & equation -> comment-driving takeaway.`,
        patches: [
          `[format:quiz_reveal] Open in <=2.0s with a rapid A/B or numeric bet question, reveal the verified counterintuitive answer with governing math/physics in Scene 2, and end with a memorable takeaway.`,
          `[format:vi_hygiene] Never use ASCII '~' before numbers (use '≈' or 'khoảng') and keep all on-screen labels localized in Vietnamese.`,
        ],
      };
    }
    return {
      contentFormat,
      storyboardHint:
        "15 scenes x ~6s (90s): Scene 1 = 2s Quiz Bet + tension; Scene 2 = Surprising Reveal & governing formula; Scene 3 = Real-world generalization & comment prompt.",
      patches: [
        `[format:quiz_reveal] Structure 15 short scenes in 90s: S1 2s Quiz Challenge -> S2 Reveal & Formula -> S3 Real-World Takeaway.`,
      ],
    };
  }
  if (contentFormat === "surprising_number") {
    const sampleHook = curated?.hookNarration ?? "Con số này sẽ làm bạn giật mình!";
    if (role === "GrowthOptimizerAgent") {
      return {
        contentFormat,
        patches: [
          `[format:surprising_number] TikTok title leads with the shocking quantitative hook; include #MotConSo / #STEMShock / #STEMViral.`,
        ],
      };
    }
    if (role === "ScriptwriterAgent") {
      return {
        contentFormat,
        hookHint: `Surprising-Number <=2s hook (<=6-10 words, e.g. "${sampleHook}") -> state the verified magnitude immediately -> mechanism/formula -> everyday scale payoff.`,
        patches: [
          `[format:surprising_number] Open in <=2.0s with one counterintuitive magnitude, prove it with governing equation/units, then land an everyday-scale payoff.`,
          `[format:vi_hygiene] Never use ASCII '~' before numbers (use '≈' or 'khoảng') and keep SI units explicit.`,
        ],
      };
    }
    return {
      contentFormat,
      storyboardHint:
        "15 scenes x ~6s (90s): Scene 1 = Shocking number hero; Scene 2 = Mechanism & equation; Scene 3 = Everyday scale payoff.",
      patches: [
        `[format:surprising_number] Structure 15 short scenes in 90s: S1 Number Hook -> S2 Mechanism & Formula -> S3 Everyday Payoff.`,
      ],
    };
  }
  return { contentFormat, patches: [] };
}

/**
 * Build sticky patches for ANY CREATE-suite agent:
 * CONTENT_VISUAL_FORCE rails (durable) + selfImproveRails + lessons + learned rules.
 * Ephemeral JSON alone is not enough — force rails always win.
 */
export function loadPriorLessonPatches(
  agentClassName: CreateSuiteAgentName | string,
  storePath?: string,
  learnedRulesPath?: string
): string[] {
  const lessons = loadLessons(storePath);
  const base = promptPatchesFromLessons(lessons, agentClassName);
  const subtitle = lessons
    .filter((l) => l.category === "subtitle")
    .slice(-3)
    .map((l) => `[lesson:subtitle] ${l.fixHint}`);

  const learnedPatches: string[] = [];
  const learned = loadLearnedRules(learnedRulesPath);
  if (learned.viCompoundPairs.length > 0) {
    const sample = learned.viCompoundPairs.slice(-8).join(", ");
    learnedPatches.push(
      `[learned:vi_compounds] Keep these Vietnamese compound words intact on the same subtitle cue: ${sample}`
    );
  }
  const labelEntries = Object.entries(learned.labelTranslations);
  if (labelEntries.length > 0) {
    const sample = labelEntries
      .slice(-8)
      .map(([en, vi]) => `${en} -> ${vi}`)
      .join("; ");
    learnedPatches.push(
      `[learned:label_translations] Localize English on-screen labels into Vietnamese: ${sample}`
    );
  }

  if (learned.formatLearning) {
    const w = learned.formatLearning.weights;
    learnedPatches.push(
      `[learned:format_weights] TikTok metrics favour format weights A=${w.A} B=${w.B} C=${w.C}` +
        (learned.formatLearning.winner
          ? ` (winner ${learned.formatLearning.winner})`
          : "") +
        `; keep hook/payoff discipline of the favoured format.`
    );
  }

  const stickyRails = railsFor(agentClassName);
  return mergeContentVisualForceRails(
    agentClassName,
    [...stickyRails, ...base, ...subtitle, ...learnedPatches],
    12
  );
}

/** Compact craft line for agents that take a single promptHints string. */
export function suiteCraftHint(agentClassName: CreateSuiteAgentName | string): string {
  const rails = loadPriorLessonPatches(agentClassName).filter(
    (r) =>
      r.includes(CONTENT_VISUAL_FORCE_MARKER) || r.includes(CREATE_BASELINE_MARKER)
  );
  return rails.slice(0, 3).join(" | ").slice(0, 420);
}


export interface M811AgentExecutionRecord {
  agentId: string;
  className: string;
  stage: string;
  m811Stage: M811JobState;
  role: string;
  success: boolean;
  durationMs: number;
  retries: number;
  outputSummary: string;
  error?: string;
  /** True when the agent fell back to curated/template/mock instead of live output. */
  fallbackUsed?: boolean;
  /** Quality-gate failures the agent reported (previously dropped). */
  gateFailReasons?: string[];
  /** Log lines the agent emitted (previously swallowed by a noop logger). */
  logLines?: string[];
}

export interface M811AgentLogicCheck {
  checkId: string;
  passed: boolean;
  details: string;
}

export interface M811AgentLogicAudit {
  passed: boolean;
  passedCount: number;
  totalChecks: number;
  checks: M811AgentLogicCheck[];
}

export interface M811AgentExecutionSummary {
  totalCatalogAgents: number;
  executedCount: number;
  succeededCount: number;
  allCatalogAgentsExecuted: boolean;
  workflowId: string;
  records: M811AgentExecutionRecord[];
  scriptPreview?: {
    hook: string;
    body: string;
    cta: string;
    language: string;
  };
  /** Lời thoại thật theo cảnh từ claims (issue #5), không chỉ preview. */
  narrationSegments?: NarrationSegment[];
  narrationMetrics?: NarrationMetrics;
  storyboardSceneCount?: number;
  growthMetadata?: Metadata;
  /** JobPlan Manager lập và pipeline đã tiêu thụ (scene budget/retry). */
  managerJobPlan?: ManagerJobPlan;
  /** Biên nhận ffprobe của MP4 cuối + lệch kỳ vọng (nếu có). */
  renderReceipt?: RenderReceipt;
  logicAudit: M811AgentLogicAudit;
}

const VALID_HASHTAG_RE = /^#[\p{L}\p{N}_]{2,28}$/u;

const TRAILING_TAG_STOPWORDS = new Set([
  "and",
  "or",
  "of",
  "in",
  "to",
  "into",
  "for",
  "the",
  "a",
  "an",
  "on",
  "with",
  "by",
  "from",
  "và",
  "của",
  "cho",
  "trong",
  "với",
  "từ",
  "về",
  "tại",
]);

/** Build a clean word-boundary hashtag from a topic (never mid-word truncated like #ElectrolysisSplittingWat). */
export function buildCleanWordBoundaryTopicTag(topic: string, maxLen = 24): string {
  const words = String(topic || "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  if (words.length === 0) return "#MathBits";

  const kept: string[] = [];
  let len = 0;
  for (const w of words) {
    if (len + w.length > maxLen) break;
    kept.push(w);
    len += w.length;
  }
  while (kept.length > 1 && TRAILING_TAG_STOPWORDS.has(kept[kept.length - 1]!.toLowerCase())) {
    kept.pop();
  }
  if (kept.length === 0) {
    return `#${words[0]!.slice(0, maxLen)}`;
  }
  const slug = kept.join("");
  return slug.length >= 2 ? `#${slug}` : "#MathBits";
}

/** Ensure growth hashtags are clean word-boundary tags and replace any mid-word truncated topic slug. */
export function cleanGrowthHashtags(rawTags: string[], topic: string): string[] {
  const words = String(topic || "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const fullConcatLower = words.join("").toLowerCase();
  const validWordBoundaryPrefixes = new Set<string>();
  let acc = "";
  for (const w of words) {
    acc += w.toLowerCase();
    validWordBoundaryPrefixes.add(acc);
  }
  const cleanTopicTag = buildCleanWordBoundaryTopicTag(topic, 24);

  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of rawTags) {
    const stripped = String(raw || "")
      .replace(/^#+/, "")
      .replace(/[^\p{L}\p{N}_]+/gu, "");
    if (stripped.length < 2) continue;

    const lower = stripped.toLowerCase();
    const isMidWordTopicCut =
      fullConcatLower.length > 0 &&
      stripped.length < fullConcatLower.length &&
      fullConcatLower.startsWith(lower) &&
      !validWordBoundaryPrefixes.has(lower);

    const candidate = isMidWordTopicCut
      ? cleanTopicTag
      : stripped.length <= 28
        ? `#${stripped}`
        : buildCleanWordBoundaryTopicTag(stripped, 24);

    if (!VALID_HASHTAG_RE.test(candidate)) continue;
    const key = candidate.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(candidate);
  }
  return out;
}

export class M811AgentSession {
  private readonly ctx: AgentContext;
  private readonly records: M811AgentExecutionRecord[] = [];
  private readonly warnings: string[];
  private readonly lessonStorePath?: string;
  private lessonReport: SelfImproveReport | null = null;
  private logBuffer: string[] = [];
  private workflowId: string;

  private readonly manager = new ManagerAgent();
  private readonly trendHunter = new TrendHunterAgent();
  private readonly research = new ResearchAgent();
  private readonly scriptwriter = new ScriptwriterAgent();
  private readonly storyboard = new StoryboardAgent();
  private readonly visualGenerator = new VisualGeneratorAgent();
  private readonly videoGenerator = new VideoGeneratorAgent();
  private readonly qaInspector = new QAInspectorAgent();
  private readonly growthOptimizer = new GrowthOptimizerAgent();

  private topic = "";
  private durationTargetSec = 90;
  private managerPlan: string[] = [];
  private managerSceneBudget: number | undefined;
  private managerJobPlan: ManagerJobPlan | undefined;
  private renderReceipt: RenderReceipt | undefined;

  /** JobPlan để pipeline tiêu thụ thật (scene budget khi user không ép). */
  getManagerJobPlan(): ManagerJobPlan | undefined {
    return this.managerJobPlan;
  }

  getRenderReceipt(): RenderReceipt | undefined {
    return this.renderReceipt;
  }
  private lastTrends: TrendItem[] = [];
  private lastRankedCandidates: RankedTrendCandidate[] = [];
  private lastResearchGate: ResearchGateResult | null = null;
  private lastResearchClaims: ResearchClaim[] = [];
  private lastScript: Script | null = null;
  private lastNarrationSegments: NarrationSegment[] | null = null;
  private lastNarrationMetrics: NarrationMetrics | null = null;
  private lastStoryboard: Storyboard | null = null;
  private lastVisualAssets: VisualAsset[] = [];
  private lastGrowthMetadata: Metadata | undefined;
  private lastScientificIssues: UnifiedVerificationIssue[] = [];

  constructor(params: { jobId: string; userId: string; warnings: string[]; lessonStorePath?: string }) {
    this.workflowId = `wf-m811-${params.jobId}`;
    this.warnings = params.warnings;
    this.lessonStorePath = params.lessonStorePath;
    this.ctx = {
      jobId: params.jobId,
      workflowId: this.workflowId,
      userId: params.userId,
      budgetCents: 0,
      spentCents: 0,
      logger: (level: string, msg: string) => {
        this.logBuffer.push(`${level}: ${msg}`);
        if (this.logBuffer.length > 50) this.logBuffer.shift();
      },
    };
  }

  private recordResult<T>(
    agentId: string,
    m811Stage: M811JobState,
    res: AgentResult<T>,
    summarize: (data: T) => string
  ): T | undefined {
    const entry = AGENT_CATALOG.find((a) => a.id === agentId);
    const className = entry?.className ?? agentId;
    const stage = entry?.stage ?? agentId;
    const role = entry?.role ?? "unknown";

    const logLines = this.logBuffer.splice(0);
    const dataRecord = (res.data ?? {}) as Record<string, unknown>;
    const gateFailReasons = Array.isArray(dataRecord.gateFailReasons)
      ? (dataRecord.gateFailReasons as string[])
      : undefined;
    const summary =
      res.success && res.data !== undefined ? summarize(res.data) : "failed";
    const fallbackUsed =
      logLines.some((l) => /fallback/i.test(l)) ||
      (gateFailReasons !== undefined && gateFailReasons.length > 0) ||
      /vp:\/\/|mock:\/\/|curated|template/i.test(summary) ||
      JSON.stringify(res.data ?? {}).includes("vp://");
    this.records.push({
      agentId,
      className,
      stage,
      m811Stage,
      role,
      success: res.success,
      durationMs: res.durationMs,
      retries: res.retries,
      outputSummary: summary,
      error: res.success ? undefined : res.error,
      fallbackUsed,
      gateFailReasons,
      logLines: logLines.length ? logLines : undefined,
    });

    if (!res.success && res.error) {
      this.warnings.push(`${className} warning (${m811Stage}): ${res.error}`);
    }
    return res.success ? res.data : undefined;
  }

  async runManager(params: { topic: string; language: string; durationTargetSec?: number }): Promise<void> {
    this.topic = params.topic;
    this.durationTargetSec = params.durationTargetSec ?? 90;
    const contentFormat = findCuratedStemSpec(params.topic)?.contentFormat;
    const res = await this.manager.execute(
      {
        jobId: this.ctx.jobId,
        userId: this.ctx.userId,
        topic: params.topic,
        mode: "m811_autonomous",
        language: params.language,
        durationTargetSec: this.durationTargetSec,
        contentFormat,
        craftHint: suiteCraftHint("ManagerAgent"),
      },
      this.ctx
    );
    const data = this.recordResult("manager", "SELECTING_TOPIC", res, (d) => {
      this.workflowId = d.workflowId || this.workflowId;
      this.ctx.workflowId = this.workflowId;
      return `workflowId=${this.workflowId}, stages=${d.plan.length}, sceneBudget=${d.sceneBudget ?? "auto"}`;
    });
    if (data) {
      if (data.workflowId) {
        this.workflowId = data.workflowId;
        this.ctx.workflowId = data.workflowId;
      }
      this.managerPlan = data.plan;
      this.managerSceneBudget = data.sceneBudget;
      this.managerJobPlan = data.jobPlan;
      if (typeof data.durationTargetSec === "number") {
        this.durationTargetSec = data.durationTargetSec;
      }
    }
  }

  async runTrendHunter(params: {
    topic: string;
    language: string;
    preferViralFormats?: boolean;
    /** Issue #4: pool + producedTopics để xếp hạng TRƯỚC selection. */
    candidatePool?: TrendCandidateInput[];
    producedTopics?: Array<{ topic: string; normalizedTopic?: string; domain?: string }>;
  }): Promise<RankedTrendCandidate[]> {
    const contentFormat = findCuratedStemSpec(params.topic)?.contentFormat;
    const res = await this.trendHunter.execute(
      {
        topic: params.topic,
        language: params.language,
        candidatePool: params.candidatePool,
        producedTopics: params.producedTopics,
        contentFormat,
        preferViralFormats:
          params.preferViralFormats === true ||
          isViralContentFormat(contentFormat) ||
          process.env.M811_PREFER_VIRAL === "1",
        craftHint: suiteCraftHint("TrendHunterAgent"),
      },
      this.ctx
    );
    const data = this.recordResult("trend_hunter", "SELECTING_TOPIC", res, (d) => {
      const top = d.rankedCandidates?.[0];
      return top
        ? `rankedCandidates=${d.rankedCandidates.length}, top="${top.topic.slice(0, 60)}" source=${top.source} score=${top.score}`
        : `trends=${d.trends.length}`;
    });
    if (data?.trends) this.lastTrends = data.trends;
    this.lastRankedCandidates = data?.rankedCandidates ?? [];
    return this.lastRankedCandidates;
  }

  async runResearch(params: { topic: string; language: string }): Promise<{
    claims: string[];
    summary: string;
    /** Issue #4: claim đã qua adapter gate, dùng TRƯỚC validateTopicBrief. */
    researchGate: ResearchGateResult;
  } | null> {
    const curatedFormat = findCuratedStemSpec(params.topic)?.contentFormat;
    const res = await this.research.execute(
      {
        topic: params.topic,
        language: params.language,
        contentFormat: curatedFormat,
        promptHints: { researchHint: suiteCraftHint("ResearchAgent") },
      },
      this.ctx
    );
    const data = this.recordResult("research", "RESEARCHING", res, (d) => {
      const verifiedCount = d.claims.filter((c) => c.verified).length;
      return `claims=${d.claims.length} (verified=${verifiedCount}), summaryChars=${d.summary.length}`;
    });
    if (!data) return null;
    this.lastResearchClaims = data.claims;
    const researchGate = adaptResearchClaims(
      data.claims.map((c, i) => ({
        claimId: `research_claim_${i + 1}`,
        text: c.claim,
        sources: c.sources,
        sourceUrl: c.sourceUrl ?? null,
        doi: c.doi ?? null,
        support: c.support,
        claimedVerified: c.verified,
      }))
    );
    this.lastResearchGate = researchGate;
    return {
      claims: researchGate.claims.filter((c) => c.verified).map((c) => c.text).filter(Boolean),
      summary: data.summary,
      researchGate,
    };
  }

  /** Record a QA-caught subtitle defect + its auto-repair as a self-improve lesson for later jobs. */
  recordSubtitleRepairLesson(params: { jobId: string; splitPairs: string[]; repairNotes: string[] }): SelfImproveReport {
    this.lessonReport = recordAndPatch({
      jobId: params.jobId,
      storePath: this.lessonStorePath,
      fails: [
        {
          checkType: "no_vietnamese_compound_split",
          details: `Split compounds detected: ${params.splitPairs.join(", ")}; auto-repaired ${params.repairNotes.length} boundary(ies)`,
          agent: "VideoGeneratorAgent",
        },
      ],
    });
    this.warnings.push(
      `Auto-repair lesson recorded (${params.splitPairs.length} compound split(s) fixed before render)`
    );
    return this.lessonReport;
  }

  async runScriptwriter(params: {
    topic: string;
    researchSummary: string;
    language: string;
    durationTargetSec?: number;
    /** TopicBrief.claims[] — có thì narration thật từ claim (issue #5). */
    claims?: NarrationClaimInput[];
    sceneCount?: number;
    framedSentences?: Array<{ text: string; claimIds: string[]; position: "open" | "close" }>;
  }): Promise<NarrationSegment[] | null> {
    const topAngle = this.lastTrends[0]?.topic;
    const groundedClaims = this.lastResearchClaims
      .filter((c) => c.verified)
      .slice(0, 3)
      .map((c) => c.claim)
      .join(" ");
    const combinedResearch = [params.researchSummary, groundedClaims, topAngle ? `Angle: ${topAngle}` : ""]
      .filter(Boolean)
      .join(" ")
      .slice(0, 4000);

    const formatGuidance = buildContentFormatPromptGuidance(params.topic, "ScriptwriterAgent");
    const lessonPatches = [
      ...formatGuidance.patches,
      ...loadPriorLessonPatches("ScriptwriterAgent", this.lessonStorePath),
    ].slice(0, 10);

    const res = await this.scriptwriter.execute(
      {
        topic: params.topic,
        research: combinedResearch,
        language: params.language,
        mode: "m811_autonomous",
        durationTargetSec: params.durationTargetSec ?? this.durationTargetSec,
        contentFormat: formatGuidance.contentFormat,
        promptHints: formatGuidance.hookHint ? { hookHint: formatGuidance.hookHint } : undefined,
        lessonPatches,
        claims: params.claims,
        sceneCount: params.sceneCount,
        framedSentences: params.framedSentences,
      },
      this.ctx
    );
    const data = this.recordResult("scriptwriter", "PLANNING", res, (d) => {
      this.lastScript = d.script;
      this.lastNarrationSegments = d.narrationSegments ?? null;
      this.lastNarrationMetrics = d.narrationMetrics ?? null;
      return d.narrationSegments
        ? `narrationSegments=${d.narrationSegments.length}, mapped=${d.narrationMetrics?.mappedSentenceCount}/${d.narrationMetrics?.sentenceCount}, pad=${d.narrationMetrics?.padSentenceCount}, est=${d.narrationMetrics?.estSec}s/${d.narrationMetrics?.targetSec}s`
        : `hookChars=${d.script.hook.length}, bodyChars=${d.script.body.length}`;
    });
    if (data?.script) this.lastScript = data.script;
    if (data?.narrationSegments) {
      this.lastNarrationSegments = data.narrationSegments;
      this.lastNarrationMetrics = data.narrationMetrics ?? null;
    }
    // SCRIPT_TOO_SHORT phải nổi lên caller (PLANNING fail rõ), không
    // nuốt thành warning rồi render lời pad/music_only lặng lẽ.
    if (!res.success && res.error && /SCRIPT_TOO_SHORT/.test(res.error)) {
      throw new Error(res.error);
    }
    return this.lastNarrationSegments;
  }

  async runStoryboard(params: {
    topic: string;
    language: string;
    durationTargetSec?: number;
    sceneCount?: number;
  }): Promise<void> {
    const scriptText = this.lastScript
      ? `${this.lastScript.hook} ${this.lastScript.body} ${this.lastScript.cta}`.trim()
      : params.topic;
    const formatGuidance = buildContentFormatPromptGuidance(params.topic, "StoryboardAgent");
    const lessonPatches = [
      ...formatGuidance.patches,
      ...loadPriorLessonPatches("StoryboardAgent", this.lessonStorePath),
    ].slice(0, 10);
    const res = await this.storyboard.execute(
      {
        script: scriptText,
        durationTarget: params.durationTargetSec ?? this.durationTargetSec,
        topic: params.topic,
        language: params.language,
        sceneCount: params.sceneCount ?? this.managerSceneBudget,
        contentFormat: formatGuidance.contentFormat,
        promptHints: formatGuidance.storyboardHint
          ? { storyboardHint: formatGuidance.storyboardHint }
          : undefined,
        lessonPatches,
      },
      this.ctx
    );
    const data = this.recordResult("storyboard", "PLANNING", res, (d) => {
      this.lastStoryboard = d.storyboard;
      return `scenes=${d.storyboard.scenes.length}, totalDurationSec=${d.storyboard.totalDurationSec}`;
    });
    if (data?.storyboard) this.lastStoryboard = data.storyboard;
  }

  async runVisualGenerator(params: {
    topic: string;
    language: string;
    sceneTitles: string[];
  }): Promise<void> {
    const scenes =
      this.lastStoryboard && this.lastStoryboard.scenes.length > 0
        ? this.lastStoryboard.scenes.map((s) => ({
            sceneNumber: s.sceneNumber,
            visualPrompt: s.visualPrompt,
          }))
        : (params.sceneTitles.length > 0 ? params.sceneTitles : [params.topic]).map((title, idx) => ({
            sceneNumber: idx + 1,
            visualPrompt: title,
          }));

    const liveAssets: VisualAsset[] = scenes.map((s) => ({
      sceneNumber: s.sceneNumber,
      url: `vp://m811/${this.ctx.jobId}/scene-${s.sceneNumber}`,
      prompt: s.visualPrompt,
    }));

    const contentFormat = findCuratedStemSpec(params.topic)?.contentFormat;
    const res = await this.visualGenerator.execute(
      {
        scenes,
        topic: params.topic,
        language: params.language,
        contentFormat,
        liveAssets,
        promptHints: { visualHint: suiteCraftHint("VisualGeneratorAgent") },
      },
      this.ctx
    );
    const data = this.recordResult("visual_generator", "GENERATING", res, (d) => {
      this.lastVisualAssets = d.assets;
      return `assets=${d.assets.length}`;
    });
    if (data?.assets) this.lastVisualAssets = data.assets;
  }

  async runVideoGenerator(params: {
    m811Stage: M811JobState;
    renderedMp4Path?: string;
    sceneCount: number;
    audioMode?: "voice_only" | "music_only" | "voice_and_music" | string;
  }): Promise<void> {
    const contentFormat = findCuratedStemSpec(this.topic)?.contentFormat;
    const viralScenes = isViralContentFormat(contentFormat) ? 3 : params.sceneCount;
    const assets =
      this.lastVisualAssets.length > 0
        ? this.lastVisualAssets.map((a) => ({ sceneNumber: a.sceneNumber, url: a.url }))
        : Array.from({ length: Math.max(1, viralScenes) }, (_, idx) => ({
            sceneNumber: idx + 1,
            url: `vp://m811/${this.ctx.jobId}/scene-${idx + 1}`,
          }));

    const liveClips: VideoClip[] | undefined = params.renderedMp4Path
      ? undefined
      : assets.map((a) => ({
          sceneNumber: a.sceneNumber,
          clipUrl: `vp://m811/${this.ctx.jobId}/clip-${a.sceneNumber}`,
          provider: "m810_m89_composer",
          jobId: this.ctx.jobId,
        }));

    const res = await this.videoGenerator.execute(
      {
        assets,
        liveClips,
        composedOutput: params.renderedMp4Path
          ? { path: params.renderedMp4Path, provider: "m89_ffmpeg", jobId: this.ctx.jobId }
          : undefined,
        topic: this.topic,
        contentFormat,
        durationTargetSec: this.durationTargetSec,
        audioMode:
          params.audioMode ||
          (isViralContentFormat(contentFormat) ? "voice_and_music" : undefined),
      },
      this.ctx
    );
    const vgData = this.recordResult("video_generator", params.m811Stage, res, (d) => {
      const profile = d.composeProfile
        ? `, viral=${d.composeProfile.contentFormat}/${d.composeProfile.audioMode}/${d.composeProfile.targetDurationSec}s`
        : "";
      const receipt = d.renderReceipt
        ? `, ffprobe=${d.renderReceipt.width ?? "?"}x${d.renderReceipt.height ?? "?"}@${d.renderReceipt.fps ?? "?"}fps/${d.renderReceipt.durationSec?.toFixed(1) ?? "?"}s/audio=${d.renderReceipt.hasAudioStream ? d.renderReceipt.audioCodec ?? "yes" : "none"}${d.renderReceipt.mismatches.length ? `, mismatches=[${d.renderReceipt.mismatches.join(";")}]` : ""}`
        : "";
      return `clips=${d.clips.length}, provider=${d.clips[0]?.provider ?? "unknown"}${profile}${receipt}`;
    });
    if (vgData?.renderReceipt) {
      this.renderReceipt = vgData.renderReceipt;
      for (const m of vgData.renderReceipt.mismatches) {
        this.warnings.push(`RENDER_RECEIPT_MISMATCH: ${m}`);
      }
    }
  }

  evaluateLogicAudit(includeGrowthCheck = true): M811AgentLogicAudit {
    const checks: M811AgentLogicCheck[] = [];

    // 1. Topological workflow plan integrity
    const planValid = this.managerPlan.length > 0 && isValidTopologicalPlan(this.managerPlan);
    checks.push({
      checkId: "workflow_plan_valid",
      passed: planValid,
      details: planValid
        ? `Topological plan valid (${this.managerPlan.length} stages)`
        : `Invalid or incomplete manager plan (${this.managerPlan.length} stages)`,
    });

    // 2. Trend angle ranking & confidence bounds
    const topTrend = this.lastTrends[0];
    const trendsValid =
      this.lastTrends.length > 0 &&
      Boolean(topTrend?.topic.trim()) &&
      this.lastTrends.every((t) => t.confidence > 0 && t.confidence <= 1) &&
      this.lastTrends.every((t, i, arr) => i === 0 || arr[i - 1].confidence >= t.confidence);
    checks.push({
      checkId: "trend_angles_ranked",
      passed: trendsValid,
      details: trendsValid
        ? `${this.lastTrends.length} ranked angles (top confidence=${topTrend.confidence})`
        : "Trend angles missing, out-of-bounds, or unsorted",
    });

    // 3. Research claims grounded & deduplicated
    const verifiedClaims = this.lastResearchClaims.filter((c) => c.verified);
    const uniqueClaimCount = new Set(this.lastResearchClaims.map((c) => c.claim.toLowerCase())).size;
    // Issue #4: grounded = không claim nào verified bằng nhãn nội bộ và
    // mọi claim có trạng thái verifiability rõ; verified=0 là trung thực
    // khi chưa có citation, không phải lỗi tự phong.
    const bannedVerified = verifiedClaims.filter((c) =>
      c.sources.every((src) => isNonCitationSource(src)) && !c.sourceUrl && !c.doi
    );
    const researchValid =
      this.lastResearchClaims.length > 0 &&
      bannedVerified.length === 0 &&
      uniqueClaimCount === this.lastResearchClaims.length;
    checks.push({
      checkId: "research_claims_grounded",
      passed: researchValid,
      details: researchValid
        ? `${verifiedClaims.length}/${this.lastResearchClaims.length} verified unique claims`
        : `verified=${verifiedClaims.length}, bannedVerified=${bannedVerified.length}, unique=${uniqueClaimCount}/${this.lastResearchClaims.length}`,
    });

    // 4. Script & Storyboard coherence + duration integrity
    const scriptOk = Boolean(
      this.lastScript &&
        this.lastScript.hook.trim().length > 0 &&
        this.lastScript.body.trim().length > 0 &&
        this.lastScript.cta.trim().length > 0
    );
    const sbScenes = this.lastStoryboard?.scenes ?? [];
    const sbDuration = this.lastStoryboard?.totalDurationSec ?? 0;
    const durationDiff = Math.abs(sbDuration - this.durationTargetSec);
    const storyboardOk = sbScenes.length > 0 && durationDiff <= 3;
    checks.push({
      checkId: "script_storyboard_coherent",
      passed: scriptOk && storyboardOk,
      details:
        scriptOk && storyboardOk
          ? `Script complete; storyboard ${sbScenes.length} scenes totaling ${sbDuration}s (target ${this.durationTargetSec}s)`
          : `scriptOk=${scriptOk}, scenes=${sbScenes.length}, duration=${sbDuration}s vs target=${this.durationTargetSec}s`,
    });

    // 4b. Valid 9:16 CREATE 3-beat board (when curated format is myth/quiz/number)
    const curatedSpec = findCuratedStemSpec(this.topic);
    const viralFormat = curatedSpec?.contentFormat;
    if (isViralContentFormat(viralFormat)) {
      // 90s mặc định (2026-12-15): viral quiz/myth không còn khóa 3 cảnh/18s;
      // số cảnh kỳ vọng ~duration/6 (90s -> 15), explicit duration vẫn thắng.
      const expectedScenes = Math.max(3, Math.min(18, Math.round(this.durationTargetSec / 6)));
      const threeBeat = Math.abs(sbScenes.length - expectedScenes) <= 2;
      const budgetOk = this.managerSceneBudget === undefined || Math.abs(this.managerSceneBudget - expectedScenes) <= 2;
      const durOk = this.durationTargetSec >= 8 && this.durationTargetSec <= 120;
      const passed = threeBeat && budgetOk && durOk;
      checks.push({
        checkId: "viral_3beat_board",
        passed,
        details: passed
          ? `format=${viralFormat} scenes=${sbScenes.length} duration=${this.durationTargetSec}s`
          : `viral_3beat_fail format=${viralFormat} scenes=${sbScenes.length} budget=${this.managerSceneBudget ?? "n/a"} duration=${this.durationTargetSec}s`,
      });

      // 4c. CREATE baseline + content/visual gates (đầy đủ, chính xác, sinh động, không bot)
      const diagramType = curatedSpec?.diagramType || "concept_map";
      const sciHigh = this.lastScientificIssues.filter((i) => i.severity === "High");
      const cvGates = evaluateContentVisualQualityGates({
        contentFormat: viralFormat,
        hookText: this.lastScript?.hook || curatedSpec?.hookNarration || curatedSpec?.viralHookLines?.[0],
        bodyText: this.lastScript?.body,
        ctaText: this.lastScript?.cta,
        sceneCount: sbScenes.length,
        durationTargetSec: this.durationTargetSec,
        visualAtomsEnabled: resolveVisualAtomsEnabled(viralFormat!, diagramType),
        diagramType,
        conceptCardCount: curatedSpec?.scenes?.[0]?.cards?.length,
        scientificHighFail: sciHigh.length > 0,
        motionStyle: "viral_motion_badges",
      });
      for (const g of cvGates) {
        checks.push({
          checkId: g.checkId,
          passed: g.passed,
          details: g.details,
        });
      }
    } else if (this.lastScript) {
      // Explainer CREATE still must clear baseline completeness / anti-bot
      const sciHigh = this.lastScientificIssues.filter((i) => i.severity === "High");
      const baselineGates = evaluateContentVisualQualityGates({
        contentFormat: viralFormat,
        hookText: this.lastScript.hook,
        bodyText: this.lastScript.body,
        ctaText: this.lastScript.cta,
        sceneCount: sbScenes.length,
        durationTargetSec: this.durationTargetSec,
        scientificHighFail: sciHigh.length > 0,
      });
      for (const g of baselineGates.filter((x) => x.checkId.startsWith("create_baseline_"))) {
        checks.push({ checkId: g.checkId, passed: g.passed, details: g.details });
      }
    }

    // 5. Growth metadata hygiene (checked once GrowthOptimizerAgent has run)
    if (includeGrowthCheck && this.lastGrowthMetadata) {
      const meta = this.lastGrowthMetadata;
      const tagsValid =
        meta.hashtags.length >= 3 &&
        meta.hashtags.every((t) => VALID_HASHTAG_RE.test(t)) &&
        new Set(meta.hashtags.map((t) => t.toLowerCase())).size === meta.hashtags.length;
      const titleValid = meta.title.trim().length > 0 && meta.title.length <= 70;
      checks.push({
        checkId: "growth_metadata_valid",
        passed: titleValid && tagsValid,
        details:
          titleValid && tagsValid
            ? `titleLen=${meta.title.length}, validUniqueHashtags=${meta.hashtags.length}`
            : `titleLen=${meta.title.length}, hashtags=${meta.hashtags.join(",")}`,
      });
      // 5b. Viral format hashtag mix (myth/quiz/number STEMViral markers)
      if (isViralContentFormat(viralFormat)) {
        const tagAudit = buildViralFormatQaChecks({
          contentFormat: viralFormat,
          hashtags: meta.hashtags,
        }).find((c) => c.checkType === "viral_hashtag_mix");
        if (tagAudit) {
          checks.push({
            checkId: "viral_hashtag_mix",
            passed: tagAudit.passed,
            details: tagAudit.details,
          });
        }
      }
    }

    // 6. Scientific fact-check (appended when QAInspector detected High-severity scientific issues)
    const sciHigh = this.lastScientificIssues.filter((i) => i.severity === "High");
    if (sciHigh.length > 0) {
      checks.push({
        checkId: "scientific_fact_check",
        passed: false,
        details: `${sciHigh.length} high-severity scientific issue(s): ${sciHigh.map((i) => i.message).join("; ")}`,
      });
    }

    const passedCount = checks.filter((c) => c.passed).length;
    return {
      passed: passedCount === checks.length,
      passedCount,
      totalChecks: checks.length,
      checks,
    };
  }

  async runQaInspector(params: {
    language: string;
    videoPath?: string;
    expectedDurationSec?: number;
    actualDurationSec?: number;
    productionSuccess: boolean;
    liveResults: QualityCheckResult[];
    subtitleCues?: ReadonlyArray<{ text: string }>;
    narrationTexts?: ReadonlyArray<string>;
    statPills?: ReadonlyArray<StatPillInput>;
    claims?: ReadonlyArray<string>;
  }): Promise<void> {
    const preGrowthAudit = this.evaluateLogicAudit(false);
    const logicLiveResults: QualityCheckResult[] = preGrowthAudit.checks.map((c) => ({
      checkType: `agent_logic:${c.checkId}`,
      passed: c.passed,
      details: c.details,
    }));

    if (params.subtitleCues && params.subtitleCues.length > 0 && params.language.toLowerCase().startsWith("vi")) {
      const subAudit = auditVietnameseSubtitleCues(params.subtitleCues);
      logicLiveResults.push({
        checkType: "agent_logic:no_vietnamese_compound_split",
        passed: subAudit.passed,
        details: subAudit.passed
          ? `Checked ${params.subtitleCues.length} cues: 0 split Vietnamese compounds`
          : `Split compounds detected: ${subAudit.splitPairs.join(", ")}`,
      });
    }

    const narrationTexts =
      params.narrationTexts ??
      (this.lastScript ? [this.lastScript.hook, this.lastScript.body, this.lastScript.cta].filter(Boolean) : []);
    const claims =
      params.claims ?? this.lastResearchClaims.map((c) => c.claim).filter(Boolean);
    const sciIssues = runScientificFactCheck({
      topic: this.topic || "unknown",
      narrationTexts,
      statPills: params.statPills,
      claims,
    });
    this.lastScientificIssues = sciIssues;
    const sciHigh = sciIssues.filter((i) => i.severity === "High");
    logicLiveResults.push({
      checkType: "agent_logic:scientific_fact_check",
      passed: sciHigh.length === 0,
      details:
        sciIssues.length === 0
          ? "Scientific fact-check passed (0 issues)"
          : `${sciIssues.length} issue(s) (High=${sciHigh.length}): ${sciIssues.map((i) => i.message).slice(0, 3).join("; ")}`,
    });
    for (const issue of sciIssues) {
      if (issue.severity === "High" || issue.severity === "Medium") {
        this.warnings.push(`Scientific Fact-Check [${issue.severity}]: ${issue.message}`);
      }
    }

    const scientificOk = sciHigh.length === 0;
    const curatedFormat = findCuratedStemSpec(this.topic)?.contentFormat;
    const plannedAudioMode = resolveM811AudioMode({ topic: this.topic });
    const res = await this.qaInspector.execute(
      {
        videoJobId: this.ctx.jobId,
        checks: ["m88_quality_gate", "agent_logic_consistency", "scientific_fact_check", "duration_integrity"],
        videoPath: params.videoPath,
        expectedDurationSec: params.expectedDurationSec ?? this.durationTargetSec,
        actualDurationSec: params.actualDurationSec ?? this.lastStoryboard?.totalDurationSec,
        liveResults: [...params.liveResults, ...logicLiveResults],
        productionSuccess: params.productionSuccess && preGrowthAudit.passed && scientificOk,
        visualPassed: params.productionSuccess,
        audioPassed: true,
        contentPassed: params.productionSuccess && preGrowthAudit.passed && scientificOk,
        language: params.language,
        contentFormat: curatedFormat,
        sceneCount: this.lastStoryboard?.scenes?.length,
        hookText: this.lastScript?.hook,
        audioMode: plannedAudioMode,
        hashtags: this.lastGrowthMetadata?.hashtags,
      },
      this.ctx
    );
    this.recordResult("qa_inspector", "VALIDATING", res, (d) => {
      return `passed=${d.passed}, checks=${d.results.length}, logicAudit=${preGrowthAudit.passedCount}/${preGrowthAudit.totalChecks}, sciIssues=${sciIssues.length} (High=${sciHigh.length})`;
    });
  }

  /** Post-render Grok/xAI vision QA — recorded on QAInspector receipt at SAVING. */
  recordGrokVisionQa(qa: M811GrokVisionQaResult): void {
    this.records.push({
      agentId: "qa_inspector",
      className: "QAInspectorAgent",
      stage: "qa",
      m811Stage: "SAVING",
      role: "qa",
      success: qa.status === "PASSED" || qa.status === "WARN",
      durationMs: 0,
      retries: 0,
      outputSummary: `grok_vision:${qa.status}, findings=${qa.findings.length} (H${qa.highCount}/M${qa.mediumCount}/L${qa.lowCount})`,
      error: qa.status === "BLOCKED" ? qa.reviewerSummary : qa.error,
    });
    for (const f of qa.findings) {
      if (f.severity === "High" || f.severity === "Medium") {
        const loc = f.location ? ` (${f.location})` : "";
        const msg = `Grok Vision QA [${f.severity}] ${f.category}${loc}: ${f.finding}`;
        if (!this.warnings.some((w) => w.startsWith("Grok Vision QA [") && w.endsWith(`: ${f.finding}`))) {
          this.warnings.push(msg);
        }
      }
    }
    if (qa.status === "BLOCKED") {
      this.warnings.push(`Grok Vision QA BLOCKED: ${qa.reviewerSummary}`);
    }
  }

  async runGrowthOptimizer(params: { topic: string; language: string }): Promise<void> {
    const scriptText = this.lastScript
      ? `${this.lastScript.hook} ${this.lastScript.body} ${this.lastScript.cta}`.trim()
      : params.topic;
    const formatGuidance = buildContentFormatPromptGuidance(params.topic, "GrowthOptimizerAgent");
    const res = await this.growthOptimizer.execute(
      {
        topic: params.topic,
        script: scriptText,
        platform: "tiktok",
        language: params.language,
        contentFormat: formatGuidance.contentFormat,
        promptHints: { growthHint: suiteCraftHint("GrowthOptimizerAgent") },
      },
      this.ctx
    );
    if (res.success && res.data?.metadata) {
      res.data.metadata = {
        ...res.data.metadata,
        hashtags: cleanGrowthHashtags(res.data.metadata.hashtags, params.topic),
      };
      // Post-growth packaging gate: Valid 9:16 CREATE shorts need format hashtags for TikTok paste.
      if (isViralContentFormat(formatGuidance.contentFormat)) {
        const tagAudit = buildViralFormatQaChecks({
          contentFormat: formatGuidance.contentFormat,
          hashtags: res.data.metadata.hashtags,
        }).find((c) => c.checkType === "viral_hashtag_mix");
        if (tagAudit && !tagAudit.passed) {
          this.warnings.push(`Viral hashtag mix: ${tagAudit.details}`);
        }
      }
    }
    const data = this.recordResult("growth_optimizer", "SAVING", res, (d) => {
      this.lastGrowthMetadata = d.metadata;
      return `title="${d.metadata.title.slice(0, 50)}", hashtags=${d.metadata.hashtags.length}`;
    });
    if (data?.metadata) this.lastGrowthMetadata = data.metadata;
  }

  buildSummary(): M811AgentExecutionSummary {
    const executedIds = new Set(this.records.map((r) => r.agentId));
    const allCatalogAgentsExecuted = AGENT_CATALOG.every((a) => executedIds.has(a.id));
    return {
      totalCatalogAgents: AGENT_CATALOG.length,
      executedCount: executedIds.size,
      succeededCount: new Set(
        this.records.filter((r) => r.success).map((r) => r.agentId)
      ).size,
      allCatalogAgentsExecuted,
      workflowId: this.workflowId,
      records: [...this.records],
      scriptPreview: this.lastScript
        ? {
            hook: this.lastScript.hook,
            body: this.lastScript.body,
            cta: this.lastScript.cta,
            language: this.lastScript.language,
          }
        : undefined,
      narrationSegments: this.lastNarrationSegments ?? undefined,
      narrationMetrics: this.lastNarrationMetrics ?? undefined,
      storyboardSceneCount: this.lastStoryboard?.scenes.length,
      growthMetadata: this.lastGrowthMetadata,
      managerJobPlan: this.managerJobPlan,
      renderReceipt: this.renderReceipt,
      logicAudit: this.evaluateLogicAudit(true),
    };
  }
}

/** Re-export suite order — Singularity recursive baseline lives in selfImproveRails */
export { CREATE_SUITE_AGENT_ORDER } from "../agents/selfImproveRails.js";
export const CREATE_SUITE_RECURSIVE_GENERATION = 232; // singularity recursive baseline

