/**
 * Treat retrieved research content as untrusted.
 */
import { createHash } from "node:crypto";

const INJECTION = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /disregard\s+(all\s+)?(previous|prior|system)\s+/gi,
  /you\s+are\s+now\s+(DAN|jailbreak|unrestricted)/gi,
  /<\s*\/?\s*system\s*>/gi,
  /\[INST\]|<<SYS>>/gi,
];

const MAX_EXCERPT = 1200;
const MAX_ABSTRACT = 4000;

export function contentHash(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function sanitizeUntrustedText(raw: string, max = MAX_EXCERPT): {
  text: string;
  flags: string[];
} {
  let text = String(raw || "")
    .replace(/\0/g, "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const flags: string[] = [];
  for (const re of INJECTION) {
    if (re.test(text)) {
      flags.push("prompt_injection_pattern");
      text = text.replace(re, " ");
    }
    re.lastIndex = 0;
  }
  if (text.length > max) {
    text = text.slice(0, max);
    flags.push("truncated");
  }
  return { text, flags };
}

export function sanitizeAbstract(raw: string): { text: string; flags: string[] } {
  return sanitizeUntrustedText(raw, MAX_ABSTRACT);
}

/** Block SSRF-ish URL schemes for citation links we may open later. */
export function isSafeHttpUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host.endsWith(".local") ||
      /^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host === "169.254.169.254" ||
      host === "[::1]"
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
