/**
 * M17 shared RenderJobManager — one in-process queue for API + free pipeline.
 */
import { RenderJobManager } from "../rendering/renderJobManager.js";

let shared: RenderJobManager | null = null;

export function getSharedRenderJobManager(): RenderJobManager {
  if (!shared) shared = new RenderJobManager();
  return shared;
}

/** Tests only — drop singleton so next get creates a fresh manager (new DB path). */
export function resetSharedRenderJobManagerForTests(): void {
  shared = null;
}
