/**
 * M8.9 Domain Centerpiece Renderer Registry.
 *
 * Registering a new scientific/algorithmic domain requires adding a single
 * self-contained module implementing DomainCenterpieceRenderer and registering it here.
 */
import { aiCenterpieceRenderer } from "./aiRenderer.js";
import { algorithmsCenterpieceRenderer } from "./algorithmsRenderer.js";
import { biologyCenterpieceRenderer } from "./biologyRenderer.js";
import { cryptographyCenterpieceRenderer } from "./cryptographyRenderer.js";
import { mathematicsCenterpieceRenderer } from "./mathematicsRenderer.js";
import { physicsCenterpieceRenderer } from "./physicsRenderer.js";
import type {
  CenterpieceRenderContext,
  CenterpieceThemeView,
  DomainCenterpieceRenderer,
} from "./types.js";

export type {
  CenterpieceRenderContext,
  CenterpieceThemeView,
  DomainCenterpieceRenderer,
  DrawTextHelper,
  DrawTextOptions,
  StageRect,
} from "./types.js";

export const DOMAIN_CENTERPIECE_RENDERERS: readonly DomainCenterpieceRenderer[] = [
  algorithmsCenterpieceRenderer,
  mathematicsCenterpieceRenderer,
  physicsCenterpieceRenderer,
  cryptographyCenterpieceRenderer,
  aiCenterpieceRenderer,
  biologyCenterpieceRenderer,
];

const RENDERER_BY_DOMAIN = new Map<CenterpieceThemeView["kind"], DomainCenterpieceRenderer>(
  DOMAIN_CENTERPIECE_RENDERERS.map((renderer) => [renderer.domainKind, renderer])
);

export function resolveDomainCenterpieceRenderer(
  domainKind: CenterpieceThemeView["kind"]
): DomainCenterpieceRenderer {
  return RENDERER_BY_DOMAIN.get(domainKind) ?? algorithmsCenterpieceRenderer;
}

export function renderDomainCenterpiece(ctx: CenterpieceRenderContext): string[] {
  const { stage, theme } = ctx;
  const chrome: string[] = [
    `drawbox=x=${stage.x}:y=${stage.y}:w=${stage.w}:h=${stage.h}:color=${theme.cardBg}@0.82:t=fill`,
    `drawbox=x=${stage.x}:y=${stage.y}:w=${stage.w}:h=4:color=0x${theme.accent}@0.95:t=fill`,
    `drawbox=x=${stage.x}:y=${stage.y}:w=${stage.w}:h=${stage.h}:color=0x${theme.accent}@0.28:t=2`,
  ];

  for (let g = 1; g <= 3; g++) {
    const gy = Math.round(stage.y + (stage.h * g) / 4);
    chrome.push(`drawbox=x=${stage.x + 12}:y=${gy}:w=${stage.w - 24}:h=1:color=0x94a3b8@0.12:t=fill`);
  }

  const renderer = resolveDomainCenterpieceRenderer(theme.kind);
  return [...chrome, ...renderer.render(ctx)];
}
