import type { DomainSceneFrame, DomainPrimitive } from "../types.js";

function hex(c: string): string {
  return c.replace("#", "0x");
}

/** Match algorithmViz fontArg — Windows drive colon must be escaped for -vf. */
function fontArg(fontFile: string): string {
  return fontFile.includes(":") || fontFile.includes("/") || fontFile.includes("\\")
    ? fontFile.replace(/\\/g, "/").replace(/^([A-Za-z]):/, "$1\\:")
    : fontFile;
}

const UNICODE_SUB_SUPER_MAP: Record<string, string> = {
  "₀": "0",
  "₁": "1",
  "₂": "2",
  "₃": "3",
  "₄": "4",
  "₅": "5",
  "₆": "6",
  "₇": "7",
  "₈": "8",
  "₉": "9",
  "₊": "+",
  "₋": "-",
  "ₐ": "a",
  "ₙ": "n",
  "⁰": "^0",
  "¹": "^1",
  "⁴": "^4",
  "⁵": "^5",
  "⁶": "^6",
  "⁷": "^7",
  "⁸": "^8",
  "⁹": "^9",
  "⁺": "+",
  "⁻": "-",
  "ᵇ": "^b",
};

/** Normalize Unicode subscripts/superscripts unsupported by Arial so FFmpeg drawtext never renders tofu boxes. */
export function normalizeDrawtextUnicode(s: string): string {
  return s.replace(/[₀-₉₊₋ₐₙ⁰¹⁴-⁹⁺⁻ᵇ]/g, (ch) => UNICODE_SUB_SUPER_MAP[ch] ?? ch);
}

function escapeDraw(s: string): string {
  const normalized = normalizeDrawtextUnicode(s);
  const escaped = normalized
    .replace(/[\r\n]+/g, " ")
    .replace(/\\/g, "")
    .replace(/:\s*/g, " - ")
    .replace(/'/g, "")
    .replace(/%/g, " pct ")
    .replace(/,/g, " ")
    .replace(/;/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 72);
  return escaped;
}

function drawLine(
  a: { x: number; y: number },
  b: { x: number; y: number },
  color: string,
  t = 4
): string[] {
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(2, Math.min(24, Math.ceil(dist / 14)));
  const parts: string[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const x = Math.round(a.x + (b.x - a.x) * u);
    const y = Math.round(a.y + (b.y - a.y) * u);
    parts.push(
      `drawbox=x=${x - Math.floor(t / 2)}:y=${y - Math.floor(t / 2)}:w=${t}:h=${t}:color=${hex(color)}@0.95:t=fill`
    );
  }
  return parts;
}

function drawText(font: string | null, text: string, opts: string): string | null {
  if (!font || !text.trim()) return null;
  return `drawtext=fontfile='${fontArg(font)}':expansion=none:text='${escapeDraw(text)}':${opts}`;
}

function primitiveFilters(p: DomainPrimitive, font: string | null): string[] {
  const out: string[] = [];
  switch (p.kind) {
    case "plane": {
      out.push(
        `drawbox=x=0:y=${Math.round(p.y)}:w=1080:h=2:color=${hex("#64748b")}@0.8:t=fill`
      );
      out.push(
        `drawbox=x=${Math.round(p.x)}:y=180:w=2:h=1100:color=${hex("#64748b")}@0.8:t=fill`
      );
      const tx = drawText(font, "x", `x=1000:y=${Math.round(p.y) + 8}:fontsize=28:fontcolor=0xcbd5e1`);
      const ty = drawText(font, "y", `x=${Math.round(p.x) + 8}:y=200:fontsize=28:fontcolor=0xcbd5e1`);
      if (tx) out.push(tx);
      if (ty) out.push(ty);
      break;
    }
    case "curve":
    case "orbit": {
      const pts = p.points || [];
      // Decimate long polylines to keep lavfi graphs under control.
      const step = Math.max(1, Math.floor(pts.length / 28));
      for (let i = step; i < pts.length; i += step) {
        out.push(...drawLine(pts[i - step]!, pts[i]!, "#38bdf8", 5));
      }
      break;
    }
    case "vector":
    case "bond": {
      const pts = p.points || [];
      // Draw consecutive segments so closed shapes (squares, bars) are not collapsed to a chord.
      if (pts.length >= 2) {
        for (let i = 1; i < pts.length; i++) {
          out.push(...drawLine(pts[i - 1]!, pts[i]!, "#fbbf24", 5));
        }
      }
      break;
    }
    case "point":
    case "particle":
    case "molecule": {
      const r = Number(p.style?.r ?? 10);
      out.push(
        `drawbox=x=${Math.round(p.x - r)}:y=${Math.round(p.y - r)}:w=${r * 2}:h=${r * 2}:color=${hex(
          String(p.style?.fill || "#3b82f6")
        )}@0.95:t=fill`
      );
      if (p.text) {
        const t = drawText(
          font,
          p.text,
          `x=${Math.round(p.x)}-text_w/2:y=${Math.round(p.y)}-text_h/2:fontsize=26:fontcolor=0xf8fafc`
        );
        if (t) out.push(t);
      }
      break;
    }
    case "panel": {
      const pw = typeof p.w === "number" && p.w > 0 ? Math.round(p.w) : 0;
      const ph = typeof p.h === "number" && p.h > 0 ? Math.round(p.h) : 0;
      const fillHex = hex(String(p.style?.fill || "#0f172a"));
      const strokeHex = hex(String(p.style?.stroke || "#38bdf8"));
      if (pw > 0 && ph > 0) {
        out.push(
          `drawbox=x=${Math.round(p.x)}:y=${Math.round(p.y)}:w=${pw}:h=${ph}:color=${fillHex}@0.88:t=fill`
        );
        out.push(
          `drawbox=x=${Math.round(p.x)}:y=${Math.round(p.y)}:w=${pw}:h=${ph}:color=${strokeHex}@0.95:t=4`
        );
      }
      const labelText = p.text || (pw > 0 && ph > 0 ? p.a11y : undefined);
      if (labelText) {
        const tx = pw > 0 ? Math.round(p.x) + 18 : Math.round(p.x);
        const ty = ph > 0 ? Math.round(p.y) + 18 : Math.round(p.y);
        const t = drawText(
          font,
          labelText.slice(0, 56),
          `x=${tx}:y=${ty}:fontsize=26:fontcolor=0xf8fafc`
        );
        if (t) out.push(t);
      }
      break;
    }
    case "label":
    case "legend": {
      if (p.text) {
        const t = drawText(
          font,
          p.text.slice(0, 64),
          `x=${Math.round(p.x)}:y=${Math.round(p.y)}:fontsize=${p.kind === "legend" ? 28 : 30}:fontcolor=0xe2e8f0`
        );
        if (t) out.push(t);
      }
      break;
    }
    default:
      break;
  }
  return out;
}

/** Build lavfi filter chain for one domain scene frame (1080×1920). */
export function domainFrameToLavfi(
  frame: DomainSceneFrame,
  w = 1080,
  h = 1920,
  fontFile?: string | null
): string {
  const font = fontFile || process.env.FFMPEG_DRAWTEXT_FONT || null;
  const headerH = Math.floor(h * 0.12);
  const parts: string[] = [
    `drawbox=x=0:y=0:w=${w}:h=${headerH}:color=${hex("#0f172a")}@0.98:t=fill`,
  ];
  const title = drawText(font, frame.title.slice(0, 40), `x=48:y=48:fontsize=44:fontcolor=0xf8fafc`);
  if (title) parts.push(title);
  if (frame.status) {
    const st = drawText(font, frame.status.slice(0, 48), `x=48:y=110:fontsize=26:fontcolor=0x38bdf8`);
    if (st) parts.push(st);
  }
  const titleNorm = frame.title.trim().toLowerCase();
  const safePrimitives: DomainPrimitive[] = [];
  for (const p of frame.primitives) {
    if (
      (p.kind === "label" || p.kind === "legend" || p.kind === "panel") &&
      typeof p.y === "number" &&
      p.y < headerH + 16
    ) {
      if (p.text && p.text.trim().toLowerCase() === titleNorm) {
        continue;
      }
      safePrimitives.push({ ...p, y: headerH + 16 });
      continue;
    }
    safePrimitives.push(p);
  }
  const panelY = Math.floor(h * 0.69);
  const panelH = Math.floor(h * 0.175);
  const simplificationY = panelY + panelH + 8;
  for (const p of safePrimitives) {
    parts.push(...primitiveFilters(p, font));
  }
  parts.push(
    `drawbox=x=48:y=${panelY}:w=${w - 96}:h=${panelH}:color=${hex("#0f172a")}@0.92:t=fill`
  );
  if (frame.equationLines) {
    frame.equationLines.slice(0, 5).forEach((line, i) => {
      const active = frame.highlightEquationLine === i + 1;
      const lineTop = panelY + 26 + i * 48;
      const boxTop = lineTop - 8;
      const boxH = 42;
      if (active) {
        parts.push(
          `drawbox=x=56:y=${boxTop}:w=${w - 112}:h=${boxH}:color=${hex("#1e3a8a")}@0.65:t=fill`
        );
      }
      const t = drawText(
        font,
        line.slice(0, 56),
        `x=72:y=${lineTop}:fontsize=28:fontcolor=${active ? "0xf8fafc" : "0xcbd5e1"}`
      );
      if (t) parts.push(t);
    });
  }
  if (frame.caption) {
    const t = drawText(
      font,
      frame.caption.slice(0, 64),
      `x=(w-text_w)/2:y=${Math.floor(h * 0.645)}:fontsize=26:fontcolor=0xcbd5e1`
    );
    if (t) parts.push(t);
  }
  if (frame.simplificationNote) {
    const t = drawText(
      font,
      frame.simplificationNote.slice(0, 70),
      `x=48:y=${simplificationY}:fontsize=22:fontcolor=0x94a3b8`
    );
    if (t) parts.push(t);
  }
  return parts.join(",");
}
