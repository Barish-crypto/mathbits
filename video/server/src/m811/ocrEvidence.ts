/**
 * OCR evidence for QAReport (lát cắt 4): kiểm tra chữ kỳ vọng (hook/payoff
 * của DesignPlan) có thật trên frame render hay không, chỉ khi máy có sẵn
 * tesseract. Không thêm dependency, không gọi dịch vụ trả phí; thiếu công
 * cụ thì trả UNAVAILABLE trung thực, không bao giờ mặc định PASS.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface OcrEvidenceResult {
  status: "PASS" | "FAIL" | "UNAVAILABLE";
  tool: string | null;
  framesChecked: number;
  expectedTexts: string[];
  foundTexts: string[];
  detail: string;
  checkedAt: string;
}

function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Pure matcher: an expected text counts as found when most of its content words appear in OCR output. */
export function matchExpectedTexts(
  expectedTexts: string[],
  ocrText: string
): { found: string[]; missing: string[] } {
  const haystack = ` ${fold(ocrText)} `;
  const found: string[] = [];
  const missing: string[] = [];
  for (const expected of expectedTexts) {
    const words = fold(expected).split(" ").filter((w) => w.length >= 2);
    if (words.length === 0) continue;
    const hits = words.filter((w) => haystack.includes(` ${w} `) || haystack.includes(w)).length;
    if (hits / words.length >= 0.6) found.push(expected);
    else missing.push(expected);
  }
  return { found, missing };
}

async function tesseractAvailable(): Promise<boolean> {
  try {
    await execFileAsync("tesseract", ["--version"], { timeout: 10_000 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Run OCR over QA frame images in `framesDir` and check expected on-screen
 * texts. Bounded: at most 6 frames, 20s per frame.
 */
export async function runOcrEvidence(input: {
  framesDir: string;
  expectedTexts: string[];
  /** Ngân sách tổng cho cả lượt OCR (mặc định 60s); hết giờ thì dừng, trả bằng chứng đã có. */
  budgetMs?: number;
}): Promise<OcrEvidenceResult> {
  const deadline = Date.now() + Math.max(1_000, input.budgetMs ?? 60_000);
  const checkedAt = new Date().toISOString();
  const expected = [...new Set(input.expectedTexts.map((t) => t.trim()).filter(Boolean))];
  if (expected.length === 0) {
    return {
      status: "UNAVAILABLE",
      tool: null,
      framesChecked: 0,
      expectedTexts: expected,
      foundTexts: [],
      detail: "Không có chữ kỳ vọng để OCR đối chiếu (Format A không overlay)",
      checkedAt,
    };
  }
  if (!(await tesseractAvailable())) {
    return {
      status: "UNAVAILABLE",
      tool: null,
      framesChecked: 0,
      expectedTexts: expected,
      foundTexts: [],
      detail: "tesseract không có trên máy này; OCR layer SKIPPED trung thực",
      checkedAt,
    };
  }
  let frames: string[] = [];
  try {
    frames = fs
      .readdirSync(input.framesDir)
      .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
      .sort()
      .slice(0, 6)
      .map((f) => path.join(input.framesDir, f));
  } catch {
    frames = [];
  }
  if (frames.length === 0) {
    return {
      status: "UNAVAILABLE",
      tool: "tesseract",
      framesChecked: 0,
      expectedTexts: expected,
      foundTexts: [],
      detail: "Không có QA frame để OCR",
      checkedAt,
    };
  }
  const texts: string[] = [];
  for (const frame of frames) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) break;
    try {
      const { stdout } = await execFileAsync(
        "tesseract",
        [frame, "stdout", "--psm", "11"],
        { timeout: Math.min(20_000, remainingMs) }
      );
      texts.push(stdout);
    } catch {
      /* frame lỗi OCR không chặn job; bằng chứng ít đi sẽ phản ánh ở kết quả */
    }
  }
  const { found, missing } = matchExpectedTexts(expected, texts.join("\n"));
  return {
    status: missing.length === 0 ? "PASS" : "FAIL",
    tool: "tesseract",
    framesChecked: frames.length,
    expectedTexts: expected,
    foundTexts: found,
    detail:
      missing.length === 0
        ? `OCR thấy ${found.length}/${expected.length} chữ kỳ vọng trên ${frames.length} frame`
        : `OCR không thấy: ${missing.join(" | ")} (${found.length}/${expected.length} thấy)`,
    checkedAt,
  };
}
