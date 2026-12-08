/**
 * VisualStyleBibleEngine — palette, lighting, do/don't for consistency.
 * Owned by StoryboardAgent + VisualGeneratorAgent (style consistency on the 9-agent spine).
 */
import type { CreativeBrief, CreativeConcept, StyleBible } from "./types.js";

const PALETTES: Record<string, string[]> = {
  educational: ["#F4F7FB", "#1B3A4B", "#3D7EA6", "#E8B86D"],
  futuristic: ["#0B1020", "#5B8CFF", "#9B5DE5", "#E0F2FF"],
  nature: ["#1F3D2B", "#7BA05B", "#D9E4C9", "#C4A484"],
  product: ["#111111", "#F5F5F5", "#2F6FED", "#D4AF37"],
  general: ["#121212", "#F7F7F7", "#4A6FA5", "#C97B63"],
};

export class VisualStyleBibleEngine {
  build(brief: CreativeBrief, concept: CreativeConcept): StyleBible {
    const vi = brief.language.toLowerCase().startsWith("vi");
    const genre = brief.genre;
    return {
      palette: PALETTES[genre] || PALETTES.general,
      typographyMood:
        genre === "educational"
          ? "clean sans, high legibility"
          : genre === "futuristic"
            ? "geometric sans, tight tracking"
            : genre === "nature"
              ? "soft humanist sans"
              : genre === "product"
                ? "modern grotesque, product-label clarity"
                : "neutral sans",
      lightingMood:
        genre === "futuristic"
          ? "cool key + rim; avoid murky blacks"
          : genre === "nature"
            ? "soft daylight; gentle contrast"
            : genre === "product"
              ? "studio key + soft fill; specular control"
              : "bright daylight, clear subject",
      textureNotes:
        genre === "nature"
          ? ["organic grain ok", "avoid plastic CGI look on free 2D"]
          : genre === "futuristic"
            ? ["subtle glow only as accent", "no illegible HUD spam"]
            : ["prefer real photographic texture when stock available"],
      doList: [
        concept.visualThesis,
        "vertical 9:16 safe zones",
        "one subject per beat",
        vi ? "giữ nhất quán màu theo bible" : "keep palette consistent across scenes",
      ],
      dontList: [
        "on-image walls of text",
        "black empty frames as hero",
        "fake engagement overlays",
        "claim unsupported camera moves as filmed",
      ],
      characterNotes:
        brief.brandHints?.length
          ? `Brand cues: ${brief.brandHints.join(", ")}`
          : vi
            ? "Faceless mặc định — ưu tiên tay/vật thể/bối cảnh."
            : "Faceless default — prefer hands/objects/environments.",
    };
  }
}
