import { isUsableJwtSecret } from "./jwt.js";

const PLACEHOLDER_PREFIXES = ["change_this", "your_", "changeme", "todo", "replace_me"];

export function looksLikePlaceholder(value: string | undefined | null): boolean {
  const v = value?.trim().toLowerCase() || "";
  if (!v) return true;
  return PLACEHOLDER_PREFIXES.some((p) => v === p || v.startsWith(p));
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
  const demoAuthEnabled = (env.DEMO_AUTH_ENABLED || "true").toLowerCase() !== "false";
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
    warnings.push("DEMO_AUTH_ENABLED=true — disable before any network exposure");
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
