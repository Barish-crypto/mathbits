/**
 * Vietnamese / mixed-script pronunciation prep for free TTS.
 * Expands common abbreviations and English loanwords so edge-tts / FreeLLM speak clearly.
 * Does not invent provider success — only text transforms.
 */


/** Số nguyên -> chữ tiếng Việt (0..999 tỷ), cho script kinh tế đọc số liệu. */
const VI_DIGITS = ["không","một","hai","ba","bốn","năm","sáu","bảy","tám","chín"];
function viUnder1000(n: number, full: boolean): string {
  const tram = Math.floor(n / 100), rest = n % 100;
  const parts: string[] = [];
  if (tram > 0) parts.push(`${VI_DIGITS[tram]} trăm`);
  else if (full && rest > 0) parts.push("không trăm");
  if (rest === 0) return parts.join(" ");
  const chuc = Math.floor(rest / 10), donvi = rest % 10;
  if (chuc === 0) {
    if (parts.length) parts.push("lẻ");
    parts.push(VI_DIGITS[donvi]);
  } else if (chuc === 1) {
    parts.push("mười");
    if (donvi === 5) parts.push("lăm");
    else if (donvi > 0) parts.push(VI_DIGITS[donvi]);
  } else {
    parts.push(`${VI_DIGITS[chuc]} mươi`);
    if (donvi === 1) parts.push("mốt");
    else if (donvi === 5) parts.push("lăm");
    else if (donvi > 0) parts.push(VI_DIGITS[donvi]);
  }
  return parts.join(" ");
}
export function viNumberWords(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (n < 0) return `âm ${viNumberWords(-n)}`;
  if (n === 0) return "không";
  const scales = ["", " nghìn", " triệu", " tỷ"];
  const groups: number[] = [];
  let rest = Math.floor(n);
  while (rest > 0) { groups.push(rest % 1000); rest = Math.floor(rest / 1000); }
  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    if (groups[i] === 0) continue;
    parts.push(viUnder1000(groups[i], i < groups.length - 1) + (scales[i] || ""));
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}
/** "56,70" -> "năm mươi sáu phẩy bảy mươi"; "20,6" -> "hai mươi phẩy sáu". */
export function viDecimalWords(raw: string): string {
  const [intPart, fracPart] = raw.replace(/\./g, "").split(",");
  const head = viNumberWords(Number(intPart || "0"));
  if (!fracPart) return head;
  const frac = fracPart.length <= 2
    ? viNumberWords(Number(fracPart))
    : fracPart.split("").map((d) => VI_DIGITS[Number(d)]).join(" ");
  return `${head} phẩy ${frac}`;
}

const VI_EXPANSIONS: Array<[RegExp, string | ((...args: string[]) => string)]> = [
  [/\bCOFER\b/g, "cô phơ"],
  [/\bIMF\b/g, "i em ép"],
  [/\bUSD\b/g, "đô la Mỹ"],
  [/\bEUR\b/g, "euro"],
  [/\bGDP\b/g, "gi đi pi"],
  [/\bCPI\b/g, "xi pi ai"],
  [/\bFED\b/g, "phét"],
  [/\bECB\b/g, "i xi bi"],
  // Mốc thời gian: 2026Q2 / Q2/2026 -> quý hai năm hai nghìn không trăm hai mươi sáu
  [/\b(\d{4})\s*Q([1-4])\b/g, (_m, y, q) => `quý ${viNumberWords(Number(q))} năm ${viNumberWords(Number(y))}`],
  [/\bQ([1-4])\s*\/\s*(\d{4})\b/g, (_m, q, y) => `quý ${viNumberWords(Number(q))} năm ${viNumberWords(Number(y))}`],
  [/\bquý\s*([1-4])\s*\/\s*(\d{4})\b/gi, (_m, q, y) => `quý ${viNumberWords(Number(q))} năm ${viNumberWords(Number(y))}`],
  // Số thập phân có %: 56,70% -> năm mươi sáu phẩy bảy mươi phần trăm
  [/(\d{1,3}(?:\.\d{3})*,\d+|\d+,\d+)\s*%/g, (_m, n) => `${viDecimalWords(n)} phần trăm`],
  [/(\d+)\s*%/g, (_m, n) => `${viNumberWords(Number(n))} phần trăm`],
  // Khoảng giá trị: 58,62→56,52 / 58,62-56,52 (mũi tên đã xử lý ở dưới nếu còn)
  [/(\d+,\d+)\s*(?:→|->)\s*(\d+,\d+)/g, (_m, a, b) => `${viDecimalWords(a)} xuống ${viDecimalWords(b)}`],
  // Số thập phân đứng một mình kèm đơn vị tiền/tỷ lệ
  [/(\d{1,3}(?:\.\d{3})*,\d+|\d+,\d+)(?:\s+(tỷ|triệu|nghìn))?/g, (_m, n, unit) => `${viDecimalWords(n)}${unit ? " " + unit : ""}`],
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
  for (const [re, rep] of table) s = s.replace(re, rep as string);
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
