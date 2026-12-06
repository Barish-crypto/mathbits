/**
 * prompts.chat MCP API key hydration — gitignored file / env only.
 * Never log or return the full key; fingerprint only (pchat_f0fe…d4).
 */
import fs from "node:fs";
import path from "node:path";
import { isUsableSecret } from "../providers/providerUtils.js";

export const PROMPTS_KEY_FILENAME = ".prompts_chat_mcp_key";
export const PROMPTS_KEY_ENV = "PROMPTS_API_KEY";

function candidateKeyFiles(): string[] {
  return [
    process.env.PROMPTS_API_KEY_FILE,
    path.resolve(process.cwd(), "data", PROMPTS_KEY_FILENAME),
    path.resolve(process.cwd(), "server", "data", PROMPTS_KEY_FILENAME),
    path.resolve("C:/Project/video/server/data", PROMPTS_KEY_FILENAME),
  ].filter(Boolean) as string[];
}

/** Safe fingerprint: prefix…suffix — never the full secret. */
export function fingerprintPromptsKey(key: string): string {
  const k = key.trim();
  if (k.length < 12) return "pchat_****";
  return `${k.slice(0, 10)}…${k.slice(-2)}`;
}

/** Load key from env or gitignored local file; hydrate process.env on hit. */
export function getPromptsApiKey(): string | undefined {
  const fromEnv = process.env[PROMPTS_KEY_ENV];
  if (isUsableSecret(fromEnv)) return fromEnv!.trim();

  for (const file of candidateKeyFiles()) {
    try {
      if (!fs.existsSync(file)) continue;
      const k = fs.readFileSync(file, "utf8").trim();
      if (isUsableSecret(k) && k.startsWith("pchat_")) {
        process.env[PROMPTS_KEY_ENV] = k;
        return k;
      }
    } catch {
      /* ignore unreadable */
    }
  }
  return undefined;
}

export function promptsKeyStatus(): {
  present: boolean;
  fingerprint?: string;
  source: "env" | "file" | "none";
} {
  const fromEnv = process.env[PROMPTS_KEY_ENV];
  if (isUsableSecret(fromEnv) && fromEnv!.trim().startsWith("pchat_")) {
    return {
      present: true,
      fingerprint: fingerprintPromptsKey(fromEnv!),
      source: "env",
    };
  }
  const loaded = getPromptsApiKey();
  if (loaded) {
    return {
      present: true,
      fingerprint: fingerprintPromptsKey(loaded),
      source: "file",
    };
  }
  return { present: false, source: "none" };
}
