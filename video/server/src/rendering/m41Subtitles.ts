/**
 * M4.1.1 — ASS burn-in helpers for vertical educational reels.
 * Bottom-aligned styles keep captions out of the algorithm board.
 */

export const M41_ASS_PLAY_RES = { x: 1080, y: 1920 } as const;

/** Mobile-readable default for 1080×1920 PlayRes (must stay ≥ 36). */
export const M41_ASS_FONT_SIZE = 42;

export const M41_ASS_MARGIN_V = 108;

export const M41_ASS_ALIGNMENT = 2; // bottom-center

export function srtTimeToAss(t: string): string {
  return t
    .replace(",", ".")
    .replace(/(\d+:\d+:\d+)\.(\d+)/, (_, hms, ms) => `${hms}.${ms.slice(0, 2)}`);
}

/** ASS Dialogue fields are comma-separated — strip commas from cue text. */
export function sanitizeAssDialogueText(text: string): string {
  return text.replace(/,\s*/g, " — ");
}

export function buildAssDocument(events: string[]): string {
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${M41_ASS_PLAY_RES.x}
PlayResY: ${M41_ASS_PLAY_RES.y}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,${M41_ASS_FONT_SIZE},&H00FFFFFF,&H000000FF,&H80000000,&H80000000,0,0,0,0,100,100,0,0,3,2,0,${M41_ASS_ALIGNMENT},48,48,${M41_ASS_MARGIN_V},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events.join("\n")}
`;
}

/**
 * Convert SRT → ASS bottom-aligned for vertical 9:16 burn-in.
 */
export function srtToAssBottom(srtContent: string): string {
  const blocks = srtContent
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  const events: string[] = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    const timing = lines.find((l) => l.includes("-->"));
    if (!timing) continue;
    const [a, b] = timing.split("-->").map((s) => s.trim());
    if (!a || !b) continue;
    const text = sanitizeAssDialogueText(
      lines.slice(lines.indexOf(timing) + 1).join("\\N")
    );
    events.push(
      `Dialogue: 0,${srtTimeToAss(a)},${srtTimeToAss(b)},Default,,0,0,0,,${text}`
    );
  }
  return buildAssDocument(events);
}
