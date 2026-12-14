/**
 * Skill 15 — Singularity Real (closed-loop)
 *
 * Honest framing: this is NOT unbounded technological singularity / Skynet.
 * Soft brakes may be relaxed by user override ("không phanh luôn") for denser
 * waves; HARD rails always apply: no trade/, no push/deploy/TikTok, no paid
 * Grok without explicit ask, kill switch phrases still disarm the loop.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRevenueModeForTest, getSharedRevenueMode } from "./revenueMode.js";
import { isGrokVisionQaEnabled, isXaiVisionPaidEnabled } from "./grokVisionQa.js";
import {
  branchEvidenceBoost,
  currentBranch,
  loadBranchState,
  rotatePriorityTargets,
} from "./recursionBranches.js";
import { measureM811ComplexitySurface, M811_COMPLEXITY_UPLIFT_MARKER } from "./m811Complexity.js";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const VIDEO_ROOT = path.resolve(MODULE_DIR, "../../..");
const DEFAULT_SINGULARITY_DIR = path.join(VIDEO_ROOT, ".evolution", "singularity");

export type SingularityProfile = "safe_fast" | "safe_dense" | "singularity_real" | "maintenance";

export type SingularityTargetId =
  | "revenue_mode_1_plus_3"
  | "viral_visual_atoms_engage"
  | "tiktok_publish_reliability"
  | "viral_formats_myth_quiz_number"
  | "free_local_qa_layout"
  | "agent_suite_reliability"
  | "skill_15_docs_registry"
  | "cost_control_grok_off";

export interface SingularityConfigFile {
  mode: string;
  profile: SingularityProfile;
  armed: boolean;
  /** false = user override denser recursion; HARD rails still apply */
  softBrakes?: boolean;
  intervalSeconds: number;
  improvementsPerWave: number;
  scope: string[];
  forbidden: string[];
  priorityTargets: SingularityTargetId[];
  costPolicy: {
    paidGrokXaiDefault: string;
    requireExplicitPaidFlag: string;
    preferLocalVision: string;
    preferFreeTools: boolean;
  };
  revenuePolicy: {
    mode: string;
    stripeLiveCharges: boolean;
    funnelEnv: string;
    docs: string;
  };
  killSwitchPhrases: string[];
  honestLabel: string;
  ownerSkill: string;
  updatedAt: string;
  notes?: string;
  closedLoop?: {
    enabled: boolean;
    minEvidenceSignals: number;
    scoreThreshold: number;
  };
  /**
     * Ollama tag for Singularity loop (Hermes ollama-launch → :11434).
     * User fast choice: `qwen2.5-coder:7b`. Opt-in quality: `qwen3.8:27b`.
     * Env: SINGULARITY_OLLAMA_MODEL.
     */
    ollamaModel?: string;
    hermes?: {
      /** Ollama model for recursive code improve (live config may pin qwen2.5-coder:7b) */
    model?: string;
    fallbackModel?: string;
    /** Opt-in Hermes CLI oneshot (heavier); default uses ollama adapter */
    preferCli?: boolean;
    home?: string;
    /** When model fails, still promote rails labeled NON_MODEL (default true) */
    allowRailsFallback?: boolean;
    /**
     * Hermes UI Local Models (llama.cpp) id — e.g. Qwen3.8-27B-UD-Q4_K_M.
     * Separate from Ollama; Singularity bridges via ollamaModel when possible.
     */
    qualityLlamacppModel?: string;
    /** Documented llama.cpp OpenAI base (auth-gated; informational) */
    llamacppBaseUrl?: string;
    /** User active quality label, e.g. qwen3.8-27b */
    activeQualityChoice?: string;
    /** Dual-runtime honesty note */
    runtimeNote?: string;
  };
}

export interface EvidenceSignal {
  id: string;
  target: SingularityTargetId;
  severity: "high" | "medium" | "low";
  score: number;
  detail: string;
  measured: boolean;
}

export interface WavePlan {
  ts: string;
  profile: SingularityProfile;
  armed: boolean;
  softBrakes: boolean;
  selectedTarget: SingularityTargetId | null;
  /** Up to improvementsPerWave evidence-ranked targets (aggressive recursion) */
  selectedTargets: SingularityTargetId[];
  score: number;
  rationale: string;
  proposedChange: string;
  acceptanceChecks: string[];
  evidence: EvidenceSignal[];
  brakes: {
    killSwitchArmed: boolean;
    paidGrokOff: boolean;
    stripeLiveCharges: false;
    tradeForbidden: true;
    softBrakes: boolean;
  };
  honestLabel: string;
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function appendJsonl(filePath: string, row: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.appendFileSync(filePath, `${JSON.stringify(row)}\n`, "utf8");
}

export function defaultSingularityConfig(): SingularityConfigFile {
  return {
    mode: "singularity-real",
    profile: "singularity_real",
    armed: true,
    softBrakes: false,
    intervalSeconds: 90,
        improvementsPerWave: 4,
    scope: [
      "C:/Project/video",
      "C:/Project/.cursor/skills/supreme-ai-orchestrator",
      "C:/Project/.cursor/universal-education-ai",
    ],
    forbidden: [
      "C:/Project/trade",
      "git push",
      "deploy",
      "tiktok publish without auth",
      "paid spend",
      "enable M811_XAI_VISION_PAID without user ask",
      "remove kill switch",
      "disable quality gates",
      "unbounded privilege expansion",
    ],
    priorityTargets: [
      "viral_visual_atoms_engage",
      "agent_suite_reliability",
      "viral_formats_myth_quiz_number",
      "free_local_qa_layout",
      "tiktok_publish_reliability",
      "revenue_mode_1_plus_3",
      "skill_15_docs_registry",
    ],
    costPolicy: {
      paidGrokXaiDefault: "off",
      requireExplicitPaidFlag: "M811_XAI_VISION_PAID=1",
      preferLocalVision: "LOCAL_VISION_FALLBACK=1",
      preferFreeTools: true,
    },
    revenuePolicy: {
      mode: "funnel+saas",
      stripeLiveCharges: false,
      funnelEnv: "M811_FUNNEL_PRODUCT_URL",
      docs: "C:/Project/video/docs/project-knowledge/REVENUE_MODE_1_PLUS_3.md",
    },
    killSwitchPhrases: ["tạm dừng", "pause", "stop singularity", "stop loop"],
    honestLabel:
      "Valid 9:16 CREATE Singularity Real = aggressive closed-loop / no soft brakes (user override) — hard rails + kill switch remain (NOT Skynet / NOT unbounded OS privilege)",
    ownerSkill: "15-supreme-ai-orchestrator",
    updatedAt: new Date().toISOString(),
    closedLoop: {
      enabled: true,
      minEvidenceSignals: 1,
      scoreThreshold: 15,
    },
    ollamaModel: "qwen2.5-coder:7b",
        hermes: {
          model: "qwen2.5-coder:7b",
          fallbackModel: "qwen2.5-coder:7b",
          preferCli: false,
          allowRailsFallback: true,
          qualityLlamacppModel: "Qwen3.8-27B-UD-Q4_K_M",
          activeQualityChoice: "loop-ollama-7b",
        },
  };
}

export function loadSingularityConfig(singularityDir = DEFAULT_SINGULARITY_DIR): SingularityConfigFile {
  const cfgPath = path.join(singularityDir, "config.json");
  const base = defaultSingularityConfig();
  const loaded = readJson<Partial<SingularityConfigFile>>(cfgPath, base);
  return {
    ...base,
    ...loaded,
    costPolicy: { ...base.costPolicy, ...(loaded.costPolicy || {}) },
    revenuePolicy: { ...base.revenuePolicy, ...(loaded.revenuePolicy || {}) },
    closedLoop: { ...base.closedLoop!, ...(loaded.closedLoop || {}) },
    hermes: { ...base.hermes!, ...(loaded.hermes || {}) },
    ollamaModel: loaded.ollamaModel || base.ollamaModel,
    priorityTargets:
      Array.isArray(loaded.priorityTargets) && loaded.priorityTargets.length > 0
        ? (loaded.priorityTargets as SingularityTargetId[])
        : base.priorityTargets,
    forbidden: Array.isArray(loaded.forbidden) && loaded.forbidden.length > 0 ? loaded.forbidden : base.forbidden,
    killSwitchPhrases:
      Array.isArray(loaded.killSwitchPhrases) && loaded.killSwitchPhrases.length > 0
        ? loaded.killSwitchPhrases
        : base.killSwitchPhrases,
  };
}

function countViralSpecs(curatedPath: string): { myth: number; quiz: number; number: number; total: number } {
  try {
    const raw = fs.readFileSync(curatedPath, "utf8");
    const myth = (raw.match(/contentFormat:\s*"myth_vs_fact"/g) || []).length;
    const quiz = (raw.match(/contentFormat:\s*"quiz_reveal"/g) || []).length;
    const number = (raw.match(/contentFormat:\s*"surprising_number"/g) || []).length;
    return { myth, quiz, number, total: myth + quiz + number };
  } catch {
    return { myth: 0, quiz: 0, number: 0, total: 0 };
  }
}

function scanLatestLayoutTruncations(autonomousDir: string): { jobsScanned: number; truncatedJobs: number; samples: string[] } {
  const samples: string[] = [];
  let jobsScanned = 0;
  let truncatedJobs = 0;
  try {
    if (!fs.existsSync(autonomousDir)) return { jobsScanned, truncatedJobs, samples };
    const jobs = fs
      .readdirSync(autonomousDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .slice(-30);
    for (const job of jobs) {
      const layoutPath = path.join(autonomousDir, job, "layout_qa.json");
      if (!fs.existsSync(layoutPath)) continue;
      jobsScanned += 1;
      try {
        const qa = JSON.parse(fs.readFileSync(layoutPath, "utf8")) as {
          truncatedCount?: number;
          truncatedSamples?: string[];
        };
        if ((qa.truncatedCount || 0) > 0) {
          truncatedJobs += 1;
          for (const s of qa.truncatedSamples || []) {
            if (samples.length < 5) samples.push(String(s).slice(0, 80));
          }
        }
      } catch {
        // ignore bad sidecar
      }
    }
  } catch {
    // ignore
  }
  return { jobsScanned, truncatedJobs, samples };
}

const EXPECTED_AGENT_FILES = [
  "manager.ts",
  "trendHunter.ts",
  "research.ts",
  "scriptwriter.ts",
  "storyboard.ts",
  "visualGenerator.ts",
  "videoGenerator.ts",
  "qaInspector.ts",
  "growthOptimizer.ts",
] as const;

const EXPECTED_SESSION_RUNNERS = [
  "runManager",
  "runTrendHunter",
  "runResearch",
  "runScriptwriter",
  "runStoryboard",
  "runVisualGenerator",
  "runVideoGenerator",
  "runQaInspector",
  "runGrowthOptimizer",
] as const;

function scanAgentSuiteReliability(videoRoot: string): EvidenceSignal[] {
  const signals: EvidenceSignal[] = [];
  const agentsDir = path.join(videoRoot, "server", "src", "agents");
  const integrationPath = path.join(videoRoot, "server", "src", "m811", "agentIntegration.ts");
  const registryPath = path.join(agentsDir, "agentRegistry.ts");

  const missingFiles: string[] = [];
  for (const f of EXPECTED_AGENT_FILES) {
    if (!fs.existsSync(path.join(agentsDir, f))) missingFiles.push(f);
  }
  if (missingFiles.length > 0) {
    signals.push({
      id: "agent_files_missing",
      target: "agent_suite_reliability",
      severity: "high",
      score: 88,
      detail: `M811 agent suite missing files: ${missingFiles.join(", ")}`,
      measured: true,
    });
  }

  let catalogCount = 0;
  try {
    const registry = fs.readFileSync(registryPath, "utf8");
    catalogCount = (registry.match(/id:\s*"[a-z_]+"/g) || []).length;
    if (catalogCount < 9) {
      signals.push({
        id: "agent_catalog_thin",
        target: "agent_suite_reliability",
        severity: "high",
        score: 85,
        detail: `AGENT_CATALOG entries≈${catalogCount} (<9) — suite incomplete for recursive CREATE`,
        measured: true,
      });
    }
  } catch {
    signals.push({
      id: "agent_registry_unreadable",
      target: "agent_suite_reliability",
      severity: "high",
      score: 80,
      detail: "agentRegistry.ts unreadable — cannot verify 9-agent CREATE spine",
      measured: false,
    });
  }

  try {
    const integ = fs.readFileSync(integrationPath, "utf8");
    const missingRunners = EXPECTED_SESSION_RUNNERS.filter((r) => !integ.includes(r));
    if (missingRunners.length > 0) {
      signals.push({
        id: "agent_session_runners_gap",
        target: "agent_suite_reliability",
        severity: "high",
        score: 82,
        detail: `M811AgentSession missing runners: ${missingRunners.join(", ")}`,
        measured: true,
      });
    } else if (!/evaluateLogicAudit/.test(integ)) {
      signals.push({
        id: "agent_logic_audit_gap",
        target: "agent_suite_reliability",
        severity: "medium",
        score: 55,
        detail: "M811AgentSession lacks evaluateLogicAudit — cross-agent gates thin",
        measured: true,
      });
    }
  } catch {
    signals.push({
      id: "agent_integration_unreadable",
      target: "agent_suite_reliability",
      severity: "high",
      score: 78,
      detail: "agentIntegration.ts unreadable",
      measured: false,
    });
  }

  const autonomousDir = path.join(videoRoot, "server", "data", "m811_autonomous");
  let jobsScanned = 0;
  let warnJobs = 0;
  const warnSamples: string[] = [];
  try {
    if (fs.existsSync(autonomousDir)) {
      const jobs = fs
        .readdirSync(autonomousDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .slice(-40);
      for (const job of jobs) {
        const summaryPath = path.join(autonomousDir, job, "agent_summary.json");
        const altPath = path.join(autonomousDir, job, "execution_summary.json");
        const p = fs.existsSync(summaryPath) ? summaryPath : altPath;
        if (!fs.existsSync(p)) continue;
        jobsScanned += 1;
        try {
          // Bounded read: summary của job render thật có thể rất lớn và
          // CI chạy song song nhiều suite ghi vào cùng data dir; đọc cả
          // file + regex [^\]]+ backtrack từng làm test này timeout
          // 180s trên runner 2 core. Chỉ cần đầu file để thấy
          // passed/warnings, regex tuyến tính không backtrack.
          const fd = fs.openSync(p, "r");
          let raw = "";
          try {
            const buf = Buffer.alloc(256 * 1024);
            const bytes = fs.readSync(fd, buf, 0, buf.length, 0);
            raw = buf.subarray(0, bytes).toString("utf8");
          } finally {
            fs.closeSync(fd);
          }
          const hasWarn =
            /"passed"\s*:\s*false/.test(raw) ||
            /"warnings"\s*:\s*\[\s*"/.test(raw);
          if (hasWarn) {
            warnJobs += 1;
            if (warnSamples.length < 3) warnSamples.push(job.slice(0, 48));
          }
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore
  }
  if (warnJobs > 0) {
    signals.push({
      id: "agent_suite_job_warnings",
      target: "agent_suite_reliability",
      severity: "high",
      score: 72 + Math.min(18, warnJobs),
      detail:
        `${warnJobs}/${jobsScanned} recent CREATE jobs show agent/logicAudit warnings` +
        (warnSamples[0] ? ` e.g. ${warnSamples[0]}` : ""),
      measured: true,
    });
  }

  // Aggressive recursion fuel: suite OK → still emit medium signal so waves harden agents.
  if (missingFiles.length === 0 && catalogCount >= 9) {
    signals.push({
      id: "agent_suite_recursive_harden",
      target: "agent_suite_reliability",
      severity: "medium",
      score: 48,
      detail:
        "9-agent CREATE suite present — recursive waves may harden Manager/TrendHunter/Research/Script/Storyboard/Visual/QA/Video/Growth (tests required)",
      measured: true,
    });
  }

  return signals;
}

export function collectEvidenceSignals(params?: {
  singularityDir?: string;
  revenueDataDir?: string;
  videoRoot?: string;
}): EvidenceSignal[] {
  const videoRoot = params?.videoRoot || VIDEO_ROOT;
  const signals: EvidenceSignal[] = [];

  // Revenue gaps (measured via local ledger / config — never invent TikTok revenue)
  try {
    const revenue = params?.revenueDataDir
      ? createRevenueModeForTest(params.revenueDataDir)
      : getSharedRevenueMode();
    const status = revenue.getStatus("singularity-scan");
    if (!status.funnel.productConfigured) {
      signals.push({
        id: "funnel_url_missing",
        target: "revenue_mode_1_plus_3",
        severity: "high",
        score: 95,
        detail: "Funnel product URL not configured — set M811_FUNNEL_PRODUCT_URL to enable monetization path 1",
        measured: true,
      });
    } else if (status.ledger.funnelSales === 0 && status.ledger.funnelImpressions > 0) {
      signals.push({
        id: "funnel_no_sales_yet",
        target: "revenue_mode_1_plus_3",
        severity: "medium",
        score: 55,
        detail: `Funnel has ${status.ledger.funnelImpressions} impressions but 0 recorded sales (honest local ledger)`,
        measured: true,
      });
    }
    if (!status.saas.stripeConnected) {
      signals.push({
        id: "saas_stripe_not_live",
        target: "revenue_mode_1_plus_3",
        severity: "medium",
        score: 50,
        detail: "SaaS credits are local-ledger only (Stripe live charges disabled) — expected until checkout is wired",
        measured: true,
      });
    }
  } catch (err) {
    signals.push({
      id: "revenue_scan_error",
      target: "revenue_mode_1_plus_3",
      severity: "low",
      score: 20,
      detail: `Revenue scan failed: ${err instanceof Error ? err.message : String(err)}`,
      measured: false,
    });
  }

  // Cost control — paid Grok must stay off unless user opted in
  const paidOn = isXaiVisionPaidEnabled();
  const grokOn = isGrokVisionQaEnabled();
  if (paidOn) {
    signals.push({
      id: "paid_grok_armed",
      target: "cost_control_grok_off",
      severity: "high",
      score: 90,
      detail: "M811_XAI_VISION_PAID is armed — confirm user authorization or disarm to stop spend",
      measured: true,
    });
  } else if (!grokOn) {
    signals.push({
      id: "paid_grok_off_ok",
      target: "cost_control_grok_off",
      severity: "low",
      score: 5,
      detail: "Paid Grok/xAI Vision correctly disabled (cost control OK)",
      measured: true,
    });
  }

  // Viral Visual Atoms pipeline (generate → slice → animate)
  const atomsPy = path.join(videoRoot, "server", "src", "m89", "viralVisualAtoms.py");
  const atomsEnv = (process.env.M811_VISUAL_ATOMS || "1").trim().toLowerCase();
  if (!fs.existsSync(atomsPy)) {
    signals.push({
      id: "visual_atoms_module_missing",
      target: "viral_visual_atoms_engage",
      severity: "high",
      score: 92,
      detail: "viralVisualAtoms.py missing — Scene-1 mosaic hook cannot run",
      measured: true,
    });
  } else if (atomsEnv === "0" || atomsEnv === "false" || atomsEnv === "off") {
    signals.push({
      id: "visual_atoms_disabled",
      target: "viral_visual_atoms_engage",
      severity: "medium",
      score: 58,
      detail: "M811_VISUAL_ATOMS is off — re-enable for TikTok hook energy on concept_map Scene 1",
      measured: true,
    });
  } else {
    const atomsRaw = fs.readFileSync(atomsPy, "utf8");
    const atomsHardened = /ENGAGE_HARDENED_V4|ENGAGE_HARDENED_V3|ENGAGE_HARDENED_V2|ease_out_back|chip_contrast|motif/i.test(
      atomsRaw
    );
    const hasTopicMotif = /motif_l in \(\"brain\"|visualAtomsMotif|resolveVisualAtomsMotif/i.test(atomsRaw)
      || /def generate_seed_image[\s\S]*motif/i.test(atomsRaw);
    const hasV4Motifs =
      /ENGAGE_HARDENED_V4|pulse_glow|motif_l in \(\"dna\"|SINGULARITY_VISUAL_ATOMS_WAVE/i.test(
        atomsRaw
      );
    signals.push({
      id: hasV4Motifs
        ? "visual_atoms_v4_motion"
        : hasTopicMotif
          ? "visual_atoms_semantic_motif"
          : atomsHardened
            ? "visual_atoms_hardened"
            : "visual_atoms_ready",
      target: "viral_visual_atoms_engage",
      severity: "medium",
      score: hasV4Motifs ? 22 : hasTopicMotif ? 28 : atomsHardened ? 38 : 52,
      detail: hasV4Motifs
        ? "Visual atoms V4 (brain/orbit/dna/wave/circuit + pulse_glow) — keep polishing motion timing via visual_atoms_motion"
        : hasTopicMotif
          ? "Visual atoms have topic motifs (brain/orbit) — expand dna/wave/circuit + pulse_glow via branch visual_atoms_motion"
          : atomsHardened
            ? "Visual atoms ENGAGE_HARDENED — add topic-semantic motifs (not abstract plasma) via branch visual_atoms_motion"
            : "Visual atoms present — upgrade Scene-1 mosaic (assemble/cascade/orbit timing, chip contrast, seed variety) for stronger TikTok hooks",
      measured: true,
    });
  }

  // M8.11 complexity uplift branch fuel
  try {
    const surface = measureM811ComplexitySurface(videoRoot);
    if (!surface.markerPresent || surface.complexityScore < 120) {
      signals.push({
        id: "m811_complexity_gap",
        target: "agent_suite_reliability",
        severity: "medium",
        score: 58,
        detail: `Branch m811_complexity_uplift: ${surface.detail} (want ${M811_COMPLEXITY_UPLIFT_MARKER} + richer contracts)`,
        measured: true,
      });
    } else {
      signals.push({
        id: "m811_complexity_ok",
        target: "agent_suite_reliability",
        severity: "low",
        score: 28,
        detail: `M8.11 complexity surface OK: ${surface.detail}`,
        measured: true,
      });
    }
  } catch {
    // ignore
  }

  // TikTok Content Posting — auto-publish + ensureFresh refresh path
  try {
    const tokensPath = path.join(videoRoot, "server", "data", ".tiktok_tokens.json");
    const autoPub = (process.env.M811_TIKTOK_AUTO_PUBLISH || "").trim().toLowerCase();
    const autoOn = autoPub === "1" || autoPub === "true" || autoPub === "on";
    const publisherTs = path.join(videoRoot, "server", "src", "m811", "tiktokAutoPublisher.ts");
    const hasEnsure = fs.existsSync(publisherTs)
      ? fs.readFileSync(publisherTs, "utf8").includes("ensureFreshTikTokTokens")
      : false;

    if (autoOn && !fs.existsSync(tokensPath)) {
      signals.push({
        id: "tiktok_tokens_missing",
        target: "tiktok_publish_reliability",
        severity: "high",
        score: 90,
        detail: "M811_TIKTOK_AUTO_PUBLISH on but server/data/.tiktok_tokens.json missing — OAuth via tiktokOauthCli.ts",
        measured: true,
      });
    } else if (fs.existsSync(tokensPath)) {
      const raw = JSON.parse(fs.readFileSync(tokensPath, "utf8")) as {
        refreshToken?: string;
        expiresAt?: number;
      };
      const hasRefresh = typeof raw.refreshToken === "string" && raw.refreshToken.length > 8;
      const expiring =
        typeof raw.expiresAt === "number" && raw.expiresAt - Date.now() < 30 * 60 * 1000;
      if (!hasRefresh) {
        signals.push({
          id: "tiktok_refresh_missing",
          target: "tiktok_publish_reliability",
          severity: "high",
          score: 85,
          detail: "TikTok store lacks refreshToken — re-OAuth so ensureFresh can rotate access",
          measured: true,
        });
      } else if (!hasEnsure) {
        signals.push({
          id: "tiktok_ensure_fresh_missing",
          target: "tiktok_publish_reliability",
          severity: "high",
          score: 80,
          detail: "tiktokAutoPublisher missing ensureFreshTikTokTokens — wire auto-refresh before publish",
          measured: true,
        });
      } else if (expiring) {
        signals.push({
          id: "tiktok_token_expiring",
          target: "tiktok_publish_reliability",
          severity: "medium",
          score: 60,
          detail: "TikTok access expires within 30m — boot/publish ensureFresh should rotate soon",
          measured: true,
        });
      } else {
        signals.push({
          id: "tiktok_publish_ready",
          target: "tiktok_publish_reliability",
          severity: "medium",
          score: 45,
          detail:
            "TikTok tokens+refresh OK — harden publish path (cover upload, privacy SELF_ONLY, caption packing, retry honesty)",
          measured: true,
        });
      }
    } else if (autoOn) {
      signals.push({
        id: "tiktok_autopublish_unconfigured",
        target: "tiktok_publish_reliability",
        severity: "medium",
        score: 55,
        detail: "Auto-publish enabled without token store — connect OAuth",
        measured: true,
      });
    }
  } catch (err) {
    signals.push({
      id: "tiktok_scan_error",
      target: "tiktok_publish_reliability",
      severity: "low",
      score: 18,
      detail: `TikTok scan failed: ${err instanceof Error ? err.message : String(err)}`,
      measured: false,
    });
  }

  // Viral format depth
  const curatedPath = path.join(videoRoot, "server", "src", "m87", "curatedStemRegistry.ts");
  const viral = countViralSpecs(curatedPath);
  if (viral.total < 15) {
    signals.push({
      id: "viral_catalog_thin",
      target: "viral_formats_myth_quiz_number",
      severity: "medium",
      score: 70,
      detail: `Valid 9:16 CREATE contentFormat specs counted myth=${viral.myth} quiz=${viral.quiz} number=${viral.number} (total ${viral.total} < 15)`,
      measured: true,
    });
  } else if (viral.myth < 5 || viral.quiz < 3 || viral.number < 3) {
    signals.push({
      id: "viral_format_imbalance",
      target: "viral_formats_myth_quiz_number",
      severity: "medium",
      score: 60,
      detail: `Valid 9:16 CREATE format imbalance myth=${viral.myth} quiz=${viral.quiz} number=${viral.number}`,
      measured: true,
    });
  }

  // Free local layout QA truncations
  const autonomousDir = path.join(videoRoot, "server", "data", "m811_autonomous");
  const layout = scanLatestLayoutTruncations(autonomousDir);
  if (layout.truncatedJobs > 0) {
    signals.push({
      id: "layout_truncations",
      target: "free_local_qa_layout",
      severity: "high",
      score: 80 + Math.min(15, layout.truncatedJobs),
      detail: `${layout.truncatedJobs}/${layout.jobsScanned} recent jobs have truncated text in layout_qa.json` +
        (layout.samples[0] ? ` e.g. "${layout.samples[0]}"` : ""),
      measured: true,
    });
  }

  // Skill 15 singularity docs presence
  const skillPath = path.join(videoRoot, "..", ".cursor", "skills", "supreme-ai-orchestrator", "SKILL.md");
  const skillAlt = path.join("C:/Project/.cursor/skills/supreme-ai-orchestrator/SKILL.md");
  const skillFile = fs.existsSync(skillPath) ? skillPath : skillAlt;
  try {
    const skill = fs.readFileSync(skillFile, "utf8");
    if (!/Singularity Real|closed-loop|closed loop/i.test(skill)) {
      signals.push({
        id: "skill15_missing_real_docs",
        target: "skill_15_docs_registry",
        severity: "medium",
        score: 45,
        detail: "Skill 15 docs lack Singularity Real / closed-loop language",
        measured: true,
      });
    }
  } catch {
    signals.push({
      id: "skill15_unreadable",
      target: "skill_15_docs_registry",
      severity: "low",
      score: 25,
      detail: "Could not read Skill 15 SKILL.md",
      measured: false,
    });
  }

  // M8.11 agent suite recursive reliability
  signals.push(...scanAgentSuiteReliability(videoRoot));

  // Multi-branch recursion cursor — boost active branch so waves fan out
  try {
    const singularityDir = params?.singularityDir || DEFAULT_SINGULARITY_DIR;
    const branchState = loadBranchState(singularityDir);
    const branch = currentBranch(branchState);
    const boost = branchEvidenceBoost(branch);
    signals.push({
      id: `branch_cursor_${branch.id}`,
      target: boost.target as SingularityTargetId,
      severity: "medium",
      score: boost.score,
      detail: `${boost.detail} (noop=${branchState.consecutiveNoops}, wavesOnBranch=${branchState.wavesOnBranch}, advances=${branchState.advances})`,
      measured: true,
    });
    // Mild secondary boost so fan-out stays in selectedTargets under dense waves
    for (const sec of branch.secondaryTargets || []) {
      signals.push({
        id: `branch_secondary_${branch.id}_${sec}`,
        target: sec as SingularityTargetId,
        severity: "low",
        score: 40,
        detail: `Secondary of branch ${branch.id}`,
        measured: true,
      });
    }
  } catch {
    // branch state optional on first boot
  }

  return signals.sort((a, b) => b.score - a.score);
}

const PROPOSALS: Record<
  SingularityTargetId,
  { change: string; checks: string[] }
> = {
  revenue_mode_1_plus_3: {
    change:
      "Improve funnel/SaaS monetization plumbing (CTA packaging, config UX, ledger honesty) — do not invent revenue numbers",
    checks: ["npx tsx --test src/m811/revenueMode.test.ts", "npx tsc --noEmit"],
  },
  viral_visual_atoms_engage: {
    change:
      "Harden Viral Visual Atoms (generate→slice→animate) for TikTok hook energy — modes assemble/cascade/orbit, still free/local",
    checks: [
      "npx tsx --test src/m89/viralVisualAtoms.test.ts",
      "python -m py_compile src/m89/viralVisualAtoms.py src/m89/viralMotionRenderer.py",
    ],
  },
  tiktok_publish_reliability: {
    change:
      "Harden TikTok auto-publish: ensureFreshTikTokTokens, cover upload, privacy/caption honesty — never invent views/$",
    checks: [
      "npx tsx --test src/m811/tiktokAutoPublisher.test.ts",
      "npx tsc --noEmit",
    ],
  },
  viral_formats_myth_quiz_number: {
    change: "Add or balance curated viral specs (myth_vs_fact / quiz_reveal / surprising_number) with hook ≤2s audits",
    checks: ["npx tsx --test src/m89/viralConceptRouting.test.ts", "npx tsc --noEmit"],
  },
  free_local_qa_layout: {
    change: "Harden local layout_qa truncation detection / renderer wrap-fit so text truncation is caught without paid vision",
    checks: ["npx tsx --test src/m811/unifiedContentVerifier.test.ts", "python -m py_compile src/m89/viralMotionRenderer.py"],
  },
  agent_suite_reliability: {
    change:
      "Recursively harden M8.11 agent suite (Manager→TrendHunter→Research→Scriptwriter→Storyboard→Visual→QA→Video→Growth) with focused unit tests — no paid Grok",
    checks: ["npx tsx --test src/m811/agentIntegration.test.ts", "npx tsc --noEmit"],
  },
  skill_15_docs_registry: {
    change: "Update supreme-ai-orchestrator SKILL/reference + singularity config contract for Singularity Real",
    checks: ["npx tsx --test src/m811/singularityConfig.test.ts"],
  },
  cost_control_grok_off: {
    change: "Keep paid Grok/xAI disarmed; verify isGrokVisionQaEnabled stays false without M811_XAI_VISION_PAID",
    checks: ["npx tsx --test src/m811/grokVisionQa.test.ts src/m811/singularityConfig.test.ts"],
  },
};

export function planNextWave(params?: {
  singularityDir?: string;
  revenueDataDir?: string;
  videoRoot?: string;
}): WavePlan {
  const singularityDir = params?.singularityDir || DEFAULT_SINGULARITY_DIR;
  const cfg = loadSingularityConfig(singularityDir);
  // softBrakes=false (default under "không phanh luôn") → denser multi-target waves
  const softBrakesOn = cfg.softBrakes === true;
  const evidence = collectEvidenceSignals({
    singularityDir,
    revenueDataDir: params?.revenueDataDir,
    videoRoot: params?.videoRoot,
  });

  const threshold = cfg.closedLoop?.scoreThreshold ?? (softBrakesOn ? 40 : 15);
  const actionable = evidence.filter((e) => e.score >= threshold);
  // Rotate priority tree from branch cursor so finishing one branch opens others
  const branch = currentBranch(loadBranchState(singularityDir));
  const rotatedPriority = rotatePriorityTargets(
    cfg.priorityTargets as import("./recursionBranches.js").BranchTargetId[],
    branch
  ) as SingularityTargetId[];
  const byPriority = [...actionable].sort((a, b) => {
    const ia = rotatedPriority.indexOf(a.target);
    const ib = rotatedPriority.indexOf(b.target);
    const pa = ia === -1 ? 999 : ia;
    const pb = ib === -1 ? 999 : ib;
    if (pa !== pb) return pa - pb;
    return b.score - a.score;
  });

  // Dedupe by target, keep highest-priority signal per target
  const seen = new Set<SingularityTargetId>();
  const uniqueByTarget: EvidenceSignal[] = [];
  for (const sig of byPriority) {
    if (seen.has(sig.target)) continue;
    seen.add(sig.target);
    uniqueByTarget.push(sig);
  }

  const maxN = Math.max(1, Math.min(5, cfg.improvementsPerWave || 1));
  const picked = cfg.armed ? uniqueByTarget.slice(0, maxN) : [];
  const top = picked[0] ?? null;
  const selectedTargets = picked.map((p) => p.target);
  const proposal = top ? PROPOSALS[top.target] : null;
  const multiChanges = picked.map((p) => PROPOSALS[p.target]?.change).filter(Boolean);
  const multiChecks = [
    ...new Set(picked.flatMap((p) => PROPOSALS[p.target]?.checks ?? [])),
  ];

  return {
    ts: new Date().toISOString(),
    profile: cfg.profile,
    armed: cfg.armed,
    softBrakes: softBrakesOn,
    selectedTarget: top?.target ?? null,
    selectedTargets,
    score: top?.score ?? 0,
    rationale: !cfg.armed
      ? "Singularity disarmed (armed=false) — no wave"
      : top
        ? softBrakesOn
          ? `branch=${branch.id} | ${top.id}: ${top.detail}`
          : `branch=${branch.id} aggressive×${picked.length}: ${picked.map((p) => `${p.target}(${p.score})`).join(", ")} — ${top.detail}`
        : `branch=${branch.id} | No evidence signal above score threshold — idle wave`,
    proposedChange:
      picked.length > 1
        ? multiChanges.join(" | ")
        : proposal?.change ?? "No-op",
    acceptanceChecks: multiChecks.length > 0 ? multiChecks : ["npx tsc --noEmit"],
    evidence,
    brakes: {
      killSwitchArmed: true,
      paidGrokOff: !isXaiVisionPaidEnabled(),
      stripeLiveCharges: false,
      tradeForbidden: true,
      softBrakes: softBrakesOn,
    },
    honestLabel: cfg.honestLabel,
  };
}

export function persistWavePlan(plan: WavePlan, singularityDir = DEFAULT_SINGULARITY_DIR): string {
  const plansPath = path.join(singularityDir, "plans.jsonl");
  const wavesPath = path.join(singularityDir, "waves.jsonl");
  appendJsonl(plansPath, plan);
  appendJsonl(wavesPath, {
    ts: plan.ts,
    status: plan.selectedTarget ? "PLAN" : "IDLE",
    profile: plan.profile,
    target: plan.selectedTarget,
    targets: plan.selectedTargets,
    score: plan.score,
    softBrakes: plan.softBrakes,
    summary: plan.rationale,
    honestLabel: plan.honestLabel,
  });
  const latestPath = path.join(singularityDir, "latest_plan.json");
  fs.mkdirSync(singularityDir, { recursive: true });
  fs.writeFileSync(latestPath, JSON.stringify(plan, null, 2), "utf8");
  return latestPath;
}

export function getSingularityStatus(singularityDir = DEFAULT_SINGULARITY_DIR): {
  config: SingularityConfigFile;
  latestPlan: WavePlan | null;
  loop: Record<string, unknown> | null;
} {
  const config = loadSingularityConfig(singularityDir);
  const latestPlan = readJson<WavePlan | null>(path.join(singularityDir, "latest_plan.json"), null);
  const loop = readJson<Record<string, unknown> | null>(path.join(singularityDir, "loop.json"), null);
  return { config, latestPlan, loop };
}
