/**
 * Vietnamese / mixed-script pronunciation prep for free TTS.
 * Expands common abbreviations and English loanwords so edge-tts / FreeLLM speak clearly.
 * Does not invent provider success — only text transforms.
 */

const VI_EXPANSIONS: Array<[RegExp, string]> = [
  [/\bTTS\b/g, "ti ti ét"],
  [/\bAPI\b/g, "ây pi ai"],
  [/\bAI\b/g, "ây ai"],
  [/\bUI\b/g, "iu ai"],
  [/\bUX\b/g, "iu ích"],
  [/\bCPU\b/g, "xi pi iu"],
  [/\bGPU\b/g, "gi pi iu"],
  [/\bRAM\b/g, "ram"],
  [/\bSSD\b/g, "ét ét đi"],
  [/\bURL\b/g, "iu a el"],
  [/\bHTTP\b/g, "hát tê tê phê"],
  [/\bJSON\b/g, "giây sơn"],
  [/\bSQL\b/g, "ét qui el"],
  [/\bWASM\b/gi, "uóm"],
  [/\bWebAssembly\b/gi, "web áp sem bờ ly"],
  [/\bJavaScript\b/gi, "gia va script"],
  [/\bTypeScript\b/gi, "tai script"],
  [/\bGitHub\b/gi, "gít háp"],
  [/\bFFmpeg\b/gi, "ép ép em peg"],
  [/\bTikTok\b/gi, "tíc tốc"],
  [/\bSave\b/g, "Lưu"],
  [/\bsave\b/g, "lưu"],
  [/\bFollow\b/g, "theo dõi"],
  [/\bfollow\b/g, "theo dõi"],
  [/\bLike\b/g, "thích"],
  [/\bShare\b/g, "chia sẻ"],
  [/\bSubscribe\b/g, "đăng ký"],
  [/\bvs\.?\b/gi, "versus"],
  [/(\d+)%/g, "$1 phần trăm"],
  [/\s*=>\s*/g, " dẫn tới "],
  [/\s*->\s*/g, " sang "],
  [/\bO\(1\)/gi, "ô một"],
  [/\bO\(log\s*2?\s*n\)/gi, "ô lốc nờ"],
  [/\bO\(n\s*log\s*n\)/gi, "ô nờ lốc nờ"],
  [/\bO\(n(?:\^2|²)\)/gi, "ô nờ bình"],
  [/\bO\(N\s*[·*×x]\s*W\)/gi, "ô nờ nhân vê kép"],
  [/\bO\(2\^N\)/gi, "ô hai mũ nờ"],
  [/\bdp\[i\]\[w\]/gi, "đê pê i vê kép"],
  [/\bSHA-?256\b/gi, "ét hát ây hai năm sáu"],
  [/\bmRNA\b/g, "em a en ây"],
  [/\bDNA\b/g, "đi en ây"],
  [/\bH2O\b/g, "hát hai ô"],
  [/\bCO2\b/g, "xê ô hai"],
];

const EN_EXPANSIONS: Array<[RegExp, string]> = [
  [/\bTTS\b/g, "T T S"],
  [/\bAPI\b/g, "A P I"],
  [/\bWASM\b/gi, "wasm"],
  [/\bvs\.?\b/gi, "versus"],
  [/(\d+)%/g, "$1 percent"],
];

/** Insert brief pause markers (… or commas) after hooks for more natural pacing. */
export function insertPacingPauses(text: string, language: string): string {
  let s = text.replace(/\s+/g, " ").trim();
  if (!s) return s;
  // After first sentence, ensure a soft beat
  s = s.replace(/([.!?…])\s+/g, "$1 … ");
  // Hook emphasis: if starts with question, slight pause after ?
  if (/^[^.!?…]{8,80}\?/.test(s)) {
    s = s.replace(/\?/, "? …");
  }
  if (language.toLowerCase().startsWith("vi")) {
    s = s.replace(/\b(và|nhưng|vì vậy|do đó)\b/gi, "… $1");
  } else {
    s = s.replace(/\b(and|but|so|therefore)\b/gi, "… $1");
  }
  return s.replace(/(…\s*){2,}/g, "… ").replace(/\s+/g, " ").trim();
}

export function expandPronunciation(text: string, language: string): string {
  let s = (text || "").replace(/\s+/g, " ").trim();
  const table = language.toLowerCase().startsWith("vi") ? VI_EXPANSIONS : EN_EXPANSIONS;
  for (const [re, rep] of table) s = s.replace(re, rep);
  return s;
}

/**
 * Soft cap for prepared TTS text. Legacy 1400 chars ≈ ~30–35s VN neural speech —
 * that silently undershot 60/90/120 targets. 4800 covers ~120s with headroom;
 * edge-tts chunks above ~1200 chars per request.
 */
export const TTS_TEXT_MAX_CHARS = 4800;

/** Prepare spoken text for TTS: sanitize-friendly expansions + optional pauses. */
export function prepareTtsText(
  spoken: string,
  language: string,
  opts?: { insertPauses?: boolean; maxChars?: number }
): string {
  let s = expandPronunciation(spoken, language);
  if (opts?.insertPauses !== false) s = insertPacingPauses(s, language);
  const raw = opts?.maxChars ?? TTS_TEXT_MAX_CHARS;
  const max =
    typeof raw === "number" && Number.isFinite(raw) && raw >= 200
      ? Math.floor(raw)
      : TTS_TEXT_MAX_CHARS;
  return s.slice(0, max);
}
