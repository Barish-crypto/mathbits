/**
 * Sanitizes an SVG string and converts it to a `data:image/svg+xml` URI
 * suitable for `<img src={...} />`. Rendering via `<img>` additionally enforces
 * browser-level SVG script/event-handler sandboxing (zero DOM XSS surface).
 */
export function buildSafeSvgDataUrl(rawSvg: string): string | null {
  if (typeof rawSvg !== "string") return null;
  const trimmed = rawSvg.trim();
  if (!trimmed || !/<svg[\s>]/i.test(trimmed)) return null;

  const sanitized = trimmed
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|xlink:href)\s*=\s*["']\s*javascript:[^"']*["']/gi, "");

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sanitized)}`;
}
