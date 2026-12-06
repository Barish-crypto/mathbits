import { logger } from "../utils/logger.js";
import fs from "node:fs";
import path from "node:path";
import { positiveIntOr } from "../utils/finiteNumber.js";
import {
  isUsableSecret,
  ProviderNotConfiguredError,
  resolveProviderMode,
  withRetryAndTimeout,
  type ProviderMode,
} from "./providerUtils.js";
import { buildS3PresignedUrl } from "./s3SigV4.js";

export interface UploadResult {
  url: string;
  provider: string;
  size: number;
  mode: ProviderMode;
}

export class StorageProvider {
  private endpoint: string;
  private accessKey: string;
  private secretKey: string;
  private bucket: string;
  private region: string;
  private mode: ProviderMode;

  constructor() {
    this.endpoint = process.env.S3_ENDPOINT || "";
    this.accessKey = process.env.S3_ACCESS_KEY || "";
    this.secretKey = process.env.S3_SECRET_KEY || "";
    this.bucket = process.env.S3_BUCKET || "ai-reel-factory";
    this.region = process.env.S3_REGION || "auto";
    // STORAGE_PROVIDER=local|mock → local filesystem; real requires S3 creds
    const raw = (process.env.STORAGE_PROVIDER || "").toLowerCase();
    if (raw === "local" || raw === "mock") {
      this.mode = "mock";
    } else {
      this.mode = resolveProviderMode("STORAGE_PROVIDER");
    }
  }

  getMode(): ProviderMode {
    return this.mode;
  }

  isConfigured(): boolean {
    return (
      isUsableSecret(this.endpoint) &&
      isUsableSecret(this.accessKey) &&
      isUsableSecret(this.secretKey)
    );
  }

  private uploadLocal(fileData: Buffer, key: string, reason: string): UploadResult {
    logger.info("StorageProvider local write", { key, reason, bytes: fileData.length });
    const safeKey = key.replace(/\\/g, "/");
    const filePath = path.join(process.cwd(), "outputs", ...safeKey.split("/"));
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, fileData);
    return {
      url: filePath,
      provider: "local",
      size: fileData.length,
      mode: "mock",
    };
  }

  async upload(fileData: Buffer, key: string, contentType: string): Promise<UploadResult> {
    if (this.mode === "mock") {
      return this.uploadLocal(fileData, key, "explicit mock/local mode");
    }

    if (!this.isConfigured()) {
      throw new ProviderNotConfiguredError(
        "storage",
        "S3_ENDPOINT/S3_ACCESS_KEY/S3_SECRET_KEY missing/placeholder. Set real values or STORAGE_PROVIDER=local|mock."
      );
    }

    logger.info("StorageProvider S3 upload (SigV4)", {
      key,
      contentType,
      bucket: this.bucket,
      region: this.region,
    });
    try {
      return await withRetryAndTimeout(
        async (signal) => {
          const presignedUrl = this.getPresignedUploadUrl(key, contentType);
          const response = await fetch(presignedUrl, {
            method: "PUT",
            headers: { "Content-Type": contentType },
            body: fileData as BodyInit,
            signal,
          });

          if (!response.ok) {
            throw new Error(`Upload failed: ${response.status}`);
          }

          const publicUrl = `${this.endpoint.replace(/\/$/, "")}/${this.bucket}/${key}`;
          return {
            url: publicUrl,
            provider: "s3",
            size: fileData.length,
            mode: "real" as const,
          };
        },
        {
          retries: positiveIntOr(process.env.STORAGE_RETRIES, 2),
          timeoutMs: positiveIntOr(process.env.STORAGE_TIMEOUT_MS, 60_000),
          label: "storage:upload",
        }
      );
    } catch (e) {
      const allowFallback = (process.env.STORAGE_LOCAL_FALLBACK || "").toLowerCase() === "true";
      logger.error("S3 upload failed", {
        error: e instanceof Error ? e.message : String(e),
        key,
        allowFallback,
      });
      if (allowFallback) {
        return this.uploadLocal(fileData, key, "fallback after S3 failure");
      }
      throw e;
    }
  }

  /** AWS SigV4 query-string presigned PUT URL (S3/R2 compatible). */
  getPresignedUploadUrl(key: string, _contentType: string): string {
    return buildS3PresignedUrl({
      method: "PUT",
      endpoint: this.endpoint,
      bucket: this.bucket,
      key,
      accessKeyId: this.accessKey,
      secretAccessKey: this.secretKey,
      region: this.region,
      expiresSec: positiveIntOr(process.env.S3_PRESIGN_EXPIRES_SEC, 900),
    });
  }
}

export const storageProvider = new StorageProvider();
