/**
 * Hydrate optional free-provider API keys from gitignored local files.
 * Mirrors FreeLLM key-file pattern — never log full values.
 */
import fs from "node:fs";
import path from "node:path";
import { isUsableSecret } from "./providerUtils.js";

function candidateFiles(envName: string, fileName: string): string[] {
  return [
    process.env[`${envName}_FILE`],
    path.resolve(process.cwd(), "data", fileName),
    path.resolve(process.cwd(), "server", "data", fileName),
    path.resolve("C:/Project/video/server/data", fileName),
  ].filter(Boolean) as string[];
}

/** Read key from env or local untracked file; hydrate process.env on hit. */
export function loadProviderKeyFromFile(envName: string, fileName: string): string | undefined {
  const fromEnv = process.env[envName];
  if (isUsableSecret(fromEnv)) return fromEnv!.trim();

  for (const file of candidateFiles(envName, fileName)) {
    try {
      if (!fs.existsSync(file)) continue;
      const k = fs.readFileSync(file, "utf8").trim();
      if (isUsableSecret(k)) {
        process.env[envName] = k;
        return k;
      }
    } catch {
      /* ignore unreadable */
    }
  }
  return undefined;
}

export function getPixabayApiKey(): string | undefined {
  return loadProviderKeyFromFile("PIXABAY_API_KEY", ".pixabay_api_key");
}

export function getPexelsApiKey(): string | undefined {
  return loadProviderKeyFromFile("PEXELS_API_KEY", ".pexels_api_key");
}

/** Epidemic Sound MCP account API key (https://www.epidemicsound.com/account/api-keys). */
export function getEpidemicMcpApiKey(): string | undefined {
  return (
    loadProviderKeyFromFile("EPIDEMIC_SOUND_MCP_API_KEY", ".epidemic_mcp_api_key") ||
    loadProviderKeyFromFile("EPIDEMIC_API_KEY", ".epidemic_mcp_api_key")
  );
}

export function isEpidemicConfigured(): boolean {
  return !!getEpidemicMcpApiKey();
}
