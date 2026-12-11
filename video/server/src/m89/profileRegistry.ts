/**
 * M8.9 — Export Profile Registry
 *
 * Reusable format profiles (TikTok Vertical, YouTube Landscape, Interactive Web,
 * Offline Package, Classroom Presentation, Scientific Report) with safe CRUD,
 * overwrite confirmation guard, duplication, and default restoration.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { M89ExportFormatId, M89ExportOptions, M89ExportProfile } from "./types.js";
import { getM89Format, validateFormatOptions } from "./formatRegistry.js";

function buildDefaultProfiles(): M89ExportProfile[] {
  const now = new Date("2026-12-10T00:00:00.000Z").toISOString();
  return [
    {
      profileId: "prof_tiktok_vertical",
      name: "TikTok Vertical Video Full HD (9:16)",
      description: "Full HD 9:16 vertical MP4 (1080x1920, 60fps) with synchronized audio & SRT subtitles.",
      formatId: "video_mp4",
      options: { aspectRatio: "9:16", width: 1080, height: 1920, fps: 60, bitrateKbps: 5500, includeAudio: true, includeSubtitles: true },
      isDefault: true,
      ownerId: "system",
      createdAt: now,
      updatedAt: now,
    },
    {
      profileId: "prof_youtube_landscape",
      name: "YouTube Landscape Video Full HD (16:9)",
      description: "Full HD 16:9 landscape MP4 (1920x1080, 60fps) with audio & SRT subtitles.",
      formatId: "video_mp4",
      options: { aspectRatio: "16:9", width: 1920, height: 1080, fps: 60, bitrateKbps: 6000, includeAudio: true, includeSubtitles: true },
      isDefault: true,
      ownerId: "system",
      createdAt: now,
      updatedAt: now,
    },
    {
      profileId: "prof_square_social",
      name: "Square Social Video Full HD (1:1)",
      description: "Full HD 1:1 square MP4 (1080x1080, 60fps) for feed embeds.",
      formatId: "video_mp4",
      options: { aspectRatio: "1:1", width: 1080, height: 1080, fps: 60, bitrateKbps: 4500, includeAudio: true, includeSubtitles: true },
      isDefault: true,
      ownerId: "system",
      createdAt: now,
      updatedAt: now,
    },
    {
      profileId: "prof_interactive_web",
      name: "Interactive Web Experience",
      description: "Portable HTML5/JS/SVG interactive web bundle runnable without a dev server.",
      formatId: "interactive_web",
      options: { includeAudio: true, includeSubtitles: true, includeQualityReport: true },
      isDefault: true,
      ownerId: "system",
      createdAt: now,
      updatedAt: now,
    },
    {
      profileId: "prof_offline_edu",
      name: "Offline Educational Package",
      description: "Self-contained zero-network interactive web package with explicit offline compatibility report.",
      formatId: "standalone_offline",
      options: { includeAudio: true, includeSubtitles: true, includeQualityReport: true },
      isDefault: true,
      ownerId: "system",
      createdAt: now,
      updatedAt: now,
    },
    {
      profileId: "prof_classroom_pptx",
      name: "Classroom Presentation (.pptx)",
      description: "Editable Office Open XML slide deck with learning objectives, equations, and scene summaries.",
      formatId: "presentation_pptx",
      options: { includeQualityReport: true },
      isDefault: true,
      ownerId: "system",
      createdAt: now,
      updatedAt: now,
    },
    {
      profileId: "prof_scientific_pdf",
      name: "Scientific Report (.pdf)",
      description: "Multi-page PDF 1.4 educational & scientific report with verified experiment outputs.",
      formatId: "document_pdf",
      options: { includeQualityReport: true },
      isDefault: true,
      ownerId: "system",
      createdAt: now,
      updatedAt: now,
    },
    {
      profileId: "prof_educational_html",
      name: "Print-Ready Educational Report (.html)",
      description: "Self-contained HTML5 report with embedded SVG diagrams & print page breaks.",
      formatId: "document_html",
      options: { includeQualityReport: true },
      isDefault: true,
      ownerId: "system",
      createdAt: now,
      updatedAt: now,
    },
    {
      profileId: "prof_structured_pkg",
      name: "Structured Experience Package",
      description: "Versioned m8.9.package.v1 canonical archive with SHA-256 manifest.",
      formatId: "structured_package",
      options: { includeAudio: true, includeSubtitles: true, includeQualityReport: true },
      isDefault: true,
      ownerId: "system",
      createdAt: now,
      updatedAt: now,
    },
    {
      profileId: "prof_source_assets",
      name: "Source & Asset Reproducibility Archive",
      description: "Portable source assets, dependency manifest, licenses & reproduction guide.",
      formatId: "source_asset_package",
      options: { includeAudio: true, includeSubtitles: true, includeQualityReport: true },
      isDefault: true,
      ownerId: "system",
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export class M89ExportProfileRegistry {
  private profiles = new Map<string, M89ExportProfile>();
  private readonly storePath?: string;

  constructor(storePath?: string) {
    this.storePath = storePath;
    this.restoreDefaults();
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!this.storePath || !fs.existsSync(this.storePath)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.storePath, "utf8")) as M89ExportProfile[];
      if (Array.isArray(parsed)) {
        for (const p of parsed) {
          if (p && p.profileId && p.formatId) {
            this.profiles.set(p.profileId, p);
          }
        }
      }
    } catch {
      /* ignore corrupt store */
    }
  }

  private persist(): void {
    if (!this.storePath) return;
    fs.mkdirSync(path.dirname(this.storePath), { recursive: true });
    fs.writeFileSync(this.storePath, JSON.stringify([...this.profiles.values()], null, 2), "utf8");
  }

  list(ownerId?: string): M89ExportProfile[] {
    return [...this.profiles.values()]
      .filter((p) => p.isDefault || !ownerId || p.ownerId === ownerId || p.ownerId === "system")
      .map((p) => structuredClone(p));
  }

  get(profileId: string): M89ExportProfile | undefined {
    const p = this.profiles.get(profileId);
    return p ? structuredClone(p) : undefined;
  }

  saveProfile(params: {
    profileId?: string;
    name: string;
    description?: string;
    formatId: M89ExportFormatId;
    options?: M89ExportOptions;
    ownerId: string;
    confirmOverwrite?: boolean;
  }): M89ExportProfile {
    const fmt = getM89Format(params.formatId);
    if (!fmt) throw new Error(`UNSUPPORTED_FORMAT: Format "${params.formatId}" does not exist.`);
    const validatedOptions = validateFormatOptions(params.formatId, params.options);
    const id = params.profileId?.trim() || `prof_usr_${crypto.randomBytes(4).toString("hex")}`;

    const existing = this.profiles.get(id);
    if (existing) {
      if (existing.isDefault) {
        throw new Error(`PROFILE_PROTECTED: Default profile "${id}" cannot be overwritten; duplicate it instead.`);
      }
      if (existing.ownerId !== params.ownerId) {
        throw new Error(`PERMISSION_DENIED: Cannot overwrite another user's profile "${id}".`);
      }
      if (!params.confirmOverwrite) {
        throw new Error(`OVERWRITE_CONFIRMATION_REQUIRED: Profile "${id}" already exists; pass confirmOverwrite=true to update.`);
      }
    }

    const now = new Date().toISOString();
    const profile: M89ExportProfile = {
      profileId: id,
      name: params.name.trim() || `${fmt.displayName} Custom`,
      description: params.description?.trim() ?? "",
      formatId: params.formatId,
      options: validatedOptions,
      isDefault: false,
      ownerId: params.ownerId,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.profiles.set(id, profile);
    this.persist();
    return structuredClone(profile);
  }

  duplicateProfile(sourceProfileId: string, ownerId: string, newName?: string): M89ExportProfile {
    const src = this.profiles.get(sourceProfileId);
    if (!src) throw new Error(`RESOURCE_NOT_FOUND: Profile "${sourceProfileId}" not found.`);
    return this.saveProfile({
      name: newName?.trim() || `${src.name} (Copy)`,
      description: src.description,
      formatId: src.formatId,
      options: structuredClone(src.options),
      ownerId,
    });
  }

  deleteProfile(profileId: string, ownerId: string, isAdmin = false): boolean {
    const existing = this.profiles.get(profileId);
    if (!existing) return false;
    if (existing.isDefault) {
      throw new Error(`PROFILE_PROTECTED: Default profile "${profileId}" cannot be deleted.`);
    }
    if (!isAdmin && existing.ownerId !== ownerId) {
      throw new Error(`PERMISSION_DENIED: Cannot delete another user's profile "${profileId}".`);
    }
    const ok = this.profiles.delete(profileId);
    this.persist();
    return ok;
  }

  restoreDefaults(): M89ExportProfile[] {
    for (const def of buildDefaultProfiles()) {
      this.profiles.set(def.profileId, def);
    }
    this.persist();
    return this.list();
  }
}
