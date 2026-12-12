/**
 * M8.11 — Vision QA (optional; paid Grok/xAI OFF by default)
 *
 * Cost control: xAI/Grok Vision does NOT run just because a key exists.
 * - Default: disabled (local layout QA + Unified Verifier remain free).
 * - Free local: LOCAL_VISION_FALLBACK=1 (Ollama).
 * - Paid xAI: M811_XAI_VISION_PAID=1 + usable XAI_API_KEY (explicit opt-in only).
 * Does not log secrets. Skips honestly when disabled / no provider / fetch fails.
 */
import fs from "node:fs";
import path from "node:path";
import { isUsableSecret } from "../providers/providerUtils.js";

export type GrokVisionFindingSeverity = "High" | "Medium" | "Low";

export interface GrokVisionFinding {
  severity: GrokVisionFindingSeverity;
  category: "subtitle" | "diagram" | "localization" | "numeric" | "layout" | "other";
  location: string;
  finding: string;
}

export interface M811GrokVisionQaResult {
  status: "PASSED" | "WARN" | "BLOCKED" | "SKIPPED";
  model: string;
  provider: "xai" | "ollama";
  framesReviewed: string[];
  findings: GrokVisionFinding[];
  highCount: number;
  mediumCount: number;
  lowCount: number;
  reviewerSummary: string;
  checkedAt: string;
  error?: string;
}

const DEFAULT_MODEL = "grok-4.3";
const DEFAULT_BASE = "https://api.x.ai/v1";
const DEFAULT_LOCAL_VISION_BASE = "http://127.0.0.1:11434/v1";
const DEFAULT_LOCAL_VISION_MODEL = "qwen2.5vl:7b";

function isLocalVisionFallbackEnabled(): boolean {
  return process.env.LOCAL_VISION_FALLBACK === "1";
}

/** Explicit opt-in for paid xAI/Grok Vision API calls (costs money). */
export function isXaiVisionPaidEnabled(): boolean {
  const v = (process.env.M811_XAI_VISION_PAID || "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "on" || v === "yes";
}

export function getXaiApiKey(): string | undefined {
  // Never auto-load paid credentials unless paid vision is explicitly armed.
  if (!isXaiVisionPaidEnabled()) return undefined;
  const fromEnv = process.env.XAI_API_KEY?.trim();
  if (isUsableSecret(fromEnv)) return fromEnv;
  const candidates = [
    process.env.XAI_API_KEY_FILE,
    path.resolve(process.cwd(), "data", ".xai_api_key"),
    path.resolve("C:/Project/video/server/data/.xai_api_key"),
  ].filter(Boolean) as string[];
  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) {
        const k = fs.readFileSync(file, "utf8").trim();
        if (isUsableSecret(k)) {
          process.env.XAI_API_KEY = k;
          return k;
        }
      }
    } catch {
      // ignore
    }
  }
  return undefined;
}

/**
 * Vision QA gate for the autonomous pipeline.
 * Default OFF — having `.xai_api_key` alone must NOT spend money.
 */
export function isGrokVisionQaEnabled(): boolean {
  if (process.env.M811_GROK_VISION_QA === "0" || process.env.M811_GROK_VISION_QA === "off") {
    return false;
  }
  // Legacy kill-switch inverted: require explicit enable OR free local Ollama.
  const explicitOn =
    process.env.M811_GROK_VISION_QA === "1" ||
    process.env.M811_GROK_VISION_QA === "on" ||
    process.env.M811_GROK_VISION_QA === "true";
  if (isLocalVisionFallbackEnabled()) return true;
  if (explicitOn && isXaiVisionPaidEnabled() && Boolean(getXaiApiKey())) return true;
  // Paid path also allowed when M811_XAI_VISION_PAID=1 alone (implies intentional spend).
  if (isXaiVisionPaidEnabled() && Boolean(getXaiApiKey())) return true;
  return false;
}

export function parseGrokVisionQaJson(raw: string): {
  reviewerSummary: string;
  findings: GrokVisionFinding[];
} {
  const trimmed = raw.trim();
  const jsonStart = trimmed.indexOf("{");
  const jsonEnd = trimmed.lastIndexOf("}");
  if (jsonStart < 0 || jsonEnd <= jsonStart) {
    return { reviewerSummary: trimmed.slice(0, 400), findings: [] };
  }
  const parsed = JSON.parse(trimmed.slice(jsonStart, jsonEnd + 1)) as {
    reviewerSummary?: string;
    findings?: GrokVisionFinding[];
  };
  const rawFindings = (parsed.findings ?? [])
    .map((f) => ({
      severity: (["High", "Medium", "Low"].includes(f.severity) ? f.severity : "Low") as GrokVisionFindingSeverity,
      category: f.category ?? "other",
      location: String(f.location ?? "").slice(0, 120),
      finding: String(f.finding ?? "").slice(0, 500),
    }))
    .filter((f) => f.finding.length > 0);
  const seen = new Set<string>();
  const findings = rawFindings.filter((f) => {
    const key = `${f.category}::${f.finding.trim().toLowerCase().replace(/\s+/g, " ")}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {
    reviewerSummary: String(parsed.reviewerSummary ?? "").slice(0, 600),
    findings,
  };
}

function summarizeCounts(findings: GrokVisionFinding[]): {
  highCount: number;
  mediumCount: number;
  lowCount: number;
  status: M811GrokVisionQaResult["status"];
} {
  const highCount = findings.filter((f) => f.severity === "High").length;
  const mediumCount = findings.filter((f) => f.severity === "Medium").length;
  const lowCount = findings.filter((f) => f.severity === "Low").length;
  const blockHigh = process.env.M811_GROK_VISION_BLOCK_HIGH === "1";
  if (highCount > 0 && blockHigh) return { highCount, mediumCount, lowCount, status: "BLOCKED" };
  if (highCount > 0 || mediumCount > 0) return { highCount, mediumCount, lowCount, status: "WARN" };
  return { highCount, mediumCount, lowCount, status: "PASSED" };
}

function pickReviewFrames(qaFramesDir: string, maxFrames = 4): string[] {
  if (!qaFramesDir || !fs.existsSync(qaFramesDir)) return [];
  const files = fs
    .readdirSync(qaFramesDir)
    .filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f))
    .map((f) => path.join(qaFramesDir, f))
  files.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (files.length <= maxFrames) return files;
  const picked = new Set<number>([0, files.length - 1]);
  const mid1 = Math.floor(files.length / 3);
  const mid2 = Math.floor((2 * files.length) / 3);
  picked.add(mid1);
  picked.add(mid2);
  return [...picked]
    .sort((a, b) => a - b)
    .map((i) => files[i]!)
    .filter(Boolean);
}

function mimeForImage(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

function buildQaPrompt(params: {
  topic: string;
  domain: string;
  subtitleExcerpt: string;
  frameNames: string[];
}): string {
  return `Bạn là QA reviewer cho video giáo dục TikTok dọc 9:16 tiếng Việt (MathBits).
Chủ đề: "${params.topic}" (miền: ${params.domain}).
Ảnh đính kèm: ${params.frameNames.join(", ")} (các mốc thời gian trong video).

Phụ đề / narration (trích):
---
${params.subtitleExcerpt.slice(0, 2200)}
---

Kiểm tra các lỗi THỰC TẾ (chỉ báo nếu nhìn thấy hoặc suy ra chắc chắn từ ảnh + phụ đề):
1. subtitle: từ ghép tiếng Việt bị xé đôi qua 2 dòng cue (vd "phát" | "hiện")
2. diagram: sơ đồ lặp y hệt bullet text; nhãn tiếng Anh trong UI tiếng Việt; chữ bị cắt "..." hoặc chữ bị cắt cụt giữa câu/từ trong ô sơ đồ/nút (vd "đạt", "liên")
3. numeric: số liệu mâu thuẫn giữa tiêu đề, bullet, thẻ số liệu
4. layout: chữ tràn khung, che UI, 3 cảnh dùng cùng một hình mô phỏng
5. localization: lỗi chính tả tiếng Việt, thiếu dấu

Trả JSON thuần (không markdown):
{
  "reviewerSummary": "1-2 câu tổng quan",
  "findings": [
    {"severity":"High|Medium|Low","category":"subtitle|diagram|localization|numeric|layout|other","location":"Cảnh 2 / frame t_6s.jpg","finding":"mô tả cụ thể"}
  ]
}
Nếu không có lỗi đáng kể, findings = [].`;
}

interface XaiModelInfo {
  id: string;
  created?: number;
  input_modalities?: string[];
  output_modalities?: string[];
  prompt_text_token_price?: number;
  completion_text_token_price?: number;
}

/**
 * Auto model selection: if XAI_VISION_MODEL is set, use it. Otherwise pick the cheapest
 * image-capable text-output model from xAI's catalog (prompt+completion price), newest on ties.
 * Falls back to DEFAULT_MODEL when the catalog cannot be read.
 */
export async function resolveXaiVisionModel(params: {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}): Promise<string> {
  const explicit = process.env.XAI_VISION_MODEL?.trim();
  if (explicit) return explicit;
  const baseUrl = (params.baseUrl || process.env.XAI_BASE_URL || DEFAULT_BASE).replace(/\/$/, "");
  try {
    const fetchFn = params.fetchImpl ?? fetch;
    const res = await fetchFn(`${baseUrl}/language-models`, {
      headers: { Authorization: `Bearer ${params.apiKey}` },
    });
    if (!res.ok) return DEFAULT_MODEL;
    const body = (await res.json()) as { models?: XaiModelInfo[] };
    const candidates = (body.models ?? []).filter(
      (m) =>
        (m.input_modalities ?? []).includes("image") &&
        (m.output_modalities ?? []).includes("text") &&
        !/multi-agent/i.test(m.id)
    );
    if (candidates.length === 0) return DEFAULT_MODEL;
    candidates.sort((a, b) => {
      const costA = (a.prompt_text_token_price ?? Infinity) + (a.completion_text_token_price ?? Infinity);
      const costB = (b.prompt_text_token_price ?? Infinity) + (b.completion_text_token_price ?? Infinity);
      if (costA !== costB) return costA - costB;
      return (b.created ?? 0) - (a.created ?? 0);
    });
    return candidates[0]!.id;
  } catch {
    return DEFAULT_MODEL;
  }
}

async function runLocalOllamaVisionQa(params: {
  prompt: string;
  imageParts: Array<{ type: "image_url"; image_url: { url: string; detail: "low" } }>;
  frameNames: string[];
  checkedAt: string;
  fetchImpl?: typeof fetch;
}): Promise<M811GrokVisionQaResult> {
  const localBaseUrl = (process.env.LOCAL_VISION_BASE_URL || DEFAULT_LOCAL_VISION_BASE).replace(/\/$/, "");
  const localModel = process.env.LOCAL_VISION_MODEL?.trim() || DEFAULT_LOCAL_VISION_MODEL;
  const fetchFn = params.fetchImpl ?? fetch;
  try {
    const res = await fetchFn(`${localBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: localModel,
        temperature: 0.2,
        max_tokens: 1200,
        messages: [
          {
            role: "user",
            content: [{ type: "text", text: params.prompt }, ...params.imageParts],
          },
        ],
      }),
    });
    if (!res.ok) {
      const errText = (await res.text()).slice(0, 280);
      return {
        status: "SKIPPED",
        model: localModel,
        provider: "ollama",
        framesReviewed: params.frameNames,
        findings: [],
        highCount: 0,
        mediumCount: 0,
        lowCount: 0,
        reviewerSummary: "Local Ollama Vision QA API error",
        checkedAt: params.checkedAt,
        error: `HTTP ${res.status}: ${errText}`,
      };
    }
    const body = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = body.choices?.[0]?.message?.content ?? "";
    const parsed = parseGrokVisionQaJson(content);
    const counts = summarizeCounts(parsed.findings);
    return {
      status: counts.status,
      model: localModel,
      provider: "ollama",
      framesReviewed: params.frameNames,
      findings: parsed.findings,
      highCount: counts.highCount,
      mediumCount: counts.mediumCount,
      lowCount: counts.lowCount,
      reviewerSummary: parsed.reviewerSummary || "Local Ollama Vision QA completed",
      checkedAt: params.checkedAt,
    };
  } catch (err) {
    return {
      status: "SKIPPED",
      model: localModel,
      provider: "ollama",
      framesReviewed: params.frameNames,
      findings: [],
      highCount: 0,
      mediumCount: 0,
      lowCount: 0,
      reviewerSummary: "Local Ollama Vision QA skipped: network/runtime error",
      checkedAt: params.checkedAt,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function runGrokVisionQa(params: {
  qaFramesDir: string;
  topic: string;
  domain: string;
  subtitleExcerpt: string;
  /** Injectable for tests */
  fetchImpl?: typeof fetch;
}): Promise<M811GrokVisionQaResult> {
  const checkedAt = new Date().toISOString();
  const paidXai = isXaiVisionPaidEnabled();
  const apiKey = paidXai ? getXaiApiKey() : undefined;
  const localFallback = isLocalVisionFallbackEnabled();
  if (!apiKey && !localFallback) {
    return {
      status: "SKIPPED",
      model: DEFAULT_MODEL,
      provider: "xai",
      framesReviewed: [],
      findings: [],
      highCount: 0,
      mediumCount: 0,
      lowCount: 0,
      reviewerSummary:
        "Grok/xAI Vision QA disabled (cost control). Set LOCAL_VISION_FALLBACK=1 for free Ollama, or M811_XAI_VISION_PAID=1 to spend on xAI.",
      checkedAt,
    };
  }

  const frames = pickReviewFrames(params.qaFramesDir, 4);
  if (frames.length === 0) {
    return {
      status: "SKIPPED",
      model: apiKey ? DEFAULT_MODEL : (process.env.LOCAL_VISION_MODEL?.trim() || DEFAULT_LOCAL_VISION_MODEL),
      provider: apiKey ? "xai" : "ollama",
      framesReviewed: [],
      findings: [],
      highCount: 0,
      mediumCount: 0,
      lowCount: 0,
      reviewerSummary: "Grok Vision QA skipped: no qa_frames images",
      checkedAt,
    };
  }

  const frameNames = frames.map((f) => path.basename(f));
  const prompt = buildQaPrompt({
    topic: params.topic,
    domain: params.domain,
    subtitleExcerpt: params.subtitleExcerpt,
    frameNames,
  });

  const imageParts = frames.map((fp) => {
    const b64 = fs.readFileSync(fp).toString("base64");
    const mime = mimeForImage(fp);
    return {
      type: "image_url" as const,
      image_url: { url: `data:${mime};base64,${b64}`, detail: "low" as const },
    };
  });

  // Prefer free local Ollama whenever armed — never spend xAI unless paid flag is on.
  if (localFallback && !apiKey) {
    return runLocalOllamaVisionQa({
      prompt,
      imageParts,
      frameNames,
      checkedAt,
      fetchImpl: params.fetchImpl,
    });
  }
  if (!apiKey) {
    return {
      status: "SKIPPED",
      model: DEFAULT_MODEL,
      provider: "xai",
      framesReviewed: frameNames,
      findings: [],
      highCount: 0,
      mediumCount: 0,
      lowCount: 0,
      reviewerSummary: "Paid xAI Vision not armed (M811_XAI_VISION_PAID!=1)",
      checkedAt,
    };
  }

  const baseUrl = (process.env.XAI_BASE_URL || DEFAULT_BASE).replace(/\/$/, "");
  const model = await resolveXaiVisionModel({ apiKey, baseUrl, fetchImpl: params.fetchImpl });

  const fetchFn = params.fetchImpl ?? fetch;
  try {
    const res = await fetchFn(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 1200,
        messages: [
          {
            role: "user",
            content: [{ type: "text", text: prompt }, ...imageParts],
          },
        ],
      }),
    });
    if (!res.ok) {
      if (localFallback && (res.status === 401 || res.status === 402 || res.status === 429)) {
        return runLocalOllamaVisionQa({
          prompt,
          imageParts,
          frameNames,
          checkedAt,
          fetchImpl: params.fetchImpl,
        });
      }
      const errText = (await res.text()).slice(0, 280);
      return {
        status: "SKIPPED",
        model,
        provider: "xai",
        framesReviewed: frameNames,
        findings: [],
        highCount: 0,
        mediumCount: 0,
        lowCount: 0,
        reviewerSummary: "Grok Vision QA API error",
        checkedAt,
        error: `HTTP ${res.status}: ${errText}`,
      };
    }
    const body = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = body.choices?.[0]?.message?.content ?? "";
    const parsed = parseGrokVisionQaJson(content);
    const counts = summarizeCounts(parsed.findings);
    return {
      status: counts.status,
      model,
      provider: "xai",
      framesReviewed: frameNames,
      findings: parsed.findings,
      highCount: counts.highCount,
      mediumCount: counts.mediumCount,
      lowCount: counts.lowCount,
      reviewerSummary: parsed.reviewerSummary || "Vision QA completed",
      checkedAt,
    };
  } catch (err) {
    return {
      status: "SKIPPED",
      model,
      provider: "xai",
      framesReviewed: frameNames,
      findings: [],
      highCount: 0,
      mediumCount: 0,
      lowCount: 0,
      reviewerSummary: "Grok Vision QA skipped: network/runtime error",
      checkedAt,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}