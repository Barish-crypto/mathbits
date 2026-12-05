import { isUsableJwtSecret } from "./jwt.js";

const PLACEHOLDER_PREFIXES = ["change_this", "your_", "changeme", "todo", "replace_me"];

export function looksLikePlaceholder(value: string | undefined | null): boolean {
  const v = value?.trim().toLowerCase() || "";
  if (!v) return true;
  return PLACEHOLDER_PREFIXES.some((p) => v === p || v.startsWith(p));
}

/** True when NODE_ENV=production or PRODUCTION=true (case-insensitive). */
export function isProductionEnv(env: NodeJS.ProcessEnv = process.env): boolean {
  const nodeEnv = (env.NODE_ENV || "").trim().toLowerCase();
  if (nodeEnv === "production") return true;
  const productionFlag = (env.PRODUCTION || "").trim().toLowerCase();
  return productionFlag === "true" || productionFlag === "1";
}

/**
 * Demo JWT mint gate for POST /api/auth/token.
 * - Explicit DEMO_AUTH_ENABLED=true|false always wins.
 * - Production (NODE_ENV=production or PRODUCTION=true): default **false**.
 * - Local/dev: default **true** (owner mint OK for dashboard bootstrap).
 */
export function isDemoAuthEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = env.DEMO_AUTH_ENABLED;
  if (raw !== undefined && String(raw).trim() !== "") {
    return String(raw).trim().toLowerCase() === "true";
  }
  if (isProductionEnv(env)) return false;
  return true;
}

/** Prefer 64-hex ENCRYPTION_KEY; reject obvious placeholders. */
export function isUsableEncryptionKey(value: string | undefined | null): boolean {
  const raw = value?.trim() || "";
  if (!raw || looksLikePlaceholder(raw)) return false;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return true;
  // Passphrase form: require length ≥ 16 and not a placeholder
  return raw.length >= 16;
}

export interface SecretsAudit {
  jwtSecretOk: boolean;
  encryptionKeyOk: boolean;
  demoAuthEnabled: boolean;
  authRequired: boolean;
  warnings: string[];
}

/** Process-local secret hygiene check — never returns secret values. */
export function auditSecrets(env: NodeJS.ProcessEnv = process.env): SecretsAudit {
  const warnings: string[] = [];
  const authRequired = (env.AUTH_REQUIRED || "true").toLowerCase() !== "false";
  const demoAuthEnabled = isDemoAuthEnabled(env);
  const jwtSecretOk = isUsableJwtSecret(env.JWT_SECRET);
  const encryptionKeyOk = isUsableEncryptionKey(env.ENCRYPTION_KEY);

  if (authRequired && !jwtSecretOk) {
    warnings.push("JWT_SECRET missing/placeholder while AUTH_REQUIRED=true");
  }
  if (!encryptionKeyOk) {
    if (jwtSecretOk) {
      warnings.push("ENCRYPTION_KEY unset/placeholder — OAuth tokens wrap via JWT_SECRET derivation");
    } else {
      warnings.push("ENCRYPTION_KEY and JWT_SECRET unusable — OAuth at-rest encryption will fail");
    }
  }
  if (demoAuthEnabled && authRequired) {
    const prod = isProductionEnv(env);
    warnings.push(
      prod
        ? "DEMO_AUTH_ENABLED explicitly true in production — public demo mint is on"
        : "DEMO_AUTH_ENABLED=true — disable before any network exposure"
    );
  }
  const demoAllowAdmin = (env.DEMO_AUTH_ALLOW_ADMIN || "false").toLowerCase() === "true";
  if (demoAllowAdmin) {
    warnings.push(
      "DEMO_AUTH_ALLOW_ADMIN=true — demo mint can issue admin (cross-tenant); local break-glass only"
    );
  }
  if ((env.CORS_ORIGIN || "").trim() === "*") {
    warnings.push("CORS_ORIGIN=* is explicit wildcard — prefer a concrete origin");
  }

  return { jwtSecretOk, encryptionKeyOk, demoAuthEnabled, authRequired, warnings };
}
