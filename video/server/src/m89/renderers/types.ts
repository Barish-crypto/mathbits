/**
 * M8.9 Pluggable Domain Centerpiece Renderer Contract.
 *
 * Keeps motionGraphics.ts focused on layout, safe zones, typography, captions,
 * metrics & brand chrome while each scientific/algorithmic domain owns its
 * self-contained FFmpeg centerpiece visual module.
 */
import type { M87ComposedExperience, M87ComposedScene } from "../../m87/types.js";
import type { SceneSimulationSnapshot } from "../sceneSimulationStates.js";
import type { CenterpieceStrings, M89VideoLocale } from "../videoLocalization.js";

export interface StageRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DrawTextOptions {
  x: string | number;
  y: string | number;
  fontsize: number;
  fontcolor: string;
  shadow?: boolean;
  enable?: string;
  maxLen?: number;
}

export type DrawTextHelper = (
  fontPath: string | null,
  text: string,
  opts: DrawTextOptions
) => string | null;

export interface CenterpieceThemeView {
  // "economics" has a domain theme but no dedicated centerpiece renderer yet;
  // the registry falls back to the algorithms renderer for it.
  kind: "algorithms" | "mathematics" | "physics" | "cryptography" | "ai" | "biology" | "economics";
  badgeKey: string;
  accent: string;
  accentAlt: string;
  cardBg: string;
}

export interface CenterpieceRenderContext {
  theme: CenterpieceThemeView;
  locale: M89VideoLocale;
  cp: CenterpieceStrings;
  stage: StageRect;
  innerX: number;
  innerY: number;
  innerW: number;
  innerH: number;
  labelSize: number;
  dur: number;
  dStr: string;
  sceneIndex: number;
  totalScenes: number;
  scene: M87ComposedScene;
  experience: M87ComposedExperience;
  modelOutputs: Record<string, unknown>;
  simulationSnapshot?: SceneSimulationSnapshot;
  fontBold: string | null;
  fontMono: string | null;
  drawText: DrawTextHelper;
}

export interface DomainCenterpieceRenderer {
  readonly id: string;
  readonly domainKind: CenterpieceThemeView["kind"];
  render(ctx: CenterpieceRenderContext): string[];
}
