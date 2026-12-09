import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";
import { finiteOr } from "../utils/finiteNumber.js";

export interface JwtPayload {
  sub: string;
  email?: string;
  role?: "owner" | "admin" | "viewer";
  iat?: number;
  exp?: number;
  [key: string]: unknown;
}

function base64url(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64url");
}

function decodeBase64urlJson(part: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
}

export function isUsableJwtSecret(secret: string | undefined | null): boolean {
  const value = secret?.trim() || "";
  if (value.length < 16) return false;
  const lower = value.toLowerCase();
  if (lower.startsWith("change_this")) return false;
  if (lower === "changeme") return false;
  if (lower.startsWith("your_")) return false;
  return true;
}

/** Resolve JWT signing secret. Throws if AUTH requires a real secret and none is configured. */
export function resolveJwtSecret(options?: { allowEphemeral?: boolean }): string {
  const fromEnv = process.env.JWT_SECRET?.trim();
  if (isUsableJwtSecret(fromEnv)) return fromEnv!;

  if (options?.allowEphemeral || process.env.JWT_ALLOW_EPHEMERAL === "true") {
    const generated = randomBytes(32).toString("hex");
    process.env.JWT_SECRET = generated;
    return generated;
  }

  throw new Error(
    "JWT_SECRET missing or placeholder. Set a secret ≥16 chars (not change_this*/your_*/changeme)."
  );
}

export function signJwt(
  payload: Omit<JwtPayload, "iat" | "exp">,
  secret: string,
  expiresInSec = finiteOr(process.env.JWT_EXPIRES_SEC, 86_400)
): string {
  const ttl = Math.max(60, Math.floor(finiteOr(expiresInSec, 86_400)));
  const header = { alg: "HS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const body = {
    ...payload,
    iat: now,
    exp: now + ttl,
  } as JwtPayload;
  const encodedHeader = base64url(JSON.stringify(header));
  const encodedPayload = base64url(JSON.stringify(body));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = createHmac("sha256", secret).update(signingInput).digest("base64url");
  return `${signingInput}.${signature}`;
}

export function verifyJwt(token: string, secret: string): JwtPayload {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid JWT format");
  }
  const [encodedHeader, encodedPayload, signature] = parts;
  const header = decodeBase64urlJson(encodedHeader);
  if (header.alg !== "HS256") {
    throw new Error(`Unsupported JWT alg: ${String(header.alg)}`);
  }

  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const expected = createHmac("sha256", secret).update(signingInput).digest("base64url");
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    throw new Error("Invalid JWT signature");
  }

  const payload = decodeBase64urlJson(encodedPayload) as JwtPayload;
  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number") {
    throw new Error("JWT missing exp");
  }
  if (!Number.isFinite(payload.exp)) {
    throw new Error("JWT exp must be finite");
  }
  if (payload.exp < now) {
    throw new Error("JWT expired");
  }
  if (!payload.sub || typeof payload.sub !== "string") {
    throw new Error("JWT missing sub");
  }
  return payload;
}
