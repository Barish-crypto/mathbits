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
 * True for loopback bind hosts / remote addresses:
 * `localhost`, `127.0.0.0/8`, `::1`, and IPv4-mapped `::ffff:127.x.x.x`.
 * Anything else (0.0.0.0, ::, LAN IPs, hostnames, empty) is **not** loopback.
 */
export function isLoopbackAddress(address: string | undefined | null): boolean {
  let a = (address || "").trim().toLowerCase();
  if (!a) return false;
  if (a.startsWith("[") && a.endsWith("]")) a = a.slice(1, -1);
  const zone = a.indexOf("%");
  if (zone >= 0) a = a.slice(0, zone);
  if (a.startsWith("::ffff:")) a = a.slice("::ffff:".length);
  if (a === "localhost" || a === "::1") return true;
  const m = /^127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(a);
  return !!m && m.slice(1).every((octet) => Number(octet) <= 255);
}

/**
 * Bind host for the API server. Defaults to loopback so a native local run
 * is never LAN-reachable by accident; set HOST=0.0.0.0 explicitly to expose.
 */
export function resolveBindHost(env: NodeJS.ProcessEnv = process.env): string {
  return env.HOST?.trim() || "127.0.0.1";
}

/** True when the effective bind host (HOST env or the loopback default) is loopback-only. */
export function isLoopbackBindHost(env: NodeJS.ProcessEnv = process.env): boolean {
  return isLoopbackAddress(resolveBindHost(env));
}

/**
 * Demo JWT mint gate for POST /api/auth/token.
 * - Explicit DEMO_AUTH_ENABLED=true|false always wins.
 * - Production (NODE_ENV=production or PRODUCTION=true): default **false**.
 * - Non-loopback HOST (LAN-exposed bind): default **false** — a public mint
 *   endpoint must never appear just because the server was exposed.
 * - Local/dev on loopback: default **true** (owner mint OK for dashboard bootstrap).
 * The mint handler additionally rejects non-loopback remote addresses.
 */
export function isDemoAuthEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = env.DEMO_AUTH_ENABLED;
  if (raw !== undefined && String(raw).trim() !== "") {
    return String(raw).trim().toLowerCase() === "true";
  }
  if (isProductionEnv(env)) return false;
  if (!isLoopbackBindHost(env)) return false;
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
    if (prod) {
      warnings.push("DEMO_AUTH_ENABLED explicitly true in production — public demo mint is on");
    } else if (!isLoopbackBindHost(env)) {
      warnings.push(
        "DEMO_AUTH_ENABLED explicitly true with non-loopback HOST — demo mint stays loopback-only, disable it before any network exposure"
      );
    }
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
