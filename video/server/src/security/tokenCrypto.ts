import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function resolveKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY?.trim() || "";
  if (raw && !raw.toLowerCase().startsWith("change_this") && !raw.toLowerCase().startsWith("your_")) {
    // Accept 64-hex (32 bytes) or arbitrary passphrase hashed to 32 bytes
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return Buffer.from(raw, "hex");
    }
    return createHash("sha256").update(raw, "utf8").digest();
  }
  // Fail closed for production persistence: derive deterministic local-only key from JWT_SECRET if usable
  const jwt = process.env.JWT_SECRET?.trim() || "";
  if (jwt.length >= 16 && !jwt.toLowerCase().startsWith("change_this")) {
    return createHash("sha256").update(`oauth-wrap:${jwt}`, "utf8").digest();
  }
  throw new Error(
    "ENCRYPTION_KEY (or usable JWT_SECRET) required to encrypt OAuth tokens at rest"
  );
}

/** Encrypt UTF-8 plaintext → base64(iv|tag|ciphertext) AES-256-GCM */
export function encryptSecret(plaintext: string): string {
  const key = resolveKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

export function decryptSecret(payload: string): string {
  const key = resolveKey();
  const buf = Buffer.from(payload, "base64");
  if (buf.length < 28) throw new Error("Invalid encrypted payload");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}
