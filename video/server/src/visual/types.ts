/** Visual Intelligence Engine — shared types (M13). */

export type VisualAssetKind = "photo" | "illustration" | "svg" | "ai_image" | "solid_fallback";

export type KenBurnsMotion =
  | "zoom_in"
  | "zoom_out"
  | "pan_left"
  | "pan_right"
  | "pan_up"
  | "static";

export type SceneTransition = "fade" | "dissolve" | "slide_left" | "none";

export type OverlayStyle = "title" | "caption_safe" | "none";

export interface SafeZoneSpec {
  /** Fraction of frame height reserved at top (UI chrome). */
  topPct: number;
  /** Fraction of frame height reserved at bottom (captions / TikTok UI). */
  bottomPct: number;
  /** Side inset fraction. */
  sidePct: number;
}

export interface SceneVisualPlan {
  sceneNumber: number;
  role: string;
  sceneText: string;
  visualIntent: string;
  searchQueries: string[];
  preferredKinds: VisualAssetKind[];
  motion: KenBurnsMotion;
  transitionIn: SceneTransition;
  overlayText?: string;
  overlayStyle: OverlayStyle;
  safeZone: SafeZoneSpec;
  /** Soft reject solid-only as primary when any richer asset available. */
  rejectSolidAsPrimary: boolean;
  colorMood: string;
}

export interface AssetAttribution {
  provider: string;
  author?: string;
  authorUrl?: string;
  sourceUrl?: string;
  license: string;
  licenseUrl?: string;
  photoId?: string;
  fetchedAt: string;
}

export interface MatchedAsset {
  localPath: string;
  kind: VisualAssetKind;
  provider: string;
  score: number;
  rejected: boolean;
  rejectReason?: string;
  attribution?: AssetAttribution;
  fromCache: boolean;
  bytes: number;
}

export interface SceneVisualResult {
  plan: SceneVisualPlan;
  asset: MatchedAsset;
  motion: KenBurnsMotion;
  transitionIn: SceneTransition;
  overlayText?: string;
  overlayStyle: OverlayStyle;
  safeZone: SafeZoneSpec;
}

export interface VisualJobReport {
  jobId: string;
  scenes: SceneVisualResult[];
  solidFallbackCount: number;
  stockCount: number;
  svgCount: number;
  aiCount: number;
  visualScore: number;
  visualPassed: boolean;
  failReasons: string[];
  attributions: AssetAttribution[];
}

/** Minimum visual score for a job to count as success (not just file exists). */
export const VISUAL_SCORE_PASS = 55;
