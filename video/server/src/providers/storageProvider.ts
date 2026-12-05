import { logger } from "../utils/logger.js";
import fs from "node:fs";
import path from "node:path";
import { createHmac } from "node:crypto";
import {
  isUsableSecret,
  ProviderNotConfiguredError,
  resolveProviderMode,
  withRetryAndTimeout,
  type ProviderMode,
} from "./providerUtils.js";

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
  private mode: ProviderMode;

  constructor() {
    this.endpoint = process.env.S3_ENDPOINT || "";
    this.accessKey = process.env.S3_ACCESS_KEY || "";
    this.secretKey = process.env.S3_SECRET_KEY || "";
    this.bucket = process.env.S3_BUCKET || "ai-reel-factory";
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

    logger.info("StorageProvider S3 upload", { key, contentType, bucket: this.bucket });
    try {
      return await withRetryAndTimeout(
        async (signal) => {
          const presignedUrl = await this.getPresignedUploadUrl(key, contentType);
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
          retries: Number(process.env.STORAGE_RETRIES || 2),
          timeoutMs: Number(process.env.STORAGE_TIMEOUT_MS || 60_000),
          label: "storage:upload",
        }
      );
    } catch (e) {
      // Real mode: do not silently claim S3 success. Only fall back if explicitly allowed.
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

  private async getPresignedUploadUrl(key: string, contentType: string): Promise<string> {
    const timestamp = new Date().toISOString();
    const stringToSign = `PUT\n${contentType}\n${timestamp}\n/${this.bucket}/${key}`;
    const signature = this.getSignature(stringToSign);

    const url = new URL(this.endpoint);
    url.pathname = `/${this.bucket}/${key}`;
    url.searchParams.set("X-Amz-Date", timestamp);
    url.searchParams.set("X-Amz-Algorithm", "AWS4-HMAC-SHA256");
    url.searchParams.set("X-Amz-Credential", `${this.accessKey}/${this.getScope()}`);
    url.searchParams.set("X-Amz-Signature", signature);

    return url.toString();
  }

  private getSignature(stringToSign: string): string {
    return createHmac("sha256", this.secretKey).update(stringToSign).digest("hex");
  }

  private getScope(): string {
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    return `${date}/auto/s3/aws4_request`;
  }
}

export const storageProvider = new StorageProvider();
