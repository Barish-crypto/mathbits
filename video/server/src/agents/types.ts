export interface AgentResult<T> {
  success: boolean;
  data?: T;
  error?: string;
  durationMs: number;
  retries: number;
}

export interface AgentContext {
  jobId: string;
  workflowId: string;
  userId: string;
  budgetCents: number;
  spentCents: number;
  logger: (level: string, msg: string, meta?: Record<string, unknown>) => void;
}

export interface AgentContract<I, O> {
  name: string;
  version: string;
  timeoutMs: number;
  maxRetries: number;
  execute(input: I, ctx: AgentContext): Promise<AgentResult<O>>;
}

export type AgentStatus = "idle" | "running" | "completed" | "failed" | "retried";

export interface TrendItem {
  topic: string;
  source: string;
  confidence: number;
  metadata: Record<string, unknown>;
}

export interface ResearchClaim {
  claim: string;
  /** Chỉ true khi truy được sourceUrl/DOI thật (issue #4); nhãn nội bộ không phải citation. */
  verified: boolean;
  confidence: number;
  sources: string[];
  sourceUrl?: string | null;
  doi?: string | null;
  support?: "corroborated" | "single_source" | "conflicting" | "unsupported";
  verifiability?: "sourced" | "unverifiable";
}

export interface Script {
  hook: string;
  body: string;
  cta: string;
  variants: string[];
  language: string;
}

export interface SceneSpec {
  sceneNumber: number;
  description: string;
  shotType: string;
  durationSec: number;
  visualPrompt: string;
  audioCue: string;
}

export interface Storyboard {
  scenes: SceneSpec[];
  totalDurationSec: number;
}

export interface CharacterProfile {
  name: string;
  description: string;
  visualReferenceUrl?: string;
  voiceId?: string;
  outfit?: string;
}

export interface VisualAsset {
  sceneNumber: number;
  url: string;
  prompt: string;
}

export interface VideoClip {
  sceneNumber: number;
  clipUrl: string;
  provider: string;
  jobId: string;
}

export interface VoiceAsset {
  audioUrl: string;
  subtitleUrl: string;
  durationSec: number;
}

export interface QualityCheckResult {
  checkType: string;
  passed: boolean;
  details: string;
}

export interface Metadata {
  title: string;
  description: string;
  hashtags: string[];
  thumbnailConcept: string;
}

export interface PublishResult {
  platform: string;
  success: boolean;
  platformPostId?: string;
  url?: string;
  error?: string;
}
