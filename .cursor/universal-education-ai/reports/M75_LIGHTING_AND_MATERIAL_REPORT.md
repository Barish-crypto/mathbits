# M7.5 Lighting, Material & Color Director Report

**Source:** `C:/Project/video/server/src/m75/cameraLightingMotionAssets.ts` (`selectVisualStyle`, `planLightingAndColorDirection`)

## 10 Visual Styles, 7 Light Types & 7 Materials

- **Styles (10):** `SCIENTIFIC_MINIMALISM`, `CINEMATIC_DOCUMENTARY`, `TECHNICAL_VISUALIZATION`, `MATHEMATICAL_CLARITY`, `MOLECULAR_VISUALIZATION`, `FUTURISTIC_EDUCATIONAL`, `NATURALISTIC_SCIENTIFIC`, `HIGH_CONTRAST_DARK`, `CLEAN_BRIGHT`, `EDITORIAL_MOTION_GRAPHICS`.
- **Lights (7):** `KEY_LIGHT`, `FILL_LIGHT`, `RIM_LIGHT`, `AMBIENT_LIGHT`, `DIRECTIONAL_LIGHT`, `POINT_LIGHT`, `SPOT_LIGHT`.
- **Materials (7):** `MATTE`, `GLOSSY`, `METALLIC`, `TRANSPARENT`, `TRANSLUCENT`, `EMISSIVE`, `WIREFRAME`.
- **Color Accessibility & Semantics:** Uses M4.4 `contrastRatioHex` to enforce WCAG AA+ contrast (`>= 4.5:1`), sets `legend_required: true`, binds every semantic color token to an explicit meaning, and ensures color is never the sole indicator (`color_not_sole_indicator: true`).
