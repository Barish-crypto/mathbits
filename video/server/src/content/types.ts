/** Content Intelligence Engine — shared types (M15). */

export type ScriptStyle = "curiosity" | "storytelling" | "educational";

export type ClaimKind = "fact" | "opinion" | "speculation" | "unknown";

export interface TopicIdea {
  id: string;
  title: string;
  niche: string;
  audience: string;
  interests: string[];
  language: string;
  relevanceScore: number;
  potentialScore: number;
  /** Heuristic rank only — NOT a predicted view count. */
  rankScore: number;
  duplicateOf?: string;
  isDuplicate: boolean;
  rationale: string;
  source: "seed" | "angle_bank" | "freellm" | "local";
}

export interface ScriptVariant {
  style: ScriptStyle;
  label: string;
  hook: string;
  body: string;
  cta: string;
  fullText: string;
  wordCount: number;
}

export interface HookCandidate {
  text: string;
  style: string;
  strengthScore: number;
  misleadingRisk: number;
  relevant: boolean;
  rationale: string;
}

export interface StoryBeat {
  role: "hook" | "context" | "main" | "example" | "insight" | "conclusion" | "cta";
  text: string;
  targetSec?: number;
}

export interface RetentionIssue {
  kind: "long_sentence" | "repetition" | "filler" | "flat_pacing" | "weak_visual_cue";
  detail: string;
  suggestion: string;
  severity: "info" | "warning";
}

export interface FactClaim {
  text: string;
  kind: ClaimKind;
  confidence: number;
  sources: string[];
  unsupported: boolean;
  note: string;
}

export interface ContentScores {
  hookStrength: number;
  clarity: number;
  storyStructure: number;
  informationValue: number;
  accuracy: number;
  originality: number;
  retentionPotential: number;
  ctaQuality: number;
  overall: number;
  explain: Record<string, string>;
  disclaimer: string;
}

export interface ContentJobReport {
  jobId: string;
  seedTopic: string;
  selectedTopic: TopicIdea;
  topicIdeas: TopicIdea[];
  scripts: ScriptVariant[];
  selectedScript: ScriptVariant;
  hooks: HookCandidate[];
  selectedHook: HookCandidate;
  story: StoryBeat[];
  retentionIssues: RetentionIssue[];
  optimizedScript: string;
  claims: FactClaim[];
  scores: ContentScores;
  contentPassed: boolean;
  failReasons: string[];
  language: string;
}

export const CONTENT_SCORE_PASS = 58;
