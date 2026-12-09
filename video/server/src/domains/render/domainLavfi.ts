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

function escapeDraw(s: string): string {
  return s
    .replace(/[\r\n]+/g, " ")
    .replace(/\\/g, "")
    .replace(/:/g, " ")
    .replace(/'/g, "")
    .replace(/=/g, "~")
    .replace(/%/g, " pct ")
    .slice(0, 72);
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
  return `drawtext=fontfile='${fontArg(font)}':text='${escapeDraw(text)}':${opts}`;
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
      if (pts.length >= 2) out.push(...drawLine(pts[0]!, pts[pts.length - 1]!, "#fbbf24", 5));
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
    case "label":
    case "legend":
    case "panel": {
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
  const parts: string[] = [
    `drawbox=x=0:y=0:w=${w}:h=${Math.floor(h * 0.12)}:color=${hex("#0f172a")}@0.98:t=fill`,
  ];
  const title = drawText(font, frame.title.slice(0, 40), `x=48:y=48:fontsize=44:fontcolor=0xf8fafc`);
  if (title) parts.push(title);
  if (frame.status) {
    const st = drawText(font, frame.status.slice(0, 48), `x=48:y=110:fontsize=26:fontcolor=0x38bdf8`);
    if (st) parts.push(st);
  }
  for (const p of frame.primitives) {
    parts.push(...primitiveFilters(p, font));
  }
  const panelY = Math.floor(h * 0.72);
  parts.push(
    `drawbox=x=48:y=${panelY}:w=${w - 96}:h=${Math.floor(h * 0.2)}:color=${hex("#0f172a")}@0.92:t=fill`
  );
  if (frame.equationLines) {
    frame.equationLines.slice(0, 5).forEach((line, i) => {
      const active = frame.highlightEquationLine === i + 1;
      const y = panelY + 36 + i * 42;
      if (active) {
        parts.push(
          `drawbox=x=56:y=${y - 28}:w=${w - 112}:h=40:color=${hex("#1e3a8a")}@0.65:t=fill`
        );
      }
      const t = drawText(
        font,
        line.slice(0, 56),
        `x=72:y=${y - 8}:fontsize=28:fontcolor=${active ? "0xf8fafc" : "0xcbd5e1"}`
      );
      if (t) parts.push(t);
    });
  }
  if (frame.caption) {
    const t = drawText(
      font,
      frame.caption.slice(0, 64),
      `x=(w-text_w)/2:y=${Math.floor(h * 0.66)}:fontsize=26:fontcolor=0xcbd5e1`
    );
    if (t) parts.push(t);
  }
  if (frame.simplificationNote) {
    const t = drawText(
      font,
      frame.simplificationNote.slice(0, 70),
      `x=48:y=${h - 64}:fontsize=22:fontcolor=0x94a3b8`
    );
    if (t) parts.push(t);
  }
  return parts.join(",");
}
