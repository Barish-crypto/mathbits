/**
 * Epidemic Sound MCP client — search + download (HQ) with LQ preview fallback.
 * Key: EPIDEMIC_SOUND_MCP_API_KEY or gitignored data/.epidemic_mcp_api_key
 * Portal: https://www.epidemicsound.com/account/api-keys
 */
import fs from "node:fs";
import path from "node:path";
import { getEpidemicMcpApiKey, isEpidemicConfigured } from "../providers/providerKeyFiles.js";
import { logger } from "../utils/logger.js";
import type { AudioAttribution } from "./types.js";

const DEFAULT_MCP_URL = "https://www.epidemicsound.com/a/mcp-service/mcp";
const DEFAULT_SEARCH_TERMS = [
  "epic cinematic trailer orchestral",
  "powerful trailer hybrid",
  "epic adventure drama",
];

export type EpidemicRecording = {
  id: string;
  title: string;
  bpm?: number;
  durationMs?: number;
  lqmp3Url?: string;
  artist?: string;
};

export type EpidemicTrackFile = {
  localPath: string;
  recording: EpidemicRecording;
  quality: "hq" | "preview";
};

type McpSession = { sessionId: string };

function mcpUrl(): string {
  return String(process.env.EPIDEMIC_MCP_URL || DEFAULT_MCP_URL).trim() || DEFAULT_MCP_URL;
}

function allowPreviewFallback(): boolean {
  const v = String(process.env.EPIDEMIC_ALLOW_PREVIEW ?? "1").trim().toLowerCase();
  return v !== "0" && v !== "false" && v !== "no";
}

function epidemicCacheDir(): string {
  const fromEnv = String(process.env.EPIDEMIC_MUSIC_CACHE_DIR || "").trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.resolve(process.cwd(), "data", "music", "epidemic");
}

function searchTerms(): string[] {
  const raw = String(process.env.EPIDEMIC_SEARCH_TERMS || "").trim();
  if (raw) {
    return raw
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return DEFAULT_SEARCH_TERMS.slice();
}

function parseSseOrJson(text: string): unknown {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) return JSON.parse(trimmed);
  const dataLines = text
    .split(/\r?\n/)
    .filter((l) => l.startsWith("data:"))
    .map((l) => l.slice(5).trim())
    .filter((l) => l.startsWith("{"));
  if (!dataLines.length) throw new Error("Epidemic MCP: empty SSE payload");
  return JSON.parse(dataLines[dataLines.length - 1]!);
}

async function mcpPost(
  body: unknown,
  sessionId?: string
): Promise<{ status: number; headers: Headers; text: string }> {
  const key = getEpidemicMcpApiKey();
  if (!key) throw new Error("EPIDEMIC_SOUND_MCP_API_KEY not configured");
  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "User-Agent": "MathBits/0.1",
  };
  if (sessionId) headers["Mcp-Session-Id"] = sessionId;
  const res = await fetch(mcpUrl(), { method: "POST", headers, body: JSON.stringify(body) });
  return { status: res.status, headers: res.headers, text: await res.text() };
}

async function openSession(): Promise<McpSession> {
  const init = await mcpPost({
    jsonrpc: "2.0",
    id: 0,
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "mathbits", version: "0.1.0" },
    },
  });
  if (init.status >= 400) {
    throw new Error(`Epidemic MCP initialize HTTP ${init.status}`);
  }
  const sessionId = init.headers.get("mcp-session-id") || "";
  if (!sessionId) throw new Error("Epidemic MCP missing Mcp-Session-Id");
  await mcpPost({ jsonrpc: "2.0", method: "notifications/initialized", params: {} }, sessionId);
  return { sessionId };
}

async function callTool(
  session: McpSession,
  name: string,
  args: Record<string, unknown>,
  id: number
): Promise<unknown> {
  const res = await mcpPost(
    { jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } },
    session.sessionId
  );
  if (res.status >= 400) {
    throw new Error(`Epidemic MCP ${name} HTTP ${res.status}`);
  }
  const body = parseSseOrJson(res.text) as {
    result?: { content?: Array<{ type?: string; text?: string }>; isError?: boolean };
    error?: { message?: string };
  };
  if (body?.error?.message) throw new Error(`Epidemic MCP ${name}: ${body.error.message}`);
  const text = body?.result?.content?.[0]?.text;
  if (!text) throw new Error(`Epidemic MCP ${name}: empty tool result`);
  if (body?.result?.isError) {
    let detail = text;
    try {
      const parsed = JSON.parse(text) as { errors?: Array<{ message?: string }> };
      detail = parsed.errors?.[0]?.message || text;
    } catch {
      /* keep raw */
    }
    throw new Error(`Epidemic MCP ${name}: ${detail}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function mapRecording(node: unknown): EpidemicRecording | null {
  const rec = (node as { recording?: Record<string, unknown> })?.recording;
  if (!rec || typeof rec.id !== "string" || typeof rec.title !== "string") return null;
  const audio = rec.audioFile as { durationInMilliseconds?: number; lqmp3Url?: string } | undefined;
  const credits = Array.isArray(rec.credits) ? rec.credits : [];
  const main = credits.find(
    (c: { role?: string; artist?: { name?: string } }) => c?.role === "MAIN_ARTIST"
  ) as { artist?: { name?: string } } | undefined;
  return {
    id: rec.id,
    title: rec.title,
    bpm: typeof rec.bpm === "number" ? rec.bpm : undefined,
    durationMs: audio?.durationInMilliseconds,
    lqmp3Url: typeof audio?.lqmp3Url === "string" ? audio.lqmp3Url : undefined,
    artist: main?.artist?.name,
  };
}

export async function searchEpidemicRecordings(
  term: string,
  opts?: { session?: McpSession }
): Promise<EpidemicRecording[]> {
  const session = opts?.session || (await openSession());
  const payload = (await callTool(
    session,
    "SearchRecordings",
    { query: { term } },
    1
  )) as {
    data?: { recordings?: { nodes?: unknown[] } };
    errors?: Array<{ message?: string }>;
  };
  if (payload?.errors?.[0]?.message) {
    throw new Error(`SearchRecordings: ${payload.errors[0].message}`);
  }
  const nodes = payload?.data?.recordings?.nodes || [];
  return nodes.map(mapRecording).filter((r): r is EpidemicRecording => !!r);
}

async function downloadRecordingUrl(session: McpSession, id: string): Promise<string | null> {
  try {
    const payload = (await callTool(
      session,
      "DownloadRecording",
      { id, options: { fileType: "MP3", stemType: "FULL" } },
      2
    )) as {
      data?: { recordingDownload?: { assetUrl?: string } };
      errors?: Array<{ message?: string; extensions?: { code?: string } }>;
    };
    const url = payload?.data?.recordingDownload?.assetUrl;
    if (typeof url === "string" && url.startsWith("http")) return url;
    const err = payload?.errors?.[0];
    if (err?.extensions?.code === "FORBIDDEN" || /permission|forbidden/i.test(err?.message || "")) {
      return null;
    }
    if (err?.message) throw new Error(err.message);
    return null;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/permission|forbidden/i.test(msg)) return null;
    throw e;
  }
}

async function fetchAudioToFile(url: string, destPath: string): Promise<void> {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const res = await fetch(url, { headers: { "User-Agent": "MathBits/0.1" } });
  if (!res.ok) throw new Error(`Epidemic audio download HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 2000) throw new Error("Epidemic audio download too small");
  const tmp = `${destPath}.part`;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, destPath);
}

export function epidemicAttribution(
  rec: EpidemicRecording,
  quality: "hq" | "preview"
): AudioAttribution {
  return {
    provider: "epidemic_sound",
    title: rec.title,
    author: rec.artist || "Epidemic Sound",
    license:
      quality === "hq"
        ? "Epidemic Sound subscription license — credit composers as required by plan"
        : "Epidemic Sound LQ preview via MCP — upgrade subscription for HQ DownloadRecording; verify publish rights",
    commercialUse: quality === "hq",
    sourceUrl: `https://www.epidemicsound.com/track/${rec.id}/`,
    fetchedAt: new Date().toISOString(),
  };
}

/** Search + cache one epic track; prefers HQ DownloadRecording, else LQ preview. */
export async function resolveEpidemicTrackFile(opts?: {
  terms?: string[];
  cacheDir?: string;
}): Promise<EpidemicTrackFile | null> {
  if (!isEpidemicConfigured()) return null;
  const terms = opts?.terms?.length ? opts.terms : searchTerms();
  const cacheDir = opts?.cacheDir || epidemicCacheDir();
  fs.mkdirSync(cacheDir, { recursive: true });

  const session = await openSession();
  let lastErr: unknown;
  for (const term of terms) {
    try {
      const hits = await searchEpidemicRecordings(term, { session });
      for (const rec of hits.slice(0, 8)) {
        const cachedHq = path.join(cacheDir, `${rec.id}.mp3`);
        const cachedPrev = path.join(cacheDir, `${rec.id}.preview.mp3`);
        if (fs.existsSync(cachedHq) && fs.statSync(cachedHq).size > 2000) {
          return { localPath: cachedHq, recording: rec, quality: "hq" };
        }
        if (
          allowPreviewFallback() &&
          fs.existsSync(cachedPrev) &&
          fs.statSync(cachedPrev).size > 2000
        ) {
          return { localPath: cachedPrev, recording: rec, quality: "preview" };
        }

        const hqUrl = await downloadRecordingUrl(session, rec.id);
        if (hqUrl) {
          await fetchAudioToFile(hqUrl, cachedHq);
          return { localPath: cachedHq, recording: rec, quality: "hq" };
        }

        if (allowPreviewFallback() && rec.lqmp3Url) {
          await fetchAudioToFile(rec.lqmp3Url, cachedPrev);
          return { localPath: cachedPrev, recording: rec, quality: "preview" };
        }
      }
    } catch (e) {
      lastErr = e;
      logger.warn("Epidemic search term failed", {
        term,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }
  if (lastErr) {
    logger.warn("Epidemic resolve failed", {
      error: lastErr instanceof Error ? lastErr.message : String(lastErr),
    });
  }
  return null;
}

export { isEpidemicConfigured, getEpidemicMcpApiKey };
