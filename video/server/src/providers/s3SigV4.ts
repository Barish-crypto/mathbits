import { createHash, createHmac } from "node:crypto";

export interface SigV4PresignInput {
  method: string;
  endpoint: string;
  bucket: string;
  key: string;
  accessKeyId: string;
  secretAccessKey: string;
  region?: string;
  service?: string;
  expiresSec?: number;
  headers?: Record<string, string>;
  /** ISO8601 or YYYYMMDD'T'HHMMSS'Z' — defaults to now UTC */
  now?: Date;
}

function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

function sha256Hex(data: string): string {
  return createHash("sha256").update(data, "utf8").digest("hex");
}

function toAmzDate(d: Date): { amzDate: string; dateStamp: string } {
  const safe = Number.isFinite(d.getTime()) ? d : new Date();
  const iso = safe.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) =>
    `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

/**
 * Build an AWS Signature Version 4 query-string presigned URL for S3/R2-compatible PUT/GET.
 * Uses UNSIGNED-PAYLOAD (typical for browser/client uploads).
 */
export function buildS3PresignedUrl(input: SigV4PresignInput): string {
  const region = input.region || process.env.S3_REGION || "auto";
  const service = input.service || "s3";
  const expiresRaw =
    typeof input.expiresSec === "number" && Number.isFinite(input.expiresSec)
      ? input.expiresSec
      : 900;
  const expires = Math.min(Math.max(expiresRaw, 1), 604800);
  const now = input.now instanceof Date ? input.now : new Date();
  const { amzDate, dateStamp } = toAmzDate(now);

  const endpointUrl = new URL(input.endpoint);
  const host = endpointUrl.host;
  // Path-style: /bucket/key (R2 + many S3-compatible endpoints)
  const canonicalUri = `/${encodeRfc3986(input.bucket).replace(/%2F/gi, "/")}/${input.key
    .split("/")
    .map(encodeRfc3986)
    .join("/")}`;

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const signedHeaders = "host";
  const algorithm = "AWS4-HMAC-SHA256";

  const query: Record<string, string> = {
    "X-Amz-Algorithm": algorithm,
    "X-Amz-Credential": `${input.accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expires),
    "X-Amz-SignedHeaders": signedHeaders,
  };

  // Extra signed query params if provided as headers that must be query (none for basic PUT)
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((k) => `${encodeRfc3986(k)}=${encodeRfc3986(query[k])}`)
    .join("&");

  const canonicalHeaders = `host:${host}\n`;
  const payloadHash = "UNSIGNED-PAYLOAD";
  const canonicalRequest = [
    input.method.toUpperCase(),
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const stringToSign = [
    algorithm,
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmac(`AWS4${input.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");

  const finalQuery = `${canonicalQuery}&X-Amz-Signature=${signature}`;
  const base = `${endpointUrl.protocol}//${host}${canonicalUri}`;
  return `${base}?${finalQuery}`;
}

/** Exported for unit tests — produce the signing key chain. */
export function deriveSigningKey(
  secretAccessKey: string,
  dateStamp: string,
  region: string,
  service = "s3"
): Buffer {
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  return hmac(kService, "aws4_request");
}
