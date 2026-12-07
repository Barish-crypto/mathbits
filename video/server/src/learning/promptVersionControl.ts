/**
 * M17.1 prompt template versioning + GUARDED rollback.
 * Selects frozen production prompt versions — never trains model weights.
 */
import {
  PRODUCTION_PROMPT_HISTORY,
  PRODUCTION_PROMPT_VERSION,
} from "../prompts/productionPrompts.js";
import {
  clearPromptOverride,
  loadPromptOverride,
  savePromptOverride,
  snapshotFromOverride,
  type PromptOverrideState,
} from "./store.js";
import type { PromptVersionSnapshot } from "./types.js";

export class PromptVersionControl {
  snapshot(): PromptVersionSnapshot {
    return snapshotFromOverride(
      PRODUCTION_PROMPT_VERSION,
      PRODUCTION_PROMPT_HISTORY,
      loadPromptOverride()
    );
  }

  /** Effective active version (override or catalog). */
  activeVersion(): string {
    return this.snapshot().activeVersion;
  }

  /**
   * GUARDED rollback to a historical frozen version.
   * Does not rewrite template text — only selects which version is active.
   */
  rollbackTo(version: string, reason: string): PromptVersionSnapshot {
    if (!PRODUCTION_PROMPT_HISTORY.includes(version as (typeof PRODUCTION_PROMPT_HISTORY)[number])) {
      throw new Error(`Unknown prompt version for rollback: ${version}`);
    }
    const current = this.activeVersion();
    if (version === current && !loadPromptOverride()) {
      return this.snapshot();
    }
    const state: PromptOverrideState = {
      activeVersion: version,
      previousVersion: current,
      updatedAt: new Date().toISOString(),
      reason: reason.slice(0, 240) || "guarded_rollback",
    };
    savePromptOverride(state);
    return this.snapshot();
  }

  /** Restore catalog active version (clear learning override). */
  clearOverride(): PromptVersionSnapshot {
    clearPromptOverride();
    return this.snapshot();
  }

  applyGuardedRollbackIfRequested(opts: {
    apply: boolean;
    targetVersion?: string;
  }): PromptVersionSnapshot {
    if (!opts.apply) return this.snapshot();
    type HistVer = (typeof PRODUCTION_PROMPT_HISTORY)[number];
    const history = PRODUCTION_PROMPT_HISTORY as readonly HistVer[];
    const current = this.activeVersion();
    let target = opts.targetVersion;
    if (!target) {
      const idx = history.indexOf(current as HistVer);
      target = idx > 0 ? history[idx - 1] : history.find((v) => v !== current);
    }
    if (!target || target === current) return this.snapshot();
    return this.rollbackTo(target, "adaptive_learning_guarded");
  }
}
