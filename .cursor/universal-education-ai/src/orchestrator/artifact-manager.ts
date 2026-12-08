import type { ValidationStatus } from "../types.js";
import type { ArtifactType, OrchestratorArtifact } from "./types.js";

export class ArtifactError extends Error {
  constructor(
    message: string,
    public code: "MISSING" | "INVALID" | "STALE" | "CONFLICT" | "OVERWRITE_DENIED"
  ) {
    super(message);
    this.name = "ArtifactError";
  }
}

export class ArtifactManager {
  private store = new Map<string, OrchestratorArtifact>();
  private byTask = new Map<string, string[]>();

  list(): OrchestratorArtifact[] {
    return [...this.store.values()];
  }

  get(artifactId: string): OrchestratorArtifact | undefined {
    return this.store.get(artifactId);
  }

  getForTask(taskId: string): OrchestratorArtifact[] {
    return (this.byTask.get(taskId) || []).map((id) => this.store.get(id)!).filter(Boolean);
  }

  resolveMany(ids: string[]): { found: OrchestratorArtifact[]; missing: string[] } {
    const found: OrchestratorArtifact[] = [];
    const missing: string[] = [];
    for (const id of ids) {
      const a = this.store.get(id);
      if (!a || a.validation_status === "FAILED") missing.push(id);
      else found.push(a);
    }
    return { found, missing };
  }

  /**
   * Register artifact. Never treats missing content as valid.
   * Version conflicts marked; does not overwrite user files (content_reference paths only).
   */
  register(input: {
    task_id: string;
    artifact_type: ArtifactType;
    filename_or_reference: string;
    description: string;
    content_reference: string;
    content?: string | Record<string, unknown>;
    source_agent: string;
    source_skill: string;
    dependencies?: string[];
    validation_status?: ValidationStatus;
  }): OrchestratorArtifact {
    if (!input.content_reference && input.content == null) {
      throw new ArtifactError("Artifact missing content_reference and content", "MISSING");
    }

    const artifact_id = `art-${input.task_id}-${input.artifact_type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    // Detect conflicting versions (same type+filename from different tasks)
    const conflict_with: string[] = [];
    for (const existing of this.store.values()) {
      if (
        existing.filename_or_reference === input.filename_or_reference &&
        existing.artifact_type === input.artifact_type &&
        existing.task_id !== input.task_id
      ) {
        conflict_with.push(existing.artifact_id);
        existing.stale = true;
        existing.conflict_with = [...(existing.conflict_with || []), artifact_id];
      }
    }

    const art: OrchestratorArtifact = {
      artifact_id,
      task_id: input.task_id,
      artifact_type: input.artifact_type,
      filename_or_reference: input.filename_or_reference,
      description: input.description,
      content_reference: input.content_reference,
      content: input.content,
      created_at: new Date().toISOString(),
      validation_status: input.validation_status ?? "UNVERIFIED",
      source_agent: input.source_agent,
      source_skill: input.source_skill,
      dependencies: input.dependencies ?? [],
      version: conflict_with.length + 1,
      conflict_with: conflict_with.length ? conflict_with : undefined,
    };

    this.store.set(artifact_id, art);
    const list = this.byTask.get(input.task_id) || [];
    list.push(artifact_id);
    this.byTask.set(input.task_id, list);
    return art;
  }

  setValidation(artifactId: string, status: ValidationStatus): void {
    const a = this.store.get(artifactId);
    if (!a) throw new ArtifactError(`Unknown artifact ${artifactId}`, "MISSING");
    a.validation_status = status;
  }

  assertPresent(ids: string[]): OrchestratorArtifact[] {
    const { found, missing } = this.resolveMany(ids);
    if (missing.length) {
      throw new ArtifactError(`Missing or invalid artifacts: ${missing.join(", ")}`, "MISSING");
    }
    return found;
  }

  detectStaleConflicts(): OrchestratorArtifact[] {
    return this.list().filter((a) => a.stale || (a.conflict_with && a.conflict_with.length > 0));
  }

  hydrate(artifacts: OrchestratorArtifact[]): void {
    for (const a of artifacts) {
      this.store.set(a.artifact_id, a);
      const list = this.byTask.get(a.task_id) || [];
      if (!list.includes(a.artifact_id)) list.push(a.artifact_id);
      this.byTask.set(a.task_id, list);
    }
  }
}
